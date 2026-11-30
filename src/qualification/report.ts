/** BL04 §11.2–11.5: planned-denominator accounting and per-period predicates. */
import type {BenchmarkRow,BenchmarkIdentity} from './classical.js';
import {SOURCES,PERIODS} from './scenarios.js';
import type {Case,Source} from './scenarios.js';
import {METRIC_REGISTRY} from '../core/contracts.js';
export function percentile(values:readonly number[],p:number):number|null{
 if(!Number.isFinite(p)||p<0||p>1||values.some(v=>!Number.isFinite(v)))throw Error('Invalid percentile input');
 if(!values.length)return null;const v=[...values].sort((a,b)=>a-b),i=(v.length-1)*p,l=Math.floor(i),r=Math.ceil(i);
 const result=v[l]!+(i-l)*(v[r]!-v[l]!);if(!Number.isFinite(result))throw Error('Nonfinite percentile');return result;
}
export const physical=(r:BenchmarkRow)=>r.preflight==='ACCEPTED'&&r.execution==='TERMINATED'&&(r.terminalReason==='TILT_LIMIT'||r.terminalReason==='HORIZON_REACHED');
function numeric(r:BenchmarkRow,id:string):number|null{
 const rows=r.metrics.filter(m=>m.windowId==='F'&&m.id===id);
 const m=rows[0];return rows.length===1&&m?.status==='VALID'&&typeof m.value==='number'&&Number.isFinite(m.value)?m.value:null;
}
export function determinate(r:BenchmarkRow):boolean{
 if(!physical(r)||r.analysisStatus!=='COMPLETE'||r.tEndS===null||!r.traceRef||!r.gainSha256||!r.initialSettling||!r.recovery)return false;
 if(r.terminalReason==='HORIZON_REACHED'&&r.tEndS!==8)return false;
 const windows=['O','F','C','POST'];
 for(const id of windows){
  const rows=r.metrics.filter(m=>m.windowId===id);
  if(rows.length!==21||!METRIC_REGISTRY.every(([k,u])=>rows.filter(m=>m.id===k&&m.unit===u).length===1))return false;
  const expected=id==='POST'&&r.config.disturbanceNm===0?'NOT_APPLICABLE':(id==='F'||id==='POST')&&r.terminalReason==='TILT_LIMIT'?'CENSORED':'VALID';
  if(rows.some(m=>m.status!==expected|| (expected==='VALID'?(typeof m.value!=='number'||!Number.isFinite(m.value)):m.value!==null)))return false;
 }
 const i=r.initialSettling.status,j=r.recovery.status,d=r.config.disturbanceNm,initialEnd=d===0?8:2.5;
 if(r.tEndS<initialEnd?i!=='CENSORED':i!=='SETTLED'&&i!=='NOT_SETTLED')return false;
 return d===0?j==='NOT_APPLICABLE':r.terminalReason==='TILT_LIMIT'?j==='CENSORED':j==='RECOVERED'||j==='NOT_RECOVERED';
}
const count=(rows:readonly BenchmarkRow[],f:(r:BenchmarkRow)=>boolean)=>rows.filter(f).length;
function hist<T extends string>(values:readonly T[]):Record<string,number>{const out:Record<string,number>={};for(const v of values)out[v]=(out[v]??0)+1;return out;}
export function summarize(planned:number,rows:readonly BenchmarkRow[]){
 const unique=new Set(rows.map(r=>r.caseId+':'+r.sourceId));
 const metricStatus=Object.fromEntries(['O','F','C','POST'].flatMap(w=>METRIC_REGISTRY.map(([id])=>{
  const items=rows.flatMap(r=>r.metrics.filter(m=>m.windowId===w&&m.id===id));
  const statuses=hist(items.map(m=>m.status)),v=items.filter(m=>m.status==='VALID'&&m.value!==null).map(m=>m.value!);
  return [w+':'+id,{planned,eligible:(statuses.VALID??0)+(statuses.ANALYSIS_UNAVAILABLE??0),statuses,absent:rows.length-items.length,valid:v.length,min:percentile(v,0),p50:percentile(v,.5),p95:percentile(v,.95),max:percentile(v,1)}];
 })));
 return {planned,actual:rows.length,missing:Math.max(0,planned-unique.size),duplicateAttempts:rows.length-unique.size,notExecuted:count(rows,r=>r.execution==='NOT_EXECUTED'),preflightRejected:count(rows,r=>r.preflight==='REJECTED'),faults:hist(rows.filter(r=>r.execution==='INCOMPLETE').map(r=>r.terminalReason??'UNKNOWN')),validPhysical:count(rows,physical),completed:count(rows,r=>physical(r)&&r.terminalReason==='HORIZON_REACHED'),tilt:count(rows,r=>physical(r)&&r.terminalReason==='TILT_LIMIT'),analysisUnavailable:count(rows,r=>r.metrics.some(m=>m.status==='ANALYSIS_UNAVAILABLE')||r.initialSettling?.status==='ANALYSIS_UNAVAILABLE'||r.recovery?.status==='ANALYSIS_UNAVAILABLE'),indeterminate:count(rows,r=>!determinate(r)),initial:hist(rows.map(r=>r.initialSettling?.status??'ABSENT')),recovery:hist(rows.map(r=>r.recovery?.status??'ABSENT')),metricStatus};
}
export function classicalReport(planned:readonly Case[],rows:readonly BenchmarkRow[],identity:BenchmarkIdentity){
 const plan=new Map(planned.map(c=>[c.id,c]));
 const expected=new Set(planned.flatMap(c=>SOURCES.map(s=>c.id+':'+s))),seen=new Map<string,BenchmarkRow>(),issues:string[]=[];
 for(const r of rows){const k=r.caseId+':'+r.sourceId;if(!expected.has(k))issues.push('Unexpected '+k);if(seen.has(k))issues.push('Duplicate '+k);else seen.set(k,r);
  if(Object.keys(identity).some(k=>identity[k as keyof BenchmarkIdentity]!==r.identity[k as keyof BenchmarkIdentity]))issues.push('Identity mismatch '+k);
  const c=plan.get(r.caseId),p=r.config;
  if(!c||r.dataset!==c.dataset||r.attempt!==1||p.tsUs!==c.tsUs||p.hmaxUs!==1000||p.horizonUs!==8000000||p.plant.mpKg!==c.mpKg||p.plant.hM!==c.hM||p.theta0Rad!==(c.thetaDeg*Math.PI)/180||p.disturbanceNm!==c.dNm||p.capNm!==c.capNm||p.lanes.map(l=>l.gainSpec.sourceId).join(',')!==SOURCES.join(',')||p.lanes.some(l=>l.antiWindup!=='CONDITIONAL'))issues.push('Case/config mismatch '+k);
  if(r.gain&&(r.gain.sourceId!==r.sourceId||r.sourceId==='BL.GAIN.FIXED_MINIMAX.1'&&r.gain.designArtifactSha256!==identity.designSha256))issues.push('Gain provenance mismatch '+k);
  if(!determinate(r))issues.push('Indeterminate '+k);
 }
 for(const k of expected)if(!seen.has(k))issues.push('Missing '+k);
 const periods=PERIODS.map(tsUs=>{
  const primary=planned.filter(c=>c.tsUs===tsUs&&c.dataset==='PRIMARY'),coverage=planned.filter(c=>c.tsUs===tsUs&&c.dataset==='COVERAGE');
  const group=(cs:readonly Case[],s:Source)=>cs.flatMap(c=>{const r=seen.get(c.id+':'+s);return r?[r]:[];});
  const stats=(cs:readonly Case[])=>Object.fromEntries(SOURCES.map(s=>[s,summarize(cs.length,group(cs,s))]));
  const p=stats(primary),cov=stats(coverage);
  const M=group(primary,SOURCES[1]),N=group(primary,SOURCES[0]),B=group(primary,SOURCES[2]);
  const complete=(r:BenchmarkRow)=>physical(r)&&r.terminalReason==='HORIZON_REACHED';
  const tilt=(rs:readonly BenchmarkRow[])=>count(rs,r=>physical(r)&&r.terminalReason==='TILT_LIMIT');
  const timing=(rs:readonly BenchmarkRow[],zero:boolean)=>{const eligible=rs.filter(r=>complete(r)&&(r.config.disturbanceNm===0)===zero);return {completed:eligible.length,failed:count(eligible,r=>zero?r.initialSettling?.status==='NOT_SETTLED':r.recovery?.status==='NOT_RECOVERED')};};
  const ratios:number[]=[],zeroViolations:string[]=[],pairs:{caseId:string;ratio:number|null;minimaxRms:number;midpointRms:number}[]=[];let zeroSuccess=0;
  for(const c of primary){const m=seen.get(c.id+':'+SOURCES[1]),b=seen.get(c.id+':'+SOURCES[2]);if(!m||!b||!complete(m)||!complete(b))continue;
   const x=numeric(m,'rms_angle'),y=numeric(b,'rms_angle');if(x===null||y===null)continue;
   if(y<=1e-9){if(x<=1e-9)zeroSuccess++;else zeroViolations.push(c.id);pairs.push({caseId:c.id,ratio:null,minimaxRms:x,midpointRms:y});}
   else {const ratio=x/y;ratios.push(ratio);pairs.push({caseId:c.id,ratio,minimaxRms:x,midpointRms:y});}
  }
  const all=[...primary,...coverage];const completeAccounting=primary.length===360&&coverage.length===135&&all.every(c=>SOURCES.every(s=>{const r=seen.get(c.id+':'+s);return r&&determinate(r);}))&&!issues.some(s=>s.includes('T'+String(tsUs).padStart(5,'0')));
  const predicates={accounting:completeAccounting,tiltVsNominal:tilt(M)<=tilt(N),tiltVsMidpoint:tilt(M)<=tilt(B),nonsettledVsMidpoint:timing(M,true).failed<=timing(B,true).failed,nonrecoveredVsMidpoint:timing(M,false).failed<=timing(B,false).failed,zeroBaseline:zeroViolations.length===0,medianRatio:ratios.length>0&&percentile(ratios,.5)!<=1.10};
  return {tsUs,primary:p,coverage:cov,predicates,pass:Object.values(predicates).every(Boolean),timing:{minimaxInitial:timing(M,true),midpointInitial:timing(B,true),minimaxRecovery:timing(M,false),midpointRecovery:timing(B,false)},paired:{matched:pairs.length,positive:ratios.length,zeroSuccess,zeroViolations,min:percentile(ratios,0),p50:percentile(ratios,.5),p95:percentile(ratios,.95),max:percentile(ratios,1),pairs}};
 });
 return {schema:'BL.CLASSICAL.QUALIFICATION.CANDIDATE.1',identity,planned:expected.size,actual:rows.length,issues,periods,pass:expected.size===7920&&issues.length===0&&periods.every(p=>p.pass),releaseAuthorized:false};
}
