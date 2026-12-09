'use client';

import { useEffect, useState } from 'react';
import { CheckCircle2, Search } from 'lucide-react';
import { toast } from 'sonner';
import { FEIRAO_CONFIG } from '@/lib/config';
import { lerContatoSalvo, salvarContato, triggerWhatsappLead } from '@/lib/tracking';
import { formatPhoneBr } from './v2-utils';

export function V2ModelNotFoundSection() {
  const [modelo, setModelo] = useState('');
  const [nome, setNome] = useState('');
  const [whatsapp, setWhatsapp] = useState('');
  const [erro, setErro] = useState('');
  const [ok, setOk] = useState(false);

  useEffect(() => {
    const salvo = lerContatoSalvo();
    if (salvo?.nome) setNome(salvo.nome);
    if (salvo?.whatsapp) setWhatsapp(formatPhoneBr(salvo.whatsapp));
  }, []);

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErro('');
    const digits = whatsapp.replace(/\D/g, '');
    if (modelo.trim().length < 2) {
      setErro('Informe o modelo ou a faixa de valor que você procura.');
      return;
    }
    if (nome.trim().length < 2) {
      setErro('Informe seu nome.');
      return;
    }
    if (digits.length < 10) {
      setErro('Informe um WhatsApp válido com DDD.');
      return;
    }

    salvarContato({ nome: nome.trim(), whatsapp: digits });
    const primeiro = nome.trim().split(/\s+/)[0];
    toast.success('Enviando sua busca para as 4 lojas...');

    triggerWhatsappLead({
      message: `Olá! Sou ${primeiro}. Não encontrei no site, mas estou procurando: ${modelo.trim()}. Vocês têm algo assim entrando nas 4 lojas do Acelera V3?`,
      tipo: 'geral',
      ref: 'AV3-V2-BUSCA-MODELO',
      loja_sigla: null,
      origem: 'lojas',
      nome: nome.trim(),
      whatsapp: digits,
      isFormLead: true,
    });

    setOk(true);
  }

  return (
    <section className="relative overflow-hidden bg-[#14171d] py-20 text-white">
      <img
        src={FEIRAO_CONFIG.campaignImage}
        alt=""
        aria-hidden
        className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-20"
      />
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#090b0e] via-[#14171d]/92 to-[#051f29]/85" />

      <div className="relative mx-auto max-w-[1380px] px-4 sm:px-8 lg:px-10">
        <div className="max-w-2xl">
          <p className="v2-font-mono text-[10px] uppercase tracking-[0.28em] text-[#f97316]">
            Busca Sob Encomenda • Pátio Atualizado Todo Dia
          </p>
          <h2 className="v2-font-display mt-2 text-3xl font-bold uppercase leading-[0.98] tracking-wide sm:text-5xl">
            NÃO ACHOU O MODELO EXATO? NÓS BUSCAMOS NAS 4 LOJAS.
          </h2>
          <p className="mt-2.5 text-sm leading-relaxed text-white/70">
            Muitos carros entram em preparação antes de ir para o site. Diga o que procura e te avisamos no WhatsApp assim que bater com o seu perfil.
          </p>
        </div>

        {ok ? (
          <div className="mt-8 inline-flex items-center gap-3 border border-[#f97316]/40 bg-[#f97316]/10 px-5 py-4 text-sm text-white">
            <CheckCircle2 className="h-5 w-5 text-[#f97316]" />
            <span>Pedido enviado! Nossa equipe já está checando o pátio das 4 lojas.</span>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-10">
            <div className="grid gap-6 md:grid-cols-12 md:items-end">
              <div className="md:col-span-4">
                <label className="v2-font-mono block text-[10px] uppercase tracking-[0.2em] text-white/55">
                  Modelo ou faixa de valor *
                </label>
                <input
                  type="text"
                  required
                  value={modelo}
                  onChange={(e) => setModelo(e.target.value)}
                  placeholder="Ex: Corolla 2021 ou SUV até R$ 95 mil"
                  className="mt-2 w-full border-b border-white/25 bg-transparent pb-2.5 text-sm text-white placeholder:text-white/35 focus:border-[#f97316] focus:outline-none"
                />
              </div>

              <div className="md:col-span-3">
                <label className="v2-font-mono block text-[10px] uppercase tracking-[0.2em] text-white/55">
                  Seu nome *
                </label>
                <input
                  type="text"
                  required
                  value={nome}
                  onChange={(e) => setNome(e.target.value)}
                  placeholder="Nome"
                  className="mt-2 w-full border-b border-white/25 bg-transparent pb-2.5 text-sm text-white placeholder:text-white/35 focus:border-[#f97316] focus:outline-none"
                />
              </div>

              <div className="md:col-span-3">
                <label className="v2-font-mono block text-[10px] uppercase tracking-[0.2em] text-white/55">
                  WhatsApp *
                </label>
                <input
                  type="tel"
                  inputMode="tel"
                  required
                  value={whatsapp}
                  onChange={(e) => setWhatsapp(formatPhoneBr(e.target.value))}
                  placeholder="(47) 99999-9999"
                  className="mt-2 w-full border-b border-white/25 bg-transparent pb-2.5 text-sm text-white placeholder:text-white/35 focus:border-[#f97316] focus:outline-none"
                />
              </div>

              <div className="md:col-span-2">
                <button
                  type="submit"
                  className="v2-btn-chamfer flex w-full items-center justify-center gap-2 bg-[#f97316] px-6 py-3.5 text-[11px] font-bold text-white hover:bg-[#ea580c]"
                >
                  <Search className="h-3.5 w-3.5" />
                  Procurar
                </button>
              </div>
            </div>

            {erro && (
              <p className="mt-3 text-xs font-medium text-red-400" role="alert">
                {erro}
              </p>
            )}
          </form>
        )}
      </div>
    </section>
  );
}
