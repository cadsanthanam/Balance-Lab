# Balance Lab

An interactive virtual laboratory for intelligent control engineering, developed for the Phase 1 FDP programme. It models a fixed-pivot inverted pendulum with ideal sensing and torque-limited actuation. It is a numerical teaching simulator, not a physical controller or hardware safety tool.

## Using the private evaluation candidate

Open an owner-provided, verified candidate in a modern browser. The application has four views: Experiment, Controller design, Analysis and Theory. Set the physical and controller parameters, run the experiment, inspect the response and metrics, and use replay or export to retain local evidence. Export any results you need before reloading the page or replacing the current result.

The hosted candidate uses relative assets and hash routes: `#experiment`, `#controller`, `#analysis`, `#theory`. The offline candidate is a single `balance-lab-offline.html` file; open directly from disk without installing Node or disabling browser security. Local simulation results remain in the browser unless deliberately exported. The learned controller is unavailable until its approved artifact and qualification evidence exist.

This is a private, unqualified engineering candidate. No public URL, actual reference-device qualification, full scientific qualification or production release is established. Automated Chromium, Firefox and WebKit results are not equivalent to manual Chrome/Edge/Firefox/Safari/iOS/Android device acceptance.

## Development and candidate verification

Use the exact Node, npm and Python versions and immutable locks in `docs/ADOPTED_BASELINE.json`. Do not modify the locks to resolve installation issues without review. On a clean checkout:

```sh
npm ci --ignore-scripts --strict-peer-deps --engine-strict --no-audit --no-fund
npm run typecheck
npm run lint
npm test -- --reporter=verbose
python -m venv .venv
.venv/bin/python -m pip install --require-hashes --only-binary=:all: -r research/requirements.lock.txt
PYTHONPATH=research .venv/bin/python -m pytest -q research/tests
```

The current cumulative candidate workflow is `.github/workflows/ci.yml`, executed on the existing private draft PR. It generates the exact candidate build binding and private hosted/offline artifacts and retains logs, identity records and hashes. The stage-2 manifest verifier remains scoped to the historical Wave 2 inventory; it is not a general cumulative verification command. Do not bypass the public build refusal using a hand-created binding.

From the exact CI checkout and its matching generated distribution and identity evidence, the following candidate-only commands are used:

```sh
npm run build:offline -- --candidate
npm run verify:release -- --candidate --negative-fixtures
npm run smoke:public -- --candidate --local-candidate
```

The smoke runner verifies exact static root and repository-subpath assets, worker startup, CSP, hash routing, representative classical runs, replay and evidence export. It does not deploy. The verified build and matching integrity report are required; copying a report from another build is invalid.

## Private scientific campaigns

The cumulative draft-PR workflow executes representative preregistered cases and independent comparisons. Full campaigns require an explicit repository-owner dispatch on the private development branch, exact commit SHA, recorded authorization/reason and scope `runtime-reference` or `classical-full`. The workflow rejects nonowner, mismatched commit, nonprivate, wrong branch and automatic rerun invocations. Review failed attempts and retain their evidence before any further authorization. This does not authorize ML training, locked test access, Pages deployment or gate closure.

Runtime: four period shards of 43 oracle configurations, three candidate integration profiles each (516 comparisons), plus signed high-gain diagnostic. The two signed 50 ms high-gain cases also execute as a mandatory private-PR forensic job. A disagreement between independently refined reference trajectories blocks qualification even if both reach the horizon. Every manual-high configuration receives an independent refinement comparison; rejected oracle results retain both trajectories and discrepancy evidence, not a substituted result. Classical: twenty disjoint 99-case shards (396 lane rows each; 7,920 main lanes) plus all registered supplementary diagnostics. Same-run accounting, GitHub-reported compact archive SHA-256, trace hashes and independent nonlinear/observed-window parity are checked. Full independent metric-window and timing coverage, raw archive reverification and historical numerical failures remain outstanding. Retain private artifacts before expiration.

## Release and hosting

The default intended hosting is GitHub Pages, subject to the owner's account capabilities and publication decision. The repository must remain private unless the owner explicitly approves source disclosure. The Pages workflow currently refuses every invocation before checkout, artifact access or publication. It deliberately has no Pages write permission or deployment action. Do not enable Pages, change visibility, promote artifacts or distribute the candidate publicly on the strength of CI alone.

Before controlled deployment, the owner must approve the exact candidate commit and qualification evidence digest, licensing and third-party notices, hosting and disclosure boundaries, and all applicable predeployment gates. The final workflow must use reviewed immutable action pins, least privilege, and upload only the exact verified hosted distribution, not the source tree, private SSOTs, research files or CI evidence. Deploy the tested bytes without rebuilding. Run anonymous HTTPS smoke against the actual URL; complete required manual device, accessibility and human evaluation evidence before promotion. No public release is currently authorized.

Retain the exact approved commit, dist and offline hashes, qualification evidence and release decision for rollback. No prior qualified release is established. If an authorized preview fails, stop promotion and arrange owner-directed withdrawal; do not relabel a prototype as qualified.

## Security and rights

See [SECURITY.md](SECURITY.md) for reporting and incident handling. An owner-approved security contact is still required. [THIRD_PARTY_NOTICES.txt](THIRD_PARTY_NOTICES.txt) is a generated dependency review inventory, not complete distribution clearance. No open-source permission for Balance Lab is granted. A final project license and distribution notices require the owner's explicit decision.

### High-gain precision investigation
The private high-gain job retains the mandatory binary64 DOP853 failure and separately runs independent standard-library Decimal Taylor diagnostics (50/80/120 digits), fixed-input and exact-decimal sensitivity, signed perturbations, held-command replay, one-period restarts, and actual production RK4/PID comparisons. These are diagnostic-only, not a replacement reference or authorization to change the frozen contract. Taylor polynomial bounds do not certify the truncation remainder or event topology. The original scientific job remains failed if DOP853 convergence fails.
