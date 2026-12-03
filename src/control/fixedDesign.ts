/** BL02-R011: deterministic finite minimax candidate search. */
import {parseStrictJson,MODEL_JSON_LIMITS} from '../core/strictJson.js';
import {sha256,isSha256} from '../core/sha256.js';
import type {Gains,Result} from '../core/contracts.js';
import {createPlant} from '../physics/plant.js';
import {discreteDesign,exactZoh,sampledMatrix} from './gainDesign.js';
import {analyzeStability,exactClosedDisk} from './stability.js';
export const PERIODS=Object.freeze([5000,10000,25000,50000] as const);
export type Candidate=Readonly<{designMpKg:number;designHM:number;designScale:number;gains:Gains;objective:number|null;status:'ELIGIBLE'|'INELIGIBLE_BOUNDS'|'INELIGIBLE_MARGIN'}>;
export type FixedRow=Readonly<{tsUs:number;designMpKg:number;designHM:number;designScale:number;gains:Gains;objective:number;eligibleCount:number;candidates:readonly Candidate[]}>;
export type ValidatedFixedDesign=Readonly<{rawSha256:string;targetId:'BL.GAIN.ZOH_PP.1';targetVersion:'1.0.0';rows:readonly FixedRow[]}>;
const fail=(detail:string):Result<never>=>({ok:false,code:'DESIGN_FAILURE',detail,field:null});
export function quantizedScore(x:number):number{
 if(!Number.isFinite(x)||x<0||!Number.isSafeInteger(Math.floor(x*1e12)))throw Error('Invalid minimax score');
 const y=x*1e12,f=Math.floor(y),r=y-f;return r<.5?f:r>.5?f+1:f%2===0?f:f+1;
}
const plant=(mpKg:number,hM:number)=>createPlant({modelId:'BL.PENDULUM.FIXED_PIVOT.1',modelVersion:'1.0.0',mpKg,hM});
export function searchFixedPeriod(tsUs:number):Result<FixedRow>{
 if(!PERIODS.some(v=>v===tsUs))return fail('Unsupported fixed design period');
 const candidates:Candidate[]=[];let best:Candidate|null=null,eligibleCount=0;
 const margin=Math.exp(-.5*tsUs/1e6);
 try{
 for(const designMpKg of [.2,.4,.6,.8])for(const designHM of [.45,.6])for(const designScale of [.75,1,1.25,1.5]){
  const p=plant(designMpKg,designHM);if(!p.ok)return p;
  const d=discreteDesign(p.value,tsUs,designScale);if(!d.ok)return d;
  const gains=d.value.gains,context={designMpKg,designHM,designScale,gains};
  if(!d.value.inBounds){candidates.push(Object.freeze({...context,objective:null,status:'INELIGIBLE_BOUNDS'}));continue;}
  let objective=0,eligible=true;
  for(const mp of [0,.2,.4,.6,.8])for(const h of [.3,.45,.6]){
   const actual=plant(mp,h);if(!actual.ok)return actual;
   const z=exactZoh(actual.value,tsUs);if(!z.ok)return z;
   const report=analyzeStability(actual.value,gains,tsUs);if(!report.ok)return report;
   const rho=report.value.discrete.rho;
   if(rho===null||report.value.continuous.status==='ANALYSIS_UNAVAILABLE')return fail('Unavailable design spectrum: '+JSON.stringify({tsUs,designMpKg,designHM,designScale,mp,h}));
   const closed=exactClosedDisk(sampledMatrix(z.value,gains),margin);
   if(closed!==(rho<=margin))return fail('Exact decay-margin disagreement');
   objective=Math.max(objective,rho);eligible=eligible&&closed;
  }
  const item:Candidate=Object.freeze({...context,objective,status:eligible?'ELIGIBLE':'INELIGIBLE_MARGIN'});
  candidates.push(item);
  if(eligible){eligibleCount++;if(best===null||quantizedScore(objective)<quantizedScore(best.objective!))best=item;}
 }
 if(best===null||best.objective===null)return fail('No eligible minimax candidate');
 return {ok:true,value:Object.freeze({tsUs,designMpKg:best.designMpKg,designHM:best.designHM,designScale:best.designScale,gains:best.gains,objective:best.objective,eligibleCount,candidates:Object.freeze(candidates)})};
 }catch(e){return fail(e instanceof Error?e.message:'Minimax numerical failure');}
}
export function generateFixedRows():Result<readonly FixedRow[]>{
 const rows:FixedRow[]=[];for(const period of PERIODS){const r=searchFixedPeriod(period);if(!r.ok)return r;rows.push(r.value);}
 return {ok:true,value:Object.freeze(rows)};
}

