import {defineConfig,devices} from '@playwright/test';
export default defineConfig({
 testDir:'tests/e2e',testMatch:['lab.spec.ts','accessibility.spec.ts','deployment.spec.ts'],fullyParallel:false,workers:1,retries:0,timeout:180000,expect:{timeout:15000},
 outputDir:'evidence/wave8-browser/results',
 reporter:[['list'],['json',{outputFile:'evidence/wave8-browser/playwright.json'}],['html',{outputFolder:'playwright-report',open:'never'}]],
 use:{baseURL:'http://127.0.0.1:4173',trace:'retain-on-failure',screenshot:'only-on-failure',acceptDownloads:true},
 projects:[{name:'chromium',use:{...devices['Desktop Chrome']}},{name:'firefox',use:{...devices['Desktop Firefox']}},{name:'webkit',use:{...devices['Desktop Safari']}},{name:'offline-chromium',testMatch:'offline.spec.ts',use:{...devices['Desktop Chrome']}}],
 webServer:[{command:'node_modules/.bin/vite preview --mode wave8-candidate --host 127.0.0.1 --port 4173 --strictPort',url:'http://127.0.0.1:4173',reuseExistingServer:false,timeout:60000},{command:'node scripts/smokePublic.mjs --serve-local',url:'http://127.0.0.1:4174/',reuseExistingServer:false,timeout:60000}],
});
