import {createRoot} from 'react-dom/client'
import Dashboard from './dashboard'
import type {PageData} from '../lib/model'
import './globals.css'
import './discover.css'

const root = createRoot(document.getElementById('root')!)
async function start(){
  try {
    const res=await fetch('/api/board',{signal:AbortSignal.timeout(14000)})
    if(!res.ok) throw new Error()
    const initial:PageData=await res.json()
    if(!initial.rows?.length)throw new Error()
    root.render(<Dashboard initial={initial}/>)
  } catch {
    root.render(<main className="startup">星流 · 暂时无法读取榜单<p>请检查网络连接，或稍后再试。</p><button className="primary" onClick={()=>location.reload()}>重新加载</button></main>)
  }
}
void start()
