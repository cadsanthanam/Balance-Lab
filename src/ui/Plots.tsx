/** BL06 R010: bounded display series, actual held intervals and exact shared cursor. */
import {useEffect,useState,useId,useMemo} from 'react';
import type {Session,Event} from '../app/session.js';
import type {ExperimentResult,LaneId,PublicGainSourceId,Result} from '../core/contracts.js';
import {heldSeries,stateSeries,snapshot} from '../app/viewQueries.js';
import type {PlotPoint,Extent} from '../app/viewQueries.js';
import {SOURCE_LABELS} from '../content/lessons.js';
import {displayNumber} from './Status.js';
type Series=Readonly<{label:string;color:string;dash:string;points:readonly PlotPoint[]}>;
const styles:Record<PublicGainSourceId,readonly [string,string]>={'BL.GAIN.NOMINAL.1':['#195A9A',''],'BL.GAIN.FIXED_MINIMAX.1':['#96520B','8 4'],'BL.GAIN.SCHEDULED.1':['#06766B','8 3 2 3'],'BL.GAIN.ML.1':['#6937A6','2 4'],'BL.GAIN.MANUAL.1':['#293747',''],'BL.GAIN.CONTINUOUS.1':['#3B657E','6 3']};
export function laneStyle(source:PublicGainSourceId,id:LaneId):readonly [string,string]{
 if(source==='BL.GAIN.MANUAL.1')return ([['#293747',''],['#8B3A5B','6 3'],['#3B657E','8 3 2 3'],['#5B6524','2 4']] as const)[Number(id.slice(-1))-1]??styles[source];
 return styles[source];
}
export function plotPath(points:readonly PlotPoint[],x:(t:number)=>number,y:(v:number)=>number):string{return points.map((p,i)=>(i?'L':'M')+x(p.timeS)+' '+y(p.value)).join(' ');}
function Chart({title,unit,series,extent,cursor,band,disturbance,seek,terminals,errors=[]}:{title:string;unit:string;series:readonly Series[];extent:Extent;cursor:number;band:number|null;disturbance:number;seek:(t:number)=>void;terminals:readonly {timeS:number;label:string}[];errors?:readonly string[]}){
 const uid=useId(),lo=Math.min(0,...series.flatMap(s=>s.points.map(p=>p.value-p.uncertainty)),band===null?0:-band),hi=Math.max(0,...series.flatMap(s=>s.points.map(p=>p.value+p.uncertainty)),band??0),span=hi-lo||1;
 const low=lo-span*.08,high=hi+span*.08,x=(t:number)=>58+(t-extent[0])/(extent[1]-extent[0])*532,y=(v:number)=>20+(high-v)/(high-low)*180;
 const a=Math.max(extent[0],2.5),b=Math.min(extent[1],2.75),present=series.some(s=>s.points.length);
 return <section className="bl-panel bl-stack"><h3>{title} ({unit})</h3>
 {errors.map((e,i)=><p key={i} className="bl-error">{e}</p>)}
 {present?<><svg viewBox="0 0 620 240" width="100%" role="img" aria-labelledby={uid} onClick={e=>{const rect=e.currentTarget.getBoundingClientRect();const p=(e.clientX-rect.left)/rect.width*620;if(p>=58&&p<=590)seek(extent[0]+(p-58)/532*(extent[1]-extent[0]));}}>
 <title id={uid}>{title} over accepted time; exact values available in data table and time input</title>
 {band!==null&&<rect x="58" y={y(band)} width="532" height={y(-band)-y(band)} fill="var(--bl-accent)" opacity=".08"/>}
 {b>a&&<rect x={x(a)} y="20" width={x(b)-x(a)} height="180" fill="var(--bl-warning)" opacity=".12"/>}
 <path d={'M58 '+y(0)+' H590 M58 20 V200 H590'} stroke="var(--bl-muted)" fill="none"/>
 {[low,0,high].map((v,i)=><text key={i} x="53" y={y(v)+4} fontSize="11" textAnchor="end" fill="var(--bl-text)">{displayNumber(v)}</text>)}
 {[extent[0],(extent[0]+extent[1])/2,extent[1]].map(t=><text key={t} x={x(t)} y="218" fontSize="11" textAnchor="middle" fill="var(--bl-text)">{displayNumber(t)}</text>)}<text x="324" y="234" fontSize="12" textAnchor="middle" fill="var(--bl-text)">Time (s)</text>
 {band!==null&&[-band,band].map(v=><line key={v} x1="58" x2="590" y1={y(v)} y2={y(v)} stroke="var(--bl-accent)" strokeDasharray="3 4"/>)}
 {series.map(s=><g key={s.label}><path d={plotPath(s.points,x,y)} fill="none" stroke={s.color} strokeWidth="1.8" strokeDasharray={s.dash||undefined}/>{s.points.length===1&&<circle cx={x(s.points[0]!.timeS)} cy={y(s.points[0]!.value)} r="3" fill={s.color}/>}</g>)}
 {terminals.filter(t=>t.timeS>=extent[0]&&t.timeS<=extent[1]).map((t,i)=><line key={i} x1={x(t.timeS)} x2={x(t.timeS)} y1="20" y2="200" stroke="var(--bl-muted)" strokeDasharray="2 3"><title>{t.label} at {t.timeS} s</title></line>)}
 {cursor>=extent[0]&&cursor<=extent[1]&&<line x1={x(cursor)} x2={x(cursor)} y1="20" y2="200" stroke="var(--bl-text)"/>}
 </svg><div className="bl-actions">{series.map(s=><span key={s.label}><svg width="32" height="12" aria-hidden="true"><line x1="1" x2="31" y1="6" y2="6" stroke={s.color} strokeWidth="2" strokeDasharray={s.dash||undefined}/></svg> {s.label}</span>)}</div><p className="bl-small">Window {extent[0]}–{extent[1]} s. {disturbance===0?'Scheduled pulse window; no disturbance.':'Pulse: '+disturbance+' N·m from 2.50 to 2.75 s.'} Vertical markers show actual terminal times: {terminals.map(t=>t.label+' '+t.timeS+' s').join('; ')}.</p></>:<p>No display series available for this window.</p>}
 </section>;
}
type StateData=Readonly<{id:LaneId;angle:Result<readonly PlotPoint[]>;rate:Result<readonly PlotPoint[]>}>;
export function Plots({session:s,dispatch}:{session:Session;dispatch:(e:Event)=>void}){
 const r=s.committed?.result??null,extent=s.presentation.extent,visible=s.presentation.visible;
 const [data,setData]=useState<Readonly<{result:ExperimentResult;extent:Extent;rows:readonly StateData[]}>|null>(null);
 // Recompute only on committed identity or horizontal extent change, never on replay frames.
 const start=extent[0],end=extent[1],id=s.presentation.lane;
 const heldData=useMemo(()=>{const keys=['rawNm','appliedNm','pNm','iNm','dNm','xIBeforeNm'] as const;return keys.map(key=>({key,value:r?heldSeries(r,id,key,[start,end]):null}));},[r,id,start,end]);
 useEffect(()=>{let stopped=false;if(!r)return;
  const work=async()=>{const rows:StateData[]=[];for(const l of r.lanes){if(stopped)return;if(!l.trace)continue;const angle=await stateSeries(r,l.laneId,'ANGLE',[start,end],()=>stopped);if(stopped)return;const rate=await stateSeries(r,l.laneId,'RATE',[start,end],()=>stopped);rows.push({id:l.laneId,angle,rate});}if(!stopped)setData({result:r,extent:[start,end],rows});};void work();return()=>{stopped=true;};
 },[r,start,end]);
 if(!r)return <p>No valid trajectory available.</p>;
 const ready=data!==null&&data.result===r&&data.extent[0]===start&&data.extent[1]===end,rows=ready&&data?data.rows:[];
 const seek=(t:number)=>{if(s.replay.endS!==null&&t<=s.replay.endS)dispatch({type:'REPLAY',event:{type:'SEEK',timeS:t}});};
 const laneSeries=(axis:'angle'|'rate'):Series[]=>rows.flatMap(row=>{const l=r.config.lanes.find(l=>l.laneId===row.id),v=row[axis];if(!l||!visible.includes(row.id)||!v.ok)return [];const [color,dash]=laneStyle(l.gainSpec.sourceId,row.id);return [{label:row.id+' · '+SOURCE_LABELS[l.gainSpec.sourceId],color,dash,points:v.value}];});
 const errors=(axis:'angle'|'rate')=>rows.flatMap(row=>{const v=row[axis];return visible.includes(row.id)&&!v.ok?[row.id+': '+v.detail]:[];});
 const term=r.lanes.flatMap(l=>l.trace?[{timeS:l.trace.terminal.tS,label:l.laneId}]:[]);
 const common={extent,cursor:s.replay.cursorS,disturbance:r.config.disturbanceNm,seek,terminals:term};
 const held=(keys:readonly ('rawNm'|'appliedNm'|'pNm'|'iNm'|'dNm'|'xIBeforeNm')[]):Series[]=>keys.flatMap((key,i)=>{const v=heldData.find(x=>x.key===key)?.value;return v?.ok?[{label:({rawNm:'Raw',appliedNm:'Applied',pNm:'P',iNm:'I',dNm:'D',xIBeforeNm:'Integral state'})[key],color:['#195A9A','#96520B','#06766B'][i%3]!,dash:['','6 3','8 3 2 3'][i%3]!,points:v.value}]:[];});
 const q=snapshot(r,id,s.replay.cursorS);
 return <section className="bl-stack" aria-label="Time history plots"><h2>Time histories</h2><div className="bl-actions">{(['FIT','DETAIL','LEFT','RIGHT'] as const).map(a=><button key={a} type="button" onClick={()=>dispatch({type:'ZOOM',action:a})}>{{FIT:'Fit / reset',DETAIL:'1 s detail',LEFT:'Pan left',RIGHT:'Pan right'}[a]}</button>)}</div>
 <div className="bl-actions">{r.config.lanes.map(l=><button type="button" key={l.laneId} aria-pressed={visible.includes(l.laneId)} onClick={()=>dispatch({type:'LEGEND',lane:l.laneId})}>{l.laneId} · {SOURCE_LABELS[l.gainSpec.sourceId]}</button>)}<button type="button" onClick={()=>dispatch({type:'LEGEND',lane:null})}>Show all</button></div>
 <p className="bl-help">Display only: at most 2,000 state points per series, with owner extrema checks. Unresolved extrema suppress that series. Curves do not determine metrics or comparison subsets. Exact cursor and stored data tables are the numerical alternatives.</p>
 {!ready?<p role="status">Preparing accepted dense display series…</p>:visible.length===0?<p>No state series selected.</p>:<><Chart {...common} title="Angle" unit="°" band={1} series={laneSeries('angle')} errors={errors('angle')}/><Chart {...common} title="Angular rate" unit="°/s" band={5} series={laneSeries('rate')} errors={errors('rate')}/></>}
 <div className="bl-field"><label htmlFor="plot-lane">Command and PID lane</label><select id="plot-lane" value={id} onChange={e=>dispatch({type:'SELECT_LANE',lane:e.currentTarget.value as LaneId})}>{r.config.lanes.map(l=><option key={l.laneId}>{l.laneId}</option>)}</select></div>
 <Chart {...common} title="Raw and applied torque" unit="N·m" band={r.config.capNm} series={held(['rawNm','appliedNm'])}/><Chart {...common} title="PID contributions" unit="N·m" band={null} series={held(['pNm','iNm','dNm'])}/><Chart {...common} title="Integral state before command" unit="N·m" band={null} series={held(['xIBeforeNm'])}/>
 {q.ok&&<p>Exact cursor: {q.value.timeS} s · angle {displayNumber(q.value.thetaDeg,'°')} · rate {displayNumber(q.value.omegaDegS,'°/s')} · applied {displayNumber(q.value.currentCommand?.transaction.appliedNm??null,'N·m')}. {q.value.ended?'Terminal — no current input.':''}</p>}
 </section>;
}
