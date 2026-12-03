/** BL04 §11.2–11.5: planned-denominator accounting and per-period predicates. */
import type {BenchmarkRow,BenchmarkIdentity} from './classical.js';
import {SOURCES,PERIODS,cases} from './scenarios.js';
import {mainConfig,diagnosticConfig} from './classical.js';
import {canonicalSha256,isSha256,sha256} from '../core/sha256.js';
import {MODEL_JSON_LIMITS,parseStrictJson} from '../core/strictJson.js';
import type {Case,Source,Diagnostic} from './scenarios.js';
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
 if(!physical(r)||r.analysisStatus!=='COMPLETE'||r.tEndS===null||!Number.isFinite(r.tEndS)||r.tEndS<=0||r.tEndS>8||!r.traceRef||!isSha256(r.gainSha256)||!r.initialSettling||!r.recovery)return false;
 if(r.terminalReason==='HORIZON_REACHED'&&r.tEndS!==8)return false;
 const windows=r.config.lanes.length===1?['O','F','POST']:['O','F','C','POST'];
 if(r.metrics.length!==windows.length*METRIC_REGISTRY.length)return false;
 for(const id of windows){
  const rows=r.metrics.filter(m=>m.windowId===id);
  if(rows.length!==21||!METRIC_REGISTRY.every(([k,u])=>rows.filter(m=>m.id===k&&m.unit===u).length===1))return false;
  const expected=id==='POST'&&r.config.disturbanceNm===0?'NOT_APPLICABLE':(id==='F'||id==='POST')&&r.terminalReason==='TILT_LIMIT'?'CENSORED':'VALID';
  if(rows.some(m=>m.status!==expected|| (expected==='VALID'?(typeof m.value!=='number'||!Number.isFinite(m.value)):m.value!==null)))return false;
  for(const m of rows){
   const w=m.window;
   if(expected==='NOT_APPLICABLE'){if(w!==null)return false;continue;}
   const start=id==='POST'?2.75:0,end=id==='O'?r.tEndS:id==='C'?w?.endS:8;
   if(!w||w.id!==id||w.startS!==start||w.endS!==end||!Number.isFinite(w.endS)||w.endS<=start||w.endS>8||w.durationS!==w.endS-w.startS||(id==='C'&&w.endS>r.tEndS))return false;
  }
 }
 const i=r.initialSettling.status,j=r.recovery.status,d=r.config.disturbanceNm,initialEnd=d===0?8:2.5;
 if(r.tEndS<initialEnd?i!=='CENSORED':i!=='SETTLED'&&i!=='NOT_SETTLED')return false;
 if(!(d===0?j==='NOT_APPLICABLE':r.terminalReason==='TILT_LIMIT'?j==='CENSORED':j==='RECOVERED'||j==='NOT_RECOVERED'))return false;
 for(const [v,id,start,end] of [[r.initialSettling,'INITIAL',0,initialEnd],[r.recovery,'POST',2.75,8]] as const){
  if(v.windowId!==id)return false;
  if(v.status==='NOT_APPLICABLE'){if(v.window!==null||v.valueS!==null)return false;continue;}
  const w=v.window;
  if(!w||w.id!==id||w.startS!==start||w.endS!==end||w.durationS!==end-start)return false;
  if(v.status==='SETTLED'||v.status==='RECOVERED'){if(v.valueS===null||!Number.isFinite(v.valueS)||v.valueS<0||v.valueS>end-start)return false;}
  else if(v.valueS!==null)return false;
 }
 return true;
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
const hash=(v:unknown)=>{const r=canonicalSha256(v,MODEL_JSON_LIMITS);return r.ok?r.value:null;};
const equal=(a:unknown,b:unknown)=>{const x=hash(a);return x!==null&&x===hash(b);};
const rowKey=(r:BenchmarkRow)=>r.caseId+':'+r.sourceId;
type PlannedRow=Readonly<{caseId:string;dataset:BenchmarkRow['dataset'];sourceId:BenchmarkRow['sourceId'];config:unknown;laneId:string}>;
function plannedRows(planned:readonly Case[],ds:readonly Diagnostic[]):readonly PlannedRow[]{
 return [...planned.flatMap(c=>{const config=mainConfig(c);return config.lanes.map(l=>({caseId:c.id,dataset:c.dataset,sourceId:l.gainSpec.sourceId,config,laneId:l.laneId}));}),...ds.map(d=>({caseId:d.id,dataset:d.dataset,sourceId:d.sourceId,config:diagnosticConfig(d),laneId:'lane-1'}))];
}
/** Exact input/identity and physical/analysis admission shared by shards and aggregates. */
export function auditBenchmarkRows(planned:readonly Case[],ds:readonly Diagnostic[],rows:readonly BenchmarkRow[],identity:BenchmarkIdentity,ordered=false):readonly string[]{
 const expected=plannedRows(planned,ds),index=new Map(expected.map(e=>[e.caseId+':'+e.sourceId,e])),seen=new Set<string>(),issues:string[]=[];
 if(index.size!==expected.length)issues.push('Duplicate planned row');
 const groups=new Map<string,BenchmarkRow[]>();
 for(const [i,r] of rows.entries()){
  try{
   const k=rowKey(r),e=index.get(k);
   if(!e)issues.push('Unexpected '+k);
   if(seen.has(k))issues.push('Duplicate '+k);
   seen.add(k);
   if(ordered&&(!expected[i]||expected[i]!.caseId+':'+expected[i]!.sourceId!==k))issues.push('Row order mismatch '+k);
   if(!equal(r.identity,identity)||!Object.values(identity).every(isSha256))issues.push('Identity mismatch '+k);
   if(!e||r.dataset!==e.dataset||r.attempt!==1||!equal(r.config,e.config))issues.push('Case/config mismatch '+k);
   if(!r.gain||r.gain.sourceId!==r.sourceId||!isSha256(r.gainSha256)||hash(r.gain)!==r.gainSha256||r.sourceId==='BL.GAIN.FIXED_MINIMAX.1'&&r.gain.designArtifactSha256!==identity.designSha256)issues.push('Gain provenance mismatch '+k);
   const request=hash({config:r.config,engineBuildId:identity.engineBuildId,artifactManifestSha256:identity.artifactManifestSha256});
   if(request===null||r.requestHash!==request||!isSha256(r.reproductionHash)||!e||r.traceRef!=='traces/'+r.caseId+'-'+e.laneId+'.json.gz')issues.push('Trace/request binding mismatch '+k);
   if(!determinate(r))issues.push('Indeterminate '+k);
   const group=groups.get(r.caseId)??[];group.push(r);groups.set(r.caseId,group);
  }catch{issues.push('Malformed row '+i);}
 }
 for(const k of index.keys())if(!seen.has(k))issues.push('Missing '+k);
 for(const [id,group] of groups){
  if(group.length!==4||!planned.some(c=>c.id===id))continue;
  const end=Math.min(...group.map(r=>r.tEndS??NaN));
  if(!Number.isFinite(end)||group.some(r=>r.reproductionHash!==group[0]!.reproductionHash||r.metrics.filter(m=>m.windowId==='C').some(m=>m.window?.endS!==end)))issues.push('Comparison ownership mismatch '+id);
 }
 return issues;
}
export type ShardBinding=Readonly<{checkout:string;runId:string;runAttempt:string;mode:'full'|'diagnostics'|'smoke';period:number|null;shard:number|null}>;
export type ShardEnvelope=Readonly<{schema:'BL.CLASSICAL.SHARD.1';binding:ShardBinding;identity:BenchmarkIdentity;rowsSha256:string;rowCount:number;traceDigests:Readonly<Record<string,string>>;completed:boolean}>;
/** Raw row digest, exact ordered registry and trace population. Missing or failed shards cannot pass. */
export function inspectShard(envelope:ShardEnvelope,raw:Uint8Array,binding:ShardBinding,identity:BenchmarkIdentity,planned:readonly Case[],ds:readonly Diagnostic[]):Readonly<{rows:readonly BenchmarkRow[];issues:readonly string[]}>{
 const issues:string[]=[],rows:BenchmarkRow[]=[];
 try{
  if(envelope.schema!=='BL.CLASSICAL.SHARD.1'||!equal(envelope.binding,binding)||!equal(envelope.identity,identity))issues.push('Shard identity mismatch');
  if(!/^[a-f0-9]{40}$/.test(binding.checkout)||!/^\d+$/.test(binding.runId)||!/^\d+$/.test(binding.runAttempt))issues.push('Invalid execution binding');
  if(envelope.rowsSha256!==sha256(raw))issues.push('Row bytes digest mismatch');
  if(envelope.completed!==true)issues.push('Shard not completed');
  const text=new TextDecoder('utf-8',{fatal:true}).decode(raw);
  if(text.length&&!text.endsWith('\n'))issues.push('Unterminated JSONL row');
  for(const line of text.split('\n').slice(0,-1)){
   const parsed=parseStrictJson(new TextEncoder().encode(line),MODEL_JSON_LIMITS);
   if(!parsed.ok||!parsed.value||typeof parsed.value!=='object'||Array.isArray(parsed.value)){issues.push('Malformed JSONL row');continue;}
   rows.push(parsed.value as unknown as BenchmarkRow);
  }
  if(envelope.rowCount!==rows.length)issues.push('Shard row count mismatch');
  const refs=rows.flatMap(r=>typeof r.traceRef==='string'?[r.traceRef]:[]);
  const keys=Object.keys(envelope.traceDigests);
  if(new Set(refs).size!==refs.length||keys.length!==refs.length||refs.some(k=>!Object.hasOwn(envelope.traceDigests,k)||!isSha256(envelope.traceDigests[k])))issues.push('Trace digest population mismatch');
  issues.push(...auditBenchmarkRows(planned,ds,rows,identity,true));
 }catch{issues.push('Malformed shard evidence');}
 return {rows,issues};
}
export function classicalReport(planned:readonly Case[],rows:readonly BenchmarkRow[],identity:BenchmarkIdentity){
 const expected=new Set(planned.flatMap(c=>SOURCES.map(s=>c.id+':'+s))),seen=new Map<string,BenchmarkRow>();
 const issues=[...auditBenchmarkRows(planned,[],rows,identity)];
 for(const r of rows){try{const k=rowKey(r);if(expected.has(k)&&!seen.has(k)&&r.config&&Array.isArray(r.metrics))seen.set(k,r);}catch{/* malformed row remains in issues */}}
 const frozen=cases();
 const exactPopulation=planned.length===frozen.length&&planned.every((c,i)=>equal(c,frozen[i]));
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
  const effortIds=['torque_rms','clipped_fraction','actuator_work_absolute','actuator_work_signed'] as const;
  const effort:{caseId:string;metric:string;minimax:number;midpoint:number;difference:number}[]=[];
  const recoveryPairs:{caseId:string;minimax:number;midpoint:number;difference:number}[]=[];
  for(const c of primary){const m=seen.get(c.id+':'+SOURCES[1]),b=seen.get(c.id+':'+SOURCES[2]);if(!m||!b||!complete(m)||!complete(b))continue;
   for(const metric of effortIds){const a=numeric(m,metric),v=numeric(b,metric);if(a!==null&&v!==null)effort.push({caseId:c.id,metric,minimax:a,midpoint:v,difference:a-v});}
   const mr=m.recovery,br=b.recovery;
   if(mr?.status==='RECOVERED'&&br?.status==='RECOVERED'&&mr.valueS!==null&&br.valueS!==null&&Number.isFinite(mr.valueS)&&Number.isFinite(br.valueS))recoveryPairs.push({caseId:c.id,minimax:mr.valueS,midpoint:br.valueS,difference:mr.valueS-br.valueS});
   const x=numeric(m,'rms_angle'),y=numeric(b,'rms_angle');if(x===null||y===null)continue;
   if(y<=1e-9){if(x<=1e-9)zeroSuccess++;else zeroViolations.push(c.id);pairs.push({caseId:c.id,ratio:null,minimaxRms:x,midpointRms:y});}
   else {const ratio=x/y;ratios.push(ratio);pairs.push({caseId:c.id,ratio,minimaxRms:x,midpointRms:y});}
  }
  const all=[...primary,...coverage];const completeAccounting=primary.length===360&&coverage.length===135&&all.every(c=>SOURCES.every(s=>{const r=seen.get(c.id+':'+s);return r&&determinate(r);}))&&!issues.some(s=>s.includes('T'+String(tsUs).padStart(5,'0')));
  const predicates={accounting:completeAccounting,tiltVsNominal:tilt(M)<=tilt(N),tiltVsMidpoint:tilt(M)<=tilt(B),nonsettledVsMidpoint:timing(M,true).failed<=timing(B,true).failed,nonrecoveredVsMidpoint:timing(M,false).failed<=timing(B,false).failed,zeroBaseline:zeroViolations.length===0,medianRatio:ratios.length>0&&percentile(ratios,.5)!<=1.10};
  const differences=(v:readonly number[])=>({valid:v.length,min:percentile(v,0),p50:percentile(v,.5),p95:percentile(v,.95),max:percentile(v,1)});
  const effortTradeoffs={scope:'MATCHED_FULL_HORIZON_PRIMARY',metricDifferences:Object.fromEntries(effortIds.map(id=>[id,differences(effort.filter(r=>r.metric===id).map(r=>r.difference))])),recoveryTimeDifference:differences(recoveryPairs.map(r=>r.difference)),rows:effort,recoveryPairs};
  return {tsUs,primary:p,coverage:cov,predicates,pass:Object.values(predicates).every(Boolean),effortTradeoffs,timing:{minimaxInitial:timing(M,true),midpointInitial:timing(B,true),minimaxRecovery:timing(M,false),midpointRecovery:timing(B,false)},paired:{matched:pairs.length,positive:ratios.length,zeroSuccess,zeroViolations,min:percentile(ratios,0),p50:percentile(ratios,.5),p95:percentile(ratios,.95),max:percentile(ratios,1),pairs}};
 });
 return {schema:'BL.CLASSICAL.QUALIFICATION.CANDIDATE.1',identity,planned:expected.size,actual:rows.length,issues,periods,pass:exactPopulation&&expected.size===7920&&issues.length===0&&periods.every(p=>p.pass),releaseAuthorized:false};
}
