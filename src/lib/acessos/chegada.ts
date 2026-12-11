import { COOKIE, lerToken } from '../auth';
import { EH_ROBO, parseUserAgent, resolverGeo } from './geo';
import { classificarOrigem } from './origem';
import { registrarEvento } from './store';

type Params = Record<string, string | string[] | undefined>;

/**
 * Anota no servidor que um anúncio abriu o site. A telemetria do navegador só conta quem chega a rodar o
 * JavaScript da página; isto conta o pedido em si, para comparar com o número de visitas que a Meta informa.
 * Mesmas exclusões da telemetria: robôs, equipe logada no painel, Do Not Track e ?notrack=1. O IP não é gravado.
 */
export async function registrarChegada(h: Headers, params: Params): Promise<void> {
  try {
    const p = (k: string) => {
      const v = params[k];
      return (typeof v === 'string' ? v.trim().slice(0, 200) : '') || null;
    };
    const ua = h.get('user-agent') || '';
    const sinais = {
      utm_source: p('utm_source'),
      utm_medium: p('utm_medium'),
      utm_campaign: p('utm_campaign'),
      utm_content: p('utm_content'),
      utm_term: p('utm_term'),
      gclid: p('gclid'),
      fbclid: p('fbclid'),
      ttclid: p('ttclid'),
      referrer: h.get('referer')?.slice(0, 300) || null,
    };
    if (!sinais.utm_source && !sinais.fbclid) return; // só quem veio por link marcado
    if (EH_ROBO.test(ua) || p('notrack') === '1' || h.get('dnt') === '1') return;
    if (h.get('rsc') || h.get('next-router-prefetch')) return; // navegação interna, não é chegada
    const token = h.get('cookie')?.match(new RegExp(`(?:^|;\\s*)${COOKIE}=([^;]*)`))?.[1];
    if (token && (await lerToken(decodeURIComponent(token)).catch(() => null))) return;

    const origem = classificarOrigem(sinais);
    const geo = await resolverGeo(h);
    const ap = parseUserAgent(ua);
    const id = `ch_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
    const agora = new Date().toISOString();
    registrarEvento({
      id,
      criado_em: agora,
      atualizado_em: agora,
      visitor_id: id,
      session_id: id,
      canal: origem.canal,
      sub_origem: origem.sub_origem,
      ...sinais,
      campanha_id: p('campaign_id'),
      conjunto_id: p('adset_id'),
      anuncio_id: p('ad_id'),
      acao: 'chegada',
      pagina: '/',
      veiculo_id: p('carro'),
      veiculo_nome: null,
      valor_veiculo: null,
      detalhe: null,
      dispositivo: ap.dispositivo,
      dispositivo_detalhe: ap.dispositivo_detalhe,
      navegador: ap.navegador,
      cidade: geo.cidade,
      uf: geo.uf,
      pais: geo.pais,
      tempo_segundos: 0,
      fotos_vistas: 0,
      abriu_galeria: false,
      scroll_max: 0,
      interacoes: {},
    });
  } catch (e) {
    console.error('[acessos] erro ao registrar chegada:', e instanceof Error ? e.message : e);
  }
}
