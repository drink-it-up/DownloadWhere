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
    const reply=await helper({action:'choose'})
    if (reply.cancel) return message('已取消选择')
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
      if (folder.startsWith('/')) {
        if (toggle.checked) await helper({action:'check',folder})
      } else if (!validFolder(folder)) return message('请输入有效路径')
      host.value=site
      rules.push({site,folder,enabled:toggle.checked,media:row.querySelector('select').value})
    }
    await store.set({rules,schema:2})
    message('已保存，下次下载生效')
  })
}
async function run(task) {
  if (save.disabled) return
  save.disabled=true
  try {await task()} catch(e) {message('未保存 · '+e.message)}
  finally {save.disabled=false}
}
state.then(all=>rulesFor(all).forEach(r=>addRow({media:'image',...r})))
helper({action:'prepare'}).then(()=>$('#helper').textContent='✓ Mac 助手已连接')
  .catch(()=>$('#helper').textContent='请安装 Mac 助手后重新加载扩展，或使用相对路径。')
async function showErrors(){
  const jobs=Object.values(await store.get(null)).filter(v=>v?.error)
  $('#error').textContent=jobs.map(v=>v.error+'，每分钟自动重试 · '+v.file).join('；')
}
store.onChanged.addListener(c=>Object.values(c).some(v=>v.oldValue?.error || v.newValue?.error) && showErrors())
showErrors()
