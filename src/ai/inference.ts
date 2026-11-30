/** BL05 §12.1. No analytical gain design or runtime fitting. */
import type {Gains,Result} from '../core/contracts.js';
import {canonicalizeFeatures,momentFeatures} from './features.js';
import {isValidatedParameters} from './artifact.js';
import type {ValidatedParameters} from './artifact.js';
function finite(v:number):number{if(!Number.isFinite(v))throw Error('Nonfinite inference arithmetic');return v===0?0:v;}
const fail=(detail:string):Result<never>=>({ok:false,code:'ML_REJECTED',detail,field:null});
const triple=(v:readonly number[]):Gains=>Object.freeze({kp:finite(v[0]!),ki:finite(v[1]!),kd:finite(v[2]!)});
export function inferModel(model:ValidatedParameters,mp:unknown,h:unknown):Result<Gains>{
 if(!isValidatedParameters(model))return fail('Unvalidated parameter handle');
 const c=canonicalizeFeatures(mp,h);if(!c.ok)return c;
 try{
  const p=model.params;let a=c.value.pair.map((x,i)=>finite(finite(x-p.xMean[i]!)/p.xScale[i]!));
  for(const l of p.layers){
   const out:number[]=[];
   for(let j=0;j<l.bias.length;j++){
    let s=l.bias[j]!;
    for(let i=0;i<a.length;i++)s=finite(s+finite(a[i]!*l.weights[i]![j]!));
    out.push(finite(l.activation==='tanh'?Math.tanh(s):s));
   }
   a=out;
  }
  return {ok:true,value:triple(a.map((v,i)=>finite(p.yMean[i]!+finite(p.yScale[i]!*v))))};
 }catch(e){return fail(e instanceof Error?e.message:'Inference failed');}
}
/** Diagnostic coefficient arithmetic only. F090 wire format and trusted CI
 * capability are not yet adopted. No public gain source can use this result.
 */
export type RegressionCoefficients=Readonly<{weights:readonly (readonly number[])[];intercept:readonly number[]}>;
export function inferRegression(coefficients:RegressionCoefficients,mp:unknown,h:unknown):Result<Gains>{
 const m=momentFeatures(mp,h);if(!m.ok)return m;
 try{
  const {weights,intercept}=coefficients;
  if(!Array.isArray(weights)||weights.length!==2||!weights.every(r=>Array.isArray(r)&&r.length===3&&r.every(v=>typeof v==='number'&&Number.isFinite(v)))||
     !Array.isArray(intercept)||intercept.length!==3||!intercept.every(v=>typeof v==='number'&&Number.isFinite(v)))return fail('Invalid regression coefficient shape');
  return {ok:true,value:triple(intercept.map((b,j)=>finite(finite(b+finite(m.value[0]*weights[0]![j]!))+finite(m.value[1]*weights[1]![j]!))))};
 }catch(e){return fail(e instanceof Error?e.message:'Regression inference failed');}
}
