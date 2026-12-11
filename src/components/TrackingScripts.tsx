'use client';

import { useEffect } from 'react';
import Script from 'next/script';
import { persistTrackingParams } from '@/lib/tracking';

const GA4_ID = process.env.NEXT_PUBLIC_GA4_ID?.trim() || '';

export function TrackingScripts() {
  useEffect(() => {
    persistTrackingParams();
  }, []);

  return (
    <>
      {GA4_ID && (
        <>
          <Script
            src={`https://www.googletagmanager.com/gtag/js?id=${GA4_ID}`}
            strategy="afterInteractive"
          />
          <Script id="ga4-init" strategy="afterInteractive">
            {`
              window.dataLayer = window.dataLayer || [];
              function gtag(){dataLayer.push(arguments);}
              window.gtag = gtag;
              gtag('js', new Date());
              gtag('config', '${GA4_ID}');
            `}
          </Script>
        </>
      )}
    </>
  );
}
