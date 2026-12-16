importScripts('rules.js','channel.js')
const move=channel('',5000), store=chrome.storage.local, busy=new Set()
chrome.action.onClicked.addListener(()=>chrome.runtime.openOptionsPage())
chrome.downloads.onDeterminingFilename.addListener((item,suggest)=>{
  loadRules().then(async rules=>{
    const match=target(item,rules)
    if (!match?.folder) return match
    const prefix='DW-'+crypto.randomUUID()+'-'
    await store.set({['pending'+item.id]:{prefix,folder:match.folder}})
    return {filename:prefix+match.name,conflictAction:'uniquify'}
  }).then(result=>result?suggest(result):suggest(),()=>suggest())
  return true
})
async function finish(key) {
  if (busy.has(key)) return
  busy.add(key)
  let job
  try {
    job=(await store.get(key))[key]
    if (!job) return
    const [item]=job.file ? [{state:'complete',filename:job.file}] : await chrome.downloads.search({id:Number(key.slice(7))})
    if (item?.state==='in_progress' || item?.canResume) return
    if (item?.state==='complete') {
      const file=item.filename, parts=file.split('/')
      if (job.dir ? parts.at(-2)===job.dir : parts.at(-1).startsWith(job.prefix)) {
        job.file=file
        const reply=await move({action:'move',file,folder:job.folder})
        if (!reply.ok && !reply.missing) throw Error(reply.error)
      }
    }
    await store.remove(key)
    if (job.error && !Object.values(await store.get(null)).some(j=>j?.error))
      await chrome.action.setBadgeText({text:''})
  } catch(e) {
    await chrome.alarms.create(key,{delayInMinutes:1})
    if (job && job.error!==e.message) await store.set({[key]:{...job,error:e.message}})
    await chrome.action.setBadgeText({text:'!'})
  } finally {busy.delete(key)}
}
async function resume(){
  for(const key of Object.keys(await store.get(null))) if(/^pending\d+$/.test(key)) finish(key)
}
chrome.downloads.onChanged.addListener(d=>{if(d.state) finish('pending'+d.id)})
chrome.alarms.onAlarm.addListener(a=>finish(a.name))
chrome.runtime.onStartup.addListener(resume)
chrome.runtime.onInstalled.addListener(resume)
