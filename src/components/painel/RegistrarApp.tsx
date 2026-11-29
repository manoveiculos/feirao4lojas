'use client';

import { useEffect } from 'react';

/** Registra o service worker que torna o painel instalável como app no celular. */
export function RegistrarApp() {
  useEffect(() => {
    if (process.env.NODE_ENV === 'production' && 'serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js').catch(() => {});
    }
  }, []);
  return null;
}
