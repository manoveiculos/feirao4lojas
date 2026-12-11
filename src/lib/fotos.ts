/**
 * Fotos do estoque no tamanho da tela.
 * - Alto Vale já publica cada foto em 400 e 800 px (WebP): é só pedir o tamanho certo.
 * - S3 (JPG grande): passa pelo otimizador do Next, que redimensiona, converte para WebP e guarda em cache.
 * - Qualquer outro endereço segue como veio.
 */
const ALTO_VALE = /^(https:\/\/fotos\.altovaleveiculos\.com\.br\/.+\/)800\.webp$/;
const S3 = 'https://s3.amazonaws.com/altimus2.arquivos.prod/';

/** `largura` precisa ser uma das larguras padrão do Next (256, 384, 640, 750, 828, 1080…). */
export function fotoOtimizada(url: string, largura: number): string {
  const av = url.match(ALTO_VALE);
  if (av) return largura <= 480 ? `${av[1]}400.webp` : url;
  if (url.startsWith(S3)) return `/_next/image?url=${encodeURIComponent(url)}&w=${largura}&q=70`;
  return url;
}

/** `loader` do <Image> dos cartões. */
export function fotoLoader({ src, width }: { src: string; width: number }): string {
  return fotoOtimizada(src, width);
}
