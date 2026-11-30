import {describe,it,expect} from 'vitest';
import fixedArtifact from '../../models/fixed-minimax.json';
import type {Result,TraceStore} from '../../src/core/contracts.js';
import {FIXED_ARTIFACT_SHA256,validateFixedDesign,searchFixedPeriod,isValidatedFixedDesign} from '../../src/control/fixedDesign.js';
import {resolveClassicalGain} from '../../src/control/classicalGainResolver.js';
import {createPlant} from '../../src/physics/plant.js';
import {sha256} from '../../src/core/sha256.js';
import {cases,caseListHash,diagnostics,SOURCES,PERIODS} from '../../src/qualification/scenarios.js';
import {makeIdentity,runClassicalCase} from '../../src/qualification/classical.js';
import type {BenchmarkRow} from '../../src/qualification/classical.js';
import {classicalReport,percentile,determinate} from '../../src/qualification/report.js';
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
 },180000);
});
