import {describe,it,expect,beforeAll} from 'vitest';
import {deflateSync,zipSync} from 'fflate';
import type {Result,ExperimentResult,ExperimentConfig,ResolvedExperiment,ResolvedGain,RunHeader,LaneResult,PreflightReport,ComparisonView} from '../../src/core/contracts.js';
import {encodeCsv,decodeCsv,numberCell,integerCell,booleanCell,textCell,CSV_HEADERS} from '../../src/evidence/csv.js';
import {packZip,unpackZip,inflateBounded,exportEvidence,importEvidence,crc32} from '../../src/evidence/package.js';
import {json,decodeJson} from '../../src/evidence/schema.js';
import type {EvidenceContext,Manifest} from '../../src/evidence/schema.js';
import {sha256,canonicalSha256} from '../../src/core/sha256.js';
import {EVIDENCE_JSON_LIMITS} from '../../src/core/strictJson.js';
import {makePreset} from '../../src/experiments/presets.js';
import {commitDraft} from '../../src/experiments/config.js';
import {createPlant} from '../../src/physics/plant.js';
import {analyzeStability} from '../../src/control/stability.js';
import {runLane} from '../../src/runtime/runLane.js';
import {analyzeTrace} from '../../src/analysis/metrics.js';
import {deriveSubset} from '../../src/analysis/comparison.js';
const enc=new TextEncoder(),dec=new TextDecoder();
function get<T>(r:Result<T>):T{if(!r.ok)throw Error(r.code+': '+r.detail);return r.value;}
const hash=(v:unknown)=>get(canonicalSha256(v,EVIDENCE_JSON_LIMITS));
const h={yieldTask:async()=>{}};
describe('Strict typed CSV',()=>{
 it('full precision, negative numeric values and formula escaping',async()=>{
  const rows=[[-1.2345678901234567,true,' =1+1'],[Number.MIN_VALUE,false,'a,"b"\r\nc']] as const;
  const b=await encodeCsv(['x','b','t'],rows,2,h);const actual:string[][]=[];
  expect(await decodeCsv(b,['x','b','t'],2,r=>actual.push([...r]),h)).toBe(2);
  expect(numberCell(actual[0]![0]!)).toBe(rows[0][0]);expect(numberCell(actual[1]![0]!)).toBe(Number.MIN_VALUE);
  expect(actual[0]![2]).toBe("' =1+1");expect(actual[1]![2]).toBe(rows[1][2]);expect(booleanCell(actual[0]![1]!)).toBe(1);
  expect(textCell('@cmd')).toBe("'@cmd");expect(textCell('\tcmd')).toBe("'\tcmd");
 });
 it.each(['NaN','Infinity','01','1.0','-0','1e999',' 1','0x10','+1','1e0','1e-999'])('rejects ambiguous numeric token %s',s=>expect(()=>numberCell(s)).toThrow());
 it('integer and boolean exactness',()=>{expect(integerCell('8000000',8000000)).toBe(8000000);expect(()=>integerCell('1.5',4)).toThrow();expect(()=>booleanCell('True')).toThrow();});
 it.each(['x,y\n1,2\n','x,y\r\n1,2','x,y\r\n"1,2\r\n','x,y\r\n"1"x,2\r\n','x,y\r\n1,2,3\r\n','x,y\r\n1\r\n','y,x\r\n1,2\r\n'])('rejects malformed CSV %#',async s=>{await expect(decodeCsv(enc.encode(s),['x','y'],1,()=>{},h)).rejects.toThrow();});
 it('rejects BOM, invalid UTF8 and excess rows',async()=>{
  for(const b of [enc.encode('\ufeffx\r\n1\r\n'),new Uint8Array([120,13,10,255,13,10]),enc.encode('x\r\n1\r\n2\r\n')])await expect(decodeCsv(b,['x'],1,()=>{},h)).rejects.toThrow();
 });
});
describe('Restricted ZIP32 and bounded DEFLATE',()=>{
 const payload=enc.encode('physical trace\r\n'.repeat(1000));
 it('stored and compressed roundtrip and CRC known answer',async()=>{
  expect(crc32(enc.encode('123456789'))).toBe(0xcbf43926);
  const b=await packZip(new Map([['README.txt',payload],['manifest.json',enc.encode('{}')]]),h);
  const members=await unpackZip(b,h);expect(members.get('README.txt')).toEqual(payload);expect(dec.decode(members.get('manifest.json'))).toBe('{}');
 });
 it.each([0,1,6,9] as const)('raw DEFLATE level %s exact consumption',async level=>{
  const z=deflateSync(payload,{level});expect(await inflateBounded(z,payload.length,h)).toEqual(payload);
  await expect(inflateBounded(z,payload.length-1,h)).rejects.toThrow();await expect(inflateBounded(z,payload.length+1,h)).rejects.toThrow();
  const extra=new Uint8Array(z.length+1);extra.set(z);await expect(inflateBounded(extra,payload.length,h)).rejects.toThrow();
 });
 it('rejects traversal and unlisted members',async()=>{
  for(const name of ['../README.txt','/README.txt','lanes/lane-9/header.json','evil.exe'])await expect(unpackZip(zipSync({[name]:payload}),h)).rejects.toThrow();
 });
 it('rejects CRC mismatch, trailing bytes, flags, local-name mismatch and multi-disk',async()=>{
  const b=await packZip(new Map([['README.txt',enc.encode('abc')]]),h),end=b.length-22;
  const mutations=[(a:Uint8Array)=>{a[30]=65;},(a:Uint8Array)=>{a[6]=1;},(a:Uint8Array)=>{a[end+4]=1;},(a:Uint8Array)=>{a[40]=a[40]!^1;}];
  for(const f of mutations){const a=b.slice();f(a);await expect(unpackZip(a,h)).rejects.toThrow();}
  const trailing=new Uint8Array(b.length+1);trailing.set(b);await expect(unpackZip(trailing,h)).rejects.toThrow();
 });
 it('rejects oversized declared member before extraction',async()=>{
  const b=await packZip(new Map([['README.txt',payload]]),h),v=new DataView(b.buffer),c=v.getUint32(b.length-6,true);
  v.setUint32(c+24,33*1024*1024,true);await expect(unpackZip(b,h)).rejects.toThrow();
 });
 it('cancellation while inflating',async()=>{let stop=false;await expect(inflateBounded(deflateSync(enc.encode('a'.repeat(200000))),200000,{cancelled:()=>stop,yieldTask:async()=>{stop=true;}})).rejects.toThrow('cancelled');});
});
const build='a'.repeat(64),baseline='b'.repeat(64),artifact='c'.repeat(64);
async function fixture():Promise<{result:ExperimentResult;ctx:EvidenceContext;subset:ComparisonView}>{
 const config=get(commitDraft({...get(makePreset('EXP-01')),theta0Rad:25*Math.PI/180,tsUs:50000,lanes:[0,1,2].map((kp,i)=>({laneId:'lane-'+(i+1),gainSpec:{sourceId:'BL.GAIN.MANUAL.1',gains:{kp,ki:0,kd:0}},antiWindup:'CONDITIONAL'}))}));
 const plantDefinition=get(createPlant(config.plant)),resolvedLanes=config.lanes.map(l=>{
  if(l.gainSpec.sourceId!=='BL.GAIN.MANUAL.1')throw Error('invalid fixture');
  const gain:ResolvedGain={sourceId:l.gainSpec.sourceId,gains:l.gainSpec.gains,targetId:null,targetVersion:null,designMpKg:null,designHM:null,designScale:null,designArtifactSha256:null,modelArtifactSha256:null,admissibility:'ACCEPTED'};
  return {laneId:l.laneId,gain,antiWindup:l.antiWindup,stability:get(analyzeStability(plantDefinition,gain.gains,config.tsUs))};
 });
 const re:ResolvedExperiment={config,plantDefinition,resolvedLanes,artifactManifestSha256:artifact,engineBuildId:build};
 const reports:PreflightReport[]=resolvedLanes.map(r=>({status:'ACCEPTED',code:null,detail:null,mlReason:null,predictedGains:null,stability:r.stability,resolvedGain:r.gain,rawFeatures:null,canonicalFeatures:null,featureKey:null}));
 const requestId='evidence-test',requestHash=hash({config,engineBuildId:build,artifactManifestSha256:artifact}),reproductionHash=hash(re);
 const lanes:LaneResult[]=[];
 for(const [i,r] of resolvedLanes.entries()){
  const header:RunHeader={schemaId:'BL.TRACE.1',schemaVersion:'1.0.0',requestId,runId:requestId+':'+r.laneId,laneId:r.laneId,requestHash,reproductionHash,resolvedExperiment:re,units:{},profileIds:{}};
  const run=i===2?null:await runLane(header,h);
  if(i<2&&(!run?.trace||run.terminalReason!=='TILT_LIMIT'))throw Error(run?.executionDiagnostic??'Fixture trace failure');
  lanes.push({laneId:r.laneId,preflight:reports[i]!,executionStatus:run?.executionStatus??'NOT_EXECUTED',terminalReason:run?.terminalReason??null,executionDiagnostic:run?.executionDiagnostic??null,trace:run?.trace??null,stability:r.stability,metrics:[],initialSettling:null,recovery:null,analysisStatus:'NOT_APPLICABLE',analysisDiagnostic:null});
 }
 for(let i=0;i<lanes.length;i++){const l=lanes[i]!;if(l.trace)lanes[i]={...l,...await analyzeTrace(l.trace,lanes.map(x=>x.trace),h)};}
 const result:ExperimentResult={requestId,requestHash,reproductionHash,config,resolvedExperiment:re,lanes,comparisonStatus:'INCOMPLETE',diagnostics:['fixture not executed'],engineBuildId:build,analysisStatus:'INCOMPLETE',analysisDiagnostic:'fixture partial comparison'};
 const ctx:EvidenceContext={engineBuildId:build,baselineManifestSha256:baseline,artifactManifestSha256:artifact,preflight:async(c:ExperimentConfig)=>hash(c)===hash(config)?{ok:true,value:{resolvedExperiment:re,reports}}:{ok:false,code:'INVALID_CONFIGURATION',field:null,detail:'fixture config mismatch'}};
 return {result,ctx,subset:get(await deriveSubset(result,['lane-2','lane-1'],h))};
}
describe('Full evidence transaction and semantic attacks',()=>{
 let f:Awaited<ReturnType<typeof fixture>>,bytes:Uint8Array;
 beforeAll(async()=>{f=await fixture();bytes=get(await exportEvidence(f.result,f.ctx,f.subset,h)).bytes;},120000);
 async function altered(path:string,mutate:(b:Uint8Array)=>Uint8Array):Promise<Uint8Array>{
  const files=await unpackZip(bytes,h),b=mutate(files.get(path)!);files.set(path,b);
  const m=decodeJson(files.get('manifest.json')!) as Manifest;
  files.set('manifest.json',json({...m,members:m.members.map(x=>x.path===path?{...x,bytes:b.length,sha256:sha256(b)}:x)}));
  return packZip(files,h);
 }
 it('original and subset roundtrip with all original lanes, no fabricated trace',async()=>{
  const imported=get(await importEvidence(bytes,f.ctx,h));expect(imported.imported).toBe(true);
  expect(imported.result.reproductionHash).toBe(f.result.reproductionHash);expect(imported.result.lanes[2]?.trace).toBeNull();
  expect(imported.result.lanes[0]?.trace?.segments).toEqual(f.result.lanes[0]?.trace?.segments);
  expect(imported.result.lanes[0]?.metrics).toEqual(f.result.lanes[0]?.metrics);expect(imported.subset).toEqual(f.subset);
 },60000);
 it('incompatible build refuses before preflight',async()=>{
  const r=await importEvidence(bytes,{...f.ctx,engineBuildId:'d'.repeat(64)},h);expect(r).toMatchObject({ok:false,code:'INCOMPATIBLE_ARTIFACT'});
 });
 it('changed metric with recomputed hash does not pass semantic verification',async()=>{
  const b=await altered('lanes/lane-1/metrics.json',raw=>{const m=structuredClone(decodeJson(raw)) as {metrics:{id:string;value:number|null}[]};const row=m.metrics.find(x=>x.id==='ise'&&x.value!==null)!;row.value=row.value!+1;return json(m);});
  expect((await importEvidence(b,f.ctx,h)).ok).toBe(false);
 },60000);
 it('changed accepted state with recomputed hash is rejected',async()=>{
  const b=await altered('lanes/lane-1/states.csv',raw=>{const rows=dec.decode(raw).split('\r\n');rows[1]='0,0,0';return enc.encode(rows.join('\r\n'));});
  expect((await importEvidence(b,f.ctx,h)).ok).toBe(false);
 });
 it('forged subset identity is rejected after rehash',async()=>{
  const b=await altered('subset.json',raw=>json({...decodeJson(raw) as ComparisonView,subsetId:'0'.repeat(64)}));expect((await importEvidence(b,f.ctx,h)).ok).toBe(false);
 },60000);
 it('summary cannot diverge from original numerical evidence',async()=>{
  const b=await altered('summary.csv',raw=>enc.encode(dec.decode(raw).replace(CSV_HEADERS.summary.join(','),'bad_header')));expect((await importEvidence(b,f.ctx,h)).ok).toBe(false);
 },60000);
 it('cancelled import or export publishes no successful transaction',async()=>{
  expect(await importEvidence(bytes,f.ctx,{cancelled:()=>true})).toMatchObject({ok:false,code:'CANCELLED'});
  expect(await exportEvidence(f.result,f.ctx,null,{cancelled:()=>true})).toMatchObject({ok:false,code:'CANCELLED'});
 });
});
