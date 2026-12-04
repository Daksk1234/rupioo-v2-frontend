const tabs = await fetch('http://127.0.0.1:9226/json/list').then(r => r.json());
const t = tabs.find(t => t.url.startsWith('http:'));
if (t) {
 const ws = new WebSocket(t.webSocketDebuggerUrl);
 ws.onopen = () => ws.send(JSON.stringify({id:1,method:'Runtime.evaluate',params:{expression:`JSON.stringify({url:location.href,selected:document.querySelectorAll('.selectedRow').length,triggers:document.querySelectorAll('.v2ColumnTrigger').length,options:document.querySelectorAll('.v2ColumnOptions input').length,fixture:document.querySelector('#table-fixture')?.innerHTML.slice(0,500),work:window.__work})`,returnByValue:true}}));
 ws.onmessage = e => {console.log(e.data);ws.close();};
 setTimeout(()=>ws.close(),5000);
}
