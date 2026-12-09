import type { Veiculo } from '@/lib/types';

/**
 * Faixas de valor padrão compartilhadas entre Home e Catálogo V2.
 */
export const V2_PRICE_RANGES = [
  { label: 'Qualquer valor', value: '' },
  { label: 'Até R$ 60 mil', value: '60000' },
  { label: 'Até R$ 80 mil', value: '80000' },
  { label: 'Até R$ 100 mil', value: '100000' },
  { label: 'Até R$ 130 mil', value: '130000' },
  { label: 'Até R$ 170 mil', value: '170000' },
  { label: 'Até R$ 220 mil', value: '220000' },
] as const;

/**
 * Máscara brasileira para telefone/WhatsApp (10 ou 11 dígitos).
 */
export function formatPhoneBr(value: string): string {
  const digits = value.replace(/\D/g, '').slice(0, 11);
  if (digits.length <= 2) return digits;
  if (digits.length <= 6) return `(${digits.slice(0, 2)}) ${digits.slice(2)}`;
  if (digits.length <= 10) {
    return `(${digits.slice(0, 2)}) ${digits.slice(2, 6)}-${digits.slice(6)}`;
  }
  return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7)}`;
}

/**
 * Formata valor inteiro em BRL (ex: R$ 1.890).
 */
export function formatBrlShort(value: number): string {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
    maximumFractionDigits: 0,
  }).format(Math.round(value));
}

/**
 * Estimativa transparente de parcela (Tabela Price, taxa de referência 1,69% a.m.).
 * Sempre exibida como estimativa sujeita à análise de crédito C6 Bank / Viacredi.
 */
export function estimateInstallment(
  preco: number | null,
  entradaPct = 20,
  parcelas = 48,
  taxaMensal = 0.0169
): {
  entradaValor: number;
  valorFinanciado: number;
  parcelaEstimada: number;
} | null {
  if (!preco || preco <= 0) return null;
  const pct = Math.min(Math.max(entradaPct, 0), 80);
  const entradaValor = Math.round((preco * pct) / 100);
  const valorFinanciado = Math.max(0, preco - entradaValor);
  if (valorFinanciado <= 0 || parcelas <= 0) {
    return { entradaValor, valorFinanciado: 0, parcelaEstimada: 0 };
  }
  const fator = Math.pow(1 + taxaMensal, parcelas);
  const parcelaEstimada = Math.round(
    (valorFinanciado * (taxaMensal * fator)) / (fator - 1)
  );
  return { entradaValor, valorFinanciado, parcelaEstimada };
}

/**
 * Formata data ISO de atualização do estoque em formato humano curto (ex: "02/12 às 04h30").
 */
export function formatUpdatedLabel(iso?: string): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'America/Sao_Paulo',
  }).format(d);
}

/**
 * Ordenação inteligente para vitrine: prioriza pronta entrega, carros com preço e galeria completa.
 */
export function sortForVitrine(list: Veiculo[]): Veiculo[] {
  return [...list].sort((a, b) => {
    if (a.pronta_entrega !== b.pronta_entrega) return a.pronta_entrega ? -1 : 1;
    const hasPriceA = a.preco !== null ? 1 : 0;
    const hasPriceB = b.preco !== null ? 1 : 0;
    if (hasPriceA !== hasPriceB) return hasPriceB - hasPriceA;
    return (b.fotos.length || 0) - (a.fotos.length || 0);
  });
}
