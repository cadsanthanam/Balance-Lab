/** BL06 R018: query parity and component markup fixtures. Browser tests remain separate. */
import {describe,it,expect} from 'vitest';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import type {ExperimentResult,ExperimentConfig,Result,RunBinding,StabilityReport} from '../../src/core/contracts.js';
import {makePreset} from '../../src/experiments/presets.js';
import {commitDraft} from '../../src/experiments/config.js';
import {assemble} from '../../src/experiments/assemble.js';
import {runHash} from '../../src/workers/protocol.js';
import {sampleAt} from '../../src/runtime/traceStore.js';
import {initSession,draftFrom,reduceSession} from '../../src/app/session.js';
import type {Session} from '../../src/app/session.js';
import {resetReplay,replayReduce} from '../../src/app/replay.js';
import {snapshot,statePage,commandPage,pageAtTime,stateSeries,heldSeries,metricRows,FIT,zoom} from '../../src/app/viewQueries.js';
import {pivotPoint,Pendulum} from '../../src/ui/Pendulum.js';
import {PolePlot,poleExtent} from '../../src/ui/PolePlot.js';
import {laneStyle,plotPath,Plots} from '../../src/ui/Plots.js';
import {ReplayControls} from '../../src/ui/ReplayControls.js';
import {DataTable} from '../../src/ui/DataTable.js';
import {LaneSettings} from '../../src/ui/LaneSettings.js';
const get=<T>(r:Result<T>):T=>{if(!r.ok)throw Error(r.detail);return r.value;};
const build={engineBuildId:'a'.repeat(64),artifactManifestSha256:'b'.repeat(64)},ctx={...build,fixed:null,model:null};
const preset=get(makePreset('EXP-07'));
let evidence:Promise<ExperimentResult>|null=null;
function fixture(){
 if(!evidence){const config=get(commitDraft({...preset,theta0Rad:0,disturbanceNm:0,comparisonFactor:'GAIN_SOURCE',lanes:[{laneId:'lane-1',gainSpec:{sourceId:'BL.GAIN.SCHEDULED.1'},antiWindup:'CONDITIONAL'}]}));const b:RunBinding={...build,config};evidence=assemble('view-fixture',b,get(runHash(b)),ctx,{yieldTask:async()=>{}}).then(v=>get(v).result);}
 return evidence;
}
async function session():Promise<Session>{
 const r=await fixture(),s=initSession(build);return {...s,draft:draftFrom(r.config),committed:{result:r,identity:'fixture',imported:false,diagnostic:false,downloaded:false,subset:null},replay:resetReplay(r),presentation:{...s.presentation,visible:['lane-1']}};
}
const render=(el:Parameters<typeof renderToStaticMarkup>[0])=>renderToStaticMarkup(el);
describe('Wave 8B geometry and read-only presentation',()=>{
 it('exact fixed pivot scale and signed coordinates across domain',()=>{
  for(const h of [.3,.6])for(const theta of [0,Math.PI/6,-Math.PI/6,Math.PI/2,-Math.PI/2]){
   const p=pivotPoint(h,theta),m=pivotPoint(h,-theta);
   expect(Math.hypot(p[0]-120,p[1]-140)).toBeCloseTo(145*h,12);expect(p[0]+m[0]).toBeCloseTo(240,12);expect(p[1]).toBeCloseTo(m[1],12);
  }
  expect(pivotPoint(.6,0)).toEqual([120,53]);expect(pivotPoint(.6,Math.PI/6)[0]).toBeCloseTo(163.5,12);
 });
 it('actual query parity at arbitrary interior, sample boundary and terminal',async()=>{
  const r=await fixture(),t=r.lanes[0]!.trace!;
  for(const time of [0,.000314,.005,2.5,2.75,8]){const q=get(snapshot(r,'lane-1',time));expect(q.state).toEqual(get(sampleAt(t,time)).state);expect(q.timeS).toBe(time);}
  const end=get(snapshot(r,'lane-1',8));expect(end.currentCommand).toBeNull();expect(end.currentDisturbanceNm).toBeNull();expect(end.lastApplied).not.toBeNull();
  const html=render(createElement(Pendulum,{result:r,laneId:'lane-1',cursorS:8}));expect(html).toContain('Completed 8 s');expect(html).toContain('No current command');expect(html).toContain('Last applied interval');
  const missing={...r,lanes:[{...r.lanes[0]!,trace:null}]};expect(render(createElement(Pendulum,{result:missing,laneId:'lane-1',cursorS:0}))).toContain('No valid trajectory available');
 },180000);
 it('bounded state display uses reached markers and never invents later samples',async()=>{
  const r=await fixture();for(const axis of ['ANGLE','RATE'] as const){const pts=get(await stateSeries(r,'lane-1',axis,FIT));expect(pts.length).toBeLessThanOrEqual(2000);expect(pts.every(x=>x.value===0)).toBe(true);expect(pts[0]?.timeS).toBe(0);expect(pts.at(-1)?.timeS).toBe(8);expect(pts.some(x=>x.timeS===2.5)).toBe(true);}
  const stop=await stateSeries(r,'lane-1','ANGLE',FIT,()=>true);expect(stop).toMatchObject({ok:false,code:'CANCELLED'});
 },180000);
 it('held command discontinuities preserved exactly; no synthetic terminal input',async()=>{
  const r=await fixture(),page=get(commandPage(r,'lane-1',0));
  for(const key of ['rawNm','appliedNm','pNm','iNm','dNm','xIBeforeNm'] as const){const p=get(heldSeries(r,'lane-1',key,FIT));expect(p.length).toBe(3200);expect(p[0]?.value).toBe(page.records[0]?.transaction[key]);expect(p[1]?.timeS).toBe(p[2]?.timeS);expect(p[1]?.side).toBe('LEFT_LIMIT');expect(p[2]?.side).toBe('RIGHT_LIMIT');expect(p.at(-1)?.timeS).toBe(8);}
  expect(plotPath([{timeS:0,value:1,side:'RIGHT_LIMIT',uncertainty:0},{timeS:1,value:1,side:'LEFT_LIMIT',uncertainty:0},{timeS:1,value:2,side:'RIGHT_LIMIT',uncertainty:0}],x=>x,y=>y)).toBe('M0 1 L1 1 L1 2');
 },180000);
 it('stored data paging and actual numeric alternatives',async()=>{
  const s=await session(),r=s.committed!.result;
  expect(get(statePage(r,'lane-1',0)).records.length).toBe(100);expect(get(commandPage(r,'lane-1',0)).records.length).toBe(100);expect(get(pageAtTime(r,'lane-1',8,'COMMAND'))).toBe(1500);
  const html=render(createElement(DataTable,{session:s,dispatch:()=>{},kind:'COMMAND'}));expect(html).toContain('Full precision stored values');expect(html).toContain('Next state committed');expect(html.match(/<tr>/g)?.length).toBe(101);
  expect(get(metricRows(r,'lane-1','F')).length).toBe(21);expect(get(metricRows(r,'lane-1','C')).length).toBe(0);
 },180000);
 it('owner pole values and statuses rendered without recomputation',async()=>{
  const r=await fixture(),l=r.lanes[0]!,report=l.stability!;
  expect(poleExtent(report.discrete.roots)).toBeGreaterThanOrEqual(1.1);
  const props={report,gain:l.preflight.resolvedGain,actualMass:r.config.plant.mpKg,actualHeight:r.config.plant.hM,tsUs:r.config.tsUs};
  const html=render(createElement(PolePlot,props));expect(html).toContain('Continuous s-plane');expect(html).toContain('Discrete z-plane');expect(html).toContain('Multiplicity');expect(html).toContain('Spectral radius');
  const unavailable:StabilityReport={...report,discrete:{status:'ANALYSIS_UNAVAILABLE',roots:[],rho:null,diagnostic:'Fixture unavailable'}};
  expect(render(createElement(PolePlot,{...props,report:unavailable}))).toContain('No reliable root set available');
 },180000);
 it('all replay speeds, exact end and shared query; display controls do not change identities',async()=>{
  const s=await session(),r=s.committed!.result;
  for(const speed of [.25,.5,1,2] as const){let p=resetReplay(r);p=replayReduce(p,{type:'SPEED',speed,now:0});p=replayReduce(p,{type:'PLAY',now:0});p=replayReduce(p,{type:'FRAME',identity:p.identity!,now:1000});expect(p.cursorS).toBe(speed);expect(get(snapshot(r,'lane-1',p.cursorS)).timeS).toBe(speed);}
  const z=reduceSession(s,{type:'ZOOM',action:'DETAIL'}).state,l=reduceSession(z,{type:'LEGEND',lane:'lane-1'}).state;expect(l.committed?.result).toBe(r);expect(l.presentation.subset).toBe(s.presentation.subset);expect(l.presentation.visible).toEqual([]);expect(zoom(FIT,'DETAIL',8)).toEqual([7,8]);
  const html=render(createElement(ReplayControls,{session:s,dispatch:()=>{},now:()=>0}));expect(html).toContain('Exact time (s)');expect(html).toContain('Play');expect(html).toContain('0.25×');
  expect(render(createElement(Plots,{session:s,dispatch:()=>{}}))).toContain('Raw and applied torque');
 },180000);
 it('source encodings and no silent learned replacement',()=>{
  expect(laneStyle('BL.GAIN.NOMINAL.1','lane-1')).toEqual(['#195A9A','']);expect(laneStyle('BL.GAIN.ML.1','lane-4')[1]).toBe('2 4');
  const s=initSession(build),html=render(createElement(LaneSettings,{session:s,dispatch:()=>{}}));
  expect(html).toContain('ML-assisted PID (unavailable)');expect(html).toContain('Draft preview');expect(html).toContain('Fixed PID — minimax design');expect(html).not.toContain('Simple regression');
 });
 it('anti-windup study edits exactly one shared gain spec; invalid raw text retained',()=>{
  const c:ExperimentConfig=get(commitDraft({...preset,comparisonFactor:'ANTI_WINDUP',lanes:[{laneId:'lane-1',gainSpec:{sourceId:'BL.GAIN.MANUAL.1',gains:{kp:12,ki:6,kd:2}},antiWindup:'NONE'},{laneId:'lane-2',gainSpec:{sourceId:'BL.GAIN.MANUAL.1',gains:{kp:12,ki:6,kd:2}},antiWindup:'CONDITIONAL'}]}));
  let s:Session={...initSession(build),draft:draftFrom(c)};s=reduceSession(s,{type:'EDIT',path:'/lanes/1/gainSpec/gains/kp',raw:'13.125'}).state;
  expect(s.draft.canonical?.lanes[0]?.gainSpec).toEqual(s.draft.canonical?.lanes[1]?.gainSpec);
  s=reduceSession(s,{type:'EDIT',path:'/lanes/0/gainSpec/gains/ki',raw:'-'}).state;expect(s.draft.canonical).toBeNull();expect(s.draft.fields['/lanes/1/gainSpec/gains/ki']?.raw).toBe('-');
 });
});

