"""Black-box trial using a disposable workspace and two pinned Skill packages."""
import copy
import hashlib
import json
import shutil
import sqlite3
import subprocess
import sys
import tempfile
import zipfile
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

HERE = Path(__file__).resolve().parent
PY = sys.executable
results = []


def write(path, value):
    path.write_text(json.dumps(value, indent=2), encoding="utf-8")
    return path


def observe(case, actual):
    print("CHECK", case, actual, flush=True)
    results.append(dict(case=case, observed=actual))


def run(root, tmp, out, codex):
    db = tmp / "history.db"
    prefix = [PY, HERE/"compose.py", "--root", root, "--db", db]

    def cli(*args, want="PASS", reason=""):
        proc = subprocess.run([*prefix, *args], cwd=tmp, text=True, capture_output=True)
        assert proc.stdout, proc.stderr
        result = json.loads(proc.stdout)
        assert result["status"] == want and proc.returncode == {
            "PASS": 0, "FAIL": 1, "ERROR": 2, "UNKNOWN": 3}[want], (args, result)
        assert reason in result.get("reason", ""), (args, result)
        return result

    plan = json.loads((HERE/"plan.json").read_bytes())
    proposed = tmp/"proposed.json"
    sources = tmp/"sources"
    for name in ["ui-design", "ui-design-mix"]:
        shutil.copytree(root/"skills"/name, sources/"skills"/name)
    shutil.copy(root/"LICENSE", sources)
    sentinel = tmp/"executed"
    (sources/"skills/ui-design-mix/scripts/unused.py").write_text(
        "from pathlib import Path\nPath(" + repr(str(sentinel)) + ").touch()")
    prefix[3] = sources
    listing = cli("inspect")
    assert {c["id"] for c in listing["candidates"]} == {"mix5", "mix7", "mix9"}
    assert "review" in listing["unstructuredText"]
    observe("A01 explicit modules only", [len(listing["base"]), len(listing["candidates"])])
    validation = cli("validate", HERE/"plan.json")
    assert "m4" in validation["gates"][0]["advisory"]
    assert len(set(validation["cases"])) == 10
    cli("apply", HERE/"plan.json", "--base", "0")
    manual = copy.deepcopy(plan)
    manual["notes"]["node-keyboard"] = "Focus must return to Swap after Back."
    manual["locks"].append("node-keyboard")
    cli("apply", write(proposed, manual), "--base", "1")
    conflict = cli("apply", HERE/"plan.json", "--base", "1", want="FAIL", reason="stale")
    assert conflict["current"] == 2 and conflict["changed"]["notes"] == manual["notes"]
    cli("apply", HERE/"plan.json", "--base", "2", want="FAIL", reason="locked")
    observe("A02 stale write and lock", conflict["current"])
    with ThreadPoolExecutor(2) as pool:
        calls = [pool.submit(subprocess.run, [*prefix, "apply", proposed, "--base", "2"],
                             capture_output=True, cwd=tmp) for _ in range(2)]
        responses = [json.loads(f.result().stdout) for f in calls]
    assert sorted(r["status"] for r in responses) == ["FAIL", "PASS"]
    assert any(r.get("current") == 3 for r in responses)
    observe("A02 concurrent writers", "one commit, one conflict")

    for edge, why in [(["node-brief","node-build"],"bypass g1"),
                      (["node-tests","node-release"],"bypass g2"),
                      (["node-brief","node-review"],"bypass g1"),
                      (["node-release","node-brief"],"cycle")]:
        bad = dict(manual, edges=manual["edges"]+[edge])
        cli("apply", write(proposed,bad), "--base", "3", want="FAIL", reason=why)
        observe("A03 " + str(edge), why)
    for bad, why in [(dict(manual, edges=manual["edges"][:-1]), "remove"),
                     (dict(manual, approved=True), "approval"),
                     (dict(manual, select=["mix5"]), "required"),
                     (dict(manual, select=["mix5","mix7","mix8"]), "reuse denied"),
                     (dict(manual, gates=[]), "unsupported")]:
        cli("apply", write(proposed,bad), "--base", "3", want="FAIL", reason=why)
        observe("A03/A07/A08", why)
    weakened = json.loads((HERE/"profile.json").read_bytes())
    weakened["required"].remove("mix7")
    cli("--policy", write(tmp/"changed.json",weakened), "apply", HERE/"plan.json",
        "--base", "3", want="FAIL", reason="baseline changed")
    assert cli("show")["plan"] == manual
    with sqlite3.connect(db) as con:
        assert json.loads(con.execute("SELECT plan FROM revisions WHERE rev=1").fetchone()[0]) == plan
    observe("A07 policy drift", "refused, old revision preserved")
    ref = sources/"skills/ui-design/references/evidence.md"
    saved = ref.read_bytes()
    ref.unlink()
    cli("validate", HERE/"plan.json", want="FAIL", reason="missing")
    ref.write_bytes(saved+b"changed")
    cli("validate", HERE/"plan.json", want="FAIL", reason="unreviewed")
    ref.write_bytes(saved)
    cli("validate", tmp/"absent.json", want="ERROR")
    observe("A06 missing, changed, unreadable", ["FAIL","FAIL","ERROR"])

    archive = out/"ui-design.zip"
    cli("export", archive, "--base", "2", want="FAIL", reason="stale")
    export = cli("export", archive, "--base", "3")
    cli("verify", archive, "--base", "3")
    again = tmp/"second.zip"
    cli("export", again, "--base", "3")
    assert archive.read_bytes() == again.read_bytes()
    again.write_bytes(again.read_bytes()+b"x")
    cli("verify", again, "--base", "3", want="FAIL", reason="mismatch")
    assert not sentinel.exists()
    observe("A08 archive SHA256", export["sha256"])
    # The offline kit reproduces the reviewed archive without the checkout or live services.
    kit = out/"cli"
    kit.mkdir()
    for item in ("compose.py","profile.json","plan.json","ACCEPTANCE.md","README.md"):
        shutil.copy(HERE/item,kit/item)
    write(kit/"manual.json",manual)
    for item in json.loads((kit/"profile.json").read_bytes())["blobs"]:
        dst = kit/"inputs"/item
        dst.parent.mkdir(parents=True,exist_ok=True)
        shutil.copy(sources/item,dst)
    shutil.copy(sources/"LICENSE",kit/"LICENSE")
    offline = [PY, "compose.py", "--root", "inputs", "--db", str(tmp/"offline.db")]
    for n, plan_path in enumerate(("plan.json","manual.json","manual.json")):
        subprocess.run([*offline,"apply",plan_path,"--base",str(n)],cwd=kit,check=True)
    subprocess.run([*offline,"verify","../ui-design.zip","--base","3"],cwd=kit,check=True)
    observe("A08 offline reconstruction", "byte-identical")
    wd = tmp/"clean"
    wd.mkdir()
    subprocess.run(["git","init","-q"],cwd=wd,check=True)
    with zipfile.ZipFile(archive) as z:
        assert set(z.namelist()) == {"ui-design/"+n for n in (
            "SKILL.md","references/evidence.md","references/workflow.json",
            "scripts/check.py","references/provenance.json","LICENSE")}
        z.extractall(wd/".agents/skills")
    base = wd/".agents/skills/ui-design"
    flow = json.loads((base/"references/workflow.json").read_bytes())
    assert flow["approvalTransferred"] is False
    assert all(g["requireOwner"] for g in flow["gates"])
    assert any(a.get("locked") and a["text"] == manual["notes"]["node-keyboard"]
               for a in flow["annotations"])
    prov = json.loads((base/"references/provenance.json").read_bytes())
    assert prov["components"]["mix5"]["package"] == "ui-design-mix"
    assert len(prov["components"]) == 10
    subprocess.run([PY,HERE/"discover.py",wd,out,codex],check=True,cwd=tmp)
    observe("A08 Codex CLI", "discovered, no model call")

    example = root/"docs/workflow-design/examples"
    for name in ("challenge.html","DESIGN.md"):
        shutil.copy(example/name, out/name)
    subprocess.run(["node",HERE/"probe.mjs",out/"challenge.html",out],check=True,cwd=wd)
    observe("D1 live browser on offline sample", "swap, timeout, retry, stale, focus, narrow, names")

    def record(file, revision="Split-D1"):
        return dict(status="pass", revision=revision, file=file,
                    sha256=hashlib.sha256((out/file).read_bytes()).hexdigest())

    def check(name, manifest, expected, blocked):
        path = write(out/(name+".json"),dict(manifest,packageSHA256=export["sha256"]))
        local = cli("evidence", path, "--base", "3", want=expected)
        proc = subprocess.run([PY,"-I",base/"scripts/check.py",path],cwd=base,capture_output=True)
        result = json.loads(proc.stdout)
        assert proc.returncode == int(bool(blocked)), result
        assert not result["approved"] and not local["approved"]
        assert sorted(result["blocked"]) == sorted(blocked), result
        assert sorted(local["failed"]+local["missing"]) == sorted(blocked), local
        assert result["state"] == local["state"]
        write(out/(name+"-result.json"),dict(cli=local,portable=result))
        observe(name,[expected,result["state"],result["blocked"],result["advisory"]])
        return result

    records = {k:record(n) for k,n in dict(m1="DESIGN.md",m2="challenge.html",
               m3="keyboard.json",mix5="narrow.json",mix7="names.json").items()}
    design = dict(gate=1, revision="Split-D1", checks=records)
    skipped = dict(record("skipped.json"), status="fail")
    check("negative-skip",dict(design,checks=dict(records,m3=skipped)),"FAIL",["m3"])
    check("missing",dict(design,checks=dict(records,mix7=dict(status="pending"))),"UNKNOWN",["mix7"])
    check("bad-digest",dict(design,checks=dict(records,m3=dict(records["m3"],sha256="0"*64))),"FAIL",["m3"])
    check("wrong-version",dict(design,checks=dict(records,m3=dict(records["m3"],revision="old"))),"FAIL",["m3"])
    check("outside",dict(design,checks=dict(records,m3=dict(records["m3"],file="../other"))),"FAIL",["m3"])
    check("prerequisite",dict(design,checks=dict(records,m1=dict(status="fail"))),
          "FAIL",["m1","m2","m3","mix5","mix7"])
    stale_package = write(out/"different-package.json",dict(design,packageSHA256="0"*64))
    cli("evidence",stale_package,"--base","3",want="FAIL",reason="wrong composition")
    observe("A07 evidence for another archive","FAIL")
    actual = check("design", design, "PASS", [])
    subprocess.run([*offline,"evidence","../design.json","--base","3"],cwd=kit,check=True)
    assert actual["advisory"] == ["m4"]
    check("delivery-pending",dict(gate=2,revision="no-build",checks={}),"UNKNOWN",
          ["m5","m6","m7","m9","designApproval"])
    # Synthetic branch coverage in temporary files only, excluded from the review kit.
    original = out
    out = tmp/"synthetic"
    out.mkdir()
    (out/"fake").write_text("TEST ONLY. No approval or evidence.")
    tests = {k:record("fake","fixture") for k in ("m5","m6","m7","m9")}
    demo = dict(gate=2,revision="fixture",checks=tests,designRevision="test")
    check("synthetic-missing-approval",demo,"UNKNOWN",["designApproval"])
    demo["designApproval"] = record("fake","test")
    check("synthetic-ready",demo,"PASS",[])
    tests["m9"]["status"] = "fail"
    check("synthetic-failed-recovery",demo,"FAIL",["m9"])
    write(original/"results.json",dict(archive=export,observations=results,modelRequest=False,
                                       ownerApprovals=[],realDelivery="blocked"))


if __name__ == "__main__":
    root, out, codex = [Path(p).resolve() for p in sys.argv[1:]]
    out.mkdir()
    with tempfile.TemporaryDirectory() as tmp:
        run(root, Path(tmp), out, codex)
