import {mapLink} from './map-links.js'
export const uid=()=>crypto.randomUUID()
const photoKeys=trips=>new Set(trips.flatMap(t=>t.stops.flatMap(s=>s.pics)).filter(p=>typeof p==='string'))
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
export function previews(vault,pending,signal){
const photo=k=>pending.get(k)||vault.image(k)
const urls=new Map()
const observer=new IntersectionObserver(entries=>{
 for(const {isIntersecting,target} of entries)if(isIntersecting){
  observer.unobserve(target)
  const key=target.dataset.photo
  if(!urls.has(key))urls.set(key,Promise.resolve(photo(key)).then(blob=>URL.createObjectURL(blob)))
  urls.get(key).then(url=>{if(target.isConnected)target.src=url}).catch(()=>target.alt='照片暂不可用')
 }
},{rootMargin:'360px'})
function showImages(){
 if(signal.aborted)return
 observer.disconnect()
 const images=document.querySelectorAll('[data-photo]')
 const keep=new Set()
 for(const node of images){keep.add(node.dataset.photo);observer.observe(node)}
 for(const [key,promise] of urls)if(!keep.has(key)){
  urls.delete(key);promise.then(url=>URL.revokeObjectURL(url)).catch(()=>{})
 }
}
signal.addEventListener('abort',()=>{
 observer.disconnect()
 for(const p of urls.values())p.then(url=>URL.revokeObjectURL(url)).catch(()=>{})
 urls.clear();pending.clear()
},{once:true})
return showImages
}
export async function backup(trips,vault){
 const zip=new JSZip()
 zip.file('journal.json',JSON.stringify({format:'yantu-v1',trips},null,2))
 for(const key of photoKeys(trips)){
  const blob=await vault.image(key)
  if(!blob)throw Error('照片缺失，未生成不完整的备份')
  zip.file('photos/'+key+'.jpg',blob)
 }
 return vault.protect(await zip.generateAsync({type:'blob',compression:'STORE'}))
}
const invalid=()=>{throw Error('备份不完整或格式不符，原记录未改动')}
const validDate=d=>typeof d==='string'&&/^\d{4}-\d\d-\d\d$/.test(d)&&Number.isFinite(Date.parse(d))&&new Date(d).toISOString().slice(0,10)===d
export const validPos=p=>Array.isArray(p)&&p.length===2&&p.every(Number.isFinite)&&Math.abs(p[0])<=85.0511&&Math.abs(p[1])<=180
const name=(s,n)=>typeof s==='string'&&s.trim().length>0&&s.length<=n?s:invalid()
export async function restoreBackup(file,existing,vault){
 // Along the Way exports only uncompressed files. Reject unexpected archives before decoding.
 const scan=await JSZip.loadAsync(file)
 const files=Object.values(scan.files)
 if(!scan.file('journal.json')||files.length>50000)invalid()
 for(const f of files){
  if(f.dir)continue
  if(f.name!=='journal.json'&&!/^photos\/[a-f0-9-]{36}\.jpg$/i.test(f.name))invalid()
  if(f._data?.compression?.magic!=='\x00\x00'||f._data.compressedSize!==f._data.uncompressedSize||f._data.uncompressedSize>33554432)invalid()
 }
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
 if(added.length)await vault.commit([...added,...existing],uploads)
 return added
}
