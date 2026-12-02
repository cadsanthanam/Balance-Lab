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
import {snapshot,statePage,commandPage,pageAtTime,stateSeries,heldSeries,heldSeriesGroup,metricRows,FIT,zoom} from '../../src/app/viewQueries.js';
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
  const aw=['lane-1','lane-2','lane-3'] as const;expect(new Set(aw.map(id=>JSON.stringify(laneStyle('BL.GAIN.SCHEDULED.1',id,'ANTI_WINDUP')))).size).toBe(3);expect(METRIC_LABELS.band_time_fraction).toContain('angle and rate');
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


import {Results,MetricCell,METRIC_LABELS} from '../../src/ui/Results.js';
import {ModelCard} from '../../src/ui/ModelCard.js';
import {EvidenceActions} from '../../src/ui/EvidenceActions.js';
import {Experiment} from '../../src/views/Experiment.js';
import {Controller} from '../../src/views/Controller.js';
import {Analysis} from '../../src/views/Analysis.js';
import {Theory} from '../../src/views/Theory.js';
import {evidenceMetadata,snapshotDescription,eligibleSubsetLanes,configuredFeatures} from '../../src/app/viewQueries.js';
import {METRIC_REGISTRY} from '../../src/core/contracts.js';
import {LESSON_INTERPRETATION} from '../../src/content/lessons.js';
import {extractGeneratedSummary,packZip} from '../../src/evidence/package.js';
import {encodeCsv,CSV_HEADERS} from '../../src/evidence/csv.js';
const props=(s:Session)=>({session:s,dispatch:()=>{},now:()=>0});
describe('Wave 8C scientific screen and evidence presentation',()=>{
 it('metadata projection does not expose mutable numerical columns',async()=>{
  const r=await fixture(),m=evidenceMetadata(r);
  expect(m.lanes[0]?.hasTrace).toBe(true);expect(m.lanes[0]?.terminal).toBe(r.lanes[0]?.trace?.terminal);
  for(const k of ['trace','states','segments','commandNumbers','commandFlags'])expect(k in m.lanes[0]!).toBe(false);
  expect(Object.isFrozen(m.lanes)).toBe(true);expect(get(snapshotDescription(r,'lane-1',8))).toContain('No current command or disturbance');
  expect(eligibleSubsetLanes(r)).toEqual(['lane-1']);
 },180000);
 it('all original metric labels; signed exact SI and unavailable values',()=>{
  expect(Object.keys(METRIC_LABELS).sort()).toEqual(METRIC_REGISTRY.map(([k])=>k).sort());
  const m={id:'final_angle' as const,unit:'rad' as const,value:-.1,status:'VALID' as const,windowId:'F' as const,window:{id:'F' as const,startS:0,endS:8,durationS:8},diagnostic:null};
  const html=render(createElement(MetricCell,{metric:m}));expect(html).toContain('−5.73');expect(html).toContain('-0.1 rad');
  const censored=render(createElement(MetricCell,{metric:{...m,value:null,status:'CENSORED'}}));expect(censored).toContain('Censored');expect(censored).toContain('No numeric value');expect(censored).not.toContain('−5.73');
 });
 it('committed original windows, no singleton C, no automatic rank',async()=>{
  const s=await session(),html=render(createElement(Results,props(s)));expect(html).toContain('Physical outcomes and analysis');expect(html.indexOf('Physical outcomes and analysis')).toBeLessThan(html.indexOf('Detailed scientific metrics'));
  expect(html).toContain('Energy-balance residual');expect(html).toContain('not electrical energy');expect(html).not.toContain('<option value="C">');
  const edited=reduceSession(s,{type:'EDIT',path:'/plant/mpKg',raw:'.321'}).state;
  expect(render(createElement(Results,props(edited)))).toContain('Showing previous committed settings. Edited settings have not been executed.');
  expect(render(createElement(Results,{...props(edited),showPrevious:false}))).not.toContain('Showing previous committed settings.');
 },180000);
 it('unavailable learned model has no invented gain or qualification score',()=>{
  const html=render(createElement(ModelCard,{session:initSession(build)}));expect(html).toContain('No approved learned model');expect(html).toContain('371 trainable parameters');expect(html).toContain('No learned inference result');expect(html).toContain('unavailable for approved production inference');
  expect(Object.keys(LESSON_INTERPRETATION).length).toBe(7);expect(get(configuredFeatures(0,.6)).canonicalFeatures).toEqual({mpKg:0,hM:.45});
 });
 it('four views render without fake traces or current commands before Run',()=>{
  const s=initSession(build);
  expect(render(createElement(Experiment,props(s)))).toContain('Static initial configuration — no simulation');
  expect(render(createElement(Controller,props(s)))).toContain('Draft preflight — no simulation');
  const a=render(createElement(Analysis,props(s)));expect(a).toContain('No committed result');expect(a).toContain('Import evidence ZIP');expect(a).not.toContain('Detailed scientific metrics');
  const t=render(createElement(Theory,props(s)));expect(t).toContain('I = 0.12');expect(t).toContain('Illustrative geometry only');expect(t).toContain('Open EXP-07 as draft');
 });
 it('read-only committed views, export and import identity without fabricated save',async()=>{
  const s=await session(),p=props(s);
  expect(render(createElement(Analysis,p))).toContain('Accepted state data');
  expect(render(createElement(EvidenceActions,p))).toContain('Full archive handoff not confirmed');
  const x=reduceSession(s,{type:'EXPORT',target:'COMMITTED',format:'CSV'});expect(x.state.download.format).toBe('CSV');expect(x.state.active?.subset).toBeNull();expect(x.state.active?.source).toBe(s.committed!.result);
  const stale=reduceSession(x.state,{type:'SUMMARY_READY',token:x.state.active!.token+1,identity:s.committed!.identity,bytes:new ArrayBuffer(24),filename:'summary.csv',sha256:'c'.repeat(64)}).state;expect(stale.download.status).toBe('BUILDING');
 },180000);
 it('bounded summary extraction preserves actual worker CSV bytes',async()=>{
  // Constructed package fixture, not imported or committed scientific evidence.
  const csv=await encodeCsv(CSV_HEADERS.summary,[],344),zip=await packZip(new Map([['summary.csv',csv]]));
  expect(zip.buffer).toBeInstanceOf(ArrayBuffer);
  const r=get(await extractGeneratedSummary(zip.buffer as ArrayBuffer));expect(r.bytes).toEqual(csv);
  expect((await extractGeneratedSummary(new ArrayBuffer(22))).ok).toBe(false);
 });
});


