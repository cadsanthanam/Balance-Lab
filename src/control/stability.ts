/** SSOT-02 §14: local spectra and independent exact dyadic certificates. */
import type {ComplexRoot,Gains,PlantDefinition,Result,StabilityReport,StabilityStatus} from '../core/contracts.js';
import {validatePlantDefinition,linearize} from '../physics/plant.js';
import {expm,coefficients,polynomialRoots} from './smallMatrix.js';
import type {Matrix} from './smallMatrix.js';
type D=readonly [bigint,number]; // integer times 2**exponent, reduced
class Budget{
  count=0;
  charge(...bits:number[]){if(++this.count>65536||bits.some(b=>b>8192))throw Error('Exact certificate budget exceeded');}
  bits(v:bigint){return v.toString(2).replace('-','').length;}
  reduce(n:bigint,e:number):D{
    if(n===0n)return [0n,0];
    while((n&1n)===0n){this.charge(this.bits(n));n>>=1n;e++;}
    return [n,e];
  }
  from(x:number):D{
    if(!Number.isFinite(x))throw Error('Nonfinite dyadic input');
    const v=new DataView(new ArrayBuffer(8));v.setFloat64(0,x);
    const raw=v.getBigUint64(0),exp=Number((raw>>52n)&2047n),frac=raw&((1n<<52n)-1n);
    const n=(exp===0?frac:frac+(1n<<52n))*(raw>>63n===0n?1n:-1n);
    return this.reduce(n,exp===0?-1074:exp-1075);
  }
  neg(x:D):D{this.charge(this.bits(x[0]));return [-x[0],x[1]];}
  add(a:D,b:D):D{
    const e=Math.min(a[1],b[1]),sa=a[1]-e,sb=b[1]-e;
    this.charge(this.bits(a[0])+sa,this.bits(b[0])+sb);
    const x=a[0]<<BigInt(sa);this.charge(this.bits(b[0])+sb);const y=b[0]<<BigInt(sb);
    this.charge(Math.max(this.bits(x),this.bits(y))+1);return this.reduce(x+y,e);
  }
  sub(a:D,b:D):D{return this.add(a,this.neg(b));}
  mul(a:D,b:D):D{this.charge(this.bits(a[0])+this.bits(b[0]));return this.reduce(a[0]*b[0],a[1]+b[1]);}
  poly(a:readonly D[],b:readonly D[]):D[]{
    const out=Array.from({length:a.length+b.length-1},():D=>[0n,0]);
    for(let i=0;i<a.length;i++)for(let j=0;j<b.length;j++)out[i+j]=this.add(out[i+j]!,this.mul(a[i]!,b[j]!));
    return out;
  }
  pow(a:readonly D[],n:number):D[]{let out:D[]=[[1n,0]];for(let j=0;j<n;j++)out=this.poly(out,a);return out;}
  exactChar(F:Matrix):D[]{
    const m=F.map(r=>r.map(v=>this.from(v)));
    const a=m[0]![0]!,b=m[0]![1]!,d=m[1]![0]!,e=m[1]![1]!;
    const minor=this.sub(this.mul(a,e),this.mul(b,d));
    if(F.length===2)return [minor,this.neg(this.add(a,e)),[1n,0]];
    const c=m[0]![2]!,f=m[1]![2]!,g=m[2]![0]!,h=m[2]![1]!,i=m[2]![2]!;
    const ei=this.sub(this.mul(e,i),this.mul(f,h)),di=this.sub(this.mul(d,i),this.mul(f,g)),dh=this.sub(this.mul(d,h),this.mul(e,g));
    const det=this.add(this.sub(this.mul(a,ei),this.mul(b,di)),this.mul(c,dh));
    const second=this.add(this.add(minor,this.sub(this.mul(a,i),this.mul(c,g))),ei);
    return [this.neg(det),second,this.neg(this.add(this.add(a,e),i)),[1n,0]];
  }
  transform(p:readonly D[],r:number,disk:boolean):D[]{
    const n=p.length-1,out=Array.from({length:n+1},():D=>[0n,0]);
    const R=this.from(r),one:D=[1n,0],minus:D=[-1n,0];
    for(let j=0;j<=n;j++){
      const term=disk?this.poly(this.pow([R,R],j),this.pow([one,minus],n-j)):this.pow([R,one],j);
      for(let k=0;k<term.length;k++)out[k]=this.add(out[k]!,this.mul(p[j]!,term[k]!));
    }return out;
  }
  hurwitz(q:D[],strict:boolean,requireDegree:number):boolean{
    while(q.length&&q[q.length-1]![0]===0n)q.pop();
    if(!q.length)throw Error('Zero transformed polynomial');
    const n=q.length-1;
    if(strict&&n!==requireDegree)return false;
    if(q[n]![0]<0n)q=q.map(v=>this.neg(v));
    if(q.slice(0,n).some(v=>strict?v[0]<=0n:v[0]<0n))return false;
    if(n!==3)return true;
    const diff=this.sub(this.mul(q[2]!,q[1]!),this.mul(q[3]!,q[0]!));
    return strict?diff[0]>0n:diff[0]>=0n;
  }
}
function classify(inner:boolean,outer:boolean):StabilityStatus{
  if(inner&&!outer)throw Error('Inconsistent exact certificate');
  return inner?'STABLE':outer?'BOUNDARY':'UNSTABLE';
}
export function exactContinuousLabel(c:readonly number[]):StabilityStatus{
  if((c.length!==2&&c.length!==3)||!c.every(Number.isFinite))throw Error('Invalid polynomial');
  const b=new Budget(),p=[...c].reverse().map(v=>b.from(v));p.push([1n,0]);
  return classify(b.hurwitz(b.transform(p,-1e-7,false),true,c.length),b.hurwitz(b.transform(p,1e-7,false),false,c.length));
}
function validMatrix(F:Matrix):boolean{return (F.length===2||F.length===3)&&F.every(r=>r.length===F.length&&r.every(Number.isFinite));}
export function exactSampledLabel(F:Matrix):StabilityStatus{
  if(!validMatrix(F))throw Error('Invalid sampled matrix');
  const b=new Budget(),p=b.exactChar(F);
  return classify(b.hurwitz(b.transform(p,1-1e-7,true),true,F.length),b.hurwitz(b.transform(p,1+1e-7,true),false,F.length));
}
export function exactClosedDisk(F:Matrix,radius:number):boolean{
  if(!validMatrix(F)||!Number.isFinite(radius)||radius<=0)throw Error('Invalid disk input');
  const b=new Budget();return b.hurwitz(b.transform(b.exactChar(F),radius,true),false,F.length);
}
const unavailable=(diagnostic:string)=>({status:'ANALYSIS_UNAVAILABLE' as const,roots:Object.freeze([] as ComplexRoot[]),diagnostic});
function checkCluster(roots:readonly ComplexRoot[],sampled:boolean):void{
  const edge=(z:ComplexRoot)=>sampled?Math.abs(Math.hypot(z.re,z.im)-1):Math.abs(z.re);
  for(let i=0;i<roots.length;i++)for(let j=i+1;j<roots.length;j++){
    const a=roots[i]!,b=roots[j]!;
    if(Math.hypot(a.re-b.re,a.im-b.im)<=1e-5&&Math.min(edge(a),edge(b))<=1e-5)throw Error('Boundary root cluster');
  }
}
function rootsOf(c:readonly number[]):readonly ComplexRoot[]{const r=polynomialRoots(c);if(!r.ok)throw Error(r.detail);return r.value;}
function coeff(F:Matrix):readonly number[]{const r=coefficients(F);if(!r.ok)throw Error(r.detail);return r.value;}
export function analyzeStability(plant:PlantDefinition,g:Gains,tsUs:number):Result<StabilityReport>{
  const p=validatePlantDefinition(plant);if(!p.ok)return p;
  if(!g||![g.kp,g.ki,g.kd].every(Number.isFinite)||g.kp<0||g.kp>80||g.ki<0||g.ki>120||g.kd<0||g.kd>20||![5000,10000,25000,50000].includes(tsUs))return {ok:false,code:'INVALID_CONFIGURATION',detail:'Invalid stability inputs',field:null};
  const {inertiaKgM2:I,gravityCoefficientNm:G,dampingNmSRad:b}=p.value,Ts=tsUs/1e6;
  let continuous:StabilityReport['continuous'],discrete:StabilityReport['discrete'];
  try{
    const c=[(b+g.kd)/I,(g.kp-G)/I,...(g.ki===0?[]:[g.ki/I])],roots=rootsOf(c);
    checkCluster(roots,false);const maxRealPerS=Math.max(...roots.map(z=>z.re));
    const status=classify(maxRealPerS< -1e-7,maxRealPerS<=1e-7);
    if(status!==exactContinuousLabel(c))throw Error('Continuous exact/approximate disagreement');
    continuous=Object.freeze({status,roots,maxRealPerS,diagnostic:null});
  }catch(e){continuous=Object.freeze({...unavailable(e instanceof Error?e.message:'Continuous failure'),maxRealPerS:null});}
  try{
    const {A,B}=linearize(p.value),E=expm([[A[0][0]*Ts,A[0][1]*Ts,B[0]*Ts],[A[1][0]*Ts,A[1][1]*Ts,B[1]*Ts],[0,0,0]]);
    if(!E.ok)throw Error(E.detail);
    const F=E.value.slice(0,2).map(r=>[r[0]!-r[2]!*g.kp,r[1]!-r[2]!*g.kd,...(g.ki===0?[]:[r[2]!*g.ki])]);
    if(g.ki!==0)F.push([-Ts,0,1]);
    const roots=Object.freeze(rootsOf(coeff(F.map((r,i)=>r.map((v,j)=>(v-(i===j?1:0))/Ts)))).map(z=>Object.freeze({re:1+Ts*z.re,im:Ts*z.im})));
    checkCluster(roots,true);const rho=Math.max(...roots.map(z=>Math.hypot(z.re,z.im)));
    const status=classify(rho<1-1e-7,rho<=1+1e-7);
    if(status!==exactSampledLabel(F))throw Error('Sampled exact/approximate disagreement');
    discrete=Object.freeze({status,roots,rho,diagnostic:null});
  }catch(e){discrete=Object.freeze({...unavailable(e instanceof Error?e.message:'Sampled failure'),rho:null});}
  return {ok:true,value:Object.freeze({continuous,discrete,diagnostic:continuous.diagnostic??discrete.diagnostic})};
}
