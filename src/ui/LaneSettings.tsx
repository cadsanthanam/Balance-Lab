/** BL06 R006 / §13.2. All edits go through session transactions. */
import type {RenderSession as Session,Event} from '../app/session.js';
import type {LaneConfig,GainSpec,ComparisonFactor,PublicGainSourceId,AntiWindup} from '../core/contracts.js';
import {PUBLIC_GAIN_SOURCE_IDS,ANTI_WINDUP_MODES} from '../core/contracts.js';
import {SOURCE_LABELS,AW_LABELS} from '../content/lessons.js';
import {Field} from './ConfigFields.js';
import {localLabel} from './Status.js';
type Props={session:Session;dispatch:(e:Event)=>void};
const laneIds=['lane-1','lane-2','lane-3','lane-4'] as const;
const factors:Record<ComparisonFactor,string>={GAIN_SOURCE:'Gain source',MANUAL_GAINS:'Manual gains',ANTI_WINDUP:'Anti-windup'};
const gainFields=[['kp','Kp','N·m/rad','0 to 80'],['ki','Ki','N·m/(rad·s)','0 to 120'],['kd','Kd','N·m·s/rad','0 to 20']] as const;
function blankManual(i:number){return gainFields.map(([k])=>'/lanes/'+i+'/gainSpec/gains/'+k);}
function spec(sourceId:PublicGainSourceId,c:Session['draft']['template']):GainSpec{
 return sourceId==='BL.GAIN.MANUAL.1'?{sourceId,gains:{kp:0,ki:0,kd:0}}:sourceId==='BL.GAIN.CONTINUOUS.1'?{sourceId,designMpKg:c.plant.mpKg,designHM:c.plant.hM}:{sourceId};
}
export function LaneSettings({session:s,dispatch}:Props){
 const c=s.draft.template,ls=c.lanes,f=c.comparisonFactor,disabled=s.confirmation!==null;
 const preview=s.preview.status==='AVAILABLE'&&s.preview.revision===s.draft.revision&&s.draft.canonical!==null?s.preview.data:null;
 const nextSource=PUBLIC_GAIN_SOURCE_IDS.find(id=>!ls.some(l=>l.gainSpec.sourceId===id)&&(id!=='BL.GAIN.ML.1'||c.tsUs===5000&&s.mlAvailable));
 const nextMode=ANTI_WINDUP_MODES.find(m=>!ls.some(l=>l.antiWindup===m));
 const submit=(factor:ComparisonFactor,lanes:readonly LaneConfig[],blank:readonly string[]=[])=>dispatch({type:'LANES',factor,lanes,blank});
 const add=()=>{
  if(ls.length>=4)return;
  const i=ls.length,l=ls[0]!,source=f==='MANUAL_GAINS'?'BL.GAIN.MANUAL.1':nextSource;
  if(f==='ANTI_WINDUP'){if(nextMode&&i<3&&s.draft.canonical)submit(f,[...ls,{...l,laneId:laneIds[i]!,antiWindup:nextMode}]);}
  else if(source)submit(f,[...ls,{laneId:laneIds[i]!,gainSpec:spec(source,c),antiWindup:l.antiWindup}],source==='BL.GAIN.MANUAL.1'?blankManual(i):[]);
 };
 const selectFactor=(factor:ComparisonFactor,selected:LaneConfig)=>{
  if(factor===f)return;
  if(factor==='GAIN_SOURCE')submit(factor,[selected]);
  else if(factor==='MANUAL_GAINS'){
   const g=spec('BL.GAIN.MANUAL.1',c);
   submit(factor,laneIds.slice(0,2).map(laneId=>({laneId,gainSpec:g,antiWindup:selected.antiWindup})),[...blankManual(0),...blankManual(1)]);
  }else{const other=ANTI_WINDUP_MODES.find(m=>m!==selected.antiWindup)!;if(s.draft.canonical)submit(factor,[selected,{...selected,laneId:'lane-2',antiWindup:other}]);}
 };
 const changeSource=(i:number,id:PublicGainSourceId)=>{
  if(f==='ANTI_WINDUP'){const g=spec(id,c);submit(f,ls.map(l=>({...l,gainSpec:g})),id==='BL.GAIN.MANUAL.1'?ls.flatMap((_,j)=>blankManual(j)):[]);}
  else dispatch({type:'SOURCE',lane:ls[i]!.laneId,sourceId:id});
 };
 const classical=()=>{
  const kept=ls.filter(l=>l.gainSpec.sourceId!=='BL.GAIN.ML.1');
  // No implicit replacement of an ML-only request.
  if(kept.length>0&&f==='GAIN_SOURCE')submit(f,kept);
 };
 return <section className="bl-stack" aria-label="Controller comparison">
  <h2>Controller comparison</h2><p>Varying factor: {factors[f]}. All lanes share the scenario and time settings.</p>
  <p className="bl-help">Choose a study using a lane below. Changes that replace lane settings require confirmation.</p>
  {(c.tsUs!==5000||!s.mlAvailable)&&ls.some(l=>l.gainSpec.sourceId==='BL.GAIN.ML.1')&&<div className="bl-notice" data-tone="warning"><p>{!s.mlAvailable?'No approved learned model is available.':'The learned model supports 5 ms only.'} Explicitly select a compatible controller; no automatic replacement occurs.</p>{c.tsUs!==5000&&<button type="button" onClick={()=>dispatch({type:'PERIOD',tsUs:5000})}>Choose 5 ms</button>}{f==='GAIN_SOURCE'&&ls.some(l=>l.gainSpec.sourceId!=='BL.GAIN.ML.1')&&<button type="button" onClick={classical}>Remove ML lane (confirm)</button>}{ls.every(l=>l.gainSpec.sourceId==='BL.GAIN.ML.1')&&<button type="button" onClick={()=>submit(f,ls.map(l=>({...l,gainSpec:{sourceId:'BL.GAIN.SCHEDULED.1'}})))}>Use analytical scheduled PID instead (confirm)</button>}</div>}
  {s.draft.issues.filter(x=>x.field==='/lanes').map((x,i)=><p key={i} className="bl-error">{x.detail}</p>)}
  {ls.map((l,i)=>{
   const g=l.gainSpec,p='/lanes/'+i+'/gainSpec',report=preview?.preflightReports.find(x=>x.laneId===l.laneId)?.preflight;
   const terms=gainFields.filter(([k])=>!s.draft.fields[p+'/gains/'+k]?.disabled).map(([k])=>k[1]!.toUpperCase()).join('');
   return <fieldset className="bl-panel bl-stack" key={l.laneId} disabled={disabled}>
    <legend>Lane {i+1}</legend>
    <div className="bl-field"><label htmlFor={'source-'+i}>Gain source</label><select id={'source-'+i} name={p+'/sourceId'} value={g.sourceId} disabled={f==='MANUAL_GAINS'} onChange={e=>changeSource(i,e.currentTarget.value as PublicGainSourceId)}>
     {PUBLIC_GAIN_SOURCE_IDS.map(id=><option key={id} value={id} disabled={f==='GAIN_SOURCE'&&ls.some((x,j)=>j!==i&&x.gainSpec.sourceId===id)}>{SOURCE_LABELS[id]}{id==='BL.GAIN.ML.1'&&!s.mlAvailable?' (unavailable)':''}</option>)}
    </select></div>
    <div className="bl-field"><label htmlFor={'aw-'+i}>Anti-windup</label><select id={'aw-'+i} value={l.antiWindup} onChange={e=>{const m=e.currentTarget.value as AntiWindup;submit(f,ls.map((x,j)=>f!=='ANTI_WINDUP'||j===i?{...x,antiWindup:m}:x));}}>
     {ANTI_WINDUP_MODES.map(m=><option key={m} value={m} disabled={f==='ANTI_WINDUP'&&ls.some((x,j)=>j!==i&&x.antiWindup===m)}>{AW_LABELS[m]}</option>)}
    </select></div>
    <p className="bl-help">Back-calculation tracking time: 0.10 s.</p>
    {g.sourceId==='BL.GAIN.MANUAL.1'&&<>
     <div className="bl-field"><label htmlFor={'terms-'+i}>PID terms</label><select id={'terms-'+i} value={terms} onChange={e=>dispatch({type:'MANUAL_TERMS',lane:l.laneId,terms:e.currentTarget.value as 'P'|'PI'|'PD'|'PID'})}>{['P','PI','PD','PID'].map(t=><option key={t}>{t}</option>)}</select></div>
     {gainFields.map(([k,label,unit,range])=><Field key={k} session={s} dispatch={dispatch} path={p+'/gains/'+k} label={label} unit={unit} range={range} help={s.draft.fields[p+'/gains/'+k]?.disabled?'Omitted term: exactly zero.':'Manual gain; local instability does not prevent a valid simulation.'}/>)}
    </>}
    {g.sourceId==='BL.GAIN.CONTINUOUS.1'&&<>
     <p>Actual plant: {c.plant.mpKg} kg at {c.plant.hM} m.</p>
     <Field session={s} dispatch={dispatch} path={p+'/designMpKg'} label="Design payload mass" unit="kg" range="0 to 0.8" help="Design plant, distinct from the actual plant."/>
     <Field session={s} dispatch={dispatch} path={p+'/designHM'} label="Design payload position" unit="m" range="0.30 to 0.60" help="Design plant, distinct from the actual plant."/>
    </>}
    <div className="bl-stack"><h3>Draft preview</h3>
     {report?.resolvedGain?<><dl className="bl-pair">{gainFields.map(([k,label,unit])=><div key={k}><dt>{label} ({unit})</dt><dd>{Number(report.resolvedGain!.gains[k].toPrecision(6)).toString()}</dd></div>)}</dl><p>Continuous: {localLabel(report.stability?.continuous.status)}. Discrete: {localLabel(report.stability?.discrete.status)}.</p><details><summary>Exact gains (SI)</summary>{gainFields.map(([k,label,unit])=><p key={k}>{label}: {String(report.resolvedGain!.gains[k])} {unit}</p>)}</details></>:<p>{report?.detail??(s.draft.canonical?'Preview pending or unavailable.':'Correct the draft to obtain a preview.')}</p>}
    </div>
    {f==='GAIN_SOURCE'&&g.sourceId!=='BL.GAIN.MANUAL.1'&&report?.resolvedGain&&!ls.some(x=>x.gainSpec.sourceId==='BL.GAIN.MANUAL.1')&&<button type="button" onClick={()=>dispatch({type:'COPY_GAINS',lane:l.laneId,from:l.laneId,context:'PREVIEW'})}>Copy exact preview gains to manual (confirm)</button>}
    <div className="bl-actions"><button type="button" disabled={i===0} onClick={()=>dispatch({type:'MOVE_LANE',from:i,to:i-1})}>Move lane {i+1} up</button><button type="button" disabled={i===ls.length-1} onClick={()=>dispatch({type:'MOVE_LANE',from:i,to:i+1})}>Move lane {i+1} down</button><button type="button" disabled={ls.length===1} onClick={()=>submit(ls.length===2?'GAIN_SOURCE':f,ls.filter((_,j)=>j!==i))}>Remove lane {i+1} (confirm)</button></div>
    <div className="bl-field"><label htmlFor={'factor-'+i}>Start study from lane {i+1}</label><select id={'factor-'+i} value={f} disabled={!s.draft.canonical} onChange={e=>selectFactor(e.currentTarget.value as ComparisonFactor,l)}>{(Object.keys(factors) as ComparisonFactor[]).map(k=><option key={k} value={k}>{factors[k]}</option>)}</select></div>
   </fieldset>;
  })}
  <button type="button" disabled={disabled||f==='ANTI_WINDUP'&&!s.draft.canonical||ls.length>=(f==='ANTI_WINDUP'?3:4)||(f==='GAIN_SOURCE'&&!nextSource)||(f==='ANTI_WINDUP'&&!nextMode)} onClick={add}>Add lane (confirm)</button>
 </section>;
}
