
import {compress,previews,uid,backup,restoreBackup,validPos,MAX_PHOTO_EDGE} from './store.js'
import {plot,picker,unmount,selectPosition,searchPlaces,onlineMaps,setOnlineMaps} from './places.js'
import {appleSearch,baiduSearch,mapLink,mapName,parseShare} from './map-links.js'
import {unpack} from './vault.js'
export async function mount(screen,vault,signal,lock,askPassword){
const pending=new Map(),showImages=previews(vault,pending,signal)
const commit=(trips,uploads=pending)=>vault.commit(trips,uploads)
const readHandoff=()=>vault.draft()
let savingDraft=Promise.resolve()
function saveHandoff(form){
 const captured=new Map(pending)
 savingDraft=savingDraft.catch(()=>{}).then(()=>vault.saveDraft(form,captured))
 return savingDraft
}
const icons={lock:'M6 10V7a6 6 0 0112 0v3M4 10h16v11H4zM12 14v3',back:'M15 5l-7 7 7 7',next:'M9 5l7 7-7 7',edit:'M14 5l5 5M4 20l5-1 12-12a2 2 0 0 0 0-3l-1-1a2 2 0 0 0-3 0L5 15z',map:'M2 5l7-3 6 3 7-3v17l-7 3-6-3-7 3zM9 2v17M15 5v17',diary:'M6 3h13v18H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2M4 18q1-1 3-1h12M8 7h7M8 11h4',photo:'M5 3h14q2 0 2 2v14q0 2-2 2H5q-2 0-2-2V5q0-2 2-2ZM3 17l5-5 3 3 4-5 6 7M10 8a1.5 1.5 0 1 1-3 0 1.5 1.5 0 1 1 3 0',calendar:'M5 5h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V7q0-2 2-2M7 3v4M17 3v4M3 10h18',add:'M12 4v16M4 12h16',close:'M5 5l14 14M19 5L5 19',loc:'M19.5 10C19.5 15 12 22 12 22S4.5 15 4.5 10a7.5 7.5 0 1 1 15 0M14.5 10a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0',route:'M4 6a3 3 0 1 0 6 0 3 3 0 1 0-6 0M14 18a3 3 0 1 0 6 0 3 3 0 1 0-6 0M10 6h7a3 3 0 1 1 0 6H7a3 3 0 1 0 0 6h7'}
const I=(key,w=18)=>'<svg aria-hidden="true" width="'+w+'" height="'+w+'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linejoin="round" stroke-linecap="round"><path d="'+icons[key]+'"/></svg>'
const status='<div class="safe"></div>'
const esc=x=>String(x??'').replace(/[&<>"']/g,a=>'&#'+a.charCodeAt(0)+';')
const b=(act,html,cls='',label='',extra='')=>'<button type="button" data-do="'+act+'" class="'+cls+'" '+(label?'aria-label="'+esc(label)+'" ':'')+extra+'>'+html+'</button>'
const image=p=>typeof p==='number'?'<span class="frame"><span class="slice" style="--px:'+(p%2*100)+'%;--py:'+(Math.floor(p/2)*50)+'%"></span></span>':p?'<img class="pic" alt="" data-photo="'+esc(p)+'">':''
const date1='2026-06-13',date2='2026-06-14'
const example=[{id:"sample",name:'镰仓，向海而行',start:date1,end:date2,cover:0,local:true,stops:[
 {name:'长谷',date:date1,time:'09:30',note:'小巷里的绣球花开得正好，沿着石板路一直走到了海边。',pics:[1],x:324,y:75,id:1},
 {name:'七里滨',date:date1,time:'14:20',note:'在海边坐了一下午。冰咖啡喝完了，还舍不得走。',pics:[2,3],x:204,y:104,id:2},
 {name:'镰仓高校前',date:date2,time:'10:15',note:'等了三趟电车，终于把海和绿色车厢拍进了同一张照片。',pics:[4,0],x:161,y:101,id:3},
 {name:'江之岛',date:date2,time:'18:40',note:'从桥边回头看，夕阳刚好落在灯塔旁边。',pics:[5],x:69,y:133,id:4}
]}]
const positions=[[35.31139,139.53639],[35.30639,139.51],[35.30667,139.50056],[35.3011,139.4809]]
example[0].stops.forEach((s,i)=>s.pos=positions[i])
const originalSample=JSON.stringify(example[0])
const isDemo=t=>t.id==='sample'&&JSON.stringify(t)===originalSample
const ownTrips=()=>trips.filter(t=>!isDemo(t))
let trips=[],trip,tab=0,sel=0,view='library',num=0,draft=null,previous='detail'
const all=()=>trip.stops.flatMap(s=>s.pics.map(p=>({p,s})))
const fmt=d=>d.replaceAll('-','.'),day=d=>Number(d.slice(5,7))+'月'+Number(d.slice(-2))+'日'
const dates=t=>fmt(t.start)+(t.start===t.end?'':' – '+fmt(t.end).slice(t.start.slice(0,4)===t.end.slice(0,4)?5:0))
const arrows=(act,n)=>n>1?'<div class="row">'+b(act+':-1',I('back',16),'arrow','上一个')+b(act+':1',I('next',16),'arrow','下一个')+'</div>':''
const picButton=(p,i)=>b('zoom:'+i,image(p),'photo','查看第 '+(i+1)+' 张照片')
const titlebar=(name,action='cancel')=>status+'<div class="heading">'+b(action,I('back',22),'','返回')+'<h3>'+name+'</h3><span style="width:40px"></span></div>'
const source='<div class="credit"><a href="https://openfreemap.org/" target="_blank" rel="noopener">OpenFreeMap</a> · <a href="https://openmaptiles.org/" target="_blank" rel="noopener">© OpenMapTiles</a> · <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">© OpenStreetMap</a></div>'
function route(){
 const list=trip.stops
 if(!list.length)return '<div class="empty">还没有足迹，记下第一站吧。</div>'
 if(!trip.local)return liveRoute(list)
 const paths={'1-2':'L308 79 294 84 283 96 281 102 268 115 250 116 235 116 214 110 209 104 204 104','2-3':'L198 105 188 105 177 103 161 101','3-4':'L145 100 137 102 132 96 123 90 109 78 99 76 91 89 82 96 73 118 69 133'}
 let d='M'+list[0].x+' '+list[0].y
 list.slice(1).forEach((s,i)=>d+=paths[list[i].id+'-'+s.id]||'L'+s.x+' '+s.y)
 let pins=list.map((s,i)=>{
  if(s.id>4||s.moved)return b('pin:'+i,String(i+1),'pin simple '+(sel===i?'chosen':''),'第'+(i+1)+'站 '+s.name,'aria-pressed="'+(sel===i)+'" style="--x:'+s.x/3.8+'%;--y:'+s.y/2.22+'%"')
  const down=s.id===2||s.id===4
  let label=Array.from(s.name)
  return b('pin:'+i,(s.pics.length?'<span class="photo">'+image(s.pics[0])+'</span>':'')+'<span class="tag">'+esc(label.length>6?label.slice(0,5).join('')+'…':s.name)+'</span>','pin '+(down?'down ':'')+(sel===i?'chosen':''),'第'+(i+1)+'站 '+s.name,'aria-pressed="'+(sel===i)+'" style="--x:'+s.x/3.8+'%;--y:'+s.y/2.22+'%;--angle:'+(i%2?4:-5)+'deg"')
 }).join('')
 return '<div class="map" aria-label="旅行路线"><span class="bay">相模湾</span><svg aria-hidden="true" class="track" viewBox="0 0 380 222"><g fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="'+d+'" stroke="white" stroke-width="6.5"/><path d="'+d+'" stroke="#098774" stroke-width="3.8"/></g></svg>'+pins+source+'</div>'
}
function summary(){
 const s=trip.stops[sel]
 if(!s)return ''
 const first=all().findIndex(e=>e.s===s)
 return '<div class="info" aria-live="polite"><div class="row spread"><div><div class="kicker"><span class="seq">第 '+(sel+1)+' 站</span> · '+day(s.date)+'　'+s.time+'</div><h2>'+esc(s.name)+'</h2></div>'+arrows('step',trip.stops.length)+'</div><p class="note">'+esc(s.note)+'</p>'+savedLink(s.link)+'<div class="photos">'+s.pics.map((p,i)=>picButton(p,first+i)).join('')+'</div></div>'
}
function detail(){
 const pics=all(), cover=trip.cover??pics[0]?.p
 let hero='<div class="hero">'+status+(cover!=null?b('zoom:'+Math.max(0,pics.findIndex(e=>e.p===cover)),image(cover),'bg','放大封面'):'')+'<div class="row spread covernav">'+b('list',I('back')+ '旅程','glass','我的旅程')+(isDemo(trip)?b('new',I('add',15)+'新建旅行','glass startNew'):'')+b('lock',I('lock',17),'glass circle','立即上锁')+b('editTrip',I('edit',17),'glass circle','编辑旅行')+'</div><div class="caption"><h1>'+esc(trip.name)+'</h1><div class="row meta">'+I('calendar',14)+dates(trip)+'<i></i>'+trip.stops.length+' 站<i></i>'+pics.length+' 张照片</div></div></div>'
 let tabs='<div class="tabs">'+['路线','时间线','相册'].map((t,i)=>b('tab:'+i,I(['map','diary','photo'][i],17)+t,tab===i?'on':'','','aria-pressed="'+(tab===i)+'"')).join('')+'</div>'
 let content=route()+summary()
 if(tab===1&&trip.stops.length)content='<div class="timeline">'+trip.stops.map((s,i)=>b('select:'+i,'<div><div class="kicker">'+day(s.date)+' · '+s.time+'</div><h3>'+esc(s.name)+'</h3><p class="note">'+esc(s.note)+'</p></div>'+(s.pics.length?'<span class="photo">'+image(s.pics[0])+'</span>':''),'entry')).join('')+'</div>'
 if(tab===2)content=pics.length?'<div class="photos album">'+pics.map(({p,s},i)=>b('zoom:'+i,image(p)+'<span class="legend">'+esc(s.name)+'</span>','photo','查看'+s.name+'照片')).join('')+'</div>':'<div class="empty">编辑地点时可以添加沿途照片</div>'
 return hero+'<div class="sheet">'+tabs+content+'<div class="foot">'+(trip.stops.length&&tab===0?b('edit',I('edit',16)+'编辑本站','light'):'')+b('add',I('add',19)+'添加地点','primary')+'</div></div>'
}
function viewer(){
 const pics=all(),e=pics[num]
 return status+'<div class="heading">'+b('detail',I('close',21),'','关闭照片')+'<span>'+(num+1)+' / '+pics.length+'</span>'+b('cover','设为封面','mini')+'</div><div class="photo">'+image(e.p)+'</div><div class="pad"><div class="row spread"><h2>'+esc(e.s.name)+'</h2>'+arrows('move',pics.length)+'</div><div class="small">'+fmt(e.s.date)+' · '+e.s.time+'</div><p class="note">'+esc(e.s.note)+'</p><div class="strip">'+pics.map(({p},i)=>b('zoom:'+i,image(p),'photo '+(i===num?'current':''),'照片 '+(i+1))).join('')+'</div></div>'
}
const field=(title,key,type,value,extra='')=>'<label class="field">'+title+'<input required type="'+type+'" name="'+key+'" value="'+esc(value)+'" '+extra+'></label>'
const save=txt=>'<p class="error" role="alert"></p><div class="foot">'+b('save',txt,'primary')+'</div>'
function editTrip(){
 const t=draft
 return titlebar(t.create?'新建旅行':'编辑旅行')+'<form class="pad"><div class="edit">'+field('旅行名称','name','text',t.name,'maxlength="24" placeholder="例如，夏天去大理"')+field('出发日期','start','date',t.start)+field('结束日期','end','date',t.end)+'</div>'+save(t.create?'下一步，添加第一站':'保存旅行')+(t.create?'':b('deleteTrip','删除这趟旅行','danger'))+'</form>'
}
function thumbnails(){
 return draft.pics.map((p,i)=>'<span class="photo">'+image(p)+b('remove:'+i,I('close',14),'remove','移除照片')+'</span>').join('')+'<label class="upload">'+I('photo',21)+'选照片<input type="file" accept="image/*" multiple aria-label="选择照片"></label>'
}

const $=selector=>screen.querySelector(selector)
let toastTimer,working=false,searchRequest,results=[],download
function toast(text,duration=3300){
 if(signal.aborted)return
 const node=document.querySelector('#snack')
 clearTimeout(toastTimer);node.hidden=false;node.textContent=text
 toastTimer=setTimeout(()=>node.hidden=true,duration)
}
function report(error){
 if(signal.aborted)return
 const text=error.name==='QuotaExceededError'?'设备空间不足，未保存。请先备份并释放空间。':error.message||'操作失败，请重试'
 if($('.error'))$('.error').textContent=text
 toast(text,5000)
}
async function run(fn){
 if(working||signal.aborted)return
 working=true;document.body.classList.add('busy')
 try{await fn()}catch(error){report(error)}
 finally{working=false;if(!signal.aborted)document.body.classList.remove('busy')}
}
const mapBox=(fit=false)=>'<div class="mapwrap"><div class="geo" aria-label="地图"></div>'+(fit?'<button type="button" class="fit" aria-label="显示整条路线">'+I('route',21)+'</button>':'')+'<div class="offline" hidden>离线轮廓图 · 可在「数据与备份」开启街道底图</div></div>'
function pathRow(list){
 return '<div class="pathrow">'+list.map((s,i)=>b('pin:'+i,(i+1)+' · '+esc(s.name),sel===i?'active':'')).join(I('next',13))+'</div>'
}
function liveRoute(list){
 const count=list.filter(s=>s.pos).length
 return (count?mapBox(true):'')+pathRow(list)+(count<list.length?'<p class="contact">还有 '+(list.length-count)+' 站未标位置，可在「编辑本站」里补上。</p>':'')
}
function marker({s,i},current,small){
 return '<div class="flag '+(current?'selected':'')+'">'+(small?'':(s.pics.length?'<span class="photo">'+image(s.pics[0])+'</span>':'')+'<strong>'+esc((i+1)+' '+s.name)+'</strong>')+'</div>'
}
function cards(list){
 return list.map(t=>{
  const p=t.cover??t.stops.flatMap(s=>s.pics)[0]
  return b('open:'+trips.indexOf(t),'<span class="photo '+(p==null?'placeholder':'')+'">'+(p==null?I('route',38):image(p))+'</span><div class="row spread"><div><h3>'+esc(t.name)+'</h3><span class="small">'+dates(t)+' · '+t.stops.length+' 站'+(isDemo(t)?' · 示例':'')+'</span></div>'+I('next')+'</div>','trip')
 }).join('')
}
function library(){
 const list=ownTrips().sort((a,b)=>b.start.localeCompare(a.start))
 const demo=trips.find(isDemo)
 const intro='<div class="firstTrip"><div class="photo">'+image(0)+'</div><div class="introText"><h2>沿途</h2><p>记下出发的日子，给第一站留一张照片。</p></div></div>'+
  b('new',I('add',18)+'记录第一趟旅行','primary')
 const sample=demo?b('open:'+trips.indexOf(demo),I('diary',17)+'查看示例 · 镰仓，向海而行','sampleLink'):''
 return status+'<div class="heading"><h1>我的旅程</h1>'+b('lock',I('lock',17)+'上锁','mini','立即上锁')+(list.length?b('new',I('add')+'新建旅行','mini'):'')+'</div><div class="pad">'+
  (list.length?'':intro)+'<div class="row tools">'+b('world',I('map')+'足迹地图','light')+b('settings',I('diary')+'数据与备份','light')+'</div>'+
  (list.length&&vault.reminderDue?b('settings','请另存一份加密备份 →','sampleLink'):'')+
  (list.length?cards(list):'')+sample+'</div>'
}
function world(){
 const list=ownTrips().filter(t=>t.stops.some(s=>s.pos))
 return titlebar('足迹地图','list')+'<div class="pad overview">'+(list.length?mapBox(true)+'<p class="contact">'+list.length+' 趟旅行 · '+list.flatMap(t=>t.stops).filter(s=>s.pos).length+' 个已标记地点</p>'+cards(list):'<div class="empty">给自己的旅行标记位置后，足迹就会出现在这里。</div>'+b('new','新建旅行','primary'))+'</div>'
}
function settings(){
 const mine=ownTrips()
 const usage=vault.bytes<1048576?Math.ceil(vault.bytes/1024)+' KB':(vault.bytes/1048576).toFixed(1)+' MB'
 const reminder=mine.length?'<p class="contact">'+(vault.reminderDue?'建议现在备份。':'')+'确认文件已保存后，可将下次应用内提醒推迟 7 天。</p>'+b('remind','已另存备份，7 天后提醒','mini'):''
 const standalone=window.navigator.standalone===true||matchMedia('(display-mode: standalone)').matches
 const install=standalone?'':'<h3>安装到 iPhone</h3><p class="contact">用 Safari 打开本页，轻点分享，选「添加到主屏幕」，开启「作为网页 App 打开」后添加。首次从图标打开时请保持联网。进入「数据与备份」确认已启用离线启动后再断网。</p>'
 return titlebar('数据与备份','list')+'<div class="pad"><div class="edit"><div class="row spread"><h3>本机加密已开启</h3>'+b('lock',I('lock')+'上锁','mini')+'</div><p class="contact">切到后台或 3 分钟无操作后上锁。密码只在本机使用，忘记后无法恢复。</p></div><div class="edit tools-box"><h3>这台设备上的沿途</h3><p class="contact">'+mine.length+' 趟旅行 · '+mine.flatMap(t=>t.stops.flatMap(s=>s.pics)).length+' 张照片 · 不含未改动的示例</p><p class="contact">加密记录和照片约占 '+usage+'，不含临时草稿和程序。</p><p class="contact">旅程和照片保存在当前应用的本地空间，不会随网页一起公开。其他人打开同一网址时看不到你保存在本机的记录。Safari 网页和主屏幕 App 各自存储。建议先添加到主屏幕，再从图标进入记录。</p><p class="contact">删除应用、换机或空间不足可能导致记录丢失。请定期把 .yantu 加密备份另存到「文件」。恢复时需输入导出时的密码。</p>'+b('export','导出加密备份','primary','',mine.length?'':'disabled')+'<div id="out"></div>'+reminder+'<div class="tools-box"><label class="light file">导入备份<input type="file" id="restore"></label></div><p class="contact">支持 .yantu 和旧版沿途 ZIP。导入会新增副本。旧 ZIP 仍是明文，请妥善保管。</p><div class="error" role="alert"></div></div><div class="edit tools-box"><label class="row switch"><input type="checkbox" id="online" '+(onlineMaps()?'checked':'')+'>本次解锁使用在线街道底图</label><p class="contact">默认使用离线轮廓图。开启后，OpenStreetMap 将收到所浏览区域的地图请求。外部搜索默认打开苹果地图，也可切换到百度地图。只有点搜索时才会把地名传给所选地图。「应用内搜索」把地名发给 Photon。关闭底图后仍可主动搜索，也可手填坐标。</p><p class="contact">路线按到达时间连接标记点，不代表实际道路。离线地图来自 Natural Earth，镰仓为示例旅行。</p></div>'+install+'<h3>沿途 · 1.4.0</h3><p id="cache" class="contact"></p></div>'
}
function savedLink(link){
 const u=mapLink(link)
 return u?'<a class="savedLink" href="'+esc(u.href)+'" rel="noopener noreferrer" target="_blank">'+I('loc',16)+'在'+mapName(u)+'查看 ↗</a>':''
}
function linkControls(){
 return draft.link?savedLink(draft.link)+b('unlink','移除链接','mini'):''
}
function placeFields(s){
 const name=field('地点','name','text',s.name,'maxlength="32" enterkeyhint="search" placeholder="例如，成都人民公园"')
 const saved='<div class="row spread" id="attached">'+linkControls()+'</div>'

 return '<div class="placeFields">'+
  '<div class="row spread providerRow"><label for="placeName">地点</label><div class="mapProviders" role="group" aria-label="选择搜索地图">'+
  b('provider:0','苹果地图')+b('provider:1','百度地图')+'</div></div>'+
  '<input id="placeName" name="name" type="text" required maxlength="32" enterkeyhint="search" placeholder="例如，成都人民公园" value="'+esc(s.name)+'">'+
  '<div class="row searchModes"><a class="primary" id="mapSearch" href="https://maps.apple.com/" target="_blank" rel="noopener noreferrer">'+I('map',17)+'<span></span></a>'+
  b('search','应用内搜索','light')+'</div>'+
  '<div class="searchResults"></div>'+
  '<details id="handoff" '+(s.away?'open':'')+'><summary>粘贴地图分享结果</summary>'+
  '<p class="contact">在苹果地图或百度地图选好地点，复制分享链接，切回沿途粘贴。链接里有可识别的坐标时会自动标记。</p>'+
  '<div class="row"><textarea rows="2" id="shareText" aria-label="地图分享内容" maxlength="4096" placeholder="粘贴分享文字或链接"></textarea>'+b('attach','使用','light')+'</div></details>'+
  saved+'<p id="shareHint" role="status"></p></div>'
}
function updateMapSearch(){
 const link=$('#mapSearch')
 if(!link)return
 const name=$('[name=name]').value.trim()
 const mobile=matchMedia('(pointer: coarse)').matches||/iPhone|iPad|Android/i.test(navigator.userAgent)
 const baidu=draft.provider==='baidu'
 for(const [i,button] of $('.mapProviders').querySelectorAll('button').entries()){
  button.setAttribute('aria-pressed',String(i===Number(baidu)))
 }
 link.querySelector('span').textContent=baidu?'百度地图搜索 ↗':'苹果地图搜索 ↗'
 link.href=baidu?baiduSearch(name,mobile):appleSearch(name)
}
function beforeMapSearch(event){
 const input=$('[name=name]')
 if(!input.value.trim()||working){
  event.preventDefault()
  if(!working){input.focus();toast('请先输入地名，可以加上城市名')}
  return
 }
 updateMapSearch()
 searchRequest?.abort()
 $('.searchResults').replaceChildren()
 $('#handoff').open=true
 draft.away=true
 if(!confirm('将地点名称发送给'+(draft.provider==='baidu'?'百度地图':'苹果地图')+'进行搜索？')){event.preventDefault();return}
 const values=Object.fromEntries(new FormData(input.form))
 saveHandoff({tripId:trip.id,sel,tab,draft:{...draft,...values},lat:$('#lat').value,lng:$('#lng').value})
  .catch(()=>toast('草稿未能暂存，请保留当前页面'))
}
function attachResult(){
 const parsed=parseShare($('#shareText').value)
 const field=$('[name=name]')
 if(parsed.name)field.value=parsed.name
 if(!field.value.trim())throw Error('链接中没有地点名称，请先填写地点')
 if(parsed.link)draft.link=parsed.link
 if(parsed.pos)setPosition(parsed.pos)
 $('#attached').innerHTML=linkControls()
 $('#shareText').value=''
 $('#handoff').open=false
 $('#shareHint').textContent=parsed.pos?'已按链接标记，请核对位置后保存。':
  (parsed.link?'已关联链接。':'已填入地名。')+(draft.pos?'原坐标未变，请核对地图。':'请点地图标记位置，或用「应用内搜索」定位。')
 updateMapSearch()
}
async function resumeStop(){
 const data=await readHandoff().catch(()=>{if(!signal.aborted)toast('草稿未能恢复，已保存的旅程仍可查看。');return null})
 if(signal.aborted)return false
 if(!data)return false
 const f=data.form,t=trips.find(item=>item.id===f.tripId)
 if(f.editTrip){
  if(!f.draft.create&&!t)return false
  trip=t;view='editTrip';previous=t?'detail':'library';draft=f.draft;render();toast('已恢复编辑草稿');return true
 }
 if(!t||!f.draft.add&&t.stops[f.sel]?.id!==f.draft.id)return false
 trip=t;tab=f.tab;sel=f.sel;draft=f.draft;previous='detail';view='stopForm'
 for(const [key,blob] of data.uploads)pending.set(key,blob)
 render()
 $('#lat').value=f.lat;$('#lng').value=f.lng
 if(f.shareText&&$('#shareText')){$('#shareText').value=f.shareText;$('#handoff').open=true}
 toast('已恢复跳转前的草稿')
 return true
}
function stopForm(){
 const s=draft
 return titlebar(s.add?'添加地点':'编辑本站')+'<form class="pad"><div class="edit">'+placeFields(s)+'<div class="row spread">'+b('gps',I('loc',16)+'用当前位置','mini')+b('clearPos','清除坐标','mini')+'</div>'+mapBox()+'<details class="coords"><summary id="posLabel">可点地图标记，也可手填坐标</summary><div class="row"><label class="field">纬度<input id="lat" type="number" step="any" min="-85.0511" max="85.0511"></label><label class="field">经度<input id="lng" type="number" step="any" min="-180" max="180"></label></div></details><div class="row">'+field('到达日期','date','date',s.date)+field('到达时间','time','time',s.time)+'</div><label class="field">随记<textarea name="note" rows="3" maxlength="600" placeholder="想记住的那一刻…">'+esc(s.note)+'</textarea></label><div class="small">沿途照片 · 新照片最长边 '+MAX_PHOTO_EDGE+' 像素</div><div class="thumbs">'+thumbnails()+'</div></div>'+save('保存地点')+(s.add?'':b('deleteStop','删除本站','danger'))+'</form>'
}
function setPosition(pos,zoom=14){
 draft.pos=pos
 $('#lat').value=pos?.[0]??'';$('#lng').value=pos?.[1]??''
 $('#posLabel').textContent=pos?'已标记 · '+pos.map(x=>x.toFixed(5)).join(', '):'可点地图标记，也可手填坐标'
 selectPosition(pos,zoom)
}
function inputPos(){
 const a=$('#lat'),o=$('#lng')
 if(!a.value&&!o.value)return null
 const pos=[a.valueAsNumber,o.valueAsNumber]
 if(!validPos(pos))throw Error('纬度和经度需同时填写，请检查范围')
 return pos
}
function render(top=true){
 if(signal.aborted)return
 searchRequest?.abort()
 unmount()
 if(download){URL.revokeObjectURL(download);download=null}
 screen.className=view==='viewer'?'viewer':''
 screen.innerHTML=({detail,library,viewer,editTrip,stopForm,world,settings})[view]()
 for(const form of screen.querySelectorAll('form')){form.autocomplete='off';form.spellcheck=false}
 if(top)window.scrollTo(0,0)
 if(view==='stopForm'){
  updateMapSearch()
  $('#mapSearch')?.addEventListener('click',beforeMapSearch)
  picker($('.geo'),draft.pos,trip.stops.filter(s=>s.pos).at(-1)?.pos,setPosition)
  setPosition(draft.pos,0)
 }else if($('.geo')){
  const groups=(view==='world'?ownTrips():[trip]).map(t=>t.stops.map((s,i)=>({s,i,t})))
  plot($('.geo'),groups,view==='world'?null:trip.stops[sel],marker,({t,i})=>{
   if(!working)openTrip(t,i,view==='world')
  })
 }
 if(view==='settings'){
  updateCacheStatus()
 }
 if(view==='detail'){
  const active=$('.pathrow .active')
  if(active)active.parentNode.scrollLeft=active.offsetLeft-80

 }
 showImages()
}
function openTrip(t,i=0,top=true){
 trip=t;tab=0;sel=i;view='detail';render(top)
}
function today(){
 const d=new Date()
 return new Date(+d-d.getTimezoneOffset()*60000).toISOString().slice(0,10)
}
function startStop(add){
 previous='detail'
 const last=trip.stops.at(-1)
 const date=today()>=trip.start&&today()<=trip.end?today():last?.date||trip.start
 draft=add?{name:'',date,time:new Date().toTimeString().slice(0,5),note:'',pics:[],add:true,id:uid(),pos:null}:{...trip.stops[sel],pics:[...trip.stops[sel].pics],add:false}
 view='stopForm'
}
async function persist(next){
 await savingDraft.catch(()=>{});await commit(next)
 trips=next
 pending.clear()
 navigator.storage?.persist?.().catch(()=>{})
}
async function replaceTrip(t){
 await persist(trips.map(old=>old===trip?t:old))
 trip=t
}
async function saveForm(form){
 if(view==='stopForm'&&$('#shareText')?.value.trim())attachResult()
 if(!form.reportValidity())return
 const f=Object.fromEntries(new FormData(form))
 f.name=f.name.trim()
 if(!f.name)throw Error('请填写名称')
 if(view==='editTrip'){
  if(f.start>f.end)throw Error('结束日期应在出发当天或之后')
  if(draft.create){
   const created={...f,stops:[],id:uid()}
   await persist([created,...trips]);trip=created;sel=tab=0;startStop(true);render();return
  }
  if(trip.stops.some(s=>s.date<f.start||s.date>f.end))throw Error('日期范围需要包含已记录的地点')
  await replaceTrip({...trip,...f})
 }else{
  const stop={id:draft.id,...f,pics:draft.pics.slice(),pos:inputPos()}
  if(mapLink(draft.link))stop.link=draft.link
  const stops=trip.stops.slice()
  if(draft.add)stops.push(stop);else stops[sel]=stop
  stops.sort((a,b)=>(a.date+a.time).localeCompare(b.date+b.time))
  const t={...trip,local:false,stops,start:f.date<trip.start?f.date:trip.start,end:f.date>trip.end?f.date:trip.end}
  if(!stops.some(s=>s.pics.includes(t.cover)))delete t.cover
  await replaceTrip(t);sel=stops.indexOf(stop);tab=0
 }
 draft=null;view='detail';render();toast('已保存在这台设备上',1800)
}
async function search(){
 const q=$('[name=name]').value.trim()
 if(!q){toast('先输入地点名称');return}
 if(!confirm('将地点名称发送给 Photon 进行在线搜索？'))return
 const area=$('.searchResults')
 searchRequest?.abort()
 const req=searchRequest=new AbortController()
 const timeout=setTimeout(()=>req.abort(),8500)
 area.textContent='正在搜索…'
 try{
  results=await searchPlaces(q,req.signal)
  if(req!==searchRequest)return
  area.innerHTML=results.length?results.map((r,i)=>b('result:'+i,esc(r.label))).join(''):'没有匹配地点，可以在地图上点选。'
 }catch{if(req===searchRequest)area.textContent='搜索暂不可用，可点选地图或手填坐标。'}
 finally{clearTimeout(timeout)}
}
async function act(el){
 const [key,raw]=el.dataset.do.split(':'),i=Number(raw)
 const stay=['tab','pin','step','move','zoom'].includes(key)
 switch(key){
  case 'lock':lock();return
  case 'tab':tab=i;break
  case 'step':sel=(sel+i+trip.stops.length)%trip.stops.length;break
  case 'move':num=(num+i+all().length)%all().length;break
  case 'pin':case 'select':sel=i;tab=0;break
  case 'zoom':if(!all().length)return;num=i;view='viewer';break
  case 'cover':await replaceTrip({...trip,cover:all()[num].p});toast('已设为旅行封面');view='detail';break
  case 'detail':view='detail';break
  case 'list':view='library';break
  case 'world':view='world';break
  case 'settings':view='settings';break
  case 'open':openTrip(trips[i],isDemo(trips[i])?1:0);return
  case 'new':case 'editTrip':
   previous=view;view='editTrip'
   draft=key==='new'?{name:'',start:today(),end:today(),create:true}:{...trip,create:false}
   break
  case 'edit':case 'add':startStop(key==='add');break
  case 'cancel':if(view==='stopForm'||view==='editTrip')await saveHandoff(null);pending.clear();view=previous;draft=null;break
  case 'save':return saveForm(el.form)
  case 'remove':pending.delete(draft.pics[i]);draft.pics.splice(i,1);$('.thumbs').innerHTML=thumbnails();showImages();return
  case 'deleteTrip':
   if(!confirm('删除「'+trip.name+'」及其中的所有照片和地点？此操作无法撤销。'))return
   await persist(trips.filter(t=>t!==trip));trip=null;view='library';break
  case 'deleteStop':{
   if(!confirm('删除「'+draft.name+'」和本站照片？此操作无法撤销。'))return
   const stops=trip.stops.filter((s,j)=>j!==sel)
   const cover=stops.some(s=>s.pics.includes(trip.cover))?trip.cover:undefined
   await replaceTrip({...trip,stops,cover,local:false})
   sel=Math.max(0,sel-1);view='detail';break
  }
  case 'provider':draft.provider=i===1?'baidu':'apple';updateMapSearch();return
  case 'attach':attachResult();return
  case 'unlink':delete draft.link;$('#attached').replaceChildren();if($('#shareHint'))$('#shareHint').textContent='';return
  case 'search':search();return
  case 'result':setPosition(results[i].pos);$('.searchResults').replaceChildren();return
  case 'clearPos':setPosition(null);return
  case 'gps':{
   const current=draft
   if(!navigator.geolocation){toast('定位不可用，请点选地图');return}
   navigator.geolocation.getCurrentPosition(g=>{
    if(signal.aborted||current!==draft||view!=='stopForm')return
    const pos=[g.coords.latitude,g.coords.longitude]
    if(validPos(pos))setPosition(pos)
   },()=>toast('未能定位，可点选地图或手填坐标'),{timeout:10000})
   return
  }
  case 'remind':
   await vault.commit(trips,pending,Date.now()+7*86400000)
   if(signal.aborted)return
   render();toast('7 天后在沿途内提醒你备份');return
  case 'export':{
   toast('正在打包，请稍候…',30000)
   const blob=await backup(ownTrips(),vault)
   if(signal.aborted)return
   if(download)URL.revokeObjectURL(download)
   download=URL.createObjectURL(blob)
   const link=document.createElement('a')
   link.href=download;link.download='沿途-'+today()+'.yantu';link.textContent='保存加密备份 · '+(blob.size/1048576).toFixed(2)+' MB'
   link.className='backup-link'
   $('#out').replaceChildren(link);toast('备份已生成，请点击保存')
   return
  }
 }
 render(!stay||key==='zoom')
}
screen.addEventListener('click',e=>{
 if(e.target.closest('.savedLink')&&!confirm('将在外部地图打开此地点链接，是否继续？')){e.preventDefault();return}
 const el=e.target.closest('[data-do]')
 if(el)run(()=>act(el))
})
screen.addEventListener('input',e=>{
 if(view==='stopForm'&&e.target.name==='name'){
  updateMapSearch()
  searchRequest?.abort();searchRequest=null
  $('.searchResults')?.replaceChildren()
 }
})
screen.addEventListener('keydown',e=>{
 if(e.key==='Enter'&&!e.isComposing&&view==='stopForm'&&e.target.name==='name'&&$('#mapSearch')){
  e.preventDefault();$('#mapSearch').click()
 }
})
screen.addEventListener('submit',e=>{e.preventDefault();run(()=>saveForm(e.target))})
screen.addEventListener('change',e=>{
 const input=e.target
 if(input.name==='start'&&draft.create&&input.form.elements.end.value===draft.end){
  input.form.elements.end.value=input.value;draft.end=input.value
 }
 if(input.id==='online'){
  if(input.checked&&!confirm('本次解锁期间将向 OpenStreetMap 请求所浏览区域的地图，是否继续？'))input.checked=false
  setOnlineMaps(input.checked)
 }
 if(['lat','lng'].includes(input.id)&&$('#lat').value&&$('#lng').value){
  try{setPosition(inputPos())}catch{toast('请检查坐标范围')}
 }
 if(input.id==='restore'&&input.files[0]){
  let file=input.files[0];input.value=''
  run(async()=>{
   if(!/\.zip$/i.test(file.name)){
    const password=await askPassword()
    if(!password||signal.aborted)return
    file=await unpack(file,password)
   }else if(!confirm('这是未加密的旧版 ZIP。请只导入自己导出的沿途备份。继续？'))return
   if(signal.aborted||!confirm('导入将新增旅行副本，保留原有记录。继续？'))return
   toast('正在验证并导入…',30000)
   const added=await restoreBackup(file,trips,vault).catch(err=>{
    if(err.name==='QuotaExceededError')throw err
    throw Error('无法导入，请检查备份文件，原记录未改动。')
   })
   trips=[...added,...trips];view='library';render()
   toast(added.length?'已恢复 '+added.length+' 趟旅行':'已有相同的旅行记录')
  })
 }else if(input.type==='file'&&input.files.length)run(async()=>{
  const files=[...input.files]
  let failed=0
  for(const [i,file] of files.entries()){
   toast('正在处理照片 '+(i+1)+' / '+files.length,8000)
   if(signal.aborted)return
   try{const key=uid(),photo=await compress(file);if(signal.aborted)return;pending.set(key,photo);draft.pics.push(key)}catch{failed++}
  }
  $('.thumbs').innerHTML=thumbnails();showImages()
  toast(failed?failed+' 张照片无法读取，请转换为 JPEG 后重试':'照片已添加，请保存地点',2500)
 })
})
document.addEventListener('yantu-images',showImages,{signal})
let touch
screen.addEventListener('touchstart',e=>{touch=e.touches.length===1&&e.target.closest('.viewer>.photo')?e.touches[0]:null},{passive:true})
screen.addEventListener('touchend',e=>{
 if(!touch||view!=='viewer')return
 const p=e.changedTouches[0],dx=p.clientX-touch.clientX
 if(Math.abs(dx)>55&&Math.abs(dx)>Math.abs(p.clientY-touch.clientY))screen.querySelector('[data-do="move:'+(dx<0?1:-1)+'"]')?.click()
 touch=null
})
function updateCacheStatus(){
 const node=$('#cache')
 if(node)node.textContent= navigator.serviceWorker?.controller?'已启用离线启动。在线街道底图和地点搜索需要联网。':'离线启动尚未就绪，请保持联网。'
}
navigator.serviceWorker?.addEventListener('controllerchange',updateCacheStatus,{signal})
signal.addEventListener('abort',()=>{
 searchRequest?.abort();clearTimeout(toastTimer);unmount();setOnlineMaps(false)
 if(download)URL.revokeObjectURL(download)
 results=[];trips=[];trip=draft=touch=null
},{once:true})
const capture=()=>{
 if(!working&&draft&&(view==='stopForm'||view==='editTrip')){
  const form=$('form')
  if(form){
   const values=Object.fromEntries(new FormData(form))
   const snapshot={editTrip:view==='editTrip',tripId:draft.create?undefined:trip?.id,sel,tab,draft:{...draft,...values},lat:$('#lat')?.value,lng:$('#lng')?.value,shareText:$('#shareText')?.value}
   return saveHandoff(snapshot)
  }
 }
 return savingDraft
}
trips=vault.takeBook(example)
trip=ownTrips()[0]
if(!await resumeStop()&&!signal.aborted){
 if(trip)openTrip(trip);else render()
 if(ownTrips().length&&vault.reminderDue)toast('请前往「数据与备份」另存加密备份。',4200)
}
return capture
}
