/** BL06 §16.3. Read supplied roots and classifications; never classify from pixels. */
import {useState,useMemo,memo} from 'react';
import type {EChartsCoreOption} from 'echarts/core';
import {ScientificChart} from './Plots.js';
import type {ComplexRoot,StabilityReport,ResolvedGain} from '../core/contracts.js';
import {localLabel,displayNumber} from './Status.js';
export function poleExtent(roots:readonly ComplexRoot[]):number{return 1.1*Math.max(1,...roots.flatMap(r=>[Math.abs(r.re),Math.abs(r.im)]));}
export const PolePlot=memo(function PolePlot({report,gain,actualMass,actualHeight,tsUs}:{report:StabilityReport|null;gain:ResolvedGain|null;actualMass:number;actualHeight:number;tsUs:number}){
 return <section className="bl-stack" aria-label="Local stability"><h2>Local stability</h2><p>Upright, unsaturated, disturbance-free local analysis. Not a nonlinear or hardware safety guarantee.</p>
 <p>Actual plant: {actualMass} kg at {actualHeight} m · sampling {tsUs/1000} ms.</p>
 {gain&&<p>Design plant: {gain.designMpKg===null?'Not specified':gain.designMpKg+' kg at '+gain.designHM+' m'} · gains (SI): {gain.gains.kp}, {gain.gains.ki}, {gain.gains.kd}.</p>}
 <div className="bl-lanes bl-pole-grid"><Plane plane="s" report={report?.continuous??null}/><Plane plane="z" report={report?.discrete??null}/></div></section>;
});
function Plane({plane,report}:{plane:'s'|'z';report:StabilityReport['continuous']|StabilityReport['discrete']|null}){
 const roots=useMemo(()=>report?.roots??[],[report]),available=!!report&&report.status!=='ANALYSIS_UNAVAILABLE'&&roots.length>0&&roots.every(r=>Number.isFinite(r.re)&&Number.isFinite(r.im));
 const [zoom,setZoom]=useState(1),radius=poleExtent(roots)/zoom;
 // The unit circle is a visual reference only, not an inferred pole set.
 const circle=useMemo(()=>Array.from({length:257},(_,i)=>[Math.cos(i*Math.PI/128),Math.sin(i*Math.PI/128)]),[]);
 const option=useMemo<EChartsCoreOption>(()=>({animation:false,grid:{left:42,right:42,top:42,bottom:42,outerBoundsMode:'none'},xAxis:{type:'value',min:-radius,max:radius,name:'Real'+(plane==='s'?' (s⁻¹)':''),nameLocation:'middle',nameGap:22,axisLabel:{formatter:(v:number)=>displayNumber(v),hideOverlap:true}},yAxis:{type:'value',min:-radius,max:radius,name:'Imaginary'+(plane==='s'?' (s⁻¹)':''),axisLabel:{formatter:(v:number)=>displayNumber(v),hideOverlap:true}},tooltip:{show:false},series:[...(plane==='z'?[{type:'line',data:circle,showSymbol:false,smooth:false,lineStyle:{color:'#075E59',width:1.5}}]:[{type:'line',data:[[0,-radius],[0,radius]],showSymbol:false,lineStyle:{color:'#075E59'},markArea:{silent:true,data:[[{xAxis:-radius,itemStyle:{color:'rgba(7,94,89,0.07)'}},{xAxis:0}]]}}]),{type:'scatter',data:roots.map((r,i)=>({value:[r.re,r.im],name:String(i+1)})),symbol:'path://M-4 -5 L0 -1 L4 -5 L5 -4 L1 0 L5 4 L4 5 L0 1 L-4 5 L-5 4 L-1 0 L-5 -4 Z',symbolSize:11,itemStyle:{color:'#17283A'},label:{show:true,formatter:'{b}',position:'right'}}]}),[radius,plane,roots,circle]);
 return <section className="bl-panel bl-stack"><h3>{plane==='s'?'Continuous s-plane':'Discrete z-plane'}</h3><p>{localLabel(report?.status)}</p>
 <p>{plane==='s'?'Maximum real part: ':'Spectral radius: '}{displayNumber(report?('rho' in report?report.rho:report.maxRealPerS):null,plane==='s'?'s⁻¹':'')}</p>
 {available?<><div className="bl-actions" aria-label={plane+' plane zoom'}><button type="button" disabled={zoom>=8} onClick={()=>setZoom(v=>Math.min(8,v*2))}>Zoom in</button><button type="button" disabled={zoom<=1} onClick={()=>setZoom(v=>Math.max(1,v/2))}>Zoom out</button><button type="button" disabled={zoom===1} onClick={()=>setZoom(1)}>Reset poles</button></div><ScientificChart option={option} square label={plane==='s'?'Continuous poles; stable left half-plane':'Discrete poles; stable unit-circle interior'}/><p className="bl-small">{plane==='s'?'Stable half-plane (Re < 0).':'Stable interior of |z| = 1.'} Roots plotted at supplied coordinates; close or duplicate roots may overlap. {zoom>1?'Zoomed view; roots outside the displayed extent remain in the exact table.':''}</p>
 <div className="bl-table-region" tabIndex={0} role="region" aria-label={plane+' pole values'}><table className="bl-pole-table"><caption>Exact supplied pole components</caption><thead><tr><th scope="col">Pole</th><th scope="col">Real</th><th scope="col">Imaginary</th><th scope="col">Multiplicity</th></tr></thead><tbody>{roots.map((r,i)=><tr key={i}><th scope="row">{i+1}</th><td>{String(r.re).replaceAll('-','−')}</td><td>{String(r.im).replaceAll('-','−')}</td><td>{roots.filter(q=>q.re===r.re&&q.im===r.im).length}</td></tr>)}</tbody></table></div></>:<p>No reliable root set available. {report?.diagnostic}</p>}
 </section>;
}
