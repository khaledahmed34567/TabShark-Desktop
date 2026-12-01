const fs=require('fs'),path=require('path'),{JSDOM}=require('jsdom');
const SRC=path.join(__dirname,'src'), read=f=>fs.readFileSync(path.join(SRC,f),'utf8');
(async()=>{
const html=read('index.html').replace(/<script src="[^"]+"><\/script>/g,'');
const dom=new JSDOM(html,{url:'http://localhost/',runScripts:'outside-only',pretendToBeVisual:true,beforeParse(w){w.ResizeObserver=class{observe(){}disconnect(){}};w.matchMedia=()=>({matches:false,addEventListener(){},removeEventListener(){},addListener(){},removeListener(){}});w.HTMLElement.prototype.scrollIntoView=function(){};w.localStorage.setItem('tabshark.lang','ar');w.tabshark={isDesktop:true,openFile(){},onFileOpened(){},onMenu(){},setLanguage(){}};w.URL.createObjectURL=b=>{w.__blob=b;return 'blob:x'};w.URL.revokeObjectURL=()=>{};}});
const w=dom.window;
['app.js','extras.js','network.js','toolkit.js','toolbox-more.js','analysis-pro.js','dns-insight.js','tls-insight.js','tcp-health.js','udp-flows.js','perf-tools.js','tcp-options.js','kit.js','pack1.js','pack2.js','pack3.js','pack4.js','pack5.js','pack6.js','pack7.js','pack8.js','pack9.js','pack10.js','i18n.js'].forEach(f=>w.eval(read(f)));
['pack11.js','pack12.js','pack13.js'].forEach(f=>w.eval(fs.readFileSync('/tmp/web66/'+f,'utf8')));
w.TabSharkApp.loadSample(); for(let i=0;i<40&&!(w.TabSharkInternals.state.packets||[]).length;i++) await new Promise(r=>setTimeout(r,50));
const out=[];
w.TabSharkToolbox.tools.filter(t=>/^p\d/.test(t.id)).forEach(t=>{
  const h=t.out({});
  const latin=[...new Set((h.replace(/<[^>]+>/g,'|').match(/[A-Za-z][A-Za-z ()%/.-]{2,}/g)||[]).map(s=>s.trim()).filter(s=>s.length>3))];
  if(latin.length) out.push(t.id+': '+latin.slice(0,8).join(' / '));
});
console.log(out.join('\n')||'no latin text found');
w.close();
})();
