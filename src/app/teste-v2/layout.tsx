import type { Metadata } from 'next';
import { Barlow_Condensed, JetBrains_Mono } from 'next/font/google';
import { LeadCaptureProvider } from '@/components/lead/LeadCaptureProvider';
import './v2.css';

const barlowCondensed = Barlow_Condensed({
  subsets: ['latin'],
  weight: ['500', '600', '700'],
  variable: '--font-v2-barlow',
  adjustFontFallback: false,
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  weight: ['400', '500', '600'],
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
