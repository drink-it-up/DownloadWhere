// Each helper replies in order. Release idle download workers after a burst.
function channel(suffix='', idle=0) {
  let port, timer
  const queue=[]
  function connect() {
    const p=chrome.runtime.connectNative('local.imagefolders'+suffix)
    p.onMessage.addListener(reply=>{
      queue.shift().resolve(reply)
      if (idle && !queue.length) timer=setTimeout(()=>{p.disconnect(); port=null},idle)
    })
    p.onDisconnect.addListener(()=>{
      const error=new Error(chrome.runtime.lastError?.message || '助手已断开')
      if (port!==p) return
      port=null
      for (const job of queue.splice(0)) job.reject(error)
    })
    return p
  }
  return message=>new Promise((resolve,reject)=>{
    clearTimeout(timer)
    port ||= connect()
    port.postMessage(message)
    queue.push({resolve,reject})
  })
}
