/** F136 / BL07-R016–R017: anonymous, exact-byte candidate deployment diagnostics.
 * No release authorization is inferred from a passing smoke. No deployment action.
 */
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {createServer} from 'node:http';
import {readFileSync,writeFileSync,mkdirSync,lstatSync} from 'node:fs';
import {dirname,join} from 'node:path';
import {chromium,expect,request,devices} from '@playwright/test';
import {unzipSync} from 'fflate';

const sha=b=>createHash('sha256').update(b).digest('hex');
const digest=s=>typeof s==='string'&&/^[0-9a-f]{64}$/.test(s);
const defaultIntegrity='evidence/wave8-browser/package-integrity.json';
const defaultOutput='evidence/wave8-browser/deployment-smoke.json';
const safeMember=p=>typeof p==='string'&&/^(?:index\.html|assets\/(?:index-[A-Za-z0-9_-]+\.(?:js|css)|engine\.worker-[A-Za-z0-9_-]+\.js))$/.test(p);
function loadIntegrity(path){
 const v=JSON.parse(readFileSync(path,'utf8'));
 assert(v.schemaId==='BL.CANDIDATE.PACKAGE.INTEGRITY.1'&&v.checks==='PASS'&&v.releaseAuthorized===false&&v.learned===null&&v.qualification==='NOT_ESTABLISHED','Expected verified private candidate integrity report, not release authorization');
 for(const k of ['engineBuildId','artifactManifestSha256','baselineManifestSha256'])assert(digest(v[k]),'Missing trusted '+k);
 assert(typeof v.checkout==='string'&&/^[0-9a-f]{40}$/.test(v.checkout),'Missing exact checkout');
 const members=v.hosted?.members;assert(Array.isArray(members)&&members.length===4,'Unexpected hosted member count');
 assert(new Set(members.map(m=>m.path)).size===4&&members.every(m=>safeMember(m.path)&&digest(m.sha256)&&Number.isSafeInteger(m.bytes)&&m.bytes>0&&m.bytes<=4*1024*1024),'Invalid asset manifest');
 for(const pattern of [/^index\.html$/,/^assets\/index-.*\.js$/,/^assets\/index-.*\.css$/,/^assets\/engine\.worker-.*\.js$/])assert.equal(members.filter(m=>pattern.test(m.path)).length,1);
 assert(members.reduce((n,m)=>n+m.bytes,0)<=4*1024*1024,'Asset budget exceeded');
 return v;
}
const csp="default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; worker-src 'self' blob:; connect-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'";
const contentType=p=>p.endsWith('.html')?'text/html; charset=utf-8':p.endsWith('.js')?'text/javascript; charset=utf-8':'text/css; charset=utf-8';
async function startStatic(integrity,port){
 const files=new Map();
 for(const m of integrity.hosted.members){const p=join('dist',m.path),s=lstatSync(p);assert(s.isFile()&&!s.isSymbolicLink(),'Unexpected file type');const bytes=readFileSync(p);assert.equal(bytes.length,m.bytes);assert.equal(sha(bytes),m.sha256);files.set(m.path,bytes);}
 // No directory listing, path decoding, wildcard fallback, application routes or
 // source files. This reproduces static root and repository mounts of the same bytes.
 const routes=new Map();
 for(const prefix of ['/','/balance-lab/'])for(const [name,bytes] of files){
  routes.set(prefix+name,{name,bytes});if(name==='index.html')routes.set(prefix,{name,bytes});
 }
 const server=createServer((req,res)=>{
  if(req.method!=='GET'&&req.method!=='HEAD'){res.writeHead(405);res.end();return;}
  const entry=routes.get(req.url??'');
  if(!entry){res.writeHead(404,{'Content-Type':'text/plain; charset=utf-8'});res.end('Not found');return;}
  res.writeHead(200,{'Content-Type':contentType(entry.name),'Content-Length':entry.bytes.length,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});
  res.end(req.method==='HEAD'?undefined:entry.bytes);
 });
 await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(port,'127.0.0.1',resolve);});
 const address=server.address();assert(address&&typeof address==='object');
 return {origin:'http://127.0.0.1:'+address.port,close:()=>new Promise((resolve,reject)=>server.close(e=>e?reject(e):resolve()))};
}
function options(args){
 if(args.length===1&&args[0]==='--serve-local')return {serve:true,local:true,integrity:defaultIntegrity,output:defaultOutput,url:null};
 const o={serve:false,local:false,integrity:defaultIntegrity,output:defaultOutput,url:null};const seen=new Set();
 for(let i=0;i<args.length;i++){
  const a=args[i];assert(!seen.has(a),'Duplicate argument: '+a);seen.add(a);
  if(a==='--candidate')continue;
  if(a==='--local-candidate'){o.local=true;continue;}
  assert(['--url','--integrity','--output'].includes(a),'Unknown argument: '+a);const v=args[++i];assert(v&&!v.startsWith('--'),'Missing argument: '+a);o[a.slice(2)]=v;
 }
 assert(seen.has('--candidate'),'Public release prohibited: only explicit --candidate smoke is supported');
 assert(o.local!==Boolean(o.url),'Choose --local-candidate or one --url');
 if(o.url){const u=new URL(o.url);assert(u.protocol==='https:'&&!u.username&&!u.password&&!u.search&&!u.hash&&u.pathname.endsWith('/')&&/^\/(?:[A-Za-z0-9_-]+\/)*$/.test(u.pathname),'Anonymous HTTPS base URL ending in / required');o.url=u.href;}
 return o;
}
async function verifyAssets(base,integrity,local){
 const api=await request.newContext({ignoreHTTPSErrors:false,maxRedirects:0,timeout:20000,userAgent:'Balance-Lab-anonymous-candidate-smoke'});
 const records=[];
 try{
  for(const m of integrity.hosted.members){
   const url=new URL(m.path,base).href,r=await api.get(url,{maxRedirects:0});
   assert.equal(r.status(),200,'Asset status: '+url);assert.equal(r.url(),url,'Unexpected asset redirect');
   const bytes=await r.body();assert.equal(bytes.length,m.bytes,'Asset length: '+url);assert.equal(sha(bytes),m.sha256,'Asset hash: '+url);
   assert((r.headers()['content-type']??'').toLowerCase().includes(m.path.endsWith('.js')?'javascript':m.path.endsWith('.css')?'text/css':'text/html'),'Asset MIME: '+url);
   records.push({url,status:r.status(),bytes:bytes.length,sha256:sha(bytes)});
   await r.dispose();
  }
  const r=await api.get(base,{maxRedirects:0});assert.equal(r.status(),200);assert.equal(r.url(),base);assert.equal(sha(await r.body()),integrity.hosted.members.find(m=>m.path==='index.html').sha256,'Base index mismatch');await r.dispose();
  if(local){const missing=await api.get(new URL('missing-asset.js',base).href);assert.equal(missing.status(),404,'Static host must not mask missing assets');await missing.dispose();}
  return records;
 }finally{await api.dispose();}
}
async function lane(page,unstable){
 await page.getByLabel('Experiment',{exact:true}).selectOption('EXP-07');
 for(let i=0;i<2;i++){await page.getByRole('button',{name:'Remove lane 1 (confirm)',exact:true}).click();await page.getByRole('dialog').getByRole('button',{name:'Replace draft'}).click();}
 if(unstable){
  await page.getByLabel('Gain source',{exact:true}).selectOption('BL.GAIN.MANUAL.1');
  await page.getByRole('dialog').getByRole('button',{name:'Replace draft'}).click();
  await page.getByLabel('PID terms',{exact:true}).selectOption('P');
  await page.locator('input[name="/lanes/0/gainSpec/gains/kp"]').fill('0');
 }
 await page.getByLabel('Initial tilt (°)',{exact:true}).fill(unstable?'25':'0');
 await page.getByLabel('Disturbance torque (N·m)',{exact:true}).fill('0');
 await expect(page.getByRole('button',{name:'Run experiment'})).toHaveAttribute('aria-disabled','false');
 await page.getByRole('button',{name:'Run experiment'}).click();
 await expect(page.getByRole('heading',{name:'Accepted trajectory · EXP-07'})).toBeVisible({timeout:120000});
 if(unstable)await expect(page.getByText(/Tilt threshold reached at .*simulated failure/).first()).toBeVisible();
 else await expect(page.getByText('Completed 8 s',{exact:true}).first()).toBeVisible();
 await page.getByRole('button',{name:'Exact end',exact:true}).click();
 const end=Number(await page.getByLabel('Exact time (s)',{exact:true}).inputValue());
 assert(unstable?end>0&&end<8:end===8,'Incorrect physical terminal time');
 await page.getByRole('button',{name:'Read current values'}).click();
 await expect(page.getByText(/No current command or disturbance/)).toBeVisible();
 return end;
}
async function exportEvidence(page,integrity,unstable){
 await page.getByRole('link',{name:'Analysis',exact:true}).click();await page.getByRole('button',{name:'Export evidence ZIP',exact:true}).click();
 const link=page.getByRole('link',{name:'Download evidence ZIP'});await expect(link).toBeVisible({timeout:120000});
 const [download]=await Promise.all([page.waitForEvent('download'),link.click()]);
 const stream=await download.createReadStream();assert(stream,'Download stream unavailable');const chunks=[];let n=0;
 for await(const chunk of stream){n+=chunk.length;assert(n<=32*1024*1024,'ZIP cap exceeded');chunks.push(chunk);}
 const bytes=Buffer.concat(chunks);const entries=unzipSync(bytes),manifest=JSON.parse(Buffer.from(entries['manifest.json']).toString('utf8'));
 assert.equal(manifest.schemaId,'BL.EVIDENCE.1');for(const k of ['engineBuildId','artifactManifestSha256','baselineManifestSha256'])assert.equal(manifest[k],integrity[k],'Export identity: '+k);
 assert.equal(manifest.comparisonStatus,'COMPLETE');assert.equal(manifest.analysisStatus,'COMPLETE');assert(digest(manifest.reproductionHash)&&digest(manifest.requestHash));assert.equal(manifest.lanes.length,1);assert(manifest.lanes[0].hasTrace);
 assert.equal(Object.keys(entries).length,manifest.members.length+1);
 for(const m of manifest.members){const b=entries[m.path];assert(b&&b.length===m.bytes&&sha(b)===m.sha256,'Export member mismatch: '+m.path);}
 const terminal=JSON.parse(Buffer.from(entries['lanes/'+manifest.lanes[0].laneId+'/terminal.json']).toString('utf8'));
 assert.equal(terminal.reason,unstable?'TILT_LIMIT':'HORIZON_REACHED');
 assert(unstable?terminal.tS>0&&terminal.tS<8:terminal.tS===8);
 await page.getByRole('button',{name:'Download requested — release file'}).click();
 return {zipBytes:bytes.length,zipSha256:sha(bytes),requestHash:manifest.requestHash,reproductionHash:manifest.reproductionHash,terminal,scientificMembers:manifest.members.filter(m=>/\/(?:states|segments|commands)\.csv$|\/(?:metrics|terminal)\.json$/.test(m.path)).map(m=>({path:m.path,sha256:m.sha256,bytes:m.bytes}))};
}
async function browserSmoke(browser,base,integrity,report,kind){
 const mobile=kind==='MOBILE_EMULATION',ctx=await browser.newContext({...(mobile?devices['Pixel 7']:{viewport:{width:1440,height:900}}),acceptDownloads:true,ignoreHTTPSErrors:false,serviceWorkers:'block'});
 const allowed=new Map(integrity.hosted.members.map(m=>[new URL(m.path,base).href,m]));allowed.set(base,integrity.hosted.members.find(m=>m.path==='index.html'));
 const row={base,kind,requests:[],unexpected:[],responses:[],workers:[],pageErrors:[],routes:[],workloads:[],outcome:'NOT_ESTABLISHED'};report.browser.push(row);
 const checks=[];
 ctx.on('request',r=>{if(/^https?:/.test(r.url()))row.requests.push({url:r.url(),method:r.method()});});
 await ctx.route('**/*',route=>{const u=route.request().url();if(allowed.has(u)&&route.request().method()==='GET')return route.continue();row.unexpected.push(u);return route.abort();});
 ctx.on('response',r=>{if(!allowed.has(r.url()))return;checks.push((async()=>{const expected=allowed.get(r.url());assert.equal(r.status(),200,'Browser asset status');const b=await r.body();assert.equal(b.length,expected.bytes);assert.equal(sha(b),expected.sha256,'Actual browser response differs: '+r.url());row.responses.push({url:r.url(),status:r.status(),sha256:sha(b)});})().then(()=>null,e=>String(e)));});
 const page=await ctx.newPage();page.on('pageerror',e=>row.pageErrors.push(e.message));page.on('worker',w=>row.workers.push(w.url()));
 try{
  row.browserIdentity=await page.evaluate(()=>({userAgent:globalThis.navigator.userAgent,hardwareConcurrency:globalThis.navigator.hardwareConcurrency,screen:[globalThis.screen.width,globalThis.screen.height],devicePixelRatio:globalThis.devicePixelRatio}));
  await page.goto(new URL('index.html#theory',base).href);await expect(page).toHaveTitle('Theory | Balance Lab');
  await expect(page.locator('meta[http-equiv="Content-Security-Policy"]')).toHaveAttribute('content',csp);
  await expect(page.locator('footer code')).toHaveText(integrity.engineBuildId);
  await expect(page.locator('.bl-candidate')).toHaveText(/unqualified/i);
  // Injection through automation itself is not a CSP test; the inserted script
  // and attempted fetch must be denied by the document's actual policy.
  row.cspProbe=await page.evaluate(()=>new Promise(resolve=>{
   const d=globalThis.document,directives=[];let fetchRejected=false,fetchDone=false,finished=false;
   const finish=()=>{if(finished)return;finished=true;globalThis.clearTimeout(timer);d.removeEventListener('securitypolicyviolation',violation);resolve({directives,inlineExecuted:d.documentElement.dataset.blCspProbeExecuted==='yes',fetchRejected});};
   const check=()=>{if(fetchDone&&directives.some(x=>x.startsWith('script-src'))&&directives.includes('connect-src'))finish();};
   const violation=e=>{directives.push(e.effectiveDirective);check();};
   const timer=globalThis.setTimeout(finish,5000);d.addEventListener('securitypolicyviolation',violation);
   const script=d.createElement('script');script.textContent="document.documentElement.dataset.blCspProbeExecuted='yes'";d.head.append(script);script.remove();
   void globalThis.fetch('https://balance-lab-csp-probe.invalid/').catch(()=>{fetchRejected=true;}).finally(()=>{fetchDone=true;check();});
  }));
  assert(!row.cspProbe.inlineExecuted&&row.cspProbe.fetchRejected&&row.cspProbe.directives.some(d=>d.startsWith('script-src'))&&row.cspProbe.directives.includes('connect-src'),'Actual CSP enforcement not established');
  for(const [hash,title] of [['experiment','Experiment'],['controller','Controller design'],['analysis','Analysis'],['theory','Theory']]){
   await page.locator('nav a[href="#'+hash+'"]').click();await expect(page.locator('h1')).toHaveText(title);assert.equal(new URL(page.url()).hash,'#'+hash);row.routes.push(hash);
  }
  if(!mobile)for(const unstable of [false,true]){
   await page.goto(base);if(unstable)await page.reload();await expect(page.locator('h1')).toHaveText('Experiment');await expect(page.getByRole('button',{name:'Run experiment'})).toHaveAttribute('aria-disabled','true');
   const end=await lane(page,unstable);const evidence=await exportEvidence(page,integrity,unstable);row.workloads.push({id:unstable?'MANUAL_TILT':'CLASSICAL_EQUILIBRIUM',cursorEndS:end,evidence});
  }
  const failed=(await Promise.all(checks)).filter(Boolean);assert.deepEqual(failed,[],'Browser response integrity');
  assert(row.requests.every(r=>allowed.has(r.url)&&r.method==='GET'),'Unexpected observed HTTP request');assert.deepEqual(row.unexpected,[],'Unexpected browser network requests');assert.deepEqual(row.pageErrors,[],'Page errors');
  if(!mobile){const worker=integrity.hosted.members.find(m=>m.path.includes('engine.worker-'));assert(row.workers.includes(new URL(worker.path,base).href),'No actual hosted worker observed');}
  row.outcome='PASS';
 }finally{await ctx.close();}
}
const opt=options(process.argv.slice(2));const integrity=loadIntegrity(opt.integrity);
if(opt.serve){const s=await startStatic(integrity,4174);console.log(s.origin+'/');}
else{
 let server,browser;const report={schemaId:'BL.DEPLOYMENT.CANDIDATE.SMOKE.1',scope:opt.local?'LOOPBACK_STATIC_DIAGNOSTIC':'ANONYMOUS_HTTPS_PREVIEW_DIAGNOSTIC',qualification:'NOT_ESTABLISHED',releaseAuthorized:false,publicReleaseVerified:false,physicalDeviceQualification:'NOT_RUN',checkout:integrity.checkout,engineBuildId:integrity.engineBuildId,artifactManifestSha256:integrity.artifactManifestSha256,baselineManifestSha256:integrity.baselineManifestSha256,startedUtc:new Date().toISOString(),assets:[],browser:[],outcome:'FAIL'};
 try{
  if(opt.local)server=await startStatic(integrity,0);
  const bases=server?[server.origin+'/',server.origin+'/balance-lab/']:[opt.url];
  browser=await chromium.launch();report.browserVersion=browser.version();
  for(const base of bases){report.assets.push({base,members:await verifyAssets(base,integrity,opt.local)});await browserSmoke(browser,base,integrity,report,'DESKTOP_CI');await browserSmoke(browser,base,integrity,report,'MOBILE_EMULATION');}
  if(opt.local){const desktop=report.browser.filter(r=>r.kind==='DESKTOP_CI');for(let i=0;i<2;i++){const a=desktop[0].workloads[i].evidence,b=desktop[1].workloads[i].evidence;assert.equal(a.reproductionHash,b.reproductionHash);assert.deepEqual(a.scientificMembers,b.scientificMembers);assert.deepEqual(a.terminal,b.terminal);}report.rootSubpathScientificParity='PASS';}
  report.outcome='PASS';
 }catch(e){report.error=e instanceof Error?e.message:String(e);process.exitCode=1;}
 finally{try{await browser?.close();}finally{await server?.close();report.finishedUtc=new Date().toISOString();mkdirSync(dirname(opt.output),{recursive:true});writeFileSync(opt.output,JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify({scope:report.scope,outcome:report.outcome,error:report.error,report:opt.output}));}}
}
