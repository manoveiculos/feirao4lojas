import type { Lead } from '../db/types';
import { loadEstoque } from '../estoque';
import { normalizeSearch } from '../filters';
import type { Veiculo } from '../types';

/**
 * O que o cliente procura x o que existe no estoque AGORA.
 * Regra: só se oferece foto ou horário de um carro que está em `vistos`, `doModelo` ou `daCategoria`.
 */
export interface InteresseNoEstoque {
  /** Carros que ele já viu/escolheu e continuam no estoque (o mais recente por último). */
  vistos: Veiculo[];
  /** Carros do estoque com o modelo (e o ano) que ele pediu. */
  doModelo: Veiculo[];
  /** Carros do estoque na categoria que ele pediu. */
  daCategoria: Veiculo[];
  /** O modelo pedido, nas palavras do cadastro ("Fiat Uno ou Palio"); vazio quando ele não disse. */
  procura: string;
}

/** Palavras que os sites juntam ao modelo e o cliente não costuma dizer ("S-10 Pick-up", "Dolphin EV"). */
const COMPLEMENTO = /\s+(?:pick-?up|hatch|sedan|ev)$/;

/** "T-Cross" acha "T-Cross", "t cross" e "tcross"; "Gol" não acha "Golf". */
function citaModelo(texto: string, modelo: string): boolean {
  const partes = normalizeSearch(modelo).replace(COMPLEMENTO, '').split(/[\s-]+/).filter(Boolean);
  if (!partes.length) return false;
  const re = partes.map((p) => p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('[\\s-]*');
  return new RegExp(`(?<![a-z0-9])${re}(?![a-z0-9])`).test(texto);
}

const anos = (s: string) => (s.match(/\b(?:19[5-9]\d|20[0-4]\d)\b/g) ?? []).map(Number);

/** Ano citado no pedido: "2022", "2011-2015", "2012 em diante". Sem ano no pedido, qualquer um serve. */
function anoServe(texto: string, v: Veiculo): boolean {
  const pedidos = anos(texto);
  const doCarro = anos(v.anoTexto);
  if (!pedidos.length || !doCarro.length) return true;
  const min = /\bate\s+(?:19|20)\d\d/.test(texto) ? 0 : Math.min(...pedidos);
  const max = /em diante|a partir|acima|pra cima|para cima|\d\s*\+|mais nov/.test(texto) ? Infinity : Math.max(...pedidos);
  return doCarro.some((a) => a >= min && a <= max);
}

export function interesseNoEstoque(lead: Pick<Lead, 'perfil' | 'veiculosDescartados'>): InteresseNoEstoque {
  const recusados = new Set((lead.veiculosDescartados ?? []).map((c) => c.toUpperCase()));
  const estoque = loadEstoque().veiculos.filter((v) => !recusados.has(v.codigo.toUpperCase()));
  const { veiculosInteresse, marca_modelo, categoria } = lead.perfil;
  const pedido = normalizeSearch(marca_modelo ?? '');
  const cat = normalizeSearch(categoria ?? '');
  return {
    vistos: veiculosInteresse.flatMap((c) => estoque.find((v) => v.codigo.toUpperCase() === c.toUpperCase()) ?? []),
    doModelo: pedido ? estoque.filter((v) => citaModelo(pedido, v.modelo) && anoServe(pedido, v)) : [],
    daCategoria: cat ? estoque.filter((v) => normalizeSearch(v.categoria) === cat) : [],
    procura: (marca_modelo ?? '').replace(/\s*\([^)]*\)/g, '').trim(),
  };
}

const nomeAno = (v: Veiculo) => `${v.marca} ${v.modelo} ${v.anoTexto}`.replace(/\s{2,}/g, ' ').trim();

/** "Fiat Argo 2023"; com vários iguais, só "Fiat Strada"; no máximo 2 modelos. */
export function listarCarros(carros: Veiculo[]): string {
  const porModelo = new Map<string, Veiculo[]>();
  for (const v of carros) porModelo.set(`${v.marca} ${v.modelo}`, [...(porModelo.get(`${v.marca} ${v.modelo}`) ?? []), v]);
  const nomes = [...porModelo].slice(0, 2).map(([nome, vs]) => (vs.length === 1 ? nomeAno(vs[0]) : nome));
  return nomes.join(' e ');
}

/** Orientação para a Val escrever a retomada sem oferecer carro que não temos. */
export function estoqueParaVal(i: InteresseNoEstoque): string {
  const temos = [...new Set([...i.vistos, ...i.doModelo].map(nomeAno))].slice(0, 8);
  return (
    (temos.length ? `Do que ele viu ou procura, está no estoque AGORA: ${temos.join('; ')}. ` : '') +
    (i.procura && !i.doModelo.length
      ? `O modelo que ele pediu ("${i.procura}") NÃO foi encontrado no estoque agora: não ofereça fotos nem horário para ver esse carro; pergunte se ele quer ver opções parecidas. `
      : '') +
    'Nunca ofereça fotos ou visita de um carro que você não sabe se está no estoque. '
  );
}
