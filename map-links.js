export function appleSearch(name){
 const query=encodeURIComponent(name.trim())
 // Unified Maps URLs were introduced with iOS 18.4.
 const ios=navigator.userAgent.match(/(?:iPhone OS|CPU OS) (\d+)_(\d+)/)
 if(ios&&(+ios[1]<18||(+ios[1]===18&&+ios[2]<4)))return 'https://maps.apple.com/?q='+query
 return 'https://maps.apple.com/search?query='+query
}
// The mobile destination of Baidu's URI search, kept on HTTPS throughout.
export function baiduSearch(name,mobile){
 const query=encodeURIComponent(name.trim())
 return mobile?'https://map.baidu.com/mobile/?third_party=uri_api#place/list/wd='+query+'&c=1&qt=s'
              :'https://map.baidu.com/search/'+query
}
export function mapLink(value){
 if(typeof value!=='string'||value.length>4096)return null
 try{
  const u=new URL(value)
  if(!['http:','https:'].includes(u.protocol)||u.username||u.password||u.port)return null
  if(!['map.baidu.com','j.map.baidu.com','api.map.baidu.com','maps.apple.com','maps.apple'].includes(u.hostname))return null
  u.protocol='https:'
  return u
 }catch{return null}
}
export const mapName=u=>u.hostname.startsWith('maps.apple')?'苹果地图':'百度地图'
function pair(text){
 const m=text?.match(/^\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*$/)
 if(!m||Math.abs(+m[1])>85.0511||Math.abs(+m[2])>180)return null
 return [+m[1],+m[2]]
}
export function parseShare(input){
 const raw=input.trim()
 const found=raw.match(/https?:\/\/[^\s<>"，。；、】）]+/i)?.[0]?.replace(/[).,;]+$/,'')
 const url=mapLink(found)
 if(found&&!url||!found&&/^[a-z][\w+.-]*:\/\//i.test(raw))throw Error('请粘贴百度地图或苹果地图的地点分享链接')
 const words=raw.split(/https?:\/\//i)[0].trim()
 const title=words.match(/【([^】]+)】/)?.[1]
 let name=title&&title!=='百度地图'?title:words.replace(/^【百度地图】/,'').split(/[\r\n]|地址[:：]|[，,]?点击|[，,]?查看地图/)[0].trim()
 if(!name||name.length>32||/百度地图|分享位置|我的位置|分享一个地点|地图查看|复制这段/.test(name))name=''
 let pos=null
 if(url){
  const q=url.searchParams
  if(mapName(url)==='苹果地图'){
   // A map center or search viewport does not identify a selected place.
   if(/^\/place\/?$/.test(url.pathname))pos=pair(q.get('coordinate'))
   if(url.pathname==='/'&&q.has('q')&&!q.has('daddr'))pos=pair(q.get('ll'))
   name=q.get('name')||name||(pos&&!pair(q.get('q'))?q.get('q'):'')||''
  }else{
   name=q.get('title')||q.get('name')||name
   // Do not place BD-09 or GCJ-02 coordinates directly on the WGS84 map.
   if(q.get('coord_type')==='wgs84'&&url.pathname==='/marker')pos=pair(q.get('location'))
  }
 }
 if(!url&&!name)throw Error('请粘贴地点名称或分享链接')
 return {link:url?.href,name:name.trim().slice(0,32),pos}
}
