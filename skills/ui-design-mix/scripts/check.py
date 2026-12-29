"""Check a local evidence bundle without granting approval."""
import hashlib
import json
import sys
from pathlib import Path

def intact(root, obj, revision):
    if not isinstance(obj, dict) or not revision or obj.get("revision") != revision:
        return False
    rel = obj.get("file")
    if not isinstance(rel, str) or not rel or Path(rel).is_absolute():
        return False
    path = (root / rel).resolve()
    if not path.is_relative_to(root) or not path.is_file() or path.stat().st_size == 0:
        return False
    digest = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(65536), b""):
            digest.update(chunk)
    return digest.hexdigest() == obj.get("sha256")

def check(path):
    root = path.resolve().parent
    data = json.loads(path.read_text(encoding="utf-8"))
    flow = json.loads((Path(__file__).resolve().parents[1] / "references/workflow.json").read_text(encoding="utf-8"))
    gate, rev, checks = data["gate"], data["revision"], data["checks"]
    if type(gate) is not int or gate not in (1, 2) or not isinstance(rev, str) or not rev.strip() or not isinstance(checks, dict):
        raise ValueError("invalid manifest")
    rules = flow["gates"][gate-1]
    required = set(rules["required"] + rules["group"]["ids"])
    if not rules["requireOwner"] or not required or rules["group"]["match"] != "all":
        raise ValueError("unsupported policy")
    modules = {m["id"]: m for m in flow["modules"] if m["gate"] == gate-1}
    if set(modules) != required | set(rules["advisory"]):
        raise ValueError("incomplete gate")
    def passed(key, seen=()):
        if key in seen:
            raise ValueError("cyclic dependency")
        rec = checks.get(key)
        dep = modules[key].get("after")
        return intact(root, rec, rev) and rec.get("status") == "pass" and (not dep or passed(dep, seen+(key,)))
    blocked = [k for k in sorted(required) if not passed(k)]
    advice = [k for k in rules["advisory"] if not passed(k)]
    if gate == 2 and (not isinstance(data.get("designRevision"), str) or not data["designRevision"].strip() or not intact(root, data.get("designApproval"), data["designRevision"])):
        blocked.append("designApproval")
    print(json.dumps(dict(gate=gate, revision=rev, blocked=blocked, advisory=advice,
                          state="blocked" if blocked else "ready_for_owner_review", approved=False)))
    return int(bool(blocked))

if __name__ == "__main__":
    try:
        if len(sys.argv) != 2:
            raise ValueError("expected manifest path")
        sys.exit(check(Path(sys.argv[1])))
    except (OSError, ValueError, RuntimeError, TypeError, AttributeError, KeyError, IndexError) as error:
        print(json.dumps({"state":"invalid", "error":str(error), "approved":False}))
        sys.exit(2)
