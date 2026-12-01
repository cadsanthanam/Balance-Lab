/** Controlled raw text fields; only the session owner parses and commits values. */
import type {FormEvent,ReactNode} from 'react';
import {radiansToDegrees} from '../core/units.js';
import type {RenderSession as Session,Event} from '../app/session.js';
import {readiness} from '../app/session.js';
import {LESSONS,lessonFor,LESSON_INTERPRETATION} from '../content/lessons.js';
import type {ExperimentConfig,ExperimentId} from '../core/contracts.js';
type Dispatch=(event:Event)=>void;
const FIELDS=[
 {path:'/plant/mpKg',label:'Payload mass',unit:'kg',range:'0 to 0.8',help:'Changes inertia and gravity moment.'},
 {path:'/plant/hM',label:'Payload position from pivot',unit:'m',range:'0.30 to 0.60',help:'Fixed during the run.'},
 {path:'/theta0Rad',label:'Initial tilt',unit:'°',range:'−25 to +25',help:'Clockwise from upright is positive.'},
 {path:'/disturbanceNm',label:'Disturbance torque',unit:'N·m',range:'−5 to +5',help:'Signed pulse from 2.50 to 2.75 s; zero means none.'},
 {path:'/capNm',label:'Actuator torque limit',unit:'N·m',range:'2 to 20',help:'Limits the applied actuator torque.'},
] as const;
const SLIDERS:Record<string,readonly [number,number,number,number]>={'/plant/mpKg':[0,80,5,100],'/plant/hM':[30,60,5,100],'/theta0Rad':[-25,25,1,1],'/disturbanceNm':[-10,10,1,2],'/capNm':[2,20,1,1]};
export function Field({session,dispatch,path,label,unit,range,help}:{session:Session;dispatch:Dispatch;path:string;label:string;unit:string;range:string;help:string}){
  const field=session.draft.fields[path];
  if(!field)return null;
  const id='field'+path.replaceAll('/','-');
  const slider=SLIDERS[path],value=path==='/theta0Rad'?radiansToDegrees(field.lastValidSI):field.lastValidSI;
  const tick=slider?Math.min(slider[1],Math.max(slider[0],slider[0]+Math.round((value*slider[3]-slider[0])/slider[2])*slider[2])):0;
  return <div className="bl-field">
    <label htmlFor={id}>{label} ({unit})</label>
    <input id={id} name={path} type="text" inputMode="decimal" autoComplete="off" spellCheck={false} value={field.raw} disabled={field.disabled===true} aria-invalid={field.error!==null} aria-describedby={id+'-help'+(field.error?' '+id+'-error':'')} onChange={e=>dispatch({type:'EDIT',path,raw:e.currentTarget.value})}/>
    {slider&&<><input type="range" aria-label={label+' slider'} aria-valuetext={String(tick/slider[3])+' '+unit} aria-describedby={id+'-help'} min={slider[0]} max={slider[1]} step={slider[2]} value={tick} disabled={!!field.error||field.disabled===true} onChange={e=>dispatch({type:'EDIT',path,raw:String(Number(e.currentTarget.value)/slider[3])})}/>{!field.error&&Math.abs(tick/slider[3]-value)>1e-12&&<span className="bl-help">Slider approximates exact entry</span>}</>}
    <p id={id+'-help'} className="bl-help">Range: {range} {unit}. {help}</p>
    {field.error&&<p id={id+'-error'} className="bl-error">{field.error}</p>}
  </div>;
}
export function ConfigFields({session,dispatch,now,children}:{session:Session;dispatch:Dispatch;now:()=>number;children?:ReactNode}){
  const d=session.draft,lesson=lessonFor(d.origin),issue=readiness(session);
  const locked=!!session.pendingRun||!!session.confirmation||!!session.active&&session.active.kind!=='PREVIEW'||!!session.pending?.evidence||session.download.bytes!==null;
  const blocked=issue!==null||locked;
  const submit=(e:FormEvent<HTMLFormElement>)=>{
    e.preventDefault();
    if(locked)return;
    dispatch({type:'RUN',now:now()});
    if(issue){const target=issue.field?e.currentTarget.elements.namedItem(issue.field):null;
      if(target&&'focus' in target&&typeof target.focus==='function'){if(target instanceof HTMLElement)for(let node=target.parentElement;node;node=node.parentElement)if(node instanceof HTMLDetailsElement)node.open=true;target.focus();}
      else e.currentTarget.querySelector<HTMLElement>('#bl-config-error')?.focus();
    }
  };
  return <form className="bl-form" onSubmit={submit} noValidate aria-label="Experiment settings">
    <div className="bl-field">
      <label htmlFor="bl-experiment">Experiment</label>
      <select id="bl-experiment" value={d.origin} onChange={e=>dispatch({type:'PRESET',id:e.currentTarget.value as ExperimentId})}>
        {LESSONS.map(l=><option key={l.id} value={l.id}>{l.id} · {l.title}</option>)}
      </select>
    </div>
    <p className="bl-lesson-question"><strong>{lesson.question}</strong></p>
    <dl className="bl-draft-summary bl-small" aria-label="Draft settings summary">{FIELDS.map((f,i)=>{const v=d.fields[f.path];return <div key={f.path}><dt>{['Mass','Position','Tilt','Pulse','Torque cap'][i]}</dt><dd>{v?.error?'Invalid':(v?.raw??'Unavailable')+' '+f.unit}</dd></div>;})}</dl>
    <div className="bl-actions bl-run-actions">
      <button type="submit" className="bl-primary" disabled={locked} aria-disabled={blocked} aria-describedby={issue?'bl-config-error':locked?'bl-config-lock':undefined}>Run experiment</button>
    </div>
    {issue&&<div id="bl-config-error" tabIndex={-1} className="bl-error"><p>{issue.detail}</p>{d.issues.length>0&&<ul>{d.issues.map((v,i)=><li key={i}>{v.field?<a href={'#field'+v.field.replaceAll('/','-')} onClick={e=>{e.preventDefault();const target=Array.from(e.currentTarget.closest('form')?.elements??[]).find(el=>el.getAttribute('name')===v.field);if(target instanceof HTMLElement){for(let n=target.parentElement;n;n=n.parentElement)if(n instanceof HTMLDetailsElement)n.open=true;target.focus();}}}>{FIELDS.find(f=>f.path===v.field)?.label??v.field}: {v.detail}</a>:v.detail}</li>)}</ul>}</div>}
    {locked&&<p id="bl-config-lock" className="bl-help">Finish the active operation or explicitly resolve pending evidence before running again.</p>}
    {!session.mlAvailable&&d.template.comparisonFactor==='GAIN_SOURCE'&&d.template.lanes.some(l=>l.gainSpec.sourceId==='BL.GAIN.ML.1')&&d.template.lanes.some(l=>l.gainSpec.sourceId!=='BL.GAIN.ML.1')&&<button type="button" disabled={!!session.confirmation} onClick={()=>dispatch({type:'LANES',factor:'GAIN_SOURCE',lanes:d.template.lanes.filter(l=>l.gainSpec.sourceId!=='BL.GAIN.ML.1')})}>Continue with classical controllers (confirm)</button>}
    <a href="#bl-settings" onClick={e=>{e.preventDefault();document.getElementById('bl-settings')?.focus();}}>Edit settings</a>
    <details><summary>Experiment guidance</summary><div className="bl-stack"><p>{lesson.context}</p><ol>{lesson.steps.map(s=><li key={s}>{s}</li>)}</ol><p>{lesson.comparison}</p><p>{lesson.interpretation}</p><p>Independent variable: {LESSON_INTERPRETATION[lesson.id].independent}. Dependent measures: {LESSON_INTERPRETATION[lesson.id].dependent}. Controlled variables: {LESSON_INTERPRETATION[lesson.id].controlled}.</p><p>{LESSON_INTERPRETATION[lesson.id].pitfall}</p><p>Reference: {LESSON_INTERPRETATION[lesson.id].reference}. <a href="#theory">Theory</a></p></div></details>
    <h3 id="bl-settings" tabIndex={-1}>Physical settings</h3>
    {FIELDS.map(f=><Field key={f.path} {...f} session={session} dispatch={dispatch} help={f.path==='/plant/hM'&&d.fields['/plant/mpKg']?.lastValidSI===0?f.help+' Position does not affect this unloaded model.':f.help}/>)}
    <div className="bl-field"><label htmlFor="bl-ts">Controller sample period (ms)</label>
      <select id="bl-ts" name="/tsUs" value={d.template.tsUs} aria-describedby="bl-ts-help" onChange={e=>dispatch({type:'PERIOD',tsUs:Number(e.currentTarget.value) as ExperimentConfig['tsUs']})}>
        {[5000,10000,25000,50000].map(t=><option key={t} value={t}>{t/1000}</option>)}
      </select><p id="bl-ts-help" className="bl-help">The learned model supports 5 ms only. Changing period does not silently change controller sources.</p></div>
    <div className="bl-field"><label htmlFor="bl-step">Maximum solver step (ms)</label>
      <select id="bl-step" name="/hmaxUs" value={d.template.hmaxUs} onChange={e=>dispatch({type:'STEP',hmaxUs:Number(e.currentTarget.value) as ExperimentConfig['hmaxUs']})}>
        {[250,500,1000].map(t=><option key={t} value={t}>{t/1000}</option>)}
      </select><p className="bl-help">Independent of controller sample period.</p></div>
    {children}
    <div className="bl-actions"><button type="button" onClick={()=>dispatch({type:'PRESET',id:d.origin})}>Reset draft</button></div>
  </form>;
}
