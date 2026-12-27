// Version 1 of the encrypted format. All secrets stay in the current document.
const enc=new TextEncoder(),dec=new TextDecoder('utf-8',{fatal:true})
const random=n=>crypto.getRandomValues(new Uint8Array(n))
const format='YANTU01\n'
const stale=()=>Error('记录已在另一窗口更新。请重新打开沿途。')
const damaged=()=>Error('记录无法验证。请保留本机数据和备份，不要清除网站数据。')
const keysOf=trips=>new Set(trips.flatMap(t=>t.stops.flatMap(s=>s.pics)).filter(k=>typeof k==='string'))
async function derive(password,salt){
 if(!(salt instanceof Uint8Array)||salt.length!==16)throw damaged()
 const raw=enc.encode(password)
 try{
  const base=await crypto.subtle.importKey('raw',raw,'PBKDF2',false,['deriveKey'])
  return await crypto.subtle.deriveKey({name:'PBKDF2',hash:'SHA-256',iterations:600000,salt},base,
   {name:'AES-GCM',length:256},false,['encrypt','decrypt'])
 }finally{raw.fill(0)}
}
function algorithm(label,iv){
 return {name:'AES-GCM',iv,tagLength:128,additionalData:enc.encode('yantu/1/'+label)}
}
async function seal(key,label,bytes){
 const iv=random(12)
 const data=await crypto.subtle.encrypt(algorithm(label,iv),key,bytes)
 return {iv,data}
}
async function unseal(key,label,record){
 if(!record||record.iv?.byteLength!==12||!record.data)throw damaged()
 return crypto.subtle.decrypt(algorithm(label,record.iv),key,record.data)
}
const encode=(key,label,data)=>seal(key,label,enc.encode(JSON.stringify(data)))
async function decode(key,label,record){return JSON.parse(dec.decode(await unseal(key,label,record)))}
async function encryptDraft(key,form,revision,uploads,time=Date.now()){
 const photos=[]
 for(const [id,blob] of uploads){
  if(form.draft.pics?.includes(id))photos.push(await seal(key,'pending/'+id,await blob.arrayBuffer()))
 }
 const ids=uploads.filter(([id])=>form.draft.pics?.includes(id)).map(([id])=>id)
 return {details:await encode(key,'draft',{form,revision,time,ids}),photos}
}
function read(db,store,id){
 return new Promise((resolve,reject)=>{
  const s=db.transaction(store).objectStore(store)
  const r=id===undefined?s.getAllKeys():s.get(id)
  r.onsuccess=()=>resolve(r.result)
  r.onerror=()=>reject(r.error)
 })
}
// Crypto happens before opening a write transaction. A stale writer cannot
// replace another tab's book, or revert a completed migration.
function update(db,expected,write,setup=false){
 return new Promise((resolve,reject)=>{
  const tx=db.transaction(setup?['vault','journal','images']:['vault'],'readwrite')
  const s=tx.objectStore('vault'),r=s.get('meta')
  let failure
  tx.onabort=()=>reject(failure||tx.error||Error('保存失败，请检查可用空间。'))
  tx.oncomplete=()=>resolve()
  r.onsuccess=()=>{
   try{
    if(setup?r.result!==undefined:(!r.result||r.result.token!==expected))throw stale()
    if(setup&&expected){
     const owner=s.get('staging')
     owner.onsuccess=()=>{
      try{
       if(owner.result!==expected)throw stale()
       write(s,tx)
      }catch(e){failure=e;tx.abort()}
     }
    }else write(s,tx)
   }catch(e){failure=e;tx.abort()}
  }
 })
}
export async function openDatabase(onBlocked,onChanged){
 if(!window.isSecureContext||!crypto.subtle||!window.indexedDB)throw Error('需要支持加密和本机存储的 Safari 或其他现代浏览器。')
 if(self!==top)throw Error('请在主屏幕或浏览器中直接打开沿途。')
 const db=await new Promise((resolve,reject)=>{
  const r=indexedDB.open('yantu-journal:'+new URL('./',location.href).pathname,2)
  r.onblocked=onBlocked
  r.onupgradeneeded=()=>{
   for(const name of ['journal','images','vault'])if(!r.result.objectStoreNames.contains(name))r.result.createObjectStore(name)
  }
  r.onerror=()=>reject(r.error)
  r.onsuccess=()=>resolve(r.result)
 })
 db.onversionchange=()=>{db.close();onChanged()}
 return db
}
export async function phase(db){
 if(await read(db,'vault','meta'))return 'locked'
 if(await read(db,'vault','book'))throw damaged()
 return (await read(db,'journal')).length||(await read(db,'images')).length?'upgrade':'new'
}
async function initialize(db,password,progress){
 const salt=random(16), key=await derive(password,salt)
 const old=await read(db,'journal','book'),pending=await read(db,'journal','handoff')
 const data={revision:old?.revision??0,trips:old?.trips??null,sizes:{},nextReminder:old?0:Date.now()+7*86400000}
 const ids=await read(db,'images'),available=new Set(ids)
 for(const id of keysOf(data.trips||[]))if(!available.has(id))throw Error('旧版有照片缺失，尚未改动原记录。')
 const ns=crypto.randomUUID()+'/',token=crypto.randomUUID()
 // Reclaim incomplete attempts before retrying. Only the current staging
 // owner may add photos or activate the new book.
 await update(db,null,s=>{s.clear();s.add(ns,'staging')},true)
 // Stage one encrypted image at a time to limit peak memory. The original
 // stores stay intact until the final atomic switch, even after a power loss.
 for(const [index,id] of ids.entries()){
  progress('正在加密照片 '+(index+1)+' / '+ids.length)
  const blob=await read(db,'images',id)
  const record=await seal(key,'photo/'+id,await blob.arrayBuffer())
  data.sizes[id]=record.data.byteLength+record.iv.byteLength
  await update(db,ns,s=>s.add(record,ns+id),true)
 }
 const draft=pending?await encryptDraft(key,pending.form,pending.revision,pending.uploads,pending.time):null
 const book=await encode(key,'book/'+token,data)
 await decode(key,'book/'+token,book)
 const meta={v:1,salt,ns,token}
 await update(db,ns,(s,tx)=>{
  s.delete('staging')
  s.add(book,'book')
  if(draft)s.add(draft,'draft')
  s.add(meta,'meta')
  tx.objectStore('journal').clear()
  tx.objectStore('images').clear()
 },true)
 try{localStorage.removeItem('lastTrip');localStorage.removeItem('onlineMaps')}catch{}
 return {key,meta,data,bookBytes:book.data.byteLength+book.iv.byteLength}
}
async function unlock(db,password){
 const meta=await read(db,'vault','meta')
 if(meta?.v!==1)throw damaged()
 const key=await derive(password,meta.salt)
 try{
  const book=await read(db,'vault','book')
  const data=await decode(key,'book/'+meta.token,book)
  return {key,meta,data,bookBytes:book.data.byteLength+book.iv.byteLength}
 }catch{throw Error('密码不正确或记录已损坏。请重新输入。')}
}
export async function openVault(db,password,mode,progress){
 let {key,meta,data,bookBytes}=mode==='locked'?await unlock(db,password):await initialize(db,password,progress)
 let {sizes,nextReminder}=data
 let revision=data.revision,ids=keysOf(data.trips||[])
 const requireKey=()=>{if(!key)throw Error('已上锁，请重新解锁。');return key}
 return {
  takeBook(sample){const trips=data.trips??sample;data=null;return trips},
  get bytes(){return bookBytes+Object.values(sizes).reduce((a,b)=>a+b,0)},
  get reminderDue(){return Date.now()>=nextReminder},
  close(){key=null;data=null;ids.clear()},
  async image(id){
   const record=await read(db,'vault',meta.ns+id)
   return new Blob([await unseal(requireKey(),'photo/'+id,record)],{type:'image/jpeg'})
  },
  async saveDraft(form,pending){
   const token=meta.token
   const draft=form?await encryptDraft(requireKey(),form,revision,[...pending]):null
   await update(db,token,s=>draft?s.put(draft,'draft'):s.delete('draft'))
  },
  async draft(){
   const entry=await read(db,'vault','draft')
   if(!entry)return null
   const info=await decode(requireKey(),'draft',entry.details)
   if(info.revision!==revision||Date.now()-info.time>86400000){
    await update(db,meta.token,s=>s.delete('draft'));return null
   }
   const uploads=[]
   for(const [i,id] of info.ids.entries()){
    const bytes=await unseal(requireKey(),'pending/'+id,entry.photos[i])
    uploads.push([id,new Blob([bytes],{type:'image/jpeg'})])
   }
   return {form:info.form,uploads}
  },
  async commit(trips,uploads,reminder=nextReminder){
   const before=meta.token,next={...meta,token:crypto.randomUUID()}
   const wanted=keysOf(trips),photos=new Map()
   for(const id of wanted)if(!ids.has(id)){
    if(!uploads.has(id))throw Error('请重新选择照片。')
    photos.set(id,await seal(requireKey(),'photo/'+id,await uploads.get(id).arrayBuffer()))
   }
   const updated=Object.fromEntries([...wanted].map(id=>[id,photos.has(id)?photos.get(id).data.byteLength+12:sizes[id]]))
   const book=await encode(requireKey(),'book/'+next.token,{revision:revision+1,trips,sizes:updated,nextReminder:reminder})
   requireKey()
   await update(db,before,s=>{
    for(const [id,value] of photos)s.add(value,meta.ns+id)
    for(const id of ids)if(!wanted.has(id))s.delete(meta.ns+id)
    s.delete('draft');s.put(book,'book');s.put(next,'meta')
   })
   revision++;meta=next;ids=wanted
   sizes=updated;nextReminder=reminder;bookBytes=book.data.byteLength+book.iv.byteLength
  },
  async protect(zip){
   const {iv,data}=await seal(requireKey(),'backup',await zip.arrayBuffer())
   return new Blob([format,meta.salt,iv,data],{type:'application/octet-stream'})
  }
 }
}
// Backups are portable. An explicit password is needed even if the destination
// vault has a different salt. No application code or cleartext ZIP is exported.
export async function unpack(file,password){
 const header=new Uint8Array(await file.slice(0,36).arrayBuffer())
 if(header.length!==36||!enc.encode(format).every((b,i)=>header[i]===b))throw Error('请选择沿途加密备份。')
 const key=await derive(password,header.slice(8,24))
 try{
  const bytes=await unseal(key,'backup',{iv:header.slice(24),data:await file.slice(36).arrayBuffer()})
  return new Blob([bytes],{type:'application/zip'})
 }catch{throw Error('备份密码错误或文件损坏，未导入。')}
}
