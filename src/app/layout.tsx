import type { Metadata, Viewport } from 'next';
import localFont from 'next/font/local';
import { Toaster } from 'sonner';
import { Telemetria } from '@/components/Telemetria';
import { TrackingScripts } from '@/components/TrackingScripts';
import { FEIRAO_CONFIG } from '@/lib/config';
import './globals.css';

// Pixels da Meta do site: o conjunto de dados "WhatsApp" é fixo (o ID é público) e o do ambiente
// (NEXT_PUBLIC_META_PIXEL_ID) continua recebendo os mesmos eventos, sem perder o histórico.
const META_PIXEL_IDS = Array.from(
  new Set(
    ['1477332301040463', process.env.NEXT_PUBLIC_META_PIXEL_ID?.replace(/\D/g, '')].filter(
      (id): id is string => Boolean(id)
    )
  )
);

// Pixel da Meta direto no <head>: o PageView é registrado enquanto a página ainda está chegando,
// sem esperar o JavaScript do site (quem sai rápido também conta).
const META_PIXEL_SCRIPT = `!function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,document,'script','https://connect.facebook.net/en_US/fbevents.js');${META_PIXEL_IDS.map((id) => `fbq('init','${id}');`).join('')}fbq('track','PageView');`;

// Fontes dentro do projeto: o build não depende do Google Fonts (já derrubou uma publicação).
const plusJakarta = localFont({
  src: [
    { path: './fonts/plus-jakarta-sans.woff2', weight: '400 800', style: 'normal' },
    { path: './fonts/plus-jakarta-sans-italic.woff2', weight: '400 800', style: 'italic' },
  ],
  variable: '--font-jakarta',
  adjustFontFallback: false,
});

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 5,
  viewportFit: 'cover',
  themeColor: '#062835',
};

const ogImageUrl = `${FEIRAO_CONFIG.siteUrl}${FEIRAO_CONFIG.ogImage}`;

export const metadata: Metadata = {
  metadataBase: new URL(FEIRAO_CONFIG.siteUrl),
  title: 'Acelera V3 | Feirão de carros em Rio do Sul, 14 a 23 de dezembro',
  description:
    'De 14 a 23 de dezembro em Rio do Sul/SC. Saia rodando na hora, com a 1ª parcela só depois do Carnaval. Taxas especiais C6 Bank e Viacredi Alto Vale. Manos Veículos, Neném Autos, Rosa Automóveis e V3 Automóveis.',
  openGraph: {
    title: 'Acelera V3 | Feirão de carros em Rio do Sul, 14 a 23 de dezembro',
    description:
      'Último feirão do ano na região. Saia rodando na hora, com a 1ª parcela só depois do Carnaval e taxas especiais C6 Bank e Viacredi Alto Vale.',
    type: 'website',
    locale: 'pt_BR',
    url: FEIRAO_CONFIG.siteUrl,
    images: [
      {
        url: ogImageUrl,
        width: 1600,
        height: 720,
        alt: 'Acelera V3 — Feirão de carros em Rio do Sul, 14 a 23 de dezembro',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Acelera V3 | Feirão de carros em Rio do Sul, 14 a 23 de dezembro',
    description:
      'Saia rodando na hora, com a 1ª parcela só depois do Carnaval. Taxas especiais C6 Bank e Viacredi Alto Vale.',
    images: [ogImageUrl],
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="pt-BR" className={plusJakarta.variable}>
      <head>
        <script id="meta-pixel" dangerouslySetInnerHTML={{ __html: META_PIXEL_SCRIPT }} />
      </head>
      <body className="font-[family-name:var(--font-jakarta)] antialiased selection:bg-orange-500/20 selection:text-slate-950">
        {/* Registro da visita para quem navega sem JavaScript */}
        <noscript>
          {META_PIXEL_IDS.map((id) => (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              key={id}
              height="1"
              width="1"
              style={{ display: 'none' }}
              alt=""
              src={`https://www.facebook.com/tr?id=${id}&ev=PageView&noscript=1`}
            />
          ))}
        </noscript>
        {children}
        <Toaster position="top-center" richColors closeButton />
        <TrackingScripts />
        <Telemetria />
      </body>
    </html>
  );
}
