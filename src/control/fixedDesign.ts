/** BL02-R011: deterministic finite minimax candidate search. */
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
