function channel(idle=0) {
  let port, timer
  const queue=[]
  function connect() {
    const p=chrome.runtime.connectNative('local.imagefolders')
    p.onMessage.addListener(reply=>{
      const job=queue.shift()
      if (reply.error) job.reject(Error(reply.error))
      else job.resolve(reply)
      if (idle && !queue.length) timer=setTimeout(()=>{p.disconnect(); port=null},idle)
    })
    p.onDisconnect.addListener(()=>{
      const error=Error(chrome.runtime.lastError?.message || '助手已断开')
      if (port!==p) return
      port=null
      for (const job of queue.splice(0)) job.reject(error)
    })
    return p
  }
  return async message=>{
    if (!message && port) return
    clearTimeout(timer)
    port ||= connect()
    port.postMessage(message || {action:'ping'})
    return new Promise((resolve,reject)=>queue.push({resolve,reject}))
  }
}
