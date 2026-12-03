/** BL04 §11.1: preregistered deterministic classical benchmark, no ML data. */
import type {AntiWindup,ExperimentConfig,GainSourceId,GainSpec,Result} from '../core/contracts.js';
import {canonicalSha256} from '../core/sha256.js';
import {makePreset,EXPERIMENT_IDS} from '../experiments/presets.js';
export const GENERATOR_ID='BL.EXPERIMENT.BENCHMARK.1',GENERATOR_VERSION='1.0.0';
export const PERIODS=[5000,10000,25000,50000] as const;
export const SOURCES=['BL.GAIN.NOMINAL.1','BL.GAIN.FIXED_MINIMAX.1','BL.GAIN.MIDPOINT_FIXED.1','BL.GAIN.SCHEDULED.1'] as const;
export type Source=typeof SOURCES[number];
export type Case=Readonly<{id:string;dataset:'PRIMARY'|'COVERAGE';tsUs:ExperimentConfig['tsUs'];mpKg:number;hM:number;thetaDeg:number;dNm:number;capNm:number;hmaxUs:1000;antiWindup:'CONDITIONAL'}>;
export type Diagnostic=Readonly<{id:string;dataset:'REFINEMENT'|'ANTI_WINDUP';experimentId:ExperimentConfig['experimentId'];config:ExperimentConfig;gainSpec:GainSpec;sourceId:GainSourceId;mode:AntiWindup}>;
export const AXES=Object.freeze({periods:PERIODS,primaryMass:[.1,.3,.5,.7],primaryHeight:[.375,.525],primaryAngles:[-25,-8,0,8,25],primaryDisturbance:[-5,0,5],caps:[2,12,20],coveragePlants:[[0,.3],[0,.6],[.8,.3],[.8,.6],[.55,.6]],coverageAngles:[-8,0,8],coverageDisturbance:[-1.5,0,1.5],seed:null,sourceOrder:SOURCES,loopOrder:['period','mass/plant','height','angle','disturbance','cap'],hmaxUs:1000,horizonUs:8000000,criterionVersion:'1.0.0'} as const);
function* generate(dataset:Case['dataset']):Iterable<Case>{
 const primary=dataset==='PRIMARY';
 const plants=primary?AXES.primaryMass.flatMap(m=>AXES.primaryHeight.map(h=>[m,h] as const)):AXES.coveragePlants;
 for(const tsUs of PERIODS){let n=0;for(const [mpKg,hM] of plants)for(const thetaDeg of primary?AXES.primaryAngles:AXES.coverageAngles)for(const dNm of primary?AXES.primaryDisturbance:AXES.coverageDisturbance)for(const capNm of AXES.caps)yield Object.freeze({id:dataset+'-T'+String(tsUs).padStart(5,'0')+'-'+String(++n).padStart(4,'0'),dataset,tsUs,mpKg,hM,thetaDeg,dNm,capNm,hmaxUs:1000,antiWindup:'CONDITIONAL'});}
}
export function cases():readonly Case[]{return Object.freeze([...generate('PRIMARY'),...generate('COVERAGE')]);}
/** Disjoint deterministic partition of the existing frozen population; no case changes. */
export function classicalShard(period:number,shard:number):readonly Case[]{
 if(!PERIODS.some(t=>t===period)||!Number.isInteger(shard)||shard<0||shard>=5)throw Error('Invalid registered shard');
 const selected=cases().filter(c=>c.tsUs===period).slice(shard*99,(shard+1)*99);
 if(selected.length!==99)throw Error('Incorrect registered shard cardinality');
 return Object.freeze(selected);
}
export function caseListHash():Result<string>{
 const ordered=[...cases()].sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0);
 return canonicalSha256({generatorId:GENERATOR_ID,version:GENERATOR_VERSION,axes:AXES,cases:ordered},{maxBytes:2*1024*1024,maxDepth:16,maxTokens:100000,maxTokenChars:256,maxContainerEntries:4096});
}
export function diagnostics():Result<readonly Diagnostic[]>{
 const out:Diagnostic[]=[];
 for(const id of EXPERIMENT_IDS){const r=makePreset(id);if(!r.ok)return r;const p=r.value;
 const eligible=p.lanes.filter(l=>l.gainSpec.sourceId!=='BL.GAIN.ML.1');
 for(const l of eligible)for(const hmaxUs of [1000,500,250] as const)out.push(Object.freeze({id:'REFINEMENT-'+id+'-'+l.laneId+'-'+l.antiWindup+'-'+hmaxUs,dataset:'REFINEMENT',experimentId:id,config:Object.freeze({...p,hmaxUs}),gainSpec:l.gainSpec,sourceId:l.gainSpec.sourceId,mode:l.antiWindup}));
 const distinct=new Map<string,typeof eligible[number]>();for(const l of eligible){const k=JSON.stringify(l.gainSpec);if(!distinct.has(k))distinct.set(k,l);}
 for(const l of distinct.values())for(const mode of ['NONE','CONDITIONAL','BACK_CALCULATION'] as const)out.push(Object.freeze({id:'ANTI_WINDUP-'+id+'-'+l.laneId+'-'+mode+'-1000',dataset:'ANTI_WINDUP',experimentId:id,config:Object.freeze({...p,hmaxUs:1000}),gainSpec:l.gainSpec,sourceId:l.gainSpec.sourceId,mode}));
 }
 return {ok:true,value:Object.freeze(out)};
}
