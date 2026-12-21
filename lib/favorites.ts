import {boards,nameOK,type Repo,type Board,type Point} from './model'

export type Saved=Repo & {
  board:Board|'github'
  pushed?:string
  refreshedAt?:number
  trail?:Point[]
}
export type Account={id:number;login:string}
export type Snapshot={user:Account|null;favorites:Saved[];loginEnabled:boolean}
export const repoKey=(name:string)=>name.toLowerCase()
export const isDay=(value:string)=>/^\d{4}-\d{2}-\d{2}$/.test(value) &&
  Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0,10)===value

// Reconstruct the record instead of storing an arbitrary browser-provided object.
export function cleanItem(x:unknown):Saved|null {
  if(!x || typeof x!=='object')return null
  const item=x as Saved
  if(typeof item.name!=='string'||!nameOK(item.name)||(item.board!=='github'&&!boards.includes(item.board))||
    !Number.isSafeInteger(item.stars)||item.stars<0||typeof item.lang!=='string')return null
  const out:Saved={name:item.name,stars:item.stars,lang:item.lang.slice(0,64),board:item.board}
  if(typeof item.snapshot==='string'&&isDay(item.snapshot))out.snapshot=item.snapshot
  if(typeof item.desc==='string')out.desc=item.desc.slice(0,480)
  if(typeof item.pushed==='string'&&isDay(item.pushed))out.pushed=item.pushed
  if(item.board!=='github'&&Number.isSafeInteger(item.add))out.add=item.add
  if(Number.isSafeInteger(item.forks)&&typeof item.forks==="number"&&item.forks>=0)out.forks=item.forks
  return out
}

export function uniqueItems(items:unknown[]):Saved[] {
  const seen=new Set<string>()
  const output:Saved[]=[]
  for(const candidate of items){
    const item=cleanItem(candidate)
    if(!item||seen.has(repoKey(item.name)))continue
    seen.add(repoKey(item.name))
    output.push(item)
  }
  return output
}
