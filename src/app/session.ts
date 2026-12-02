/** BL06 R007/R008 §13–15, BL07 R010: single-session transaction owner.
 * WorkerClient is the sole transport/semantic ingress. No solver in the reducer.
 */
import type {ExperimentConfig,ExperimentId,ExperimentResult,ComparisonView,LaneId,WindowId,RunBinding,Progress,WorkerOutput,Result,GainSpec,LaneConfig,ComparisonFactor} from '../core/contracts.js';
import {PUBLIC_GAIN_SOURCE_IDS,ANTI_WINDUP_MODES} from '../core/contracts.js';
import {degreesToRadians,radiansToDegrees} from '../core/units.js';
import {makePreset} from '../experiments/presets.js';
import {commitDraft,validateExperimentConfig} from '../experiments/config.js';
import {runHash,sourceIdentity,ZIP_BYTE_LIMIT} from '../workers/protocol.js';
import type {ClientBinding,WorkerClient,ClientEvents} from './workerClient.js';
import {parseDecimal,resetReplay,replayReduce} from './replay.js';
import type {Replay,ReplayEvent} from './replay.js';
import {FIT,zoom,restrictResult,revokeResult} from './viewQueries.js';
import {extractGeneratedSummary} from '../evidence/package.js';
import type {Extent,RenderResult} from './viewQueries.js';
type RawField=Readonly<{raw:string;lastValidSI:number;error:string|null;edited:boolean;disabled?:boolean}>;
type Fields=Readonly<Record<string,RawField>>;
type Issue=Readonly<{field:string|null;detail:string}>;
export type Draft=Readonly<{origin:ExperimentId;template:ExperimentConfig;fields:Fields;canonical:ExperimentConfig|null;lastValid:ExperimentConfig|null;issues:readonly Issue[];revision:number;edited:boolean}>;
type FieldSpec=Readonly<{path:string;value:number;min:number;max:number;angle:boolean}>;
const ids=['lane-1','lane-2','lane-3','lane-4'] as const;
const spec=(path:string,value:number,min:number,max:number,angle=false):FieldSpec=>({path,value,min,max,angle});
function specs(c:ExperimentConfig):FieldSpec[]{
 const a=[spec('/plant/mpKg',c.plant.mpKg,0,.8),spec('/plant/hM',c.plant.hM,.3,.6),spec('/theta0Rad',c.theta0Rad,-25,25,true),spec('/disturbanceNm',c.disturbanceNm,-5,5),spec('/capNm',c.capNm,2,20)];
 for(const [i,l] of c.lanes.entries()){const p='/lanes/'+i+'/gainSpec',g=l.gainSpec;
  if(g.sourceId==='BL.GAIN.MANUAL.1')a.push(spec(p+'/gains/kp',g.gains.kp,0,80),spec(p+'/gains/ki',g.gains.ki,0,120),spec(p+'/gains/kd',g.gains.kd,0,20));
  if(g.sourceId==='BL.GAIN.CONTINUOUS.1')a.push(spec(p+'/designMpKg',g.designMpKg,0,.8),spec(p+'/designHM',g.designHM,.3,.6));
 }
 return a;
}
function freeze<T>(v:T):T{if(v!==null&&typeof v==='object'&&!ArrayBuffer.isView(v)&&!(v instanceof ArrayBuffer)&&!Object.isFrozen(v)){for(const x of Object.values(v))freeze(x);Object.freeze(v);}return v;}
function take<T>(r:Result<T>):T{if(!r.ok)throw Error(r.detail);return r.value;}
function sameConfig(a:ExperimentConfig,b:ExperimentConfig):boolean{
 const h={engineBuildId:'0'.repeat(64),artifactManifestSha256:'0'.repeat(64)};
 return take(runHash({config:a,...h}))===take(runHash({config:b,...h}));
}
function withValue(c:ExperimentConfig,path:string,v:number):ExperimentConfig{
 if(path==='/plant/mpKg'||path==='/plant/hM')return {...c,plant:{...c.plant,[path.slice(7)]:v}};
 if(['/theta0Rad','/disturbanceNm','/capNm'].includes(path))return {...c,[path.slice(1)]:v};
 const parts=path.split('/'),i=Number(parts[2]),l=c.lanes[i]!;
 const g=l.gainSpec;
 const gainSpec=g.sourceId==='BL.GAIN.MANUAL.1'?{...g,gains:{...g.gains,[parts[5]!]:v}}:g.sourceId==='BL.GAIN.CONTINUOUS.1'?{...g,[parts[4]!]:v}:g;
 return {...c,lanes:c.lanes.map((x,j)=>j===i||c.comparisonFactor==='ANTI_WINDUP'?{...x,gainSpec}:x)};
}
function fieldsFor(c:ExperimentConfig):Fields{return freeze(Object.fromEntries(specs(c).map(s=>[s.path,{raw:String(s.angle?radiansToDegrees(s.value):s.value),lastValidSI:s.value,error:null,edited:false}])));}
function validate(template:ExperimentConfig,fields:Fields,revision:number,lastValid:ExperimentConfig|null):Draft{
 const issues:Issue[]=specs(template).flatMap(s=>fields[s.path]?.error?[{field:s.path,detail:fields[s.path]!.error!}]:[]);
 const v=issues.length?null:commitDraft(template);
 if(v&&!v.ok)issues.push({field:v.field,detail:v.detail});
 const c=v?.ok?v.value:null;
 const base=makePreset(template.experimentId);
 return freeze({origin:template.experimentId,template:c??template,fields,canonical:c,lastValid:c??lastValid,issues,revision,edited:!c||!base.ok||!sameConfig(c,base.value)});
}
export function draftFrom(c:ExperimentConfig,revision=0):Draft{return validate(c,fieldsFor(c),revision,null);}
export function editField(d:Draft,path:string,raw:string):Draft{
 const s=specs(d.template).find(s=>s.path===path);if(!s)return d;
 const old=d.fields[path]!;if(old.disabled)return d;
 const n=parseDecimal(raw,s.min,s.max),value=n.ok?s.angle?degreesToRadians(n.value):n.value:old.lastValidSI;
 const error=n.ok?null:n.detail;
 if(raw===old.raw&&error===old.error&&value===old.lastValidSI)return d;
 const fields:Record<string,RawField>={...d.fields,[path]:{raw,lastValidSI:value,error,edited:true}};
 if(d.template.comparisonFactor==='ANTI_WINDUP'&&path.startsWith('/lanes/'))for(const [i] of d.template.lanes.entries())fields[path.replace(/^\/lanes\/\d+\//,'/lanes/'+i+'/')]={raw,lastValidSI:value,error,edited:true};
 const template=n.ok?withValue(d.template,path,value):d.template;
 const changed=error!==old.error||value!==old.lastValidSI||error!==null&&raw!==old.raw;
 return validate(template,fields,d.revision+(changed?1:0),d.lastValid);
}
function changeTemplate(d:Draft,c:ExperimentConfig,blank:readonly string[]=[]):Draft{
 const fields:Record<string,RawField>={...fieldsFor(c)};
 for(const s of specs(c)){const prior=d.fields[s.path];if(prior&&prior.lastValidSI===s.value&&(!s.path.startsWith('/lanes/')||d.template.lanes[Number(s.path.split('/')[2])]?.gainSpec.sourceId===c.lanes[Number(s.path.split('/')[2])]?.gainSpec.sourceId))fields[s.path]=prior;}
 for(const p of blank)if(fields[p])fields[p]={...fields[p]!,raw:'',error:'Enter a complete ASCII decimal number',edited:true};
 return validate(c,fields,d.revision+1,d.lastValid);
}
export function sliderTick(value:number,min:number,step:number,count:number):Readonly<{index:number;approximates:boolean}>{
 if(!Number.isFinite(value)||!Number.isFinite(min)||!Number.isFinite(step)||step<=0||!Number.isSafeInteger(count)||count<0)throw Error('Invalid slider projection');
 const index=Math.max(0,Math.min(count,Math.floor((value-min)/step+.5)));
 return Object.freeze({index,approximates:min+index*step!==value});
}
type Route='#experiment'|'#controller'|'#analysis'|'#theory';
type Preflight=Extract<WorkerOutput,{type:'PREFLIGHT'}>['payload'];
type Preview=Readonly<{status:'NONE'|'PENDING'|'AVAILABLE'|'UNAVAILABLE';revision:number;requestHash:string|null;data:Preflight|null;detail:string|null}>;
type Operation='START'|'PREVIEW'|'IMPORT'|'EXPORT'|'SUBSET';
type Capture=Readonly<{binding:RunBinding;requestHash:string;revision:number;reproduce:boolean;expectedReproduction:string|null}>;
type Active=Readonly<{token:number;kind:Operation;phase:'PREVIEW'|'PREFLIGHT'|'SIMULATE'|'ANALYZE'|'IMPORT'|'EXPORT'|'SUBSET'|'CANCELLING';capture:Capture|null;source:ExperimentResult|null;subset:ComparisonView|null;ids:readonly LaneId[];progress:Progress|null;preflight:Preflight|null;cancelled:boolean}>;
type Evidence=Readonly<{result:ExperimentResult;identity:string;imported:boolean;diagnostic:boolean;downloaded:boolean;subset:ComparisonView|null}>;
type Pending=Readonly<{kind:'DIAGNOSTIC'|'IMPORT'|'REJECTION'|'FAULT';evidence:Evidence|null;detail:string;reports:Preflight|null}>;
type Presentation=Readonly<{route:Route;lane:LaneId;window:WindowId;visible:readonly LaneId[];extent:Extent;stateOffset:number;commandOffset:number;subset:ComparisonView|null;expanded:readonly string[]}>;
type Download=Readonly<{format:'ZIP'|'CSV';status:'NONE'|'BUILDING'|'AVAILABLE'|'DELIVERED_TO_BROWSER'|'FAILED'|'CANCELLED';identity:string|null;bytes:ArrayBuffer|null;filename:string|null;sha256:string|null}>;
type Confirmation=Readonly<{kind:'DRAFT'|'CLEAR'|'OPEN';draft:Draft|null;target:'COMMITTED'|'PENDING'|'ALL'|null}>;
export type Session=Readonly<{build:ClientBinding;mlAvailable:boolean;draft:Draft;preview:Preview;active:Active|null;pendingRun:Capture|null;committed:Evidence|null;pending:Pending|null;presentation:Presentation;replay:Replay;download:Download;confirmation:Confirmation|null;sequence:number;notice:string|null;focusField:string|null}>;
type RenderEvidence=Omit<Evidence,'result'>&Readonly<{result:RenderResult}>;
export type RenderSession=Omit<Session,'committed'|'pending'|'active'>&Readonly<{committed:RenderEvidence|null;pending:(Omit<Pending,'evidence'>&Readonly<{evidence:RenderEvidence|null}>)|null;active:(Omit<Active,'source'>&Readonly<{source:RenderResult|null}>)|null}>;
const evidenceViews=new WeakMap<Evidence,RenderEvidence>(),pendingViews=new WeakMap<Pending,NonNullable<RenderSession['pending']>>(),activeViews=new WeakMap<Active,NonNullable<RenderSession['active']>>();
export function restrictSession(s:Session):RenderSession{
 const evidence=(e:Evidence|null):RenderEvidence|null=>{if(!e)return null;const old=evidenceViews.get(e);if(old)return old;const v=Object.freeze({...e,result:restrictResult(e.result)});evidenceViews.set(e,v);return v;};
 const pending=s.pending?(pendingViews.get(s.pending)??Object.freeze({...s.pending,evidence:evidence(s.pending.evidence)})):null;
 const active=s.active?(activeViews.get(s.active)??Object.freeze({...s.active,source:s.active.source?restrictResult(s.active.source):null})):null;
 if(s.pending&&pending)pendingViews.set(s.pending,pending);if(s.active&&active)activeViews.set(s.active,active);
 return Object.freeze({...s,committed:evidence(s.committed),pending,active});
}
/** Compare all immutable non-replay session fields; never suppress evidence or draft changes. */
export function sameNonReplay(a:RenderSession,b:RenderSession):boolean{
 return a.build===b.build&&a.mlAvailable===b.mlAvailable&&a.draft===b.draft&&a.preview===b.preview&&a.active===b.active&&a.pendingRun===b.pendingRun&&a.committed===b.committed&&a.pending===b.pending&&a.presentation===b.presentation&&a.download===b.download&&a.confirmation===b.confirmation&&a.sequence===b.sequence&&a.notice===b.notice&&a.focusField===b.focusField;
}
const noPreview=(revision:number,status:Preview['status']='NONE',detail:string|null=null):Preview=>({status,revision,requestHash:null,data:null,detail});
const noDownload:Download=freeze({format:'ZIP',status:'NONE',identity:null,bytes:null,filename:null,sha256:null});
const initialPresentation=(r:ExperimentResult|null,route:Route='#experiment',subset:ComparisonView|null=null):Presentation=>({route,lane:r?.lanes.find(l=>l.trace)?.laneId??r?.lanes[0]?.laneId??'lane-1',window:'F',visible:r?.lanes.map(l=>l.laneId)??[],extent:FIT,stateOffset:0,commandOffset:0,subset,expanded:[]});
export function initSession(build:ClientBinding,mlAvailable=false):Session{
 const d=draftFrom(take(makePreset('EXP-02')));
 return freeze({build:{engineBuildId:build.engineBuildId,artifactManifestSha256:build.artifactManifestSha256},mlAvailable,draft:d,preview:noPreview(d.revision,'PENDING'),active:null,pendingRun:null,committed:null,pending:null,presentation:initialPresentation(null),replay:resetReplay(null),download:noDownload,confirmation:null,sequence:0,notice:null,focusField:null});
}
function capture(s:Session,c:ExperimentConfig,reproduce=false):Capture{
 const binding=freeze({config:c,...s.build});return freeze({binding,requestHash:take(runHash(binding)),revision:s.draft.revision,reproduce,expectedReproduction:reproduce?s.committed?.result.reproductionHash??null:null});
}
const differenceCache=new WeakMap<ExperimentConfig,WeakMap<ExperimentConfig,boolean>>();
export function settingsDiffer(s:RenderSession):boolean{if(!s.committed)return false;const a=s.committed.result.config,b=s.draft.canonical;if(!b)return true;let cache=differenceCache.get(a);if(!cache){cache=new WeakMap();differenceCache.set(a,cache);}const prior=cache.get(b);if(prior!==undefined)return prior;const v=!sameConfig(a,b);cache.set(b,v);return v;}
export function readiness(s:RenderSession):Issue|null{
 if(s.draft.issues.length)return s.draft.issues[0]!;
 if(!s.draft.canonical)return {field:null,detail:'Invalid draft'};
 const i=s.draft.canonical.lanes.findIndex(l=>l.gainSpec.sourceId==='BL.GAIN.ML.1');
 return i>=0&&!s.mlAvailable?{field:'/lanes/'+i+'/gainSpec/sourceId',detail:'No approved learned artifact; select an explicit compatible source'}:null;
}
export function headerStatus(s:RenderSession):string{
 if(s.active&&s.active.kind!=='PREVIEW')return s.active.phase;
 if(readiness(s))return 'INVALID';
 return s.committed?(s.committed.diagnostic?'INCOMPLETE':'RESULTS'):s.pending&&s.pending.kind!=='IMPORT'?'INCOMPLETE':'READY';
}
type Effect=
 |{type:'EXECUTE';active:Active;bytes:ArrayBuffer|null;file:File|null}
 |{type:'CANCEL'}
 |{type:'RELEASE';value:ExperimentResult|ArrayBuffer};
export type Event=
 |{type:'EDIT';path:string;raw:string}
 |{type:'PERIOD';tsUs:ExperimentConfig['tsUs']}
 |{type:'STEP';hmaxUs:ExperimentConfig['hmaxUs']}
 |{type:'PRESET';id:ExperimentId}
 |{type:'LANES';factor:ComparisonFactor;lanes:readonly LaneConfig[];blank?:readonly string[]}
 |{type:'SOURCE';lane:LaneId;sourceId:GainSpec['sourceId']}
 |{type:'MANUAL_TERMS';lane:LaneId;terms:'P'|'PI'|'PD'|'PID'}
 |{type:'COPY_GAINS';lane:LaneId;from:LaneId;context:'PREVIEW'|'COMMITTED'}
 |{type:'MOVE_LANE';from:number;to:number}
 |{type:'USE_AS_DRAFT'}
 |{type:'CONFIRM';yes:boolean}
 |{type:'PREVIEW_DUE';revision:number}
 |{type:'RUN'|'REPRODUCE';now:number}
 |{type:'CANCEL'}
 |{type:'IMPORT';bytes:ArrayBuffer;now:number}
 |{type:'IMPORT_FILE';file:File;now:number}
 |{type:'EXPORT';target:'COMMITTED'|'PENDING';format?:'ZIP'|'CSV';includeSubset?:boolean}
 |{type:'SUBSET';ids:readonly LaneId[]}
 |{type:'RESTORE_FULL'}
 |{type:'OPEN_PENDING'}
 |{type:'DISCARD_PENDING'}
 |{type:'CLEAR';target:'COMMITTED'|'PENDING'|'ALL'}
 |{type:'DOWNLOAD_HANDOFF';identity:string;sha256:string}
 |{type:'SUMMARY_READY';token:number;identity:string;bytes:ArrayBuffer;filename:string;sha256:string}
 |{type:'DISCARD_DOWNLOAD'}
 |{type:'PROGRESS';token:number;progress:Progress}
 |{type:'PREFLIGHT';token:number;data:Preflight}
 |{type:'TERMINAL';token:number;response:Result<WorkerOutput>}
 |{type:'ROUTE';route:string;now:number}
 |{type:'VISIBILITY'|'REDUCED_MOTION';active:boolean;now:number}
 |{type:'REPLAY';event:ReplayEvent}
 |{type:'SELECT_LANE';lane:LaneId}
 |{type:'WINDOW';window:WindowId}
 |{type:'LEGEND';lane:LaneId|null}
 |{type:'ZOOM';action:'FIT'|'DETAIL'|'LEFT'|'RIGHT'}
 |{type:'PAGE';kind:'STATE'|'COMMAND';offset:number}
 |{type:'DETAIL';id:string};
export type Transition=Readonly<{state:Session;effects:readonly Effect[]}>;
function full(r:ExperimentResult){return r.comparisonStatus==='COMPLETE'&&r.analysisStatus==='COMPLETE'&&r.lanes.every(l=>l.trace!==null&&l.executionStatus==='TERMINATED');}
const traceBearing=(p:Pending|null)=>!!p?.evidence?.result.lanes.some(l=>l.trace!==null);
function record(r:ExperimentResult,imported=false,subset:ComparisonView|null=null):Evidence{return freeze({result:r,identity:take(sourceIdentity(r)),imported,diagnostic:!full(r),downloaded:false,subset});}
export function reduceSession(s:Session,e:Event):Transition{
 let n:Session=s;const effects:Effect[]=[];
 const update=(p:Partial<Session>)=>{n={...n,...p};};
 const notice=(detail:string)=>update({notice:detail});
 const release=(r:ExperimentResult|ArrayBuffer|null|undefined)=>{if(r)effects.push({type:'RELEASE',value:r});};
 const idle=()=>!n.active&&!n.pendingRun&&!n.confirmation;
 const blocked=()=>traceBearing(n.pending)||n.pending?.kind==='IMPORT'||n.download.bytes!==null;
 const pause=(now:number)=>update({replay:replayReduce(n.replay,{type:'PAUSE',now})});
 const launch=(kind:Operation,c:Capture|null=null,source:ExperimentResult|null=null,subset:ComparisonView|null=null,ids:readonly LaneId[]=[],bytes:ArrayBuffer|null=null,file:File|null=null)=>{
  const a:Active=freeze({token:n.sequence+1,kind,phase:kind==='START'?'PREFLIGHT':kind,capture:c,source,subset,ids:[...ids],progress:null,preflight:null,cancelled:false});
  update({sequence:a.token,active:a,notice:null,focusField:null});effects.push({type:'EXECUTE',active:a,bytes,file});
 };
 const cancel=()=>{if(n.active&&!n.active.cancelled){update({active:{...n.active,cancelled:true,phase:'CANCELLING'}});effects.push({type:'CANCEL'});}};
 const setDraft=(d:Draft)=>{if(d===n.draft)return;
  const changed=d.revision!==n.draft.revision;update({draft:d,focusField:null});
  if(changed){update({preview:noPreview(d.revision,d.canonical?'PENDING':'UNAVAILABLE',d.canonical?null:'Invalid draft')});if(n.active?.kind==='PREVIEW')cancel();}
 };
 const replaceDraft=(d:Draft)=>{if(n.draft.edited)update({confirmation:{kind:'DRAFT',draft:d,target:null}});else setDraft(d);};
 const swap=(v:Evidence)=>{release(n.committed?.result);update({committed:v,pending:null,presentation:initialPresentation(v.result,n.presentation.route,v.subset),replay:resetReplay(v.result),download:noDownload});};
 const clear=(target:'COMMITTED'|'PENDING'|'ALL')=>{
  if(target!=='PENDING'){release(n.committed?.result);update({committed:null,presentation:initialPresentation(null,n.presentation.route),replay:resetReplay(null)});}
  if(target!=='COMMITTED'){release(n.pending?.evidence?.result);update({pending:null});}
  release(n.download.bytes);update({download:noDownload});
 };
 const open=()=>{if(n.pending?.evidence){if(n.download.bytes)release(n.download.bytes);swap(n.pending.evidence);}};
 const run=(c:Capture,now:number)=>{
  if(blocked()){notice('Release pending evidence or download explicitly before starting');return;}
  pause(now);update({preview:noPreview(n.draft.revision,'PENDING')});
  if(n.active?.kind==='PREVIEW'){update({pendingRun:c});cancel();}else launch('START',c);
 };
 // Only typed UI actions and the WorkerClient effect adapter can dispatch here.
 switch(e.type){
  case 'EDIT':if(!n.confirmation)setDraft(editField(n.draft,e.path,e.raw));break;
  case 'PERIOD':case 'STEP':if(!n.confirmation){
   if(e.type==='PERIOD'&&![5000,10000,25000,50000].includes(e.tsUs)||e.type==='STEP'&&![250,500,1000].includes(e.hmaxUs))break;
   const key=e.type==='PERIOD'?'tsUs':'hmaxUs',v=e.type==='PERIOD'?e.tsUs:e.hmaxUs;
   if(n.draft.template[key]!==v)setDraft(validate({...n.draft.template,[key]:v},n.draft.fields,n.draft.revision+1,n.draft.lastValid));
  }break;
  case 'PRESET':if(!n.confirmation){const p=makePreset(e.id);if(p.ok)replaceDraft(draftFrom(p.value,n.draft.revision+1));else notice(p.detail);}break;
  case 'USE_AS_DRAFT':if(!n.confirmation&&n.committed){const c=validateExperimentConfig(n.committed.result.config);if(c.ok)replaceDraft(draftFrom(c.value,n.draft.revision+1));else notice(c.detail);}break;
  case 'LANES':if(!n.confirmation&&e.lanes.length>=1&&e.lanes.length<=4&&e.lanes.every(l=>PUBLIC_GAIN_SOURCE_IDS.includes(l.gainSpec.sourceId)&&ANTI_WINDUP_MODES.includes(l.antiWindup))){
   const lanes=e.lanes.map((l,i)=>({...l,laneId:ids[i]!}));let d=changeTemplate(n.draft,{...n.draft.template,comparisonFactor:e.factor,lanes},e.blank??[]);
   const fields:Record<string,RawField>={...d.fields};for(const [i,l] of e.lanes.entries()){const old=n.draft.template.lanes.findIndex(x=>x.laneId===l.laneId&&JSON.stringify(x.gainSpec)===JSON.stringify(l.gainSpec));if(old<0)continue;for(const [path,v] of Object.entries(n.draft.fields)){const prefix='/lanes/'+old+'/';if(path.startsWith(prefix)){const key='/lanes/'+i+'/'+path.slice(prefix.length);if(fields[key]&&!e.blank?.includes(key))fields[key]=v;}}}d=validate(d.template,fields,d.revision,d.lastValid);
   // Caller specifies replacement specs explicitly; reducer never chooses hidden gains.
   update({confirmation:{kind:'DRAFT',draft:d,target:null}});
  }break;
  case 'SOURCE':if(!n.confirmation&&PUBLIC_GAIN_SOURCE_IDS.includes(e.sourceId)){
   const c=n.draft.template,i=c.lanes.findIndex(l=>l.laneId===e.lane);if(i<0||c.lanes[i]!.gainSpec.sourceId===e.sourceId)break;
   const g:GainSpec=e.sourceId==='BL.GAIN.MANUAL.1'?{sourceId:e.sourceId,gains:{kp:0,ki:0,kd:0}}:e.sourceId==='BL.GAIN.CONTINUOUS.1'?{sourceId:e.sourceId,designMpKg:c.plant.mpKg,designHM:c.plant.hM}:{sourceId:e.sourceId};
   const paths=e.sourceId==='BL.GAIN.MANUAL.1'?['kp','ki','kd'].map(k=>'/lanes/'+i+'/gainSpec/gains/'+k):[];
   const lanes=c.lanes.map((l,j)=>j===i?{...l,gainSpec:g}:l);
   const d=changeTemplate(n.draft,{...c,lanes},paths);update({confirmation:{kind:'DRAFT',draft:d,target:null}});
  }break;
  case 'MANUAL_TERMS':if(!n.confirmation){
   const c=n.draft.template,i=c.lanes.findIndex(l=>l.laneId===e.lane),l=c.lanes[i];if(!l||l.gainSpec.sourceId!=='BL.GAIN.MANUAL.1')break;
   let d=n.draft;const fields:Record<string,RawField>={...d.fields};let template=d.template,changed=false;
   for(const j of c.comparisonFactor==='ANTI_WINDUP'?c.lanes.map((_,j)=>j):[i])for(const k of ['kp','ki','kd'] as const){
    const path='/lanes/'+j+'/gainSpec/gains/'+k,old=fields[path]!,disabled=!e.terms.includes(k[1]!.toUpperCase());
    if(disabled){changed=changed||!old.disabled||old.lastValidSI!==0||old.error!==null;fields[path]={raw:'0',lastValidSI:0,error:null,edited:true,disabled:true};template=withValue(template,path,0);}
    else if(old.disabled){changed=true;fields[path]={raw:'0',lastValidSI:0,error:null,edited:true,disabled:false};}
   }
   if(changed)d=validate(template,fields,d.revision+1,d.lastValid);setDraft(d);
  }break;
  case 'COPY_GAINS':if(!n.confirmation){
   const c=n.draft.template,i=c.lanes.findIndex(l=>l.laneId===e.lane);if(i<0)break;
   const source=e.context==='COMMITTED'?n.committed?.result.resolvedExperiment:n.preview.status==='AVAILABLE'&&n.preview.revision===n.draft.revision?n.preview.data?.resolvedExperiment:null;
   const g=source?.resolvedLanes.find(l=>l.laneId===e.from)?.gain;
   if(!g){notice('No compatible resolved gain triple available');break;}
   const lanes=c.lanes.map((l,j)=>j===i?{...l,gainSpec:{sourceId:'BL.GAIN.MANUAL.1' as const,gains:{...g.gains}}}:l);
   const d=changeTemplate(n.draft,{...c,lanes});const fields:Record<string,RawField>={...d.fields};
   for(const k of ['kp','ki','kd'] as const)fields['/lanes/'+i+'/gainSpec/gains/'+k]={raw:String(g.gains[k]),lastValidSI:g.gains[k],error:null,edited:true};
   update({confirmation:{kind:'DRAFT',draft:validate(d.template,fields,d.revision,d.lastValid),target:null}});
  }break;
  case 'MOVE_LANE':if(!n.confirmation){
   const c=n.draft.template;if(!Number.isInteger(e.from)||!Number.isInteger(e.to)||e.from<0||e.to<0||e.from>=c.lanes.length||e.to>=c.lanes.length||e.from===e.to)break;
   const order=c.lanes.map((_,i)=>i);order.splice(e.to,0,order.splice(e.from,1)[0]!);
   const lanes=order.map((i,j)=>({...c.lanes[i]!,laneId:ids[j]!})),fields:Record<string,RawField>={};
   for(const [k,v] of Object.entries(n.draft.fields)){const m=/^\/lanes\/(\d+)\/(.*)$/.exec(k);fields[m?'/lanes/'+order.indexOf(Number(m[1]))+'/'+m[2]:k]=v;}
   setDraft(validate({...c,lanes},fields,n.draft.revision+1,n.draft.lastValid));
  }break;
  case 'CONFIRM':{const c=n.confirmation;if(!c)break;update({confirmation:null});if(e.yes){
   if(c.kind==='DRAFT'&&c.draft)setDraft(c.draft);
   else if(idle()&&c.kind==='CLEAR'&&c.target)clear(c.target);
   else if(idle()&&c.kind==='OPEN')open();
  }}break;
  case 'PREVIEW_DUE':if(idle()&&!blocked()&&n.draft.canonical&&e.revision===n.draft.revision&&n.preview.status==='PENDING'){
   const c=capture(n,n.draft.canonical);update({preview:{...noPreview(e.revision,'PENDING'),requestHash:c.requestHash}});launch('PREVIEW',c);
  }break;
  case 'RUN':case 'REPRODUCE':{
   if(n.confirmation||n.pendingRun||n.active&&n.active.kind!=='PREVIEW')break;
   if(e.type==='RUN'){const issue=readiness(n);if(issue){update({notice:issue.detail,focusField:issue.field});break;}run(capture(n,n.draft.canonical!),e.now);}
   else if(n.committed){const r=n.committed.result;if(!r.resolvedExperiment||!r.reproductionHash||r.engineBuildId!==n.build.engineBuildId||r.resolvedExperiment.artifactManifestSha256!==n.build.artifactManifestSha256){notice('Original evidence is not compatible for reproduction');break;}run(capture(n,r.config,true),e.now);}
  }break;
  case 'CANCEL':if(n.pendingRun)update({pendingRun:null});cancel();break;
  case 'IMPORT_FILE':if(idle()&&!blocked()&&typeof File!=='undefined'&&e.file instanceof File&&e.file.size>=22&&e.file.size<=ZIP_BYTE_LIMIT){pause(e.now);launch('IMPORT',null,null,null,[],null,e.file);}else notice('Import unavailable: active operation, evidence slot or byte limit');break;
  case 'IMPORT':if(idle()&&!blocked()&&e.bytes instanceof ArrayBuffer&&e.bytes.byteLength>=22&&e.bytes.byteLength<=ZIP_BYTE_LIMIT){pause(e.now);launch('IMPORT',null,null,null,[],e.bytes);}else notice('Import unavailable: active operation, evidence slot or byte limit');break;
  case 'EXPORT':if(idle()&&!n.download.bytes){
   const v=e.target==='PENDING'?n.pending?.evidence:n.committed;
   if(!v){notice('No evidence selected');break;}
   if(n.pending?.evidence&&n.committed){notice('Two retained evidence sets; explicitly release one before export');break;}
   const format=e.format??'ZIP',subset=format==='ZIP'&&e.includeSubset===true?(e.target==='COMMITTED'?n.presentation.subset:v.subset):null;
   update({download:{...noDownload,format,status:'BUILDING',identity:v.identity}});launch('EXPORT',null,v.result,subset);
  }break;
  case 'SUBSET':if(idle()&&!blocked()&&n.committed&&!n.committed.diagnostic){
   const ids=n.committed.result.lanes.map(l=>l.laneId).filter(id=>e.ids.includes(id));
   if(ids.length<2||ids.length>=n.committed.result.lanes.length||ids.length!==e.ids.length){notice('Choose an explicit proper subset of at least two lanes');break;}
   launch('SUBSET',null,n.committed.result,null,ids);
  }break;
  case 'RESTORE_FULL':if(idle())update({presentation:{...n.presentation,subset:null}});break;
  case 'OPEN_PENDING':if(idle()&&n.pending?.evidence&&(n.pending.kind==='IMPORT'||n.pending.evidence.result.lanes.some(l=>l.trace)))update({confirmation:{kind:'OPEN',draft:null,target:null}});break;
  case 'DISCARD_PENDING':if(idle()){if(n.download.identity===n.pending?.evidence?.identity){release(n.download.bytes);update({download:noDownload});}release(n.pending?.evidence?.result);update({pending:null});}break;
  case 'CLEAR':if(idle()){
   const unexported=e.target!=='PENDING'&&n.committed&&!n.committed.downloaded||e.target!=='COMMITTED'&&n.pending?.evidence&&!n.pending.evidence.downloaded;
   if(unexported)update({confirmation:{kind:'CLEAR',draft:null,target:e.target}});else clear(e.target);
  }break;
  case 'DOWNLOAD_HANDOFF':if(idle()&&n.download.status==='AVAILABLE'&&n.download.identity===e.identity&&n.download.sha256===e.sha256){
   release(n.download.bytes);update({download:{...n.download,status:'DELIVERED_TO_BROWSER',bytes:null}});
   if(n.download.format==='ZIP'&&n.committed?.identity===e.identity)update({committed:{...n.committed,downloaded:true}});
   if(n.download.format==='ZIP'&&n.pending?.evidence?.identity===e.identity)update({pending:{...n.pending,evidence:{...n.pending.evidence,downloaded:true}}});
  }break;
  case 'SUMMARY_READY':if(n.active?.token===e.token&&n.active.kind==='EXPORT'&&n.download.format==='CSV'&&n.download.identity===e.identity&&!n.active.cancelled){update({active:null,download:{format:'CSV',status:'AVAILABLE',identity:e.identity,bytes:e.bytes,filename:e.filename,sha256:e.sha256}});}break;
  case 'DISCARD_DOWNLOAD':if(idle()){release(n.download.bytes);update({download:noDownload});}break;
  case 'PREFLIGHT':if(n.active?.token===e.token&&n.active.kind==='START'){update({active:{...n.active,preflight:e.data,phase:n.active.cancelled?'CANCELLING':e.data.resolvedExperiment?'SIMULATE':'PREFLIGHT'}});}break;
  case 'PROGRESS':if(n.active?.token===e.token&&!n.active.cancelled){
   const a=n.active;update({active:{...a,progress:e.progress,phase:a.kind==='START'&&['PREFLIGHT','SIMULATE','ANALYZE'].includes(e.progress.phase)?e.progress.phase as Active['phase']:a.phase}});
  }break;
  case 'TERMINAL':{
   const a=n.active;if(!a||a.token!==e.token)break;update({active:null});
   const r=e.response;
   if(a.kind==='PREVIEW'){
    if(a.capture?.revision===n.draft.revision&&!n.pendingRun){
     const p=r.ok&&r.value.type==='PREVIEW_RESULT'&&r.value.requestHash===a.capture.requestHash&&r.value.payload.draftRevision===a.capture.revision?r.value.payload:null;
     update({preview:{status:p?'AVAILABLE':'UNAVAILABLE',revision:n.draft.revision,requestHash:a.capture.requestHash,data:p?{preflightReports:p.preflightReports,resolvedExperiment:p.resolvedExperiment}:null,detail:p?null:r.ok?'Preview cancelled or unavailable':r.detail}});
    }
    if(n.pendingRun){const c=n.pendingRun;update({pendingRun:null});launch('START',c);}break;
   }
   if(!r.ok){notice(r.detail);if(a.kind==='START')update({pending:{kind:'FAULT',evidence:null,detail:r.detail,reports:a.preflight}});if(a.kind==='EXPORT')update({download:{...n.download,status:r.code==='CANCELLED'?'CANCELLED':'FAILED'}});break;}
   const m=r.value;
   if(a.kind==='START'&&(m.type==='RESULT'||m.type==='FAULT'||m.type==='CANCELLED')){
    const result=m.payload.result;
    if(result&&a.capture&&result.requestHash===a.capture.requestHash){
     if(full(result)&&m.type==='RESULT'&&(!a.capture.reproduce||result.reproductionHash===a.capture.expectedReproduction)){swap(record(result));if(a.cancelled)notice('Run completed before cancellation took effect');}
     else if(result.lanes.some(l=>l.trace)){update({pending:{kind:'DIAGNOSTIC',evidence:record(result),detail:a.capture.reproduce&&result.reproductionHash!==a.capture.expectedReproduction?'Reproduction identity differs':'Incomplete execution or analysis',reports:a.preflight}});}
     else{release(result);update({pending:{kind:'REJECTION',evidence:null,detail:result.diagnostics.join('; ')||'No trajectory executed',reports:{preflightReports:result.lanes.map(l=>({laneId:l.laneId,preflight:l.preflight})),resolvedExperiment:result.resolvedExperiment}}});}
    }else{release(result);update({pending:{kind:'FAULT',evidence:null,detail:m.type==='FAULT'?m.payload.detail:'No accepted prefix returned',reports:a.preflight}});}
   }else if(a.kind==='IMPORT'&&m.type==='IMPORT_RESULT'){
    const v=record(m.payload.result,true,m.payload.subset);update({pending:{kind:'IMPORT',evidence:v,detail:'Review validated imported evidence',reports:null}});
   }else if(a.kind==='SUBSET'&&m.type==='SUBSET_RESULT'&&n.committed?.identity===m.payload.evidenceIdentity){update({presentation:{...n.presentation,subset:m.payload.view,window:'C'}});}
   else if(a.kind==='EXPORT'&&m.type==='EXPORT_RESULT'&&n.download.identity===m.payload.evidenceIdentity){update({download:{format:'ZIP',status:'AVAILABLE',identity:m.payload.evidenceIdentity,bytes:m.payload.bytes,filename:m.payload.filename,sha256:m.payload.sha256}});}
   else{notice(m.type==='FAULT'?m.payload.detail:m.type==='CANCELLED'?'Operation cancelled':'Unexpected terminal response');if(a.kind==='EXPORT')update({download:{...n.download,status:m.type==='CANCELLED'?'CANCELLED':'FAILED'}});}
  }break;
  case 'ROUTE':{const route=(['#experiment','#controller','#analysis','#theory'].includes(e.route)?e.route:'#experiment') as Route;if(route!==e.route&&e.route!=='')notice('Unknown route; showing experiment');if(route==='#theory')pause(e.now);update({presentation:{...n.presentation,route}});}break;
  case 'VISIBILITY':case 'REDUCED_MOTION':if(e.active)pause(e.now);break;
  case 'REPLAY':if(n.committed&&!(e.event.type==='PLAY'&&(n.active?.kind==='START'||n.presentation.route==='#theory')))update({replay:replayReduce(n.replay,e.event)});break;
  case 'SELECT_LANE':if(n.committed?.result.lanes.some(l=>l.laneId===e.lane))update({presentation:{...n.presentation,lane:e.lane,stateOffset:0,commandOffset:0}});break;
  case 'WINDOW':if(e.window!=='C'||(n.committed?.result.lanes.length??0)>=2)update({presentation:{...n.presentation,window:e.window}});break;
  case 'LEGEND':{const all=n.committed?.result.lanes.map(l=>l.laneId)??[];if(e.lane===null)update({presentation:{...n.presentation,visible:all}});else if(all.includes(e.lane))update({presentation:{...n.presentation,visible:all.filter(id=>id===e.lane?!n.presentation.visible.includes(id):n.presentation.visible.includes(id))}});}break;
  case 'ZOOM':update({presentation:{...n.presentation,extent:zoom(n.presentation.extent,e.action,n.replay.cursorS)}});break;
  case 'PAGE':{const t=n.committed?.result.lanes.find(l=>l.laneId===n.presentation.lane)?.trace,total=e.kind==='STATE'?t?.counts.stateCount:t?.counts.commandCount;if(total!==undefined&&Number.isSafeInteger(e.offset)&&e.offset>=0&&e.offset%100===0&&e.offset<Math.max(1,total))update({presentation:{...n.presentation,[e.kind==='STATE'?'stateOffset':'commandOffset']:e.offset}});}break;
  case 'DETAIL':if(e.id.length<=64&&n.presentation.expanded.length<64||n.presentation.expanded.includes(e.id))update({presentation:{...n.presentation,expanded:n.presentation.expanded.includes(e.id)?n.presentation.expanded.filter(id=>id!==e.id):[...n.presentation.expanded,e.id]}});break;
 }
 return Object.freeze({state:freeze(n),effects:Object.freeze(effects)});
}
/** One effect runner, one session. No asynchronous callback mutates state.
 * Transport independently validates generation, request ID/hash and payload.
 * Local monotonic tokens bind effects even while a preview is being superseded.
 */
export class SessionController{
 private current:Session;private timer:ReturnType<typeof setTimeout>|null=null;private timerRevision:number|null=null;private closed=false;private listeners=new Set<(s:Session)=>void>();
 constructor(private readonly client:WorkerClient,build:ClientBinding,mlAvailable=false){this.current=initSession(build,mlAvailable);this.schedule();}
 get state(){return this.current;}
 get resources(){return this.client.resources;}
 get startObservation(){return this.client.startObservation;}
 subscribe(fn:(s:Session)=>void){this.listeners.add(fn);return ()=>this.listeners.delete(fn);}
 dispatch(e:Event){
  if(this.closed)return;const t=reduceSession(this.current,e);if(t.state===this.current&&t.effects.length===0)return;this.current=t.state;
  for(const x of t.effects)this.effect(x);
  this.schedule();for(const fn of this.listeners){try{fn(this.current);}catch{/* observer cannot alter state */}}
 }
 private schedule(){
  const s=this.current,eligible=!this.closed&&!s.active&&!s.pendingRun&&!s.confirmation&&!traceBearing(s.pending)&&s.pending?.kind!=='IMPORT'&&!s.download.bytes&&s.preview.status==='PENDING'&&s.draft.canonical!==null;
  if(eligible&&this.timer!==null&&this.timerRevision===s.draft.revision)return;
  if(this.timer!==null)clearTimeout(this.timer);this.timer=null;this.timerRevision=null;
  if(eligible){const revision=s.draft.revision;this.timerRevision=revision;this.timer=setTimeout(()=>{this.timer=null;this.timerRevision=null;this.dispatch({type:'PREVIEW_DUE',revision});},200);}
 }
 private effect(e:Effect){
  if(e.type==='RELEASE'){if(!(e.value instanceof ArrayBuffer))revokeResult(e.value);this.client.release(e.value);return;}
  if(e.type==='CANCEL'){this.client.cancel();return;}
  const a=e.active,token=a.token,events:ClientEvents={progress:progress=>this.dispatch({type:'PROGRESS',token,progress}),preflight:data=>this.dispatch({type:'PREFLIGHT',token,data})};
  const readImport=async():Promise<Result<WorkerOutput>>=>{
   const bytes=e.file?await e.file.arrayBuffer():e.bytes!;
   if(this.closed||this.current.active?.token!==token||this.current.active.cancelled)return {ok:false,code:'CANCELLED',field:null,detail:'Import cancelled before transfer'};
   return this.client.import(bytes,events);
  };
  const perform=async()=>{try{
   const r=a.kind==='START'?await this.client.start(a.capture!.binding,events):a.kind==='PREVIEW'?await this.client.preview(a.capture!.binding,a.capture!.revision,events):a.kind==='IMPORT'?await readImport():a.kind==='EXPORT'?await this.client.export(a.source!,a.subset,events):await this.client.subset(a.source!,a.ids,events);
   if(!this.closed&&this.current.active?.token===token&&a.kind==='EXPORT'&&this.current.download.format==='CSV'&&r.ok&&r.value.type==='EXPORT_RESULT'){
    const zip=r.value.payload;
    const stopped=()=>this.closed||this.current.active?.token!==token||this.current.active.cancelled;
    try{
     const csv=await extractGeneratedSummary(zip.bytes,{cancelled:stopped});
     if(stopped()){this.dispatch({type:'TERMINAL',token,response:{ok:false,code:'CANCELLED',field:null,detail:'Summary preparation cancelled'}});return;}
     if(!csv.ok){this.dispatch({type:'TERMINAL',token,response:csv});return;}
     const b=csv.value.bytes;
     if(!(b.buffer instanceof ArrayBuffer)||b.byteOffset!==0||b.byteLength!==b.buffer.byteLength)throw Error('Summary buffer not compact');
     this.client.release(zip.bytes);
     this.client.retainGeneratedSummary(b.buffer);
     this.dispatch({type:'SUMMARY_READY',token,identity:zip.evidenceIdentity,bytes:b.buffer,filename:zip.filename.replace(/-evidence\.zip$/,'-summary.csv'),sha256:csv.value.sha256});
    }finally{this.client.release(zip.bytes);}
   }else if(!this.closed&&this.current.active?.token===token)this.dispatch({type:'TERMINAL',token,response:r});
   else if(r.ok){const m=r.value;if('result' in m.payload&&m.payload.result)this.client.release(m.payload.result);if(m.type==='EXPORT_RESULT')this.client.release(m.payload.bytes);}
  }catch(error){this.dispatch({type:'TERMINAL',token,response:{ok:false,code:'ENGINE_FAULT',field:null,detail:String(error)}});}};
  void perform();
 }
 dispose(){this.closed=true;if(this.timer!==null)clearTimeout(this.timer);this.timer=null;this.listeners.clear();if(this.current.committed)revokeResult(this.current.committed.result);if(this.current.pending?.evidence)revokeResult(this.current.pending.evidence.result);this.client.dispose();this.current=initSession(this.current.build,this.current.mlAvailable);}
}
