import { loadEstoqueBruto, saveEstoque } from './estoque';
import { mergeAndNormalizeSync } from './normalize';
import { syncAllStores } from './scraper';

let rodando: Promise<Awaited<ReturnType<typeof executar>>> | null = null;

async function executar(extrair: typeof syncAllStores) {
  const inicio = Date.now();
  const anterior = loadEstoqueBruto();
  const antes = anterior.veiculos.length;
  const extraido = await extrair();
  // Proteção por loja: se o site de UMA loja cai, os carros dela continuam (incidente V3 de 18/12/2026)
  const { db, diff } = mergeAndNormalizeSync(antes ? anterior : null, extraido);
  // Segurança geral: não substitui um estoque bom por um vazio (todos os sites fora do ar / bloqueio)
  if (antes > 10 && (!extraido.veiculos.length || db.veiculos.length < antes * 0.5)) {
    return {
      status: 'ignorado' as const,
      motivo: `Extração retornou ${extraido.veiculos.length} veículos (antes: ${antes}). Estoque anterior mantido.`,
      erros: extraido.metadata.erros,
    };
  }
  // o agendador usa esta data para esperar 1 h até a próxima leitura, mesmo quando nada mudou
  db.metadata.atualizadoEm = new Date().toISOString();
  if (diff.lojasEmFallback.length) console.warn('[sync] site fora do ar, estoque anterior mantido:', diff.lojasEmFallback.join(', '));
  saveEstoque(db);
  // estoque mudou: cruza os veículos novos com a lista de espera
  const { rodarMatchEspera } = await import('./espera/espera');
  const espera = await rodarMatchEspera().catch((e) => ({ status: 'erro' as const, erro: String(e) }));
  return {
    status: 'sincronizado' as const,
    duracaoSegundos: Number(((Date.now() - inicio) / 1000).toFixed(1)),
    total: db.metadata.totalVeiculos,
    lojasProtegidas: diff.lojasEmFallback,
    metadata: db.metadata,
    espera,
  };
}

/** Garante uma única sincronização por vez. */
export function sincronizarEstoque(extrair: typeof syncAllStores = syncAllStores) {
  if (!rodando) rodando = executar(extrair).finally(() => (rodando = null));
  return rodando;
}
