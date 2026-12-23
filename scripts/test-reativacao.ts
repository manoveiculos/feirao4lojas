/**
 * Teste da reativação de clientes antigos da Manos (canal "reativacao").
 * Roda 100% local: WhatsApp desligado (provider "none"), banco desligado, dados em pasta temporária.
 *
 *   npx tsx scripts/test-reativacao.ts
 */
import './relogio'; // durante o feirão (16/12/2026, 14h), qualquer que seja o dia real
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

process.env.WHATSAPP_PROVIDER = 'none';
process.env.SUPABASE_URL = '';
process.env.NEXT_PUBLIC_SUPABASE_URL = '';
process.env.SUPABASE_SERVICE_ROLE_KEY = '';
process.env.ANTHROPIC_API_KEY = '';
process.env.META_CAPI_TOKEN = '';
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'av3-reativ-'));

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
  const { processarReativacao, LIMITE_POR_HORA } = await import('../src/lib/reativacao');
  const { podeReceberFollowup } = await import('../src/lib/agent/respeito');
  const { decidirLoja } = await import('../src/lib/agent/roteador');
  const { promptLead } = await import('../src/lib/agent/prompt');
  const { loadEstoque } = await import('../src/lib/estoque');

  store.saveSettings({ agenteLigado: true, followupsAtivos: true });
  // 14h de uma quarta (horário de Brasília) = 17h UTC
  const tarde = new Date('2026-12-16T17:00:00Z');
  const madrugada = new Date('2026-12-16T06:00:00Z');

  let seq = 0;
  const uuid = () => `00000000-0000-4000-8000-${String(++seq).padStart(12, '0')}`;
  const pedido = (extra: Record<string, unknown> = {}) => ({
    id: uuid(),
    token: uuid(),
    status: 'enviando',
    telefone: `5547900${String(100000 + seq)}`,
    nome: 'Giseli Souza',
    nome_confirmado: true,
    carro: 'Fiat Strada',
    lead_uid: `leads_distribuicao_crm_26:${4000 + seq}`,
    mensagem: 'Oi, Giseli! Aqui é a Val, do Feirão Acelera V3. Você conversou com a Manos Veículos sobre a Fiat Strada. Quer que eu separe opções?\n\nSe não quiser receber mensagens, é só responder SAIR.',
    ...extra,
  });
  const rodar = (p: ReturnType<typeof pedido>, agora = tarde, token = p.token) =>
    processarReativacao({ id: p.id, token }, { agora, lerPedido: async (id, t) => (id === p.id && t === p.token ? p : null), sincronizar: false });

  logOriginal('\n1) Convite válido: cria o lead da Manos e manda UMA mensagem de texto');
  let leadId = '';
  {
    const p = pedido();
    const antes = enviados.length;
    const r = await rodar(p);
    ok(r.ok, 'convite aceito');
    leadId = r.ok ? r.leadId : '';
    const l = store.getLead(leadId)!;
    ok(l.origem.canal === 'reativacao' && l.lojaSugerida === 'manos-veiculos', 'canal "reativacao" e Manos como loja sugerida');
    ok(l.lojaSlug === null, 'nenhuma loja vê o lead antes da triagem');
    ok(enviados.length === antes + 1, 'só uma mensagem saiu (sem foto, sem pergunta extra)');
    ok(enviados[enviados.length - 1].includes('Manos Veículos'), 'a mensagem é a que o CRM escreveu');
    ok(l.reativacao?.crmLeadUid === p.lead_uid && Boolean(l.reativacao?.enviadaEm), 'guarda o lead do CRM e a hora do envio');
    ok(Boolean(l.proximoFollowupEm), 'lembrete agendado');
    const horas = (Date.parse(l.proximoFollowupEm!) - Date.now()) / 3600_000;
    ok(horas > 23 && horas < 25, `lembrete em ~24h (${horas.toFixed(1)}h)`);
    ok(store.listEventos().some((e) => e.tipo === 'reativacao_enviada' && e.leadId === leadId), 'evento registrado');
    const r2 = await rodar({ ...p, status: 'enviando' });
    ok(!r2.ok && r2.motivo === 'ja_conversa_no_feirao', 'o mesmo telefone não recebe outro convite');
  }

  logOriginal('\n2) Sem resposta: um lembrete só');
  {
    store.updateLead(leadId, { followupsEnviados: 1, ultimoFollowupEm: new Date().toISOString() });
    const pode = podeReceberFollowup(store.getLead(leadId)!);
    ok(!pode.ok && /1 lembrete/.test(pode.motivo ?? ''), 'depois do 1º lembrete, nenhum outro');
    store.updateLead(leadId, { ultimaMensagemLeadEm: new Date().toISOString() });
    ok(podeReceberFollowup(store.getLead(leadId)!).ok, 'se o cliente responder, volta a conversa normal');
  }

  logOriginal('\n3) O lead fica sempre com a Manos');
  {
    const outra = loadEstoque().veiculos.find((v) => v.lojaSlug !== 'manos-veiculos');
    const l = store.getLead(leadId)!;
    const d = decidirLoja({ ...l, veiculoEscolhido: outra?.codigo ?? null });
    ok(d.loja === 'manos-veiculos' && d.motivo === 'reativacao', `mesmo escolhendo ${outra?.codigo ?? 'carro de outra loja'}, vai para a Manos`);
    const normal = store.createLead({ telefone: '5547900999999', nome: 'Outro' });
    ok(outra ? decidirLoja({ ...normal, veiculoEscolhido: outra.codigo }).loja === outra.lojaSlug : true, 'lead comum continua indo para a loja do carro');
  }

  logOriginal('\n4) A Val sabe que é reativação');
  {
    const t = promptLead(store.getLead(leadId)!);
    ok(t.includes('REATIVAÇÃO') && t.includes('Fiat Strada'), 'o prompt traz o contexto da Manos e o carro');
  }

  logOriginal('\n5) Travas');
  {
    const r1 = await rodar(pedido(), tarde, '00000000-0000-4000-8000-999999999999');
    ok(!r1.ok && r1.motivo === 'pedido_invalido', 'token errado → recusado');
    const r2 = await rodar(pedido({ status: 'enviado' }));
    ok(!r2.ok && r2.motivo === 'ja_enviado', 'pedido que não está "enviando" → recusado');
    const r3 = await rodar(pedido(), madrugada);
    ok(!r3.ok && r3.motivo === 'fora_do_horario' && !r3.permanente, 'fora das 8h–20h → tenta depois');
    const opt = pedido();
    const lo = store.createLead({ telefone: opt.telefone, nome: 'Saiu' });
    store.updateLead(lo.id, { status: 'optout' });
    const r4 = await rodar(opt);
    ok(!r4.ok && r4.motivo === 'optout', 'quem pediu para sair não recebe');
    const r5 = await rodar(pedido({ mensagem: '' }));
    ok(!r5.ok && r5.motivo === 'pedido_invalido', 'sem mensagem → recusado');
    store.saveSettings({ agenteLigado: false });
    const r6 = await rodar(pedido());
    ok(!r6.ok && r6.motivo === 'agente_desligado', 'agente desligado → não envia');
    store.saveSettings({ agenteLigado: true });
    // limite por hora (o convite do item 1 já conta)
    let aceitos = 1;
    for (let i = 0; i < LIMITE_POR_HORA + 2; i++) if ((await rodar(pedido(), new Date())).ok) aceitos++;
    const agoraBR = new Date().toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', hour: 'numeric', hour12: false });
    const h = Number(agoraBR);
    if (h >= 8 && h < 20) ok(aceitos === LIMITE_POR_HORA, `no máximo ${LIMITE_POR_HORA} convites por hora (${aceitos})`);
    else logOriginal('  · limite por hora não testado agora (fora das 8h–20h)');
  }

  logOriginal(falhas ? `\n✘ ${falhas} falha(s)` : '\n✔ tudo certo');
  process.exit(falhas ? 1 : 0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
