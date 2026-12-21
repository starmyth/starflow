import {useCallback,useEffect,useRef,useState} from 'react'
import {repoKey,uniqueItems,type Account,type Saved,type Snapshot} from '../lib/favorites'

const storageKey='starflow.saved.v1'
const eventsKey='starflow.account.changed'
function readLocal(){
  try{
    const items=JSON.parse(localStorage.getItem(storageKey)||'[]')
    return Array.isArray(items)?uniqueItems(items):[]
  }catch{return []}
}
const errors:Record<string,string>={
  cancelled:'已取消 GitHub 登录',expired:'登录已过期，请重试',
  failed:'GitHub 登录未完成，请重试',unavailable:'登录暂不可用，仍可使用游客收藏'
}

export function useFavorites(toast:(message:string)=>void,active:boolean){
  const [user,setUser]=useState<Account|null>(null)
  const [local,setLocal]=useState<Saved[]>(readLocal)
  const [cloud,setCloud]=useState<Saved[]>([])
  const [busy,setBusy]=useState(false)
  const [ready,setReady]=useState(false)
  const [enabled,setEnabled]=useState(false)
  const [offline,setOffline]=useState(false)
  const [showAccount,openAccount]=useState(false)
  const [checking,setChecking]=useState(false)
  const [message,showMessage]=useState('')
  const serial=useRef(0),writing=useRef(false)
  const initialLogin=useRef(new URLSearchParams(location.search).get('login'))
  const reader=useRef<AbortController|null>(null)
  const reload=useCallback(async()=>{
    if(writing.current)return
    reader.current?.abort()
    const ctrl=new AbortController()
    reader.current=ctrl
    const call=++serial.current
    setChecking(true)
    const timer=setTimeout(()=>ctrl.abort(),12000)
    try{
      const res=await fetch('/api/me',{cache:'no-store',signal:ctrl.signal})
      if(!res.ok)throw new Error()
      const data:Snapshot=await res.json()
      if(call!==serial.current)return
      const guest=readLocal()
      setLocal(guest)
      setUser(data.user)
      setEnabled(data.loginEnabled)
      setCloud(data.user?data.favorites:[])
      setOffline(false)
      if(initialLogin.current==='ok'&&data.user){
        const known=new Set(data.favorites.map(r=>repoKey(r.name)))
        if(guest.some(r=>!known.has(repoKey(r.name))))openAccount(true)
        else toast('已登录 @'+data.user.login+'，收藏已同步')
      }else if(initialLogin.current)toast(Object.hasOwn(errors,initialLogin.current)?errors[initialLogin.current]:'登录没有完成，请重试')
      initialLogin.current=null
    }catch{
      if(call===serial.current)setOffline(true)
    }finally{
      clearTimeout(timer)
      if(call===serial.current){setReady(true);setChecking(false)}
    }
  },[toast])
  useEffect(()=>{
    if(initialLogin.current)history.replaceState(null,'',location.pathname)
    function resume(){if(!document.hidden)void reload()}
    function otherTab(e:StorageEvent){
      if(!e.key||e.key===storageKey)setLocal(readLocal())
      if(!e.key||e.key===eventsKey){
        serial.current++
        if(!e.newValue?.startsWith('refresh-')){
          setCloud([]);setUser(null);setReady(false);openAccount(false)
        }
        void reload()
      }
    }
    void reload()
    if(initialLogin.current==='ok')notifyTabs()
    window.addEventListener('pageshow',resume)
    window.addEventListener('online',resume)
    window.addEventListener('focus',resume)
    window.addEventListener('storage',otherTab)
    document.addEventListener('visibilitychange',resume)
    return ()=>{
      serial.current++
      reader.current?.abort()
      window.removeEventListener('pageshow',resume)
      window.removeEventListener('online',resume)
      window.removeEventListener('focus',resume)
      window.removeEventListener('storage',otherTab)
      document.removeEventListener('visibilitychange',resume)
    }
  },[reload])
  useEffect(()=>{
    if(!user?.id)return
    const timer=setInterval(()=>{if(!document.hidden)void reload()},active?30000:90000)
    if(active)void reload()
    return ()=>clearInterval(timer)
  },[active,user?.id,reload])
  function notifyTabs(identityChanged=true){
    try{localStorage.setItem(eventsKey,(identityChanged?'account-':'refresh-')+crypto.randomUUID())}catch{}
  }
  const favorites=user?cloud:local
  const known=new Set(cloud.map(item=>repoKey(item.name)))
  const candidates=local.filter(r=>!known.has(repoKey(r.name)))
  async function write(action:'save'|'delete'|'logout'|'merge',items:Saved[]){
    if(!user||writing.current)return
    const owner=user.id
    writing.current=true
    setBusy(true);showMessage('')
    reader.current?.abort();serial.current++;setChecking(false)
    const mutation=serial.current
    const logout=action==='logout'
    let recheck=false
    try{
      for(let i=0;i<Math.max(items.length,1);i+=24){
        const res=await fetch(logout?'/auth/logout':'/api/favorites',{
          method:logout?'POST':action==='delete'?'DELETE':'PUT',
          headers:{'Content-Type':'application/json','X-StarFlow-Account':String(owner)},
          body:JSON.stringify(logout?{}:action==='delete'?{name:items[0].name}:{items:items.slice(i,i+24)}),
          signal:AbortSignal.timeout(18000)
        })
        if(res.status===409||res.status===401){
          setCloud([]);setUser(null);setReady(false);openAccount(false);recheck=true
          toast('登录状态已改变，已停止操作，请重新确认账号')
          return
        }
        if(!res.ok)throw new Error()
        if(!logout){
          const result=await res.json() as Snapshot
          if(serial.current!==mutation){recheck=true;return}
          setCloud(result.favorites)
        }
      }
      setOffline(false)
      if(logout){setCloud([]);setUser(null);setLocal(readLocal());openAccount(false);toast('已退出登录，当前为游客模式')}
      else if(action==='merge'){openAccount(false);toast('已合并收藏，游客列表仍保留在本机')}
      else toast(action==='save'?'已加入云端收藏':'已取消收藏')
      notifyTabs(logout)
    }catch{
      const msg=logout?'退出未完成，请检查网络并重试':'同步未确认，请检查网络后重试'
      toast(msg);showMessage(msg);recheck=true
    }finally{
      writing.current=false;setBusy(false)
      if(recheck||serial.current!==mutation)void reload()
    }
  }
  function toggle(item:Saved){
    if(writing.current||!ready)return
    const key=repoKey(item.name)
    const list=user?cloud:readLocal()
    const exists=list.some(r=>repoKey(r.name)===key)
    if(user){void write(exists?'delete':'save',[item]);return}
    const next=exists?list.filter(r=>repoKey(r.name)!==key):[item,...list]
    try{
      localStorage.setItem(storageKey,JSON.stringify(next))
      setLocal(next);toast(exists?'已取消收藏':'已收藏到本机')
    }catch{toast('浏览器暂时无法保存收藏')}
  }
  return {favorites,user,ready,enabled,busy,checking,offline,candidates,message,showAccount,
    openAccount:(open:boolean)=>{if(!writing.current){showMessage('');openAccount(open)}},
    reload,toggle,logout:()=>write('logout',[]),merge:()=>write('merge',candidates)}
}
