"""Offline discovery only. No API key or turn request."""
import hashlib
import json
import os
import queue
import subprocess
import sys
import threading
import time
from pathlib import Path

wd, out = Path(sys.argv[1]).resolve(), Path(sys.argv[2]).resolve()
base = wd / '.agents/skills/ui-design'
archive = out / 'ui-design.zip'
env = dict(PATH=os.environ['PATH'],HOME=str(wd.parent/'user'),CODEX_HOME=str(wd.parent/'codex'))
for name in ['HOME', 'CODEX_HOME']:
    Path(env[name]).mkdir()
exe=str(Path(sys.argv[3]).resolve())
version=subprocess.check_output([exe,'--version'],text=True,env=env).strip()
print('CODEX',version)
child=subprocess.Popen([exe,'app-server'],cwd=wd,env=env,text=True,stdin=subprocess.PIPE,stdout=subprocess.PIPE,stderr=subprocess.DEVNULL)
q=queue.Queue()
def pump():
    for line in child.stdout:q.put(line)
threading.Thread(target=pump,daemon=True).start()
def rpc(method,seq,params):
    child.stdin.write(json.dumps(dict(method=method,params=params,**({'id':seq} if seq else {})))+'\n')
    child.stdin.flush()
    if not seq:return
    until=time.time()+28
    while time.time()<until:
        reply=json.loads(q.get(timeout=28))
        if reply.get('id')==seq:
            assert 'result' in reply,str(reply.get('error'))[:300]
            return reply['result']
    raise TimeoutError(method)
try:
    rpc('initialize',1,{'clientInfo':{'name':'ui_design_probe','title':'UI Design','version':'1.0.0'},'capabilities':{'experimentalApi':True}})
    rpc('initialized',None,{})
    found=rpc('skills/list',2,{'cwds':[str(wd)],'forceReload':True})
    hits=[s for e in found['data'] for s in e.get('skills',[]) if s.get('name')=='ui-design']
    print("DISCOVERY",[(s['name'],s.get('enabled'),s.get('scope')) for s in hits],[(str(e.get('errors',[]))[:220]) for e in found['data']])
    assert any(s.get('enabled') and Path(s['path']).resolve()==(base/'SKILL.md').resolve() for s in hits), 'missing enabled skill'
    report=dict(version=version,skill='ui-design',enabled=True,source='.agents/skills/ui-design/SKILL.md',archiveSHA256=hashlib.sha256(archive.read_bytes()).hexdigest(),modelRequest=False)
    print('CHECK official Codex discovered ui-design from ZIP in isolated repository')
    (out/'codex-discovery.json').write_text(json.dumps(report,indent=2))
finally:
    child.terminate()
    child.wait(timeout=10)
