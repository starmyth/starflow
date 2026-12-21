'use client'
import React,{useEffect,useState,useRef} from 'react'
import {Bookmark,Check,ChevronDown,ChevronLeft,ChevronRight,Info, X,Star,GitFork,History} from 'lucide-react'
import {type Point,type Row,srcURL,srcText,number,delta,rate,names,prettyDay,dailyKey} from '@/lib/model'
import {describe} from '@/lib/describe'
import type {Saved} from '../lib/favorites'

const colors:Record<string,string>={TypeScript:'#3178c6',JavaScript:'#f1da3c',Python:'#3572a5',Rust:'#db906d','C++':'#f34b7d',Go:'#00add8',HTML:'#e34c26',Java:'#b07219',Kotlin:'#a97bff',Shell:'#89c44c',C:'#555',Dart:'#00b4ab',Swift:'#f05138','C#':'#178600',Ruby:'#a90f16',Vue:'#41b883',PHP:'#4f5d95',CSS:'#683b7e',Markdown:'#5867a4','Jupyter Notebook':'#da5b0b',Lua:'#0b16a1'}
export function Language({lang}:{lang:string}){
 return <span className="language">{lang?<><span style={{background:colors[lang]||'#a1a2ba'}}/>{lang}</>:'—'}</span>
}
export function Mark({n}:{n:number}){
 if(n>3)return <span className="numRank">{n}</span>
 const [b,c,d]=[['#dc8f00','#ffd044','#fff4a0'],['#8290a9','#c6d1e2','#f2f7ff'],['#bf6e37','#f1a36c','#ffe1aa']][n-1]
 return <svg viewBox="0 0 26 30" width="28" height="32" aria-label={'第 '+n+' 名'} role="img" shapeRendering="crispEdges">
  <path d="M3 16h20v13h-4v-2h-3v-2h-6v2H7v2H3z" fill={['#f06045','#6d8ad4','#e38654'][n-1]}/>
  <path d="M11 20h4v7h-4z" fill="var(--panel)"/>
  <path d="M7 1h12v2h3v3h2v3h2v8h-2v3h-3v2h-3v2H8v-2H5v-2H2v-3H0V9h2V6h2V3h3z" fill={b}/>
  <path d="M8 3h10v2h3v3h2v9h-2v2h-3v2H8v-2H5v-2H3V8h2V5h3z" fill={c}/>
  <path d="M8 3h10v2H8v2H6v2H4V6h2V5h2z" fill={d}/>
  <path d={['M12 7h3v9h2v2H9v-2h3v-6H9V9h3z','M9 7h7v2h2v4h-3v1h-3v2h6v2H8v-5h3v-1h4V9h-4v1H9z','M9 7h8v2h1v3h-2v1h2v4h-2v1H8v-2h7v-2h-4v-3h4V9H9z'][n-1]} fill={['#945100','#54647e','#93471e'][n-1]}/>
 </svg>
}
export function Avatar({name}:{name:string}){
 const user=name.split('/')[0]
 const hash=Array.from(user).reduce((a,c)=>a*11%360+c.charCodeAt(0),0)%360
 const [miss,setMiss]=useState(0)
 return <span className="avatar" aria-hidden style={{background:'hsl('+hash+' 48% 45%)'}}>{user.charAt(0).toUpperCase()}
 {miss<2&&<img style={{opacity:0}} ref={el=>{if(el?.complete&&el.naturalWidth)el.style.opacity='1'}} onLoad={e=>{e.currentTarget.style.opacity='1'}} alt="" width="42" height="42" decoding="async" loading="lazy" referrerPolicy="no-referrer" src={miss===0?'/api/avatar?u='+user:'https://github.com/'+user+'.png?size=80'} onError={()=>setMiss(v=>v+1)}/>}</span>
}
export function Menu({value,options,change,icon,label,kind=''}:{value:string;options:string[];change:(s:string)=>void;icon:React.ReactNode;label:string;kind?:string}){
 const [open,toggle]=useState(false)
 const box=useRef<HTMLDivElement>(null)
 const btn=useRef<HTMLButtonElement>(null)
 useEffect(()=>{
  if(!open)return
  function click(e:Event){if(!box.current?.contains(e.target as Node))toggle(false)}
  function esc(e:KeyboardEvent){if(e.key==='Escape'){toggle(false);btn.current?.focus()}}
  document.addEventListener('pointerdown',click)
  document.addEventListener('keydown',esc)
  document.addEventListener('focusin',click)
  return ()=>{document.removeEventListener('pointerdown',click);document.removeEventListener('keydown',esc);document.removeEventListener('focusin',click)}
 },[open])
 return <div ref={box} className={'menu '+kind}>
  <button className="chooser" aria-label={label+'，'+value} aria-expanded={open} ref={btn} onClick={()=>toggle(!open)}>{icon}<span>{value}</span><ChevronDown size={16}/></button>
  {open&&<div className="pop">{options.map(o=><button key={o} onClick={()=>{change(o);toggle(false);btn.current?.focus()}} className={o===value?'chosen':''}>{kind==='langs'&&o!=='全部语言'&&o!=='未标注'?<Language lang={o}/>:o}{o===value&&<Check size={15}/>}</button>)}</div>}
 </div>
}
export function Pager({count,page,size,change}:{count:number;page:number;size:number;change:(v:number)=>void}){
 const max=Math.ceil(count/size)
 return <div className="pager"><span>共 {count} 个仓库</span>{max>1&&<div>
 <button className="square" disabled={page===1} onClick={()=>change(page-1)} aria-label="上一页"><ChevronLeft size={17}/></button>
 {Array.from({length:max},(_,i)=>i+1).filter(n=>n===1||n===max||Math.abs(n-page)<=1).map((n,i,ns)=><React.Fragment key={n}>{i>0&&ns[i-1]<n-1&&<span>…</span>}<button aria-current={page===n?'page':undefined} className={'square '+(page===n?'chosen':'')} onClick={()=>change(n)}>{n}</button></React.Fragment>)}
 <button className="square" disabled={page===max} onClick={()=>change(page+1)} aria-label="下一页"><ChevronRight size={17}/></button>
 </div>}</div>
}
export function Dialog({close,children,title}:{close:()=>void;children:React.ReactNode;title:string}){
 const ref=useRef<HTMLDialogElement>(null)
 useEffect(()=>{
  const d=ref.current!
  d.showModal()
  const before=document.body.style.overflow
  document.body.style.overflow='hidden'
  return ()=>{d.close();document.body.style.overflow=before}
 },[])
 return <dialog ref={ref} onCancel={close} aria-label={title} onClick={e=>{if(e.target===ref.current)close()}}><div className="inner">
 <button className="square close" aria-label="关闭" onClick={close}><X size={20}/></button>{children}
 </div></dialog>
}
function Chart({list,counts}:{list:Point[];counts:boolean}){
 const [at,focus]=useState(-1)
 const data=list.map(p=>p[1])
 const pick=list[at]||list.at(-1)!
 const hi=Math.max(1,...data),lo=counts?Math.min(...data):0
 const id='fillArea'
 const x=(i:number)=>14+452*(list.length>1?i/(list.length-1):.5)
 const y=(n:number)=>hi===lo?70:132-116*((n-lo)/(hi-lo))
 const line=list.map(([_,v],i)=>[x(i),y(v)].join(',')).join(' ')
 return <div className="plot">
 <div><span>{pick[0]}</span><strong>{counts?'累计 ':'新增 '}{number(pick[1])} Star</strong></div>
 <svg viewBox="0 0 480 146" preserveAspectRatio="none" role="img" aria-label={counts?'各次快照中记录的累计 Star':'每日新增 Star 变化'} onPointerLeave={()=>focus(-1)} onPointerMove={e=>{const r=e.currentTarget.getBoundingClientRect();focus(Math.max(0,Math.min(list.length-1,Math.round((((e.clientX-r.left)/r.width)*480-14)/452*(list.length-1)))))}}>
 <defs><linearGradient id={id} x1="0" y1="0" x2="0" y2="100%"><stop stopColor="var(--accent)" stopOpacity=".22"/><stop offset="1" stopColor="var(--accent)" stopOpacity=".012"/></linearGradient></defs>
 {[16,54,93,132].map(n=><path key={n} d={'M14 '+n+'h452'} stroke="var(--line)" strokeDasharray="4 4"/>)}
 {!counts?list.map(([d,v],i)=><rect key={d} x={x(i)-Math.min(8,168/list.length)} y={y(v)} width={Math.min(16,336/list.length)} height={132-y(v)} rx="2" fill="var(--accent)" opacity={pick[0]===d?1:.45}/>):<>
 <polygon points={'14,132 '+line+' 466,132'} fill="url(#fillArea)"/><polyline points={line} fill="none" stroke="var(--accent)" strokeWidth="2.5" strokeLinejoin="round"/>
 {list.map(([d,v],i)=><circle key={d} cx={x(i)} cy={y(v)} r={pick[0]===d?5:3} fill="var(--accent)" stroke="var(--panel)" strokeWidth="1.5"/>)}</>}
 </svg>
 <div className="dates"><span>{list[0][0].slice(5)}</span><span>{list.at(-1)![0].slice(5)}</span></div>
 <details><summary>查看逐日数据</summary><div className="values">{list.toReversed().map(([d,n])=><div key={d}><span>{d}</span><b>{number(n)}</b></div>)}</div></details>
 </div>
}
export function Details({busy,notice,repo,saved,save,close}:{busy:boolean;notice:string;repo:Saved;saved:boolean;save:()=>void;close:()=>void}){
 const [history,setHistory]=useState<{totals:Point[];points:Point[]}|null>(null)
 const [counts,setCounts]=useState(false)
 const day=repo.snapshot||dailyKey()
 const direct=repo.board==='github'||!!repo.trail?.length
 useEffect(()=>{
  if(direct){
   setHistory({points:[],totals:repo.trail||[]});setCounts(true)
   return
  }
  const ctrl=new AbortController()
  fetch('/api/history?name='+encodeURIComponent(repo.name)+'&day='+day,{signal:ctrl.signal}).then(r=>r.json() as Promise<{totals:Point[];points:Point[]}>).then(h=>{setHistory(h);setCounts(!h?.points?.length)}).catch(()=>{if(!ctrl.signal.aborted)setHistory({totals:[],points:[]})})
  return ()=>ctrl.abort()
 },[repo.name,day,direct,repo.trail])
 const series=counts?history?.totals:history?.points
 const summary=describe(repo.name,repo.desc)
 return <Dialog close={close} title={repo.name}>
 <div className="repoTitle"><Avatar name={repo.name}/><div><h2>{repo.name}</h2><div className="lineInfo"><Language lang={repo.lang}/><span>{day}</span>{!direct&&repo.forks!=null&&<span><GitFork size={15}/>{number(repo.forks)}</span>}</div></div></div>
 {summary&&<p>{summary}</p>}
 {repo.desc&&summary!==repo.desc&&<details><summary>查看仓库原文</summary><p>{repo.desc}</p></details>}
 <div className="figures">
 <div>Star 总数<b><Star size={17} className="yellow"/>{number(repo.stars)}</b></div>
 {direct?<><div>Fork 数<b>{repo.forks==null?'—':number(repo.forks)}</b></div>
 <div>最近推送<b className="pushDay">{repo.pushed||'—'}</b></div></>:<>
 <div>{repo.board==='top'?'较前一日':repo.board!=='github'&&names[repo.board]+'新增'}<b className="positive">{repo.add!=null?delta(repo.add):'—'}</b></div>
 <div>增长率<b>{rate(repo)}</b></div></>}
 </div>
 <div className="chartTitle"><h3>Star 变化</h3>{!!history?.points.length && history.totals.length>1&&<div className="segments"><button className={!counts?'active':''} onClick={()=>setCounts(false)}>每日新增</button><button className={counts?'active':''} onClick={()=>setCounts(true)}>累计快照</button></div>}</div>
 {!history?<div className="loading"><span className="spinner"/>正在读取历史数据</div>:series&&series.length>(counts?1:0)?<><Chart key={String(counts)} list={series} counts={counts}/><span className="hint">{counts?(direct?'显示云端收藏最近 30 个有记录的日期。':'仅显示收录该仓库的快照日期。'):'GitHub 星标历史中的每日计数，最多展示最近 30 个完整日。'}</span></>:<p className="waiting">{direct?'加入云端收藏后开始定期追踪，积累两次记录即可查看趋势。':'暂时没有足够的历史记录。积累两天快照后即可查看累计趋势。'}</p>}
 {notice&&<div role="status" className="detailStatus">{notice}</div>}
 <div className="dialogFoot"><button disabled={busy} className={'basic '+(saved?'chosen':'')} onClick={save}><Bookmark size={17} fill={saved?'currentColor':'none'}/>{saved?'已收藏':'收藏项目'}</button><a className="primary" href={'https://github.com/'+repo.name} target="_blank" rel="noreferrer">在 GitHub 打开</a></div>
 </Dialog>
}
export function About({row,close}:{row:Row;close:()=>void}){
 const collected=row.source.split(':')[1]||'0'
 const langs=['综合榜','Python','TypeScript','C++','Rust','JavaScript','Go','Java']
 const coverage=langs.filter((_,i)=>collected.includes(String(i)))
 return <Dialog title="数据说明" close={close}>
 <h2><Info size={21}/>数据说明</h2>
 <h3>涨星榜如何排名？</h3>
 <p>按 GitHub Trending 标注的日、周、月新增 Star 排序。定期读取综合榜和多个语言分榜，同名仓库去重后优先采用综合榜数字。只覆盖入选项目，语言筛选在收录范围内生效。</p>
 {row.source.startsWith('trending:')&&<p>{names[row.board]}榜收录了 {row.items.length} 个项目，来自{coverage.map((lang,i)=><React.Fragment key={lang}>{i?'、':''}<a href={'https://github.com/trending'+(lang==='综合榜'?'':'/'+encodeURIComponent(lang.toLowerCase()))+'?since='+row.board} target="_blank" rel="noreferrer">{lang}</a></React.Fragment>)}。</p>}
 <h3>增长率如何计算？</h3><p>新增 Star ÷（当前总数 − 新增 Star）。这是用榜单数字估算的相对增幅，未校正取消星标的影响。基数为零时不计算百分比。</p>
 <h3>搜索与收藏追踪</h3>
 <p>GitHub 全站搜索按需查询公开仓库。历史收录检索星流保存的榜单快照。云端收藏分批更新 Star 和 Fork 数，仅向 GitHub 查询公开仓库名。游客收藏留在本机。</p>
 <h3>总星榜与历史快照</h3>
 <p>总榜优先使用 GitHub 搜索返回的 100 个高星公开仓库。「较昨日」比较两个相邻日期的总数，缺少记录时显示横线。快照按北京时间归档，每天保留最后一次成功结果。</p>
 <p>页面可见时每 10 分钟检查一次。GitHub 可能有缓存或限流，更新失败时保留原有数据和时间。早期快照来自 GitHub Trending、Tierlist 和 GitHub Top Repos，收录范围较小。游客收藏只保存在当前浏览器中。登录 GitHub 后，账号收藏可跨设备同步，不会修改 GitHub Star。</p>
 <div className="source"><History size={16}/>{prettyDay(row.day)} · <a href={srcURL(row)} target="_blank" rel="noreferrer">{srcText(row)}</a></div>
 </Dialog>
}
