/** BL03 §13.2: exact rational square-free Sturm isolation for degree <=3. */
import type {Result,RootSet,RootEnclosure} from '../core/contracts.js';
type Q=readonly [bigint,bigint];
type Poly=Q[];
type IntPoly=bigint[];
type Interval={l:Q;r:Q;depth:number;refinements:number};
const ZERO:Q=[0n,1n];
const sign=(n:bigint):number=>n<0n?-1:n>0n?1:0;
const bits=(n:bigint):number=>(n<0n?-n:n).toString(2).length;
class Cancelled extends Error{}
class Exact {
 private operations=0;
 private intervals=0;
 constructor(private readonly cancelled:()=>boolean){}
 private charge(bound:number):void{
  if(bound>8192||this.operations>=65536)throw Error('Exact arithmetic budget exhausted');
  this.operations++;
  if((this.operations&127)===0&&this.cancelled())throw new Cancelled('Root calculation cancelled');
 }
 work():void{if(++this.intervals>512)throw Error('Root interval budget exhausted');if(this.cancelled())throw new Cancelled('Root calculation cancelled');}
 add(a:bigint,b:bigint):bigint{this.charge(Math.max(bits(a),bits(b))+1);return a+b;}
 sub(a:bigint,b:bigint):bigint{this.charge(Math.max(bits(a),bits(b))+1);return a-b;}
 mul(a:bigint,b:bigint):bigint{this.charge(bits(a)+bits(b));return a*b;}
 div(a:bigint,b:bigint):bigint{this.charge(bits(a));return a/b;}
 rem(a:bigint,b:bigint):bigint{this.charge(bits(a));return a%b;}
 shift(a:bigint,b:number):bigint{this.charge(bits(a)+Math.max(0,b));return b>=0?a<<BigInt(b):a>>BigInt(-b);}
 gcd(a:bigint,b:bigint):bigint{a=a<0n?-a:a;b=b<0n?-b:b;while(b!==0n){const r=this.rem(a,b);a=b;b=r;}return a;}
 q(n:bigint,d:bigint):Q{if(d===0n)throw Error('Zero rational denominator');if(n===0n)return ZERO;if(d<0n){n=-n;d=-d;}const g=this.gcd(n,d);return [this.div(n,g),this.div(d,g)];}
 from(x:number):Q{
  if(!Number.isFinite(x))throw Error('Nonfinite coefficient');
  if(x===0)return ZERO;
  const v=new DataView(new ArrayBuffer(8));v.setFloat64(0,x);
  const u=v.getBigUint64(0),e=Number((u>>52n)&2047n),m=(u&((1n<<52n)-1n))+(e===0?0n:1n<<52n);
  const p=e===0?-1074:e-1075,n=u>>63n===0n?m:-m;
  return p>=0?this.q(this.shift(n,p),1n):this.q(n,this.shift(1n,-p));
 }
 plus(a:Q,b:Q):Q{return this.q(this.add(this.mul(a[0],b[1]),this.mul(b[0],a[1])),this.mul(a[1],b[1]));}
 minus(a:Q,b:Q):Q{return this.plus(a,[-b[0],b[1]]);}
 times(a:Q,b:Q):Q{return this.q(this.mul(a[0],b[0]),this.mul(a[1],b[1]));}
 over(a:Q,b:Q):Q{return this.q(this.mul(a[0],b[1]),this.mul(a[1],b[0]));}
 cmp(a:Q,b:Q):number{return sign(this.sub(this.mul(a[0],b[1]),this.mul(b[0],a[1])));}
 mid(a:Q,b:Q):Q{return this.times(this.plus(a,b),[1n,2n]);}
 trim(p:Poly):Poly{while(p.length&&p[p.length-1]![0]===0n)p.pop();return p;}
 derivative(p:Poly):Poly{return p.slice(1).map((c,i)=>this.times(c,[BigInt(i+1),1n]));}
 normalize(p:Poly):Poly{if(!p.length)return p;const c=p[p.length-1]!,m:Q=[c[0]<0n?-c[0]:c[0],c[1]];return p.map(v=>this.over(v,m));}
 divide(a:Poly,b:Poly):{quot:Poly;rem:Poly}{
  if(!b.length)throw Error('Zero polynomial divisor');
  const r=[...a],quot=Array<Q>(Math.max(0,a.length-b.length+1)).fill(ZERO);
  while(r.length>=b.length){
   const k=r.length-b.length,f=this.over(r[r.length-1]!,b[b.length-1]!);quot[k]=f;
   for(let j=0;j<b.length;j++)r[j+k]=this.minus(r[j+k]!,this.times(f,b[j]!));
   this.trim(r);
  }return {quot:this.trim(quot),rem:r};
 }
 squareFree(p:Poly):Poly{
  let a=p,b=this.derivative(p);
  while(b.length){const r=this.divide(a,b).rem;a=b;b=this.normalize(r);}
  const d=this.divide(p,a);if(d.rem.length)throw Error('Nonzero square-free remainder');return this.normalize(d.quot);
 }
 integerize(p:Poly):IntPoly{
  let d=1n;for(const c of p)d=this.mul(this.div(d,this.gcd(d,c[1])),c[1]);
  return p.map(c=>this.mul(c[0],this.div(d,c[1])));
 }
 eval(p:IntPoly,x:Q):bigint{
  let h=p[p.length-1]??0n,d=1n;
  for(let j=p.length-2;j>=0;j--){d=this.mul(d,x[1]);h=this.add(this.mul(h,x[0]),this.mul(p[j]!,d));}
  return h;
 }
 side(p:IntPoly,x:Q,side:1|-1):number{
  let d=p,k=0;
  while(d.length){const s=sign(this.eval(d,x));if(s!==0)return side===-1&&k%2===1?-s:s;d=d.slice(1).map((v,i)=>this.mul(v,BigInt(i+1)));k++;}
  throw Error('Zero Sturm member');
 }
 sturm(p:Poly):IntPoly[]{
  const s=this.squareFree(p),seq=[s,this.derivative(s)];
  while(seq[seq.length-1]!.length){
   const r=this.divide(seq[seq.length-2]!,seq[seq.length-1]!).rem;
   if(!r.length)break;seq.push(this.normalize(r.map(c=>[-c[0],c[1]])));
  }
  return seq.filter(v=>v.length>0).map(v=>this.integerize(v));
 }
 variation(s:IntPoly[],x:Q,d:1|-1):number{
  let prev=0,v=0;for(const p of s){const a=this.side(p,x,d);if(prev&&a!==prev)v++;prev=a;}return v;
 }
 count(s:IntPoly[],l:Q,r:Q):number{
  if(this.cmp(l,r)>=0)return 0;
  const n=this.variation(s,l,1)-this.variation(s,r,-1);if(n<0||n>3)throw Error('Inconsistent Sturm count');return n;
 }
 nearest(x:Q):number{
  if(x[0]===0n)return 0;
  const negative=x[0]<0n,n=negative?-x[0]:x[0],d=x[1];
  let e=bits(n)-bits(d);
  if(e>=0?n<this.shift(d,e):this.shift(n,-e)<d)e--;
  const grid=Math.max(-1074,e-52),nn=grid<0?this.shift(n,-grid):n,dd=grid>0?this.shift(d,grid):d;
  let q=this.div(nn,dd);const r=this.rem(nn,dd),twice=this.mul(r,2n);
  if(twice>dd||(twice===dd&&(q&1n)===1n))q=this.add(q,1n);
  const v=Number(q)*2**grid;if(!Number.isFinite(v))throw Error('Unrepresentable root bound');return negative?-v:v;
 }
 outward(x:Q,upper:boolean):number{
  const v=this.nearest(x),c=this.cmp(this.from(v),x);return upper&&c<0?nextUp(v):!upper&&c>0?nextDown(v):v;
 }
}
// Eight bytes of realm-local scratch, used only by this synchronous, callback-free
// routine. Explicit big-endian words implement the identical binary64 bit step.
const adjacentBits=new DataView(new ArrayBuffer(8));
export function nextUp(x:number):number{
 if(x===Infinity||Number.isNaN(x))return x;if(x===0)return Number.MIN_VALUE;
 const v=adjacentBits;v.setFloat64(0,x,false);
 let hi=v.getUint32(0,false),lo=v.getUint32(4,false);
 if(x>0){lo=(lo+1)>>>0;if(lo===0)hi=(hi+1)>>>0;}
 else{if(lo===0)hi=(hi-1)>>>0;lo=(lo-1)>>>0;}
 v.setUint32(0,hi,false);v.setUint32(4,lo,false);return v.getFloat64(0,false);
}
export function nextDown(x:number):number{return -nextUp(-x);}
type Bounds=readonly [number,number];
function addBounds(a:Bounds,b:Bounds):Bounds{const l=a[0]+b[0],r=a[1]+b[1];if(!Number.isFinite(l)||!Number.isFinite(r))throw Error('Interval overflow');return [nextDown(l),nextUp(r)];}
function mulBounds(a:Bounds,b:Bounds):Bounds{const values=[a[0]*b[0],a[0]*b[1],a[1]*b[0],a[1]*b[1]];if(!values.every(Number.isFinite))throw Error('Interval overflow');return [nextDown(Math.min(...values)),nextUp(Math.max(...values))];}
/** Outward interval fast path; null is unknown, never an approximate sign. */
export function intervalSign(c:readonly number[],level:number,lo:number,hi:number,derivative=false):1|-1|null{
 try{
  const coeff:Bounds[]=derivative?c.slice(1).map((x,i)=>mulBounds([x,x],[i+1,i+1])):c.map((x,i)=>i===0?addBounds([x,x],[-level,-level]):[x,x]);
  let p:Bounds=[0,0];for(let j=coeff.length-1;j>=0;j--)p=addBounds(mulBounds(p,[lo,hi]),coeff[j]!);
  return p[0]>0?1:p[1]<0?-1:null;
 }catch{return null;}
}
export type RootOptions=Readonly<{lo?:number;hi?:number;level?:number;trialDtS?:number;timeToleranceS?:number;residualTolerance?:number;derivative?:boolean;cancelled?:()=>boolean}>;
function fault(code:'ANALYSIS_UNAVAILABLE'|'NUMERICAL_FAULT'|'CANCELLED',detail:string):Result<never>{return {ok:false,code,detail,field:null};}
const empty=(kind:'NONE'|'ALL'):Result<RootSet>=>({ok:true,value:Object.freeze({kind,roots:Object.freeze([])})});
export function exactPolynomialSign(c:readonly number[],level:number,q:number,derivative=false):number{
 // Strict outward enclosure is an exact sign certificate, not a rounded sign test.
 // An enclosure containing zero always falls through to the original rational proof.
 if(Array.isArray(c)&&c.length>=1&&c.length<=4&&c.every(Number.isFinite)&&Number.isFinite(level)&&Number.isFinite(q)&&q>=0&&q<=1){
  if(q===0){const x=derivative?(c[1]??0):c[0]!,y=derivative?0:level;return x<y?-1:x>y?1:0;}
  const certified=intervalSign(c,level,q,q,derivative);if(certified!==null)return certified;
 }
 const b=new Exact(()=>false);let p=c.map(v=>b.from(v));
 if(derivative)p=b.derivative(p);else p[0]=b.minus(p[0]??ZERO,b.from(level));
 return sign(b.eval(b.integerize(b.trim(p)),b.from(q)));
}
// Proof handles are local to this module, never serialized with public root records.
type Proof={b:Exact;p:Poly;ip:IntPoly;sturm:IntPoly[];i:Interval;lo:number;hi:number;coeff:readonly number[];dt:number;timeTolerance:number;residualTolerance:number};
const proofs=new WeakMap<RootEnclosure,Proof>();
/** Compare a certified root's exact affine time to an exact binary64 end minus dwell.
 * -1 means root strictly earlier, 0 equality, 1 later, null unresolved.
 */
