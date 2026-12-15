importScripts('rules.js','channel.js')
const move=channel('',5000)
chrome.action.onClicked.addListener(() => chrome.runtime.openOptionsPage())
const key=id=>'pending'+id
chrome.downloads.onDeterminingFilename.addListener((item,suggest)=>{
  loadRules().then(async rules=>{
    const match=target(item,rules)
    if (!match?.folder) return match
    const dir='素材暂存-'+crypto.randomUUID()
    await chrome.storage.local.set({[key(item.id)]:{dir,folder:match.folder}})
    return {filename:dir+'/'+match.name,conflictAction:'uniquify'}
  }).then(result=>result ? suggest(result) : suggest(),()=>suggest())
  return true
})
async function finish(id) {
  const k=key(id)
  const pending=(await chrome.storage.local.get(k))[k]
  if (!pending) return
  const [item]=await chrome.downloads.search({id})
  if (!item || item.state==='interrupted' && !item.canResume) return chrome.storage.local.remove(k)
  if (item.state!=='complete') return
  try {
    if (item.filename.split('/').at(-2)!==pending.dir) return
    const result=await move({action:'move',file:item.filename,folder:pending.folder})
    if (!result.ok) throw Error(result.error)
  } catch(e) {
    await chrome.storage.local.set({lastError:e.message+' · 请查看 '+item.filename})
    await chrome.action.setBadgeText({text:'!'})
  } finally {await chrome.storage.local.remove(k)}
}
chrome.downloads.onChanged.addListener(d=>{if(d.state) finish(d.id)})
chrome.runtime.onStartup.addListener(async()=>{
  for(const k of Object.keys(await chrome.storage.local.get(null))) if(/^pending\d+$/.test(k)) finish(Number(k.slice(7)))
})
