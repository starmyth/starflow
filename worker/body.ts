export async function readBody(req:Request,max:number):Promise<unknown>{
  if(!req.body||req.headers.get('content-type')?.split(';')[0].trim().toLowerCase()!=='application/json')return null
  // Some clients stream request bodies without sending Content-Length.
  if(Number(req.headers.get('content-length'))>max)return null
  const reader=req.body.getReader()
  const decoder=new TextDecoder('utf-8',{fatal:true})
  let size=0,body=''
  try{
    for(;;){
      const {value,done}=await reader.read()
      if(done)break
      size+=value.byteLength
      if(size>max){await reader.cancel();return null}
      body+=decoder.decode(value,{stream:true})
    }
    return JSON.parse(body+decoder.decode())
  }catch{return null}
  finally{reader.releaseLock()}
}
