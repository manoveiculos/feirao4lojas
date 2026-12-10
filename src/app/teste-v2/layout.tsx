import type { Metadata } from 'next';
import localFont from 'next/font/local';
import { LeadCaptureProvider } from '@/components/lead/LeadCaptureProvider';
import './v2.css';

const barlowCondensed = localFont({
  src: [
    { path: '../fonts/barlow-condensed-500.woff2', weight: '500', style: 'normal' },
    { path: '../fonts/barlow-condensed-600.woff2', weight: '600', style: 'normal' },
    { path: '../fonts/barlow-condensed-700.woff2', weight: '700', style: 'normal' },
  ],
  variable: '--font-v2-barlow',
  adjustFontFallback: false,
});

const jetbrainsMono = localFont({
  src: '../fonts/jetbrains-mono.woff2',
  weight: '400 600',
  variable: '--font-v2-mono',
  adjustFontFallback: false,
});

export const metadata: Metadata = {
  title: 'Acelera V3 (Teste V2) | Feirão de carros em Rio do Sul, 14 a 23 de dezembro',
  description:
    'Versão de teste V2 com navegação editorial focada em alta conversão de leads — Feirão Acelera V3 em Rio do Sul/SC.',
  robots: { index: false, follow: false },
};

export default function TesteV2Layout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <div
      className={`v2-root min-h-screen bg-white text-[#090b0e] ${barlowCondensed.variable} ${jetbrainsMono.variable}`}
    >
      <LeadCaptureProvider>{children}</LeadCaptureProvider>
    </div>
  );
}
