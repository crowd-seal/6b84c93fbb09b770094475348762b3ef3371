import {validPos} from './store.js'
let map,pin,layer,observer
let enabled=false
export const onlineMaps=()=>enabled
export function setOnlineMaps(value){enabled=!!value}
export function unmount(){
 observer?.disconnect()
 map?.remove()
 map=pin=layer=observer=null
}
const arc=(point,ref)=>{
 const [lat,lon]=point
 return [lat,lon+360*Math.round((ref-lon)/360)]
}
function base(element){
 const m=map=L.map(element,{zoomControl:false,attributionControl:false,maxZoom:19,minZoom:1,scrollWheelZoom:false,zoomSnap:.5})
 observer=new ResizeObserver(()=>m.invalidateSize({pan:false}))
 observer.observe(element)
 L.control.zoom({position:'topleft',zoomInTitle:'放大',zoomOutTitle:'缩小'}).addTo(m)
 const credit=L.control.attribution({prefix:false}).addTo(m)
 for(const shift of [-360,0,360]){
  L.imageOverlay('earth.webp',[[-85.0511,shift-180],[85.0511,shift+180]],{opacity:1,pane:'tilePane'}).addTo(m)
 }
 credit.addAttribution('Natural Earth')
 const hint=element.parentNode.querySelector('.offline')
 if(onlineMaps()&&navigator.onLine){
  const tiles=L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{
   referrerPolicy:'no-referrer',maxZoom:19,attribution:'© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>',updateWhenIdle:true,keepBuffer:1
  })
  tiles.on('tileerror',()=>{hint.hidden=false})
  tiles.on('tileload',()=>{hint.hidden=true})
  tiles.addTo(m)
 }else hint.hidden=false
 return m
}
export function plot(element,groups,selected,icon,choose){
 const m=base(element),points=[]
 let ref
 for(const group of groups){
  let line=[]
  const draw=()=>{
   if(line.length>1){
    L.polyline(line,{weight:7,color:'#fff',opacity:.9,interactive:false}).addTo(m)
    L.polyline(line,{weight:4,color:'#098774',interactive:false}).addTo(m)
   }
   line=[]
  }
  for(const obj of group){
   if(!obj.s.pos){draw();continue}
   const point=arc(obj.s.pos,ref??obj.s.pos[1])
   ref=point[1];line.push(point);points.push({...obj,point})
  }
  draw()
 }
 if(!points.length){m.setView([30,105],3);return}
 const fit=()=>m.fitBounds(points.map(p=>p.point),{paddingTopLeft:[52,82],paddingBottomRight:[48,33],maxZoom:14,animate:false})
 fit()
 const fitButton=element.parentNode.querySelector('.fit')
 if(fitButton)fitButton.onclick=fit
 layer=L.layerGroup().addTo(m)
 function marks(){
  layer.clearLayers()
  const used=[]
  const ordered=points.slice().sort((a,b)=>Number(b.s===selected)-Number(a.s===selected))
  for(const obj of ordered){
   const {point,s}=obj,current=s===selected
   const px=m.latLngToLayerPoint(point)
   const small=used.some(p=>Math.abs(p.x-px.x)<76&&Math.abs(p.y-px.y)<68)
   if(!small)used.push(px)
   const marker=L.marker(point,{
    icon:L.divIcon({className:'place-icon',html:icon(obj,current,small),iconSize:[0,0],iconAnchor:[0,0]}),
    title:s.name,zIndexOffset:current?2000:small?0:900,keyboard:true
   }).addTo(layer)
   marker.getElement()?.setAttribute('aria-label',s.name)
   marker.on('click',()=>choose(obj))
  }
  document.dispatchEvent(new Event('yantu-images'))
 }
 marks();m.on('zoomend',marks)
}
export function selectPosition(point,zoom=15){
 if(!map)return
 if(!point){pin?.remove();pin=null;return}
 if(!pin)pin=L.marker(point,{icon:L.divIcon({className:'location-dot',iconSize:[20,20]})}).addTo(map)
 pin.setLatLng(point)
 if(zoom)map.setView(point,zoom,{animate:false})
}
export function picker(element,current,last,change){
 const m=base(element)
 m.setView(current||last||[31.5,107],current||last?12:3)
 if(current)selectPosition(current)
 m.on('click',e=>{
  const {lat,lng}=e.latlng.wrap()
  if(validPos([lat,lng]))change([lat,lng],0)
 })
}
export async function searchPlaces(query,signal){
 const uri=new URL('https://photon.komoot.io/api/')
 uri.searchParams.set('q',query);uri.searchParams.set('limit','6')
 const r=await fetch(uri,{signal,credentials:'omit',redirect:'error',referrerPolicy:'no-referrer'})
 if(!r.ok)throw Error('地点搜索暂不可用')
 const {features}=await r.json()
 return features.map(({geometry,properties:p})=>({
  pos:geometry.coordinates.slice(0,2).reverse(),
  label:[...new Set([p.name,p.city,p.state,p.country].filter(Boolean))].join(' · ')
 })).filter(item=>item.label&&item.label.length<300&&validPos(item.pos))
}
