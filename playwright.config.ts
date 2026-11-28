import { defineConfig, devices } from '@playwright/test'

const remote = process.env.FUJITETSU_TEST_URL
const url = remote || 'http://localhost:4173'

export default defineConfig({
  testDir:'./tests/e2e',
  timeout:75_000,
  expect:{timeout:10_000},
  fullyParallel:false,
  workers:1,
  use:{
    baseURL:url, locale:'ja-JP', timezoneId:'Asia/Tokyo', trace:'retain-on-failure', screenshot:'only-on-failure',
    proxy:process.env.FUJITETSU_TEST_PROXY ? {server:process.env.FUJITETSU_TEST_PROXY}:undefined,
  },
  projects:[
    {name:'android-chromium',use:{...devices['Pixel 7']}},
    {name:'iphone-webkit',use:{...devices['iPhone 14']}},
  ],
  webServer: remote ? undefined : { command:'npm run preview -- --port 4173 --strictPort',url,reuseExistingServer:true },
})