export function compareRootToDwell(root:RootEnclosure,t0:number,dt:number,end:number,dwell:number):number|null{
 const h=proofs.get(root);if(!h)return null;
 try{
  const {b,i,ip,sturm}=h,q=b.over(b.minus(b.minus(b.from(end),b.from(dwell)),b.from(t0)),b.from(dt));
  if(b.cmp(i.r,q)<0)return -1;if(b.cmp(i.l,q)>0)return 1;
  if(b.eval(ip,q)===0n)return 0;
  return b.count(sturm,i.l,q)===1?-1:1;
 }catch{return null;}
}
export function compareStoredToDwell(start:number,end:number,dwell:number):number|null{
 try{const b=new Exact(()=>false);return b.cmp(b.from(start),b.minus(b.from(end),b.from(dwell)));}catch{return null;}
}
function commonProof(b:Exact,x:Proof,y:Proof):boolean{
 const l=b.cmp(x.i.l,y.i.l)>=0?x.i.l:y.i.l,r=b.cmp(x.i.r,y.i.r)<=0?x.i.r:y.i.r;
 if(b.cmp(l,r)>0)return false;
 let p=x.p,q=y.p;while(q.length){const rem=b.divide(p,q).rem;p=q;q=b.normalize(rem);}
 if(p.length<2)return false;
 const ip=b.integerize(p);
 return b.eval(ip,l)===0n||b.eval(ip,r)===0n||b.count(b.sturm(p),l,r)===1;
}
/** Establish equality only by a common exact root in the intersection of unique enclosures. */
export function sameCertifiedRoot(a:RootEnclosure,d:RootEnclosure):boolean{
 if(a===d)return true;
 const x=proofs.get(a),y=proofs.get(d);if(!x||!y)return false;
 try{return commonProof(x.b,x,y);}catch{return false;}
}
export type RootGroup=Readonly<{root:RootEnclosure;owners:readonly number[]}>;
/** One shared, separately bounded exact session for a single segment/window partition.
 * Refines existing certificates, counts cross-polynomial work and never restarts isolation.
 */
