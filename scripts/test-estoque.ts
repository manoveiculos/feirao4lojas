/**
 * Proteção do estoque por loja (incidente de 18/12/2026: o site da V3 saiu do ar e a sincronização
 * apagou os 28 carros dela do feirão). Roda numa pasta temporária, com dados fictícios e sem rede.
 *
 *   npx tsx scripts/test-estoque.ts
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

process.env.WHATSAPP_PROVIDER = 'none';
process.env.SUPABASE_URL = '';
process.env.NEXT_PUBLIC_SUPABASE_URL = '';
process.env.SUPABASE_SERVICE_ROLE_KEY = '';
process.env.ANTHROPIC_API_KEY = '';
process.env.OPENAI_API_KEY = '';
process.env.META_CAPI_TOKEN = '';
const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'av3-estoque-'));
process.env.DATA_DIR = path.join(pasta, 'dados');
process.chdir(pasta); // data/estoque.json é relativo à pasta atual: nunca toca no do projeto
globalThis.fetch = (async (u: unknown) => {
  throw new Error(`[teste] rede bloqueada: ${String(u)}`);
}) as typeof fetch;
console.warn = () => {};

let falhas = 0;
const ok = (c: unknown, m: string) => {
  console.log(`  ${c ? '✔' : '✘'} ${m}`);
  if (!c) falhas++;
};

async function main() {
  const { LOJAS } = await import('../src/lib/config');
  const { loadEstoqueBruto, saveEstoque } = await import('../src/lib/estoque');
  const { sincronizarEstoque } = await import('../src/lib/sync-job');
  type Db = ReturnType<typeof loadEstoqueBruto>;
  type Slug = Db['veiculos'][number]['lojaSlug'];

  const QTD: Record<Slug, number> = { 'manos-veiculos': 38, 'v3-automoveis': 28, 'nenem-autos': 18, 'rosa-automoveis': 9 };
  const montar = (qtd: Partial<Record<Slug, number>>, erros: string[] = []): Db => {
    const veiculos = LOJAS.flatMap((l) =>
      Array.from({ length: qtd[l.slug] ?? QTD[l.slug] }, (_, i) => ({
        id: `${l.slug}-${i}`, codigo: `${l.sigla}-${String(i + 1).padStart(3, '0')}`, lojaSlug: l.slug, lojaNome: l.nome,
        titulo: `Carro ${i}`, marca: 'Fiat', modelo: 'Uno', versao: '1.0', categoria: 'hatch', combustivel: 'Flex', cambio: 'Manual',
        anoFabricacao: 2015, anoModelo: 2015, anoTexto: '2015', preco: 30000 + i, precoFormatado: `R$ ${30000 + i}`, km: 1000, kmFormatado: '1.000 km',
        fotos: [], fotoCapa: '', opcionais: [], descricao: '', urlOriginal: `https://exemplo.invalid/${l.slug}/${i}`, pronta_entrega: true,
      }))
    ) as unknown as Db['veiculos'];
    return { metadata: { atualizadoEm: new Date().toISOString(), totalVeiculos: veiculos.length, porLoja: { ...QTD, ...qtd }, erros }, lojas: LOJAS, veiculos };
  };
  const conta = (slug: Slug) => loadEstoqueBruto().veiculos.filter((v) => v.lojaSlug === slug).length;
  const quedaV3 = '[V3 Automóveis] Falha ao listar página 1: TypeError: fetch failed';

  saveEstoque(montar({}));
  const codigosV3 = () => loadEstoqueBruto().veiculos.filter((v) => v.lojaSlug === 'v3-automoveis').map((v) => `${v.id}=${v.codigo}=${v.entradaEm}`).sort().join();
  const antes = codigosV3();

  console.log('\n1) Site da V3 fora do ar; Manos vendeu 1 carro');
  let r = await sincronizarEstoque(async () => montar({ 'v3-automoveis': 0, 'manos-veiculos': 37 }, [quedaV3]));
  ok(r.status === 'sincronizado' && conta('v3-automoveis') === 28, 'os 28 carros da V3 continuam');
  ok(conta('manos-veiculos') === 37, 'a venda da Manos é aplicada normalmente');
  ok(codigosV3() === antes, 'código e data de entrada dos carros da V3 não mudam');
  ok('lojasProtegidas' in r && r.lojasProtegidas?.join() === 'v3-automoveis', 'a V3 aparece como loja protegida');

  console.log('\n2) Continua fora do ar na leitura seguinte, sem nenhuma outra mudança');
  const db = loadEstoqueBruto();
  db.metadata.atualizadoEm = '2026-01-01T00:00:00.000Z';
  fs.writeFileSync(path.join(pasta, 'data', 'estoque.json'), JSON.stringify(db));
  await sincronizarEstoque(async () => montar({ 'v3-automoveis': 0, 'manos-veiculos': 37 }, [quedaV3]));
  ok(conta('v3-automoveis') === 28, 'os 28 carros da V3 continuam');
  ok(Date.now() - Date.parse(loadEstoqueBruto().metadata.atualizadoEm) < 60_000, 'a data avança (não relê os sites a cada minuto)');

  console.log('\n3) Leitura pela metade, com erro');
  await sincronizarEstoque(async () => montar({ 'v3-automoveis': 5 }, [quedaV3]));
  ok(conta('v3-automoveis') === 28, '5 de 28 com erro → mantém os 28');

  console.log('\n4) Site volta com menos carros, sem erro');
  await sincronizarEstoque(async () => montar({ 'v3-automoveis': 12 }));
  ok(conta('v3-automoveis') === 12, 'vendas reais são aplicadas');

  console.log('\n5) Os quatro sites fora do ar');
  r = await sincronizarEstoque(async () => montar({ 'v3-automoveis': 0, 'manos-veiculos': 0, 'nenem-autos': 0, 'rosa-automoveis': 0 }, [quedaV3]));
  ok(r.status === 'ignorado' && loadEstoqueBruto().veiculos.length === 77, 'nada muda');

  console.log('\n6) Cada carro mantém o mesmo código');
  const { store, aplicar } = { store: await import('../src/lib/db/store'), aplicar: await import('../src/lib/estoque') };
  const base = montar({ 'v3-automoveis': 0, 'manos-veiculos': 0, 'nenem-autos': 0, 'rosa-automoveis': 1 }).veiculos[0];
  const carro = (c: Partial<typeof base>) => ({ ...base, entradaEm: undefined, ...c });
  const nivus = (cor: string, anos: string) => carro({ id: 'manos-veiculos-nivus-aut-b', lojaSlug: 'manos-veiculos', codigo: 'MV-001', urlOriginal: `https://manos.invalid/veiculos/nivus-aut-${cor}-${anos}/` });
  const strada = (titulo: string) => carro({ id: `rosa-automoveis-${titulo.slice(-4)}-rio-do-sul-176469`, codigo: 'RA-009', titulo, urlOriginal: `https://portal.invalid/carros/${titulo}-rio-do-sul-176469` });
  const dbDe = (veiculos: ReturnType<typeof carro>[]) => ({ ...montar({}), metadata: { ...montar({}).metadata }, veiculos: veiculos.map((v) => ({ ...v })) }) as Db;
  const arquivo = path.join(pasta, 'data', 'estoque.json');
  const [branco23, branco20] = [nivus('branca', '2023-2024'), nivus('branca', '2020-2021')];
  // como está hoje no arquivo: dois carros com o MESMO id
  fs.writeFileSync(arquivo, JSON.stringify(dbDe([{ ...branco23, codigo: 'MV-072', entradaEm: '2000-01-01T00:00:00.000Z' }, { ...branco20, codigo: 'MV-073', entradaEm: '2000-01-01T00:00:00.000Z' }, { ...strada('strada-cd-volcano-2022'), codigo: 'RA-004', entradaEm: '2000-01-01T00:00:00.000Z' }])));
  const ler = () => new Map(loadEstoqueBruto().veiculos.map((v) => [v.urlOriginal, v]));
  for (let i = 0; i < 3; i++) saveEstoque(dbDe(i % 2 ? [branco20, branco23, strada('strada-cd-volcano-2022')] : [branco23, branco20, strada('strada-cd-volcano-2022')]));
  ok(ler().get(branco23.urlOriginal)!.codigo === 'MV-072' && ler().get(branco20.urlOriginal)!.codigo === 'MV-073', 'dois Nivus brancos: cada um com o seu código em 3 leituras, em qualquer ordem');
  ok(new Set(loadEstoqueBruto().veiculos.map((v) => v.id)).size === 3, 'nenhuma identificação repetida');

  store.saveSettings({ estoqueAjustes: { [strada('strada-cd-volcano-2022').urlOriginal]: { preco: 99000 } } });
  const idAntes = ler().get(strada('strada-cd-volcano-2022').urlOriginal)!.id;
  saveEstoque(dbDe([branco23, branco20, strada('strada-volcano-flex-cd-2022')]));
  const nova = ler().get(strada('strada-volcano-flex-cd-2022').urlOriginal)!;
  ok(nova.codigo === 'RA-004' && nova.id === idAntes && nova.entradaEm!.startsWith('2000'), 'loja mudou o título: mesmo código e não vira carro novo');
  ok(aplicar.loadEstoque().veiculos.find((v) => v.codigo === 'RA-004')!.preco === 99000, 'a correção feita no painel continua valendo');
  store.saveSettings({ estoqueAjustes: { [strada('strada-cd-volcano-2022').urlOriginal]: { excluido: true } } });
  ok(!aplicar.loadEstoque().veiculos.some((v) => v.codigo === 'RA-004'), 'carro excluído no painel não volta quando o título muda');
  store.saveSettings({ estoqueAjustes: {} });

  const branco25 = nivus('branca', '2025-2026');
  saveEstoque(dbDe([branco25, branco20, strada('strada-volcano-flex-cd-2022')]));
  const b25 = ler().get(branco25.urlOriginal)!;
  ok(b25.codigo === 'MV-074' && b25.id !== 'manos-veiculos-nivus-aut-b' && !b25.entradaEm!.startsWith('2000'), 'carro novo parecido com um vendido é tratado como novo, com código novo');
  ok(ler().get(branco20.urlOriginal)!.codigo === 'MV-073', 'e não mexe no código do outro');

  console.log(falhas ? `\n❌ ${falhas} falha(s)` : '\n✅ Tudo certo');
  process.exit(falhas ? 1 : 0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
