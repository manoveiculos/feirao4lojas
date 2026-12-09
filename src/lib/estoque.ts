import fs from 'node:fs';
import path from 'node:path';
import { LOJAS } from './config';
import { getSettings } from './db/store';
import type { AjusteVeiculo } from './db/types';
import type { EstoqueDatabase, Veiculo } from './types';

export {
  filterVeiculos,
  formatKmDisplay,
  formatVeiculoParaWhatsapp,
  getEstoqueFacets,
  isMoto,
  normalizeSearch,
} from './filters';

export const DATA_FILE_PATH = path.join(process.cwd(), 'data', 'estoque.json');

/** Data-sentinela: veículo que já estava no estoque antes de existir o carimbo de entrada (data real desconhecida). */
export const ENTRADA_LEGADO = '2000-01-01T00:00:00.000Z';

/**
 * Carimba `entradaEm` (1ª vez que o veículo apareceu). Quem já estava no estoque anterior mantém a data;
 * veículo inédito recebe agora; estoque antigo sem data recebe ENTRADA_LEGADO (não dispara aviso retroativo).
 */
function carimbarEntrada(db: EstoqueDatabase): void {
  let anterior: EstoqueDatabase | null = null;
  try {
    if (fs.existsSync(DATA_FILE_PATH)) anterior = JSON.parse(fs.readFileSync(DATA_FILE_PATH, 'utf8')) as EstoqueDatabase;
  } catch {
    anterior = null;
  }
  const porId = new Map<string, string>();
  const porUrl = new Map<string, string>();
  for (const v of anterior?.veiculos ?? []) {
    const t = v.entradaEm || ENTRADA_LEGADO;
    porId.set(v.id, t);
    if (v.urlOriginal) porUrl.set(v.urlOriginal, t);
  }
  const agora = new Date().toISOString();
  for (const v of db.veiculos) {
    v.entradaEm = v.entradaEm || porId.get(v.id) || (v.urlOriginal && porUrl.get(v.urlOriginal)) || (anterior ? agora : ENTRADA_LEGADO);
  }
}

/**
 * Código FIXO por carro: o scraper numera pela posição na lista, que muda quando entra/sai carro,
 * e o código fica gravado na ficha dos leads. Quem já existia mantém o código; carro novo recebe o
 * próximo número da loja (`metadata.ultimoCodigo` impede reaproveitar o de um carro vendido).
 */
export function fixarCodigos(db: EstoqueDatabase, anterior: EstoqueDatabase | null): void {
  if (!anterior?.veiculos?.length) return;
  const porId = new Map(anterior.veiculos.map((v) => [v.id, v.codigo]));
  const porUrl = new Map(anterior.veiculos.filter((v) => v.urlOriginal).map((v) => [v.urlOriginal, v.codigo]));
  const ultimo: Record<string, number> = { ...anterior.metadata?.ultimoCodigo };
  for (const v of anterior.veiculos) {
    const [sigla, n] = v.codigo.split('-');
    ultimo[sigla] = Math.max(ultimo[sigla] ?? 0, Number(n) || 0);
  }
  const usados = new Set<string>();
  const novos = db.veiculos.filter((v) => {
    const antigo = porId.get(v.id) ?? porUrl.get(v.urlOriginal);
    if (!antigo || usados.has(antigo)) return true;
    v.codigo = antigo;
    usados.add(antigo);
    return false;
  });
  for (const v of novos) {
    const sigla = v.codigo.split('-')[0];
    ultimo[sigla] = (ultimo[sigla] ?? 0) + 1;
    v.codigo = `${sigla}-${String(ultimo[sigla]).padStart(3, '0')}`;
  }
  db.metadata.ultimoCodigo = ultimo;
}

/** "NA-013" → "Toyota Yaris … 2022", para telas e avisos. */
export function nomeVeiculo(codigo: string): string {
  const v = loadEstoque().veiculos.find((x) => x.codigo.toLowerCase() === codigo.trim().toLowerCase());
  return v ? `${v.titulo} ${v.anoTexto}` : `carro fora do estoque (${codigo})`;
}