describe('Wave 8B nontrivial accepted traces and reduced poles',()=>{
 it('actual early-ended lane freezes without extrapolation, surviving lane retains its time',async()=>{
  const config=get(commitDraft({...preset,plant:{...preset.plant,mpKg:0},theta0Rad:8*Math.PI/180,disturbanceNm:0,capNm:12,comparisonFactor:'GAIN_SOURCE',lanes:[{laneId:'lane-1',gainSpec:{sourceId:'BL.GAIN.MANUAL.1',gains:{kp:0,ki:0,kd:0}},antiWindup:'CONDITIONAL'},{laneId:'lane-2',gainSpec:{sourceId:'BL.GAIN.SCHEDULED.1'},antiWindup:'CONDITIONAL'}]}));
  const b:RunBinding={...build,config},r=get(await assemble('mixed-view',b,get(runHash(b)),ctx,{yieldTask:async()=>{}})).result;
  const t=r.lanes[0]!.trace!,other=r.lanes[1]!.trace!;expect(t.terminal.reason).toBe('TILT_LIMIT');expect(other.terminal.reason).toBe('HORIZON_REACHED');
  const q=get(snapshot(r,'lane-1',8));expect(q.frozen).toBe(true);expect(q.timeS).toBe(t.terminal.tS);expect(q.state).toEqual(t.terminal.lastState);expect(q.currentCommand).toBeNull();expect(q.currentDisturbanceNm).toBeNull();expect(q.state[1]).not.toBe(0);
  expect(get(snapshot(r,'lane-2',8)).timeS).toBe(8);expect(r.lanes[0]!.stability?.discrete.roots.length).toBe(2);
  const p=await stateSeries(r,'lane-1','ANGLE',FIT);
  if(p.ok){expect(p.value.length).toBeLessThanOrEqual(2000);expect(p.value.at(-1)?.timeS).toBe(t.terminal.tS);expect(p.value.every(v=>v.timeS<=t.terminal.tS)).toBe(true);}else expect(p.detail).toContain('Extrema not resolved');
  const html=render(createElement(Pendulum,{result:r,laneId:'lane-1',cursorS:8}));expect(html).toContain('terminal pose retained');expect(html).toContain('No current command');expect(html).toContain('0 kg at');expect(html).not.toContain('fill="var(--bl-accent)" stroke="var(--bl-text)"');
 },180000);
});
