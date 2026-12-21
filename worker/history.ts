import {db,countsFor} from '../lib/boards'
import {nameOK,dailyKey,type Point} from '../lib/model'
import {request,countDays} from '../lib/provider'
export async function GET(req:Request){
 const params=new URL(req.url).searchParams
 const name=params.get('name')||'',day=params.get('day')||dailyKey()
 if(!nameOK(name)||!/^\d{4}-\d\d-\d\d$/.test(day)||!Number.isFinite(Date.parse(day)))return new Response(null,{status:400})
 const totals=await countsFor(name,day)
 if(!totals.length)return Response.json({totals,points:[]},{headers:{'Cache-Control':'private, max-age=300'}})
 const key=name.toLowerCase()
 const old=await db().prepare('SELECT at,points FROM series WHERE name=?').bind(key).first<{at:number;points:string}>()
 let points:Point[]=old?JSON.parse(old.points):[]
 if(!old||old.at<Date.now()-(points.length?14400000:900000)){
  try{
   const res=await request('https://api.github.com/repos/'+name+'/stargazers/history?per_page=6',4500)
   const newer=countDays(await res.json(),new Date().toISOString().slice(0,10))
   if(newer.length)points=newer
  }catch{}
  await db().prepare('INSERT OR REPLACE INTO series(name,at,points) VALUES(?,?,?)').bind(key,Date.now(),JSON.stringify(points)).run()
 }
 return Response.json({totals,points:points.filter(([d])=>d<=day)},{headers:{'Cache-Control':'private, max-age=300'}})
}
