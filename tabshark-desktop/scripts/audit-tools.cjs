const fs=require('fs'), path=require('path'); const {JSDOM}=require('jsdom');
const SRC=path.join('/workspace/repos/tsd/tabshark-desktop','src');
const read=f=>fs.readFileSync(path.join(SRC,f),'utf8'); const tick=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
  const html=read('index.html').replace(/<script src="[^"]+"><\/script>/g,'');
  const dom=new JSDOM(html,{url:'http://localhost/',runScripts:'outside-only',pretendToBeVisual:true,virtualConsole:new (require('jsdom').VirtualConsole)(),beforeParse(w){
    w.ResizeObserver=class{observe(){}disconnect(){}}; w.matchMedia=()=>({matches:false,addEventListener(){},removeEventListener(){},addListener(){},removeListener(){}});
    w.HTMLElement.prototype.scrollIntoView=function(){}; w.localStorage.setItem('tabshark.lang','en'); w.localStorage.setItem('tabshark.seen','1');
    w.URL.createObjectURL=()=> 'blob:x'; w.URL.revokeObjectURL=()=>{}; w.confirm=()=>true;
    w.fetch=async()=>({ok:true,status:200,json:async()=>({ok:true}),text:async()=>''});
  }});
  const w=dom.window;
  const srcs=[...read('index.html').matchAll(/<script[^>]*src="([^"]+)"/g)].map(m=>m[1].split('?')[0]);
  for(const f of srcs){try{w.eval(read(f));}catch(e){}}
  const buf=fs.readFileSync(path.join('/workspace/repos/tsd/tabshark-desktop','tests/fixtures/credentials-test.pcap'));
  await w.TabSharkApp.loadBuffer(buf.buffer.slice(buf.byteOffset,buf.byteOffset+buf.length),'audit.pcap');
  for(let i=0;i<60 && !(w.TabSharkInternals&&w.TabSharkInternals.state.packets.length);i++) await tick(50);
  await tick(300);
  const TB=w.TabSharkToolbox; const tools=(TB&&TB.tools)||[];
  console.log('tools registered:', tools.length);
  const bad=[];
  for(const t of tools){
    let out=null, err=null;
    try{ out = typeof t.out==='function' ? t.out() : null; }catch(e){ err=e.message; }
    const s = out==null?'':String(out);
    if(err) bad.push({id:t.id,name:t.n,why:'threw: '+err});
    else if(!s.trim()) bad.push({id:t.id,name:t.n,why:'no output'});
  }
  console.log('tools with no usable output:', bad.length);
  for(const b of bad.slice(0,40)) console.log('  '+b.id+' "'+b.name+'" -> '+b.why);
  w.close(); process.exit(0);
})();
