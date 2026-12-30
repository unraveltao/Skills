"""Independent Python checks for the three-gate draft and its export. No approvals."""
import argparse
import hashlib
import json
import re
import sys
from graphlib import TopologicalSorter
from pathlib import Path
from zipfile import BadZipFile, ZIP_STORED, ZipFile

TEMPLATES = Path(__file__).resolve().parents[1] / "web/src/compose/templates"
GATES = ("requirements", "design", "delivery")
CONFIG = ("cues", "type", "second", "targets", "narrow", "pending", "names", "empty", "motion")
CORE = ("m1", "m2", "m3", "m4", "m5", "m6", "m7", "m9")
MODULE_REVISION = "ff1610dbd3b7714b9eada63513d80634ee8efbdd"
MODULE_TARGETS = {
    "ui-design": ("spec", "proto", "keyboard", "tokens", "test", "diff", "review", "recovery"),
    "legacy-ui": tuple("node-" + name for name in
                       ("spec", "prototype", "keyboard", "wireframe", "tests", "compare", "review", "recovery")),
}
RULE_TARGETS = ("a", "spec", "proto", "proto", "keyboard", "proto", "keyboard", "keyboard", "proto")
RULE_SOURCES = ("Frontend Design", "UI/UX Pro Max", "Web Design Guidelines")


def need(ok, reason):
    if not ok:
        raise ValueError(reason)


def unique(items):
    data = {}
    for key, value in items:
        need(key not in data and key not in ("__proto__", "prototype", "constructor"), "duplicate or reserved key")
        data[key] = value
    return data


def parse(data):
    need(len(data) <= 2 * 1024**2, "document too large")
    return json.loads(data.decode("utf-8-sig"), object_pairs_hook=unique,
                      parse_constant=lambda _: need(False, "non-finite value"))


def graph(doc):
    steps = doc["graph"]["nodes"]
    by_id = {s["id"]: s for s in steps}
    need(len(by_id) == len(steps) <= 512 and set(GATES) <= set(by_id), "node IDs")
    need(set(by_id) == set(doc["layout"]), "layout targets")
    for point in doc["layout"].values():
        need(set(point) == {"x", "y"} and all(type(n) is int and 0 <= n <= 10000 for n in point.values()),
             "layout coordinates")
    parents = {k: set() for k in by_id}
    children = {k: set() for k in by_id}
    for a, b in doc["graph"]["edges"]:
        need(a in by_id and b in by_id and b not in children[a], "unknown or duplicate edge")
        need(by_id[a]["board"] == by_id[b]["board"], "cross-board edge")
        parents[b].add(a)
        children[a].add(b)
    # All paths through an overview step must see exactly the same ordered reviews.
    seen = {}
    for key in TopologicalSorter(parents).static_order():
        step = by_id[key]
        need(type(step["board"]) is int, "board")
        need(type(step["stage"]) is int and step["stage"] in range(4), "stage")
        if step["board"] != 0:
            need(step["board"] in (1, 2, 3) and step["stage"] == (1 if step["board"] == 1 else 2),
                 "subflow stage")
            if key.startswith("step-"):
                need(parents[key] and children[key], "disconnected child")
            continue
        incoming = {seen[p] for p in parents[key]} or {()}
        need(incoming == {GATES[:step["stage"]]}, "approval bypass at " + key)
        seen[key] = next(iter(incoming)) + ((key,) if key in GATES else ())
        if not children[key]:
            need(seen[key] == GATES, "premature sink at " + key)
    profile = doc["profile"]
    if profile == "ui-design":
        ref = parse((TEMPLATES/"composite.json").read_bytes())
        mapping = dict(zip(("g1", "g2", "g3"), GATES))
        mapped = lambda k: mapping.get(k, k)
        for key, source in ref["nodes"].items():
            step = by_id[mapped(key)]
            need(all(step[p] == source[p] for p in ("name","board","detail","out","sub","icon")), "template step")
        for a, b in ref["links"]:
            need(mapped(b) in children[mapped(a)], "lost template dependency")
        expected = [dict(board=i, owner=owner, name=ref["boards"][i][0])
                    for i, owner in enumerate(("ideas", "build", "control"), 1)]
        need(doc["subflows"] == expected and all(type(s["board"]) is int for s in doc["subflows"]),
             "subflow owners or private budgets")
    elif profile == "legacy-ui":
        ref = parse((TEMPLATES/"two-gates.json").read_bytes())
        need(doc["subflows"] == [] and all(s["board"] == 0 for s in steps), "legacy boards")
        for source in ref["nodes"]:
            step = by_id[source["id"]]
            need(step["name"] == source["title"] and step["detail"] == source["body"] and
                 step["sub"] == source["source"] and step["icon"] == source["icon"], "legacy step")
        mapping = {"g1": "design", "g2": "delivery"}
        for edge in ref["edges"]:
            a, b = (mapping.get(edge[k], edge[k]) for k in ("from", "to"))
            if b == "node-wireframe":
                need("requirements" in children[a] and b in children["requirements"], "missing new review")
            else:
                need(b in children[a], "missing legacy edge")
    else:
        need(doc["subflows"] == [] and all(s["board"] == 0 for s in steps), "blank boards")
        need(profile == "blank" and all(i in GATES or i.startswith("step-") for i in by_id), "unexpected profile")
    for field in ("resources", "annotations"):
        entries = doc[field]
        need(len({n["id"] for n in entries}) == len(entries), "duplicate reference")
        need(all(n["target"] in by_id and type(n["locked"]) is bool for n in entries), "bad reference")
    return by_id