export class RootPartitionProof{
 private readonly b:Exact;
 private comparisons=0;
 private readonly signCache=new Map<string,IntPoly>();
 constructor(private readonly cancelled:()=>boolean=()=>false){this.b=new Exact(cancelled);}
 private handle(r:RootEnclosure):Proof{const h=proofs.get(r);if(!h)throw Error('Missing retained root certificate');return h;}
 private refine(r:RootEnclosure):RootEnclosure|null{
  const h=this.handle(r),{i,ip,sturm}=h,b=this.b;
  if(r.exact||b.cmp(i.l,i.r)===0)return null;
  if(i.refinements>=80)throw Error('Shared root refinement budget exhausted');
  b.work();i.refinements++;
  const m=b.mid(i.l,i.r);
  if(b.eval(ip,m)===0n)i.l=i.r=m;
  else{
   const left=b.count(sturm,i.l,m),right=b.count(sturm,m,i.r);
   if(left+right!==1)throw Error('Cross-polynomial root count mismatch');
   if(left)i.r=m;else i.l=m;
  }
  let loQ=Math.max(h.lo,b.outward(i.l,false)),hiQ=Math.min(h.hi,b.outward(i.r,true));
  const representativeQ=b.nearest(b.mid(i.l,i.r)),q=b.from(representativeQ);
  const exact=b.cmp(q,i.l)>=0&&b.cmp(q,i.r)<=0&&b.eval(ip,q)===0n;
  if(exact)loQ=hiQ=representativeQ;
  let residual=0;for(let j=h.coeff.length-1;j>=0;j--)residual=residual*representativeQ+h.coeff[j]!;
  if(representativeQ<loQ||representativeQ>hiQ||(hiQ-loQ)*h.dt>h.timeTolerance||!Number.isFinite(residual)||Math.abs(residual)>h.residualTolerance)throw Error('Refined root misses original tolerances');
  const result=Object.freeze({loQ,hiQ,representativeQ,exact});proofs.set(result,h);return result;
 }
 private compare(a:RootEnclosure,d:RootEnclosure):{a:RootEnclosure;d:RootEnclosure;order:-1|0|1}{
  if(++this.comparisons>66)throw Error('Root pair comparison budget exhausted');
  if(this.cancelled())throw Error('Root partition cancelled');
  if(a.hiQ<d.loQ)return {a,d,order:-1};
  if(d.hiQ<a.loQ)return {a,d,order:1};
  if(a===d||commonProof(this.b,this.handle(a),this.handle(d)))return {a,d,order:0};
  for(;;){
   const ar=this.refine(a),dr=this.refine(d);a=ar??a;d=dr??d;
   if(a.hiQ<d.loQ)return {a,d,order:-1};
   if(d.hiQ<a.loQ)return {a,d,order:1};
   if(!ar&&!dr)throw Error('Distinct roots have inseparable outward enclosures');
  }
 }
 order(input:readonly RootGroup[],lo:number,hi:number):readonly RootGroup[]{
  if(input.length>12)throw Error('Band root count exceeds degree ceiling');
  const out:RootGroup[]=[];
  for(const entry of input){
   let root=entry.root;
   while(root.loQ<=lo||root.hiQ>=hi){
    const refined=this.refine(root);if(!refined)throw Error('Interior root inseparable from accepted boundary');root=refined;
   }
   let placed=false;
   for(let j=out.length-1;j>=0;j--){
    const prior=out[j]!,pair=this.compare(prior.root,root);root=pair.d;
    out[j]={root:pair.a,owners:prior.owners};
    if(pair.order===0){out[j]={root:pair.a,owners:Object.freeze([...new Set([...prior.owners,...entry.owners])])};placed=true;break;}
    if(pair.order<0){out.splice(j+1,0,{root,owners:entry.owners});placed=true;break;}
   }
   if(!placed)out.unshift({root,owners:entry.owners});
  }
  for(let j=1;j<out.length;j++)if(out[j-1]!.root.hiQ>=out[j]!.root.loQ)throw Error('Final root ordering not strictly separated');
  return Object.freeze(out.map(x=>Object.freeze(x)));
 }
 sign(c:readonly number[],level:number,lo:number,hi=lo):number{
  if(this.cancelled())throw Error('Root partition cancelled');
  const fast=intervalSign(c,level,lo,hi);if(fast!==null)return fast;
  const b=this.b,key=JSON.stringify([c,level]);let p=this.signCache.get(key);
  if(!p){
   if(this.signCache.size>=4)throw Error('Partition constraint capacity exceeded');
   const poly=c.map(x=>b.from(x));poly[0]=b.minus(poly[0]??ZERO,b.from(level));p=b.integerize(b.trim(poly));this.signCache.set(key,p);
  }
  const l=b.from(lo),r=b.from(hi);
  if(b.cmp(l,r)>0)throw Error('Invalid sign domain');
  return sign(b.eval(p,b.mid(l,r)));
 }
}
export function realRoots(c:readonly number[],options:RootOptions={}):Result<RootSet>{
 const {lo=0,hi=1,level=0,trialDtS=1,timeToleranceS=1e-10,residualTolerance=1e-9,derivative=false,cancelled=()=>false}=options;
 if(!Array.isArray(c)||c.length<1||c.length>4||!Array.from(c).every(Number.isFinite)||![lo,hi,level,trialDtS,timeToleranceS,residualTolerance].every(Number.isFinite)||lo<0||hi>1||lo>hi||trialDtS<=0||timeToleranceS<=0||residualTolerance<=0||(derivative&&level!==0))return fault('NUMERICAL_FAULT','Invalid polynomial root inputs');
 if(cancelled())return fault('CANCELLED','Root calculation cancelled');
 if(intervalSign(c,level,lo,hi,derivative)!==null)return empty('NONE');
 try{
 const b=new Exact(cancelled);let p=c.map(v=>b.from(v));
 if(derivative)p=b.derivative(p);else p[0]=b.minus(p[0]!,b.from(level));b.trim(p);
 if(!p.length)return empty('ALL');if(p.length===1)return empty('NONE');
 const L=b.from(lo),R=b.from(hi),ip=b.integerize(p),sturm=b.sturm(p),certs:Interval[]=[];
 const at=(x:Q)=>b.eval(ip,x)===0n;
 const singleton=(x:Q,depth:number):Interval=>({l:x,r:x,depth,refinements:0});
 if(p.length===2){
  const x=b.over([-p[0]![0],p[0]![1]],p[1]!);
  if(b.cmp(x,L)>=0&&b.cmp(x,R)<=0)certs.push(singleton(x,0));
 }else{
  if(at(L))certs.push(singleton(L,0));
  if(lo!==hi&&at(R))certs.push(singleton(R,0));
  const stack=[{l:L,r:R,depth:0,refinements:0,n:b.count(sturm,L,R)}];
  while(stack.length){
   const i=stack.pop()!;b.work();if(!i.n)continue;
   if(i.n===1&&!at(i.l)&&!at(i.r)){certs.push(i);continue;}
   if(i.depth>=80)throw Error('Root isolation depth exceeded');
   const m=b.mid(i.l,i.r),root=at(m),left=b.count(sturm,i.l,m),right=b.count(sturm,m,i.r);
   if(left+right+Number(root)!==i.n)throw Error('Root split count disagreement');
   if(root)certs.push(singleton(m,i.depth+1));
   if(right)stack.push({l:m,r:i.r,depth:i.depth+1,refinements:0,n:right});
   if(left)stack.push({l:i.l,r:m,depth:i.depth+1,refinements:0,n:left});
  }
 }
 certs.sort((a,d)=>b.cmp(a.l,d.l)||b.cmp(a.r,d.r));
 if(certs.length>p.length-1)throw Error('Distinct root count exceeded');
 const refine=(i:Interval):boolean=>{
  if(b.cmp(i.l,i.r)===0)return false;
  if(i.refinements>=80)throw Error('Root refinement budget exceeded');b.work();i.refinements++;
  const m=b.mid(i.l,i.r);
  if(at(m)){i.l=m;i.r=m;return true;}
  const left=b.count(sturm,i.l,m),right=b.count(sturm,m,i.r);
  if(left+right!==1)throw Error('Isolated root count disagreement');
  if(left)i.r=m;else i.l=m;return true;
 };
 const publish=(i:Interval):RootEnclosure=>{
  let lower=Math.max(lo,b.outward(i.l,false)),upper=Math.min(hi,b.outward(i.r,true));
  const q=b.nearest(b.mid(i.l,i.r)),qr=b.from(q);
  const exact=b.cmp(qr,i.l)>=0&&b.cmp(qr,i.r)<=0&&at(qr);
  if(exact)lower=upper=q;
  return Object.freeze({loQ:lower,hiQ:upper,representativeQ:q,exact});
 };
 const good=(r:RootEnclosure):boolean=>{
  if(r.representativeQ<r.loQ||r.representativeQ>r.hiQ||(r.hiQ-r.loQ)*trialDtS>timeToleranceS)return false;
  const coeff=derivative?c.slice(1).map((v,j)=>v*(j+1)):[...c];if(!derivative)coeff[0]=coeff[0]!-level;
  let residual=0;for(let j=coeff.length-1;j>=0;j--)residual=residual*r.representativeQ+coeff[j]!;
  return Number.isFinite(residual)&&Math.abs(residual)<=residualTolerance;
 };
 const out:RootEnclosure[]=[];
 for(const i of certs){let r=publish(i);while(!good(r)){if(!refine(i))throw Error('Exact rational root cannot satisfy published tolerances');r=publish(i);}out.push(r);}
 for(let j=1;j<out.length;j++)while(out[j-1]!.hiQ>=out[j]!.loQ){
  const changed1=refine(certs[j-1]!),changed2=refine(certs[j]!);if(!changed1&&!changed2)throw Error('Distinct roots have inseparable binary64 enclosures');
  out[j-1]=publish(certs[j-1]!);out[j]=publish(certs[j]!);
  if(!good(out[j-1]!)||!good(out[j]!))throw Error('Root refinement failed published tolerance');
 }
 const shifted=derivative?c.slice(1).map((v,j)=>v*(j+1)):[...c];if(!derivative)shifted[0]=shifted[0]!-level;
 for(let j=0;j<out.length;j++)proofs.set(out[j]!,{b,p,ip,sturm,i:certs[j]!,lo,hi,coeff:shifted,dt:trialDtS,timeTolerance:timeToleranceS,residualTolerance});
 return out.length?{ok:true,value:Object.freeze({kind:'FINITE',roots:Object.freeze(out)})}:empty('NONE');
 }catch(e){return fault(e instanceof Cancelled?'CANCELLED':'ANALYSIS_UNAVAILABLE',e instanceof Error?e.message:'Exact root proof failed');}
}
