/** BL06 §15–17: bounded read-only projections of admitted traces and owner roots. */
import type {Result,ExperimentResult,LaneId,TraceStore,WindowId,ComparisonView,CommandInterval,StateSample,Page} from '../core/contracts.js';
import {sampleAt,pageStates,pageCommands,readSegment} from '../runtime/traceStore.js';
import {radiansToDegrees,ticksToSeconds} from '../core/units.js';
import {denseFromSegment,evaluateCubic} from '../runtime/dense.js';
import {realRoots,nextUp} from '../runtime/roots.js';
import {acceptedOverlap} from '../analysis/quadrature.js';
import {rootTolerance} from '../analysis/timing.js';
import {canonicalizeFeatures} from '../ai/features.js';
/** Display-only feature identity from the same owner used by inference; no fitted model required. */
export function configuredFeatures(mpKg:number,hM:number){return canonicalizeFeatures(mpKg,hM);}
const ok=<T>(value:T):Result<T>=>({ok:true,value});
const fail=(detail:string):Result<never>=>({ok:false,code:'ANALYSIS_UNAVAILABLE',detail,field:null});
function take<T>(r:Result<T>):T{if(!r.ok)throw Error(r.detail);return r.value;}
function require(v:unknown,detail:string):asserts v{if(!v)throw Error(detail);}
const error=(e:unknown)=>fail(e instanceof Error?e.message:'Trace query unavailable');
export type Extent=readonly [number,number];
export const FIT:Extent=Object.freeze([0,8]);
export function zoom(extent:Extent,action:'FIT'|'DETAIL'|'LEFT'|'RIGHT',cursor:number):Extent{
 if(!Number.isFinite(cursor)||cursor<0||cursor>8||extent[0]<0||extent[1]>8||extent[1]<=extent[0])return FIT;
 if(action==='FIT')return FIT;
 const width=action==='DETAIL'?1:extent[1]-extent[0],start=action==='DETAIL'?cursor-.5:extent[0]+(action==='LEFT'?-.5:.5);
 const a=Math.min(8-width,Math.max(0,start));return Object.freeze([a,a+width]);
}
// Renderers receive only metadata and an opaque identity. The owner revokes the
// lookup on explicit release; no full numerical column is exposed by this port.
type RenderLane=Omit<ExperimentResult['lanes'][number],'trace'>&Readonly<{trace:Pick<TraceStore,'header'|'counts'|'terminal'>|null}>;
export type RenderResult=Omit<ExperimentResult,'lanes'>&Readonly<{lanes:readonly RenderLane[]}>;
const projections=new WeakMap<ExperimentResult,RenderResult>(),owners=new WeakMap<RenderResult,ExperimentResult>();
export function restrictResult(r:ExperimentResult):RenderResult{
 const prior=projections.get(r);if(prior)return prior;
 const result:RenderResult=Object.freeze({...r,lanes:Object.freeze(r.lanes.map(({trace,...l})=>Object.freeze({...l,trace:trace?Object.freeze({header:trace.header,counts:trace.counts,terminal:trace.terminal}):null})))});
 projections.set(r,result);owners.set(result,r);return result;
}
export function revokeResult(r:ExperimentResult):void{const p=projections.get(r);if(p){owners.delete(p);projections.delete(r);}}
function findTrace(r:RenderResult,id:LaneId):TraceStore{
 const t=(owners.get(r)??r).lanes.find(l=>l.laneId===id)?.trace;
 require(t&&'states' in t&&'segments' in t&&'commandNumbers' in t&&'commandFlags' in t,'No retained accepted trajectory available');
 return t as TraceStore;
}
export function snapshot(r:RenderResult,id:LaneId,cursorS:number){
 try{const t=findTrace(r,id),end=Math.max(...r.lanes.flatMap(l=>l.trace?[l.trace.terminal.tS]:[]));require(Number.isFinite(cursorS)&&cursorS>=0&&cursorS<=end,'No accepted trajectory at this time');
  const q=take(sampleAt(t,Math.min(cursorS,t.terminal.tS)));
  return ok(Object.freeze({...q,cursorS,frozen:cursorS>t.terminal.tS,terminalReason:q.ended?t.terminal.reason:null,thetaDeg:radiansToDegrees(q.state[0]),omegaDegS:radiansToDegrees(q.state[1])}));
 }catch(e){return error(e);}
}
export function statePage(r:RenderResult,id:LaneId,offset:number):Result<Page<StateSample>>{try{return pageStates(findTrace(r,id),offset,100);}catch(e){return error(e);}}
export function commandPage(r:RenderResult,id:LaneId,offset:number):Result<Page<CommandInterval>>{try{return pageCommands(findTrace(r,id),offset,100);}catch(e){return error(e);}}
export function pageAtTime(r:RenderResult,id:LaneId,timeS:number,kind:'STATE'|'COMMAND'):Result<number>{
 try{const t=findTrace(r,id);require(Number.isFinite(timeS)&&timeS>=0&&timeS<=t.terminal.tS,'Time outside accepted trace');
  const total=kind==='STATE'?t.counts.stateCount:t.counts.commandCount;let l=0,u=total;
  while(l<u){const m=Math.floor((l+u)/2),edge=kind==='STATE'?take(pageStates(t,m,1)).records[0]!.tS:take(pageCommands(t,m,1)).records[0]!.t1S;
   if(kind==='STATE'?edge<timeS:edge<=timeS)l=m+1;else u=m;}
  return ok(Math.floor(Math.min(l,Math.max(0,total-1))/100)*100);
 }catch(e){return error(e);}
}
export function metricRows(r:RenderResult,id:LaneId,w:WindowId,subset:ComparisonView|null=null){
 if(w==='C'&&subset){if(subset.reproductionHash!==r.reproductionHash)return fail('Subset identity mismatch');return ok(Object.freeze((subset.metricsByLane.find(l=>l.laneId===id)?.metrics??[]).slice()));}
 return ok(Object.freeze((r.lanes.find(l=>l.laneId===id)?.metrics??[]).filter(m=>m.windowId===w)));
}
export type PlotPoint=Readonly<{timeS:number;value:number;side:'STORED'|'DENSE'|'LEFT_LIMIT'|'RIGHT_LIMIT';uncertainty:number}>;
const point=(timeS:number,value:number,side:PlotPoint['side']='STORED',uncertainty=0):PlotPoint=>Object.freeze({timeS,value,side,uncertainty});
/** Display extrema only; certified root isolation supplied by the numerical owner.
 * Conservative fallback when ordering or stored endpoint identity is unresolved.
 * No state sample array is used to infer dense extrema. */
