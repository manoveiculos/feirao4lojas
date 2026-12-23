/**
 * Teste do comportamento do agente no WhatsApp com a rede SIMULADA:
 * Claude, Evolution e OpenAI respondem por um fetch falso; qualquer outro destino é bloqueado.
 * Nada sai para WhatsApp real, banco ou APIs pagas.
 *
 *   npx tsx scripts/test-agente.ts
 */
import './relogio'; // durante o feirão (16/12/2026, 14h), qualquer que seja o dia real
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

process.env.WHATSAPP_PROVIDER = 'evolution';
process.env.EVOLUTION_API_URL = 'https://evo.teste.invalid';
process.env.EVOLUTION_API_KEY = 'chave-falsa';
process.env.EVOLUTION_INSTANCE = 'teste';
process.env.SUPABASE_URL = '';
process.env.NEXT_PUBLIC_SUPABASE_URL = '';
process.env.SUPABASE_SERVICE_ROLE_KEY = '';
process.env.ANTHROPIC_API_KEY = 'chave-falsa';
process.env.OPENAI_API_KEY = 'chave-falsa';
process.env.META_CAPI_TOKEN = '';
process.env.AGENT_DEBOUNCE_MS = '300';
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'av3-agente-'));

const logOriginal = console.log;
console.log = () => {};
let falhas = 0;
const ok = (c: unknown, m: string) => {
  if (c) logOriginal(`  ✔ ${m}`);
  else {
    falhas++;
    logOriginal(`  ✘ ${m}`);
  }
};

// ── rede simulada ──
const enviadosWa: Array<{ numero: string; texto: string }> = [];
let respostasClaude: Array<() => unknown> = [];
let pedidosClaude: Array<{ messages: Array<{ role: string; content: unknown }> }> = [];
let atrasoClaudeMs = 0;
const PNG_1PX = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
  const url = String(input instanceof Request ? input.url : input);
  const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { 'Content-Type': 'application/json' } });
  if (url.startsWith('https://api.anthropic.com/')) {
    pedidosClaude.push(JSON.parse(String(init?.body)));
    if (atrasoClaudeMs) await new Promise((r) => setTimeout(r, atrasoClaudeMs));
    const prox = respostasClaude.shift();
    return json(prox ? prox() : { stop_reason: 'end_turn', content: [{ type: 'text', text: 'ok' }] });
  }
  if (url.startsWith('https://evo.teste.invalid/message/sendText/')) {
    const b = JSON.parse(String(init?.body));
    enviadosWa.push({ numero: b.number, texto: b.text });
    return json({ key: { id: `wa-${enviadosWa.length}-${Math.random().toString(36).slice(2)}` } });
  }
  if (url.startsWith('https://evo.teste.invalid/message/sendMedia/')) {
    const b = JSON.parse(String(init?.body));
    enviadosWa.push({ numero: b.number, texto: `[foto] ${b.caption}` });
    return json({ key: { id: `wa-m-${enviadosWa.length}` } });
  }
  if (url.startsWith('https://evo.teste.invalid/chat/sendPresence/')) return json({});
  if (url.startsWith('https://evo.teste.invalid/chat/getBase64FromMediaMessage/')) {
    const b = JSON.parse(String(init?.body));
    const audio = Boolean(b.message?.message?.audioMessage);
    return json(audio ? { base64: Buffer.from('OggS-falso').toString('base64'), mimetype: 'audio/ogg; codecs=opus' } : { base64: PNG_1PX, mimetype: 'image/png' });
  }
  if (url === 'https://api.openai.com/v1/audio/transcriptions') return json({ text: 'quero uma strada até cem mil' });
  throw new Error(`[teste] rede bloqueada: ${url}`);
}) as typeof fetch;

const textoClaude = (t: string) => () => ({ stop_reason: 'end_turn', content: [{ type: 'text', text: t }] });
const toolClaude = (name: string, input: Record<string, unknown>, textoAntes = '') => () => ({
  stop_reason: 'tool_use',
  content: [...(textoAntes ? [{ type: 'text', text: textoAntes }] : []), { type: 'tool_use', id: `t${Math.random()}`, name, input }],
});

