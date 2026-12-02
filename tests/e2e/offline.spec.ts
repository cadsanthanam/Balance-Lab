/** F137: actual local file, same build, no network, real worker and evidence. */
import {test,expect} from '@playwright/test';
import type {Page,TestInfo} from '@playwright/test';
import {unzipSync} from 'fflate';
const url=new URL('../../evidence/wave9-offline/balance-lab-offline.html',import.meta.url).href;
type Manifest={engineBuildId:string;artifactManifestSha256:string;requestHash:string;reproductionHash:string;comparisonStatus:string;analysisStatus:string};
async function selectSingleClassical(page:Page){
 await page.getByLabel('Experiment',{exact:true}).selectOption('EXP-07');
 for(let i=0;i<2;i++){await page.getByRole('button',{name:'Remove lane 1 (confirm)',exact:true}).click();await page.getByRole('dialog').getByRole('button',{name:'Replace draft'}).click();}
}
async function oneClassical(page:Page){
 await expect(page.getByRole('button',{name:'Run experiment'})).toHaveAttribute('aria-disabled','true');
 await selectSingleClassical(page);
 await page.getByLabel('Initial tilt (°)',{exact:true}).fill('0');await page.getByLabel('Disturbance torque (N·m)',{exact:true}).fill('0');
 await page.getByRole('button',{name:'Run experiment'}).click();
 await expect(page.getByRole('heading',{name:'Accepted trajectory · EXP-07'})).toBeVisible({timeout:120000});
 await expect(page.getByText('Completed 8 s',{exact:true}).first()).toBeVisible();
 await page.getByRole('button',{name:'Exact end',exact:true}).click();
 await expect(page.getByText('Cursor 8.000 s of 8.000 s')).toBeVisible();
}
async function exportResult(page:Page,info:TestInfo,name:string){
 await page.getByRole('link',{name:'Analysis',exact:true}).click();
 await page.getByRole('button',{name:'Export evidence ZIP',exact:true}).click();
 const link=page.getByRole('link',{name:'Download evidence ZIP'});await expect(link).toBeVisible({timeout:120000});
 const pending=page.waitForEvent('download');await link.click();const d=await pending,path=info.outputPath(name+'.zip');await d.saveAs(path);
 await page.getByRole('button',{name:'Download requested — release file'}).click();
 // Read the actual download through the Playwright port; no added Node type dependency.
 const stream=await d.createReadStream();if(!stream)throw Error('Download stream unavailable');
 const parts:Uint8Array[]=[];let total=0;
 for await(const part of stream as unknown as AsyncIterable<Uint8Array>){expect(part instanceof Uint8Array).toBe(true);total+=part.byteLength;expect(total).toBeLessThanOrEqual(32*1024*1024);parts.push(part);}
 const bytes=new Uint8Array(total);let at=0;for(const part of parts){bytes.set(part,at);at+=part.byteLength;}
 const member=unzipSync(bytes)['manifest.json'];expect(member).toBeDefined();
 return {path,manifest:JSON.parse(new TextDecoder().decode(member!)) as Manifest};
}
test('ARC-T18 candidate: direct file, offline worker, exact hosted parity and evidence import',async({browser,page},info)=>{
 await page.goto('/');await oneClassical(page);const hosted=await exportResult(page,info,'hosted');
 const context=await browser.newContext({offline:true,acceptDownloads:true});
 const external:string[]=[],errors:string[]=[];
 context.on('request',r=>{if(!r.url().startsWith('file:')&&!r.url().startsWith('blob:')&&!r.url().startsWith('data:'))external.push(r.url());});
 await context.route(/^https?:\/\//,r=>r.abort());
 // Force the portable digest branch without changing worker or numerical configuration.
 await context.addInitScript(()=>{if(globalThis.crypto)Object.defineProperty(globalThis.crypto,'subtle',{value:undefined,configurable:true});});
 const local=await context.newPage();local.on('pageerror',e=>errors.push(e.message));
 try{
  await local.goto(url);await expect(local).toHaveURL(/^file:/);expect(await local.evaluate(()=>typeof globalThis.crypto?.subtle)).toBe('undefined');await oneClassical(local);
  const offline=await exportResult(local,info,'offline');
  for(const key of ['engineBuildId','artifactManifestSha256','requestHash','reproductionHash','comparisonStatus','analysisStatus'] as const)expect(offline.manifest[key],key).toBe(hosted.manifest[key]);
  expect(offline.manifest.engineBuildId).toMatch(/^[a-f0-9]{64}$/);expect(offline.manifest.reproductionHash).toMatch(/^[a-f0-9]{64}$/);
  await local.getByLabel('Import evidence ZIP (maximum 32 MiB)').setInputFiles(hosted.path);
  await expect(local.getByRole('heading',{name:'Imported evidence review'})).toBeVisible({timeout:120000});
  await local.getByRole('button',{name:'Open imported evidence (confirm)'}).click();await local.getByRole('dialog').getByRole('button',{name:'Open evidence'}).click();
  await expect(local.getByText(/Imported evidence — integrity and schema checked/)).toBeVisible();
  await local.screenshot({path:info.outputPath('offline-analysis.png'),fullPage:true});
  expect(external).toEqual([]);expect(errors).toEqual([]);
 }finally{await context.close();}
});

test('ARC-T18 candidate: native file launch, explicit manual unstable run and terminal replay',async({browser},info)=>{
 const context=await browser.newContext({offline:true,acceptDownloads:true});
 const external:string[]=[],errors:string[]=[];
 context.on('request',r=>{if(!r.url().startsWith('file:')&&!r.url().startsWith('blob:')&&!r.url().startsWith('data:'))external.push(r.url());});
 await context.route(/^https?:\/\//,r=>r.abort());
 const local=await context.newPage();local.on('pageerror',e=>errors.push(e.message));
 try{
  await local.goto(url);await expect(local).toHaveURL(/^file:/);
  await expect(local.getByRole('heading',{name:'Experiment',exact:true})).toBeVisible();
  await expect(local.getByRole('button',{name:'Run experiment'})).toHaveAttribute('aria-disabled','true');
  await expect(local.getByText('Static initial configuration — no simulation',{exact:true})).toHaveCount(4);
  await expect(local.locator('script[src],link[rel="stylesheet"]')).toHaveCount(0);
  await expect(local.locator('meta[http-equiv="Content-Security-Policy"]')).toHaveAttribute('content',/connect-src 'none'/);
  await selectSingleClassical(local);
  await local.getByLabel('Gain source',{exact:true}).selectOption('BL.GAIN.MANUAL.1');
  await local.getByRole('dialog').getByRole('button',{name:'Replace draft'}).click();
  await local.getByLabel('PID terms',{exact:true}).selectOption('P');
  await local.locator('input[name="/lanes/0/gainSpec/gains/kp"]').fill('0');
  await local.getByLabel('Initial tilt (°)',{exact:true}).fill('25');await local.getByLabel('Disturbance torque (N·m)',{exact:true}).fill('0');
  await expect(local.getByRole('button',{name:'Run experiment'})).toHaveAttribute('aria-disabled','false');
  await local.getByRole('button',{name:'Run experiment'}).click();
  await expect(local.getByRole('heading',{name:'Accepted trajectory · EXP-07'})).toBeVisible({timeout:120000});
  await expect(local.getByText(/Tilt threshold reached at .*simulated failure/).first()).toBeVisible();
  await local.getByRole('button',{name:'Exact end',exact:true}).click();
  await local.getByRole('button',{name:'Read current values'}).click();
  await expect(local.getByText(/No current command or disturbance/)).toBeVisible();
  const cursor=await local.getByLabel('Exact time (s)',{exact:true}).inputValue();expect(Number(cursor)).toBeGreaterThan(0);expect(Number(cursor)).toBeLessThan(8);
  await local.screenshot({path:info.outputPath('offline-threshold.png'),fullPage:true});
  expect(external).toEqual([]);expect(errors).toEqual([]);
 }finally{await context.close();}
});

/** Supplementary CI observations, not physical-device qualification or four-lane ML timing. */
test('Wave 9B: hosted and offline classical responsiveness, cancellation and replay observations',async({browser,page},info)=>{
 test.setTimeout(300000);
 const samples:unknown[]=[];
 async function observe(p:Page,distribution:string){
  const browserIdentity=await p.evaluate(()=>({userAgent:navigator.userAgent,hardwareConcurrency:navigator.hardwareConcurrency,visibility:document.visibilityState}));
  const resource=()=>p.evaluate(()=>JSON.parse(document.documentElement.dataset.blResources??'null') as {totalBoundBytes:number;traceBytes:number;traceSets:number});
  await expect(p.getByRole('heading',{name:'Experiment',exact:true})).toBeVisible();
  const navigationToHeadingMs=await p.evaluate(()=>performance.now());
  // Long tasks are optional in browsers. Unsupported is never reported as zero.
  const longTaskSupported=await p.evaluate(()=>PerformanceObserver.supportedEntryTypes.includes('longtask'));
  const longTaskCollector=longTaskSupported?await p.evaluateHandle(()=>{const entries:{startTime:number;duration:number}[]=[];const observer=new PerformanceObserver(list=>{for(const x of list.getEntries())if(entries.length<4096)entries.push({startTime:x.startTime,duration:x.duration});});observer.observe({type:'longtask',buffered:true});return {entries,observer};}):null;
  await selectSingleClassical(p);
  await p.getByLabel('Initial tilt (°)',{exact:true}).fill('0');await p.getByLabel('Disturbance torque (N·m)',{exact:true}).fill('0');
  const runSamplesMs:number[]=[],startObservations:unknown[]=[],chartObservations:unknown[]=[];
  let warmupMs:number|null=null;
  for(let i=-1;i<10;i++){
   const start=await p.evaluate(()=>performance.now());await p.getByRole('button',{name:'Run experiment'}).click();
   await expect(p.getByRole('button',{name:'Cancel operation',exact:true})).toBeVisible();
   await expect(p.getByRole('button',{name:'Cancel operation',exact:true})).not.toBeVisible({timeout:120000});
   await expect(p.getByRole('heading',{name:'Accepted trajectory · EXP-07'})).toBeVisible({timeout:120000});
   const elapsedMs=await p.evaluate(t=>performance.now()-t,start);if(i<0)warmupMs=elapsedMs;else runSamplesMs.push(elapsedMs);
   const timing=await p.evaluate(()=>JSON.parse(document.documentElement.dataset.blStartObservation??'null') as {outcome:string;requestToTerminalMs:number;terminalAdmissionMs:number;validationSlices:number;maxValidationSliceMs:number;traceValidationCpuMs:number}|null);
   expect(timing).not.toBeNull();expect(timing!.outcome).toBe('RESULT');expect(timing!.validationSlices).toBeGreaterThan(1);expect(timing!.maxValidationSliceMs).toBeGreaterThanOrEqual(0);if(i>=0)startObservations.push(timing);
   // Keep chart setup outside the next timed run; capture actual init/option CPU time.
   await expect(p.locator('.bl-chart[data-bl-chart-option-ms]')).toHaveCount(5,{timeout:120000});
   const chartSample=await p.locator('.bl-chart').evaluateAll(nodes=>nodes.map(n=>{const d=(n as HTMLElement).dataset;return {label:n.getAttribute('aria-label'),initMs:Number(d.blChartInitMs),optionMs:Number(d.blChartOptionMs),resizeMs:d.blChartResizeMs===undefined?null:Number(d.blChartResizeMs)};}));if(i>=0)chartObservations.push(chartSample);
  }
  expect(runSamplesMs).toHaveLength(10);const sorted=runSamplesMs.slice().sort((a,b)=>a-b),medianMs=(sorted[4]!+sorted[5]!)/2,p95Ms=sorted[8]!+.55*(sorted[9]!-sorted[8]!);
  const retained=await resource();expect(retained.traceBytes).toBeGreaterThan(0);expect(retained.totalBoundBytes).toBeLessThanOrEqual(192*1024*1024);
  await p.getByRole('button',{name:'Play',exact:true}).click();
  const replayObservation=await p.evaluate(()=>new Promise<{frameIntervalsMs:number[];commitIntervalsMs:number[]}>(resolve=>{const frameIntervalsMs:number[]=[],commitIntervalsMs:number[]=[];let last:number|null=null,commit:number|null=null;const root=document.documentElement;const observer=new MutationObserver(()=>{const t=performance.now();if(commit!==null)commitIntervalsMs.push(t-commit);commit=t;});observer.observe(root,{attributes:true,attributeFilter:['data-bl-replay-commit']});function frame(t:number){if(last!==null)frameIntervalsMs.push(t-last);last=t;if(frameIntervalsMs.length===60){observer.disconnect();resolve({frameIntervalsMs,commitIntervalsMs});}else requestAnimationFrame(frame);}requestAnimationFrame(frame);}));
  expect(replayObservation.commitIntervalsMs.length).toBeGreaterThan(0);
  await p.getByRole('button',{name:'Pause',exact:true}).click();
  await p.getByLabel('Maximum solver step (ms)',{exact:true}).selectOption('250');
  const run=p.getByRole('button',{name:'Run experiment'});await run.click();
  const cancel=p.getByRole('button',{name:'Cancel operation',exact:true});await expect(cancel).toBeVisible();
  const inputStart=await p.evaluate(()=>performance.now());await p.getByLabel('Payload mass (kg)',{exact:true}).fill('.321');
  await expect(p.locator('.bl-draft-summary dd').filter({hasText:'.321 kg'})).toBeVisible();
  const inputObservedMs=await p.evaluate(t=>performance.now()-t,inputStart);
  const cancelStart=await p.evaluate(()=>performance.now());await cancel.click();await expect(cancel).not.toBeVisible({timeout:15000});
  const cancelObservedMs=await p.evaluate(t=>performance.now()-t,cancelStart);
  const final=await resource();expect(final.traceSets).toBeLessThanOrEqual(2);expect(final.totalBoundBytes).toBeLessThanOrEqual(192*1024*1024);
  const longTasks=longTaskCollector?await longTaskCollector.evaluate(x=>{x.observer.disconnect();return x.entries;}):null;
  await longTaskCollector?.dispose();
  samples.push({distribution,browserIdentity,navigationToHeadingMs,warmupMs,runSamplesMs,startObservations,chartObservations,medianMs,p95Ms,inputObservedMs,cancelObservedMs,replayObservation,longTaskSupported,longTasks,retained,final,scope:'one warmup plus ten measured single classical lane runs, charts prepared between samples; observed automation/DOM commits, not paint or physical-device or four-lane default qualification'});
 }
 try{
  await page.goto('/');await observe(page,'HOSTED');
  const context=await browser.newContext({offline:true,acceptDownloads:true});
  try{const local=await context.newPage();await local.goto(url);await observe(local,'OFFLINE');}finally{await context.close();}
 }finally{await info.attach('wave9b-observations.json',{body:JSON.stringify({qualification:'NOT_ESTABLISHED',samples},null,2),contentType:'application/json'});}
});
