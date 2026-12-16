const store=chrome.storage.local
const defaults = [
  {site:'chatgpt.com', folder:'ChatGPT', enabled:true},
  {site:'midjourney.com', folder:'Midjourney', enabled:true},
  {site:'jimeng.jianying.com', folder:'即梦', enabled:true, media:'both'}
]
const state=store.get(null)
store.onChanged.addListener(async changes=>{
  const all=await state
  for (const k of ['rules','schema','archive']) if (changes[k]) all[k]=changes[k].newValue
})
function rulesFor({rules=defaults,schema=1}) {
  if (schema<2 && !rules.some(r=>r.site===defaults[2].site)) rules=[...rules,defaults[2]]
  if (schema>=3) return rules
  return rules.map(rule=>{
    const folder=rule.folder.replace(/^\/Users\/[^/]+\/Documents\/素材\//,'').replace(/^素材\//,'')
    return {...rule,folder}
  })
}
function domain(raw) {
  try {
    const u = new URL(raw)
    if (u.protocol === 'blob:') return new URL(u.origin).hostname
    if (/^https?:$/.test(u.protocol)) return u.hostname.replace(/\.$/,'')
  } catch {}
  return ''
}
function cleanSite(input) {
  const host = domain(/^https?:\/\//i.test(input) ? input : 'https://' + input)
  return host.includes('.') && !host.includes('..') && !host.startsWith('.') ? host : ''
}
function validFolder(path) {
  return path.split('/').every(part => part && part === part.trim() &&
    !part.endsWith('.') && !/[\\:*?"<>|\x00-\x1f]/.test(part))
}
function target(item, rules) {
  const name = item.filename.split(/[\\/]/).pop()
  if (!name || name === '.' || name === '..') return
  const picture = /^image\//i.test(item.mime) || /\.(png|jpe?g|jfif|gif|webp|avif|bmp|svg|ico|tiff?|heic|heif|jxl)$/i.test(name)
  const video = /^video\//i.test(item.mime) || /\.(mp4|mov|m4v|webm|mkv|avi|mpg|mpeg|3gp|wmv|flv|ogv|m2ts)$/i.test(name)
  if (!picture && !video) return
  for (const url of [item.referrer,item.url,item.finalUrl]) {
    const host=domain(url)
    let rule
    for (const r of rules) if ((!rule || r.site.length>rule.site.length) &&
      (host===r.site || host.endsWith('.'+r.site))) rule=r
    if (!rule) continue
    const {folder,enabled,media}=rule
    if (!enabled || (media==='video' ? !video : media!=='both' && !picture)) return
    if (validFolder(folder)) return {filename:folder+'/'+name,conflictAction:'uniquify'}
    return
  }
}
