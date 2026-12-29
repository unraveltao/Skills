"""Headless composition for pinned, two-gate workflow packages. Python 3.10+."""
import argparse
import hashlib
import io
import json
import re
import sqlite3
import sys
import zipfile
from contextlib import closing
from graphlib import TopologicalSorter
from pathlib import Path


class Rejected(ValueError):
    def __init__(self, reason, **data):
        super().__init__(reason)
        self.data = data


def require(ok, message):
    if not ok:
        raise Rejected(message)


def encode(obj):
    return (json.dumps(obj, ensure_ascii=False, sort_keys=True, indent=2, allow_nan=False) + "\n").encode()


def digest(data):
    return hashlib.sha256(data).hexdigest()


def unique(items):
    result = {}
    for key, value in items:
        require(key not in result, "duplicate JSON key: " + key)
        result[key] = value
    return result


def parse(raw):
    return json.loads(raw, object_pairs_hook=unique)


def read_source(root, name, blob):
    path = root / name
    require(path.resolve().is_relative_to(root.resolve()), "outside source root")
    require(path.is_file() and not path.is_symlink(), "missing or linked input: " + name)
    data = path.read_bytes()
    actual = hashlib.sha1(b"blob %d\0" % len(data) + data, usedforsecurity=False).hexdigest()
    require(actual == blob, "unreviewed source bytes: " + name)
    return data


def catalog(root, policy):
    require(policy["version"] == 1 and policy["license"] == "MIT", "unsupported reuse policy")
    base, donor = policy["base"], policy["donor"]
    for name in (base, donor):
        require(re.fullmatch("[a-z0-9]+(-[a-z0-9]+)*", name), "invalid package name")
    require(base != donor, "source collision")
    files = {}
    for name in (base, donor):
        prefix = "skills/" + name + "/"
        entries = ["SKILL.md", "references/workflow.json"]
        if name == base:
            entries += ["references/evidence.md", "scripts/check.py"]
        # Never walk the source or follow arbitrary file requests from a plan.
        files[name] = {key: read_source(root, prefix+key, policy["blobs"][prefix+key]) for key in entries}
        require("name: " + name in files[name]["SKILL.md"].decode().splitlines(), "name mismatch")
    license_text = read_source(root, "LICENSE", policy["blobs"]["LICENSE"])
    flow, extra = [parse(files[n]["references/workflow.json"]) for n in (base, donor)]
    for n, data in ((base, flow), (donor, extra)):
        require(data["name"] == n and data["format"] == 1 and data["approvalTransferred"] is False,
                "invalid source or transferred approval")
    candidates = {m["id"]: m for m in extra["modules"] if m["id"] in policy["allow"]}
    require(set(candidates) == set(policy["allow"]), "missing donor modules")
    return files[base], flow, candidates, license_text


def dominators(ids, edges):
    parents = {key: set() for key in ids}
    for a, b in edges:
        require(a in ids and b in ids and a not in parents[b], "unknown or duplicate edge")
        parents[b].add(a)
    dom = {}
    for node in TopologicalSorter(parents).static_order():
        pred = parents[node]
        dom[node] = {node} | (set.intersection(*(dom[k] for k in pred)) if pred else set())
    return dom


def graph(flow, edges):
    nodes = {node["id"] for node in flow["nodes"]}
    gates = [g["id"] for g in flow["gates"]]
    ids = nodes.union(gates)
    require(len(ids) == len(flow["nodes"])+2 and gates == ["g1", "g2"], "invalid graph IDs")
    original = {(e["from"], e["to"]) for e in flow["edges"]}
    baseline, proposed = dominators(ids, original), dominators(ids, edges)
    for gate, target in (("g1", "node-build"), ("g2", "node-release")):
        for node in sorted(ids):
            if gate in baseline[node] or node == target:
                require(gate in proposed[node], "bypass " + gate + " at " + node)
    require(original.issubset(map(tuple, edges)), "cannot remove a baseline dependency")
    for i, (a, b) in enumerate(edges):
        if (a, b) not in original:
            flow["edges"].append({"id": "extra-"+str(i), "from": a, "to": b})


