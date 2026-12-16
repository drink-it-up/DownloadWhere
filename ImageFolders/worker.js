importScripts('rules.js','channel.js')
const move=channel(30000), busy=new Set()
chrome.action.onClicked.addListener(()=>chrome.runtime.openOptionsPage())
chrome.downloads.onDeterminingFilename.addListener((item,suggest)=>{
  state.then(async all=>{
    const match=target(item,rulesFor(all))
    if (!match?.folder) return match
    const prefix='DW-'+crypto.randomUUID()+'-', key='pending'+item.id
    const job={prefix,folder:match.folder}
    move().catch(()=>{})
    await store.set({[key]:job})
    all[key]=job
    return {filename:prefix+match.name,conflictAction:'uniquify'}
  }).then(result=>result?suggest(result):suggest(),()=>suggest())
  return true
})
async function finish(key,delta) {
  const all=await state, job=all[key]
  if (!job || busy.has(key)) return
  if (delta?.filename) job.path=delta.filename.current
  if (delta && !delta.state) return
  if (delta?.state.current==='complete' && job.path) job.file=job.path
  busy.add(key)
  try {
    if (!job.file) {
      const [item]=await chrome.downloads.search({id:Number(key.slice(7))})
      if (item?.state==='in_progress' || item?.canResume) return
      if (item?.state==='complete') job.file=item.filename
    }
    const parts=job.file?.split('/')
    if (parts && (job.dir ? parts.at(-2)===job.dir : parts.at(-1).startsWith(job.prefix)))
      await move({action:'move',file:job.file,folder:job.folder})
    await store.remove(key)
    delete all[key]
    if (job.error && !Object.values(all).some(j=>j?.error)) await chrome.action.setBadgeText({text:''})
  } catch(e) {
    await chrome.alarms.create(key,{delayInMinutes:1})
    if (job.error!==e.message) await store.set({[key]:Object.assign(job,{error:e.message})})
    await chrome.action.setBadgeText({text:'!'})
  } finally {busy.delete(key)}
}
chrome.downloads.onChanged.addListener(d=>finish('pending'+d.id,d))
chrome.alarms.onAlarm.addListener(a=>finish(a.name))
async function resume(){
  for (const key of Object.keys(await state)) if (/^pending\d+$/.test(key)) finish(key)
}
chrome.runtime.onStartup.addListener(resume)
chrome.runtime.onInstalled.addListener(resume)