/** Immutable independently generated design bytes, frozen before nonlinear evaluation. */
export const FIXED_ARTIFACT_SHA256='57ffd40c9a9224906d96a698e9e3fa2e57d30330f2dce411c891444bbc0d3a05';
const admitted=new WeakSet<ValidatedFixedDesign>();
export function isValidatedFixedDesign(v:unknown):v is ValidatedFixedDesign{return typeof v==='object'&&v!==null&&admitted.has(v as ValidatedFixedDesign);}
function exactKeys(v:unknown,keys:string):asserts v is Record<string,unknown>{
 if(!v||typeof v!=='object'||Array.isArray(v)||Object.keys(v).sort().join(' ')!==keys.split(' ').sort().join(' '))throw Error('Unexpected fixed artifact fields');
}
function assert(v:unknown,detail:string):asserts v{if(!v)throw Error(detail);}
function checkedGains(v:unknown):Gains{
 exactKeys(v,'kp ki kd');const {kp,ki,kd}=v;
 assert(typeof kp==='number'&&typeof ki==='number'&&typeof kd==='number'&&[kp,ki,kd].every(Number.isFinite),'Nonfinite candidate gains');
 return Object.freeze({kp,ki,kd});
}
const bounded=(g:Gains)=>g.kp>=0&&g.kp<=80&&g.ki>=0&&g.ki<=120&&g.kd>=0&&g.kd<=20;
const identical=(a:Gains,b:Gains)=>a.kp===b.kp&&a.ki===b.ki&&a.kd===b.kd;
/** No search at runtime. Digest must match the build-pinned immutable bytes. */
export function validateFixedDesign(bytes:Uint8Array,expectedSha256:string=FIXED_ARTIFACT_SHA256):Result<ValidatedFixedDesign>{
 try{
  assert(bytes instanceof Uint8Array&&bytes.length<=MODEL_JSON_LIMITS.maxBytes,'Fixed artifact byte limit');
  assert(isSha256(expectedSha256)&&expectedSha256===FIXED_ARTIFACT_SHA256&&sha256(bytes)===expectedSha256,'Fixed design digest mismatch');
  const parsed=parseStrictJson(bytes,MODEL_JSON_LIMITS);if(!parsed.ok)return parsed;
  const a=parsed.value;exactKeys(a,'schemaId schemaVersion targetId targetVersion sourceId designGenerator rows');
  assert(a.schemaId==='BL.FIXED_MINIMAX.1'&&a.schemaVersion==='1.0.0'&&a.targetId==='BL.GAIN.ZOH_PP.1'&&a.targetVersion==='1.0.0'&&a.sourceId==='BL.GAIN.FIXED_MINIMAX.1','Fixed artifact identity mismatch');
  exactKeys(a.designGenerator,'algorithm python numpy scipy controlSha256 physicsSha256 lockSha256');
  const d=a.designGenerator;assert(d.algorithm==='SciPy cont2discrete/place_poles/eigvals'&&d.python==='3.13.5'&&d.numpy==='2.3.5'&&d.scipy==='1.17.0'&&[d.controlSha256,d.physicsSha256,d.lockSha256].every(isSha256),'Independent generator provenance mismatch');
  assert(Array.isArray(a.rows)&&a.rows.length===4,'Expected four fixed rows');
  const rows:FixedRow[]=[];
  for(const [i,r] of a.rows.entries()){
   exactKeys(r,'tsUs designMpKg designHM designScale gains objective eligibleCount candidates');
   const tsUs=PERIODS[i]!;assert(r.tsUs===tsUs&&Array.isArray(r.candidates)&&r.candidates.length===32,'Fixed period/candidate count mismatch');
   const candidates:Candidate[]=[];let best:Candidate|null=null,count=0;
   for(const [j,c] of r.candidates.entries()){
    exactKeys(c,'designMpKg designHM designScale gains objective status');
    const designMpKg=[.2,.4,.6,.8][Math.floor(j/8)]!,designHM=[.45,.6][Math.floor(j/4)%2]!,designScale=[.75,1,1.25,1.5][j%4]!;
    assert(c.designMpKg===designMpKg&&c.designHM===designHM&&c.designScale===designScale,'Candidate order mismatch');
    const gains=checkedGains(c.gains),objective=c.objective,status=c.status;
    if(!bounded(gains))assert(objective===null&&status==='INELIGIBLE_BOUNDS','Bounds status mismatch');
    else assert(typeof objective==='number'&&Number.isFinite(objective)&&objective>=0&&status===(objective<=Math.exp(-.5*tsUs/1e6)?'ELIGIBLE':'INELIGIBLE_MARGIN'),'Margin status mismatch');
    const item:Candidate=Object.freeze({designMpKg,designHM,designScale,gains,objective:objective as number|null,status:status as Candidate['status']});candidates.push(item);
    if(item.status==='ELIGIBLE'){count++;if(!best||quantizedScore(item.objective!)<quantizedScore(best.objective!))best=item;}
   }
   assert(best&&best.objective!==null&&r.eligibleCount===count&&r.designMpKg===best.designMpKg&&r.designHM===best.designHM&&r.designScale===best.designScale&&r.objective===best.objective&&identical(checkedGains(r.gains),best.gains),'Selected design does not match exact eligibility/quantized winner');
   rows.push(Object.freeze({tsUs,designMpKg:best.designMpKg,designHM:best.designHM,designScale:best.designScale,gains:best.gains,objective:best.objective,eligibleCount:count,candidates:Object.freeze(candidates)}));
  }
  const value:ValidatedFixedDesign=Object.freeze({rawSha256:expectedSha256,targetId:'BL.GAIN.ZOH_PP.1',targetVersion:'1.0.0',rows:Object.freeze(rows)});admitted.add(value);return {ok:true,value};
 }catch(e){return fail(e instanceof Error?e.message:'Invalid fixed artifact');}
}
