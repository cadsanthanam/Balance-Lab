# Security policy

## Current scope

Balance Lab is a private engineering candidate, not a supported production release. No public version, security certification or physical safety claim is made. The application performs local numerical simulation and accepts configuration and evidence files; it must not collect personal data, transmit experiment contents or load third-party runtime assets.

## Reporting

Notify the project owner through an existing private communication channel. A dedicated owner-approved reporting contact has not yet been established; this is a release blocker. Do not post exploitable details, credentials, private source or personal information in public issues. For a report, include the exact build/commit identity, browser and OS, a minimal synthetic reproduction, expected and actual behavior, and relevant redacted logs. Do not include student or institutional records.

## Response and release control

The owner should triage scientific integrity, security and availability separately; preserve reproducible evidence privately and assess affected versions and gates. For a confirmed vulnerability or scientific defect, stop promotion, obtain an owner decision on withdrawal or rollback, repair the affected source, repeat impacted scientific/security/browser tests, and issue a correction when appropriate.

CSP, input validation, archive safety, supply-chain audits and browser network isolation are tested independently; a passing automated check is not proof of complete security. GitHub Pages response-header capabilities must be verified before release. Never weaken browser security to run the offline artifact. Only exact approved and verified artifacts may be deployed or restored. There is currently no qualified release to roll back to.
