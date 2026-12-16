const $=s=>document.querySelector(s), list=$('#list'), save=$('#save')
const message=s=>$('#status').textContent=s
const helper=channel(), picker=channel('_picker'), store=chrome.storage.local
async function check(folder) {
  const reply=await helper({action:'check',folder})
  if (!reply.ok) throw Error(reply.error || '请更新 Mac 助手')
}
function addRow({site='',folder='',enabled=true,media='both'}={}) {
  const row=$('template').content.firstElementChild.cloneNode(true)
  const [toggle,host,path]=row.querySelectorAll('input')
  row.querySelector('select').value=media
  toggle.checked=enabled
  host.value=site
  path.value=folder
  row.querySelector('.browse').onclick=async()=>{
    if (save.disabled) return
    save.disabled=true
    try {
      const reply=await picker({action:'choose'})
      if (reply.cancel) return
      message('正在检查写入权限…')
      await check(reply.folder)
      path.value=path.title=reply.folder
      message('可以写入，请保存规则')
    } catch(e) {message(e.message)}
    finally {save.disabled=false}
  }
  row.querySelector('.remove').onclick=()=>{row.remove(); changed()}
  list.append(row)
  return host
}
const changed=$('form').oninput=()=>message('有未保存的更改')
$('#add').onclick=()=>addRow().focus()
$('form').onsubmit=async event=>{
  event.preventDefault()
  if (save.disabled) return
  save.disabled=true
  const rules=[]
  try {
    for (const row of list.children) {
      const [toggle,host,path]=row.querySelectorAll('input')
      const site=cleanSite(host.value.trim()), folder=path.value
      if (!site || rules.some(r=>r.site===site)) return message('请填写有效且不重复的域名')
      if (folder.startsWith('/')) {
        if (toggle.checked) await check(folder)
      } else if (!validFolder(folder)) return message('请输入有效路径')
      host.value=site
      rules.push({site,folder,enabled:toggle.checked,media:row.querySelector('select').value})
    }
    await store.set({rules,schema:2})
    message('已保存，下次下载生效')
  } catch(e) {message('未保存 · '+e.message)}
  finally {save.disabled=false}
}
loadRules().then(rules=>rules.forEach(r=>addRow({media:'image',...r})))
picker({action:'ping'}).catch(()=>{})
helper({action:'ping'}).then(()=>$('#helper').textContent='✓ Mac 助手已连接')
  .catch(()=>$('#helper').textContent='请安装 Mac 助手后重新加载扩展，或使用相对路径。')
async function showErrors(){
  const jobs=Object.entries(await store.get(null)).filter(([k,v])=>/^pending\d+$/.test(k) && v.error)
  $('#error').textContent=jobs.map(([,v])=>v.error+'，每分钟自动重试 · '+v.file).join('；')
}
store.onChanged.addListener(showErrors)
showErrors()
