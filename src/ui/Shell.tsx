/** Persistent shell. Hash/history and document title effects are owned by App. */
import {useRef} from 'react';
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
export function Shell({session,version,children}:{session:Session;version:string;children:ReactNode}){
  const main=useRef<HTMLElement>(null);
  const route=session.presentation.route;
  const status=headerStatus(session);
  const labels:Record<string,string>={READY:'Ready',INVALID:'Check settings',PREFLIGHT:'Validating',SIMULATE:'Running simulation',ANALYZE:'Analyzing',CANCELLING:'Cancelling',IMPORT:'Checking import',EXPORT:'Preparing evidence',SUBSET:'Calculating comparison',RESULTS:'Results available',INCOMPLETE:'Incomplete'};
  return <>
    <a className="bl-skip" href="#bl-main" onClick={e=>{e.preventDefault();main.current?.focus();}}>Skip to main content</a>
    <header className="bl-header">
      <div className="bl-container bl-header-inner">
        <div className="bl-brand"><strong>Balance Lab</strong><span className="bl-small">Phase 1 · FDP edition · {version}</span></div>
        <div className="bl-status">{labels[status]??'Check session'}{settingsDiffer(session)?' · Draft changed':''}</div>
        <nav className="bl-nav" aria-label="Main navigation">
          {ROUTES.map(([id,label])=><a key={id} href={id} aria-current={route===id?'page':undefined}>{label}</a>)}
        </nav>
        <p className="bl-disclosure">Numerical simulation · fixed-pivot pendulum · ideal sensing and torque-limited actuation</p>
        <details className="bl-header-help">
          <summary>Help and model limitations</summary>
          <p className="bl-small">Configure a draft, then run the numerical experiment. Results refer to the committed settings, not later edits. Local stability is not a hardware safety assessment.</p>
          <p className="bl-small">Build identity: <code>{session.build.engineBuildId}</code></p>
        </details>
      </div>
    </header>
    <main className="bl-container bl-main" id="bl-main" ref={main} tabIndex={-1}>
      <h1>{routeTitle(route)}</h1>
      {children}
    </main>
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
