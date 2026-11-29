import type { MetadataRoute } from 'next';

/** Manifesto do app instalável (PWA) do painel: abre direto no admin, em tela cheia. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Acelera V3 · Admin',
    short_name: 'Acelera Admin',
    description: 'Central de leads, conversas e agente do Feirão Acelera V3.',
    start_url: '/admin',
    scope: '/',
    display: 'standalone',
    orientation: 'portrait',
    background_color: '#062835',
    theme_color: '#062835',
    lang: 'pt-BR',
    icons: [
      { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
      { src: '/icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
    shortcuts: [
      { name: 'Conversas', url: '/admin/conversas' },
      { name: 'Leads', url: '/admin/leads' },
      { name: 'Lista de Espera', url: '/admin/espera' },
    ],
  };
}
