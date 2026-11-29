# Blockbound authored coverage

Requires the voxel-boundary changes in tests/world-rules.test.cjs and Node 24.
Provision the separately locked tooling with npm --prefix coverage-tools ci and
its matching Chromium with Playwright. Set PLAYWRIGHT_BROWSERS_PATH if using a
previously provisioned matching browser.

Set THREE_VERIFIED to the path to the independently verified original Three module:

- Official URL: https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js
- SHA-256: ce1fa418de16a19495a9f72495580e3015d7745c296d3ce0485897f902ddedfb
- Upstream Git blob: 6bc781491ae24ffd29ee22c8f019cdb67c2c61b7

Then run npm --prefix coverage-tools run coverage or node coverage-tools/report.cjs
from the repository root. The reporter does not download the CDN module. It refuses
a digest mismatch and fulfills just the existing Three import request from the
provided bytes. All other browser network traffic is limited to ephemeral loopback.

The denominator is the whole authored src/game.ts. The reporter checks the emitted
JavaScript matches the TypeScript build, then merges coverage from extracted
production function fixtures and genuine Chromium WebGL2 via software rendering.
No physical GPU or successful placement in the interactive browser test is claimed;
the isolated rules fixture asserts valid placement and protected edits.

Coverage is report-only. The 85% and 80% goals are informational; failed tests or
measurement errors remain failures. Set COVERAGE_OUTPUT outside the repo to save
both JSON files. GitHub Actions can use the job summary without an artifact action.
