import {openDatabase,phase,openVault} from './vault.js'
import {mount} from './app.js'

const root=document.getElementById('michi-phone')
const snack=document.getElementById('snack')
const timeout=180000
let db,session,timer,deadline=0,generation=0,concealed=0,closing=Promise.resolve()
const logo='<img class="vault-icon" src="icon-180.png?v=2" alt="" width="70" height="70">'
function panel(html){
 root.innerHTML='<section class="vault">'+logo+'<div class="brand">沿途 · 旅行手记</div>'+html+'</section>'
 window.scrollTo(0,0)
}
function message(text){
 panel('<h1>沿途</h1><p role="status"></p>')
 root.querySelector('p').textContent=text
}
function setDeadline(){
 deadline=Date.now()+timeout
 clearTimeout(timer)
 timer=setTimeout(()=>{if(session)lock()},timeout)
}
function activity(event){
 if(!session||!event.isTrusted)return
 if(Date.now()>=deadline){
  event.preventDefault();event.stopImmediatePropagation();lock()
 }else setDeadline()
}
for(const event of ['pointerdown','touchstart','keydown','input','wheel','click']){
 window.addEventListener(event,activity,{capture:true,passive:false})
}
function lock(){
 const active=session
 if(!active)return
 session=null
 ++generation
 clearTimeout(timer)
 document.querySelector('#backupPrompt')?.close()
 root.hidden=true
 let draft
 try{draft=active.capture?.()}catch{draft=Promise.reject(Error())}
 active.controller.abort()
 root.replaceChildren()
 snack.hidden=true;snack.textContent=''
 document.body.classList.remove('busy')
 root.hidden=false
 message('已上锁')
 const epoch=generation
 closing=Promise.resolve(draft).then(()=>'',()=>'未能保存编辑草稿。已保存的旅行仍可查看。').finally(()=>active.vault.close())
 closing.then(info=>{
  if(generation===epoch)showGate('locked',info)
 })
}
function conceal(){
 ++concealed
 if(session)lock()
 for(const field of document.querySelectorAll('input[type=password]'))field.value=''
 if(root.querySelector('#unlock')&&!root.querySelector('button')?.disabled)root.querySelector('#unlock').reset()
}
document.addEventListener('visibilitychange',()=>{
 if(document.hidden)conceal()
 else if(session&&Date.now()>=deadline)lock()
})
window.addEventListener('pagehide',conceal)
window.addEventListener('pageshow',event=>{if(event.persisted)conceal()})

