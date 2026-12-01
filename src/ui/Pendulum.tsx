/** BL06 R009: orthographic fixed pivot. No state integration. */
import {useId} from 'react';
import type {LaneId,ExperimentConfig} from '../core/contracts.js';
import type {RenderResult as ExperimentResult} from '../app/viewQueries.js';
import {snapshot} from '../app/viewQueries.js';
import {radiansToDegrees} from '../core/units.js';
import {displayNumber,physicalLabel} from './Status.js';
import {SOURCE_LABELS,AW_LABELS} from '../content/lessons.js';
export function pivotPoint(r:number,theta:number):readonly [number,number]{return [120+145*r*Math.sin(theta),140-145*r*Math.cos(theta)];}
export function Pendulum({result,laneId,cursorS}:{result:ExperimentResult;laneId:LaneId;cursorS:number}){
 const uid=useId(),lane=result.lanes.find(l=>l.laneId===laneId),spec=result.config.lanes.find(l=>l.laneId===laneId);
 const q=snapshot(result,laneId,cursorS),title=laneId+(spec?' · '+SOURCE_LABELS[spec.gainSpec.sourceId]+' · '+AW_LABELS[spec.antiWindup]:'');
 if(!q.ok||!lane||!result.resolvedExperiment)return <section className="bl-panel"><h3>{title}</h3><p>No valid trajectory available. {lane?.preflight.detail}</p></section>;
 const v=q.value,p=result.resolvedExperiment.plantDefinition,theta=v.state[0],end=pivotPoint(p.rodLengthM,theta),mass=pivotPoint(p.config.hM,theta);
 const arc=pivotPoint(36/145,theta),command=v.currentCommand?.transaction;
 const disturbance=v.currentDisturbanceNm??0;const torque=command?.appliedNm??0;const torqueArrow=torque>0?'M 81 110 A 49 49 0 0 1 159 110 l -10 -2 m 10 2 l -3 -10':'M 159 110 A 49 49 0 0 0 81 110 l 10 -2 m -10 2 l 3 -10';
 const description='Angle '+displayNumber(v.thetaDeg,'°')+', rate '+displayNumber(v.omegaDegS,'°/s')+', applied torque '+displayNumber(command?.appliedNm??null,'N·m')+', disturbance '+displayNumber(v.currentDisturbanceNm,'N·m')+(v.ended?', '+physicalLabel(lane,v.timeS):'');
 return <figure className="bl-panel bl-stack" style={{margin:0}}><figcaption><strong>{title}</strong></figcaption>
  <svg className="bl-apparatus" viewBox="0 0 240 208" width="100%" role="img" aria-labelledby={uid+'-title '+uid+'-desc'}>
   <title id={uid+'-title'}>Fixed-pivot pendulum</title><desc id={uid+'-desc'}>{description}</desc>
   <path d="M 24 140 H 216 M 120 140 V 36" stroke="var(--bl-muted)" strokeDasharray="5 4" fill="none"/>
   <path d="M 100 156 L 120 140 L 140 156 Z M 88 158 H 152" stroke="var(--bl-text)" strokeWidth="2" fill="none"/>
   <line x1="120" y1="140" x2={end[0]} y2={end[1]} stroke="var(--bl-text)" strokeWidth="7" strokeLinecap="round"/>
   <circle cx="120" cy="140" r="4" fill="var(--bl-surface)" stroke="var(--bl-text)" strokeWidth="2"/>
   {p.config.mpKg!==0&&<circle cx={mass[0]} cy={mass[1]} r="7" fill="var(--bl-accent)" stroke="var(--bl-text)"/>}
   {theta!==0&&<path d={'M 120 104 A 36 36 0 0 '+(theta>0?1:0)+' '+arc[0]+' '+arc[1]} stroke="var(--bl-accent)" strokeWidth="2" fill="none"/>}
   {torque!==0&&<path d={torqueArrow} fill="none" stroke="var(--bl-warning)" strokeWidth="2"><title>Applied torque: {torque} N·m</title></path>}
   {disturbance!==0&&<path d={disturbance>0?'M 66 110 A 62 62 0 0 1 174 110 l -10 -2 m 10 2 l -3 -10':'M 174 110 A 62 62 0 0 0 66 110 l 10 -2 m -10 2 l 3 -10'} fill="none" stroke="var(--bl-accent)" strokeWidth="2" strokeDasharray="5 3"><title>Disturbance torque: {disturbance} N·m</title></path>}
   <text x="124" y="31" fontSize="12" fill="var(--bl-text)">0°</text><text x="7" y="135" fontSize="12" fill="var(--bl-text)">−90°</text><text x="197" y="135" fontSize="12" fill="var(--bl-text)">+90°</text>
   <path d="M 16 40 V 127 M 12 40 H 20 M 12 127 H 20" stroke="var(--bl-text)" fill="none"/><text x="24" y="63" fontSize="11" fill="var(--bl-text)">0.60 m</text>
  </svg>
  <p className="bl-small">Fixed pivot · rod {p.rodLengthM} m · payload {p.config.mpKg} kg at {p.config.hM} m · point payload, not to scale · clockwise positive</p>
  <dl className="bl-pair"><dt>Angle</dt><dd>{displayNumber(v.thetaDeg,'°')}</dd><dt>Angular rate</dt><dd>{displayNumber(v.omegaDegS,'°/s')}</dd><dt>Applied torque</dt><dd>{displayNumber(command?.appliedNm??null,'N·m')}</dd><dt>Disturbance</dt><dd>{displayNumber(v.currentDisturbanceNm,'N·m')}</dd><dt>Actuator clipping</dt><dd>{command?command.clipped?'Clipped':'Not clipped':'No current command'}</dd><dt>At actuator limit</dt><dd>{command?command.atLimit?'Yes':'No':'Not applicable'}</dd></dl>
  {v.ended&&<p>{physicalLabel(lane,v.timeS)}{v.frozen?' — terminal pose retained':''}. {v.lastApplied&&<>Last applied interval: {v.lastApplied.t0S}–{v.lastApplied.t1S} s, {displayNumber(v.lastApplied.transaction.appliedNm,'N·m')}.</>}</p>}
  <details><summary>Snapshot values (exact SI)</summary><p>Stored-query time: {v.timeS} s. Angle: {v.state[0]} rad. Rate: {v.state[1]} rad/s.</p><p>Raw torque: {command?.rawNm??'Unavailable'} N·m. Current applied torque: {command?.appliedNm??'Unavailable'} N·m. Current disturbance: {v.currentDisturbanceNm??'Unavailable'} N·m.</p></details>
 </figure>;
}


