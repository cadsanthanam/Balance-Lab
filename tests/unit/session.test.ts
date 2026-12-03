/** BL06 §19: reducer tests plus actual common-kernel and worker integration.
 * Browser rendering, supported-device timing and human UX acceptance are separate.
 */
import {describe,it,expect} from 'vitest';
import type {ExperimentResult,RunBinding,WorkerOutput,Result,ExperimentConfig} from '../../src/core/contracts.js';
import {makePreset} from '../../src/experiments/presets.js';
import {commitDraft} from '../../src/experiments/config.js';
import {assemble} from '../../src/experiments/assemble.js';
import {runHash,sourceIdentity} from '../../src/workers/protocol.js';
import {initSession,reduceSession,readiness,settingsDiffer,headerStatus,sliderTick,SessionController,draftFrom} from '../../src/app/session.js';
import type {Session,Event} from '../../src/app/session.js';
import {parseDecimal,resetReplay,replayReduce} from '../../src/app/replay.js';
import {snapshot,statePage,commandPage,pageAtTime,heldSeries,stateSeries,zoom,metricRows,FIT} from '../../src/app/viewQueries.js';
import {WorkerClient} from '../../src/app/workerClient.js';
import type {WorkerHandle} from '../../src/app/workerClient.js';
import {createEngineHost} from '../../src/workers/engine.worker.js';
const h='a'.repeat(64),build={engineBuildId:h,artifactManifestSha256:'b'.repeat(64)},ctx={...build,fixed:null,model:null};
const get=<T>(r:Result<T>):T=>{if(!r.ok)throw Error(r.detail);return r.value;};
const dispatch=(s:Session,e:Event)=>reduceSession(s,e).state;
const base=get(makePreset('EXP-07'));
const config=get(commitDraft({...base,theta0Rad:0,disturbanceNm:0,lanes:[{laneId:'lane-1',gainSpec:{sourceId:'BL.GAIN.SCHEDULED.1'},antiWindup:'CONDITIONAL'}]}));
function prepared(c:ExperimentConfig=config):Session{return {...initSession(build),draft:draftFrom(c),preview:{status:'PENDING' as const,revision:0,requestHash:null,data:null,detail:null}};}
const bind=(c:ExperimentConfig=config):RunBinding=>({...build,config:c});
const msg=(type:'RESULT'|'CANCELLED',r:ExperimentResult):WorkerOutput=>({protocolVersion:'1.0.0',workerGeneration:1,requestId:r.requestId,requestHash:r.requestHash,type,payload:{result:r}});
let actual:ExperimentResult|null=null;
async function fixture(){if(!actual){const b=bind();actual=get(await assemble('session-fixture',b,get(runHash(b)),ctx,{yieldTask:async()=>{}})).result;}return actual;}
function terminal(s:Session,r:ExperimentResult,type:'RESULT'|'CANCELLED'='RESULT'){return dispatch(s,{type:'TERMINAL',token:s.active!.token,response:{ok:true,value:msg(type,r)}});}
function start(s:Session=prepared()){return dispatch(s,{type:'RUN',now:0});}
describe('Wave 7C draft and transaction state',()=>{
 it('default lesson unchanged and explicitly blocked for absent approved model',()=>{
  const s=initSession(build);expect(s.draft.origin).toBe('EXP-02');expect(s.draft.canonical).not.toBeNull();expect(readiness(s)?.field).toBe('/lanes/3/gainSpec/sourceId');expect(headerStatus(s)).toBe('INVALID');expect(reduceSession(s,{type:'RUN',now:0}).effects.length).toBe(0);
 });
 it('strict decimal grammar, underflow, boundaries, signed zero, raw invalid retention',()=>{
  for(const x of ['','+','-','.','1e','1\\n','1\n','1\r','1\u00a0','0x1','1_0','1,0','NaN','Infinity','−1','1e-999','1e999','0'.repeat(129)])expect(parseDecimal(x,-25,25).ok).toBe(false);
  for(const x of ['.5','1.','1e-6',' \t+1.0\t','-0','5e-324'])expect(parseDecimal(x,-25,25).ok).toBe(true);
  expect(Object.is(get(parseDecimal('-0',-1,1)),-0)).toBe(false);
  let s=prepared();s=dispatch(s,{type:'EDIT',path:'/plant/mpKg',raw:'-'});expect(s.draft.fields['/plant/mpKg']?.raw).toBe('-');expect(s.draft.lastValid?.plant.mpKg).toBe(config.plant.mpKg);expect(s.draft.canonical).toBeNull();
  expect(reduceSession(s,{type:'RUN',now:0}).effects.length).toBe(0);s=dispatch(s,{type:'EDIT',path:'/plant/mpKg',raw:'.553'});expect(s.draft.canonical?.plant.mpKg).toBe(.553);expect(sliderTick(.553,0,.05,16).approximates).toBe(true);
  s=dispatch(s,{type:'EDIT',path:'/theta0Rad',raw:'25'});expect(s.draft.canonical?.theta0Rad).toBe(25*Math.PI/180);
 });
 it('presets and reset require confirmation for edited draft, never run',()=>{
  for(let i=1;i<=7;i++){const c=get(makePreset(('EXP-0'+i) as ExperimentConfig['experimentId']));expect(draftFrom(c).canonical).toEqual(c);}
  let s=dispatch(initSession(build),{type:'EDIT',path:'/plant/mpKg',raw:'bad'});s=dispatch(s,{type:'PRESET',id:'EXP-03'});expect(s.confirmation?.kind).toBe('DRAFT');s=dispatch(s,{type:'CONFIRM',yes:false});expect(s.draft.fields['/plant/mpKg']?.raw).toBe('bad');
  s=dispatch(s,{type:'PRESET',id:'EXP-03'});s=dispatch(s,{type:'CONFIRM',yes:true});expect(s.draft.canonical?.experimentId).toBe('EXP-03');expect(s.active).toBeNull();
 });
 it('ML sampling incompatibility keeps lane and other exact settings',()=>{
  let s=initSession(build,true);for(const t of [10000,25000,50000] as const){s=dispatch(s,{type:'PERIOD',tsUs:t});expect(s.draft.canonical).toBeNull();expect(s.draft.template.lanes[3]?.gainSpec.sourceId).toBe('BL.GAIN.ML.1');}
  s=dispatch(s,{type:'PERIOD',tsUs:5000});expect(s.draft.canonical?.lanes.length).toBe(4);expect(s.draft.canonical?.overrides).toEqual([]);
 });
 it('manual source requires explicit blank entry and omitted terms stay zero',()=>{
  let s=prepared();s=dispatch(s,{type:'SOURCE',lane:'lane-1',sourceId:'BL.GAIN.MANUAL.1'});s=dispatch(s,{type:'CONFIRM',yes:true});expect(s.draft.canonical).toBeNull();
  for(const k of ['kp','ki','kd'])s=dispatch(s,{type:'EDIT',path:'/lanes/0/gainSpec/gains/'+k,raw:'2'});
  expect(s.draft.canonical).not.toBeNull();s=dispatch(s,{type:'MANUAL_TERMS',lane:'lane-1',terms:'P'});expect(s.draft.fields['/lanes/0/gainSpec/gains/ki']?.disabled).toBe(true);s=dispatch(s,{type:'EDIT',path:'/lanes/0/gainSpec/gains/ki',raw:'9'});expect(s.draft.fields['/lanes/0/gainSpec/gains/ki']?.lastValidSI).toBe(0);s=dispatch(s,{type:'MANUAL_TERMS',lane:'lane-1',terms:'PID'});expect(s.draft.canonical?.lanes[0]?.gainSpec).toEqual({sourceId:'BL.GAIN.MANUAL.1',gains:{kp:2,ki:0,kd:0}});
 });
 it('preview supersession captures Run once; further edits cannot replace snapshot',()=>{
  let s=prepared();s=dispatch(s,{type:'PREVIEW_DUE',revision:0});const token=s.active!.token;
  const a=reduceSession(s,{type:'RUN',now:0});s=a.state;expect(a.effects.map(e=>e.type)).toEqual(['CANCEL']);expect(s.pendingRun?.binding.config.plant.mpKg).toBe(config.plant.mpKg);
  s=dispatch(s,{type:'EDIT',path:'/plant/mpKg',raw:'.123'});expect(s.pendingRun?.binding.config.plant.mpKg).toBe(config.plant.mpKg);expect(reduceSession(s,{type:'RUN',now:0}).effects.length).toBe(0);
  const t=reduceSession(s,{type:'TERMINAL',token,response:{ok:false,code:'CANCELLED',field:null,detail:'Cancelled'}});expect(t.effects.map(e=>e.type)).toEqual(['EXECUTE']);expect(t.state.active?.capture?.binding.config).toEqual(config);expect(t.state.draft.canonical?.plant.mpKg).toBe(.123);
  expect(dispatch(t.state,{type:'TERMINAL',token,response:{ok:false,code:'ENGINE_FAULT',field:null,detail:'stale'}}).active?.token).toBe(t.state.active?.token);
 });
 it('physical/analysis axes, explicit diagnostic acceptance and cancellation precedence',async()=>{
  const r=await fixture();let s=start();s=dispatch(s,{type:'CANCEL'});s=terminal(s,r);expect(s.committed?.result).toBe(r);expect(s.notice).toBe('Run completed before cancellation took effect');expect(s.replay.cursorS).toBe(0);
  s=start(s);const incomplete={...r,analysisStatus:'INCOMPLETE' as const,analysisDiagnostic:'fixture'};s=terminal(s,incomplete,'CANCELLED');expect(s.committed?.result).toBe(r);expect(s.pending?.evidence?.result).toBe(incomplete);expect(reduceSession(s,{type:'RUN',now:0}).effects.length).toBe(0);
  s=dispatch(s,{type:'OPEN_PENDING'});const t=reduceSession(s,{type:'CONFIRM',yes:true});expect(t.state.committed?.diagnostic).toBe(true);expect(t.state.pending).toBeNull();expect(t.effects.map(e=>e.type)).toEqual(['RELEASE']);
 },180000);
 it('navigation, edited settings, reproduction and destructive clear preserve independent axes',async()=>{
  const r=await fixture();let s=terminal(start(),r);
  s=dispatch(s,{type:'EDIT',path:'/plant/mpKg',raw:'.1'});expect(settingsDiffer(s)).toBe(true);s=dispatch(s,{type:'ROUTE',route:'#analysis',now:0});s=dispatch(s,{type:'ZOOM',action:'DETAIL'});s=dispatch(s,{type:'LEGEND',lane:'lane-1'});expect(s.committed?.result).toBe(r);expect(s.presentation.visible.length).toBe(0);
  s=dispatch(s,{type:'REPRODUCE',now:0});expect(s.active?.capture?.binding.config).toEqual(r.config);expect(s.active?.capture?.expectedReproduction).toBe(r.reproductionHash);expect(s.draft.canonical?.plant.mpKg).toBe(.1);
  s=dispatch(s,{type:'TERMINAL',token:s.active!.token,response:{ok:false,code:'ENGINE_FAULT',field:null,detail:'Transport fault'}});expect(s.committed?.result).toBe(r);
  s=dispatch(s,{type:'CLEAR',target:'COMMITTED'});expect(s.confirmation?.kind).toBe('CLEAR');s=dispatch(s,{type:'CONFIRM',yes:false});expect(s.committed?.result).toBe(r);s=dispatch(s,{type:'CLEAR',target:'COMMITTED'});s=dispatch(s,{type:'CONFIRM',yes:true});expect(s.committed).toBeNull();expect(s.draft.canonical?.plant.mpKg).toBe(.1);
 },180000);
});
describe('Wave 7C replay and bounded read queries',()=>{
 it('monotonic clock, speed change, exact end, stale frames, seek and pause',async()=>{
  const r=await fixture();let p=resetReplay(r);expect(p.endS).toBe(8);expect(p.status).toBe('STOPPED');
  p=replayReduce(p,{type:'PLAY',now:100});p=replayReduce(p,{type:'FRAME',identity:p.identity!,now:1100});expect(p.cursorS).toBe(1);
  p=replayReduce(p,{type:'SPEED',speed:2,now:1100});expect(p.cursorS).toBe(1);p=replayReduce(p,{type:'FRAME',identity:'old',now:1600});expect(p.cursorS).toBe(1);
  p=replayReduce(p,{type:'FRAME',identity:p.identity!,now:1600});expect(p.cursorS).toBe(2);p=replayReduce(p,{type:'PAUSE',now:1850});expect(p.cursorS).toBe(2.5);
  p=replayReduce(p,{type:'TIME_INPUT',raw:'9'});expect(p.cursorS).toBe(2.5);expect(p.error).not.toBeNull();p=replayReduce(p,{type:'KEY',key:'End'});expect(p.cursorS).toBe(8);p=replayReduce(p,{type:'PLAY',now:2000});expect(p.cursorS).toBe(0);
  p=replayReduce(p,{type:'FRAME',identity:p.identity!,now:7000});expect(p.cursorS).toBe(8);expect(p.status).toBe('PAUSED');
 },180000);
 it('actual stored-state query and held commands, terminal null, bounded pages and zoom',async()=>{
  const r=await fixture();const q=get(snapshot(r,'lane-1',8));expect(q.ended).toBe(true);expect(q.currentCommand).toBeNull();expect(q.currentDisturbanceNm).toBeNull();expect(q.lastApplied).not.toBeNull();
  expect(get(snapshot(r,'lane-1',.005)).currentCommand?.t0S).toBe(.005);expect(snapshot(r,'lane-1',8.001).ok).toBe(false);
  expect(get(statePage(r,'lane-1',0)).records.length).toBe(100);expect(get(commandPage(r,'lane-1',0)).records.length).toBe(100);expect(get(pageAtTime(r,'lane-1',8,'COMMAND'))).toBe(1500);
  const plot=get(heldSeries(r,'lane-1','rawNm',FIT));expect(plot.length).toBe(3200);expect(plot[1]?.timeS).toBe(plot[2]?.timeS);expect(plot.at(-1)?.timeS).toBe(8);
  expect(get(metricRows(r,'lane-1','F')).length).toBe(21);expect(get(metricRows(r,'lane-1','C')).length).toBe(0);
  expect(zoom(FIT,'DETAIL',7.9)).toEqual([7,8]);expect(zoom([7,8],'LEFT',0)).toEqual([6.5,7.5]);
 },180000);
 it('dense plot equilibrium, exact endpoints and reached pulse edges within cap',async()=>{
  const r=await fixture();const a=get(await stateSeries(r,'lane-1','ANGLE',FIT));expect(a.length).toBeLessThanOrEqual(2000);expect(a[0]?.timeS).toBe(0);expect(a.at(-1)?.timeS).toBe(8);expect(a.every(p=>p.value===0)).toBe(true);expect(a.some(p=>p.timeS===2.5)).toBe(true);expect(a.some(p=>p.timeS===2.75)).toBe(true);
 },180000);
 it('real async WorkerClient session integration: preview, run, edit, export, import review',async()=>{
  const factory=()=>{const {port1,port2}=new MessageChannel();const handle={onmessage:null,onerror:null,onmessageerror:null,postMessage:(v:unknown,t:Transferable[])=>port1.postMessage(v,t),terminate:()=>{host.dispose();port1.close();port2.close();}} as unknown as WorkerHandle;
   const host=createEngineHost({post:(v,t)=>port2.postMessage(v,t),close:()=>port2.close(),fatal:()=>port2.close()},ctx,h);port2.onmessage=e=>host.receive(e.data);port1.onmessage=e=>handle.onmessage?.call(handle as Worker,e);return handle;};
  const client=new WorkerClient(build,factory),c=new SessionController(client,build);
  const until=(p:(s:Session)=>boolean)=>new Promise<void>((resolve,reject)=>{if(p(c.state)){resolve();return;}const stop=c.subscribe(s=>{if(p(s)){clearTimeout(timer);stop();resolve();}}),timer=setTimeout(()=>{stop();reject(Error('Session timeout: '+c.state.notice));},30000);});
  try{c.dispatch({type:'PRESET',id:'EXP-07'});c.dispatch({type:'LANES',factor:'GAIN_SOURCE',lanes:config.lanes});c.dispatch({type:'CONFIRM',yes:true});c.dispatch({type:'EDIT',path:'/theta0Rad',raw:'0'});c.dispatch({type:'RUN',now:0});await until(s=>s.committed!==null);const original=c.state.committed!.result;
   c.dispatch({type:'EDIT',path:'/plant/mpKg',raw:'.123'});expect(settingsDiffer(c.state)).toBe(true);
   c.dispatch({type:'EXPORT',target:'COMMITTED',format:'CSV'});await until(s=>s.download.status==='AVAILABLE');const csv=c.state.download;
   expect(csv.format).toBe('CSV');expect(new TextDecoder().decode(csv.bytes!).startsWith('lane_id,source_id,preflight_status')).toBe(true);
   c.dispatch({type:'DOWNLOAD_HANDOFF',identity:csv.identity!,sha256:csv.sha256!});expect(c.state.committed?.downloaded).toBe(false);expect(c.state.committed?.result).toBe(original);
   c.dispatch({type:'EXPORT',target:'COMMITTED'});await until(s=>s.download.status==='AVAILABLE');const d=c.state.download,copy=d.bytes!.slice(0);expect(d.identity).toBe(get(sourceIdentity(original)));
   c.dispatch({type:'DOWNLOAD_HANDOFF',identity:d.identity!,sha256:d.sha256!});expect(c.state.committed?.downloaded).toBe(true);
   c.dispatch({type:'IMPORT',bytes:copy,now:0});await until(s=>s.pending?.kind==='IMPORT');expect(c.state.committed?.result).toBe(original);expect(copy.byteLength).toBe(0);
   c.dispatch({type:'OPEN_PENDING'});c.dispatch({type:'CONFIRM',yes:true});expect(c.state.committed?.imported).toBe(true);expect(c.state.draft.canonical?.plant.mpKg).toBe(.123);expect(client.retainedCount).toBe(1);
  }finally{c.dispose();}
 },180000);
});


