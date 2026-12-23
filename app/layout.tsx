import type { Metadata } from 'next';
import { Inter, Fraunces } from 'next/font/google';
import { BRAND } from '@/config/brand';
import './globals.css';

const inter = Inter({
  subsets: ['latin'],
  variable: '--font-inter',
  display: 'swap',
});

const fraunces = Fraunces({
  subsets: ['latin'],
  variable: '--font-fraunces',
  display: 'swap',
  axes: ['SOFT', 'WONK'],
});

export const metadata: Metadata = {
  title: {
    default: BRAND.nameWithDescriptor,
    template: `%s · ${BRAND.name}`,
  },
  description: BRAND.shortDescription,
  // No metadataBase until the domain is decided (docs/00 decision 5).
  robots: { index: true, follow: true },
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={`${inter.variable} ${fraunces.variable}`}>
      <body>{children}</body>
    </html>
  );
}
