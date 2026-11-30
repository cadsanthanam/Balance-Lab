/** BL07 §14: evidence metadata, trusted compatible-preflight port and scientific validation. */
import type {ExperimentResult,ExperimentConfig,LaneResult,LaneId,ResolvedExperiment,PreflightReport,TraceStore,TraceCounts,RunHeader,Terminal,Marker,EventInvestigation,ComparisonView,MetricValue,Result} from '../core/contracts.js';
import {METRIC_REGISTRY} from '../core/contracts.js';
import {canonicalBytes} from '../core/canonical.js';
import {parseStrictJson,EVIDENCE_JSON_LIMITS} from '../core/strictJson.js';
import {sha256,isSha256,canonicalSha256} from '../core/sha256.js';
import {validateExperimentConfig} from '../experiments/config.js';
import {validateTrace} from '../runtime/traceStore.js';
import {check,capacity,cancel,EvidenceError} from './csv.js';
import type {CsvHooks} from './csv.js';
export type Member=Readonly<{path:string;bytes:number;sha256:string;mediaType:string}>;
export type Environment=Readonly<{browserFamily:string|null;browserVersion:string|null;osFamily:string|null;osVersion:string|null}>;
export type EvidenceContext=Readonly<{
 engineBuildId:string;baselineManifestSha256:string;artifactManifestSha256:string;
 /** Trusted same-build preflight service, never supplied by imported bytes. No simulation. */
 preflight:(config:ExperimentConfig,h:CsvHooks)=>Promise<Result<Readonly<{resolvedExperiment:ResolvedExperiment|null;reports:readonly PreflightReport[]}>>>;
}>;
export type LaneHeader=Omit<LaneResult,'trace'|'metrics'|'initialSettling'|'recovery'> & Readonly<{traceHeader:RunHeader|null;counts:TraceCounts|null;eventDiagnostics:readonly EventInvestigation[]}>;
export type MetricsRecord=Pick<LaneResult,'metrics'|'initialSettling'|'recovery'|'analysisStatus'|'analysisDiagnostic'>;
export type Manifest=Omit<ExperimentResult,'lanes'> & Readonly<{
 schemaId:'BL.EVIDENCE.1';schemaVersion:'1.0.0';baselineManifestSha256:string;artifactManifestSha256:string;environment:Environment;
 lanes:readonly Readonly<{laneId:LaneId;hasTrace:boolean;preflight:PreflightReport;stability:LaneResult['stability']}>[];
 view:null|Pick<ComparisonView,'subsetId'|'laneIds'|'commonWindow'>;members:readonly Member[];
}>;
export const EMPTY_ENV:Environment=Object.freeze({browserFamily:null,browserVersion:null,osFamily:null,osVersion:null});
export function take<T>(r:Result<T>):T{if(!r.ok)throw new EvidenceError(r.code==='RESOURCE_LIMIT'||r.code==='CANCELLED'||r.code==='INCOMPATIBLE_ARTIFACT'||r.code==='UNSUPPORTED_VERSION'?r.code:'INVALID_EVIDENCE',r.detail);return r.value;}
export const json=(v:unknown)=>take(canonicalBytes(v,EVIDENCE_JSON_LIMITS));
export const decodeJson=(b:Uint8Array):unknown=>take(parseStrictJson(b,EVIDENCE_JSON_LIMITS));
export function same(a:unknown,b:unknown):boolean{const x=json(a),y=json(b);return x.length===y.length&&x.every((v,i)=>v===y[i]);}
export function keys(v:unknown,k:string):asserts v is Record<string,unknown>{
 check(v!==null&&typeof v==='object'&&!Array.isArray(v),'Expected metadata object');
 const expected=k.split(' ').sort(),actual=Object.keys(v).sort();check(actual.length===expected.length&&actual.every((x,i)=>x===expected[i]),'Unexpected metadata fields: '+actual.join(','));
}
export function freeze<T>(v:T):T{if(v&&typeof v==='object'&&!ArrayBuffer.isView(v)){for(const x of Object.values(v))freeze(x);Object.freeze(v);}return v;}
const text=(v:unknown)=>typeof v==='string'&&v.length<=4096;
const nullableText=(v:unknown)=>v===null||text(v);
const analysis=(v:unknown)=>v==='NOT_RUN'||v==='COMPLETE'||v==='INCOMPLETE'||v==='NOT_APPLICABLE';
const reasons=['HORIZON_REACHED','TILT_LIMIT','CANCELLED','NUMERICAL_FAULT','EVENT_AMBIGUOUS','RESOURCE_LIMIT','ENGINE_FAULT'];
export function mediaType(path:string):string{return path.endsWith('.json')?'application/json':path.endsWith('.csv')?'text/csv':'text/plain';}
export function allowedPath(path:string):boolean{return /^(?:manifest\.json|summary\.csv|README\.txt|subset\.json|lanes\/lane-[1-4]\/(?:header\.json|metrics\.json|states\.csv|commands\.csv|segments\.csv|markers\.json|terminal\.json))$/.test(path);}
export function expectedPaths(m:Manifest):string[]{
 const out=['manifest.json','summary.csv','README.txt'];if(m.view)out.push('subset.json');
 for(const l of m.lanes){const base='lanes/'+l.laneId+'/';out.push(base+'header.json',base+'metrics.json');if(l.hasTrace)for(const n of ['states.csv','commands.csv','segments.csv','markers.json','terminal.json'])out.push(base+n);}
 return out.sort();
}
export function parseManifest(v:unknown,ctx:EvidenceContext):Manifest{
 keys(v,'schemaId schemaVersion baselineManifestSha256 artifactManifestSha256 environment requestId requestHash reproductionHash config resolvedExperiment comparisonStatus diagnostics engineBuildId analysisStatus analysisDiagnostic lanes view members');
 const m=v as unknown as Manifest;
 if(m.schemaId!=='BL.EVIDENCE.1'||m.schemaVersion!=='1.0.0')throw new EvidenceError('UNSUPPORTED_VERSION','Unsupported evidence schema');
 if(m.engineBuildId!==ctx.engineBuildId||m.baselineManifestSha256!==ctx.baselineManifestSha256||m.artifactManifestSha256!==ctx.artifactManifestSha256)throw new EvidenceError('INCOMPATIBLE_ARTIFACT','Evidence build, baseline or artifact differs');
 check([m.engineBuildId,m.baselineManifestSha256,m.artifactManifestSha256,m.requestHash].every(isSha256)&&(m.reproductionHash===null||isSha256(m.reproductionHash))&&text(m.requestId)&&m.requestId.length>0,'Invalid evidence identity');
 keys(m.environment,'browserFamily browserVersion osFamily osVersion');check(Object.values(m.environment).every(nullableText),'Invalid environment metadata');
 check(analysis(m.analysisStatus)&&nullableText(m.analysisDiagnostic)&&(m.analysisStatus!=='INCOMPLETE'||typeof m.analysisDiagnostic==='string'&&m.analysisDiagnostic.length>0)&&['COMPLETE','INCOMPLETE','REJECTED'].includes(m.comparisonStatus)&&Array.isArray(m.diagnostics)&&m.diagnostics.length<=128&&m.diagnostics.every(text),'Invalid result status');
 const config=take(validateExperimentConfig(m.config));check(same(config,m.config),'Config normalization mismatch');
 check(Array.isArray(m.lanes)&&m.lanes.length===config.lanes.length,'Incorrect lane count');
 for(const [i,l] of m.lanes.entries()){keys(l,'laneId hasTrace preflight stability');check(l.laneId===config.lanes[i]!.laneId&&typeof l.hasTrace==='boolean','Invalid lane declaration');}
 if(m.view!==null){keys(m.view,'subsetId laneIds commonWindow');check(isSha256(m.view.subsetId)&&Array.isArray(m.view.laneIds)&&m.view.laneIds.length>=2&&m.view.laneIds.length<m.lanes.length,'Invalid subset declaration');}
 check(Array.isArray(m.members)&&m.members.length<=63,'Invalid manifest members');
 const paths=expectedPaths(m).filter(p=>p!=='manifest.json');
 check(paths.length===m.members.length,'Manifest member count mismatch');
 for(const [i,x] of m.members.entries()){keys(x,'path bytes sha256 mediaType');check(typeof x.path==='string'&&x.path===paths[i]&&isSha256(x.sha256)&&typeof x.bytes==='number'&&Number.isSafeInteger(x.bytes)&&x.bytes>=0&&x.bytes<=32*1024*1024&&x.mediaType===mediaType(x.path),'Invalid member declaration');}
 return m;
}
export async function verifyPreflight(m:Manifest,ctx:EvidenceContext,h:CsvHooks):Promise<void>{
 cancel(h);const config=m.config,base={config,engineBuildId:ctx.engineBuildId,artifactManifestSha256:ctx.artifactManifestSha256};
 check(m.requestHash===take(canonicalSha256(base,EVIDENCE_JSON_LIMITS)),'Request hash mismatch');
 const expected=take(await ctx.preflight(config,h));cancel(h);
 check(expected.reports.length===m.lanes.length&&same(expected.resolvedExperiment,m.resolvedExperiment),'Recomputed resolved provenance differs');
 const re=expected.resolvedExperiment;
 if(re){check(m.reproductionHash===take(canonicalSha256({...base,resolvedLanes:re.resolvedLanes,plantDefinition:re.plantDefinition},EVIDENCE_JSON_LIMITS)),'Reproduction hash mismatch');}
 else check(m.reproductionHash===null&&m.comparisonStatus==='REJECTED','Missing rejected-result identity');
 for(const [i,l] of m.lanes.entries()){const p=expected.reports[i]!;check(same(l.preflight,p)&&same(l.stability,p.stability),'Preflight provenance differs');}
}
export function parseLaneHeader(v:unknown,m:Manifest,index:number):LaneHeader{
 keys(v,'laneId preflight executionStatus terminalReason executionDiagnostic stability analysisStatus analysisDiagnostic traceHeader counts eventDiagnostics');
 const l=v as unknown as LaneHeader,decl=m.lanes[index]!;
 check(l.laneId===decl.laneId&&same(l.preflight,decl.preflight)&&same(l.stability,decl.stability)&&analysis(l.analysisStatus)&&nullableText(l.analysisDiagnostic)&&(l.analysisStatus!=='INCOMPLETE'||typeof l.analysisDiagnostic==='string'&&l.analysisDiagnostic.length>0)&&nullableText(l.executionDiagnostic),'Lane metadata mismatch');
 check(['NOT_EXECUTED','TERMINATED','INCOMPLETE'].includes(l.executionStatus)&&(l.terminalReason===null||reasons.includes(l.terminalReason)),'Invalid lane outcome');
 check(Array.isArray(l.eventDiagnostics)&&l.eventDiagnostics.length<=128,'Invalid event diagnostics');
 if(decl.hasTrace){
  const t=l.traceHeader;keys(t,'schemaId schemaVersion requestId runId laneId requestHash reproductionHash resolvedExperiment units profileIds');
  check(t.schemaId==='BL.TRACE.1'&&t.schemaVersion==='1.0.0'&&t.requestId===m.requestId&&t.runId===m.requestId+':'+l.laneId&&t.laneId===l.laneId&&t.requestHash===m.requestHash&&t.reproductionHash===m.reproductionHash&&same(t.resolvedExperiment,m.resolvedExperiment),'Trace header identity mismatch');
  for(const map of [t.units,t.profileIds]){check(map&&typeof map==='object'&&!Array.isArray(map)&&Object.keys(map).length<=64&&Object.values(map).every(text),'Invalid trace profile metadata');}
  keys(l.counts,'acceptedSteps normalAttempts diagnosticSteps investigations stateCount segmentCount commandCount');
  const c=l.counts!;check(Object.values(c).every(n=>Number.isSafeInteger(n)&&n>=0)&&c.stateCount===c.segmentCount+1&&c.acceptedSteps===c.segmentCount,'Invalid trace counts');
  capacity(c.stateCount<=32001&&c.segmentCount<=32000&&c.commandCount<=1600&&c.normalAttempts<=32004&&c.diagnosticSteps<=768&&c.investigations<=128,'Trace count limit');
  check(l.preflight.status==='ACCEPTED'&&l.executionStatus!=='NOT_EXECUTED'&&l.terminalReason!==null&&(l.executionStatus==='TERMINATED')===(l.terminalReason==='HORIZON_REACHED'||l.terminalReason==='TILT_LIMIT')&&l.analysisStatus!=='NOT_APPLICABLE'&&l.eventDiagnostics.length===c.investigations,'Invalid trace execution status');
 }else check(l.traceHeader===null&&l.counts===null&&l.eventDiagnostics.length===0&&((l.executionStatus==='NOT_EXECUTED'&&l.terminalReason===null&&l.analysisStatus==='NOT_APPLICABLE')||(l.executionStatus==='INCOMPLETE'&&l.terminalReason==='ENGINE_FAULT'&&l.analysisStatus==='NOT_RUN')),'Absent trace outcome mismatch');
 return l;
}
function window(v:unknown,id:string):void{keys(v,'id startS endS durationS');check(v.id===id&&typeof v.startS==='number'&&typeof v.endS==='number'&&typeof v.durationS==='number'&&v.startS>=0&&v.endS<=8&&v.endS>=v.startS&&v.durationS===v.endS-v.startS,'Invalid metric window');}
function metric(v:unknown):asserts v is MetricValue{
 keys(v,'id unit value status windowId window diagnostic');
 check(METRIC_REGISTRY.some(([id,unit])=>id===v.id&&unit===v.unit)&&['O','F','C','POST'].includes(String(v.windowId))&&['VALID','CENSORED','NOT_APPLICABLE','UNAVAILABLE','ANALYSIS_UNAVAILABLE'].includes(String(v.status))&&nullableText(v.diagnostic),'Invalid metric identity/status');
 check(v.status==='VALID'?typeof v.value==='number'&&Number.isFinite(v.value)&&v.window!==null:v.value===null,'Invalid metric nullability');if(v.window!==null)window(v.window,String(v.windowId));
}
function timing(v:unknown,id:'INITIAL'|'POST'):void{
 if(v===null)return;keys(v,'status valueS windowId window diagnostic');
 const positive=id==='INITIAL'?'SETTLED':'RECOVERED',negative=id==='INITIAL'?'NOT_SETTLED':'NOT_RECOVERED';
 check(v.windowId===id&&[positive,negative,'CENSORED','NOT_APPLICABLE','UNAVAILABLE','ANALYSIS_UNAVAILABLE'].includes(String(v.status))&&nullableText(v.diagnostic),'Invalid timing identity');
 check(v.status===positive?typeof v.valueS==='number'&&Number.isFinite(v.valueS)&&v.valueS>=0&&v.window!==null:v.valueS===null,'Invalid timing nullability');if(v.window!==null)window(v.window,id);
}
export function parseMetrics(v:unknown,l:LaneHeader):MetricsRecord{
 keys(v,'metrics initialSettling recovery analysisStatus analysisDiagnostic');const r=v as unknown as MetricsRecord;
 check(r.analysisStatus===l.analysisStatus&&r.analysisDiagnostic===l.analysisDiagnostic&&Array.isArray(r.metrics)&&r.metrics.length<=84,'Metric record status mismatch');
 const unique=new Set<string>();for(const x of r.metrics){metric(x);const k=x.windowId+':'+x.id;check(!unique.has(k),'Duplicate metric');unique.add(k);}
 timing(r.initialSettling,'INITIAL');timing(r.recovery,'POST');
 if(!l.traceHeader||l.analysisStatus==='NOT_RUN')check(r.metrics.length===0&&r.initialSettling===null&&r.recovery===null,'No-trace or not-run lane contains physical metrics');
 return r;
}
export function parseTrace(l:LaneHeader,columns:Pick<TraceStore,'states'|'segments'|'commandNumbers'|'commandFlags'>,markers:unknown,terminal:unknown):TraceStore{
 check(Array.isArray(markers)&&markers.length<=1604,'Invalid markers');
 for(const m of markers)keys(m,'tUs kind amplitudeNm');
 keys(terminal,'reason tS lastState diagnostic event');
 const t=terminal as unknown as Terminal;check(t.reason===l.terminalReason&&nullableText(t.diagnostic),'Terminal mismatch');
 if(t.event){keys(t.event,'sign residualRad segmentIndex qualityFlags root investigationIndex refinementReports');keys(t.event.root,'loQ hiQ representativeQ exact');for(const r of t.event.refinementReports)keys(r,'substeps status found tEventS sign minBoundaryDistanceRad agreement diagnostic');}
 for(const d of l.eventDiagnostics){keys(d,'trialStartS trialDtS originalStatus originalEventS originalSign originalMinBoundaryDistanceRad originalDiagnostic refinements disposition dispositionDiagnostic diagnosticAttempts');for(const r of d.refinements)keys(r,'substeps status found tEventS sign minBoundaryDistanceRad agreement diagnostic');}
 return take(validateTrace({header:l.traceHeader!,counts:l.counts!,...columns,markers:markers as Marker[],terminal:t,eventDiagnostics:l.eventDiagnostics}));
}
const near=(a:number,b:number)=>Math.abs(a-b)<=Math.max(1e-9,1e-8*Math.abs(b));
export function verifyMetrics(old:MetricsRecord,fresh:MetricsRecord):void{
 const incomplete=old.analysisStatus==='INCOMPLETE'||old.analysisStatus==='NOT_RUN';
 if(!incomplete)check(old.metrics.length===fresh.metrics.length&&old.analysisStatus===fresh.analysisStatus,'Metric registry completeness mismatch');
 let previous=-1;
 for(const a of old.metrics){
  const i=fresh.metrics.findIndex(b=>b.id===a.id&&b.windowId===a.windowId),b=fresh.metrics[i];check(i>previous&&b&&a.unit===b.unit&&same(a.window,b.window),'Metric order/window mismatch');previous=i;
  if(incomplete&&a.status==='ANALYSIS_UNAVAILABLE')continue;
  check(a.status===b.status&&(a.value===null?b.value===null:b.value!==null&&near(a.value,b.value)),'Metric recomputation mismatch: '+a.id);
 }
 for(const [a,b] of [[old.initialSettling,fresh.initialSettling],[old.recovery,fresh.recovery]] as const){
  if(incomplete&&a===null)continue;
  check(a!==null&&b!==null&&a.windowId===b.windowId&&same(a.window,b.window)||a===null&&b===null,'Timing window mismatch');
  if(a&&b&&!(incomplete&&a.status==='ANALYSIS_UNAVAILABLE'))check(a.status===b.status&&(a.valueS===null?b.valueS===null:b.valueS!==null&&near(a.valueS,b.valueS)),'Timing recomputation mismatch');
 }
}
export function verifyMembers(m:Manifest,files:ReadonlyMap<string,Uint8Array>):void{
 check(same([...files.keys()].sort(),expectedPaths(m)),'Unexpected or missing ZIP members');
 for(const x of m.members){const b=files.get(x.path);check(b&&b.length===x.bytes&&sha256(b)===x.sha256,'Member hash or length mismatch: '+x.path);}
}
