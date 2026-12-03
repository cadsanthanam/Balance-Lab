/** BL06 R010: bounded display series, actual held intervals and exact shared cursor. */
import {useEffect,useState,useRef,useMemo,useCallback} from 'react';
import {init,use} from 'echarts/core';
import type {EChartsCoreOption} from 'echarts/core';
import {LineChart,ScatterChart} from 'echarts/charts';
import {GridComponent,LegendComponent,TooltipComponent,MarkLineComponent,MarkAreaComponent} from 'echarts/components';
import {SVGRenderer} from 'echarts/renderers';
use([LineChart,ScatterChart,GridComponent,LegendComponent,TooltipComponent,MarkLineComponent,MarkAreaComponent,SVGRenderer]);
import type {RenderSession as Session,Event} from '../app/session.js';
import type {LaneId,PublicGainSourceId,ComparisonFactor,Result} from '../core/contracts.js';
import type {RenderResult as ExperimentResult} from '../app/viewQueries.js';
import {heldSeriesGroup,stateSeries,snapshot} from '../app/viewQueries.js';
import type {PlotPoint,Extent} from '../app/viewQueries.js';
import {SOURCE_LABELS,AW_LABELS} from '../content/lessons.js';
import {displayNumber} from './Status.js';
type Series=Readonly<{label:string;color:string;dash:string;points:readonly PlotPoint[]}>;
const styles:Record<PublicGainSourceId,readonly [string,string]>={'BL.GAIN.NOMINAL.1':['#195A9A',''],'BL.GAIN.FIXED_MINIMAX.1':['#96520B','8 4'],'BL.GAIN.SCHEDULED.1':['#06766B','8 3 2 3'],'BL.GAIN.ML.1':['#6937A6','2 4'],'BL.GAIN.MANUAL.1':['#293747',''],'BL.GAIN.CONTINUOUS.1':['#3B657E','6 3']};
export function laneStyle(source:PublicGainSourceId,id:LaneId,factor:ComparisonFactor='GAIN_SOURCE'):readonly [string,string]{
 if(factor==='MANUAL_GAINS'||factor==='ANTI_WINDUP')return ([['#293747',''],['#8B3A5B','6 3'],['#3B657E','8 3 2 3'],['#5B6524','2 4']] as const)[Number(id.slice(-1))-1]??styles[source];
 return styles[source];
}
export function plotPath(points:readonly PlotPoint[],x:(t:number)=>number,y:(v:number)=>number):string{return points.map((p,i)=>(i?'L':'M')+x(p.timeS)+' '+y(p.value)).join(' ');}
/** Rendering only. No chart-side sampling, classification or analysis. */
export function ScientificChart({option,label,square=false,onSeek,cursor}:{option:EChartsCoreOption;label:string;square?:boolean;onSeek?:(t:number)=>void;cursor?:number}){
 const host=useRef<HTMLDivElement>(null),instance=useRef<ReturnType<typeof init>|null>(null),cursorLine=useRef<HTMLDivElement>(null),cursorRef=useRef(cursor),optionReady=useRef(false);
 const updateCursor=useCallback(()=>{const chart=instance.current,line=cursorLine.current,t=cursorRef.current;if(!chart||!line)return;if(!optionReady.current){line.hidden=true;return;}const x=t===undefined?NaN:chart.convertToPixel({xAxisIndex:0},t);if(typeof x!=='number'||!Number.isFinite(x)||!chart.containPixel({gridIndex:0},[x,chart.getHeight()/2])){line.hidden=true;return;}line.hidden=false;line.style.left=x+'px';},[]);
 useEffect(()=>{cursorRef.current=cursor;updateCursor();},[cursor,updateCursor]);
 useEffect(()=>{
  if(!host.current)return;
  const element=host.current,started=performance.now(),chart=init(element,undefined,{renderer:'svg'});instance.current=chart;element.dataset.blChartInitMs=String(performance.now()-started);
  const observer=new ResizeObserver(()=>{if(element.clientWidth!==chart.getWidth()||element.clientHeight!==chart.getHeight()){const t=performance.now();chart.resize();element.dataset.blChartResizeMs=String(performance.now()-t);updateCursor();}});observer.observe(element);
  return ()=>{observer.disconnect();optionReady.current=false;chart.dispose();instance.current=null;};
 },[updateCursor]);
 useEffect(()=>{optionReady.current=false;const element=host.current;if(element)delete element.dataset.blChartOptionMs;updateCursor();const timer=setTimeout(()=>{const chart=instance.current;if(!chart||!element)return;const t=performance.now();chart.setOption(option,{notMerge:true,lazyUpdate:false});element.dataset.blChartOptionMs=String(performance.now()-t);optionReady.current=true;updateCursor();},0);return ()=>clearTimeout(timer);},[option,updateCursor]);
 useEffect(()=>{
  const chart=instance.current;if(!chart||!onSeek)return;
  const zr=chart.getZr();
  const handler=(e:{offsetX:number;offsetY:number})=>{
   if(!optionReady.current||!chart.containPixel({gridIndex:0},[e.offsetX,e.offsetY]))return;
   const time=chart.convertFromPixel({xAxisIndex:0},e.offsetX);
   if(typeof time==='number'&&Number.isFinite(time))onSeek(time);
  };
  zr.on('click',handler);return ()=>{zr.off('click',handler);};
 },[onSeek]);
 return <div className="bl-chart-wrap"><div ref={host} role="img" aria-label={label} className={square?'bl-chart bl-chart-square':'bl-chart'}/><div ref={cursorLine} className="bl-chart-cursor" hidden aria-hidden="true"/></div>;
}
const pattern=(dash:string):'solid'|number[]=>dash?dash.split(' ').map(Number):'solid';
function Chart({title,unit,series,extent,cursor,band,disturbance,seek,terminals,errors=[]}:{title:string;unit:string;series:readonly Series[];extent:Extent;cursor:number;band:number|null;disturbance:number;seek:(t:number)=>void;terminals:readonly {timeS:number;label:string}[];errors?:readonly string[]}){
 const option=useMemo<EChartsCoreOption>(()=>{const lo=Math.min(0,...series.flatMap(s=>s.points.map(p=>p.value-p.uncertainty)),band===null?0:-band),hi=Math.max(0,...series.flatMap(s=>s.points.map(p=>p.value+p.uncertainty)),band??0),span=hi-lo||1;
 const low=lo-span*.08,high=hi+span*.08,a=Math.max(extent[0],2.5),b=Math.min(extent[1],2.75);
 const lines=[{yAxis:0,name:'Zero'},...(band===null?[]:[{yAxis:band,name:'Upper reference'},{yAxis:-band,name:'Lower reference'}]),...terminals.filter(t=>t.timeS>=extent[0]&&t.timeS<=extent[1]).map(t=>({xAxis:t.timeS,name:t.label+' terminal'}))];
 const areas=[...(band===null?[]:[[{yAxis:-band,itemStyle:{color:'rgba(7,94,89,0.07)'}},{yAxis:band}]]),...(b>a?[[{xAxis:a,itemStyle:{color:'rgba(133,76,0,0.10)'}},{xAxis:b}]]:[])];
 return {animation:false,backgroundColor:'transparent',textStyle:{color:'#17283A',fontFamily:'system-ui'},grid:{left:58,right:22,top:20,bottom:46},xAxis:{type:'value',name:'Time (s)',nameLocation:'middle',nameGap:28,min:extent[0],max:extent[1],axisLabel:{hideOverlap:true}},yAxis:{type:'value',name:unit,min:low,max:high,axisLabel:{formatter:(v:number)=>displayNumber(v)}},tooltip:{show:false},series:series.map((s,i)=>({type:'line',name:s.label,data:s.points.map(p=>[p.timeS,p.value]),animation:false,smooth:false,connectNulls:false,showSymbol:s.points.length===1,symbol:'circle',symbolSize:5,lineStyle:{color:s.color,type:pattern(s.dash),width:1.8},itemStyle:{color:s.color},...(i===0?{markLine:{silent:true,symbol:'none',label:{show:false},lineStyle:{color:'#64748B',type:'dashed'},data:lines},markArea:{silent:true,label:{show:false},data:areas}}:{})}))};
 },[series,extent,band,terminals,unit]);
 const present=series.some(s=>s.points.length);
 return <section className="bl-panel bl-stack"><h3>{title} ({unit})</h3>
 {errors.map((e,i)=><p key={i} className="bl-error">{e}</p>)}
 {present?<><ScientificChart option={option} label={title+' over accepted time. Exact values in time input and data table.'} onSeek={seek} cursor={cursor}/><div className="bl-actions">{series.map(s=><span key={s.label}><svg width="32" height="12" aria-hidden="true"><line x1="1" x2="31" y1="6" y2="6" stroke={s.color} strokeWidth="2" strokeDasharray={s.dash||undefined}/></svg> {s.label}</span>)}</div><p className="bl-small">Window {extent[0]}–{extent[1]} s. {disturbance===0?'Scheduled pulse window; no disturbance.':'Scheduled pulse: '+disturbance+' N·m from 2.50 to 2.75 s.'} Terminal markers: {terminals.map(t=>t.label+' '+t.timeS+' s').join('; ')}.</p></>:<p>No display series available for this window.</p>}
 </section>;
}
type StateData=Readonly<{id:LaneId;angle:Result<readonly PlotPoint[]>;rate:Result<readonly PlotPoint[]>}>;
export function Plots({session:s,dispatch,pidOnly=false}:{session:Session;dispatch:(e:Event)=>void;pidOnly?:boolean}){
 const r=s.committed?.result??null,extent=s.presentation.extent,visible=s.presentation.visible;
 const [data,setData]=useState<Readonly<{result:ExperimentResult;extent:Extent;rows:readonly StateData[]}>|null>(null);
 // Recompute only on committed identity or horizontal extent change, never on replay frames.
 const start=extent[0],end=extent[1],id=s.presentation.lane;
 const seek=useCallback((t:number)=>{if(s.replay.endS!==null&&t<=s.replay.endS)dispatch({type:'REPLAY',event:{type:'SEEK',timeS:t}});},[s.replay.endS,dispatch]);
 const heldData=useMemo(()=>{const keys=['rawNm','appliedNm','pNm','iNm','dNm','xIBeforeNm'] as const;if(!r)return [];const result=heldSeriesGroup(r,id,keys,[start,end]);return keys.map(key=>({key,value:result.ok?{ok:true as const,value:result.value.find(s=>s.key===key)!.points}:result}));},[r,id,start,end]);
 useEffect(()=>{let stopped=false;if(!r||pidOnly)return;
  const work=async()=>{const rows:StateData[]=[];for(const l of r.lanes){if(stopped)return;if(!l.trace)continue;const angle=await stateSeries(r,l.laneId,'ANGLE',[start,end],()=>stopped);if(stopped)return;const rate=await stateSeries(r,l.laneId,'RATE',[start,end],()=>stopped);rows.push({id:l.laneId,angle,rate});}if(!stopped)setData({result:r,extent:[start,end],rows});};void work();return()=>{stopped=true;};
 },[r,start,end,pidOnly]);
 const ready=data!==null&&data.result===r&&data.extent[0]===start&&data.extent[1]===end;
 const rows=useMemo(()=>ready&&data?data.rows:[],[ready,data]);
 const laneSeries=useCallback((axis:'angle'|'rate'):Series[]=>r?rows.flatMap(row=>{const l=r.config.lanes.find(l=>l.laneId===row.id),v=row[axis];if(!l||!visible.includes(row.id)||!v.ok)return [];const [color,dash]=laneStyle(l.gainSpec.sourceId,row.id,r.config.comparisonFactor);return [{label:row.id+' · '+SOURCE_LABELS[l.gainSpec.sourceId]+(r.config.comparisonFactor==='ANTI_WINDUP'?' · '+AW_LABELS[l.antiWindup]:''),color,dash,points:v.value}];}):[],[r,rows,visible]);
 const angleSeries=useMemo(()=>laneSeries('angle'),[laneSeries]),rateSeries=useMemo(()=>laneSeries('rate'),[laneSeries]);
 const errors=(axis:'angle'|'rate')=>rows.flatMap(row=>{const v=row[axis];return visible.includes(row.id)&&!v.ok?[row.id+': '+v.detail]:[];});
 const term=useMemo(()=>r?.lanes.flatMap(l=>l.trace?[{timeS:l.trace.terminal.tS,label:l.laneId+' · '+l.trace.terminal.reason}]:[])??[],[r]);
 const held=useCallback((keys:readonly ('rawNm'|'appliedNm'|'pNm'|'iNm'|'dNm'|'xIBeforeNm')[]):Series[]=>keys.flatMap((key,i)=>{const v=heldData.find(x=>x.key===key)?.value;return v?.ok?[{label:({rawNm:'Raw',appliedNm:'Applied',pNm:'P',iNm:'I',dNm:'D',xIBeforeNm:'Integral state'})[key],color:['#195A9A','#96520B','#06766B'][i%3]!,dash:['','6 3','8 3 2 3'][i%3]!,points:v.value}]:[];}),[heldData]);
 const torqueSeries=useMemo(()=>held(['rawNm','appliedNm']),[held]),pidSeries=useMemo(()=>held(['pNm','iNm','dNm']),[held]),integralSeries=useMemo(()=>held(['xIBeforeNm']),[held]);
 if(!r)return <p>No valid trajectory available.</p>;
 const common={extent,cursor:s.replay.cursorS,disturbance:r.config.disturbanceNm,seek,terminals:term};
 const q=snapshot(r,id,s.replay.cursorS);
 return <section className="bl-stack" aria-label="Time history plots"><h2>{pidOnly?'Executed PID time histories':'Time histories'}</h2><div className="bl-actions">{(['FIT','DETAIL','LEFT','RIGHT'] as const).map(a=><button key={a} type="button" onClick={()=>dispatch({type:'ZOOM',action:a})}>{{FIT:'Fit / reset',DETAIL:'1 s detail',LEFT:'Pan left',RIGHT:'Pan right'}[a]}</button>)}</div>
 {!pidOnly&&<><div className="bl-actions">{r.config.lanes.map(l=><button type="button" key={l.laneId} aria-pressed={visible.includes(l.laneId)} onClick={()=>dispatch({type:'LEGEND',lane:l.laneId})}>{l.laneId} · {SOURCE_LABELS[l.gainSpec.sourceId]}{r.config.comparisonFactor==='ANTI_WINDUP'?' · '+AW_LABELS[l.antiWindup]:''}</button>)}<button type="button" onClick={()=>dispatch({type:'LEGEND',lane:null})}>Show all</button></div>
 <p className="bl-help">Display only: at most 2,000 state points per series, with owner extrema checks. Unresolved extrema suppress that series. Curves do not determine metrics or comparison subsets. Exact cursor and stored data tables are the numerical alternatives.</p>
 {!ready?<p role="status">Preparing accepted dense display series…</p>:visible.length===0?<p>No state series selected.</p>:<><Chart {...common} title="Angle" unit="°" band={1} series={angleSeries} errors={errors('angle')}/><Chart {...common} title="Angular rate" unit="°/s" band={5} series={rateSeries} errors={errors('rate')}/></>}</>}
 <p className="bl-small">{r.config.disturbanceNm===0?"No disturbance exposure.":r.lanes.map(l=>l.laneId+": "+(!l.trace?"not executed":l.trace.terminal.tS<=2.5?"pulse not reached":l.trace.terminal.tS<2.75?"partial pulse exposure "+(l.trace.terminal.tS-2.5)+" s":"full pulse exposure 0.25 s")).join("; ")}</p>
 <div className="bl-field"><label htmlFor="plot-lane">Command and PID lane</label><select id="plot-lane" value={id} onChange={e=>dispatch({type:'SELECT_LANE',lane:e.currentTarget.value as LaneId})}>{r.config.lanes.map(l=><option key={l.laneId}>{l.laneId}</option>)}</select></div>
 {heldData.flatMap(x=>x.value&&!x.value.ok?[<p key={x.key} className="bl-error">{x.key}: {x.value.detail}</p>]:[])}
 <Chart {...common} title="Raw and applied torque" unit="N·m" band={r.config.capNm} series={torqueSeries}/><Chart {...common} title="PID contributions" unit="N·m" band={null} series={pidSeries}/><Chart {...common} title="Integral state before command" unit="N·m" band={null} series={integralSeries}/>
 {!q.ok&&r.lanes.some(l=>l.laneId===id&&l.trace)&&<p className="bl-error">Cursor unavailable: {q.detail}</p>}
 {q.ok&&<p>Exact cursor: {q.value.timeS} s · angle {displayNumber(q.value.thetaDeg,'°')} · rate {displayNumber(q.value.omegaDegS,'°/s')} · applied {displayNumber(q.value.currentCommand?.transaction.appliedNm??null,'N·m')}. {q.value.ended?'Terminal — no current input.':''}</p>}
 </section>;
}
