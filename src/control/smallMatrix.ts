/** BL02-R008/R009, SSOT-02 §13.1–13.2. Fixed-order binary64 primitives. */
import type { Result } from '../core/contracts.js';
export type Matrix=readonly (readonly number[])[];
const fail=(detail:string):Result<never>=>({ok:false,code:'DESIGN_FAILURE',detail,field:null});
const ok=<T>(value:T):Result<T>=>({ok:true,value});
const allFinite=(a:Matrix)=>a.every(r=>r.every(Number.isFinite));
const square=(a:Matrix)=>Array.isArray(a)&&(a.length===2||a.length===3)&&Array.from(a).every(r=>Array.isArray(r)&&r.length===a.length&&Array.from(r).every(Number.isFinite));
const freeze=(a:Matrix):Matrix=>Object.freeze(a.map(r=>Object.freeze([...r])));
const identity=(n:number):number[][]=>Array.from({length:n},(_,i)=>Array.from({length:n},(_,j)=>i===j?1:0));
const norm=(a:Matrix)=>Math.max(...a.map(r=>r.reduce((s,x)=>s+Math.abs(x),0)));
function product(a:Matrix,b:Matrix):number[][]{
  return a.map(r=>r.map((_,j)=>r.reduce((s,x,k)=>s+x*b[k]![j]!,0)));
}
export function multiply(a:Matrix,b:Matrix):Result<Matrix>{
  if(!square(a)||!square(b)||a.length!==b.length)return fail('Invalid matrix dimensions or values');
  const c=product(a,b);return allFinite(c)?ok(freeze(c)):fail('Nonfinite matrix product');
}
export function expm(a:Matrix):Result<Matrix>{
  if(!square(a))return fail('Invalid exponential input');
  const N=norm(a),n=a.length;if(!Number.isFinite(N))return fail('Nonfinite matrix norm');
  if(N===0)return ok(freeze(identity(n)));
  const s=Math.max(0,Math.ceil(Math.log2(N/0.5)));
  if(!Number.isInteger(s)||s>32)return fail('Exponential scaling bound exceeded');
  const q=a.map(r=>r.map(v=>v/2**s));let T=identity(n),S=identity(n),small=0;
  for(let j=1;j<=80;j++){
    T=product(T,q).map(r=>r.map(v=>v/j));
    S=S.map((r,i)=>r.map((v,k)=>v+T[i]![k]!));
    if(!allFinite(T)||!allFinite(S)||!Number.isFinite(norm(T))||!Number.isFinite(norm(S)))return fail('Nonfinite exponential series');
    small=norm(T)<=2**(-54)*Math.max(1,norm(S))?small+1:0;
    if(small===2)break;
  }
  if(small!==2)return fail('Exponential series did not converge');
  for(let j=0;j<s;j++){S=product(S,S);if(!allFinite(S))return fail('Nonfinite exponential squaring');}
  return ok(freeze(S));
}
/** Monic characteristic coefficients in descending order, excluding the leading one. */
export function coefficients(H:Matrix):Result<readonly number[]>{
  if(!square(H))return fail('Invalid characteristic matrix');
  const a=H[0]![0]!,b=H[0]![1]!,d=H[1]![0]!,e=H[1]![1]!;
  let cfs:number[];
  if(H.length===2)cfs=[-(a+e),a*e-b*d];
  else{
    const c=H[0]![2]!,f=H[1]![2]!,g=H[2]![0]!,h=H[2]![1]!,i=H[2]![2]!;
    cfs=[-(a+e+i),(a*e-b*d)+(a*i-c*g)+(e*i-f*h),-(a*(e*i-f*h)-b*(d*i-f*g)+c*(d*h-e*g))];
  }
  return cfs.every(Number.isFinite)?ok(Object.freeze(cfs)):fail('Nonfinite characteristic coefficients');
}
export function solve(a:Matrix,rhs:readonly number[]):Result<readonly number[]>{
  if(!square(a)||rhs.length!==a.length||!Array.from(rhs).every(Number.isFinite))return fail('Invalid linear system');
  const n=a.length,m=a.map(r=>[...r]),b=[...rhs];
  for(let i=0;i<n;i++){
    const scale=Math.max(...m[i]!.map(Math.abs));
    if(scale===0||!Number.isFinite(scale))return fail('Zero or invalid row scale');
    m[i]=m[i]!.map(v=>v/scale);b[i]=b[i]!/scale;
  }
  if(!allFinite(m)||!b.every(Number.isFinite))return fail('Nonfinite scaled system');
  for(let k=0;k<n;k++){
    let p=k;for(let j=k+1;j<n;j++)if(Math.abs(m[j]![k]!)>Math.abs(m[p]![k]!))p=j;
    if(Math.abs(m[p]![k]!)<=1e-14)return fail('Singular or ill-conditioned scaled pivot');
    [m[k],m[p]]=[m[p]!,m[k]!];[b[k],b[p]]=[b[p]!,b[k]!];
    for(let i=k+1;i<n;i++){
      const f=m[i]![k]!/m[k]![k]!;
      for(let j=k;j<n;j++)m[i]![j]=m[i]![j]!-f*m[k]![j]!;
      b[i]=b[i]!-f*b[k]!;
      if(!allFinite(m)||!b.every(Number.isFinite))return fail('Nonfinite elimination');
    }
  }
  const x=Array<number>(n).fill(0);
  for(let i=n-1;i>=0;i--){let v=b[i]!;for(let j=i+1;j<n;j++)v-=m[i]![j]!*x[j]!;x[i]=v/m[i]![i]!;}
  if(!x.every(Number.isFinite))return fail('Nonfinite solution');
  const residual=Math.max(...a.map((r,i)=>Math.abs(r.reduce((s,v,j)=>s+v*x[j]!,0)-rhs[i]!)));
  if(!Number.isFinite(residual)||residual/Math.max(1,...rhs.map(Math.abs))>1e-10)return fail('Unscaled residual exceeded');
  return ok(Object.freeze(x));
}
