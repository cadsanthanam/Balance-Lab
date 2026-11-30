/** BL04-R007–R009: status-aware, deterministic dense metric integration. */
import {METRIC_REGISTRY} from '../core/contracts.js';
import type {MetricId,MetricValue,MetricStatus,Result,TraceStore,Window,TimingOutcome,Segment,State,CommandInterval,PlantDefinition,AnalysisStatus,RootSet} from '../core/contracts.js';
import {energy} from '../physics/plant.js';
import {denseFromSegment,evaluateCubic} from '../runtime/dense.js';
import type {Cubic} from '../runtime/dense.js';
import {realRoots,nextUp} from '../runtime/roots.js';
import {sampleAt,pageCommands,readSegment} from '../runtime/traceStore.js';
import {numericWindows,timingEligibility,unavailableTiming} from './windows.js';
import type {WindowDecision} from './windows.js';
import {acceptedOverlap,gauss4,NeumaierSum,nonnegative,coveredFraction} from './quadrature.js';
import type {Overlap} from './quadrature.js';
import {bandPartition,BandAccumulator,rootTolerance} from './timing.js';
const get=<T>(r:Result<T>):T=>{if(!r.ok)throw Error(r.detail);return r.value;};
const fail=(detail:string):Result<never>=>({ok:false,code:'ANALYSIS_UNAVAILABLE',detail,field:null});
const msg=(e:unknown)=>e instanceof Error?e.message:'Metric arithmetic failure';
const IDs=METRIC_REGISTRY.map(x=>x[0]);
type Value=Readonly<{value:number|null;status:MetricStatus;diagnostic:string|null}>;
const valid=(value:number):Value=>{if(!Number.isFinite(value))throw Error('Nonfinite metric');return {value:value===0?0:value,status:'VALID',diagnostic:null};};
const unavailable=(diagnostic:string,status:MetricStatus='ANALYSIS_UNAVAILABLE'):Value=>({value:null,status,diagnostic});
class Total{
 private sum=new NeumaierSum();private bound=0;private error:string|null=null;
 add(f:()=>number,bound=0):void{if(this.error)return;try{this.sum.add(f());this.bound=nextUp(this.bound+bound);if(!Number.isFinite(this.bound))throw Error('Nonfinite uncertainty');}catch(e){this.error=msg(e);}}
 invalidate(e:unknown):void{this.error??=msg(e);}
 finish(positive=false):Value{
  if(this.error)return unavailable(this.error);
  try{const x=this.sum.value();if(this.bound>Math.max(1e-9,1e-8*Math.max(0,Math.abs(x)-this.bound)))return unavailable('Aggregate root uncertainty exceeds metric tolerance');return valid(positive?get(nonnegative(x)):x);}catch(e){return unavailable(msg(e));}
 }
}
function derived(dependencies:readonly Value[],f:()=>number):Value{
 const failed=dependencies.find(d=>d.status!=='VALID');if(failed)return unavailable(failed.diagnostic??'Dependency unavailable',failed.status);
 try{return valid(f());}catch(e){return unavailable(msg(e));}
}
function integrate(c:Cubic,o:Overlap,f:(x:number,q:number)=>number):number{
 return get(gauss4(o.trialDtS,o.qL,o.qR,q=>f(evaluateCubic(c,q),q)));
}
function polynomialBound(c:Cubic):number{let sum=0;for(const v of c)sum=nextUp(sum+Math.abs(v));return sum;}
function zeroRoots(c:Cubic,o:Overlap,cancelled:()=>boolean):RootSet{
 return get(realRoots(c,{lo:o.qL,hi:o.qR,trialDtS:o.trialDtS,timeToleranceS:1e-9,residualTolerance:rootTolerance(c,0),cancelled}));
}
function absoluteIntegrals(c:Cubic,o:Overlap,weight:(q:number)=>number,weightBound:number,roots:RootSet):{value:number;bound:number}{
 if(roots.kind==='ALL')return {value:0,bound:0};
 const cuts=[o.qL,...roots.roots.filter(r=>r.representativeQ>o.qL&&r.representativeQ<o.qR).map(r=>r.representativeQ),o.qR];
 const sum=new NeumaierSum();let bound=0;
 for(const root of roots.roots){
  if(!root.exact&&(root.loQ<=o.qL||root.hiQ>=o.qR))throw Error('Root enclosure overlaps absolute-integral boundary');
  // Existence of a certified zero inside this enclosure gives a local
  // Lipschitz bound on |p|, tighter than the global coefficient norm.
  // All positive arithmetic used for the uncertainty bound rounds outward.
  const widthQ=nextUp(root.hiQ-root.loQ);
  const width=nextUp(o.trialDtS*widthQ);
  const slope=nextUp(nextUp(Math.abs(c[1])+nextUp(2*Math.abs(c[2])))+nextUp(3*Math.abs(c[3])));
  const integrandBound=nextUp(Math.min(polynomialBound(c),nextUp(slope*widthQ))*nextUp(weightBound));
  bound=nextUp(bound+nextUp(nextUp(2*width)*integrandBound));
 }
 for(let j=1;j<cuts.length;j++)sum.add(get(gauss4(o.trialDtS,cuts[j-1]!,cuts[j]!,q=>Math.abs(evaluateCubic(c,q))*weight(q))));
 return {value:sum.value(),bound};
}
function peakBound(c:Cubic,o:Overlap,cancelled:()=>boolean):{value:number;error:number}{
 const roots=get(realRoots(c,{lo:o.qL,hi:o.qR,derivative:true,trialDtS:o.trialDtS,timeToleranceS:1e-9,residualTolerance:rootTolerance(c.slice(1).map((x,i)=>x*(i+1)),0),cancelled}));
 let value=Math.max(Math.abs(evaluateCubic(c,o.qL)),Math.abs(evaluateCubic(c,o.qR))),error=0;
 const slope=nextUp(Math.abs(c[1])+nextUp(2*Math.abs(c[2]))+nextUp(3*Math.abs(c[3])));
 for(const r of roots.roots){
  value=Math.max(value,Math.abs(evaluateCubic(c,r.representativeQ)));
  error=Math.max(error,nextUp(slope*nextUp(Math.max(r.representativeQ-r.loQ,r.hiQ-r.representativeQ))));
 }
 return {value,error:nextUp(error+64*Number.EPSILON*Math.max(1,polynomialBound(c)))};
}
export type MetricInput=Readonly<{plant:PlantDefinition;segments:Iterable<Segment>;commands:readonly CommandInterval[];stateAt:(t:number)=>State}>;
export type AnalysisHooks=Readonly<{cancelled?:()=>boolean;yieldTask?:()=>Promise<void>}>;
const task=()=>new Promise<void>(resolve=>setTimeout(resolve,0));
class Interrupted extends Error{}
function cancellation(h:AnalysisHooks):void{if(h.cancelled?.())throw new Interrupted('Analysis cancelled');}
const zeroIntegrals=new Set<MetricId>(['iae','ise','itae','torque_squared_integral','clipped_duration','at_limit_duration','actuator_work_signed','actuator_work_absolute','disturbance_work_signed','damping_loss','energy_balance_residual']);
function singleton(x:State):Map<MetricId,Value>{
 const out=new Map<MetricId,Value>();for(const id of IDs)out.set(id,zeroIntegrals.has(id)?valid(0):unavailable('Zero-duration window or no executed command','UNAVAILABLE'));
 out.set('peak_angle',valid(Math.abs(x[0])));out.set('final_angle',valid(x[0]));out.set('final_rate',valid(x[1]));return out;
}
type WindowComputation=Readonly<{values:ReadonlyMap<MetricId,Value>;band:BandAccumulator|null;bandError:string|null}>;
async function computeWindowInternal(input:MetricInput,w:Window,h:AnalysisHooks={}):Promise<Result<WindowComputation>>{
 try{
  cancellation(h);
  if(!Number.isFinite(w.durationS)||w.durationS!==w.endS-w.startS||w.startS<0||w.endS>8||w.durationS<0)return fail('Invalid window');
  const a=input.stateAt(w.startS),b=input.stateAt(w.endS);
  if(w.durationS===0)return {ok:true,value:{values:singleton(b),band:null,bandError:null}};
  if(input.commands.length>1600)return fail('Command capacity exceeded');
  const sums={iae:new Total(),ise:new Total(),itae:new Total(),omega:new Total(),wa:new Total(),absWa:new Total(),wd:new Total(),torque:new Total(),clip:new Total(),limit:new Total()};
  const band=new BandAccumulator(),duration=new NeumaierSum(),cmdDuration=new NeumaierSum();
  let bandError:string|null=null,peakError:string|null=null,peak=Math.max(Math.abs(a[0]),Math.abs(b[0])),peakUncertainty=0,raw=0,applied=0;
  let cursor=w.startS,cmdCursor=w.startS,n=0;
  const cancelled=h.cancelled??(()=>false);
  for(const s of input.segments){
   cancellation(h);if(++n>32000)return fail('Segment capacity exceeded');
   if(n%128===0){await (h.yieldTask??task)();cancellation(h);}
   const o=get(acceptedOverlap(s,w));if(!o)continue;
   if(o.leftS!==cursor)return fail('Physics coverage gap or overlap');
   cursor=o.rightS;duration.add(o.rightS-o.leftS);
   const dense=get(denseFromSegment(s)),cmd=input.commands[s.commandIndex];
   if(!cmd||cmd.t0S>o.leftS||cmd.t1S<o.rightS)return fail('Segment lacks matching held command');
   const tau=cmd.transaction.appliedNm,dist=s.dNm;
   if(!peakError)try{const p=peakBound(dense.theta,o,cancelled);peak=Math.max(peak,p.value,Math.abs(input.stateAt(o.leftS)[0]),Math.abs(input.stateAt(o.rightS)[0]));peakUncertainty=Math.max(peakUncertainty,p.error);}catch(e){peakError=msg(e);}
   sums.ise.add(()=>integrate(dense.theta,o,x=>x*x));
   sums.omega.add(()=>integrate(dense.omega,o,x=>x*x));
   sums.wa.add(()=>integrate(dense.omega,o,x=>tau*x));
   sums.wd.add(()=>integrate(dense.omega,o,x=>dist*x));
   // Each root-dependent total has an independent failure channel.
   try{
    const roots=zeroRoots(dense.theta,o,cancelled);
    try{const v=absoluteIntegrals(dense.theta,o,()=>1,1,roots);sums.iae.add(()=>v.value,v.bound);}catch(e){sums.iae.invalidate(e);}
    try{const v=absoluteIntegrals(dense.theta,o,q=>(s.t0S-w.startS)+s.trialDtS*q,w.durationS,roots);sums.itae.add(()=>v.value,v.bound);}catch(e){sums.itae.invalidate(e);}
   }catch(e){sums.iae.invalidate(e);sums.itae.invalidate(e);}
   if(tau!==0)try{const v=absoluteIntegrals(dense.omega,o,()=>Math.abs(tau),Math.abs(tau),zeroRoots(dense.omega,o,cancelled));sums.absWa.add(()=>v.value,v.bound);}catch(e){sums.absWa.invalidate(e);}
   if(!bandError)try{band.add(get(bandPartition(dense,o,cancelled)),s,o);}catch(e){bandError=msg(e);}
  }
  for(const c of input.commands){
   const left=Math.max(w.startS,c.t0S),right=Math.min(w.endS,c.t1S);if(right<=left)continue;
   if(left!==cmdCursor)return fail('Command coverage gap or overlap');cmdCursor=right;const dt=right-left;cmdDuration.add(dt);
   const tx=c.transaction;raw=Math.max(raw,Math.abs(tx.rawNm));applied=Math.max(applied,Math.abs(tx.appliedNm));
   sums.torque.add(()=>dt*tx.appliedNm**2);sums.clip.add(()=>tx.clipped?dt:0);sums.limit.add(()=>tx.atLimit?dt:0);
  }
  cancellation(h);
  const D=w.durationS;
  if(cursor!==w.endS||cmdCursor!==w.endS||Math.abs(duration.value()-D)>1e-9||Math.abs(cmdDuration.value()-D)>1e-9)return fail('Incomplete verified coverage');
  const ISE=sums.ise.finish(true),omega=sums.omega.finish(true),T=sums.torque.finish(true),clip=sums.clip.finish(true),wa=sums.wa.finish(),wd=sums.wd.finish(),loss=derived([omega],()=>input.plant.dampingNmSRad*omega.value!);
  const out=new Map<MetricId,Value>([
   ['peak_angle',peakError?unavailable(peakError):peakUncertainty>Math.max(1e-9,1e-8*Math.max(0,peak-peakUncertainty))?unavailable('Peak uncertainty exceeds tolerance'):valid(peak)],
   ['final_angle',valid(b[0])],['final_rate',valid(b[1])],['iae',sums.iae.finish(true)],['ise',ISE],['itae',sums.itae.finish(true)],
   ['rms_angle',derived([ISE],()=>Math.sqrt(ISE.value!/D))],['rms_rate',derived([omega],()=>Math.sqrt(omega.value!/D))],
   ['band_time_fraction',bandError?unavailable(bandError):derived([],()=>get(band.fraction(w)))],
   ['peak_raw_torque',valid(raw)],['peak_applied_torque',valid(applied)],['torque_squared_integral',T],['torque_rms',derived([T],()=>Math.sqrt(T.value!/D))],
   ['clipped_duration',clip],['clipped_fraction',derived([clip],()=>get(coveredFraction(clip.value!,D,true)))],['at_limit_duration',sums.limit.finish(true)],
   ['actuator_work_signed',wa],['actuator_work_absolute',sums.absWa.finish(true)],['disturbance_work_signed',wd],['damping_loss',loss],
   ['energy_balance_residual',derived([wa,wd,loss],()=>((get(energy(input.plant,b)).totalJ-get(energy(input.plant,a)).totalJ)-wa.value!)-wd.value!+loss.value!)]
  ]);
  return {ok:true,value:{values:out,band,bandError}};
 }catch(e){if(e instanceof Interrupted)return {ok:false,code:'CANCELLED',detail:e.message,field:null};return fail(msg(e));}
}
/** Pure mathematical fixture adapter. Public evidence uses analyzeTrace. */
export async function computeWindow(input:MetricInput,w:Window,h:AnalysisHooks={}):Promise<Result<ReadonlyMap<MetricId,Value>>>{
 const r=await computeWindowInternal(input,w,h);return r.ok?{ok:true,value:r.value.values}:r;
}
export type LaneAnalysis=Readonly<{metrics:readonly MetricValue[];initialSettling:TimingOutcome|null;recovery:TimingOutcome|null;analysisStatus:AnalysisStatus;analysisDiagnostic:string|null}>;
function rows(d:WindowDecision,values:ReadonlyMap<MetricId,Value>|null,diagnostic?:string):MetricValue[]{
 return METRIC_REGISTRY.map(([id,unit])=>{
  const v=values?.get(id)??unavailable(diagnostic??d.diagnostic??'Metric unavailable',d.status==='VALID'?'ANALYSIS_UNAVAILABLE':d.status);
  return Object.freeze({id,unit,windowId:d.windowId,window:d.window,value:v.value,status:v.status,diagnostic:v.diagnostic??d.diagnostic});
 });
}
/** Admission belongs to traceStore; comparison consumes the same admitted owner. */
export function isAdmittedTrace(trace:TraceStore):boolean{return sampleAt(trace,0).ok;}
/** Recalculate only C, never replace original O/F/C/POST or timing records. */
export async function analyzeCommonMetrics(trace:TraceStore,window:Window<'C'>,h:AnalysisHooks={}):Promise<Result<readonly MetricValue[]>>{
 try{
  cancellation(h);get(sampleAt(trace,0));
  if(window.id!=='C'||window.startS!==0||window.durationS<=0||window.endS>trace.terminal.tS)return fail('Invalid common window for admitted trace');
  const commands:CommandInterval[]=[];
  for(let j=0;j<trace.counts.commandCount;j+=100)commands.push(...get(pageCommands(trace,j,100)).records);
  const segments={*[Symbol.iterator](){for(let j=0;j<trace.counts.segmentCount;j++)yield get(readSegment(trace,j));}};
  const input:MetricInput={plant:trace.header.resolvedExperiment.plantDefinition,segments,commands,stateAt:t=>get(sampleAt(trace,t)).state};
  const r=await computeWindowInternal(input,window,h);
  cancellation(h);
  if(!r.ok&&r.code==='CANCELLED')return r;
  const d:WindowDecision={windowId:'C',window,status:'VALID',diagnostic:null};
  return {ok:true,value:Object.freeze(rows(d,r.ok?r.value.values:null,r.ok?undefined:r.detail))};
 }catch(e){return e instanceof Interrupted?{ok:false,code:'CANCELLED',detail:e.message,field:null}:fail(msg(e));}
}
export async function analyzeTrace(trace:TraceStore|null,selected:readonly (TraceStore|null)[],h:AnalysisHooks={}):Promise<LaneAnalysis>{
 const metrics:MetricValue[]=[];let initialSettling:TimingOutcome|null=null,recovery:TimingOutcome|null=null;
 const incomplete=(detail:string):LaneAnalysis=>Object.freeze({metrics:Object.freeze(metrics.slice()),initialSettling,recovery,analysisStatus:'INCOMPLETE',analysisDiagnostic:detail});
 if(!trace)return Object.freeze({metrics:Object.freeze([]),initialSettling:null,recovery:null,analysisStatus:'NOT_APPLICABLE',analysisDiagnostic:null});
 try{
  cancellation(h);get(sampleAt(trace,0));
  const commands:CommandInterval[]=[];for(let j=0;j<trace.counts.commandCount;j+=100)commands.push(...get(pageCommands(trace,j,100)).records);
  const segments=()=>({*[Symbol.iterator](){for(let j=0;j<trace.counts.segmentCount;j++)yield get(readSegment(trace,j));}});
  const input=():MetricInput=>({plant:trace.header.resolvedExperiment.plantDefinition,segments:segments(),commands,stateAt:t=>get(sampleAt(trace,t)).state});
  const cache=new Map<string,WindowComputation>();
  const admittedSelection=selected.map(t=>t!==null&&sampleAt(t,0).ok?t:null);
  for(const d of numericWindows(trace,admittedSelection)){
   cancellation(h);if(d.status!=='VALID'||!d.window){metrics.push(...rows(d,null));continue;}
   const key=d.window.startS+':'+d.window.endS;let v=cache.get(key);
   if(!v){const r=await computeWindowInternal(input(),d.window,h);if(!r.ok){if(r.code==='CANCELLED')return incomplete(r.detail);metrics.push(...rows(d,null,r.detail));continue;}v=r.value;cache.set(key,v);}
   metrics.push(...rows(d,v.values));
  }
  const eligibility=timingEligibility(trace);
  async function timing(id:'INITIAL'|'POST'):Promise<TimingOutcome>{
   const e=id==='INITIAL'?eligibility.initial:eligibility.recovery;
   if(e.status!=='ELIGIBLE')return get(unavailableTiming(id,e));
   const w=e.window!;
   const cached=cache.get(w.startS+':'+w.endS);
   if(cached){if(cached.bandError)return Object.freeze({status:'ANALYSIS_UNAVAILABLE',valueS:null,windowId:id,window:w,diagnostic:cached.bandError});if(cached.band)return cached.band.timing(w);}
   const acc=new BandAccumulator();let cursor=w.startS,n=0;
   try{for(const s of segments()){
    cancellation(h);if(++n%128===0){await(h.yieldTask??task)();cancellation(h);}
    const o=get(acceptedOverlap(s,w));if(!o)continue;if(o.leftS!==cursor)throw Error('Timing coverage gap');
    acc.add(get(bandPartition(get(denseFromSegment(s)),o,h.cancelled)),s,o);cursor=o.rightS;
   }return acc.timing(w);}catch(e){if(e instanceof Interrupted)throw e;return Object.freeze({status:'ANALYSIS_UNAVAILABLE',valueS:null,windowId:id,window:w,diagnostic:msg(e)});}
  }
  initialSettling=await timing('INITIAL');recovery=await timing('POST');cancellation(h);
  const bad=metrics.some(m=>m.status==='ANALYSIS_UNAVAILABLE')||initialSettling.status==='ANALYSIS_UNAVAILABLE'||recovery.status==='ANALYSIS_UNAVAILABLE';
  return Object.freeze({metrics:Object.freeze(metrics),initialSettling,recovery,analysisStatus:bad?'INCOMPLETE':'COMPLETE',analysisDiagnostic:bad?'One or more required numerical analyses unavailable':null});
 }catch(e){return incomplete(msg(e));}
}
