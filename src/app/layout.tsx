import type { Metadata } from 'next'
import { Be_Vietnam_Pro, JetBrains_Mono, Shrikhand } from 'next/font/google'
import './globals.css'
import { AuthProvider } from '@/components/AuthProvider'
import { ToastProvider } from '@/components/Toast'
import { ConfirmProvider } from '@/components/ConfirmDialog'
import { LanguageProvider } from '@/components/LanguageProvider'
import { Header } from '@/components/Header'
import { Footer } from '@/components/Footer'
import { Motion } from '@/components/Motion'
import { SITE_CONFIG } from '@/lib/constants'

// Be Vietnam Pro carries the whole UI (full Vietnamese diacritics support);
// JetBrains Mono is reserved for dates, numbers and small labels; Shrikhand is
// used only for the "The Noders" wordmark.
const beVietnamPro = Be_Vietnam_Pro({
  subsets: ['latin', 'vietnamese'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-sans',
  display: 'swap',
  fallback: ['system-ui', 'arial'],
})
const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin', 'vietnamese'],
  weight: ['400', '500'],
  variable: '--font-mono',
  display: 'swap',
  fallback: ['ui-monospace', 'monospace'],
})
export const shrikhand = Shrikhand({
  weight: '400',
  subsets: ['latin'],
  variable: '--font-shrikhand',
  display: 'swap',
  fallback: ['system-ui', 'cursive'],
})

export const metadata: Metadata = {
  title: {
    default: SITE_CONFIG.name,
    template: `%s | ${SITE_CONFIG.name}`,
  },
  description: SITE_CONFIG.description,
  keywords: ['AI', 'Machine Learning', 'Workshop', 'Club', 'Products', 'Portfolio'],
  authors: [{ name: SITE_CONFIG.name }],
  creator: SITE_CONFIG.name,
  verification: {
    google: [
      'C_XZICiFp6a496BsWT2-tAY_NEVaBNCnY4drwerjuaU',
      'U4mf5zI3XL23XSN10kTbk00lqooYO-IJ-8GEiz6bCv8',
    ],
  },
  icons: {
    icon: [
      { url: '/logo.png', sizes: 'any' },
      { url: '/logo.png', type: 'image/png', sizes: '512x512' },
    ],
    apple: '/logo.png',
    shortcut: '/logo.png',
  },
  openGraph: {
    type: 'website',
    locale: 'en_US',
    url: SITE_CONFIG.url,
    title: SITE_CONFIG.name,
    description: SITE_CONFIG.description,
    siteName: SITE_CONFIG.name,
  },
  twitter: {
    card: 'summary_large_image',
    title: SITE_CONFIG.name,
    description: SITE_CONFIG.description,
    creator: '@aiagentclub',
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      'max-video-preview': -1,
      'max-image-preview': 'large',
      'max-snippet': -1,
    },
  },
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="en" className="dark">
      <body suppressHydrationWarning className={`${beVietnamPro.variable} ${jetbrainsMono.variable} ${shrikhand.variable} font-sans bg-dark-bg text-text-primary min-h-screen flex flex-col`}>
        <ToastProvider>
          <ConfirmProvider>
            <AuthProvider>
              <LanguageProvider>
                <Header />
                <main className="flex-1">
                  {children}
                </main>
                <Footer />
                <Motion />
              </LanguageProvider>
            </AuthProvider>
          </ConfirmProvider>
        </ToastProvider>
      </body>
    </html>
  )
}