import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  images: {
    // Fotos redimensionadas e em WebP conforme a tela (a capa de 200 KB vira ~40 KB no celular).
    formats: ['image/webp'],
    minimumCacheTTL: 60 * 60 * 24 * 30,
    remotePatterns: [
      { protocol: 'https', hostname: 's3.amazonaws.com', pathname: '/altimus2.arquivos.prod/**' },
      { protocol: 'https', hostname: 'fotos.altovaleveiculos.com.br' },
    ],
  },
  env: {
    // Allow server/hosting env names without NEXT_PUBLIC_ prefix as fallback
    NEXT_PUBLIC_WHATSAPP_NUMBER:
      process.env.NEXT_PUBLIC_WHATSAPP_NUMBER ||
      process.env.WHATSAPP_NUMBER ||
      '',
    NEXT_PUBLIC_N8N_WEBHOOK_URL:
      process.env.NEXT_PUBLIC_N8N_WEBHOOK_URL ||
      process.env.N8N_WEBHOOK_URL ||
      '',
  },
};

export default nextConfig;