function askPassword(){
 return new Promise(resolve=>{
  const box=document.createElement('dialog')
  box.id='backupPrompt'
  box.innerHTML='<form autocomplete="off"><h2>解密备份</h2><p>输入导出这份备份时使用的密码。导入后将用当前设备的密码加密。</p><input aria-label="备份密码" type="password" required maxlength="256" placeholder="备份密码" autocomplete="off"><div><button type="button">取消</button><button type="submit">继续</button></div></form>'
  document.body.append(box)
  const field=box.querySelector('input')
  box.querySelector('button').onclick=()=>box.close()
  box.querySelector('form').onsubmit=e=>{e.preventDefault();box.close('ok')}
  box.onclose=()=>{
   const text=box.returnValue==='ok'?field.value:null
   field.value='';box.remove();resolve(text)
  }
  box.showModal();field.focus()
 })
}
function showGate(mode,notice=''){
 const first=mode!=='locked',old=mode==='upgrade'
 const title=old?'加密已有旅程':first?'设置本机密码':'解锁沿途'
 const note=old?'此设备有旧版数据，尚未加密。设置密码后将加密全部旅程、照片和草稿。请保持应用打开，直到完成。':first?'旅程、位置、随记和照片将在这台设备上加密保存。':'输入这台设备上的沿途密码，继续查看你的旅程。'
 const install=mode==='new'&&!navigator.standalone&&!matchMedia('(display-mode: standalone)').matches&&/iPhone|iPad|iPod/.test(navigator.userAgent)
 panel('<h1>'+title+'</h1><p>'+note+'</p>'+
  (install?'<p>想从桌面使用？先在 Safari 分享菜单中选择「添加到主屏幕」，再从图标打开并设置密码。两个入口可能各自保存记录。</p>':'')+
  '<form id="unlock" autocomplete="off"><label>本机密码<input id="pass" required type="password" autocomplete="'+(first?'new-password':'current-password')+'" maxlength="256" placeholder="'+(first?'至少 12 个字符':'请输入密码')+'"></label>'+
  (first?'<label>再次输入<input id="repeat" type="password" autocomplete="new-password" required maxlength="256" placeholder="确认本机密码"></label>':'')+
  '<p class="vault-error" aria-live="polite"></p><button type="submit" class="primary">'+(first?'加密并进入':'解锁')+'</button></form>'+
  '<p class="vault-tip">'+(first?'请使用独有的长密码并妥善保存。忘记密码无法恢复数据。':'离开应用或闲置 3 分钟后上锁，密码无法找回。')+'</p>'+
  '<small>仅本机使用 · 无需注册 · 1.4.0</small>')
 const form=root.querySelector('form'),button=form.querySelector('button'),error=form.querySelector('.vault-error')
 error.textContent=notice
 form.onsubmit=async e=>{
  e.preventDefault()
  if(button.disabled||document.hidden)return
  let password=form.querySelector('#pass').value
  if(first&&(Array.from(password.trim()).length<12||new Set(password).size<4)){
   error.textContent='请使用至少 12 个字符的长密码，避免重复字符。';return
  }
  if(first&&form.querySelector('#repeat').value!==password){error.textContent='两次输入的密码不一致。';return}
  const epoch=++generation,visibleAt=concealed
  button.disabled=true;error.textContent=''
  button.textContent=old?'正在加密，请勿关闭…':'正在打开…'
  form.reset()
  let vault
  try{
   const open=openVault(db,password,mode,text=>button.textContent=text)
   password=null
   vault=await open
   if(epoch!==generation||document.hidden||visibleAt!==concealed){vault.close();if(epoch===generation)showGate('locked');return}
   const controller=new AbortController()
   const current={controller,vault}
   session=current;setDeadline()
   const screen=document.createElement('div')
   screen.id='michi-screen';root.replaceChildren(screen)
   current.capture=await mount(screen,vault,controller.signal,lock,askPassword)
   if(session===current)navigator.storage?.persist?.().catch(()=>{})
  }catch(err){
   if(epoch!==generation)return
   if(session){session.controller.abort();session=null;clearTimeout(timer)}
   vault?.close()
   let reason=err.name==='QuotaExceededError'?'可用空间不足，请释放空间再试。':err.name==='Error'?err.message:'无法打开记录，请检查可用空间和浏览器设置。'
   if(first&&!vault)reason+=' 原有记录未被替换。'
   if(first||vault){
    try{showGate(await phase(db),reason)}catch{message('无法读取本机数据，请保留原有数据并重新打开。')}
   }else{
    error.textContent=reason;button.textContent='解锁';button.disabled=false
    form.querySelector('#pass').focus()
   }
  }
 }
}
async function boot(){
 if(self!==top){message('请直接打开沿途。');return}
 if('serviceWorker' in navigator){
  const failed=()=>{snack.textContent='离线启动未就绪，请联网后重新打开。';snack.hidden=false}
  navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'}).then(reg=>{
   const worker=reg.installing
   if(worker)worker.addEventListener('statechange',()=>{if(worker.state==='redundant'&&!navigator.serviceWorker.controller)failed()})
   else if(!reg.active&&!reg.waiting)failed()
  }).catch(failed)
 }
 db=await openDatabase(()=>message('请关闭其他沿途窗口，再回到这里完成升级。'),()=>{
  lock();generation++;message('存储版本已更新，请重新打开沿途。')
 })
 showGate(await phase(db))
}
boot().catch(()=>message('未能打开加密存储。请保留网站数据，用更新后的 Safari 或主屏幕图标重试。'))