/** Validated static configuration only. No fictitious trace/command. */
export function DraftPendulum({config:c,laneId}:{config:ExperimentConfig;laneId?:LaneId}){
 const p=pivotPoint(.6,c.theta0Rad),m=pivotPoint(c.plant.hM,c.theta0Rad);
 return <figure className="bl-panel bl-stack" style={{margin:0}}><figcaption>{laneId&&<strong>{laneId} · {SOURCE_LABELS[c.lanes.find(l=>l.laneId===laneId)!.gainSpec.sourceId]}<br/></strong>}<span>Static initial configuration — no simulation</span></figcaption><svg className="bl-apparatus" viewBox="0 0 240 208" width="100%" role="img" aria-label={'Initial configuration angle '+c.theta0Rad+' radians; no trajectory'}><path d="M24 140 H216 M120 140 V36" stroke="var(--bl-muted)" strokeDasharray="5 4" fill="none"/><path d="M100 156 L120 140 L140 156 Z" fill="none" stroke="currentColor"/><line x1="120" y1="140" x2={p[0]} y2={p[1]} stroke="currentColor" strokeWidth="7"/>{c.plant.mpKg!==0&&<circle cx={m[0]} cy={m[1]} r="7" fill="var(--bl-accent)" stroke="currentColor"/>}<circle cx="120" cy="140" r="4" fill="var(--bl-surface)" stroke="currentColor"/></svg><p>Configured initial angle: {displayNumber(radiansToDegrees(c.theta0Rad),'°')}. No current actuator or measured response.</p></figure>;
}
