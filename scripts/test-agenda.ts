/**
 * Teste da agenda de visitas: regras de data, visibilidade por loja, status, remarcação, lembretes
 * (24h / manhã / 2h, com "o mais urgente vence"), integração com o agente e exclusão LGPD.
 * Roda 100% local: WhatsApp desligado (provider "none"), banco desligado, dados em pasta temporária.
 *
 *   npx tsx scripts/test-agenda.ts
 */
import './relogio'; // durante o feirão (16/12/2026, 14h), qualquer que seja o dia real
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

// ── isolamento: nada real sai daqui (variável de processo vence o .env.local) ──
process.env.WHATSAPP_PROVIDER = 'none';
process.env.SUPABASE_URL = '';
process.env.NEXT_PUBLIC_SUPABASE_URL = '';
process.env.SUPABASE_SERVICE_ROLE_KEY = '';
process.env.ANTHROPIC_API_KEY = '';
process.env.OPENAI_API_KEY = '';
process.env.META_CAPI_TOKEN = '';
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'av3-agenda-'));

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
  const ag = await import('../src/lib/agenda/agenda');
  const { executarTool } = await import('../src/lib/agent/engine');

  const TEL_NENEM = '5500000000011';
  const TEL_ROSA = '5500000000012';
  store.saveSettings({ lojaTelefones: { 'nenem-autos': TEL_NENEM, 'rosa-automoveis': TEL_ROSA }, gerenteTelefone: '' });

  let seq = 0;
  const novoLead = (extra: Partial<import('../src/lib/db/types').Lead> = {}) =>
    store.createLead({ telefone: `55000000${String(2000 + ++seq)}`, nome: `Cliente ${seq}`, ...extra });
  const roteado = (loja: 'nenem-autos' | 'rosa-automoveis') =>
    novoLead({ lojaSlug: loja, roteadoEm: new Date().toISOString(), roteamentoMotivo: 'teste' });
  const para = (tel: string) => enviados.filter((e) => e.includes(`→ ${tel}:`)).length;

  const agora = Date.now();
  const dia3 = ag.somaDias(ag.diaBrt(agora), 3);
  const as14h = ag.comporInicio(dia3, '14:00'); // ISO de "daqui a 3 dias, 14h (Brasília)"
  const t14 = Date.parse(as14h);

  logOriginal('\n1) Datas (Brasília) e validação do horário');
  {
    ok(ag.comporInicio('2026-12-16', '10:30') === '2026-12-16T13:30:00.000Z', '10:30 de Brasília = 13:30 UTC');
    ok(ag.horaBrt('2026-12-16T13:30:00.000Z') === '10:30', 'hora exibida volta a 10:30');
    ok(ag.textoQuando('2026-12-16T13:30:00.000Z') === 'quarta 16/12 às 10h30', `texto amigável: "${ag.textoQuando('2026-12-16T13:30:00.000Z')}"`);
    let msg = '';
    try { ag.validarInicio(new Date(agora - 10 * 60_000).toISOString(), agora); } catch (e) { msg = (e as Error).message; }
    ok(/passaram/.test(msg), 'passado (10 min) é recusado');
    let okTol = true;
    try { ag.validarInicio(new Date(agora - 60_000).toISOString(), agora); } catch { okTol = false; }
    ok(okTol, 'tolerância de 2 min: 1 min atrás ainda vale');
    let invalido = '';
    try { ag.comporInicio('2026-02-31', '10:00'); } catch (e) { invalido = (e as Error).message; }
    ok(Boolean(invalido), 'dia inexistente (31/02) é recusado');
  }

  logOriginal('\n2) Criar visita: regras, duplicidade e espelho em lead.visita');
  const leadA = roteado('nenem-autos');
  let visitaA: import('../src/lib/db/types').Agendamento;
  {
    let msg = '';
    try { ag.criarAgendamento({ leadId: leadA.id, lojaSlug: 'nenem-autos', inicioEm: as14h, tipo: 'externa', origem: 'painel', criadoPor: 'admin' }); } catch (e) { msg = (e as Error).message; }
    ok(/endereço/.test(msg), 'externa sem endereço é recusada');

    visitaA = ag.criarAgendamento({ leadId: leadA.id, lojaSlug: 'nenem-autos', inicioEm: as14h, veiculo: 'Onix 2022', origem: 'painel', criadoPor: 'admin' });
    ok(visitaA.status === 'agendado' && visitaA.tipo === 'loja' && visitaA.endereco === null, 'criada como agendado, na loja');
    const l = store.getLead(leadA.id)!;
    ok(l.visita.iso === as14h && l.status === 'visita_agendada', 'lead.visita espelha a próxima visita e o status vira visita_agendada');

    let dup = 0;
    try { ag.criarAgendamento({ leadId: leadA.id, lojaSlug: 'nenem-autos', inicioEm: new Date(t14 + 10 * 60_000).toISOString(), origem: 'painel', criadoPor: 'admin' }); } catch (e) { dup = (e as { status: number }).status; }
    ok(dup === 409, 'mesmo cliente no mesmo horário (±30 min) → 409');

    const ext = ag.criarAgendamento({ leadId: leadA.id, lojaSlug: 'nenem-autos', inicioEm: ag.comporInicio(ag.somaDias(dia3, 1), '09:00'), tipo: 'externa', endereco: 'Rua das Flores, 100, Rio do Sul', origem: 'painel', criadoPor: 'admin' });
    ok(ext.tipo === 'externa' && ext.endereco?.includes('Flores'), 'externa com endereço é aceita');
    ag.mudarStatusAgendamento(ext.id, 'cancelado', 'admin');
  }

  logOriginal('\n3) Visibilidade: loja só vê as dela, e só de lead já roteado');
  {
    const leadB = roteado('rosa-automoveis');
    const visitaB = ag.criarAgendamento({ leadId: leadB.id, lojaSlug: 'rosa-automoveis', inicioEm: as14h, origem: 'painel', criadoPor: 'admin' });
    const triagem = novoLead(); // sem loja, em triagem
    const visitaT = ag.criarAgendamento({ leadId: triagem.id, lojaSlug: 'nenem-autos', inicioEm: ag.comporInicio(dia3, '16:00'), origem: 'agente', criadoPor: 'agente' });

    ok(ag.agendamentoVisivel(visitaA, 'nenem-autos'), 'Neném vê a visita do lead dela');
    ok(!ag.agendamentoVisivel(visitaB, 'nenem-autos'), 'Neném NÃO vê a visita da Rosa');
    ok(!ag.agendamentoVisivel(visitaT, 'nenem-autos'), 'lead em triagem: a loja NÃO vê (regra de ouro do roteador)');
    ok(ag.agendamentoVisivel(visitaT, null) && ag.agendamentoVisivel(visitaB, null), 'admin vê todas');

    const lista = ag.listarParaPainel({ escopo: 'nenem-autos', periodo: 'semana', agora });
    ok(lista.itens.every((i) => i.lojaSlug === 'nenem-autos') && lista.itens.some((i) => i.id === visitaA.id), 'API da loja lista só as visitas dela');
    ok(!lista.itens.some((i) => i.status === 'cancelado'), 'canceladas não aparecem');
    store.deleteLeadTeste(triagem.id);
    ag.mudarStatusAgendamento(visitaT.id, 'cancelado', 'admin');
    ag.mudarStatusAgendamento(visitaB.id, 'cancelado', 'admin');
  }

  logOriginal('\n4) Qual lembrete está na hora');
  {
    const v = { inicioEm: as14h, status: 'agendado' as const, lembretes: {} };
    ok(ag.lembreteDevido(v, t14 - 30 * 3600_000) === null, '30 h antes: nada');
    ok(ag.lembreteDevido(v, t14 - 23 * 3600_000) === 'h24', '23 h antes: 24h_antes');
    ok(ag.lembreteDevido({ ...v, lembretes: { h24: 'x' } }, t14 - 23 * 3600_000) === null, 'já enviado não repete');
    ok(ag.lembreteDevido(v, t14 - 6.5 * 3600_000) === 'h24', 'antes das 8h do dia: ainda é o de 24h (no_dia só a partir das 8h)');
    ok(ag.lembreteDevido({ ...v, lembretes: { h24: 'x' } }, t14 - 4 * 3600_000) === 'no_dia', 'a partir das 8h do dia: no_dia');
    ok(ag.lembreteDevido({ ...v, lembretes: { h24: 'x', no_dia: 'x' } }, t14 - 1 * 3600_000) === 'h2', '1 h antes: 2h_antes');
    ok(ag.lembreteDevido(v, t14 - 1 * 3600_000) === 'h2', 'o mais urgente vence (h2 antes de no_dia/h24)');
    ok(ag.lembreteDevido(v, t14 + 60_000) === null, 'depois do horário: nada');
    ok(ag.lembreteDevido({ ...v, status: 'cancelado' as never }, t14 - 1 * 3600_000) === null, 'cancelada não lembra');
  }

  logOriginal('\n5) Envio dos lembretes (cliente + aviso à loja), um por ciclo, sem repetir');
  {
    const tel = leadA.telefone;
    const c0 = para(tel), l0 = para(TEL_NENEM);
    let n = await ag.executarLembretesAgenda(new Date(t14 - 23 * 3600_000));
    ok(n === 1 && para(tel) === c0 + 1 && para(TEL_NENEM) === l0 + 1, '24h antes: cliente e loja avisados');
    ok(Boolean(store.getAgendamento(visitaA.id)!.lembretes.h24), 'flag h24 gravada');
    n = await ag.executarLembretesAgenda(new Date(t14 - 23 * 3600_000 + 60_000));
    ok(n === 0, 'no ciclo seguinte não repete');

    n = await ag.executarLembretesAgenda(new Date(t14 - 4 * 3600_000));
    ok(n === 1 && para(tel) === c0 + 1 && para(TEL_NENEM) === l0 + 2, 'manhã do dia: só a loja é avisada (cliente não recebe 3 mensagens)');
    n = await ag.executarLembretesAgenda(new Date(t14 - 1 * 3600_000));
    ok(n === 1 && para(tel) === c0 + 2, '2h antes: cliente avisado de novo');
    ok(/Falta pouco|hoje às 14h00/.test(enviados.filter((e) => e.includes(`→ ${tel}:`)).slice(-1)[0] ?? ''), 'texto do lembrete cita o horário');
    n = await ag.executarLembretesAgenda(new Date(t14 + 60_000));
    ok(n === 0, 'depois do horário: nada');

    // visita criada em cima da hora: só o lembrete mais urgente sai e os anteriores são dados como enviados
    const leadC = roteado('nenem-autos');
    const vC = ag.criarAgendamento({ leadId: leadC.id, lojaSlug: 'nenem-autos', inicioEm: as14h, origem: 'painel', criadoPor: 'admin' });
    const cC = para(leadC.telefone);
    n = await ag.executarLembretesAgenda(new Date(t14 - 1 * 3600_000));
    const fl = store.getAgendamento(vC.id)!.lembretes;
    ok(n >= 1 && para(leadC.telefone) === cC + 1, 'visita em cima da hora: 1 mensagem ao cliente, não 3');
    ok(Boolean(fl.h24 && fl.no_dia && fl.h2), 'h24 e no_dia ficam marcados como enviados');
    ag.mudarStatusAgendamento(vC.id, 'cancelado', 'admin');
  }

  logOriginal('\n6) Cliente humano/optout não recebe; loja ainda é avisada');
  {
    const h = roteado('nenem-autos');
    store.updateLead(h.id, { humano: true });
    const v = ag.criarAgendamento({ leadId: h.id, lojaSlug: 'nenem-autos', inicioEm: as14h, origem: 'painel', criadoPor: 'admin' });
    const c0 = para(h.telefone), l0 = para(TEL_NENEM);
    await ag.executarLembretesAgenda(new Date(t14 - 1 * 3600_000));
    ok(para(h.telefone) === c0 && para(TEL_NENEM) === l0 + 1, 'atendido por humano: cliente não recebe do robô, a loja é avisada');
    ag.mudarStatusAgendamento(v.id, 'cancelado', 'admin');
  }

  logOriginal('\n7) Remarcar zera os lembretes; Veio / Faltou / Cancelar');
  {
    const lead = roteado('nenem-autos');
    const v = ag.criarAgendamento({ leadId: lead.id, lojaSlug: 'nenem-autos', inicioEm: as14h, origem: 'painel', criadoPor: 'admin' });
    ag.mudarStatusAgendamento(v.id, 'confirmado', 'nenem-autos');
    ok(store.getAgendamento(v.id)!.status === 'confirmado', 'confirmar: agendado → confirmado');
    store.updateAgendamento(v.id, { lembretes: { h24: 'x', h2: 'y' } });
    const novo = ag.comporInicio(ag.somaDias(dia3, 2), '11:00');
    const r = ag.remarcarAgendamento(v.id, novo);
    ok(r.inicioEm === novo && r.status === 'agendado' && Object.keys(r.lembretes).length === 0, 'remarcar: novo horário, volta a agendado e lembretes zerados');
    ok(store.getLead(lead.id)!.visita.iso === novo, 'lead.visita acompanha o novo horário');

    let msg = '';
    try { ag.mudarStatusAgendamento(v.id, 'compareceu', 'x', agora); } catch (e) { msg = (e as Error).message; }
    ok(/cedo/.test(msg), '"Veio" muito antes da visita é recusado');
    msg = '';
    try { ag.mudarStatusAgendamento(v.id, 'nao_compareceu', 'x', agora); } catch (e) { msg = (e as Error).message; }
    ok(/não começou/.test(msg), '"Faltou" antes do horário é recusado');

    const depois = Date.parse(novo) + 30 * 60_000;
    ag.mudarStatusAgendamento(v.id, 'compareceu', 'nenem-autos', depois);
    ok(store.getLead(lead.id)!.status === 'visitou', '"Veio": lead vira visitou');
    ok(store.getLead(lead.id)!.visita.iso === null, 'sem visita ativa: lead.visita é limpo');

    const l2 = roteado('nenem-autos');
    const v2 = ag.criarAgendamento({ leadId: l2.id, lojaSlug: 'nenem-autos', inicioEm: as14h, origem: 'painel', criadoPor: 'admin' });
    ag.mudarStatusAgendamento(v2.id, 'nao_compareceu', 'x', t14 + 60_000);
    ok(store.getAgendamento(v2.id)!.status === 'nao_compareceu' && store.getLead(l2.id)!.status !== 'visita_agendada', '"Faltou": o lead sai de visita_agendada');
    const r2 = ag.remarcarAgendamento(v2.id, ag.comporInicio(ag.somaDias(dia3, 5), '15:00'));
    ok(r2.status === 'agendado', 'quem faltou pode ser remarcado');

    ag.mudarStatusAgendamento(r2.id, 'cancelado', 'admin');
    ok(store.getLead(l2.id)!.visita.iso === null && store.getLead(l2.id)!.status !== 'visita_agendada', 'cancelar: lead.visita é limpo e o status sai de visita_agendada');
    msg = '';
    try { ag.remarcarAgendamento(r2.id, as14h); } catch (e) { msg = (e as Error).message; }
    ok(Boolean(msg), 'visita cancelada não pode ser remarcada');
  }

  logOriginal('\n8) Agente (tool agendar_visita) cria e remarca na agenda, sem duplicar');
  {
    const lead = novoLead();
    store.addMensagem({ leadId: lead.id, autor: 'lead', texto: 'quero ver o carro', midias: [], waId: '' });
    const ctx = { leadId: lead.id, simulado: false };
    const quando = ag.comporInicio(ag.somaDias(dia3, 1), '10:30');
    await executarTool('agendar_visita', { data_hora_iso: quando, descricao: 'daqui a 4 dias às 10h30', loja: 'rosa-automoveis' }, ctx);
    let lista = store.listAgenda().filter((a) => a.leadId === lead.id && ag.ativo(a));
    ok(lista.length === 1 && lista[0].inicioEm === quando && lista[0].origem === 'agente', 'cria 1 visita na agenda');

    const quando2 = ag.comporInicio(ag.somaDias(dia3, 2), '16:00');
    await executarTool('agendar_visita', { data_hora_iso: quando2, descricao: 'outro dia às 16h' }, ctx);
    lista = store.listAgenda().filter((a) => a.leadId === lead.id && ag.ativo(a));
    ok(lista.length === 1 && lista[0].inicioEm === quando2, 'combinar outro horário REMARCA a mesma visita (não duplica)');

    const r = (await executarTool('agendar_visita', { data_hora_iso: new Date(agora - 3600_000).toISOString(), descricao: 'ontem' }, ctx)) as { aviso?: string };
    ok(Boolean(r.aviso), 'horário no passado: a tool devolve aviso para o agente combinar outro');

    // visita sem carro escolhido não avisa loja; confirmado o carro, o roteador libera para a dona dele
    ok(!store.getLead(lead.id)!.roteadoEm, 'visita sem carro confirmado: nenhuma loja escolhida');
    const { loadEstoque } = await import('../src/lib/estoque');
    const carroRosa = loadEstoque().veiculos.find((v) => v.lojaSlug === 'rosa-automoveis')!;
    await executarTool('aprovar_para_roteamento', { motivo: 'carro confirmado', resumo: 'x', codigo_veiculo: carroRosa.codigo }, ctx);
    const painelRosa = ag.listarParaPainel({ escopo: 'rosa-automoveis', periodo: 'semana', agora });
    ok(store.getLead(lead.id)!.roteadoEm && painelRosa.itens.some((i) => i.leadId === lead.id), 'lead roteado pela visita: a Rosa passa a ver a visita');
    ok(!ag.listarParaPainel({ escopo: 'nenem-autos', periodo: 'semana', agora }).itens.some((i) => i.leadId === lead.id), 'e a Neném continua sem ver');

    const l3 = novoLead();
    await executarTool('agendar_visita', { descricao: 'sábado de manhã' }, { leadId: l3.id, simulado: false });
    ok(store.listAgenda().filter((a) => a.leadId === l3.id).length === 0 && store.getLead(l3.id)!.visita.quando === 'sábado de manhã', 'sem horário exato: fica só no texto do lead (como antes)');
  }

  logOriginal('\n9) Visitas antigas (só em lead.visita) entram na agenda uma única vez');
  {
    const lead = novoLead({ visita: { quando: 'terça às 9h', iso: ag.comporInicio(ag.somaDias(dia3, 4), '09:00'), confirmada: true, lojaSlug: 'nenem-autos' } });
    ok(ag.importarVisitasDosLeads(agora) >= 1, 'importa visita de lead antigo');
    ok(ag.importarVisitasDosLeads(agora) === 0, 'rodar de novo não duplica');
    const a = store.listAgenda().find((x) => x.leadId === lead.id)!;
    ag.mudarStatusAgendamento(a.id, 'cancelado', 'admin');
    ok(ag.importarVisitasDosLeads(agora) === 0, 'visita cancelada não ressuscita pelo lead.visita');
  }

  logOriginal('\n10) Persistência e exclusão definitiva (LGPD)');
  {
    await new Promise((r) => setTimeout(r, 600));
    const arq = path.join(process.env.DATA_DIR!, 'agendamentos.json');
    ok(fs.existsSync(arq) && JSON.parse(fs.readFileSync(arq, 'utf8')).length > 0, 'agendamentos.json gravado em disco');
    const antes = store.listAgenda().filter((a) => a.leadId === leadA.id).length;
    ok(antes > 0, `lead tem ${antes} visita(s) antes de excluir`);
    await store.excluirLeadDefinitivo(leadA.id);
    ok(store.listAgenda().filter((a) => a.leadId === leadA.id).length === 0, 'excluir o lead leva as visitas junto');
    const salvo = JSON.parse(fs.readFileSync(arq, 'utf8')) as Array<{ leadId: string }>;
    ok(!salvo.some((a) => a.leadId === leadA.id), 'e o arquivo também fica sem elas');
  }

  logOriginal(falhas ? `\n✘ ${falhas} verificação(ões) falharam` : '\n✔ Todas as verificações passaram');
  process.exit(falhas ? 1 : 0);
}

main().catch((e) => {
  logOriginal('\nERRO NO TESTE:', e);
  process.exit(1);
});