export async function stateSeries(r:RenderResult,id:LaneId,axis:'ANGLE'|'RATE',extent:Extent,cancelled:()=>boolean=()=>false):Promise<Result<readonly PlotPoint[]>>{
 try{
  const t=findTrace(r,id),start=extent[0],end=Math.min(extent[1],t.terminal.tS),k=axis==='ANGLE'?0:1;
  require(extent.every(Number.isFinite)&&start>=0&&extent[1]<=8&&extent[1]>=start,'Invalid display extent');
  if(start>end)return ok(Object.freeze([]));const at=(s:number)=>point(s,take(sampleAt(t,s)).state[k]);
  const reserved=new Map<number,PlotPoint>();for(const x of [start,end,...t.markers.filter(m=>m.kind==='PULSE_START'||m.kind==='PULSE_END').map(m=>ticksToSeconds(m.tUs))])if(x>=start&&x<=end)reserved.set(x,at(x));
  if(start===end)return ok(Object.freeze([...reserved.values()].map(p=>point(p.timeS,radiansToDegrees(p.value)))));
  const n=Math.floor((2000-reserved.size)/4),out=new Map(reserved);let j=0,work=0;
  const yieldDisplay=()=>new Promise<void>(resolve=>setTimeout(resolve,0));
  const add=(p:PlotPoint)=>{const old=out.get(p.timeS);require(!old||old.value===p.value,'Conflicting dense/stored endpoint');out.set(p.timeS,p);};
  for(let b=0;b<n;b++){
   if(cancelled())return {ok:false,code:'CANCELLED',detail:'Display query cancelled',field:null};
   if(b===0||++work>=128){work=0;await yieldDisplay();if(cancelled())return {ok:false,code:'CANCELLED',detail:'Display query cancelled',field:null};}
   const a=start+(end-start)*b/n,z=b===n-1?end:start+(end-start)*(b+1)/n;
   const first=at(a),last=at(z),candidates:PlotPoint[]=[first,last];
   while(j<t.counts.segmentCount&&take(readSegment(t,j)).t1S<=a)j++;
   for(let i=j;i<t.counts.segmentCount;i++){
    if(++work>=128){work=0;await yieldDisplay();if(cancelled())return {ok:false,code:'CANCELLED',detail:'Display query cancelled',field:null};}
    const s=take(readSegment(t,i));if(s.t0S>=z)break;const o=take(acceptedOverlap(s,{startS:a,endS:z}));if(!o)continue;
    const d=take(denseFromSegment(s)),c=k===0?d.theta:d.omega;
    for(const [q,time] of [[o.qL,o.leftS],[o.qR,o.rightS]] as const){const v=evaluateCubic(c,q),stored=at(time);require(Math.abs(v-stored.value)<=64*Number.EPSILON*Math.max(1,Math.abs(v),Math.abs(stored.value)),'Dense endpoint mismatch');candidates.push(stored);}
    const roots=take(realRoots(c,{lo:o.qL,hi:o.qR,derivative:true,trialDtS:s.trialDtS,timeToleranceS:1e-9,residualTolerance:rootTolerance(c.slice(1).map((v,j)=>v*(j+1)),0),cancelled}));
    const slope=nextUp(Math.abs(c[1])+nextUp(2*Math.abs(c[2]))+nextUp(3*Math.abs(c[3])));
    for(const root of roots.roots){if(root.representativeQ<=o.qL||root.representativeQ>=o.qR)continue;require(root.loQ>o.qL&&root.hiQ<o.qR,'Extremum enclosure crosses display boundary');
     const time=s.t0S+s.trialDtS*root.representativeQ;require(time>a&&time<z,'Extremum time not representable in bucket');const v=evaluateCubic(c,root.representativeQ),uncertainty=nextUp(slope*(root.hiQ-root.loQ)+64*Number.EPSILON*Math.max(1,...c.map(Math.abs)));
     candidates.push(point(time,v,'DENSE',uncertainty));}
   }
   const extremum=(sign:number)=>{const sorted=candidates.slice().sort((x,y)=>sign*(y.value-x.value)||x.timeS-y.timeS),p=sorted[0]!;
    require(sorted.every(q=>q===p||sign*(p.value-q.value)>=p.uncertainty+q.uncertainty||p.timeS===q.timeS&&p.value===q.value),'Extremum ordering unresolved');return p;};
   for(const p of [first,last,extremum(1),extremum(-1)])add(p);
  }
  require(out.size<=2000,'Display point cap');return ok(Object.freeze([...out.values()].sort((a,b)=>a.timeS-b.timeS).map(p=>point(p.timeS,radiansToDegrees(p.value),p.side,radiansToDegrees(p.uncertainty)))));
 }catch(e){return error(new Error('Extrema not resolved; display unavailable for this series/window: '+(e instanceof Error?e.message:'query failure')));}
}
export type HeldKey='rawNm'|'appliedNm'|'pNm'|'iNm'|'dNm'|'xIBeforeNm';
/** One bounded page traversal for the selected lane, preserving every held edge. */
export function heldSeriesGroup<K extends HeldKey>(r:RenderResult,id:LaneId,keys:readonly K[],extent:Extent):Result<readonly Readonly<{key:K;points:readonly PlotPoint[]}>[]>{
 try{const t=findTrace(r,id);require(extent.every(Number.isFinite)&&extent[0]>=0&&extent[1]<=8&&extent[1]>=extent[0],'Invalid extent');require(keys.length>=1&&keys.length<=6&&new Set(keys).size===keys.length,'Invalid held series population');
  const series=keys.map(key=>({key,points:[] as PlotPoint[]}));
  for(let offset=0;offset<t.counts.commandCount;offset+=100)for(const c of take(pageCommands(t,offset,100)).records){const a=Math.max(c.t0S,extent[0]),b=Math.min(c.t1S,extent[1]);if(b<=a)continue;for(const s of series)s.points.push(point(a,c.transaction[s.key],'RIGHT_LIMIT'),point(b,c.transaction[s.key],'LEFT_LIMIT'));}
  require(series.every(s=>s.points.length<=3200),'Held command point cap');return ok(Object.freeze(series.map(s=>Object.freeze({key:s.key,points:Object.freeze(s.points)}))));
 }catch(e){return error(e);}
}
export function heldSeries(r:RenderResult,id:LaneId,key:HeldKey,extent:Extent):Result<readonly PlotPoint[]>{
 const result=heldSeriesGroup(r,id,[key],extent);return result.ok?ok(result.value[0]!.points):result;
}


