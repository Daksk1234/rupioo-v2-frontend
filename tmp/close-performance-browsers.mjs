for (const port of [9225,9226]) {
 try {
  const info=await fetch(`http://127.0.0.1:${port}/json/version`).then(r=>r.json());
  await new Promise(resolve=>{
   const socket=new WebSocket(info.webSocketDebuggerUrl);
   const timer=setTimeout(()=>{socket.close();resolve();},1500);
   socket.onopen=()=>socket.send(JSON.stringify({id:1,method:'Browser.close'}));
   socket.onclose=()=>{clearTimeout(timer);resolve();};
   socket.onerror=()=>{clearTimeout(timer);resolve();};
  });
  console.log(`Closed performance browser on ${port}`);
 } catch {}
}
