import {mapLink} from './map-links.js'
let db, revision=0
export const uid=()=>crypto.randomUUID()
export const pending=new Map()
const photoKeys=trips=>new Set(trips.flatMap(t=>t.stops.flatMap(s=>s.pics)).filter(p=>typeof p==='string'))
function read(store,key){
 return new Promise((resolve,reject)=>{
  const request=db.transaction(store).objectStore(store).get(key)
  request.onsuccess=()=>resolve(request.result)
  request.onerror=()=>reject(request.error)
 })
}
export async function openJournal(sample){
 db=await new Promise((resolve,reject)=>{
  const r=indexedDB.open('yantu-journal:'+new URL('./',location.href).pathname,1)
  r.onupgradeneeded=()=>{r.result.createObjectStore('journal');r.result.createObjectStore('images')}
  r.onerror=()=>reject(r.error)
  r.onsuccess=()=>resolve(r.result)
 })
 db.onversionchange=()=>db.close()
 const data=await read('journal','book')
 revision=data?.revision??0
 return data?.trips??sample
}
// The handoff stays local, including unsaved JPEGs if iOS discards the page.
export function saveHandoff(form){
 return new Promise((resolve,reject)=>{
  const tx=db.transaction('journal','readwrite')
  tx.oncomplete=resolve
  tx.onabort=()=>reject(tx.error||Error('草稿保存失败'))
  const store=tx.objectStore('journal')
  if(form)store.put({form,revision,uploads:[...pending],time:Date.now()},'handoff')
  else store.delete('handoff')
 })
}
export async function readHandoff(){
 const data=await read('journal','handoff')
 if(!data)return null
 if(data.revision!==revision||Date.now()-data.time>86400000){
  await saveHandoff(null)
  return null
 }
 return data
}
export async function commit(trips,uploads=pending){
 const keys=photoKeys(trips)
 return new Promise((resolve,reject)=>{
  const tx=db.transaction(['journal','images'],'readwrite')
  let error
  tx.onabort=()=>reject(error||tx.error||Error('存储失败，请重试'))
  tx.oncomplete=()=>{revision++;resolve()}
  const journal=tx.objectStore('journal'),images=tx.objectStore('images')
  const r=journal.get('book')
  r.onsuccess=()=>{
   try{
    const old=r.result
    if((old?.revision??0)!==revision)throw Error('另一个窗口已更新旅程。请刷新后再修改。')
    const before=photoKeys(old?.trips??[])
    for(const k of keys)if(!before.has(k)){
     if(!uploads.has(k))throw Error('照片未就绪，请重新选择')
     images.add(uploads.get(k),k)
    }
    for(const k of before)if(!keys.has(k))images.delete(k)
    journal.delete('handoff')
    journal.put({revision:revision+1,trips},'book')
   }catch(e){error=e;tx.abort()}
  }
 })
}
export const MAX_PHOTO_EDGE=1920
export async function compress(file){
 const url=URL.createObjectURL(file), img=new Image()
 try{
  img.src=url
  await img.decode()
  const ratio=Math.min(1,MAX_PHOTO_EDGE/Math.max(img.naturalWidth,img.naturalHeight))
  const canvas=document.createElement('canvas')
  canvas.width=Math.max(1,Math.round(img.naturalWidth*ratio))
  canvas.height=Math.max(1,Math.round(img.naturalHeight*ratio))
  const ctx=canvas.getContext('2d')
  ctx.fillStyle='white';ctx.fillRect(0,0,canvas.width,canvas.height)
  ctx.drawImage(img,0,0,canvas.width,canvas.height)
  const blob=await new Promise(res=>canvas.toBlob(res,'image/jpeg',.86))
  canvas.width=canvas.height=1
  if(!blob)throw Error()
  return blob
 }catch{throw Error('部分照片未添加，请改用可打开的 JPEG、PNG 或 HEIC 照片。')}
 finally{URL.revokeObjectURL(url)}
}
const photo=k=>pending.get(k)||read('images',k)
const urls=new Map()
const observer=new IntersectionObserver(entries=>{
 for(const {isIntersecting,target} of entries)if(isIntersecting){
  observer.unobserve(target)
  const key=target.dataset.photo
  if(!urls.has(key))urls.set(key,Promise.resolve(photo(key)).then(blob=>URL.createObjectURL(blob)))
  urls.get(key).then(url=>{if(target.isConnected)target.src=url}).catch(()=>target.alt='照片暂不可用')
 }
},{rootMargin:'360px'})
export function showImages(){
 observer.disconnect()
 const images=document.querySelectorAll('[data-photo]')
 const keep=new Set()
 for(const node of images){keep.add(node.dataset.photo);observer.observe(node)}
 for(const [key,promise] of urls)if(!keep.has(key)){
  urls.delete(key);promise.then(url=>URL.revokeObjectURL(url)).catch(()=>{})
 }
}
export async function backup(trips){
 const zip=new JSZip()
 zip.file('journal.json',JSON.stringify({format:'yantu-v1',trips},null,2))
 for(const key of photoKeys(trips)){
  const blob=await read('images',key)
  if(!blob)throw Error('照片缺失，未生成不完整的备份')
  zip.file('photos/'+key+'.jpg',blob)
 }
 return zip.generateAsync({type:'blob',compression:'STORE'})
}
const invalid=()=>{throw Error('备份不完整或格式不符，原记录未改动')}
const validDate=d=>typeof d==='string'&&/^\d{4}-\d\d-\d\d$/.test(d)&&Number.isFinite(Date.parse(d))&&new Date(d).toISOString().slice(0,10)===d
export const validPos=p=>Array.isArray(p)&&p.length===2&&p.every(Number.isFinite)&&Math.abs(p[0])<=85.0511&&Math.abs(p[1])<=180
const name=(s,n)=>typeof s==='string'&&s.trim().length>0&&s.length<=n?s:invalid()
export async function restoreBackup(file,existing){
 const zip=await JSZip.loadAsync(file,{checkCRC32:true})
 const data=JSON.parse(await zip.file('journal.json')?.async('string')||'null')
 if(data?.format!=='yantu-v1'||!Array.isArray(data.trips)||!data.trips.length)invalid()
 const uploads=new Map(),mapped=new Map(),added=[]
 for(const t of data.trips){
  if(!validDate(t.start)||!validDate(t.end)||t.start>t.end||!Array.isArray(t.stops))invalid()
  const copy={name:name(t.name,24),start:t.start,end:t.end,id:uid(),stops:[]}
  for(const s of t.stops){
   if(!validDate(s.date)||s.date<t.start||s.date>t.end||typeof s.time!=='string'||!/^([01]\d|2[0-3]):[0-5]\d$/.test(s.time)
    ||(s.pos!=null&&!validPos(s.pos))||typeof s.note!=='string'||s.note.length>600||!Array.isArray(s.pics))invalid()
   const pics=[]
   for(const key of s.pics){
    if(Number.isInteger(key)&&key>=0&&key<6){pics.push(key);continue}
    if(typeof key!=='string'||!/^[0-9a-f-]{36}$/i.test(key))invalid()
    if(!mapped.has(key)){
     const bytes=await zip.file('photos/'+key+'.jpg')?.async('uint8array')
     if(!bytes||bytes[0]!==255||bytes[1]!==216)invalid()
     const blob=new Blob([bytes],{type:'image/jpeg'})
     const img=new Image(),url=URL.createObjectURL(blob)
     try{img.src=url;await img.decode()}finally{URL.revokeObjectURL(url)}
     const id=uid();mapped.set(key,id);uploads.set(id,blob)
    }
    pics.push(mapped.get(key))
   }
   const item={name:name(s.name,32),date:s.date,time:s.time,pos:s.pos||null,note:s.note,pics,id:uid()}
   if(s.link&&mapLink(s.link))item.link=mapLink(s.link).href
   copy.stops.push(item)
  }
  const cover=mapped.get(t.cover)??t.cover
  if(copy.stops.some(s=>s.pics.includes(cover)))copy.cover=cover
  if(existing.some(old=>old.id===t.id&&JSON.stringify(old)===JSON.stringify(t)))continue
  added.push(copy)
 }
 if(added.length)await commit([...added,...existing],uploads)
 return added
}