/** Metadata-only projection: none of the four mutable numerical columns escape here. */
export function evidenceMetadata(r:RenderResult){
 const {lanes,...meta}=r;
 return Object.freeze({...meta,lanes:Object.freeze(lanes.map(({trace,...l})=>Object.freeze({...l,hasTrace:trace!==null,terminal:trace?.terminal??null,counts:trace?.counts??null,runId:trace?.header.runId??null})))});
}
export function eligibleSubsetLanes(r:RenderResult):readonly LaneId[]{
 return Object.freeze(r.lanes.filter(l=>l.trace&&l.executionStatus==='TERMINATED'&&(l.terminalReason==='HORIZON_REACHED'||l.terminalReason==='TILT_LIMIT')&&l.trace.terminal.tS>0).map(l=>l.laneId));
}
export function snapshotDescription(r:RenderResult,id:LaneId,time:number):Result<string>{
 const q=snapshot(r,id,time);if(!q.ok)return q;
 const v=q.value,c=v.currentCommand?.transaction;
 return ok(id+', accepted time '+v.timeS+' seconds, angle '+v.thetaDeg+' degrees, angular rate '+v.omegaDegS+' degrees per second. '+(v.ended?'Terminal '+v.terminalReason+'. No current command or disturbance.':c?'Applied torque '+c.appliedNm+' newton metres, disturbance '+v.currentDisturbanceNm+' newton metres.':'Current command unavailable.'));
}
