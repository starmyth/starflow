import {nameOK} from './model'
import type {Saved} from './favorites'

export type Scope='github'|'history'
export type Query={
  scope:Scope
  q:string
  lang:string
  stars:number
  days:number
  sort:'best'|'stars'|'updated'
  page:number
}
export const pageSize=20
export const githubLimit=1000
export type Result=Saved & {appearances?:number}
export type Results={items:Result[];total:number;partial?:boolean;exact?:boolean}
export const defaults=(scope:Scope):Query=>({scope,q:'',lang:'',stars:0,days:0,sort:'best',page:1})

// Never forward a pasted URL, its query parameters, credentials or a fragment.
export function repository(input:string):string|null {
  let value=input.trim()
  const url=value.match(/^(?:https?:\/\/)?(?:www\.)?github\.com\/([^/?#\s]+\/[^/?#\s]+)(?:[/?#].*)?$/i)
  if(url)value=url[1]
  else if(/[\s?#]/.test(value))return null
  value=value.replace(/\/$/,'').replace(/\.git$/i,'')
  return nameOK(value)?value:null
}
export function normalize(input:unknown):Query|null {
  if(!input||typeof input!=='object')return null
  const {scope,q,lang,stars,days,sort,page}=input as Query
  if(!['github','history'].includes(scope)||typeof q!=='string'||q.length>2048||
    typeof lang!=='string'||lang.length>40||!/^[-\w#+. ]*$/.test(lang)||
    !Number.isSafeInteger(stars)||stars<0||stars>1e9||![0,7,30,90,365].includes(days)||
    !['best','stars','updated'].includes(sort)||!Number.isSafeInteger(page)||page<1||
    page>(scope==='github'?githubLimit/pageSize:1000000))return null
  const name=repository(q)
  if(!name&&(/:\/\/|^\s*(?:www\.)?github\.com\/|@|[\x00-\x1f]/i.test(q)||q.length>180))return null
  const text=name||q.trim()
  if(scope==='github'&&!text&&!lang.trim()&&!stars&&!days)return null
  return {scope,q:text,lang:lang.trim(),stars,days,sort,page}
}
