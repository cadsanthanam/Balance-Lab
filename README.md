# Balance Lab — G0 cloud preflight handoff

**Scope:** dependency-only candidate diagnostic. The authoritative SSOT candidate remains `Balance_Lab_SSOT_Traceability_v0.10.zip`, SHA-256 `79363d70813cd133ec0ef778ee6fcd95718b440e2a7d63efbc2ba51ecf7ebeb1`. Do not publish the SSOT or private reference material with this diagnostic. No production source, model training, locked AI data, publication, or G0 adoption is authorized here.

## Run using GitHub only

1. Create a dedicated PRIVATE repository `Balance-Lab`, initialize with README, and grant the already connected ChatGPT GitHub app access to this repository. No changes to unrelated repositories. The connector used in this session can read/push existing authorized repositories but exposes no create-repository action. The owner must perform this one creation step.
2. In the next ChatGPT message provide the repository URL and authorize uploading/running ONLY this dependency diagnostic. Alternatively upload the six files, keeping `.github/workflows/g0-preflight.yml` at that exact path, replacing the initial empty README if appropriate. Use a clean dedicated repository, not an existing application working tree. The workflow runs manually only (Actions → Balance Lab G0 dependency-only preflight → Run workflow); no deployment, write token, untrusted pull-request execution or user secrets. The owner can run this in the browser if dispatch is unavailable through the connector.
3. Download the workflow's `balance-lab-g0-evidence-<run id>-<attempt>` artifact (including failure evidence), and return it for review. If setup fails before evidence directory exists, return the workflow run URL/logs. A green runner only means the selected automated checks passed; `summary.json` remains `REVIEW_REQUIRED`, not adopted. An audit failure is an expected blocking result when a candidate dependency is vulnerable. Do not override an audit, use `--force`, disable a check or apply automatic package upgrades. Propose a reviewed smallest compatible version change, update SSOT-07 only when verified and authorized, and repeat the diagnostic. Actual action/security/license and runtime patch review, residual G0-c/d/e, exact adoption and Wave 1 approval remain required.

## Candidate checks

- Exact Node 22.16.0/npm 10.9.2 and CPython 3.13.5 Linux x86_64; these are the existing candidate versions, NOT a claim of current security support.
- All direct npm and Python pins transcribed unchanged from SSOT-07 R002. Resolve npm with strict peer/engine checks and no lifecycle scripts. Verify registry and SHA-512 lock integrity fields. Capture npm audit; if clean, run two clean `npm ci --ignore-scripts` installs, compare trees and lock bytes, collect CycloneDX SBOMs, package licenses/lifecycle metadata and run the Vite capability fixture. Do not mistake absence of known findings for security certification.
- Resolve Python binary wheels only; record selected wheel metadata and hashes, generate platform-specific hash lock, query OSV for exact wheel distribution versions, then only if clean install twice into clean virtual environments from those same wheels and compare actual distribution identities, verify pip dependencies and basic numeric imports. `threadpoolctl` is a scikit-learn dependency, not a new direct pin. Python wheel inventory is an SBOM input, not a complete signed SBOM. Review transitive license terms, actual license texts, runner toolchain security and both dependency inventories separately.
- Standalone synthetic Vite IIFE main/worker bundle, React and Zod, hashed inline CSP, classic Blob worker, network-disabled Chromium file navigation and result 42. This is a capability fixture, not a Balance Lab implementation, actual desktop-device qualification, full ECharts budget or release approval.
- Preserve command outputs, return codes, candidate input manifests, locks if actually generated, and raw SHA-256 file map. No fabricated lockfiles, omitted failure results or generated test data.

## Upstream references checked for candidate action commits

- https://github.com/actions/checkout/commit/3d3c42e5aac5ba805825da76410c181273ba90b1
- https://github.com/actions/setup-node/commit/249970729cb0ef3589644e2896645e5dc5ba9c38
- https://github.com/actions/setup-python/commit/a309ff8b426b58ec0e2a45f0f869d46889d02405
- https://github.com/actions/upload-artifact/commit/043fb46d1a93c77aae656e7c1c64a875d1fc6a0a

These are actual upstream full commit identities selected for the diagnostic, not a complete action vulnerability or dependency review. Deployment actions are not used or approved by this workflow. Review Vitest/mocker advisories (e.g. https://github.com/vitest-dev/vitest/security/advisories/GHSA-82fw-gwwq-j7x9 and https://github.com/vitest-dev/vitest/security/advisories/GHSA-qxg6-89mg-rqv8) against the actual resolved graph; distinguish optional packages and applicable exposure. Do not infer that React server-component advisories necessarily apply to this client-only React architecture.

## Actual current-session evidence

- v0.10 ZIP matches its published SHA-256, all ten members pass CRC and match the extracted source bytes; all eight owner digests and the manifest digest match the checklist. Checklist is not self-hashed. The baseline archive is unchanged.
- Authoring environment: Node v22.16.0, npm 10.9.2, Python 3.13.5; NumPy 2.3.5, SciPy 1.17.0, SymPy 1.14.0 and scikit-learn 1.8.0 installed, but pytest 9.0.2 differs from candidate 8.4.2. This is not a clean install or a qualified lock.
- `python preflight.py --self-test`: six synthetic structural cases pass. `node --check offline-probe.mjs`: pass. YAML parsed with BaseLoader and manual trigger, read-only contents and four full SHA pins checked.
- Live registry probe `npm view react@19.2.3 version --fetch-retries=0 --fetch-timeout=5000 --registry=https://registry.npmjs.org`: exit 1, EAI_AGAIN DNS. `python -m pip index versions numpy --index-url https://pypi.org/simple --retries 0 --timeout 3`: exit 1, no matching distribution returned; direct PyPI HTTPS probe timed out resolving host. These are network limitations, not proof that the versions are unavailable.
- Browser primitive probe: installed Chromium launched through Playwright; navigation to a synthetic local HTML with hashed inline CSP and Blob worker was blocked (`net::ERR_BLOCKED_BY_ADMINISTRATOR`). No workaround attempted. Offline capability remains NOT_RUN for the resolved Vite stack.
- GitHub connector returned existing repositories with access; none is the dedicated Balance Lab repository. No repository writes, model operations, actual cloud job, locks or deployment occurred. G0 remains OPEN. Full remaining atomic subcases, exceptional exact-operation cancellation and nested schemas remain separate open conditions; no claim that they were closed by this dependency diagnostic.
