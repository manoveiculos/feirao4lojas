import assert from 'node:assert/strict';
import { ligarPorHorario } from '../src/lib/ads/provavel';
import { origemVazia, type Lead, type Origem } from '../src/lib/db/types';

const lead = (id: string, criadoEm: string, origem: Partial<Origem> = {}) =>
  ({ id, criadoEm, origem: { ...origemVazia(), canal: 'whatsapp_direto', ...origem } }) as unknown as Lead;
const h = (adId: string, iso: string, conversas = 1) => ({ adId, inicio: Date.parse(iso), conversas });

// Caso real de 11/12: Meta conta 1 conversa do "Geral — Stories" às 12h (BRT); J.K. chegou 12h10 sem dados do anúncio
let r = ligarPorHorario([h('ST', '2026-12-11T12:00:00-03:00')], [lead('jk', '2026-12-11T15:10:34Z'), lead('site', '2026-12-11T15:20:00Z', { canal: 'site', ref: 'AV3-V3-030' })]);
assert.deepEqual(r, [{ leadId: 'jk', adId: 'ST' }]);

// Já identificado pelo WhatsApp naquela hora: não sobra conversa para palpite
r = ligarPorHorario([h('G', '2026-12-10T13:00:00-03:00')], [lead('jaque', '2026-12-10T16:13:24Z', { canal: 'anuncio_ctwa', ad_id: 'G' }), lead('outro', '2026-12-10T16:30:00Z')]);
assert.deepEqual(r, []);

// Fora da hora (com 10 min de folga) não liga
r = ligarPorHorario([h('G', '2026-12-10T13:00:00-03:00')], [lead('tarde', '2026-12-10T17:20:00Z')]);
assert.deepEqual(r, []);

// Descartado pelo admin para esse anúncio: não volta a sugerir
r = ligarPorHorario([h('G', '2026-12-10T13:00:00-03:00')], [lead('x', '2026-12-10T16:05:00Z', { ad_descartados: ['G'] })]);
assert.deepEqual(r, []);

// 1 conversa e 2 candidatos: fica o que está dentro da hora
r = ligarPorHorario([h('G', '2026-12-10T13:00:00-03:00')], [lead('borda', '2026-12-10T15:55:00Z'), lead('dentro', '2026-12-10T16:40:00Z')]);
assert.deepEqual(r, [{ leadId: 'dentro', adId: 'G' }]);

// Um lead nunca é usado duas vezes
r = ligarPorHorario([h('A', '2026-12-10T13:00:00-03:00'), h('B', '2026-12-10T13:00:00-03:00')], [lead('u', '2026-12-10T16:10:00Z')]);
assert.equal(r.length, 1);

console.log('✅ ligação provável pelo horário: ok');
