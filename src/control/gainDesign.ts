/** BL02-R007–R009: exact ZOH and deterministic coefficient matching. */
import type {Gains,PlantDefinition,Result,ComplexRoot} from '../core/contracts.js';
import {linearize,validatePlantDefinition} from '../physics/plant.js';
import {expm,coefficients,solve,polynomialRoots,rootDistance} from './smallMatrix.js';
import type {Matrix} from './smallMatrix.js';
const failure=(detail:string):Result<never>=>({ok:false,code:'DESIGN_FAILURE',detail,field:null});
const periods=[5000,10000,25000,50000];
export type Zoh=Readonly<{Ad:Matrix;B:readonly number[];Ts:number}>;
export function exactZoh(plant:PlantDefinition,tsUs:number):Result<Zoh>{
  const p=validatePlantDefinition(plant);if(!p.ok)return p;
  if(!periods.includes(tsUs))return failure('Unsupported sampling period');
  const Ts=tsUs/1e6,{A,B}=linearize(p.value);
  const e=expm([[A[0][0]*Ts,A[0][1]*Ts,B[0]*Ts],[A[1][0]*Ts,A[1][1]*Ts,B[1]*Ts],[0,0,0]]);
  if(!e.ok)return e;
  const M=e.value;
  if(M[2]![0]!==0||M[2]![1]!==0||M[2]![2]!==1)return failure('Invalid ZOH structural row');
  return {ok:true,value:Object.freeze({Ad:Object.freeze(M.slice(0,2).map(row=>Object.freeze(row.slice(0,2)))),B:Object.freeze([M[0]![2]!,M[1]![2]!]),Ts})};
}
export function sampledMatrix(z:Zoh,g:Gains):Matrix{
  const {Ad,B,Ts}=z;
  const rows=Ad.map((row,i)=>[row[0]!-B[i]!*g.kp,row[1]!-B[i]!*g.kd,...(g.ki===0?[]:[B[i]!*g.ki])]);
  if(g.ki!==0)rows.push([-Ts,0,1]);
  return Object.freeze(rows.map(r=>Object.freeze(r)));
}
export function sampledRoots(F:Matrix,Ts:number):Result<readonly ComplexRoot[]>{
  if(!(Ts>0&&Number.isFinite(Ts)))return failure('Invalid sample interval');
  const c=coefficients(F.map((r,i)=>r.map((v,j)=>(v-(i===j?1:0))/Ts)));if(!c.ok)return c;
  const roots=polynomialRoots(c.value);if(!roots.ok)return roots;
  const mapped=roots.value.map(z=>Object.freeze({re:1+Ts*z.re,im:Ts*z.im}));
  if(mapped.some(z=>!Number.isFinite(z.re)||!Number.isFinite(z.im)))return failure('Nonfinite sampled roots');
  return {ok:true,value:Object.freeze(mapped)};
}
export function continuousDesign(plant:PlantDefinition):Result<Gains>{
  const p=validatePlantDefinition(plant);if(!p.ok)return p;
  const I=p.value.inertiaKgM2,G=p.value.gravityCoefficientNm,b=p.value.dampingNmSRad;
  const g={kp:G+48.24*I,ki:43.2*I,kd:11.4*I-b};
  return {ok:true,value:Object.freeze(g)};
}
export type GainDesign=Readonly<{gains:Gains;inBounds:boolean;targetError:number}>;
export function discreteDesign(plant:PlantDefinition,tsUs:number,scale=1):Result<GainDesign>{
  if(![.75,1,1.25,1.5].includes(scale))return failure('Unsupported design scale');
  const z=exactZoh(plant,tsUs);if(!z.ok)return z;
  const {Ad,B,Ts}=z.value;
  const H0=[[ (Ad[0]![0]!-1)/Ts,Ad[0]![1]!/Ts,0],[Ad[1]![0]!/Ts,(Ad[1]![1]!-1)/Ts,0],[-1,0,0]];
  const V=[B[0]!/Ts,B[1]!/Ts,0],base=coefficients(H0);if(!base.ok)return base;
  const cols:number[][]=[];
  for(let j=0;j<3;j++){
    const c=coefficients(H0.map((r,i)=>r.map((v,k)=>v-(j===k?V[i]!:0))));if(!c.ok)return c;
    cols.push(c.value.map((v,i)=>v-base.value[i]!));
  }
  const a=-5.1*scale,b=Math.sqrt(9.99)*scale,w=Math.expm1(-1.2*scale*Ts)/Ts;
  const u=(Math.expm1(Ts*a)*Math.cos(Ts*b)-2*Math.sin(Ts*b/2)**2)/Ts,v=Math.exp(Ts*a)*Math.sin(Ts*b)/Ts;
  const mag=u*u+v*v,target=[-(w+2*u),mag+2*w*u,-w*mag];
  const k=solve([0,1,2].map(i=>cols.map(c=>c[i]!)),target.map((v,i)=>v-base.value[i]!));if(!k.ok)return k;
  const g=Object.freeze({kp:k.value[0]!,ki:-k.value[2]!,kd:k.value[1]!});
  const roots=sampledRoots(sampledMatrix(z.value,g),Ts);if(!roots.ok)return roots;
  const desired=[{re:Math.exp(-1.2*scale*Ts),im:0},{re:Math.exp(a*Ts)*Math.cos(b*Ts),im:Math.exp(a*Ts)*Math.sin(b*Ts)},{re:Math.exp(a*Ts)*Math.cos(b*Ts),im:-Math.exp(a*Ts)*Math.sin(b*Ts)}];
  const targetError=rootDistance(roots.value,desired);
  if(!Number.isFinite(targetError)||targetError>1e-8)return failure('Discrete target root residual exceeded');
  const inBounds=g.kp>=0&&g.kp<=80&&g.ki>=0&&g.ki<=120&&g.kd>=0&&g.kd<=20;
  return {ok:true,value:Object.freeze({gains:g,inBounds,targetError})};
}
