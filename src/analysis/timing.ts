/** BL04 §9.3, §17.1: certified closed-band partition and sustained suffix. */
import type {Result,RootEnclosure,Segment,State,TimingOutcome,Window} from '../core/contracts.js';
import type {DenseTrial,Cubic} from '../runtime/dense.js';
import {denseFromSegment,evaluateDense} from '../runtime/dense.js';
import {realRoots,exactPolynomialSign,intervalSign,sameCertifiedRoot,compareRootToDwell,compareStoredToDwell,nextDown,nextUp} from '../runtime/roots.js';
import {ANGLE_BAND_RAD,RATE_BAND_RAD_S,DWELL_S} from './windows.js';
import {acceptedOverlap,NeumaierSum} from './quadrature.js';
import type {Overlap} from './quadrature.js';
const ok=<T>(value:T):Result<T>=>({ok:true,value});
const fail=(detail:string):Result<never>=>({ok:false,code:'ANALYSIS_UNAVAILABLE',detail,field:null});
const get=<T>(r:Result<T>):T=>{if(!r.ok)throw Error(r.detail);return r.value;};
export type Cut=Readonly<{q:number;lo:number;hi:number;root:RootEnclosure|null;boundaryS:number|null}>;
type Constraint={c:Cubic;level:number;direction:1|-1};
export type BandCell=Readonly<{left:Cut;right:Cut;inside:boolean}>;
export type BandPartition=Readonly<{cells:readonly BandCell[];points:readonly boolean[];cuts:readonly Cut[];insideDurationS:number;uncertaintyS:number}>;
export function inBand(x:State):boolean{return Math.abs(x[0])<=ANGLE_BAND_RAD&&Math.abs(x[1])<=RATE_BAND_RAD_S;}
export function rootTolerance(c:readonly number[],level:number):number{return 1e-10*Math.max(1,Math.abs(c[0]!-level),...c.slice(1).map(Math.abs));}
export function bandPartition(d:DenseTrial,o:Overlap,cancelled:()=>boolean=()=>false):Result<BandPartition>{
 try{
  const constraints:Constraint[]=[{c:d.theta,level:ANGLE_BAND_RAD,direction:1},{c:d.theta,level:-ANGLE_BAND_RAD,direction:-1},{c:d.omega,level:RATE_BAND_RAD_S,direction:1},{c:d.omega,level:-RATE_BAND_RAD_S,direction:-1}];
  const start:Cut={q:o.qL,lo:o.qL,hi:o.qL,root:null,boundaryS:o.leftS},end:Cut={q:o.qR,lo:o.qR,hi:o.qR,root:null,boundaryS:o.rightS};
  const cuts:{cut:Cut;owners:Set<number>}[]=[{cut:start,owners:new Set()},{cut:end,owners:new Set()}];
  const equal=new Set<number>();const tol=Math.min(1e-9,nextDown(nextDown(d.trialDtS)*nextDown(o.qR-o.qL)*2**-35));
  if(!(tol>0))return fail('Band uncertainty allocation unrepresentable');
  for(const [j,c] of constraints.entries()){
   const r=get(realRoots(c.c,{lo:o.qL,hi:o.qR,level:c.level,trialDtS:d.trialDtS,timeToleranceS:tol,residualTolerance:rootTolerance(c.c,c.level),cancelled}));
   if(r.kind==='ALL'){equal.add(j);continue;}
   for(const root of r.roots){
    if(root.exact&&(root.representativeQ===o.qL||root.representativeQ===o.qR)){cuts[root.representativeQ===o.qL?0:1]!.owners.add(j);continue;}
    cuts.push({cut:{q:root.representativeQ,lo:root.loQ,hi:root.hiQ,root,boundaryS:null},owners:new Set([j])});
   }
  }
  cuts.sort((a,b)=>a.cut.lo-b.cut.lo||a.cut.hi-b.cut.hi);
  const merged:typeof cuts=[];
  for(const item of cuts){
   const prior=merged[merged.length-1];
   if(prior&&prior.cut.hi>=item.cut.lo){
    if(!prior.cut.root||!item.cut.root||!sameCertifiedRoot(prior.cut.root,item.cut.root))return fail('Overlapping roots or physical boundary not proven identical');
    for(const j of item.owners)prior.owners.add(j);
    // Keep union bounds; common-root identity is established independently.
    prior.cut={...prior.cut,lo:Math.min(prior.cut.lo,item.cut.lo),hi:Math.max(prior.cut.hi,item.cut.hi)};
   }else merged.push(item);
  }
  const points:boolean[]=[],cells:BandCell[]=[];const duration=new NeumaierSum();let uncertainty=0;
  const satisfied=(j:number,q:number):boolean=>{
   if(equal.has(j))return true;const c=constraints[j]!;
   const v=intervalSign(c.c,c.level,q,q)??exactPolynomialSign(c.c,c.level,q);
   return v*c.direction<=0;
  };
  for(const item of merged){
   if(cancelled())return fail('Band analysis cancelled');
   const cut=item.cut;let inside=true;
   if(cut.boundaryS!==null){
    const x=get(evaluateDense(d,cut.q));inside=inBand(x);
    // Stored endpoint and one-sided polynomial sign must agree for every inequality.
    for(const [j,c] of constraints.entries()){
     const component=j<2?x[0]:x[1],actual=(component<c.level?-1:component>c.level?1:0)*c.direction;
     const polynomial=(intervalSign(c.c,c.level,cut.q,cut.q)??exactPolynomialSign(c.c,c.level,cut.q))*c.direction;
     if((actual<=0)!==(polynomial<=0))return fail('Stored boundary and polynomial band membership disagree');
    }
   }else{
    for(const [j] of constraints.entries()){
     if(equal.has(j)||item.owners.has(j))continue;
     // No other root overlaps this certificate, so sign is constant across its enclosure.
     const q=cut.lo+(cut.hi-cut.lo)/2;
     if(!satisfied(j,q))inside=false;
    }
    uncertainty=nextUp(uncertainty+nextUp(d.trialDtS*nextUp(cut.hi-cut.lo)));
   }
   points.push(inside);
  }
  for(let j=1;j<merged.length;j++){
   const left=merged[j-1]!.cut,right=merged[j]!.cut;
   const q=left.hi+(right.lo-left.hi)/2;
   if(!(q>left.hi&&q<right.lo))return fail('No representable certified open cell midpoint');
   const inside=constraints.every((_,k)=>satisfied(k,q));
   if(inside)duration.add(d.trialDtS*(right.q-left.q));
   cells.push(Object.freeze({left,right,inside}));
  }
  return ok(Object.freeze({cuts:Object.freeze(merged.map(x=>Object.freeze(x.cut))),points:Object.freeze(points),cells:Object.freeze(cells),insideDurationS:duration.value(),uncertaintyS:uncertainty}));
 }catch(e){return fail(e instanceof Error?e.message:'Band proof failure');}
}
export type SuffixStart=Readonly<{cut:Cut;t0S:number;trialDtS:number}>;
export class BandAccumulator{
 private total=new NeumaierSum();private uncertainty=0;private suffix:SuffixStart|null=null;
 private previousRight:number|null=null;private previousInside:boolean|null=null;
 add(p:BandPartition,s:Segment,o:Overlap):void{
  if(this.previousRight!==null&&(this.previousRight!==o.leftS||this.previousInside!==p.points[0]))throw Error('Band partition boundary discontinuity');
  this.total.add(p.insideDurationS);this.uncertainty=nextUp(this.uncertainty+p.uncertaintyS);
  const start=(cut:Cut)=>({cut,t0S:s.t0S,trialDtS:s.trialDtS});
  if(!p.points[0])this.suffix=null;else if(!this.suffix)this.suffix=start(p.cuts[0]!);
  for(const [i,cell] of p.cells.entries()){
   if(cell.inside&&(!p.points[i]||!p.points[i+1]))throw Error('Closed band cell contradicts endpoint classification');
   if(!cell.inside)this.suffix=p.points[i+1]?start(cell.right):null;
   else if(!this.suffix)this.suffix=start(cell.left);
  }
  this.previousRight=o.rightS;this.previousInside=p.points[p.points.length-1]!;
 }
 fraction(w:Window<string>):Result<number>{
  if(w.durationS<=0)return fail('Band fraction requires positive duration');
  const v=this.total.value()/w.durationS,bound=nextUp(this.uncertainty/w.durationS);
  if(!Number.isFinite(v)||bound>1e-9||v< -1e-12||v>1+1e-12)return fail('Band aggregate uncertainty or range exceeded');
  return ok(Math.max(0,Math.min(1,v)));
 }
 timing(w:Window<'INITIAL'|'POST'>):TimingOutcome{
  const positive=w.id==='INITIAL'?'SETTLED':'RECOVERED',negative=w.id==='INITIAL'?'NOT_SETTLED':'NOT_RECOVERED';
  const result=(status:TimingOutcome['status'],valueS:number|null,diagnostic:string|null):TimingOutcome=>Object.freeze({status,valueS,windowId:w.id,window:w,diagnostic});
  if(this.previousRight!==w.endS)return result('ANALYSIS_UNAVAILABLE',null,'Incomplete band coverage');
  if(!this.suffix)return result(negative,null,null);
  const {cut,t0S,trialDtS}=this.suffix;
  const cmp=cut.root?compareRootToDwell(cut.root,t0S,trialDtS,w.endS,DWELL_S):compareStoredToDwell(cut.boundaryS!,w.endS,DWELL_S);
  if(cmp===null)return result('ANALYSIS_UNAVAILABLE',null,'Dwell cutoff not resolved by retained certificate');
  if(cmp>0)return result(negative,null,null);
  const elapsed=(cut.boundaryS??(t0S+trialDtS*cut.q))-w.startS;
  if(!Number.isFinite(elapsed)||elapsed<0)return result('ANALYSIS_UNAVAILABLE',null,'Invalid suffix time');
  return result(positive,elapsed===0?0:elapsed,null);
 }
}
export function analyzeTimingSegments(segments:Iterable<Segment>,w:Window<'INITIAL'|'POST'>,cancelled:()=>boolean=()=>false):TimingOutcome{
 const acc=new BandAccumulator();
 try{
  let cursor=w.startS;
  for(const s of segments){
   if(cancelled())throw Error('Timing cancelled');
   const o=get(acceptedOverlap(s,w));if(!o)continue;
   if(o.leftS!==cursor)throw Error('Timing coverage gap or overlap');
   acc.add(get(bandPartition(get(denseFromSegment(s)),o,cancelled)),s,o);cursor=o.rightS;
  }
  return acc.timing(w);
 }catch(e){return Object.freeze({status:'ANALYSIS_UNAVAILABLE',valueS:null,windowId:w.id,window:w,diagnostic:e instanceof Error?e.message:'Timing proof failed'});}
}
