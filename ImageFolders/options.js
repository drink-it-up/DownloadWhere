const $=s=>document.querySelector(s), list=$('#list'), save=$('#save')
const message=s=>$('#status').textContent=s
const helper=channel()
function addRow({site='',folder='',enabled=true,media='both'}={}) {
  const row=$('template').content.firstElementChild.cloneNode(true)
  const [toggle,host,path]=row.querySelectorAll('input')
  row.querySelector('select').value=media
  toggle.checked=enabled
  host.value=site
  path.value=folder
  row.querySelector('.browse').onclick=()=>run(async()=>{
    message('选择后将自动检查写入权限…')
    const reply=await helper({action:'choose',archive:$('#archive').checked})
    showRoot(reply)
    if (reply.cancel) return message('已取消选择')
    if (!validFolder(reply.folder)) return message('请选择 Chrome 支持的子目录名')
    path.value=path.title=reply.folder
    message('可以写入，请保存规则')
  })
  row.querySelector('.remove').onclick=()=>{row.remove(); changed()}
  list.append(row)
  return host
}
const changed=$('form').oninput=()=>message('有未保存的更改')
$('#add').onclick=()=>addRow().focus()
$('form').onsubmit=async event=>{
  event.preventDefault()
  return run(async()=>{
    const rules=[]
    for (const row of list.children) {
      const [toggle,host,path]=row.querySelectorAll('input')
      const site=cleanSite(host.value.trim()), folder=path.value
      if (!site || rules.some(r=>r.site===site)) return message('请填写有效且不重复的域名')
      if (!validFolder(folder)) return message('请填写子文件夹名，如 Midjourney')
      host.value=site
      rules.push({site,folder,enabled:toggle.checked,media:row.querySelector('select').value})
    }
    const archive=$('#archive').checked
    if (archive) await helper({action:'checkArchive'})
    await store.set({rules,schema:3,archive})
    message('已保存，下次下载生效')
  })
}
async function run(task) {
  if (save.disabled) return
  save.disabled=true
  try {await task()} catch(e) {message('未保存 · '+e.message)}
  finally {save.disabled=false}
}
state.then(all=>{
  $('#archive').checked=!!all.archive
  rulesFor(all).forEach(r=>addRow({media:'image',...r}))
})
async function errors(){
  const failed=Object.values(await store.get(null)).filter(v=>v?.error)
  $('#errors').textContent=failed.length ? failed[0].error+'。原文件保留在下载目录，每分钟重试。' : ''
}
store.onChanged.addListener(errors)
errors()
function showRoot({root}) {
  $('#helper').textContent=root ? '分类目录 · '+root : '请更新 Mac 助手以自动识别下载位置'
}
function refresh(action) {
  helper({action,archive:$('#archive').checked}).then(showRoot).catch(e=>{
    $('#helper').textContent='可以直接填写子目录名。'+e.message
  })
}
$('#archive').onchange=()=>{changed();refresh('root')}
state.then(()=>refresh('prepare'))
window.addEventListener('focus',()=>{if (!save.disabled) refresh('root')})