def compose(root, policy, plan):
    files, flow, candidates, license_text = catalog(root, policy)
    require(set(plan) == {"select", "notes", "locks", "edges"}, "unsupported change or approval field")
    selected, notes, locks = plan["select"], plan["notes"], plan["locks"]
    ids = {n["id"] for n in flow["nodes"]}
    require(isinstance(notes, dict) and set(notes) <= ids and isinstance(locks, list)
            and set(locks) <= set(notes), "invalid note or lock target")
    require(all(isinstance(v, str) and 0 < len(v.strip()) <= 2000 for v in notes.values()), "empty note")
    require(isinstance(selected, list) and len(set(selected)) == len(selected)
            and set(policy["required"]) <= set(selected) <= set(candidates), "reuse denied or required check lost")
    require(len(locks) == len(set(locks)), "duplicate lock")
    require(isinstance(plan["edges"], list) and all(isinstance(e, list) and len(e) == 2
            for e in plan["edges"]), "invalid edges")
    graph(flow, plan["edges"])
    for key in selected:
        m = candidates[key]
        require(m["node"] in ids and m["license"] == policy["license"], "unapproved component")
        require(m["kind"] in ("must", "soft") and m["gate"] in (0, 1), "invalid constraint")
        gate = flow["gates"][m["gate"]]
        require(key not in policy["required"] or m["kind"] == "must", "downgrade")
        gate["required" if m["kind"] == "must" else "advisory"].append(key)
        gate["order"].append(key)
        flow["modules"].append(m)
    modules = {m["id"]: m for m in flow["modules"]}
    require(len(modules) == len(flow["modules"]), "duplicate module ID")
    for i, gate in enumerate(flow["gates"]):
        require(gate["requireOwner"] is True and gate["group"]["match"] == "all", "gate weakened")
        kinds = [(gate["required"], "must"), (gate["group"]["ids"], "group"), (gate["advisory"], "soft")]
        expected = {k for k, m in modules.items() if m["gate"] == i}
        require(expected == set(gate["order"]) == {k for keys, _ in kinds for k in keys}, "incomplete rules")
        for keys, kind in kinds:
            for key in keys:
                m = modules[key]
                require(m["kind"] == kind and policy["cases"].get(key), "unmapped check: " + key)
                if m["after"]:
                    require(m["after"] in expected and (kind == "soft" or modules[m["after"]]["kind"] != "soft"),
                            "unsatisfied prerequisite")
    list(TopologicalSorter({k: [m["after"]] if m["after"] else [] for k, m in modules.items()}).static_order())
    for target, note in notes.items():
        flow["annotations"].append(dict(id="manual-"+target, targetId=target, text=note,
                                        type="comment", locked=target in locks))
    return files, flow, license_text


def archive(root, policy, plan, revision):
    files, flow, license_text = compose(root, policy, plan)
    provenance = dict(revision=revision, policySHA256=digest(encode(policy)), planSHA256=digest(encode(plan)),
                      source=policy["origin"], commit=policy["revision"], blobs=policy["blobs"],
                      license=policy["license"], dependencies=policy["dependencies"], components={})
    for m in flow["modules"]:
        donor = m["id"] in plan["select"]
        provenance["components"][m["id"]] = dict(package=policy["donor" if donor else "base"],
                                                    case=policy["cases"][m["id"]], boundary="explicit")
    files["LICENSE"] = license_text
    files["references/workflow.json"] = encode(flow)
    files["references/provenance.json"] = encode(provenance)
    files["SKILL.md"] += ("\n## Composed revision\n\nRead [provenance and prerequisites](references/provenance.json). "
                          "Keep locked decision notes attached to their node IDs. Apply each added rule at its "
                          "assigned node and report evidence under its exact ID. No approvals are included.\n\n"
                          + "".join("- " + m["id"] + " (" + m["kind"] + "): " + m["body"] + "\n"
                                    for m in flow["modules"] if m["id"] in plan["select"])).encode()
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w") as z:
        for path, raw in sorted(files.items()):
            z.writestr(zipfile.ZipInfo(policy["base"] + "/" + path), raw)
    return buf.getvalue()


def evidence(flow, path, package_digest):
    data = parse(path.read_bytes())
    require(data.get("packageSHA256") == package_digest, "wrong composition revision")
    gate, rev, checks = data["gate"], data["revision"], data["checks"]
    require(type(gate) is int and gate in (1, 2) and isinstance(rev, str) and rev.strip()
            and isinstance(checks, dict), "invalid evidence manifest")
    policy = flow["gates"][gate-1]
    required = policy["required"] + policy["group"]["ids"]
    root = path.resolve().parent
    failed, missing = [], []

    def inspect(key, record, revision):
        if record is None:
            missing.append(key)
            return
        if not isinstance(record, dict) or record.get("status", "pass" if key == "designApproval" else None) not in ("pass", "pending"):
            failed.append(key)
            return
        if record.get("status") == "pending":
            missing.append(key)
            return
        rel = record.get("file")
        if not isinstance(rel, str) or not rel or Path(rel).is_absolute():
            failed.append(key)
            return
        target = (root / rel).resolve()
        if (not isinstance(revision, str) or not revision.strip() or record.get("revision") != revision
                or not target.is_relative_to(root) or not target.is_file() or not target.stat().st_size
                or digest(target.read_bytes()) != record.get("sha256")):
            failed.append(key)

    for key in required:
        inspect(key, checks.get(key), rev)
    # A passing dependent cannot repair a missing or failed prerequisite.
    after = {m["id"]: m["after"] for m in flow["modules"] if m["id"] in required}
    for key in TopologicalSorter({k: [v] if v else [] for k, v in after.items()}).static_order():
        if key not in failed + missing:
            if after[key] in failed:
                failed.append(key)
            elif after[key] in missing:
                missing.append(key)
    if gate == 2:
        inspect("designApproval", data.get("designApproval"), data.get("designRevision"))
    return dict(status="FAIL" if failed else "UNKNOWN" if missing else "PASS",
                failed=failed, missing=missing, advisory=policy["advisory"], approved=False,
                state="blocked" if failed or missing else "ready_for_owner_review")