export function saveEstoque(db: EstoqueDatabase): void {
  let anterior: EstoqueDatabase | null = null;
  try {
    if (fs.existsSync(DATA_FILE_PATH)) anterior = JSON.parse(fs.readFileSync(DATA_FILE_PATH, 'utf8')) as EstoqueDatabase;
  } catch {
    anterior = null;
  }
  fixarCodigos(db, anterior);
  carimbarEntrada(db);
  fs.mkdirSync(path.dirname(DATA_FILE_PATH), { recursive: true });
  fs.writeFileSync(DATA_FILE_PATH, JSON.stringify(db, null, 2), 'utf8');
}

/** Aplica a correção manual do admin sobre o carro como veio do site da loja. */
export function aplicarAjuste(v: Veiculo, a: AjusteVeiculo | undefined): Veiculo {
  if (!a) return v;
  const { excluido: _excluido, fotosOcultas, fotoCapa, ...campos } = a;
  const r: Veiculo = { ...v, ...campos };
  if (campos.preco !== undefined) {
    r.precoFormatado = campos.preco
      ? new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 }).format(campos.preco)
      : 'Consulte';
  }
  if (campos.km !== undefined) {
    r.kmFormatado = campos.km === null ? 'Consulte' : `${new Intl.NumberFormat('pt-BR').format(campos.km)} km`;
  }
  const fotos = v.fotos.filter((f) => !fotosOcultas?.includes(f));
  r.fotoCapa = fotoCapa && fotos.includes(fotoCapa) ? fotoCapa : fotos.includes(v.fotoCapa) ? v.fotoCapa : fotos[0] || '';
  r.fotos = r.fotoCapa ? [r.fotoCapa, ...fotos.filter((f) => f !== r.fotoCapa)] : fotos;
  return r;
}

/** Estoque em uso no site, feeds e agente: o dos sites das lojas + as correções manuais. */
export function loadEstoque(): EstoqueDatabase {
  const db = loadEstoqueBruto();
  const ajustes = getSettings().estoqueAjustes ?? {};
  if (!Object.keys(ajustes).length) return db;
  const veiculos = db.veiculos.filter((v) => !ajustes[v.urlOriginal]?.excluido).map((v) => aplicarAjuste(v, ajustes[v.urlOriginal]));
  const porLoja = { ...db.metadata.porLoja };
  for (const slug of Object.keys(porLoja) as Array<keyof typeof porLoja>) {
    porLoja[slug] = veiculos.filter((v) => v.lojaSlug === slug).length;
  }
  return { ...db, veiculos, metadata: { ...db.metadata, totalVeiculos: veiculos.length, porLoja } };
}

/** Só o que veio dos sites, sem correções: é a base de comparação da sincronização. */
export function loadEstoqueBruto(): EstoqueDatabase {
  if (!fs.existsSync(DATA_FILE_PATH)) {
    return {
      metadata: {
        atualizadoEm: new Date(0).toISOString(),
        totalVeiculos: 0,
        porLoja: {
          'nenem-autos': 0,
          'rosa-automoveis': 0,
          'v3-automoveis': 0,
          'manos-veiculos': 0,
        },
        erros: ['Estoque ainda não sincronizado. Execute: npm run sync'],
      },
      lojas: LOJAS,
      veiculos: [],
    };
  }
  const raw = fs.readFileSync(DATA_FILE_PATH, 'utf8');
  const parsed = JSON.parse(raw) as EstoqueDatabase;
  return {
    ...parsed,
    // Always use canonical store config (with sigla, mapsUrl, TODOs and no per-store phone)
    lojas: LOJAS,
    veiculos: (parsed.veiculos || []).map((v) => ({
      ...v,
      // Regra do feirão: todo carro anunciado no site é pronta-entrega.
      pronta_entrega: true,
    })),
  };
}
