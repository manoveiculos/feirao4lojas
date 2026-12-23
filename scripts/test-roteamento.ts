/**
 * Teste das regras do SDR (Agente 1), do Agente Roteador (Agente 2) e da lista de espera.
 * Roda 100% local: WhatsApp desligado (provider "none"), banco desligado, dados em pasta temporária.
 * Não chama o Claude: exercita as tools diretamente.
 *
 *   npx tsx scripts/test-roteamento.ts
 */
import './relogio'; // durante o feirão (16/12/2026, 14h), qualquer que seja o dia real
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

// ── isolamento: nada real sai daqui (variável de processo vence o .env.local) ──
process.env.WHATSAPP_PROVIDER = 'none';
process.env.SUPABASE_URL = '';
process.env.SUPABASE_SERVICE_ROLE_KEY = '';
process.env.ANTHROPIC_API_KEY = '';
process.env.META_CAPI_TOKEN = '';
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'av3-teste-'));

const enviados: string[] = [];
const logOriginal = console.log;
console.log = (...a: unknown[]) => {
  const s = a.map(String).join(' ');
  if (s.startsWith('[whatsapp:none]')) enviados.push(s);
  else logOriginal(...a);
};

let falhas = 0;
function ok(cond: unknown, msg: string) {
  if (cond) logOriginal(`  ✔ ${msg}`);
  else {
    falhas++;
    logOriginal(`  ✘ ${msg}`);
  }
}