import {restrictResult,revokeResult} from '../../src/app/viewQueries.js';
import {restrictSession} from '../../src/app/session.js';
describe('Wave 8D render ownership',()=>{
 it('no trace buffers cross the presentation boundary and released handles cannot query',async()=>{
  const s=await session(),original=s.committed!.result,rendered=restrictSession(s),r=rendered.committed!.result;
  expect(r).not.toBe(original);expect(restrictResult(original)).toBe(r);
  const t=r.lanes[0]!.trace!;for(const k of ['states','segments','commandNumbers','commandFlags'])expect(k in t).toBe(false);
  expect(get(snapshot(r,'lane-1',0)).state).toEqual(get(snapshot(original,'lane-1',0)).state);
  expect(get(commandPage(r,'lane-1',0)).records.length).toBe(100);
  revokeResult(original);expect(snapshot(r,'lane-1',0).ok).toBe(false);
 },180000);
});

it('grouped held histories preserve the exact single-series intervals and boundary sides',async()=>{
 const r=await fixture(),keys=['rawNm','appliedNm','pNm','iNm','dNm','xIBeforeNm'] as const;
 for(const extent of [FIT,[.0025,.0125] as const,[7.999,8] as const]){
  const group=get(heldSeriesGroup(r,'lane-1',keys,extent));for(const s of group)expect(s.points).toEqual(get(heldSeries(r,'lane-1',s.key,extent)));
 }
},180000);
