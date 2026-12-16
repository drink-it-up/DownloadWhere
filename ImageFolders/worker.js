importScripts('rules.js')
chrome.action.onClicked.addListener(()=>chrome.runtime.openOptionsPage())
chrome.downloads.onDeterminingFilename.addListener((item,suggest)=>{
  state.then(all=>target(item,rulesFor(all)))
    .then(result=>result ? suggest(result) : suggest(),()=>suggest())
  return true
})