def module_sources(modules, profile):
    if profile == "blank":
        return
    originals = parse((TEMPLATES/"two-gates.json").read_bytes())["modules"]
    for item, original, target in zip(modules, originals, MODULE_TARGETS[profile], strict=True):
        need(item["id"] == original["id"] and item["source"] == original["source"] and
             item["version"] == MODULE_REVISION and item["target"] == target and
             item["body"] == original["body"] and item["condition"] == "always", "base module source")
        need(item["after"] == ([original["after"]] if original["after"] else []), "module dependency")


def review(doc):
    need(set(doc) == set("schema policyVersion profile id title revision graph layout subflows groups "
                         "annotations resources dependencies conditions modules rules budget approvalPolicy".split()), "fields")
    need(doc["schema"] == "unravel-workflow/1" and doc["policyVersion"] == "owner-review/1", "version")
    need(doc["approvalPolicy"] == [dict(id=k, owner=True, status="pending") for k in GATES], "approval policy")
    # Python numeric equality alone would let owner=1 impersonate a JSON boolean.
    need(all(gate["owner"] is True for gate in doc["approvalPolicy"]), "owner flag")
    need(set(doc["budget"]) == {"rounds", "repeat", "stale", "pivots", "time", "tokens"}, "budget fields")
    need(set(doc["conditions"]) == {"scope"} and
         (doc["profile"] == "ui-design" or doc["conditions"]["scope"] == "full"), "conditions")
    need(type(doc["revision"]) is int and doc["revision"] >= 0, "revision")
    for f, lo, hi in (("rounds", 1, 8), ("repeat", 1, 2), ("stale", 1, 2), ("pivots", 0, 2),
                      ("time", 0, 999999999), ("tokens", 0, 999999999)):
        value = doc["budget"][f]
        need(type(value) is int and lo <= value <= hi, "budget")
    nodes = graph(doc)
    modules = doc["modules"]
    rules = doc["rules"]
    need(tuple(m["id"] for m in modules) == (() if doc["profile"] == "blank" else CORE), "base module list")
    need(all(c["target"] in nodes for c in modules+rules), "check targets")
    need(all(m["level"] == ("advisory" if m["id"] == "m4" else "required") for m in modules), "base levels")
    module_sources(modules, doc["profile"])
    counts = dict(required=0, advisory=0, omit=0, na=0)
    if doc["profile"] == "ui-design":
        need(tuple(r["id"] for r in rules) == CONFIG, "rule list")
        scope = doc["conditions"]["scope"]
        need(scope in ("full","project","search"), "scope")
        off = {"full": set(), "project": {"pending","empty","motion"}, "search": {"motion"}}[scope]
        for i, rule in enumerate(rules):
            key, choice = rule["id"], rule["level"]
            need(rule["target"] == RULE_TARGETS[i] and rule["source"] == RULE_SOURCES[i // 3] and
                 rule["after"] == [], "rule origin or routing")
            need(choice in ("required","advisory","omit"), "level")
            need(rule["condition"] == {"pending":"async","empty":"search","motion":"motion"}.get(key,"always"),
                 "rule condition")
            need(rule["version"] == "ui-checks/1", "rule revision")
            if key in ("names","narrow"):
                need(choice == "required", "required rule weakened")
            counts["na" if key in off and choice != "omit" else choice] += 1
    elif doc["profile"] == "legacy-ui":
        ids = {r["id"] for r in rules}
        need(len(ids) == len(rules) and (not ids or {"mix5","mix7"} <= ids <= {"mix5","mix7","mix9"}), "legacy donors")
        donors = {item["id"]: item for item in parse((TEMPLATES/"donors.json").read_bytes())}
        for r in rules:
            src = donors[r["id"]]
            need(r["target"] == src["node"] and r["version"] == src["blob"] and r["body"] == src["body"]
                 and r["source"] == src["source"] and r["condition"] == "always"
                 and r["after"] == ([src["after"]] if src["after"] else []), "legacy donor source")
            need(r["level"] == ("advisory" if r["id"] == "mix9" else "required"), "legacy rule")
            counts[r["level"]] += 1
    else:
        need(not rules, "unexpected rules")
    return counts


def archive_check(doc, path, light):
    folder = {"ui-design":"ui-design-composite", "legacy-ui":"ui-design-migrated", "blank":"composed-workflow"}[doc["profile"]]
    expected = ["SKILL.md","LICENSE"]
    if not light:
        expected += ["workflow.json","references/flow.md","references/rules.md",
                     "references/dependencies.md","references/provenance.json"]
    need(path.stat().st_size <= 12 * 1024**2, "oversized package")
    with ZipFile(path) as z:
        need(z.namelist() == sorted(folder+"/"+n for n in expected), "archive file set or order")
        need(all(i.compress_type == ZIP_STORED and i.file_size <= 2*1024**2 for i in z.infolist()),"archive sizes")
        need(z.testzip() is None, "ZIP checksum")
        entry = z.read(folder+"/SKILL.md").decode("utf-8")
        need(entry.startswith("---\nname: "+folder+"\n") and re.search(r"^description: .+",entry,re.M), "frontmatter")
        need(all(key in entry.lower() for key in (*GATES,"trusted","pending")), "missing host boundary")
        need(f"Draft revision {doc['revision']} · {doc['policyVersion']} · {'light' if light else 'full'} package" in entry,
             "revision or policy")
        if light:
            need("\nWorkflow ID — "+doc["id"]+"\n" in entry, "different light workflow")
        content = entry if light else z.read(folder+"/references/flow.md").decode()
        for step in doc["graph"]["nodes"]:
            need("### "+step["id"]+" · " in content, "missing step")
            if step["out"]:
                need("Expected output — "+step["out"]+"\n" in content, "missing step output")
        for note in doc["annotations"]:
            if note["locked"]:
                lines = note["text"].replace("\r\n", "\n").replace("\r", "\n").split("\n")
                note_text = "\n".join("> "+line.replace("<", "&lt;").replace(">", "&gt;") for line in lines)
                need("Locked decision ("+note["id"]+")\n\n"+note_text+"\n" in content, "missing or changed lock")
        assets = entry if light else z.read(folder+"/references/dependencies.md").decode()
        for item in doc["resources"]:
            if item["locked"]:
                need("Locked reference "+item["id"]+" at "+item["target"]+"\n" in assets, "missing resource lock")
        if not light:
            need(parse(z.read(folder+"/workflow.json")) == doc, "embedded workflow mismatch")
            p = parse(z.read(folder+"/references/provenance.json"))
            need(p["revision"] == doc["revision"] and p["approvals"] == p["evidence"] == [], "package authority")
        return dict(files=len(expected), sha256=hashlib.sha256(path.read_bytes()).hexdigest())


def main():
    p=argparse.ArgumentParser(description="Independent workflow, approval-path and package checks")
    p.add_argument("workflow",type=Path)
    p.add_argument("--base",type=Path)
    p.add_argument("--full",type=Path)
    p.add_argument("--light",type=Path)
    args=p.parse_args()
    w=parse(args.workflow.read_bytes())
    report=dict(status="PASS",authorized=False,profile=w["profile"],revision=w["revision"],counts=review(w),
                scope="Independent structure and content checks. No execution, owner decision or identity validation.")
    if args.base:
        a=parse(args.base.read_bytes())
        review(a)
        need(a["id"] == w["id"] and w["revision"] == a["revision"]+1 and w["profile"] == a["profile"],"base")
        for field in ("annotations","resources"):
            for item in a[field]:
                if item["locked"]:
                    need(item in w[field], "changed lock")
    if args.full:
        report["full"]=archive_check(w,args.full,False)
    if args.light:
        report["light"]=archive_check(w,args.light,True)
    print(json.dumps(report))


if __name__ == "__main__":
    try:
        main()
    except OSError as error:
        print(json.dumps(dict(status="ERROR",error=type(error).__name__,authorized=False)))
        sys.exit(2)
    except (ValueError,KeyError,IndexError,TypeError,BadZipFile,RecursionError) as error:
        print(json.dumps(dict(status="FAIL",reason=str(error)[:180],authorized=False)))
        sys.exit(1)