// Wave 8A component markup: actual React server renderer, not browser acceptance.
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {Shell,Workspace,ROUTES,routeTitle} from '../../src/ui/Shell.js';
import {ConfigFields} from '../../src/ui/ConfigFields.js';
import {SessionStatus,LaneStatus,displayNumber,localLabel,timingLabel,physicalLabel} from '../../src/ui/Status.js';
import {LESSONS,lessonFor,FDP_QUICK_PATH,SOURCE_LABELS} from '../../src/content/lessons.js';
const render=(s:Session)=>renderToStaticMarkup(createElement(Shell,{session:s,version:'Candidate',onCancel:()=>{},children:createElement(Workspace,{configuration:createElement(ConfigFields,{session:s,dispatch:()=>{},now:()=>0}),children:createElement(SessionStatus,{session:s})})}));
describe('Wave 8A rendered shell and configuration components',()=>{
 it('four shared routes, single main and H1, skip link before navigation, active route',()=>{
  for(const [route,title] of ROUTES){
   const s=dispatch(initSession(build),{type:'ROUTE',route,now:0}),html=render(s);
   expect(routeTitle(route)).toBe(title);
   expect(html.match(/<h1(?:\s[^>]*)?>/g)?.length).toBe(1);
   expect(html.match(/<main /g)?.length).toBe(1);
   expect(html.indexOf('Skip to main content')).toBeLessThan(html.indexOf('<nav'));
   expect(html).toContain('href="'+route+'" aria-current="page"');
   expect(html).toContain('Numerical simulation · fixed-pivot pendulum · ideal sensing and torque-limited actuation');
   expect(html).toContain('Phase 1 · FDP edition · Candidate');
   expect(s.draft.origin).toBe('EXP-02');
   expect(s.committed).toBeNull();
  }
 });
 it('native labels, units, raw invalid text and focusable guarded run',()=>{
  const s=dispatch(initSession(build),{type:'EDIT',path:'/plant/mpKg',raw:'1e'}),html=render(s);
  expect(html).toContain('for="field-plant-mpKg"');
  expect(html).toContain('Payload mass (kg)');
  expect(html).toContain('value="1e"');
  expect(html).toContain('aria-invalid="true"');
  expect(html).toContain('field-plant-mpKg-error');
  expect(html).toContain('aria-disabled="true" aria-describedby="bl-config-error">Run experiment');
  expect(html).not.toContain('placeholder=');
  expect(html).toContain('name="/tsUs"');
  expect(html).toContain('name="/hmaxUs"');
  expect(html).toContain('No committed result');
 });
 it('exact seven lessons and bounded guidance; unchanged preset registry',()=>{
  expect(LESSONS.map(l=>l.id)).toEqual(['EXP-01','EXP-02','EXP-03','EXP-04','EXP-05','EXP-06','EXP-07']);
  expect(FDP_QUICK_PATH).toEqual(['EXP-02','EXP-06']);
  for(const l of LESSONS){
   expect(lessonFor(l.id)).toBe(l);expect(l.steps.length).toBeLessThanOrEqual(4);
   expect(get(makePreset(l.id)).experimentId).toBe(l.id);expect(l.question.length).toBeGreaterThan(0);
  }
  expect(SOURCE_LABELS['BL.GAIN.FIXED_MINIMAX.1']).toBe('Fixed PID — minimax design');
  expect(Object.keys(SOURCE_LABELS).length).toBe(6);
 });
 it('scientific labels preserve null, nonzero precision, and independent axes',async()=>{
  expect(displayNumber(null)).toBe('—');expect(displayNumber(-1e-8,'rad')).toBe('−1.00e−8 rad');
  expect(localLabel('BOUNDARY')).toBe('Near stability boundary');
  expect(timingLabel(null)).toBe('Not evaluated');
  expect(physicalLabel({executionStatus:'TERMINATED',terminalReason:'HORIZON_REACHED'},8)).toBe('Completed 8 s');
  expect(physicalLabel({executionStatus:'INCOMPLETE',terminalReason:'NUMERICAL_FAULT'},.1)).toBe('Incomplete — numerical issue');
  const r=await fixture(),lane=r.lanes[0]!;
  const html=renderToStaticMarkup(createElement(LaneStatus,{lane,timeS:lane.trace?.terminal.tS??null}));
  expect(html).toContain('Completed 8 s');expect(html).toContain('Continuous local analysis');expect(html).toContain('Discrete local analysis');expect(html).toContain('Metric analysis');
 },180000);
 it('old evidence is visibly distinguished after an edit, without fake new result',async()=>{
  const r=await fixture();let s=terminal(start(),r);s=dispatch(s,{type:'EDIT',path:'/plant/mpKg',raw:'.123'});
  const html=render(s);expect(html).toContain('Draft changed');expect(html).toContain('Showing previous committed settings');expect(s.committed?.result).toBe(r);
 },180000);
});