async function main() {
  const store = await import('../src/lib/db/store');
  const { perfilVazio } = await import('../src/lib/db/types');
  const { executarTool } = await import('../src/lib/agent/engine');
  const { decidirLoja, lojasCompativeis, rotearLead } = await import('../src/lib/agent/roteador');
  const { leadsVisiveis } = await import('../src/lib/stats');
  const { veiculoAtende, rodarMatchEspera, aceitaParecidos, TOLERANCIA_PRECO } = await import('../src/lib/espera/espera');
  const { loadEstoque } = await import('../src/lib/estoque');

  const estoque = loadEstoque().veiculos.filter((v) => v.preco && v.categoria !== 'Moto');
  if (estoque.length < 3) throw new Error('Estoque vazio: rode npm run sync antes.');
  // modelo único no estoque: com dois iguais, o 2º seria um aviso legítimo e confundiria o teste de anti-spam
  const soModelo = (v: (typeof estoque)[number]) => ({ marca: null, modelo: v.modelo, categoria: null, anoMinimo: null, precoMaximo: null, cambio: null });
  const carro = estoque.find((v) => v.modelo && estoque.filter((x) => veiculoAtende(soModelo(v), x)).length === 1) ?? estoque[0];

  // números fictícios no formato válido (provider "none": só registra no log)
  store.saveSettings({
    lojaTelefones: { 'nenem-autos': '5500000000011', 'rosa-automoveis': '5500000000012', 'v3-automoveis': '5500000000013', 'manos-veiculos': '120363000000000000@g.us' },
    gerenteTelefone: '',
  });
  let seq = 0;
  const novoLead = (extra: Partial<import('../src/lib/db/types').Lead> = {}) =>
    store.createLead({ telefone: `55000000${String(1000 + ++seq)}`, nome: `Cliente ${seq}`, ...extra });
  const falar = (id: string, texto: string) => store.addMensagem({ leadId: id, autor: 'lead', texto, midias: [], waId: '' });
  const ctx = (id: string) => ({ leadId: id, simulado: false });
  const avisosPara = (tel: string) => enviados.filter((e) => e.includes(`→ ${tel}:`)).length;

  logOriginal('\n1) Legado: lead com loja e sem triagem volta para a triagem');
  {
    const l = store.normalizarLeadLegado({ ...novoLead(), lojaSlug: 'v3-automoveis', roteadoEm: undefined, qualificadoEm: null, lojaNotificadaEm: null });
    ok(l.lojaSlug === null && l.lojaSugerida === 'v3-automoveis', 'loja vira lojaSugerida e lojaSlug fica null');
    const trocado = store.normalizarLeadLegado({ ...novoLead(), veiculoEscolhido: 'RA-004', perfil: { ...perfilVazio(), veiculosInteresse: ['RA-004', 'RA-012', 'NA-013'] } });
    ok(trocado.veiculoEscolhido === 'RA-012' && trocado.perfil.veiculosInteresse.join() === 'RA-012,NA-013', 'código antigo da Strada passa a apontar para o carro certo');
  }

  logOriginal('\n2) Curioso / sem resposta não é roteado');
  {
    const l = novoLead();
    const r = (await executarTool('aprovar_para_roteamento', { motivo: 'teste', resumo: 'x' }, ctx(l.id))) as { ok: boolean; faltando?: string[] };
    ok(!r.ok && r.faltando?.some((f) => f.includes('não respondeu')), 'sem resposta do cliente → negado');
    falar(l.id, 'quanto custa?');
    await executarTool('atualizar_ficha_lead', { categoria: 'suv' }, ctx(l.id));
    const r2 = (await executarTool('aprovar_para_roteamento', { motivo: 'teste', resumo: 'x' }, ctx(l.id))) as { ok: boolean; faltando?: string[] };
    ok(!r2.ok && r2.faltando?.some((f) => f.includes('condição')), 'só interesse, sem condição → negado');
    ok(store.getLead(l.id)!.lojaSlug === null, 'loja_responsavel continua NULL');
    ok(!leadsVisiveis('nenem-autos').some((x) => x.id === l.id), 'nenhuma loja enxerga o lead em triagem');
    ok(enviados.length === 0, 'nenhum aviso enviado');
  }

  logOriginal('\n3) Veículo específico → loja dona do carro, aviso único');
  {
    const l = novoLead({ lojaSugerida: 'manos-veiculos' });
    falar(l.id, `quero o ${carro.titulo}`);
    await executarTool('atualizar_ficha_lead', { veiculos_interesse: [carro.codigo], entrada: 20000, tem_troca: false }, ctx(l.id));
    const tel = store.getSettings().lojaTelefones[carro.lojaSlug]!;
    const antes = avisosPara(tel);
    const r = (await executarTool('aprovar_para_roteamento', { motivo: 'carro + entrada', resumo: 'Quer o carro. Entrada de 20 mil.', codigo_veiculo: carro.codigo }, ctx(l.id))) as { ok: boolean };
    const final = store.getLead(l.id)!;
    ok(r.ok && final.lojaSlug === carro.lojaSlug, `roteado para ${carro.lojaNome} (dona do ${carro.codigo}), não para a loja sugerida`);
    ok(final.roteamentoMotivo === 'veiculo' && Boolean(final.lojaNotificadaEm), 'motivo "veiculo" e flag de notificação gravada');
    ok(avisosPara(tel) === antes + 1, 'loja avisada uma vez');
    const aviso = enviados.filter((e) => e.includes(`→ ${tel}:`)).pop() ?? '';
    ok(aviso.includes(`/admin/conversas?lead=${l.id}`) && aviso.includes(`wa.me/${final.telefone}`), 'aviso traz link do painel e WhatsApp do cliente');
    ok(leadsVisiveis(carro.lojaSlug).some((x) => x.id === l.id), 'lead liberado no painel da loja');
    await executarTool('aprovar_para_roteamento', { motivo: 'de novo', resumo: 'x' }, ctx(l.id));
    ok(avisosPara(tel) === antes + 1, 'segunda aprovação não duplica o aviso');
  }

  logOriginal('\n4) Interesse genérico: nenhuma loja até confirmar um carro; atendimento humano pergunta o carro');
  {
    const l = novoLead();
    falar(l.id, 'procuro um SUV até 200 mil, financiado');
    await executarTool('atualizar_ficha_lead', { categoria: 'suv', orcamento: 200000, forma_pagamento: 'financiamento' }, ctx(l.id));
    const cand = lojasCompativeis(store.getLead(l.id)!);
    const d = decidirLoja(store.getLead(l.id)!);
    ok(d.motivo === 'rodizio' && cand.includes(d.loja), `rodízio escolheu ${d.loja} entre [${cand.join(', ')}]`);
    const r = (await executarTool('aprovar_para_roteamento', { motivo: 'suv + orçamento', resumo: 'SUV até 200 mil' }, ctx(l.id))) as { ok: boolean };
    const antes = enviados.length;
    ok(!r.ok && !store.getLead(l.id)!.lojaSlug, 'sem carro confirmado → nenhuma loja');
    await executarTool('agendar_visita', { descricao: 'terça às 16h' }, ctx(l.id));
    ok(!store.getLead(l.id)!.lojaSlug && enviados.length === antes, 'visita sem carro → nenhuma loja avisada');
    const t1 = (await executarTool('transferir_para_humano', { motivo: 'quer vendedor' }, ctx(l.id))) as { instrucao?: string };
    ok(Boolean(t1.instrucao) && !store.getLead(l.id)!.lojaSlug && !store.getLead(l.id)!.humano, 'pede humano sem ter visto carro → pergunta qual é, sem pausar');
    await executarTool('transferir_para_humano', { motivo: 'não sabe o carro' }, ctx(l.id));
    ok(Boolean(store.getLead(l.id)!.lojaSlug) && store.getLead(l.id)!.humano, 'continua sem carro → rodízio, para alguém atender');

    const h = novoLead();
    falar(h.id, 'quero falar com um vendedor');
    const visto = estoque[estoque.length - 1];
    await executarTool('atualizar_ficha_lead', { veiculos_interesse: [estoque[0].codigo, visto.codigo] }, ctx(h.id));
    await executarTool('transferir_para_humano', { motivo: 'quer vendedor' }, ctx(h.id));
    ok(store.getLead(h.id)!.lojaSlug === visto.lojaSlug, 'pede humano → loja do último carro visto');

    const s = novoLead();
    falar(s.id, 'apaguem meus dados');
    await executarTool('transferir_para_humano', { motivo: 'LGPD', sem_compra: true }, ctx(s.id));
    ok(!store.getLead(s.id)!.lojaSlug && store.getLead(s.id)!.humano, 'assunto que não é compra → sem loja');
  }

  logOriginal('\n5) Lista de espera: regra de match');
  {
    const base = { marca: null, modelo: carro.modelo, categoria: null, anoMinimo: null, precoMaximo: null, cambio: null };
    ok(veiculoAtende({ ...base, precoMaximo: Math.ceil(carro.preco! / TOLERANCIA_PRECO) }, carro), 'preço até +8% do máximo → casa');
    ok(!veiculoAtende({ ...base, precoMaximo: Math.floor(carro.preco! / TOLERANCIA_PRECO) - 500 }, carro), 'preço acima de +8% → não casa');
    const ano = carro.anoModelo ?? carro.anoFabricacao ?? 2000;
    ok(!veiculoAtende({ ...base, anoMinimo: ano + 1 }, carro), 'ano abaixo do mínimo → não casa');
    ok(veiculoAtende({ ...base, modelo: null, categoria: carro.categoria.toLowerCase() }, carro), 'categoria casa sem modelo');

    const ficha = (marca: string, modelo: string) => ({ ...carro, marca, modelo, titulo: `${marca} ${modelo}`, versao: '1.0' });
    const quer = (modelo: string, marca: string | null = null) => ({ ...base, modelo, marca });
    ok(veiculoAtende(quer('Uno ou Palio', 'Fiat'), ficha('Fiat', 'Palio')) && veiculoAtende(quer('Uno ou Palio', 'Fiat'), ficha('Fiat', 'Uno')), '"Uno ou Palio" → casa com qualquer um dos dois');
    ok(!veiculoAtende(quer('Uno ou Palio', 'Fiat'), ficha('Fiat', 'Argo')), '"Uno ou Palio" → Argo não casa');
    ok(['Cruze / Corolla / Tracker', 'Cruze, Corolla e Tracker', 'Cruze/Corolla'].every((m) => veiculoAtende(quer(m), ficha('Toyota', 'Corolla'))), 'separadores "/", "," e "e" também valem');
    ok(!veiculoAtende(quer('Onix Plus ou Voyage'), ficha('Chevrolet', 'Onix')) && veiculoAtende(quer('Onix Plus ou Voyage'), ficha('Chevrolet', 'Onix Plus')), 'nome composto continua exigindo todas as palavras');
    ok(!veiculoAtende(quer('Golf 1.4/2.0'), ficha('Honda', 'Civic 2.0')), 'motor depois da barra não vira modelo');
    ok(veiculoAtende(quer('208'), ficha('Peugeot', '208')) && veiculoAtende(quer('208 ou 2008'), ficha('Peugeot', '2008')), 'modelo só com número (Peugeot 208/2008) continua valendo');
    ok(!veiculoAtende(quer('Mille ou similar'), ficha('Fiat', 'Argo')), '"ou similar" não casa com tudo');
  }

  logOriginal('\n6) Lista de espera → veículo novo → aviso ao cliente → roteamento direto');
  {
    const l = novoLead();
    falar(l.id, `tem ${carro.modelo}?`);
    const cad = (await executarTool('cadastrar_lista_espera', { modelo: carro.modelo, preco_maximo: carro.preco }, ctx(l.id))) as { ok: boolean };
    ok(cad.ok && store.listEspera().some((e) => e.leadId === l.id && e.status === 'aguardando'), 'cadastrado como "aguardando"');
    const ini = await rodarMatchEspera({ ignorarHorario: true });
    ok(ini.status === 'inicializado', '1ª execução só memoriza o estoque (não dispara nada)');
    // simula que o carro acabou de entrar no estoque
    const esquecer = () => store.saveEsperaControle({ conhecidos: store.getEsperaControle().conhecidos.filter((id) => id !== carro.id) });
    const carimbo = (entradaEm: string) =>
      store.saveSettings({ estoqueAjustes: { [carro.urlOriginal]: { entradaEm } as Record<string, unknown> } });
    const antes = enviados.length;
    carimbo('2026-01-01T00:00:00.000Z');
    esquecer();
    const volta = await rodarMatchEspera({ ignorarHorario: true });
    ok(volta.novosDetectados === 1 && !volta.notificados.length && enviados.length === antes, 'carro antigo que sumiu e voltou → ninguém recebe mensagem');
    carimbo(new Date(Date.now() + 1000).toISOString());
    esquecer();
    const r = await rodarMatchEspera({ ignorarHorario: true });
    const item = store.listEspera().find((e) => e.leadId === l.id)!;
    ok(r.novosDetectados === 1 && r.notificados.some((n) => n.leadId === l.id), 'veículo novo detectado e cliente avisado');
    ok(item.status === 'notificado' && item.matchedVehicleId === carro.id, 'status "notificado" + matched_vehicle_id');
    ok(enviados.slice(antes).some((e) => e.includes(`→ ${store.getLead(l.id)!.telefone}:`)), 'mensagem saiu para o cliente');
    ok(store.getLead(l.id)!.lojaSlug === null, 'aviso de espera não libera o lead para loja nenhuma');
    const r2 = await rodarMatchEspera({ forcarTodos: true, ignorarHorario: true });
    ok(!r2.notificados.some((n) => n.leadId === l.id), 'anti-spam: mesmo carro não é avisado de novo');

    falar(l.id, 'quero sim, pode reservar!');
    const ap = (await executarTool('aprovar_para_roteamento', { motivo: 'aceitou o carro da lista', resumo: 'Aceitou o carro avisado.', codigo_veiculo: carro.codigo }, ctx(l.id))) as { ok: boolean };
    const final = store.getLead(l.id)!;
    ok(ap.ok && final.lojaSlug === carro.lojaSlug && final.roteamentoMotivo === 'lista_espera', `roteado direto para ${carro.lojaNome} (motivo lista_espera)`);
    ok(store.listEspera().find((e) => e.leadId === l.id)!.status === 'em_atendimento', 'registro da espera → "em_atendimento"');
  }

  logOriginal('\n6b) Lista de espera: carro parecido');
  {
    const obs = (observacoes: string, modelo = 'Uno ou Palio') => aceitaParecidos({ modelo, observacoes });
    ok(obs('Parcela R$ 600, sem entrada. Avisar também de outros hatches parecidos. Prefere fotos.') && obs('', 'Uno ou Palio ou parecido'), 'reconhece quem aceitou parecido');
    ok(!obs('Cliente quer comprar Fiat Mille 2013 ou similar') && !obs('Quer motor 1.6, parecido com o Gol que já teve') && !obs(''), 'não inventa parecido para quem não aceitou');

    const hatch = estoque.find((v) => v.categoria.toLowerCase() === 'hatch' && v.id !== carro.id)!;
    const entra = async (preco: number) => {
      store.saveSettings({ estoqueAjustes: { [hatch.urlOriginal]: { preco, entradaEm: new Date(Date.now() + 1000).toISOString() } as Record<string, unknown> } });
      store.saveEsperaControle({ conhecidos: store.getEsperaControle().conhecidos.filter((id) => id !== hatch.id) });
      const antes = enviados.length;
      const r = await rodarMatchEspera({ ignorarHorario: true });
      return { r, msgs: enviados.slice(antes) };
    };
    const l = novoLead();
    falar(l.id, 'tem DKW Vemag?');
    const t1 = (await executarTool('cadastrar_lista_espera', { modelo: 'DKW Vemag', categoria: 'hatch', aceita_parecidos: true }, ctx(l.id))) as { instrucao: string };
    ok(t1.instrucao.includes('até quanto ele quer pagar'), 'sem preço nem parcela → a Val é orientada a perguntar');
    ok(!(await entra(20000)).r.notificados.length, 'sem preço conhecido → não avisa de parecido');

    await executarTool('atualizar_ficha_lead', { parcela_desejada: 600, entrada: 0 }, ctx(l.id));
    const t2 = (await executarTool('cadastrar_lista_espera', { modelo: 'DKW Vemag', categoria: 'hatch', aceita_parecidos: true }, ctx(l.id))) as { instrucao: string; atualizado: boolean };
    ok(t2.atualizado && !t2.instrucao.includes('falta') && store.listEspera().filter((e) => e.leadId === l.id).length === 1, 'com parcela → completo, no mesmo pedido');
    ok(!(await entra(39900)).r.notificados.length, 'parcela de R$ 600: hatch de R$ 39.900 não é oferecido');
    const { r, msgs } = await entra(20000);
    const texto = msgs.join('\n');
    ok(r.notificados.some((n) => n.leadId === l.id && n.codigo === hatch.codigo), 'parcela de R$ 600: hatch de R$ 20.000 é oferecido');
    ok(/Ainda não é um \*DKW Vemag\*/.test(texto) && /hatch parecido/.test(texto) && !/Lembra que você pediu/.test(texto), 'mensagem diz que é parecido, não que o pedido chegou');
    store.saveSettings({ estoqueAjustes: {} });
  }

  logOriginal('\n7) Destino de notificação: grupo do WhatsApp');
  {
    const { destinoAviso } = await import('../src/lib/whatsapp/outbound');
    ok(destinoAviso('120363000000000000@g.us') === '120363000000000000@g.us', 'JID de grupo preservado');
    ok(destinoAviso('(47) 99999-0000') === '47999990000', 'número só com dígitos');
  }

  logOriginal('\n8) Um cliente, uma loja: carro de outra loja não troca; só o admin é avisado');
  {
    store.saveSettings({ gerenteTelefone: '5500000000099' });
    const yaris = estoque[0];
    const palio = estoque.find((v) => v.lojaSlug !== yaris.lojaSlug)!;
    const telYaris = store.getSettings().lojaTelefones[yaris.lojaSlug]!;
    const telPalio = store.getSettings().lojaTelefones[palio.lojaSlug]!;
    const l = novoLead();
    falar(l.id, 'financiamento');
    await executarTool('aprovar_para_roteamento', { motivo: 'teste', resumo: 'x', codigo_veiculo: yaris.codigo, pedido_explicito: true }, ctx(l.id));
    ok(store.getLead(l.id)!.lojaSlug === yaris.lojaSlug, 'vai para a loja do carro confirmado');
    const lojaAntes = avisosPara(telPalio);
    const adminAntes = avisosPara('5500000000099');
    await executarTool('aprovar_para_roteamento', { motivo: 'outro carro', resumo: 'x', codigo_veiculo: palio.codigo }, ctx(l.id));
    await executarTool('aprovar_para_roteamento', { motivo: 'outro carro', resumo: 'x', codigo_veiculo: palio.codigo }, ctx(l.id));
    ok(store.getLead(l.id)!.lojaSlug === yaris.lojaSlug && avisosPara(telPalio) === lojaAntes, 'loja não muda e a outra não é avisada');
    ok(avisosPara('5500000000099') === adminAntes + 1, 'admin avisado uma única vez');
    await executarTool('transferir_para_humano', { motivo: 'quer simulação', codigo_veiculo: palio.codigo }, ctx(l.id));
    ok(store.getLead(l.id)!.lojaSlug === yaris.lojaSlug && avisosPara(telPalio) === lojaAntes, 'pedido de humano vai para a loja que já tem o cliente');

    const antigaAntes = avisosPara(telYaris);
    await rotearLead(l.id, { motivoAprovacao: 'atribuição manual do admin', lojaForcada: palio.lojaSlug });
    ok(store.getLead(l.id)!.lojaSlug === palio.lojaSlug && avisosPara(telPalio) === lojaAntes + 1, 'admin transfere → loja nova avisada');
    ok(avisosPara(telYaris) === antigaAntes + 1, 'loja antiga avisada para não chamar mais');
    store.saveSettings({ gerenteTelefone: '' });
  }

  logOriginal('\n9)Código do carro não muda quando o estoque é atualizado');
  {
    const { fixarCodigos } = await import('../src/lib/estoque');
    const base = loadEstoque();
    const [a, b, c] = base.veiculos.filter((v) => v.lojaSlug === 'v3-automoveis');
    const anterior = { ...base, veiculos: [a, b] };
    // "a" foi vendido, entrou "c" na frente e o scraper renumerou por posição
    const novo = { ...base, metadata: { ...base.metadata }, veiculos: [{ ...c, codigo: a.codigo }, { ...b, codigo: 'V3-002' }] };
    fixarCodigos(novo, anterior);
    ok(novo.veiculos[1].codigo === b.codigo, 'carro que ficou mantém o código');
    ok(![a.codigo, b.codigo].includes(novo.veiculos[0].codigo), 'carro novo não herda código antigo');
  }

  logOriginal('99) Loja errada: carro só visto não decide a loja; arquivar não gera follow-up');
  {
    const nenem = estoque.find((v) => v.lojaSlug === 'nenem-autos')!;
    const manos = estoque.find((v) => v.lojaSlug === 'manos-veiculos')!;
    const v3 = estoque.find((v) => v.lojaSlug === 'v3-automoveis')!;
    const perfil = (cods: string[]) => ({ ...perfilVazio(), veiculosInteresse: cods });
    // viu carros de 2 lojas (o último é da Manos), sem escolher: não vai "pelo último"
    const a = novoLead({ perfil: perfil([nenem.codigo, manos.codigo]) });
    const da = decidirLoja(a);
    ok(da.motivo === 'rodizio' && da.candidatas.length === 2, 'viu 2 lojas sem escolher → rodízio só entre elas');
    // escolha explícita vence a ordem da lista
    const b = novoLead({ veiculoEscolhido: v3.codigo, perfil: perfil([v3.codigo, manos.codigo]) });
    ok(decidirLoja(b).loja === 'v3-automoveis', 'carro escolhido decide, mesmo com outro carro visto depois');
    const c = novoLead({ perfil: perfil([manos.codigo]) });
    ok(decidirLoja(c).loja === 'manos-veiculos', 'um só carro de interesse → loja dele');
    const d = novoLead({ lojaSugerida: 'nenem-autos', perfil: perfil([nenem.codigo, manos.codigo]) });
    ok(decidirLoja(d).loja === 'nenem-autos', 'loja do contato entre as vistas → fica nela');
    // quer só vender: continua em triagem, sem loja e sem aviso de loja
    const f = novoLead();
    falar(f.id, 'quero vender meu Kicks');
    const avisosAntes = enviados.length;
    await executarTool('transferir_para_humano', { motivo: 'quer vender o Kicks', somente_venda: true }, ctx(f.id));
    const lf = store.getLead(f.id)!;
    ok(!lf.lojaSlug && !lf.roteadoEm && Boolean(lf.somenteVendaEm) && lf.humano, 'só vender → fica em triagem, sem loja');
    ok(enviados.length === avisosAntes, 'só vender → nenhuma loja avisada');
    const e = novoLead({ arquivadoEm: new Date().toISOString() });
    falar(e.id, 'oi');
    const { marcarProximoFollowup } = await import('../src/lib/whatsapp/outbound');
    marcarProximoFollowup(store.getLead(e.id)!);
    ok(store.getLead(e.id)!.proximoFollowupEm === null, 'conversa arquivada não agenda follow-up');
  }

  logOriginal(falhas ? `\n❌ ${falhas} verificação(ões) falharam` : '\n✅ Tudo certo');
  fs.rmSync(process.env.DATA_DIR!, { recursive: true, force: true });
  process.exit(falhas ? 1 : 0);
}

main().catch((e) => {
  logOriginal(e);
  process.exit(1);
});
