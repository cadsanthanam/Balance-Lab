/** BL03-R008/R009, §13.3: first physical threshold contact and bounded diagnostic paths. */
import type {Result,State,RootEnclosure,EventQualityFlag,EventInvestigation,RefinementReport,RefinementStatus,InvestigationDisposition} from '../core/contracts.js';
import {createDense,evaluateDense,denseTimeDerivative,evaluateCubic} from './dense.js';
import type {DenseTrial,Cubic} from './dense.js';
import {rk4Step} from './rk4.js';
import type {Derivative} from './rk4.js';
import {realRoots,exactPolynomialSign,nextDown,nextUp} from './roots.js';
import {eventTime} from './schedule.js';
import type {StepSchedule} from './schedule.js';
export const TILT_LIMIT_RAD=Math.PI/2;
const RESIDUAL=1e-9,TIME=1e-10,SLOW=.05,AGREEMENT=1e-4;
const ok=<T>(value:T):Result<T>=>({ok:true,value});
const failure=(code:'NUMERICAL_FAULT'|'EVENT_AMBIGUOUS'|'CANCELLED'|'RESOURCE_LIMIT',detail:string):Result<never>=>({ok:false,code,detail,field:null});
type Contact=Readonly<{sign:-1|1;root:RootEnclosure;state:State;residualRad:number;qualityFlags:readonly EventQualityFlag[]}>;
export type TrialEvent=Readonly<{contact:Contact|null;nearGrazing:boolean;minBoundaryDistanceRad:number|null;certifiedDistanceLowerRad:number|null}>;
type Range=readonly [number,number];
function mul(a:Range,b:Range):Range{
 const v=[a[0]*b[0],a[0]*b[1],a[1]*b[0],a[1]*b[1]];if(!v.every(Number.isFinite))throw Error('Nonfinite extrema bound');
 return [nextDown(Math.min(...v)),nextUp(Math.max(...v))];
}
function enclosure(c:Cubic,l:number,r:number):Range{
 let x:Range=[c[3],c[3]];
 for(let j=2;j>=0;j--){const y=mul(x,[l,r]);x=[nextDown(y[0]+c[j]!),nextUp(y[1]+c[j]!)];if(!x.every(Number.isFinite))throw Error('Nonfinite extrema interval');}
 return x;
}
function sign(x:number):number{return x===0?0:x<0?-1:1;}
function rootFailure(r:{code:string;detail:string}):Result<never>{
 return failure(r.code==='NUMERICAL_FAULT'?'NUMERICAL_FAULT':r.code==='CANCELLED'?'CANCELLED':'EVENT_AMBIGUOUS',r.detail);
}
const issuedProofs=new WeakMap<object,DenseTrial>();
export function locateTrialEvent(d:DenseTrial,cancelled:()=>boolean=()=>false):Result<TrialEvent>{
 const result=locateTrialEventInternal(d,cancelled);issuedProofs.set(result,d);return result;
}
function locateTrialEventInternal(d:DenseTrial,cancelled:()=>boolean):Result<TrialEvent>{
 if(cancelled())return failure('CANCELLED','Event check cancelled');
 try{
  const P=TILT_LIMIT_RAD,dt=d.trialDtS;
  if(![...d.x0,...d.x1Trial,...d.theta,...d.omega,dt].every(Number.isFinite)||dt<=0)return failure('NUMERICAL_FAULT','Nonfinite physical trial');
  if(Math.abs(d.x0[0])>=P)return failure('EVENT_AMBIGUOUS','Physical trial starts at or outside threshold; initial terminal handled by lane');
  const found:{sign:-1|1;root:RootEnclosure}[]=[];
  for(const s of [-1,1] as const){
   const level=s*P;
   for(const q of [0,1] as const){
    const x=q===0?d.x0[0]:d.x1Trial[0];
    if(exactPolynomialSign(d.theta,level,q)!==sign(x-level))return failure('EVENT_AMBIGUOUS','Stored endpoint and dense polynomial disagree at threshold');
   }
   const r=realRoots(d.theta,{level,trialDtS:dt,timeToleranceS:TIME,residualTolerance:RESIDUAL,cancelled});
   if(!r.ok)return rootFailure(r);
   if(r.value.kind==='ALL')return failure('EVENT_AMBIGUOUS','Entire trial at threshold despite interior initial state');
   for(const root of r.value.roots)found.push({sign:s,root});
  }
  found.sort((a,b)=>a.root.loQ-b.root.loQ||a.root.hiQ-b.root.hiQ);
  for(let j=1;j<found.length;j++)if(found[j-1]!.root.hiQ>=found[j]!.root.loQ)return failure('EVENT_AMBIGUOUS','Distinct physical roots cannot be ordered');
  let near=false;
  for(const f of found){
   const q=f.root.representativeQ,x=evaluateDense(d,q);if(!x.ok)return rootFailure(x);
   if(Math.abs(x.value[1])<=SLOW||Math.abs(denseTimeDerivative(d.theta,q,dt))<=SLOW)near=true;
  }
  for(const q of [0,1] as const){
   const x=q===0?d.x0:d.x1Trial;
   if(Math.abs(Math.abs(x[0])-P)<=RESIDUAL&&(Math.abs(x[1])<=SLOW||Math.abs(denseTimeDerivative(d.theta,q,dt))<=SLOW))near=true;
  }
  const extrema=realRoots(d.theta,{derivative:true,trialDtS:dt,timeToleranceS:TIME,residualTolerance:RESIDUAL,cancelled});
  if(!extrema.ok)return rootFailure(extrema);
  let minimum=Math.min(P-Math.abs(d.x0[0]),P-Math.abs(d.x1Trial[0]));
  let lower=nextDown(minimum);
  for(const r of extrema.value.roots){
   if(r.hiQ<=0||r.loQ>=1)continue;
   const bounds=enclosure(d.theta,r.loQ,r.hiQ);
   const maxAbs=Math.max(Math.abs(bounds[0]),Math.abs(bounds[1]));
   const approx=P-Math.abs(evaluateCubic(d.theta,r.representativeQ));
   minimum=Math.min(minimum,approx);lower=Math.min(lower,nextDown(P-maxAbs));
   if(bounds[0]<=P+RESIDUAL&&bounds[1]>=P-RESIDUAL||bounds[0]<=-P+RESIDUAL&&bounds[1]>=-P-RESIDUAL)near=true;
  }
  if(found.length){
   const f=found[0]!,q=f.root.representativeQ;
   if(q<=0||q>1||(q===1&&!f.root.exact))return failure('EVENT_AMBIGUOUS','Unrepresentable positive interior contact');
   const x=evaluateDense(d,q);if(!x.ok)return rootFailure(x);
   const residualRad=Math.abs(x.value[0]-f.sign*P);
   if(!Number.isFinite(residualRad)||residualRad>RESIDUAL)return failure('EVENT_AMBIGUOUS','Physical contact residual exceeds tolerance');
   const flags:EventQualityFlag[]=[];
   if(f.root.exact)flags.push('EXACT_ROOT');
   if(q===1&&f.root.exact)flags.push('ENDPOINT_ROOT');
   if(near)flags.push('NEAR_GRAZING');
   return ok(Object.freeze({contact:Object.freeze({sign:f.sign,root:f.root,state:x.value,residualRad,qualityFlags:Object.freeze(flags)}),nearGrazing:near,minBoundaryDistanceRad:null,certifiedDistanceLowerRad:null}));
  }
  // Exact absence of either signed level, interior start, endpoint agreement and continuity
  // certify strict interior membership. The outward extrema bound is additionally required
  // for accepting a no-event diagnostic refinement above the grazing margin.
  if(!(minimum>0))return failure('EVENT_AMBIGUOUS','No-root extrema evaluation disagrees with interior topology');
  if(lower<=RESIDUAL)near=true;
  return ok(Object.freeze({contact:null,nearGrazing:near,minBoundaryDistanceRad:minimum,certifiedDistanceLowerRad:Math.max(0,lower)}));
 }catch(e){return failure('EVENT_AMBIGUOUS',e instanceof Error?e.message:'Physical event proof failed');}
}
type Path=Readonly<{status:RefinementStatus;contact:Contact|null;timeS:number|null;distance:number|null;lower:number|null;diagnostic:string|null;attempts:number}>;
const failed=(status:RefinementStatus,diagnostic:string,attempts:number):Path=>({status,contact:null,timeS:null,distance:null,lower:null,diagnostic,attempts});
const fromError=(r:{code:string;detail:string},attempts:number):Path=>failed(r.code==='CANCELLED'?'CANCELLED':r.code==='RESOURCE_LIMIT'?'RESOURCE_LIMIT':r.code==='NUMERICAL_FAULT'?'FAULT':'UNRESOLVED',r.detail,attempts);
function refinedPath(f:Derivative,start:State,s:StepSchedule,u:number,d:number,n:2|4,cancelled:()=>boolean):Path{
 const dt=s.dtS/n;let state=start,min=Infinity,lower=Infinity,attempts=0;
 for(let k=0;k<n;k++){
  if(cancelled())return failed('CANCELLED','Diagnostic path cancelled',attempts);
  attempts++;const r=rk4Step(f,state,dt,u,d);if(!r.ok)return fromError(r,attempts);
  const dense=createDense(state,r.value,dt);if(!dense.ok)return fromError(dense,attempts);
  const event=locateTrialEvent(dense.value,cancelled);if(!event.ok)return fromError(event,attempts);
  const v=event.value;
  if(v.contact){
   const q=v.contact.root.representativeQ;
   const t=q===1&&k===n-1?s.endS:s.startS+(k+q)*dt;
   const a=s.startS+k*dt,b=k===n-1?s.endS:s.startS+(k+1)*dt;
   if(!Number.isFinite(t)||t<=a||t>b||(q<1&&t>=b))return failed('UNRESOLVED','Diagnostic event time collapsed',attempts);
   return {status:'FOUND',contact:v.contact,timeS:t,distance:null,lower:null,diagnostic:null,attempts};
  }
  if(v.minBoundaryDistanceRad===null||v.certifiedDistanceLowerRad===null)return failed('UNRESOLVED','Missing no-contact distance',attempts);
  min=Math.min(min,v.minBoundaryDistanceRad);lower=Math.min(lower,v.certifiedDistanceLowerRad);state=r.value.x1Trial;
 }
 return {status:'NO_EVENT',contact:null,timeS:null,distance:min,lower,diagnostic:null,attempts};
}
export type EventResolution=Readonly<{contact:Contact|null;eventTimeS:number|null;investigation:EventInvestigation|null;fault:Readonly<{code:'EVENT_AMBIGUOUS'|'NUMERICAL_FAULT'|'CANCELLED'|'RESOURCE_LIMIT';detail:string}>|null}>;
/** Preserve the original event basis; diagnostics never replace an accepted trajectory. */
export function resolveTrialEvent(dense:DenseTrial,s:StepSchedule,f:Derivative,uNm:number,dNm:number,investigationsUsed:number,cancelled:()=>boolean=()=>false,preliminary?:Result<TrialEvent>):EventResolution{
 const reject=(code:NonNullable<EventResolution['fault']>['code'],detail:string,investigation:EventInvestigation|null=null):EventResolution=>Object.freeze({contact:null,eventTimeS:null,investigation,fault:Object.freeze({code,detail})});
 if(cancelled())return reject('CANCELLED','Cancelled before event proof');
 const original=preliminary&&issuedProofs.get(preliminary)===dense?preliminary:locateTrialEvent(dense,cancelled);
 if(!original.ok&&(original.code==='NUMERICAL_FAULT'||original.code==='CANCELLED'))return reject(original.code,original.detail);
 let o:Path;
 if(original.ok){
  const v=original.value;
  if(v.contact){
   const t=eventTime(s,v.contact.root.representativeQ);
   o=t.ok?{status:'FOUND',contact:v.contact,timeS:t.value,distance:null,lower:null,diagnostic:null,attempts:0}:failed('UNRESOLVED',t.detail,0);
  }else o={status:'NO_EVENT',contact:null,timeS:null,distance:v.minBoundaryDistanceRad,lower:v.certifiedDistanceLowerRad,diagnostic:null,attempts:0};
  if(!v.nearGrazing&&o.status!=='UNRESOLVED')return Object.freeze({contact:o.contact,eventTimeS:o.timeS,investigation:null,fault:null});
 }else o=fromError(original,0);
 if(!Number.isSafeInteger(investigationsUsed)||investigationsUsed<0||investigationsUsed>=128)return reject('RESOURCE_LIMIT','Event investigation limit reached');
 const paths:Path[]=[];
 for(const n of [2,4] as const){
  if(cancelled()){paths.push(failed('CANCELLED','Cancelled before diagnostic path',0));break;}
  const p=refinedPath(f,dense.x0,s,uNm,dNm,n,cancelled);paths.push(p);
  if(p.status==='CANCELLED'||p.status==='FAULT'||p.status==='RESOURCE_LIMIT')break;
 }
 const all=[o,...paths],fatal=all.find(p=>p.status==='FAULT'||p.status==='CANCELLED'||p.status==='RESOURCE_LIMIT');
 const confirmedEvent=paths.length===2&&all.every(p=>p.status==='FOUND'&&p.contact?.sign===o.contact?.sign)&&Math.max(...all.map(p=>p.timeS!))-Math.min(...all.map(p=>p.timeS!))<=AGREEMENT;
 const confirmedNone=paths.length===2&&all.every(p=>p.status==='NO_EVENT')&&paths.every(p=>p.lower!==null&&p.lower>RESIDUAL);
 let disposition:InvestigationDisposition,detail:string|null=null;
 if(cancelled()||fatal?.status==='CANCELLED'){disposition='CANCELLED';detail='Event investigation cancelled';}
 else if(fatal?.status==='FAULT'){disposition='NUMERICAL_FAULT';detail=fatal.diagnostic??'Diagnostic arithmetic failure';}
 else if(fatal?.status==='RESOURCE_LIMIT'){disposition='RESOURCE_LIMIT';detail=fatal.diagnostic??'Diagnostic resource limit';}
 else if(confirmedEvent)disposition='EVENT_CONFIRMED';
 else if(confirmedNone)disposition='NO_EVENT_CONFIRMED';
 else {disposition='AMBIGUOUS';detail='Original and refined contact paths did not establish required agreement';}
 const reports:RefinementReport[]=paths.map((p,i)=>Object.freeze({substeps:i===0?2:4,status:p.status,found:p.status==='FOUND'?true:p.status==='NO_EVENT'?false:null,tEventS:p.timeS,sign:p.contact?.sign??null,minBoundaryDistanceRad:p.distance,agreement:p.status==='FOUND'&&o.status==='FOUND'?p.contact?.sign===o.contact?.sign&&Math.abs(p.timeS!-o.timeS!)<=AGREEMENT:p.status==='NO_EVENT'&&o.status==='NO_EVENT'?p.lower!==null&&p.lower>RESIDUAL:null,diagnostic:p.diagnostic}));
 const investigation:EventInvestigation=Object.freeze({trialStartS:s.startS,trialDtS:s.dtS,originalStatus:o.status,originalEventS:o.timeS,originalSign:o.contact?.sign??null,originalMinBoundaryDistanceRad:o.distance,originalDiagnostic:o.diagnostic,refinements:Object.freeze(reports),disposition,dispositionDiagnostic:detail,diagnosticAttempts:paths.reduce((sum,p)=>sum+p.attempts,0)});
 if(disposition==='EVENT_CONFIRMED'&&o.contact)return Object.freeze({contact:Object.freeze({...o.contact,qualityFlags:Object.freeze([...o.contact.qualityFlags,'REFINEMENT_CONFIRMED' as const])}),eventTimeS:o.timeS,investigation,fault:null});
 if(disposition==='NO_EVENT_CONFIRMED')return Object.freeze({contact:null,eventTimeS:null,investigation,fault:null});
 return reject(disposition==='AMBIGUOUS'?'EVENT_AMBIGUOUS':disposition==='EVENT_CONFIRMED'?'EVENT_AMBIGUOUS':disposition,detail??'Unresolved event investigation',investigation);
}
