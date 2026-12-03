/** F138 / ARC-T17, ARC-T20: exact static mounts, actual browser security and evidence.
 * Loopback execution is not an anonymous public URL or physical-device qualification.
 */
import {test,expect} from '@playwright/test';
import type {Page} from '@playwright/test';
import {unzipSync} from 'fflate';
import {sha256} from '../../src/core/sha256.js';
import type {Manifest} from '../../src/evidence/schema.js';
import type {Terminal} from '../../src/core/contracts.js';

const origin='http://127.0.0.1:4174';
const csp="default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; worker-src 'self' blob:; connect-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'";
async function cspProbe(page:Page){
 return page.evaluate(()=>new Promise<{directives:string[];inlineExecuted:boolean;fetchRejected:boolean}>(resolve=>{
  const directives:string[]=[];let fetchRejected=false,fetchDone=false,finished=false;
  const finish=()=>{if(finished)return;finished=true;clearTimeout(timer);document.removeEventListener('securitypolicyviolation',violation);resolve({directives,inlineExecuted:document.documentElement.dataset.blCspProbeExecuted==='yes',fetchRejected});};
  const check=()=>{if(fetchDone&&directives.some(d=>d.startsWith('script-src'))&&directives.includes('connect-src'))finish();};
  const violation=(e:SecurityPolicyViolationEvent)=>{directives.push(e.effectiveDirective);check();};
  const timer=setTimeout(finish,5000);document.addEventListener('securitypolicyviolation',violation);
  const script=document.createElement('script');script.textContent="document.documentElement.dataset.blCspProbeExecuted='yes'";document.head.append(script);script.remove();
  void fetch('https://balance-lab-csp-probe.invalid/').catch(()=>{fetchRejected=true;}).finally(()=>{fetchDone=true;check();});
 }));
}
async function configure(page:Page,unstable:boolean){
 await page.getByLabel('Experiment',{exact:true}).selectOption('EXP-07');
 for(let i=0;i<2;i++){await page.getByRole('button',{name:'Remove lane 1 (confirm)',exact:true}).click();await page.getByRole('dialog').getByRole('button',{name:'Replace draft'}).click();}
 if(unstable){
  await page.getByLabel('Gain source',{exact:true}).selectOption('BL.GAIN.MANUAL.1');await page.getByRole('dialog').getByRole('button',{name:'Replace draft'}).click();
  await page.getByLabel('PID terms',{exact:true}).selectOption('P');await page.locator('input[name="/lanes/0/gainSpec/gains/kp"]').fill('0');
 }
 await page.getByLabel('Initial tilt (°)',{exact:true}).fill(unstable?'25':'0');await page.getByLabel('Disturbance torque (N·m)',{exact:true}).fill('0');
 await expect(page.getByRole('button',{name:'Run experiment'})).toHaveAttribute('aria-disabled','false');
 await page.getByRole('button',{name:'Run experiment'}).click();await expect(page.getByRole('heading',{name:'Accepted trajectory · EXP-07'})).toBeVisible({timeout:120000});
 if(unstable)await expect(page.getByText(/Tilt threshold reached at .*simulated failure/).first()).toBeVisible();
 else await expect(page.getByText('Completed 8 s',{exact:true}).first()).toBeVisible();
 await page.getByRole('button',{name:'Exact end',exact:true}).click();
 const end=Number(await page.getByLabel('Exact time (s)',{exact:true}).inputValue());
 expect(end).toBeGreaterThan(0);if(unstable)expect(end).toBeLessThan(8);else expect(end).toBe(8);
 await page.getByRole('button',{name:'Read current values'}).click();await expect(page.getByText(/No current command or disturbance/)).toBeVisible();
 return end;
}
for(const mount of ['/', '/balance-lab/'] as const){
 test('ARC-T17 candidate static mount '+mount+' — CSP, routes, workers, replay and evidence',async({browser,request},info)=>{
  test.setTimeout(240000);
  const base=origin+mount,ctx=await browser.newContext({acceptDownloads:true,serviceWorkers:'block',viewport:{width:1440,height:900}});
  const errors:string[]=[],unexpected:string[]=[],requests:string[]=[],workers:string[]=[],routes:string[]=[],assets:unknown[]=[],runs:unknown[]=[];
  const allowed=(u:string)=>{const x=new URL(u);if(x.origin!==origin||x.search)return false;const p=x.pathname;if(p===mount||p===mount+'index.html')return true;return p.startsWith(mount)&&/^assets\/(?:index-[A-Za-z0-9_-]+\.(?:js|css)|engine\.worker-[A-Za-z0-9_-]+\.js)$/.test(p.slice(mount.length));};
  ctx.on('request',r=>requests.push(r.url()));await ctx.route('**/*',r=>allowed(r.request().url())&&r.request().method()==='GET'?r.continue():(unexpected.push(r.request().url()),r.abort()));
  const page=await ctx.newPage();page.on('pageerror',e=>errors.push(e.message));page.on('worker',w=>workers.push(w.url()));
  let probe:Awaited<ReturnType<typeof cspProbe>>|null=null,build:string|null=null,outcome='FAIL';
  try{
   const missing=await request.get(base+'missing-asset.js');expect(missing.status()).toBe(404);
   const root=await request.get(origin+'/index.html'),mounted=await request.get(base+'index.html');expect(root.status()).toBe(200);expect(mounted.status()).toBe(200);expect(sha256(await mounted.body())).toBe(sha256(await root.body()));
   await page.goto(base+'index.html#theory');await expect(page).toHaveTitle('Theory | Balance Lab');
   await expect(page.locator('meta[http-equiv="Content-Security-Policy"]')).toHaveAttribute('content',csp);
   await expect(page.locator('.bl-candidate')).toHaveText(/unqualified/i);
   build=await page.locator('footer code').textContent();expect(build).toMatch(/^[a-f0-9]{64}$/);
   const paths=await page.locator('script[src],link[rel="stylesheet"]').evaluateAll(nodes=>nodes.map(n=>n.getAttribute(n.tagName==='SCRIPT'?'src':'href')));
   expect(paths).toHaveLength(2);
   for(const p of paths){expect(p).toMatch(/^\.\/assets\//);const relative=p!.slice(2),a=await request.get(origin+'/'+relative),b=await request.get(base+relative);expect(a.status()).toBe(200);expect(b.status()).toBe(200);const hash=sha256(await b.body());expect(hash).toBe(sha256(await a.body()));assets.push({path:relative,sha256:hash});}
   probe=await cspProbe(page);expect(probe.inlineExecuted).toBe(false);expect(probe.fetchRejected).toBe(true);expect(probe.directives.some(d=>d.startsWith('script-src'))).toBe(true);expect(probe.directives).toContain('connect-src');
   for(const [route,title] of [['experiment','Experiment'],['controller','Controller design'],['analysis','Analysis'],['theory','Theory']] as const){
    await page.locator('nav a[href="#'+route+'"]').click();await expect(page.locator('h1')).toHaveText(title);await expect(page).toHaveURL(base+'index.html#'+route);routes.push(route);
   }
   await page.goBack();await expect(page.locator('h1')).toHaveText('Analysis');
   await page.goto(base+'#invalid-route');await expect(page).toHaveURL(base+'#experiment');
   for(const unstable of [false,true]){
    await page.goto(base);if(unstable)await page.reload();await expect(page.locator('h1')).toHaveText('Experiment');await expect(page.getByRole('button',{name:'Run experiment'})).toHaveAttribute('aria-disabled','true');
    const end=await configure(page,unstable);
    await page.screenshot({path:info.outputPath(unstable?'threshold.png':'equilibrium.png'),fullPage:true});
    await page.getByRole('link',{name:'Analysis',exact:true}).click();await page.getByRole('button',{name:'Export evidence ZIP',exact:true}).click();
    const link=page.getByRole('link',{name:'Download evidence ZIP'});await expect(link).toBeVisible({timeout:120000});
    const [d]=await Promise.all([page.waitForEvent('download'),link.click()]);await d.saveAs(info.outputPath(unstable?'threshold.zip':'equilibrium.zip'));
    const stream=await d.createReadStream();if(!stream)throw Error('Download unavailable');const parts:Uint8Array[]=[];let size=0;
    for await(const part of stream as unknown as AsyncIterable<Uint8Array>){size+=part.length;expect(size).toBeLessThanOrEqual(32*1024*1024);parts.push(part);}
    const bytes=new Uint8Array(size);let off=0;for(const part of parts){bytes.set(part,off);off+=part.length;}
    const entries=unzipSync(bytes),decode=(p:string)=>JSON.parse(new TextDecoder().decode(entries[p]!)) as unknown;
    const manifest=decode('manifest.json') as Manifest;expect(manifest.schemaId).toBe('BL.EVIDENCE.1');expect(manifest.engineBuildId).toBe(build);expect(manifest.artifactManifestSha256).toMatch(/^[a-f0-9]{64}$/);expect(manifest.baselineManifestSha256).toMatch(/^[a-f0-9]{64}$/);expect(manifest.reproductionHash).toMatch(/^[a-f0-9]{64}$/);expect(manifest.comparisonStatus).toBe('COMPLETE');expect(manifest.lanes).toHaveLength(1);expect(manifest.lanes[0]!.hasTrace).toBe(true);
    expect(Object.keys(entries)).toHaveLength(manifest.members.length+1);
    for(const m of manifest.members){expect(entries[m.path]?.length).toBe(m.bytes);expect(sha256(entries[m.path]!)).toBe(m.sha256);}
    const terminal=decode('lanes/'+manifest.lanes[0]!.laneId+'/terminal.json') as Terminal;expect(terminal.reason).toBe(unstable?'TILT_LIMIT':'HORIZON_REACHED');if(unstable)expect(terminal.tS).toBeLessThan(8);else expect(terminal.tS).toBe(8);
    runs.push({unstable,cursorEndS:end,terminal,requestHash:manifest.requestHash,reproductionHash:manifest.reproductionHash,artifactManifestSha256:manifest.artifactManifestSha256,baselineManifestSha256:manifest.baselineManifestSha256,zipSha256:sha256(bytes)});
    await page.getByRole('button',{name:'Download requested — release file'}).click();
   }
   expect(workers.length).toBeGreaterThan(0);
   for(const url of new Set(workers)){expect(allowed(url)).toBe(true);expect(url).toMatch(/\/assets\/engine\.worker-/);const relative=new URL(url).pathname.slice(mount.length),a=await request.get(origin+'/'+relative),b=await request.get(url);expect(a.status()).toBe(200);expect(b.status()).toBe(200);expect(sha256(await a.body())).toBe(sha256(await b.body()));}
   expect(requests.filter(u=>/^https?:/.test(u)&&!allowed(u))).toEqual([]);expect(unexpected).toEqual([]);expect(errors).toEqual([]);outcome='PASS';
  }finally{
   await info.attach('deployment-observations.json',{body:JSON.stringify({scope:'LOOPBACK_STATIC_DIAGNOSTIC',qualification:'NOT_ESTABLISHED',mount,project:info.project.name,build,probe,requests,workers,unexpected,errors,routes,assets,runs,outcome},null,2),contentType:'application/json'});
   await ctx.close();
  }
 });
}
