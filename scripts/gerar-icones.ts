/** Gera os ícones do app (PWA) em public/icons. Uso: npx tsx scripts/gerar-icones.ts */
import sharp from 'sharp';
import { mkdirSync } from 'node:fs';

const svg = (padding: number) => `
<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512">
  <rect width="512" height="512" fill="#062835"/>
  <g transform="translate(256 256) scale(${1 - padding * 2}) translate(-256 -256)">
    <path d="M96 352 L256 96 L416 352 L352 352 L256 192 L160 352 Z" fill="#fb923c"/>
    <rect x="96" y="384" width="320" height="32" rx="16" fill="#ffffff"/>
  </g>
</svg>`;

mkdirSync('public/icons', { recursive: true });
const alvos: Array<[string, number, number]> = [
  ['icon-192.png', 192, 0.05],
  ['icon-512.png', 512, 0.05],
  ['maskable-512.png', 512, 0.18], // área segura para ícones adaptativos do Android
  ['apple-touch-icon.png', 180, 0.08],
];
(async () => {
  for (const [nome, tam, pad] of alvos) {
    await sharp(Buffer.from(svg(pad))).resize(tam, tam).png().toFile(`public/icons/${nome}`);
    console.log('ok', nome);
  }
})();
