import {ownerRequest} from '../server/owner.ts'

export default {
  async fetch(request:Request) {
    if(process.env.VERCEL_ENV!=='preview'||!process.env.SKILLS_OWNER_SESSION_KEY||!process.env.VERCEL_URL){
      return Response.json({error:'Owner login is disabled for this deployment.'},{status:503,headers:{'Cache-Control':'no-store'}})
    }
    const {SKILLS_APP_ID:id,SKILLS_APP_SLUG:slug,SKILLS_CLIENT_ID:client,SKILLS_CLIENT_SECRET:secret}=process.env
    const app=id&&slug&&client&&secret?{id:Number(id),slug,client,secret}:undefined
    return ownerRequest(request,{host:process.env.VERCEL_URL,key:process.env.SKILLS_OWNER_SESSION_KEY,app})
  }
}
