import { parseJSON, record, requireThat, shape } from '../src/compose/data.ts'
import { combine, fileName, forSharing, parseLibrary, project, serializeLibrary } from '../src/visual/library-data.ts'
import { remoteLibrary, repositoryPath, pullNumber, sha } from '../src/visual/library-remote.ts'

export type Api=(path:string,method?:'GET'|'POST'|'PATCH',body?:object)=>Promise<unknown>

export async function publishSelection(raw:string,api:Api,ownerMode=false) {
  const input=parseJSON(raw)
  shape(input,'confirm items head','sync request')
  requireThat(input.confirm==='Share publicly on '+project,'Public sharing confirmation required.')
  const expected=sha(input.head)
  const selected=parseLibrary(JSON.stringify({schema:'unravel-library/1',items:input.items}))
  forSharing(selected)
  const account=await api('/user')
  record(account,'GitHub user')
  requireThat(account.login==='unraveltao','Sign in as the repository owner.')
  const current=await remoteLibrary(path=>api(repositoryPath+path),ownerMode)
  requireThat(expected===current.head,'GitHub changed. Load the Library again and review the new version.')
  const items=combine(current.items,selected)
  requireThat(items.length>current.items.length,'These items are already on GitHub.')
  const content=serializeLibrary(items)
  const tree=await api(repositoryPath+'/git/trees','POST',{
    base_tree:current.tree,tree:[{path:fileName,mode:'100644',type:'blob',content}]
  })
  record(tree,'new tree')
  const commit=await api(repositoryPath+'/git/commits','POST',{
    message:'Add selected shared Library items',parents:[current.head],tree:sha(tree.sha)
  })
  record(commit,'new commit')
  const next=sha(commit.sha)
  const ref='refs/heads/'+current.branch
  if(current.number){
    // Recheck draft status after object creation, then permit fast-forward only.
    const latest=await api(repositoryPath+'/pulls/'+current.number)
    record(latest,'pull request')
    record(latest.head,'draft head')
    requireThat(latest.state==='open'&&latest.draft===true&&latest.head.sha===expected&&
      latest.head.ref===current.branch,'Draft changed. Reload before sharing.')
    const updated=await api(repositoryPath+'/git/'+ref,'PATCH',{sha:next,force:false})
    checkRef(updated,ref,next)
    return {number:current.number,head:next}
  }
  // A deterministic new ref makes competing first writers fail closed.
  const created=await api(repositoryPath+'/git/refs','POST',{ref,sha:next})
  checkRef(created,ref,next)
  try{
    const pr=await api(repositoryPath+'/pulls','POST',{
      title:'Review additions to the shared Skills Library',base:'main',head:current.branch,draft:true,
      body:'Selected public links and saved workflows for owner review. No automated merge or deployment.'
    })
    record(pr,'draft')
    requireThat(pr.draft===true,'Draft was not confirmed.')
    return {number:pullNumber(pr.number),head:next}
  }catch{
    throw Error('The public branch '+current.branch+' was created. Check GitHub and open a draft from that branch if missing. Do not resubmit.')
  }
}

function checkRef(response:unknown,expected:string,head:string) {
  record(response,'reference')
  record(response.object,'reference target')
  requireThat(response.ref===expected&&response.object.sha===head,'Check the remote branch before retrying.')
}
