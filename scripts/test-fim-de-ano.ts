/**
 * Teste do pós-feirão: recesso (24/12 a 5/1) e volta em 6/1.
 * Roda 100% local: WhatsApp "none", banco e IA desligados, dados em pasta temporária, relógio simulado.
 *
 *   npx tsx scripts/test-fim-de-ano.ts
 */
import { irPara } from './relogio';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

process.env.WHATSAPP_PROVIDER = 'none';
process.env.SUPABASE_URL = '';
process.env.NEXT_PUBLIC_SUPABASE_URL = '';
process.env.SUPABASE_SERVICE_ROLE_KEY = '';
process.env.ANTHROPIC_API_KEY = '';
process.env.META_CAPI_TOKEN = '';
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'av3-fim-'));

// sem a pausa de "digitando"
const timeoutReal = globalThis.setTimeout;
globalThis.setTimeout = ((fn: () => void, ms?: number, ...a: unknown[]) => timeoutReal(fn, Math.min(ms ?? 0, 1), ...(a as []))) as typeof setTimeout;

const log = console.log;
console.log = () => {};
let falhas = 0;
const ok = (c: unknown, m: string) => {
  if (!c) falhas++;
  log(`  ${c ? '✔' : '✘'} ${m}`);
};

async function main() {
  const store = await import('../src/lib/db/store');
  const { perfilVazio, origemVazia } = await import('../src/lib/db/types');
  const { fasePosFeirao } = await import('../src/lib/campaign');
  const { executarTick, textoFollowup } = await import('../src/lib/agent/followup');
  const { textoFimDeAno } = await import('../src/lib/agent/fim-de-ano');
  const { executarTool } = await import('../src/lib/agent/engine');
  const { promptBase } = await import('../src/lib/agent/prompt');
  const { processarReativacao } = await import('../src/lib/reativacao');
  const { textoLembreteCliente } = await import('../src/lib/agenda/agenda');
  const { loadEstoque } = await import('../src/lib/estoque');
  store.saveSettings({ agenteLigado: true, followupsAtivos: true });

  const carro = loadEstoque().veiculos.find((v) => v.fotos.length && v.lojaSlug === 'manos-veiculos')!;
  let n = 0;
  const cliente = (falouEm: string, extra: Record<string, unknown> = {}) => {
    const l = store.createLead({ telefone: `5547900${100000 + ++n}`, nome: 'João Silva', perfil: { ...perfilVazio(), nomeConfirmado: true, veiculosInteresse: [carro.codigo] } });
    store.addMensagem({ leadId: l.id, autor: 'lead', texto: 'tenho interesse', midias: [], waId: '' });
    store.updateLead(l.id, { ultimaMensagemLeadEm: falouEm, ultimaMensagemEm: falouEm, criadoEm: falouEm, proximoFollowupEm: '2026-12-24T11:00:00Z', followupsEnviados: 3, ...extra });
    return l.id;
  };
  const doAgente = (id: string) => store.getMensagens(id).filter((m) => m.autor === 'agente').map((m) => m.texto);
  const L = (id: string) => store.getLead(id)!;

  log('\n1) Fases');
  ok(fasePosFeirao(new Date('2026-12-23T23:59:00-03:00')) === null, '23/12 ainda é feirão');
  ok(fasePosFeirao(new Date('2026-12-24T00:00:01-03:00')) === 'recesso', '24/12 é recesso');
  ok(fasePosFeirao(new Date('2027-01-06T08:00:00-03:00')) === 'retorno', '6/1 às 8h é a volta');

  log('\n2) Quem recebe');
  const antigo = '2026-12-18T15:00:00-03:00';
  irPara('2026-12-24T07:30:00-03:00');
  const frios = [cliente(antigo), cliente(antigo), cliente(antigo)];
  const fora = {
    'com a loja': cliente(antigo, { roteadoEm: antigo, lojaNotificadaEm: antigo, lojaSlug: 'manos-veiculos' }),
    'com atendente humano': cliente(antigo, { humano: true }),
    'que pediu para sair': cliente(antigo, { status: 'optout' }),
    'que pediu espaço': cliente(antigo, { naoPerturbar: { em: antigo, motivo: 'x' } }),
    'que já comprou': cliente(antigo, { status: 'comprou' }),
    'com visita marcada': cliente(antigo, { visita: { quando: '7/1', iso: '2027-01-07T13:00:00Z', confirmada: true, lojaSlug: 'manos-veiculos' } }),
    'convidado que nunca respondeu': cliente(antigo, { origem: { ...origemVazia(), canal: 'reativacao' }, ultimaMensagemLeadEm: null }),
  };
  const recente = cliente('2026-12-24T07:00:00-03:00', { followupsEnviados: 0, proximoFollowupEm: '2026-12-24T09:00:00-03:00' });
  await executarTick();
  ok(frios.every((id) => !doAgente(id).length), 'nada sai antes das 8h');

  const envios: string[] = [];
  for (let min = 0; min < 180; min++) {
    irPara(new Date(Date.parse('2026-12-24T08:00:00-03:00') + min * 60_000).toISOString());
    const antes = frios.filter((id) => doAgente(id).length).length;
    await executarTick();
    if (frios.filter((id) => doAgente(id).length).length > antes) envios.push(String(min));
  }
  ok(frios.every((id) => doAgente(id).length === 1), 'cada lead frio recebe uma mensagem só');
  ok(envios.length === 3 && Number(envios[1]) - Number(envios[0]) >= 6 && Number(envios[2]) - Number(envios[1]) >= 6, `uma a cada 6 min (minutos ${envios.join(', ')})`);
  for (const [quem, id] of Object.entries(fora)) ok(!doAgente(id).length, `não recebe: cliente ${quem}`);
  ok(doAgente(recente).length === 1 && !/Natal/.test(doAgente(recente)[0]), 'conversa de hoje recebe a retomada normal, não a despedida');
  const texto = doAgente(frios[0])[0];
  log(`\n${texto}\n`);
  ok(/sucesso/.test(texto) && /6 de janeiro/.test(texto) && /Feliz Natal/.test(texto) && texto.includes(carro.modelo), 'agradece, cita a volta, as festas e o carro');
  ok(!/Natal/.test(textoFimDeAno(L(frios[0]), new Date('2026-12-28T10:00:00-03:00'))), 'depois de 25/12 não fala mais em Natal');
  ok(/feliz Ano Novo/.test(textoFimDeAno(L(frios[0]), new Date('2027-01-03T10:00:00-03:00'))), 'em janeiro deseja feliz Ano Novo');

  log('\n3) Silêncio até 6 de janeiro');
  for (let h = 0; h < 13 * 24; h++) {
    const t = Date.parse('2026-12-24T12:00:00-03:00') + h * 3600_000;
    if (t >= Date.parse('2027-01-06T08:00:00-03:00')) break;
    irPara(new Date(t).toISOString());
    await executarTick();
  }
  ok(frios.every((id) => doAgente(id).length === 1), 'nenhuma cobrança no recesso');
  ok(doAgente(recente).length === 2 && /6 de janeiro/.test(doAgente(recente)[1]), 'a conversa que esfriou também recebe a despedida, uma vez');
  const vagas = [...frios, recente].map((id) => Date.parse(L(id).proximoFollowupEm!)).sort((a, b) => a - b);
  ok(vagas.every((v, i) => v >= Date.parse('2027-01-06T08:00:00-03:00') && (!i || v - vagas[i - 1] >= 6 * 60_000)), 'todos na fila de 6/1, um a cada 6 min');

  log('\n4) A Val no recesso');
  irPara('2026-12-26T10:00:00-03:00');
  const p = promptBase();
  ok(/NUNCA encerre a conversa/.test(p) && /6 de janeiro/.test(p), 'o prompt manda seguir o atendimento e cita a volta');
  ok(!/Pode dizer "na V3|Benefícios \(use|registre interesse para o próximo/.test(p), 'local, benefícios e texto antigo do feirão saíram');
  const vis = cliente('2026-12-26T09:59:00-03:00');
  const visita = (iso: string) => executarTool('agendar_visita', { data_hora_iso: iso, descricao: 'visita' }, { leadId: vis, simulado: true } as never) as Promise<{ ok: boolean }>;
  ok(!(await visita('2026-12-28T10:00:00-03:00')).ok && !L(vis).visita.quando, 'visita em 28/12 não é marcada');
  ok((await visita('2027-01-07T10:00:00-03:00')).ok, 'visita em 7/1 é marcada');
  ok(!((await executarTool('enviar_convite_feirao', {}, { leadId: vis, simulado: true } as never)) as { ok: boolean }).ok, 'convite do feirão não sai mais');
  const quer = cliente('2026-12-26T09:59:00-03:00', { proximoFollowupEm: null, followupsEnviados: 0 });
  store.updateLead(quer, { perfil: { ...L(quer).perfil, orcamento: 80000, formaPagamento: 'avista' } });
  const ap = (await executarTool('aprovar_para_roteamento', { motivo: 'quer o carro', codigo_veiculo: carro.codigo, pedido_explicito: true }, { leadId: quer, simulado: false } as never)) as { ok: boolean };
  ok(ap.ok && L(quer).lojaSlug === carro.lojaSlug, 'carro confirmado continua indo para a loja do carro');
  const lemb = textoLembreteCliente({ nome: 'João', veiculo: '', tipo: 'loja', lojaSlug: 'manos-veiculos', inicioEm: '2027-01-07T13:00:00Z' } as never, 'h24', new Date('2027-01-06T13:00:00Z'));
  ok(!/Aristiliano/.test(lemb), 'lembrete de visita na Manos não manda para o endereço da V3');
  const uuid = '00000000-0000-4000-8000-000000000001';
  const re = await processarReativacao({ id: uuid, token: uuid }, { sincronizar: false, lerPedido: async () => { throw new Error('não deveria ler'); } });
  ok(!re.ok && !re.permanente, 'convites da Manos para o feirão ficam pausados');

  log('\n5) A volta');
  irPara('2027-01-06T08:00:30-03:00');
  ok(/Voltamos com força total/.test(textoFollowup(L(frios[0]), 3)), `texto de reserva: "${textoFollowup(L(frios[0]), 3)}"`);
  await executarTick();
  const total = [...frios, recente].reduce((s, id) => s + doAgente(id).length, 0);
  ok(total === 6, 'às 8h sai só o primeiro da fila');
  for (let m = 1; m < 60; m++) {
    irPara(new Date(Date.parse('2027-01-06T08:00:30-03:00') + m * 60_000).toISOString());
    await executarTick();
  }
  ok(frios.every((id) => doAgente(id).length === 2 && /Voltamos/.test(doAgente(id)[1])), 'na 1ª hora todos foram retomados, uma vez cada');

  log(falhas ? `\n✘ ${falhas} falha(s)` : '\n✔ tudo certo');
  process.exit(falhas ? 1 : 0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
