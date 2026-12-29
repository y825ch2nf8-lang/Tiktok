// node render.js still 0.5,1.2 out.jpg-Ordner | node render.js video ordner
const {chromium}=require('playwright'),http=require('http'),fs=require('fs'),path=require('path');
const mime={'.html':'text/html','.js':'text/javascript','.json':'application/json','.woff2':'font/woff2'};
(async()=>{const [mode,arg,dir]=process.argv.slice(2);fs.mkdirSync(dir,{recursive:true});
 const srv=http.createServer((q,r)=>{const p=path.join(__dirname,decodeURI(q.url.split('?')[0]));fs.readFile(p,(e,d)=>{if(e){r.writeHead(404);return r.end()}r.writeHead(200,{'content-type':mime[path.extname(p)]||'application/octet-stream'});r.end(d)})}).listen(0,'127.0.0.1');
 const T=JSON.parse(fs.readFileSync(path.join(__dirname,'timeline.json')));const N=Math.round(T.duration*T.fps);
 let list=mode==='still'?arg.split(',').map(x=>Math.round(x*T.fps)):[...Array(N).keys()];const sub=mode==='still'?2:+(arg||6);const W=mode==='still'?2:4;let i=0;
 await Promise.all([...Array(W)].map(async()=>{const b=await chromium.launch({args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});const p=await b.newPage({viewport:{width:1080,height:1920}});p.on('pageerror',e=>console.log('ERR',e.message));p.on('console',m=>m.type()==='error'&&console.log(m.text()));
  await p.goto(`http://127.0.0.1:${srv.address().port}/index.html`);await p.waitForFunction('window.ready',null,{timeout:60000});
  while(i<list.length){const f=list[i++];const d=await p.evaluate(([f,s])=>window.frame(f,s),[f,sub]);fs.writeFileSync(path.join(dir,String(f).padStart(4,'0')+'.jpg'),Buffer.from(d.split(',')[1],'base64'))}await b.close()}));srv.close()})();
