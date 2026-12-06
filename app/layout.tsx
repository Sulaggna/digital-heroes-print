import type { Metadata, Viewport } from 'next';
import localFont from 'next/font/local';
import './globals.css';
import { SiteHeader } from '@/components/SiteHeader';
import { SiteFooter } from '@/components/SiteFooter';

const head = localFont({
  src: [
    { path: '../public/fonts/Poppins-Medium.ttf', weight: '500' },
    { path: '../public/fonts/Poppins-Bold.ttf', weight: '700' },
  ],
  variable: '--font-head',
  display: 'swap',
});
const body = localFont({
  src: [
    { path: '../public/fonts/FiraSans-Regular.ttf', weight: '400' },
    { path: '../public/fonts/FiraSans-Medium.ttf', weight: '500' },
    { path: '../public/fonts/FiraSans-Bold.ttf', weight: '700' },
  ],
  variable: '--font-body',
  display: 'swap',
});

export const metadata: Metadata = {
  title: { default: 'Digital Heroes Print', template: '%s · Digital Heroes Print' },
  description: 'Labels, race numbers, MTB boards, stamps, trophies and laser-cut work. Configure, design, proof and order online with instant prices.',
};

export const viewport: Viewport = { themeColor: '#E6007E', width: 'device-width', initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-IN" className={`${head.variable} ${body.variable}`}>
      <body className="flex min-h-screen flex-col">
        <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:bg-paper focus:px-3 focus:py-2">Skip to content</a>
        <SiteHeader />
        <main id="main" className="flex-1">{children}</main>
        <SiteFooter />
      </body>
    </html>
  );
}
