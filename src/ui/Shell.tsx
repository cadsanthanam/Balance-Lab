/** Persistent shell. Hash/history and document title effects are owned by App. */
import {useEffect,useRef} from 'react';
import type {ReactNode} from 'react';
import type {RenderSession as Session} from '../app/session.js';
import {headerStatus,settingsDiffer} from '../app/session.js';
export const ROUTES = [
  ['#experiment','Experiment'],
  ['#controller','Controller design'],
  ['#analysis','Analysis'],
  ['#theory','Theory'],
] as const;
export function routeTitle(route:Session['presentation']['route']):string {
  return ROUTES.find(([id])=>id===route)?.[1]??'Experiment';
}
export function Shell({session,version,children,onCancel}:{session:Session;version:string;children:ReactNode;onCancel:()=>void}){
  const main=useRef<HTMLElement>(null);
  const route=session.presentation.route;
  const status=headerStatus(session);
  const heading=useRef<HTMLHeadingElement>(null),previous=useRef(route);
  useEffect(()=>{if(previous.current!==route){previous.current=route;heading.current?.focus();}},[route]);
  const labels:Record<string,string>={READY:'Ready',INVALID:'Check settings',PREFLIGHT:'Validating',SIMULATE:'Running simulation',ANALYZE:'Analyzing',CANCELLING:'Cancelling',IMPORT:'Checking import',EXPORT:'Preparing evidence',SUBSET:'Calculating comparison',RESULTS:'Results available',INCOMPLETE:'Incomplete'};
  return <>
    <a className="bl-skip" href="#bl-main" onClick={e=>{e.preventDefault();main.current?.focus();}}>Skip to main content</a>
    <header className="bl-header">
      <div className="bl-container bl-header-inner">
        <div className="bl-brand"><div className="bl-brand-title"><strong>Balance Lab</strong><a className="bl-header-help" href="#theory" aria-label="Help and model limitations">Help</a></div><span className="bl-small">Phase 1 · FDP edition · {version}</span></div>
        <div className="bl-status"><span className="bl-candidate">Private · unqualified</span> <span>{labels[status]??'Check session'}</span>{settingsDiffer(session)?' · Draft changed':''}{(session.active&&session.active.kind!=='PREVIEW'||session.pendingRun)&&<button type="button" disabled={!!session.active?.cancelled&&!session.pendingRun} onClick={onCancel}>Cancel operation</button>}</div>
        <nav className="bl-nav" aria-label="Main navigation">
          {ROUTES.map(([id,label])=><a key={id} href={id} aria-current={route===id?'page':undefined}>{label}</a>)}
        </nav>
        <p className="bl-disclosure">Numerical simulation · fixed-pivot pendulum · ideal sensing and torque-limited actuation</p>
      </div>
    </header>
    <main className="bl-container bl-main" id="bl-main" ref={main} tabIndex={-1}>
      <h1 ref={heading} tabIndex={-1}>{routeTitle(route)}</h1>
      {children}
    </main>
    <footer className="bl-container bl-footer bl-small">Balance Lab · Phase 1 FDP edition · numerical simulation only. Private engineering candidate; qualification incomplete. <a href="#theory">Model limitations</a> · {version}. <details><summary>Build identity</summary><code>{session.build.engineBuildId}</code></details></footer>
  </>;
}
export function Workspace({configuration,children}:{configuration:ReactNode;children:ReactNode}){
  return <div className="bl-workspace">
    <aside aria-label="Experiment configuration" className="bl-panel">
      <details open><summary>Configuration</summary>{configuration}</details>
    </aside>
    <div className="bl-stack">{children}</div>
  </div>;
}
