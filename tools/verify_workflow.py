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
        need([(s["owner"], s["board"]) for s in doc["subflows"]] ==
             [("ideas", 1), ("build", 2), ("control", 3)], "subflow owners")
    elif profile == "legacy-ui":
        ref = parse((TEMPLATES/"two-gates.json").read_bytes())
        mapping = {"g1": "design", "g2": "delivery"}
        for edge in ref["edges"]:
            a, b = (mapping.get(edge[k], edge[k]) for k in ("from", "to"))
            if b == "node-wireframe":
                need("requirements" in children[a] and b in children["requirements"], "missing new review")
            else:
                need(b in children[a], "missing legacy edge")
    else:
        need(profile == "blank" and all(i in GATES or i.startswith("step-") for i in by_id), "unexpected profile")
    for field in ("resources", "annotations"):
        entries = doc[field]
        need(len({n["id"] for n in entries}) == len(entries), "duplicate reference")
        need(all(n["target"] in by_id and type(n["locked"]) is bool for n in entries), "bad reference")
    return by_id


def review(doc):
    need(set(doc) == set("schema policyVersion profile id title revision graph layout subflows groups "
                         "annotations resources dependencies conditions modules rules budget approvalPolicy".split()), "fields")
    need(doc["schema"] == "unravel-workflow/1" and doc["policyVersion"] == "owner-review/1", "version")
    need(doc["approvalPolicy"] == [dict(id=k, owner=True, status="pending") for k in GATES], "approval policy")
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
    counts = dict(required=0, advisory=0, omit=0, na=0)
    if doc["profile"] == "ui-design":
        need(tuple(r["id"] for r in rules) == CONFIG, "rule list")
        scope = doc["conditions"]["scope"]
        need(scope in ("full","project","search"), "scope")
        off = {"full": set(), "project": {"pending","empty","motion"}, "search": {"motion"}}[scope]
        for rule in rules:
            key, choice = rule["id"], rule["level"]
            need(choice in ("required","advisory","omit"), "level")
            need(rule["condition"] == {"pending":"async","empty":"search","motion":"motion"}.get(key,"always"),
                 "rule condition")
            need(rule["version"] == "ui-checks/1", "rule revision")
            if key in ("names","narrow"):
                need(choice == "required", "required rule weakened")
            counts["na" if key in off and choice != "omit" else choice] += 1
    elif doc["profile"] == "legacy-ui":
        ids = {r["id"] for r in rules}
        need(not ids or {"mix5","mix7"} <= ids <= {"mix5","mix7","mix9"}, "legacy donors")
        for r in rules:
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
        need("Draft revision "+str(doc["revision"])+" ·" in entry, "revision")
        content = entry if light else z.read(folder+"/references/flow.md").decode()
        for note in doc["annotations"]:
            if note["locked"]:
                need("Locked decision ("+note["id"]+")" in content, "missing lock")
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
