const defaults = [
  {site:'chatgpt.com', folder:'素材/ChatGPT', enabled:true},
  {site:'midjourney.com', folder:'素材/Midjourney', enabled:true},
  {site:'jimeng.jianying.com', folder:'素材/即梦', enabled:true, media:'both'}
]
async function loadRules() {
  const {rules, schema} = await chrome.storage.local.get({rules:defaults, schema:1})
  if (schema < 2 && !rules.some(r=>r.site==='jimeng.jianying.com')) {
    return [...rules, defaults[2]]
  }
  return rules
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
  const hosts = [item.referrer,item.url,item.finalUrl].map(domain)
  for (const host of hosts) {
    const matches = rules.filter(r => host === r.site || host.endsWith('.'+r.site))
    const rule = matches.sort((a,b)=>b.site.length-a.site.length)[0]
    if (!rule) continue
    if (rule.media === 'video' ? !video : rule.media !== 'both' && !picture) return
    if (rule.enabled && rule.folder.startsWith("/")) return {folder:rule.folder,name}
    return rule.enabled && validFolder(rule.folder) ?
      {filename:rule.folder+'/'+name, conflictAction:'uniquify'} : undefined
  }
}