def transact(db, args, policy):
    db.execute("BEGIN IMMEDIATE")
    db.execute("CREATE TABLE IF NOT EXISTS revisions (rev INTEGER PRIMARY KEY, policy TEXT, plan BLOB)")
    last = db.execute("SELECT * FROM revisions ORDER BY rev DESC LIMIT 1").fetchone()
    rev, fingerprint, raw = last or (0, None, b"{}")
    old = parse(raw)
    if args.action == "show":
        return dict(revision=rev, plan=old, policySHA256=fingerprint)
    if args.base != rev:
        row = db.execute("SELECT plan FROM revisions WHERE rev=?", (args.base,)).fetchone()
        original = parse(row[0]) if row else {}
        changed = {k: v for k, v in old.items() if original.get(k) != v}
        raise Rejected("stale revision", current=rev, changed=changed)
    token = digest(encode(policy))
    require(not last or token == fingerprint, "baseline changed: review linked cases separately")
    if args.action == "apply":
        plan = parse(args.plan.read_bytes())
        compose(args.root, policy, plan)
        for key in old.get("locks", []):
            require(key in plan["locks"] and old["notes"][key] == plan["notes"][key], "locked: " + key)
        db.execute("INSERT INTO revisions VALUES (?,?,?)", (rev+1, token, encode(plan)))
        db.commit()
        return dict(revision=rev+1, policySHA256=token, approvals=[])
    require(rev > 0, "nothing to export")
    data = archive(args.root, policy, old, rev)
    if args.action == "evidence":
        with zipfile.ZipFile(io.BytesIO(data)) as z:
            flow = parse(z.read(policy["base"] + "/references/workflow.json"))
        return evidence(flow, args.manifest, digest(data))
    if args.action == "export":
        with args.zip.open("xb") as target:
            target.write(data)
    else:
        require(data == args.zip.read_bytes(), "package mismatch")
    return dict(revision=rev, sha256=digest(data), approvals=[], dependencies=policy["dependencies"])


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--root", type=Path, required=True, help="pinned source checkout")
    parser.add_argument("--policy", type=Path, default=Path(__file__).with_name("profile.json"))
    parser.add_argument("--db", type=Path, default=Path("history.sqlite"))
    commands = parser.add_subparsers(dest="action", required=True)
    commands.add_parser("inspect")
    commands.add_parser("show")
    proof = commands.add_parser("evidence")
    proof.add_argument("manifest", type=Path)
    proof.add_argument("--base", required=True, type=int)
    for action in ("validate", "apply", "export", "verify"):
        command = commands.add_parser(action)
        command.add_argument("plan" if action in ("apply", "validate") else "zip", type=Path)
        if action != "validate":
            command.add_argument("--base", required=True, type=int)
    args = parser.parse_args()
    policy = parse(args.policy.read_bytes())
    if args.action == "inspect":
        _, flow, candidates, _ = catalog(args.root, policy)
        return dict(source=policy["origin"], commit=policy["revision"], reuse=policy["license"],
                    base=flow["modules"], candidates=list(candidates.values()),
                    dependencies=policy["dependencies"], unstructuredText="review required, no inferred import")
    if args.action == "validate":
        _, flow, _ = compose(args.root, policy, parse(args.plan.read_bytes()))
        return dict(gates=flow["gates"], cases=[policy["cases"][m["id"]] for m in flow["modules"]])
    with closing(sqlite3.connect(args.db, timeout=10)) as db:
        return transact(db, args, policy)


if __name__ == "__main__":
    try:
        result = {"status": "PASS", **main()}
        print(json.dumps(result))
        sys.exit({"PASS": 0, "FAIL": 1, "UNKNOWN": 3}[result["status"]])
    except (OSError, sqlite3.Error) as error:
        print(json.dumps(dict(status="ERROR", reason=str(error))))
        sys.exit(2)
    except (ValueError, KeyError, TypeError, IndexError, AttributeError, RecursionError) as error:
        print(json.dumps(dict(status="FAIL", reason=str(error), **getattr(error, "data", {}))))
        sys.exit(1)
