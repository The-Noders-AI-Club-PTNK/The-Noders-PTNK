import { defineConfig, devices } from '@playwright/test'

// Multi-device display & performance check for the pages students use.
//   Local (builds and starts the site):  npm run verify
//   Production:                          BASE_URL=https://www.thenodersptnk.com npm run verify
//   (PowerShell: $env:BASE_URL="https://www.thenodersptnk.com"; npm run verify)
const baseURL = process.env.BASE_URL || 'http://localhost:3000'
const isLocal = !process.env.BASE_URL

// In-app browsers PTNK students open links from (emulated by user agent only).
const ZALO_ANDROID_UA =
  'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Mobile Safari/537.36 Zalo android/12100625 ZaloTheme/light ZaloLanguage/vn'
const FACEBOOK_IOS_UA =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 [FBAN/FBIOS;FBAV/470.0.0.0;FBBV/600000000;FBDV/iPhone14,5;FBMD/iPhone;FBSN/iOS;FBSV/17.5;FBSS/3;FBCR/;FBID/phone;FBLC/vi_VN;FBOP/5]'

export default defineConfig({
  testDir: './tests',
  timeout: 60_000,
  fullyParallel: true,
  // Few workers on purpose: many browsers at once skew the LCP numbers.
  workers: 2,
  retries: 0,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL,
    trace: 'retain-on-failure',
  },
  projects: [
    // Laptop
    { name: 'desktop-chrome', use: { ...devices['Desktop Chrome'] } },
    { name: 'desktop-edge', use: { ...devices['Desktop Edge'], channel: 'msedge' } },
    { name: 'desktop-firefox', use: { ...devices['Desktop Firefox'] } },
    { name: 'desktop-safari', use: { ...devices['Desktop Safari'] } },
    // Phones
    { name: 'iphone-safari', use: { ...devices['iPhone 13'] } },
    { name: 'android-chrome', use: { ...devices['Pixel 7'] } },
    { name: 'zalo-in-app', use: { ...devices['Pixel 7'], userAgent: ZALO_ANDROID_UA } },
    { name: 'facebook-in-app', use: { ...devices['iPhone 13'], userAgent: FACEBOOK_IOS_UA } },
    // Tablet
    { name: 'ipad-safari', use: { ...devices['iPad (gen 7)'] } },
  ],
  webServer: isLocal
    ? {
        command: 'npm run build && npm run start',
        url: baseURL,
        reuseExistingServer: true,
        timeout: 300_000,
      }
    : undefined,
})