async function main() {
  const store = await import('../src/lib/db/store');
  const { processarEntrada } = await import('../src/lib/agent/inbound');
  const { responderLead } = await import('../src/lib/agent/engine');
  const { textoFollowup } = await import('../src/lib/agent/followup');
  const { loadEstoque } = await import('../src/lib/estoque');
  const { buildVehicleWhatsappMessage } = await import('../src/lib/config');

  store.saveSettings({ gerenteTelefone: '5500000000099', lojaTelefones: { 'nenem-autos': '5500000000011' } });
  const carro = loadEstoque().veiculos.find((v) => v.preco)!;
  let n = 0;
  const tel = () => `55000000${String(2000 + ++n)}`;

  // processa como o webhook: espera o agendamento terminar
  async function chegar(e: Partial<import('../src/lib/whatsapp/provider').Entrada> & { telefone: string }) {
    const pend: Promise<void>[] = [];
    await processarEntrada(
      { tipo: 'mensagem', texto: '', waId: `in-${Math.random()}`, nome: 'Perfil WhatsApp', midia: null, referral: null, ...e },
      (fn) => pend.push(fn())
    );
    return () => Promise.all(pend);
  }

  logOriginal('\n1) Só o texto final sai, em no máx. 2 balões, sem códigos');
  {
    const t = tel();
    respostasClaude = [
      toolClaude('consultar_estoque', { q: 'strada' }, 'Vou verificar no estoque…'),
      textoClaude('Oi! Aqui é a Val 😊 Tenho estas:\n\n• Strada Working 2017, R$ 74.900 (MV-006)\n• Strada Freedom 2025, R$ 91.900 (RA-002 e NA-006)\n\nCom quem eu falo?\n\nParágrafo extra que deveria juntar.'),
    ];
    const antes = enviadosWa.length;
    await (await chegar({ telefone: t, texto: 'tem strada?' }))();
    const saiu = enviadosWa.slice(antes).filter((x) => x.numero === t).map((x) => x.texto);
    ok(!saiu.some((s) => s.includes('Vou verificar')), 'frase solta antes da ferramenta não vira balão');
    ok(saiu.length <= 2, `${saiu.length} balão(ões) enviados (máx. 2)`);
    ok(!saiu.join(' ').match(/(MV|NA|RA|V3)-\d{3}/), 'nenhum código interno no texto do cliente');
  }

  logOriginal('\n2) Mensagens quebradas viram UMA resposta (agrupamento)');
  {
    const t = tel();
    respostasClaude = [textoClaude('Resposta única para tudo.')];
    pedidosClaude = [];
    const antes = enviadosWa.length;
    const f1 = await chegar({ telefone: t, texto: 'oi' });
    const f2 = await chegar({ telefone: t, texto: 'queria ver' });
    const f3 = await chegar({ telefone: t, texto: 'uma strada' });
    await Promise.all([f1(), f2(), f3()]);
    const saiu = enviadosWa.slice(antes).filter((x) => x.numero === t);
    ok(pedidosClaude.length === 1 && saiu.length === 1, `1 chamada ao Claude e 1 resposta (foram ${pedidosClaude.length} e ${saiu.length})`);
    const ultima = pedidosClaude[0]?.messages.at(-1);
    ok(JSON.stringify(ultima).includes('uma strada') && JSON.stringify(ultima).includes('oi'), 'o agente recebeu as 3 mensagens juntas');
  }

  logOriginal('\n3) Mensagem nova durante a geração: descarta e responde de novo a tudo');
  {
    const t = tel();
    const { lead } = (await import('../src/lib/agent/inbound')).obterOuCriarLead(t, { nome: 'X' });
    store.addMensagem({ leadId: lead.id, autor: 'lead', texto: 'tem hilux?', midias: [], waId: '' });
    atrasoClaudeMs = 200;
    respostasClaude = [textoClaude('resposta velha')];
    const p = responderLead(lead.id);
    await new Promise((r) => setTimeout(r, 50));
    store.addMensagem({ leadId: lead.id, autor: 'lead', texto: 'ou sw4', midias: [], waId: '' });
    const r = await p;
    atrasoClaudeMs = 0;
    ok(r.descartada && !enviadosWa.some((x) => x.numero === t), 'resposta atrasada descartada, nada enviado');
  }

  logOriginal('\n4) Foto do cliente chega ao Claude como imagem; áudio chega transcrito');
  {
    const t = tel();
    respostasClaude = [textoClaude('Que foto boa!')];
    pedidosClaude = [];
    await (
      await chegar({
        telefone: t,
        texto: 'esse é meu carro',
        midia: 'imagem',
        midiaFonte: { provedor: 'evolution', mime: 'image/png', base64: '', raw: { key: { id: 'x' }, message: { imageMessage: {} } } },
      })
    )();
    const blocos = JSON.stringify(pedidosClaude[0]?.messages ?? []);
    ok(blocos.includes('"type":"image"') && blocos.includes('esse é meu carro'), 'imagem + legenda enviadas ao Claude');
    const lead = store.findLeadByTelefone(t)!;
    const msg = store.getMensagens(lead.id).find((m) => m.autor === 'lead')!;
    ok(msg.midias[0]?.startsWith('midia:') && msg.midias[0].endsWith('.jpg'), 'foto guardada para o painel');

    respostasClaude = [textoClaude('Anotado!')];
    pedidosClaude = [];
    await (
      await chegar({
        telefone: t,
        midia: 'audio',
        midiaFonte: { provedor: 'evolution', mime: 'audio/ogg', base64: '', raw: { key: { id: 'y' }, message: { audioMessage: {} } } },
      })
    )();
    ok(JSON.stringify(pedidosClaude[0]?.messages ?? []).includes('(áudio transcrito) quero uma strada'), 'áudio transcrito chega ao agente');
  }

  logOriginal('\n5) Site sem código na mensagem: atribuição pelo texto');
  {
    const t = tel();
    const texto = buildVehicleWhatsappMessage(carro);
    ok(!/\[Ref|\[#/.test(texto), 'mensagem do site sem [Ref] nem [#]');
    store.saveClique({
      sid: 'sidteste123',
      ref: `AV3-${carro.codigo}`,
      lojaSigla: null,
      origem: { canal: 'site', ref: `AV3-${carro.codigo}`, sid: 'sidteste123', utm_source: 'facebook', utm_medium: 'cpc', utm_campaign: 'feirao', utm_content: '', fbclid: '', ad_id: '', ctwa_clid: '', ad_headline: '' },
      ts: new Date().toISOString(),
      usado: false,
      mensagem: texto,
    });
    respostasClaude = [textoClaude('Está sim!')];
    await (await chegar({ telefone: t, texto }))();
    const lead = store.findLeadByTelefone(t)!;
    ok(lead.origem.utm_campaign === 'feirao' && lead.origem.canal === 'site', 'UTM e canal recuperados do clique');
    ok(lead.perfil.veiculosInteresse.includes(carro.codigo), 'carro de interesse identificado sem código no texto');
  }

  logOriginal('\n6) Pedido de atendimento humano SEMPRE avisa o admin');
  {
    const t = tel();
    respostasClaude = [toolClaude('transferir_para_humano', { motivo: 'quer falar com vendedor' }), textoClaude('Um consultor já vai falar com você.')];
    const antes = enviadosWa.length;
    await (await chegar({ telefone: t, texto: 'quero falar com uma pessoa' }))();
    ok(enviadosWa.slice(antes).some((x) => x.numero === '5500000000099' && x.texto.includes('ATENDIMENTO HUMANO')), 'admin recebeu o alerta');
  }

  logOriginal('\n7) Mapa só sob pedido; follow-up curto');
  {
    const t = tel();
    respostasClaude = [toolClaude('enviar_convite_feirao', {}), textoClaude('Te mandei o convite!')];
    const antes = enviadosWa.length;
    await (await chegar({ telefone: t, texto: 'como funciona o feirão?' }))();
    ok(!enviadosWa.slice(antes).some((x) => x.texto.includes('google.com/maps')), 'convite sem link do mapa');
    respostasClaude = [toolClaude('enviar_localizacao', {}), textoClaude('Te espero lá!')];
    const antes2 = enviadosWa.length;
    await (await chegar({ telefone: t, texto: 'onde fica?' }))();
    ok(enviadosWa.slice(antes2).some((x) => x.texto.includes('google.com/maps')), 'mapa enviado quando pediu o endereço');
    const lead = store.findLeadByTelefone(t)!;
    const fus = [0, 1, 2].map((e) => textoFollowup(lead, e));
    ok(fus.every((f) => f.length <= 160), `follow-ups curtos (${fus.map((f) => f.length).join(', ')} caracteres)`);
    ok(!fus.join(' ').includes('Perfil WhatsApp'), 'follow-up não usa nome não confirmado');
  }

  logOriginal('\n8) Incidente 25/11: resposta cortada (max_tokens) e fim sem texto não deixam o cliente sem resposta');
  {
    // a) 1ª chamada cortada com thinking + tool_use pela metade → refaz com mais espaço
    const t1 = tel();
    pedidosClaude = [];
    respostasClaude = [
      () => ({ stop_reason: 'max_tokens', content: [{ type: 'thinking', thinking: '...', signature: 'x' }, { type: 'tool_use', id: 'cortada', name: 'atualizar_ficha_lead', input: {} }] }),
      textoClaude('Show! E com quem eu falo?'),
    ];
    const a1 = enviadosWa.length;
    await (await chegar({ telefone: t1, texto: 'em 36' }))();
    ok(enviadosWa.slice(a1).some((x) => x.numero === t1 && x.texto.includes('com quem eu falo')), 'resposta cortada é refeita e o cliente recebe o texto');
    const tetos = pedidosClaude.map((p) => (p as unknown as { max_tokens: number }).max_tokens);
    ok(tetos.length >= 2 && tetos[1] > tetos[0], `a nova tentativa usa teto maior (${tetos.join(" → ")})`);

    // b) só ferramenta e depois fim sem texto → pede a resposta uma vez
    const t2 = tel();
    respostasClaude = [
      toolClaude('atualizar_ficha_lead', { parcela_desejada: 1500 }),
      () => ({ stop_reason: 'end_turn', content: [] }),
      textoClaude('Anotei! Você tem carro na troca?'),
    ];
    const a2 = enviadosWa.length;
    await (await chegar({ telefone: t2, texto: 'parcela de 1500' }))();
    ok(enviadosWa.slice(a2).some((x) => x.numero === t2 && x.texto.includes('troca')), 'fim sem texto: agente é cobrado e responde');

    // c) nada funciona → aviso no painel, nunca silêncio
    const t3 = tel();
    respostasClaude = [
      () => ({ stop_reason: 'end_turn', content: [] }),
      () => ({ stop_reason: 'end_turn', content: [] }),
    ];
    await (await chegar({ telefone: t3, texto: 'oi' }))();
    const l3 = store.findLeadByTelefone(t3)!;
    ok(store.getMensagens(l3.id).some((m) => m.autor === 'sistema' && m.texto.includes('não gerou resposta')), 'sem resposta: aviso de sistema no painel');
  }

  logOriginal('\n9) Custo das APIs: tokens exatos viram R$ e o preço editado recalcula o histórico');
  {
    const { montarCustos } = await import('../src/lib/custos/resumo');
    const t = tel();
    respostasClaude = [
      () => ({ stop_reason: 'end_turn', content: [{ type: 'text', text: 'Oi! Aqui é a Val.' }], usage: { input_tokens: 1000, output_tokens: 500, cache_creation_input_tokens: 2000, cache_read_input_tokens: 4000 } }),
    ];
    await (await chegar({ telefone: t, texto: 'oi, bom dia' }))();
    await new Promise((r) => setTimeout(r, 50));
    const r1 = await montarCustos('hoje');
    const usd = (1000 * 3 + 500 * 15 + 2000 * 3.75 + 4000 * 0.3) / 1e6; // preço padrão Claude
    ok(Math.abs(r1.totais.apisUsd - usd) < 1e-9, `custo = tokens × preço (US$ ${r1.totais.apisUsd.toFixed(6)}, esperado ${usd.toFixed(6)})`);
    ok(Math.abs(r1.totais.anthropicBrl - usd * 5.5) < 1e-6, 'convertido em R$ pela cotação');
    store.saveSettings({ custos: { cotacaoUsdBrl: 6, precos: { 'claude-sonnet-5-5': { entrada: 6, saida: 30, cacheEscrita: 7.5, cacheLeitura: 0.6 } }, fixos: [{ nome: 'Hospedagem', valorMensalBrl: 100 }] } });
    const r2 = await montarCustos('hoje');
    ok(Math.abs(r2.totais.apisUsd - usd * 2) < 1e-9 && Math.abs(r2.totais.apisBrl - usd * 2 * 6) < 1e-6, 'preço e cotação novos recalculam o histórico');
    ok(r2.totais.fixosMensalBrl === 100 && r2.totais.sistemaMensalEstimadoBrl >= 100, 'custos fixos entram no total mensal');
  }

  logOriginal('\n10) Respeito ao cliente (caso da Kicks): recusa, pedido de espaço e follow-up');
  {
    const { executarTick, textoFollowup } = await import('../src/lib/agent/followup');
    const { detectarRecusa, podeReceberFollowup, primeiroNome } = await import('../src/lib/agent/respeito');
    const { executarTool } = await import('../src/lib/agent/engine');
    // Próxima quarta-feira às 12h de Brasília (dentro do horário comercial), sempre no futuro:
    // uma data fixa vira "passado" com o tempo e o follow-up deixa de vencer.
    const agoraTick = new Date(); agoraTick.setUTCHours(15, 0, 0, 0);
    do { agoraTick.setUTCDate(agoraTick.getUTCDate() + 1); } while (agoraTick.getUTCDay() !== 3);
    const aguardarTodos = () => { for (const l of store.listLeads()) store.updateLead(l.id, { proximoFollowupEm: null }); };
    const vencido = new Date(agoraTick.getTime() - 60_000).toISOString();

    ok(detectarRecusa('nao quero essa ja te disse').naoPerturbar && detectarRecusa('nao quero essa ja te disse').descartarUltimoCarro, 'detecta "não quero essa, já te disse"');
    ok(detectarRecusa('so me chame se entrar uma mais nova').naoPerturbar, 'detecta "só me chame se entrar uma mais nova"');
    ok(!detectarRecusa('tem kicks 2022?').naoPerturbar && !detectarRecusa('tem kicks 2022?').descartarUltimoCarro, 'pergunta normal não é recusa');

    // a) o cliente recusa a Kicks e pede espaço: ficha limpa e follow-up desligado
    const t1 = tel();
    const { lead: l1 } = (await import('../src/lib/agent/inbound')).obterOuCriarLead(t1, { nome: 'Alexandre' });
    store.updateLead(l1.id, { perfil: { ...l1.perfil, veiculosInteresse: ['NA-015'], nomeConfirmado: true } });
    respostasClaude = [textoClaude('Entendido, sem problema.')];
    await (await chegar({ telefone: t1, texto: 'nao quero essa ja te disse' }))();
    const a1 = store.getLead(l1.id)!;
    ok(!a1.perfil.veiculosInteresse.includes('NA-015') && (a1.veiculosDescartados ?? []).includes('NA-015'), 'a Kicks saiu da ficha e foi marcada como recusada');
    ok(Boolean(a1.naoPerturbar), 'cliente marcado como "não perturbar"');
    aguardarTodos();
    store.updateLead(l1.id, { proximoFollowupEm: vencido, followupsEnviados: 0 });
    const antes1 = enviadosWa.length;
    await executarTick(agoraTick);
    ok(!enviadosWa.slice(antes1).some((x) => x.numero === t1), 'NENHUM follow-up para quem pediu espaço');

    // b) lista de espera ativa: o follow-up continua
    const t2 = tel();
    respostasClaude = [textoClaude('Anotado!')];
    await (await chegar({ telefone: t2, texto: 'tem corolla cross?' }))();
    const l2 = store.findLeadByTelefone(t2)!;
    store.addEspera({ leadId: l2.id, telefone: t2, nome: 'X', marca: null, modelo: 'Corolla Cross', categoria: 'suv', anoMinimo: null, precoMaximo: null, cambio: null, temTroca: null, observacoes: '' });
    ok(podeReceberFollowup(store.getLead(l2.id)!).ok, 'lista de espera não interrompe o follow-up');

    // c) quem nunca respondeu também recebe
    const t3 = tel();
    const { lead: l3 } = (await import('../src/lib/agent/inbound')).obterOuCriarLead(t3, { nome: 'Geraldo' });
    ok(podeReceberFollowup(l3).ok, 'quem ainda não respondeu continua na fila');

    // d) lead normal: follow-up escrito pela IA, cadência de 20 h e contagem
    const t4 = tel();
    respostasClaude = [textoClaude('Oi! Vi que ficou a dúvida do ano e da km da sua Strada. Me passa?')];
    await (await chegar({ telefone: t4, texto: 'quero trocar minha strada' }))();
    const l4 = store.findLeadByTelefone(t4)!;
    aguardarTodos();
    store.updateLead(l4.id, { proximoFollowupEm: vencido, followupsEnviados: 0 });
    respostasClaude = [textoClaude('Conseguiu separar o ano e a km da Strada? Com isso eu adianto.')];
    const antes4 = enviadosWa.length;
    await executarTick(agoraTick);
    const fu4 = enviadosWa.slice(antes4).filter((x) => x.numero === t4);
    ok(fu4.length === 1 && fu4[0].texto.includes('Strada'), 'follow-up da IA retoma a pergunta pendente');
    const a4 = store.getLead(l4.id)!;
    ok(a4.followupsTotal === 1 && Boolean(a4.ultimoFollowupEm), 'follow-up contado e registrado');
    ok(!a4.proximoFollowupEm || Date.parse(a4.proximoFollowupEm) >= agoraTick.getTime() + 19 * 3600_000, 'próximo follow-up só depois de 20 h (acabou o ciclo de 2 em 2 h)');

    // e) "vou falar com meu marido" não encerra; mesmo se a IA responder NADA, sai o texto de reserva
    const t5 = tel();
    respostasClaude = [textoClaude('Show!')];
    await (await chegar({ telefone: t5, texto: 'ja falei com meu marido, vou pensar' }))();
    const l5 = store.findLeadByTelefone(t5)!;
    ok(!store.getLead(l5.id)!.naoPerturbar, '"já falei com meu marido" não vira "não perturbar"');
    aguardarTodos();
    store.updateLead(l5.id, { proximoFollowupEm: vencido, followupsEnviados: 0 });
    respostasClaude = [textoClaude('NADA')];
    const antes5 = enviadosWa.length;
    await executarTick(agoraTick);
    const fu5 = enviadosWa.slice(antes5).filter((x) => x.numero === t5);
    ok(fu5.length === 1 && !fu5[0].texto.includes('NADA') && Boolean(store.getLead(l5.id)!.proximoFollowupEm), 'IA sem texto: sai o de reserva e o próximo fica agendado');

    // f) sem limite: depois de muitos follow-ups ainda agenda, repetindo o último intervalo
    aguardarTodos();
    store.updateLead(l5.id, { proximoFollowupEm: vencido, followupsEnviados: 9, followupsTotal: 9, ultimoFollowupEm: null });
    respostasClaude = [textoClaude('Ainda procurando? Posso te mandar fotos.')];
    const antesF = Date.now();
    const enviadosF = enviadosWa.length;
    await executarTick(agoraTick);
    const a5 = store.getLead(l5.id)!;
    ok(enviadosWa.slice(enviadosF).some((x) => x.numero === t5) && a5.followupsEnviados === 10, '10º follow-up sai normalmente');
    ok(Boolean(a5.proximoFollowupEm) && Date.parse(a5.proximoFollowupEm!) >= antesF + 71 * 3600_000, 'próximo repete o intervalo de 72 h');

    // f2) só param: loja atendendo ou não quer contato
    const base = { ...a5, humano: false, naoPerturbar: null, roteadoEm: null, lojaNotificadaEm: null, arquivadoEm: null, status: 'em_atendimento' as const };
    ok(podeReceberFollowup(base).ok, 'lead em atendimento pela Val recebe');
    ok(!podeReceberFollowup({ ...base, humano: true }).ok, 'para com atendimento humano');
    ok(!podeReceberFollowup({ ...base, roteadoEm: vencido, lojaNotificadaEm: vencido }).ok, 'para quando a loja já foi avisada');
    ok(!podeReceberFollowup({ ...base, status: 'optout' }).ok, 'para no opt-out');
    ok(!podeReceberFollowup({ ...base, status: 'perdido' }).ok, 'para quando a equipe marca como perdido');

    // f3) lead elegível sem agendamento volta para a fila
    aguardarTodos();
    await executarTick(agoraTick);
    ok(Boolean(store.getLead(l5.id)!.proximoFollowupEm), 'lead parado é reagendado pelo tick');

    // g) texto de reserva nunca cita carro recusado; nome preferido
    const lx = { ...store.getLead(l4.id)!, perfil: { ...store.getLead(l4.id)!.perfil, veiculosInteresse: [carro.codigo] }, veiculosDescartados: [carro.codigo] };
    ok(!textoFollowup(lx, 0).includes(carro.modelo), 'texto de reserva não cita o carro recusado');
    ok(primeiroNome({ ...lx, nome: 'Clodoaldo (Clo)', perfil: { ...lx.perfil, nomeConfirmado: true } }) === 'Clo', 'usa o apelido pedido ("Clo")');

    // g2) foto e horário só de carro que está no estoque agora
    const quer = (perfil: Record<string, unknown>) => ({ ...lx, veiculosDescartados: [], perfil: { ...lx.perfil, veiculosInteresse: [], marca_modelo: null, categoria: null, ...perfil } });
    const semEstoque = quer({ marca_modelo: 'DKW Vemag ou Gurgel', categoria: 'hatch' });
    ok(/procurando DKW Vemag ou Gurgel\?.*parecidas/.test(textoFollowup(semEstoque, 0)) && !/foto/.test(textoFollowup(semEstoque, 0)), 'modelo fora do estoque: não oferece fotos dele');
    ok(!/Vemag/.test(textoFollowup(semEstoque, 1)), 'modelo fora do estoque: não oferece horário para ver');
    const comFoto = loadEstoque().veiculos.find((v) => v.fotos.length && /^[A-Za-z]{4,}$/.test(v.modelo))!;
    const temEstoque = textoFollowup(quer({ marca_modelo: `${comFoto.marca} ${comFoto.modelo.toUpperCase()} completo` }), 0);
    ok(temEstoque.includes(`Temos ${comFoto.marca} ${comFoto.modelo}`) && /fotos/.test(temEstoque), 'modelo no estoque: oferece as fotos');
    ok(!/Temos/.test(textoFollowup(quer({ marca_modelo: `${comFoto.modelo} 1962` }), 0)), 'ano diferente do pedido não conta como "temos"');
    ok(!/Temos/.test(textoFollowup(quer({ marca_modelo: `${comFoto.modelo}zz` }), 0)), 'nome parecido não conta ("Gol" x "Golf")');
    ok(!/Vemag|foto/.test(textoFollowup(quer({ veiculosInteresse: ['XX-999'], marca_modelo: 'Vemag' }), 1)), 'carro visto que já saiu do estoque não é oferecido');

    // g3) a Val sabe o que não temos, e mensagem cortada no meio nunca sai
    const { gerarFollowupIA } = await import('../src/lib/agent/engine');
    const cortada = () => ({ stop_reason: 'max_tokens', content: [{ type: 'text', text: 'Oi! Quer que eu te mande' }] });
    store.updateLead(l4.id, { perfil: { ...store.getLead(l4.id)!.perfil, veiculosInteresse: [], marca_modelo: 'DKW Vemag' } });
    pedidosClaude = [];
    respostasClaude = [cortada, textoClaude('Quer ver opções parecidas?')];
    ok((await gerarFollowupIA(store.getLead(l4.id)!, 0)) === 'Quer ver opções parecidas?' && pedidosClaude.length === 2, 'mensagem cortada é refeita com mais espaço');
    ok(JSON.stringify(pedidosClaude[0].messages).includes('NÃO foi encontrado no estoque agora'), 'a Val é avisada de que o modelo pedido não está no estoque');
    respostasClaude = [cortada, cortada];
    ok((await gerarFollowupIA(store.getLead(l4.id)!, 0)) === null, 'cortada de novo: usa o texto de reserva, nunca a frase pela metade');

    // h) álbum de fotos: uma linha só, sem mensagens vazias
    const t6 = tel();
    const { lead: l6 } = (await import('../src/lib/agent/inbound')).obterOuCriarLead(t6, { nome: 'Foto' });
    const r6 = (await executarTool('enviar_fotos', { codigo: carro.codigo }, { leadId: l6.id, simulado: false })) as { ok: boolean; enviadas?: number };
    const m6 = store.getMensagens(l6.id).filter((m) => m.autor === 'agente');
    ok(r6.ok && m6.length === 1 && m6[0].texto !== '' && m6[0].midias.length === (r6.enviadas ?? 0), `fotos numa linha só (${m6.length} linha, ${m6[0]?.midias.length ?? 0} fotos)`);
  }

  logOriginal(falhas ? `\n❌ ${falhas} verificação(ões) falharam` : '\n✅ Tudo certo');
  fs.rmSync(process.env.DATA_DIR!, { recursive: true, force: true });
  process.exit(falhas ? 1 : 0);
}

main().catch((e) => {
  logOriginal(e);
  process.exit(1);
});
