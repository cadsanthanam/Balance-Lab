import {describe,it,expect} from 'vitest';
import fixedArtifact from '../../models/fixed-minimax.json';
import type {Result,TraceStore} from '../../src/core/contracts.js';
import {FIXED_ARTIFACT_SHA256,validateFixedDesign,searchFixedPeriod,isValidatedFixedDesign} from '../../src/control/fixedDesign.js';
import {resolveClassicalGain} from '../../src/control/classicalGainResolver.js';
import {createPlant} from '../../src/physics/plant.js';
import {sha256} from '../../src/core/sha256.js';
import {cases,caseListHash,diagnostics,classicalShard,SOURCES,PERIODS} from '../../src/qualification/scenarios.js';
import {makeIdentity,runClassicalCase,runDiagnostic} from '../../src/qualification/classical.js';
import type {BenchmarkRow} from '../../src/qualification/classical.js';
import {classicalReport,percentile,determinate,auditBenchmarkRows,inspectShard} from '../../src/qualification/report.js';
import type {ShardBinding,ShardEnvelope} from '../../src/qualification/report.js';
import {validateExperimentConfig} from '../../src/experiments/config.js';
const get=<T>(r:Result<T>):T=>{if(!r.ok)throw Error(r.detail);return r.value;};
const bytes=new TextEncoder().encode(JSON.stringify(fixedArtifact));
const fixed=get(validateFixedDesign(bytes));
const identity=makeIdentity('a'.repeat(64),'b'.repeat(64),fixed);
describe('Preregistered classical qualification',()=>{
 it('artifact bytes, exact candidate cardinality, eligibility and immutable admission',()=>{
  expect(sha256(bytes)).toBe(FIXED_ARTIFACT_SHA256);expect(fixed.rows.map(r=>r.eligibleCount)).toEqual([29,29,27,23]);expect(fixed.rows.every(r=>r.candidates.length===32)).toBe(true);
  expect(isValidatedFixedDesign(fixed)).toBe(true);expect(isValidatedFixedDesign({...fixed})).toBe(false);
  const bad=bytes.slice();bad[0]=bad[0]!^1;expect(validateFixedDesign(bad).ok).toBe(false);expect(validateFixedDesign(bytes,'0'.repeat(64)).ok).toBe(false);
 });
 for(const tsUs of PERIODS)it('independent minimax candidate parity '+tsUs,()=>{
  const r=get(searchFixedPeriod(tsUs)),ind=fixed.rows.find(x=>x.tsUs===tsUs)!;
  expect([r.designMpKg,r.designHM,r.designScale,r.eligibleCount]).toEqual([ind.designMpKg,ind.designHM,ind.designScale,ind.eligibleCount]);
  for(const [j,c] of r.candidates.entries()){const d=ind.candidates[j]!;expect(c.status).toBe(d.status);
   for(const k of ['kp','ki','kd'] as const)expect(Math.abs(c.gains[k]-d.gains[k])).toBeLessThanOrEqual(Math.max(1e-7,1e-8*Math.abs(d.gains[k])));
   if(c.objective!==null&&d.objective!==null)expect(Math.abs(c.objective-d.objective)).toBeLessThanOrEqual(1e-8);
  }
  const a=get(createPlant({modelId:'BL.PENDULUM.FIXED_PIVOT.1',modelVersion:'1.0.0',mpKg:.1,hM:.375}));
  const b=get(createPlant({...a.config,mpKg:.7,hM:.525}));
  const spec={sourceId:'BL.GAIN.FIXED_MINIMAX.1'} as const;
  const x=get(resolveClassicalGain(spec,a,tsUs,fixed)),y=get(resolveClassicalGain(spec,b,tsUs,fixed));
  expect(x).toEqual(y);expect(x.designArtifactSha256).toBe(FIXED_ARTIFACT_SHA256);expect(resolveClassicalGain(spec,a,tsUs,{...fixed}).ok).toBe(false);
 },180000);
 it('exact frozen grid IDs, order, disjoint held-out plants and retained zero-mass equivalence',()=>{
  const cs=cases();expect(cs).toHaveLength(1980);expect(new Set(cs.map(c=>c.id)).size).toBe(1980);
  expect(cs[0]).toMatchObject({id:'PRIMARY-T05000-0001',mpKg:.1,hM:.375,thetaDeg:-25,dNm:-5,capNm:2});
  expect(cs[359]).toMatchObject({id:'PRIMARY-T05000-0360',mpKg:.7,hM:.525,thetaDeg:25,dNm:5,capNm:20});
  expect(cs[1440]).toMatchObject({id:'COVERAGE-T05000-0001',mpKg:0,hM:.3,thetaDeg:-8,dNm:-1.5,capNm:2});
  for(const t of PERIODS){expect(cs.filter(c=>c.tsUs===t&&c.dataset==='PRIMARY')).toHaveLength(360);expect(cs.filter(c=>c.tsUs===t&&c.dataset==='COVERAGE')).toHaveLength(135);}
  expect(cs.filter(c=>c.dataset==='PRIMARY').every(c=>![0,.2,.4,.6,.8].includes(c.mpKg))).toBe(true);
  expect(cs.filter(c=>c.dataset==='COVERAGE'&&c.mpKg===0)).toHaveLength(216);expect(get(caseListHash())).toMatch(/^[a-f0-9]{64}$/);
 });
 it('all twenty shards partition the exact frozen registry without overlap',()=>{
  const all=PERIODS.flatMap(period=>[0,1,2,3,4].flatMap(shard=>classicalShard(period,shard)));
  expect(all).toHaveLength(1980);expect(new Set(all.map(c=>c.id)).size).toBe(1980);
  expect([...all].sort((a,b)=>a.id.localeCompare(b.id))).toEqual([...cases()].sort((a,b)=>a.id.localeCompare(b.id)));
  expect(()=>classicalShard(5000,5)).toThrow();expect(()=>classicalShard(5000,-1)).toThrow();expect(()=>classicalShard(1,0)).toThrow();
 });
 it('diagnostics retain every classical preset lane, EXP-05 distinct spec only',()=>{
  const ds=get(diagnostics());expect(new Set(ds.map(d=>d.id)).size).toBe(ds.length);
  expect(ds.every(d=>d.sourceId!=='BL.GAIN.ML.1')).toBe(true);
  expect(ds.filter(d=>d.experimentId==='EXP-05'&&d.dataset==='ANTI_WINDUP')).toHaveLength(3);
  expect(ds.filter(d=>d.experimentId==='EXP-05'&&d.dataset==='REFINEMENT')).toHaveLength(9);
 });
 it('percentile and missing-accounting cannot pass',()=>{
  expect(percentile([],.5)).toBeNull();expect(percentile([2],.95)).toBe(2);expect(percentile([1,3],.95)).toBeCloseTo(2.9,14);
  expect(()=>percentile([Infinity],.5)).toThrow();const r=classicalReport(cases(),[],identity);
  expect(r.planned).toBe(7920);expect(r.actual).toBe(0);expect(r.issues).toHaveLength(7920);expect(r.pass).toBe(false);expect(r.releaseAuthorized).toBe(false);
 });
 it('real zero-equilibrium four-source case and no public midpoint admission',async()=>{
  const c=cases().find(x=>x.tsUs===50000&&x.dataset==='PRIMARY'&&x.thetaDeg===0&&x.dNm===0)!;
  const observed:BenchmarkRow[]=[],traces:TraceStore[]=[];
  const rows=await runClassicalCase(c,identity,fixed,async(r,t)=>{observed.push(r);if(t)traces.push(t);},{yieldTask:async()=>{}});
  expect(rows.map(r=>r.sourceId)).toEqual(SOURCES);expect(observed).toEqual(rows);expect(traces).toHaveLength(4);
  for(const r of rows){expect(r.terminalReason,r.diagnostic??'').toBe('HORIZON_REACHED');expect(determinate(r),r.diagnostic??'').toBe(true);expect(r.metrics.find(m=>m.windowId==='F'&&m.id==='rms_angle')?.value).toBe(0);}
  expect(validateExperimentConfig(rows[0]!.config).ok).toBe(false);
  const report=classicalReport([c],rows,identity);expect(report.actual).toBe(4);expect(report.pass).toBe(false);
  expect(classicalReport([c],[...rows,rows[0]!],identity).issues.some(x=>x.startsWith('Duplicate'))).toBe(true);
  expect(auditBenchmarkRows([c],[],rows,identity,true)).toEqual([]);
  const binding:ShardBinding={checkout:'1'.repeat(40),runId:'123',runAttempt:'1',mode:'smoke',period:null,shard:null};
  const raw=new TextEncoder().encode(rows.map(r=>JSON.stringify(r)+'\n').join(''));
  const envelope:ShardEnvelope={schema:'BL.CLASSICAL.SHARD.1',binding,identity,rowsSha256:sha256(raw),rowCount:4,traceDigests:Object.fromEntries(rows.map(r=>[r.traceRef!,sha256(new TextEncoder().encode(r.traceRef!))])),completed:true};
  expect(inspectShard(envelope,raw,binding,identity,[c],[]).issues).toEqual([]);
  expect(inspectShard({...envelope,completed:false},raw,binding,identity,[c],[]).issues).toContain('Shard not completed');
  expect(inspectShard({...envelope,rowsSha256:'0'.repeat(64)},raw,binding,identity,[c],[]).issues).toContain('Row bytes digest mismatch');
  expect(inspectShard(envelope,raw,{...binding,runAttempt:'2'},identity,[c],[]).issues).toContain('Shard identity mismatch');
  expect(inspectShard({...envelope,traceDigests:{}},raw,binding,identity,[c],[]).issues).toContain('Trace digest population mismatch');
  expect(inspectShard({...envelope,rowCount:3},raw,binding,identity,[c],[]).issues).toContain('Shard row count mismatch');
  const incomplete=new TextEncoder().encode(rows.slice(0,3).map(r=>JSON.stringify(r)+'\n').join(''));
  expect(inspectShard({...envelope,rowsSha256:sha256(incomplete),rowCount:3},incomplete,binding,identity,[c],[]).issues.some(x=>x.startsWith('Missing'))).toBe(true);
  const failed=rows.map((r,i)=>i===0?{...r,execution:'INCOMPLETE',terminalReason:'NUMERICAL_FAULT'}:r);
  const failedRaw=new TextEncoder().encode(failed.map(r=>JSON.stringify(r)+'\n').join(''));
  expect(inspectShard({...envelope,rowsSha256:sha256(failedRaw)},failedRaw,binding,identity,[c],[]).issues.some(x=>x.startsWith('Indeterminate'))).toBe(true);
  expect(auditBenchmarkRows([c],[],rows.slice(1),identity).some(x=>x.startsWith('Missing'))).toBe(true);
  expect(auditBenchmarkRows([c],[],[...rows.slice(1),rows[1]!],identity).some(x=>x.startsWith('Duplicate'))).toBe(true);
  expect(auditBenchmarkRows([c],[],[...rows].reverse(),identity,true).some(x=>x.startsWith('Row order mismatch'))).toBe(true);
  const first=rows[0]!;
  for(const altered of [{...first,gainSha256:'0'.repeat(64)},{...first,traceRef:'traces/wrong.json.gz'},{...first,requestHash:'0'.repeat(64)},{...first,identity:{...identity,engineBuildId:'0'.repeat(64)}},{...first,config:{...first.config,seed:1} as unknown as BenchmarkRow['config']},{...first,tEndS:NaN},{...first,metrics:[...first.metrics,first.metrics[0]!]}]){
   expect(auditBenchmarkRows([c],[],[altered,...rows.slice(1)],identity).length).toBeGreaterThan(0);
  }
  const invalid=new TextEncoder().encode('{"caseId":"one","caseId":"two"}\n');
  expect(inspectShard({...envelope,rowsSha256:sha256(invalid)},invalid,binding,identity,[c],[]).issues).toContain('Malformed JSONL row');
 },180000);
 it('real supplementary case is bound to its exact single-lane plan',async()=>{
  const d=get(diagnostics()).find(x=>x.experimentId==='EXP-05'&&x.dataset==='ANTI_WINDUP'&&x.mode==='CONDITIONAL')!;
  const rows=await runDiagnostic(d,identity,fixed,async()=>{},{yieldTask:async()=>{}});
  expect(rows).toHaveLength(1);expect(auditBenchmarkRows([], [d],rows,identity,true)).toEqual([]);
  expect(auditBenchmarkRows([], [d],[],identity)).toEqual(['Missing '+d.id+':'+d.sourceId]);
  expect(auditBenchmarkRows([], [d],[...rows,...rows],identity).some(x=>x.startsWith('Duplicate'))).toBe(true);
 },180000);
});
