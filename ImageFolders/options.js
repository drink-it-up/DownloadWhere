const $ = selector => document.querySelector(selector)
const list = $('#list')
const message = s => $('#status').textContent = s
const changed = () => message('有未保存的更改')
function addRow({site='',folder='',enabled=true,media='both'}={}) {
  const row = $('template').content.firstElementChild.cloneNode(true)
  const [toggle,host,path] = row.querySelectorAll('input')
  row.querySelector('select').value = media
  toggle.checked = enabled
  host.value = site
  path.value = folder
  const browse=row.querySelector('.browse')
  browse.onclick = async () => {
    if ($('#save').disabled) return
    browse.disabled=$('#save').disabled=true
    browse.textContent='打开中…'
    try {
      const reply = await chooseFolder()
      if (reply.cancel) return
      if (!reply.folder) return message(reply.error)
      path.value = reply.folder
      path.title = reply.folder
      changed()
    } catch(e) {message('无法打开选择器 · '+e.message)}
    finally {
      browse.disabled=$('#save').disabled=false
      browse.textContent='选择…'
    }
  }
  row.querySelector('.remove').onclick = () => {row.remove(); changed()}
  list.append(row)
  return host
}
$('form').oninput = changed
$('#add').onclick = () => {addRow().focus(); changed()}
$('form').onsubmit = async event => {
  event.preventDefault()
  const rules = []
  for (const row of list.children) {
    const [toggle,host,path] = row.querySelectorAll('input')
    const site = cleanSite(host.value.trim())
    const folder = path.value.startsWith('/') ? path.value : path.value.trim()
    if (!site || rules.some(r=>r.site===site)) {
      host.focus()
      return message('请填写有效且不重复的域名')
    }
    if (!folder.startsWith('/') && !validFolder(folder)) {
      path.focus()
      return message('请点「选择…」或填写有效路径')
    }
    host.value = site
    path.value = folder
    rules.push({site,folder,enabled:toggle.checked,media:row.querySelector('select').value})
  }
  try {
    if (rules.some(r=>r.enabled && r.folder.startsWith('/'))) {
      try {await native('ping')} catch {return message('无法连接助手，请先安装 Mac 助手')}
    }
    await chrome.storage.local.set({rules,schema:2})
    message('已保存，下次下载生效')
  } catch {message('保存失败，请重试')}
}
loadRules().then(rules=>rules.forEach(r=>addRow({media:'image',...r})))
const helper=channel(), picker=channel('_picker')
picker({action:'ping'}).catch(()=>{})
const native=action=>helper({action})
const chooseFolder=()=>picker({action:'choose'}).catch(()=>native('choose'))
native('ping').then(()=>$('#helper').textContent='✓ Mac 助手已连接，可选择本机或外接硬盘上的文件夹。')
  .catch(e=>$('#helper').textContent='Mac 助手未连接，请在 chrome://extensions 重新加载素材归档。'+e.message)
chrome.storage.local.get('lastError').then(({lastError})=>{
  if(lastError) {
    $('#error').textContent=lastError
    const clear=document.createElement('button')
    clear.type='button'
    clear.textContent='知道了'
    clear.onclick=()=>{
      chrome.storage.local.remove('lastError')
      chrome.action.setBadgeText({text:''})
      $('#error').textContent=''
    }
    $('#error').append(clear)
  }
})
