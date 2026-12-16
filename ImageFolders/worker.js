importScripts('rules.js','channel.js')
const link=channel(5000), busy=new Set()
chrome.action.onClicked.addListener(()=>chrome.runtime.openOptionsPage())
chrome.downloads.onDeterminingFilename.addListener((item,suggest)=>{
  state.then(async all=>{
    const result=target(item,rulesFor(all))
    if (!result || !all.archive) return result
    const folder=result.filename.split('/').slice(0,-1).join('/')
    await store.set({['archive'+item.id]:{folder}})
    return {...result,filename:'DownloadWhere/'+result.filename}
  }).then(result=>result ? suggest(result) : suggest(),()=>suggest())
  return true
})
async function finish(key) {
  if (!/^archive\d+$/.test(key) || busy.has(key)) return
  busy.add(key)
  try {
    const job=(await store.get(key))[key]
    if (!job) return
    const [item]=await chrome.downloads.search({id:Number(key.slice(7))})
    if (item?.state==='in_progress' || item?.canResume) return
    if (item?.state==='complete' && item.exists!==false &&
        item.filename.slice(0,item.filename.lastIndexOf('/')).endsWith('/DownloadWhere/'+job.folder)){
      const reply=await link({action:'archive',file:item.filename,folder:job.folder})
      if (!reply.ok) throw Error('请更新 Mac 助手')
    }
    await store.remove(key)
    if (!Object.values(await store.get(null)).some(x=>x?.error)) await chrome.action.setBadgeText({text:''})
  } catch(e) {
    const job=(await store.get(key))[key]
    if (job) await store.set({[key]:{...job,error:e.message}})
    await chrome.action.setBadgeText({text:'!'})
    await chrome.alarms.create(key,{delayInMinutes:1})
  } finally {busy.delete(key)}
}
chrome.downloads.onChanged.addListener(d=>{if(d.state) finish('archive'+d.id)})
chrome.alarms.onAlarm.addListener(a=>finish(a.name))
const resume=async()=>Object.keys(await store.get(null)).forEach(finish)
chrome.runtime.onStartup.addListener(resume)
chrome.runtime.onInstalled.addListener(resume)
