/** BL06 §16.3. Read supplied roots and classifications; never classify from pixels. */
import {useId} from 'react';
import type {ComplexRoot,StabilityReport,ResolvedGain} from '../core/contracts.js';
import {localLabel,displayNumber} from './Status.js';
export function poleExtent(roots:readonly ComplexRoot[]):number{return 1.1*Math.max(1,...roots.flatMap(r=>[Math.abs(r.re),Math.abs(r.im)]));}
export function PolePlot({report,gain,actualMass,actualHeight,tsUs}:{report:StabilityReport|null;gain:ResolvedGain|null;actualMass:number;actualHeight:number;tsUs:number}){
 return <section className="bl-stack" aria-label="Local stability"><h2>Local stability</h2><p>Upright, unsaturated, disturbance-free local analysis. Not a nonlinear or hardware safety guarantee.</p>
 <p>Actual plant: {actualMass} kg at {actualHeight} m · sampling {tsUs/1000} ms.</p>
 {gain&&<p>Design plant: {gain.designMpKg===null?'Not specified':gain.designMpKg+' kg at '+gain.designHM+' m'} · gains (SI): {gain.gains.kp}, {gain.gains.ki}, {gain.gains.kd}.</p>}
 <div className="bl-lanes bl-pole-grid"><Plane plane="s" report={report?.continuous??null}/><Plane plane="z" report={report?.discrete??null}/></div></section>;
}
function Plane({plane,report}:{plane:'s'|'z';report:StabilityReport['continuous']|StabilityReport['discrete']|null}){
 const uid=useId(),roots=report?.roots??[],available=!!report&&report.status!=='ANALYSIS_UNAVAILABLE'&&roots.length>0&&roots.every(r=>Number.isFinite(r.re)&&Number.isFinite(r.im));
 const radius=poleExtent(roots),scale=100/radius,x=(v:number)=>140+v*scale,y=(v:number)=>140-v*scale;
 return <section className="bl-panel bl-stack"><h3>{plane==='s'?'Continuous s-plane':'Discrete z-plane'}</h3><p>{localLabel(report?.status)}</p>
 <p>{plane==='s'?'Maximum real part: ':'Spectral radius: '}{displayNumber(report?('rho' in report?report.rho:report.maxRealPerS):null,plane==='s'?'s⁻¹':'')}</p>
 {available?<><svg viewBox="0 0 280 285" width="100%" role="img" aria-labelledby={uid}><title id={uid}>{plane==='s'?'Continuous poles; stable left half-plane':'Discrete poles; stable unit-circle interior'}</title>
 {plane==='s'?<rect x="40" y="40" width="100" height="200" fill="var(--bl-accent)" opacity=".10"/>:<circle cx="140" cy="140" r={scale} stroke="var(--bl-accent)" strokeWidth="1.5" fill="var(--bl-accent)" fillOpacity=".08"/>}
 <path d="M40 140 H240 M140 40 V240" stroke="var(--bl-muted)" fill="none"/><rect x="40" y="40" width="200" height="200" stroke="var(--bl-border)" fill="none"/>
 <text x="140" y="276" textAnchor="middle" fontSize="12" fill="var(--bl-text)">Real {plane==='s'?'(s⁻¹)':''}</text><text x="8" y="18" fontSize="12" fill="var(--bl-text)">Imaginary {plane==='s'?'(s⁻¹)':''}</text><text x="144" y="154" fontSize="11" fill="var(--bl-text)">0</text>
 <text x="40" y="255" fontSize="10" fill="var(--bl-text)">{displayNumber(-radius)}</text><text x="240" y="255" textAnchor="end" fontSize="10" fill="var(--bl-text)">{displayNumber(radius)}</text>
 {roots.map((r,i)=><g key={i} transform={'translate('+x(r.re)+' '+y(r.im)+')'}><path d="M-4 -4 L4 4 M-4 4 L4 -4" stroke="var(--bl-text)" strokeWidth="2"/><text x="6" y="-6" fontSize="10" fill="var(--bl-text)">{i+1}</text></g>)}
 </svg><p className="bl-small">{plane==='s'?'Stable half-plane (Re < 0).':'Stable interior of |z| = 1.'} Roots plotted at supplied coordinates; close or duplicate roots may overlap.</p>
 <div className="bl-table-region" tabIndex={0} role="region" aria-label={plane+' pole values'}><table><caption>Exact supplied pole components</caption><thead><tr><th scope="col">Pole</th><th scope="col">Real</th><th scope="col">Imaginary</th><th scope="col">Multiplicity</th></tr></thead><tbody>{roots.map((r,i)=><tr key={i}><th scope="row">{i+1}</th><td>{String(r.re).replaceAll('-','−')}</td><td>{String(r.im).replaceAll('-','−')}</td><td>{roots.filter(q=>q.re===r.re&&q.im===r.im).length}</td></tr>)}</tbody></table></div></>:<p>No reliable root set available. {report?.diagnostic}</p>}
 </section>;
}
