import { test, expect } from '@playwright/test'

// Pages Road to VOAI students will open.
const PAGES = [
  { name: 'home', path: '/' },
  { name: 'posts', path: '/posts' },
  { name: 'education', path: '/education' },
  { name: 'contest', path: '/contest' },
  { name: 'verify', path: '/verify' },
  { name: 'login', path: '/login' },
]

// Largest Contentful Paint budget (ms). Over 4s is "poor" per Core Web Vitals.
const LCP_BUDGET_MS = 4000

for (const { name, path } of PAGES) {
  test(`${name} (${path})`, async ({ page }, testInfo) => {
    const consoleErrors: string[] = []
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text())
    })
    page.on('pageerror', (err) => consoleErrors.push(err.message))

    // 1. Page loads
    const response = await page.goto(path, { waitUntil: 'load' })
    expect(response?.status(), 'HTTP status').toBeLessThan(400)
    await page.waitForLoadState('networkidle').catch(() => {})

    // 2. No horizontal overflow (the most common mobile layout bug)
    const overflow = await page.evaluate(() => {
      const viewport = window.innerWidth
      const width = document.documentElement.scrollWidth
      const offenders = Array.from(document.querySelectorAll('body *'))
        .filter((el) => el.getBoundingClientRect().right > viewport + 1)
        .slice(0, 5)
        .map((el) => `${el.tagName.toLowerCase()}${el.className && typeof el.className === 'string' ? '.' + el.className.trim().split(/\s+/).slice(0, 2).join('.') : ''}`)
      return { viewport, width, offenders }
    })
    expect.soft(
      overflow.width,
      `page is wider than the screen (${overflow.width}px > ${overflow.viewport}px); widest elements: ${overflow.offenders.join(', ')}`
    ).toBeLessThanOrEqual(overflow.viewport + 1)

    // 3. No broken images (among images that finished loading)
    const brokenImages = await page.evaluate(() =>
      Array.from(document.images)
        .filter((img) => img.complete && img.naturalWidth === 0 && img.src)
        .map((img) => img.src)
    )
    expect.soft(brokenImages, 'broken images').toEqual([])

    // 4. No console errors
    expect.soft(consoleErrors, 'console errors').toEqual([])

    // 5. Performance: Largest Contentful Paint (Chromium/Firefox report it; WebKit may not)
    const lcp = await page.evaluate(
      () =>
        new Promise<number | null>((resolve) => {
          if (!('PerformanceObserver' in window) || !PerformanceObserver.supportedEntryTypes?.includes('largest-contentful-paint')) {
            return resolve(null)
          }
          let last = 0
          new PerformanceObserver((list) => {
            for (const entry of list.getEntries()) last = entry.startTime
          }).observe({ type: 'largest-contentful-paint', buffered: true })
          setTimeout(() => resolve(last || null), 500)
        })
    )
    testInfo.annotations.push({ type: 'LCP', description: lcp === null ? 'not supported' : `${Math.round(lcp)} ms` })
    if (lcp !== null) {
      expect.soft(lcp, `LCP ${Math.round(lcp)}ms is over the ${LCP_BUDGET_MS}ms budget`).toBeLessThanOrEqual(LCP_BUDGET_MS)
    }

    // 6. Screenshot for human review in the HTML report
    await testInfo.attach(`${name}.png`, {
      body: await page.screenshot({ fullPage: true }),
      contentType: 'image/png',
    })
  })
}
