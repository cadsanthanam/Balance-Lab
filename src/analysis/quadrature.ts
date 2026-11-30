/** BL04 §10.1–10.2: original-basis overlap and deterministic GL4 integration. */
import type {Result,Segment,Window} from '../core/contracts.js';
const nodes=[-.8611363115940526,-.3399810435848563,.3399810435848563,.8611363115940526] as const;
const weights=[.34785484513745385,.6521451548625461,.6521451548625461,.34785484513745385] as const;
const fault=(detail:string):Result<never>=>({ok:false,code:'ANALYSIS_UNAVAILABLE',detail,field:null});
function finite(n:number):number{if(!Number.isFinite(n))throw RangeError('Nonfinite quadrature arithmetic');return n===0?0:n;}
export class NeumaierSum{
 private s=0;private c=0;
 add(x:number):void{
  finite(x);const t=finite(this.s+x),delta=Math.abs(this.s)>=Math.abs(x)?finite(finite(this.s-t)+x):finite(finite(x-t)+this.s);
  const c=finite(this.c+delta);this.s=t;this.c=c;
 }
 value():number{return finite(this.s+this.c);}
}
export type Overlap=Readonly<{leftS:number;rightS:number;qL:number;qR:number;trialDtS:number;durationS:number}>;
export function acceptedOverlap(s:Segment,w:Pick<Window,'startS'|'endS'>):Result<Overlap|null>{
 try{
  const {t0S,t1S,trialDtS,qEnd}=s,{startS,endS}=w;
  if(![t0S,t1S,trialDtS,qEnd,startS,endS].every(Number.isFinite)||t0S<0||t1S<=t0S||trialDtS<=0||qEnd<=0||qEnd>1||startS<0||endS<startS)return fault('Invalid overlap input');
  const leftS=Math.max(t0S,startS),rightS=Math.min(t1S,endS);
  if(rightS<=leftS)return {ok:true,value:null};
  const q=(t:number)=>t===t0S?0:t===t1S?qEnd:finite((t-t0S)/trialDtS);
  const qL=q(leftS),qR=q(rightS),durationS=finite(trialDtS*(qR-qL));
  if(qL<0||qR>qEnd||qR<=qL||durationS<=0||Math.abs(durationS-(rightS-leftS))>1e-9)return fault('Positive overlap cannot be represented on original trial basis');
  return {ok:true,value:Object.freeze({leftS,rightS,qL,qR,trialDtS,durationS})};
 }catch(e){return fault(e instanceof Error?e.message:'Overlap failure');}
}
export function gauss4(trialDtS:number,l:number,r:number,f:(q:number)=>number):Result<number>{
 try{
  if(![trialDtS,l,r].every(Number.isFinite)||trialDtS<=0||l<0||r>1||r<l)return fault('Invalid quadrature domain');
  if(l===r)return {ok:true,value:0};
  const half=finite((r-l)/2),mid=finite(l+half),sum=new NeumaierSum();let prev=l;
  for(let i=0;i<4;i++){
   const q=finite(mid+finite(half*nodes[i]!));
   if(q<=prev||q>=r)return fault('Positive overlap has collapsed quadrature nodes');
   prev=q;sum.add(finite(weights[i]!*finite(f(q))));
  }
  return {ok:true,value:finite(finite(trialDtS*half)*sum.value())};
 }catch(e){return fault(e instanceof Error?e.message:'Quadrature failure');}
}
export function nonnegative(value:number):Result<number>{
 if(!Number.isFinite(value)||value< -1e-12)return fault('Invalid nonnegative integral');
 return {ok:true,value:value<=0?0:value};
}
export function coveredFraction(numerator:number,duration:number,coverageProven:boolean):Result<number>{
 if(!coverageProven||!Number.isFinite(numerator)||!Number.isFinite(duration)||duration<=0)return fault('Fraction requires positive verified coverage');
 const v=numerator/duration;
 if(!Number.isFinite(v)||v< -1e-12||v>1+1e-12)return fault('Fraction exceeds verified domain');
 return {ok:true,value:v<=0?0:v>=1?1:v};
}
