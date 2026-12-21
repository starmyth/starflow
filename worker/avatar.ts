import {request} from '../lib/provider'
export async function GET(req:Request){
 const name=new URL(req.url).searchParams.get('u')||''
 if(!/^[a-zA-Z0-9][a-zA-Z0-9-]{0,38}$/.test(name))return new Response(null,{status:400})
 try{
  const res=await request('https://github.com/'+name+'.png?size=80',4500)
  const type=res.headers.get('content-type')||''
  if(/^image\/(png|jpeg|webp|gif)/i.test(type))return new Response(res.body,{headers:{'Content-Type':type,'Cache-Control':'public,max-age=86400','X-Content-Type-Options':'nosniff'}})
 }catch{}
 return new Response(null,{status:404,headers:{'Cache-Control':'private, max-age=1800'}})
}
