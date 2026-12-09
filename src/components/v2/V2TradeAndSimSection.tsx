'use client';

import { useState } from 'react';
import { Calculator, CheckCircle2, RefreshCw, ShieldCheck } from 'lucide-react';
import { useLeadCapture } from '@/components/lead/LeadCaptureProvider';
import { WhatsappIcon } from '@/components/WhatsappIcon';
import { CAMPAIGN_COPY } from '@/lib/campaign';
import {
  buildQuickSimulatorMessage,
  buildTradeInWhatsappMessage,
  FEIRAO_CONFIG,
} from '@/lib/config';

type FormaSim = 'financiamento' | 'avista';

const FAIXAS_ENTRADA = [
  'Sem entrada (100% financiado)',
  'Até R$ 15 mil de entrada',
  'Entre R$ 15 mil e R$ 30 mil',
  'Acima de R$ 30 mil ou usado',
];

const FAIXAS_AVISTA = [
  'Até R$ 60 mil',
  'De R$ 60 mil a R$ 90 mil',
  'De R$ 90 mil a R$ 130 mil',
  'Acima de R$ 130 mil',
];

export function V2TradeAndSimSection() {
  const { abrirCaptura } = useLeadCapture();

  // Estado Simulador Rápido
  const [forma, setForma] = useState<FormaSim>('financiamento');
  const [faixa, setFaixa] = useState(FAIXAS_ENTRADA[1]);

  // Estado Avaliação de Troca
  const [modelo, setModelo] = useState('');
  const [ano, setAno] = useState('');
  const [km, setKm] = useState('');
  const [erroTroca, setErroTroca] = useState('');

  const opcoesFaixa = forma === 'financiamento' ? FAIXAS_ENTRADA : FAIXAS_AVISTA;

  function handleFormaChange(next: FormaSim) {
    setForma(next);
    setFaixa(next === 'financiamento' ? FAIXAS_ENTRADA[1] : FAIXAS_AVISTA[1]);
  }

  function handleSimularSubmit(e: React.FormEvent) {
    e.preventDefault();
    abrirCaptura({
      titulo: forma === 'financiamento' ? 'Simular Financiamento' : 'Ver Opções à Vista',
      descricao:
        'Informe seu nome e WhatsApp para receber a simulação real com as taxas do C6 Bank e Viacredi.',
      cta: 'Receber simulação no WhatsApp',
      message: buildQuickSimulatorMessage({ forma, faixa }),
      tipo: 'simulacao',
      ref: 'AV3-SIM',
      loja_sigla: null,
      origem: 'simulador',
      customEvent: 'acelerav3_simulacao',
    });
  }

  function handleTrocaSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErroTroca('');
    if (modelo.trim().length < 2) {
      setErroTroca('Informe o modelo do seu veículo (ex: Onix LT 1.0).');
      return;
    }
    if (!/^(19|20)\d{2}$/.test(ano.trim())) {
      setErroTroca('Informe o ano com 4 dígitos (ex: 2020).');
      return;
    }
    if (!km.trim()) {
      setErroTroca('Informe a quilometragem aproximada.');
      return;
    }

    const baseMsg = buildTradeInWhatsappMessage({
      modelo: modelo.trim(),
      ano: ano.trim(),
    });
    const fullMsg = `${baseMsg} Quilometragem aproximada: ${km.trim()} km.`;

    abrirCaptura({
      titulo: 'Avaliar seu Usado na Troca',
      descricao:
        'Enviamos sua avaliação para as 4 lojas do feirão para encontrar a melhor proposta no seu carro.',
      cta: 'Receber avaliação no WhatsApp',
      message: fullMsg,
      tipo: 'troca',
      ref: 'AV3-TROCA',
      loja_sigla: null,
      origem: 'troca',
      customEvent: 'acelerav3_troca',
    });
  }

  return (
    <section id="simulador" className="scroll-mt-20 bg-[#f4f6f8] py-20 sm:py-24">
      <div className="mx-auto max-w-[1380px] px-4 sm:px-8 lg:px-10">
        <div className="mb-12 max-w-2xl">
          <p className="v2-font-mono text-[10px] font-semibold uppercase tracking-[0.26em] text-[#f97316]">
            Crédito &amp; Troca na Hora
          </p>
          <h2 className="v2-font-display mt-1.5 text-4xl font-bold uppercase leading-[0.96] text-[#090b0e] sm:text-5xl">
            SIMULE ANTES DE SAIR DE CASA.
          </h2>
          <p className="mt-2.5 text-sm leading-relaxed text-[#5b6472]">
            Sem fila e sem surpresa: descubra sua parcela estimada ou o valor do seu carro na troca direto pelo WhatsApp oficial do feirão.
          </p>
        </div>

        <div className="grid gap-8 lg:grid-cols-12">
          {/* COLUNA 1: SIMULADOR DE CRÉDITO (DARK PETRÓLEO) */}
          <form
            onSubmit={handleSimularSubmit}
            className="flex flex-col justify-between bg-[#051f29] p-7 text-white sm:p-10 lg:col-span-6"
          >
            <div>
              <div className="flex items-center justify-between gap-3">
                <span className="v2-font-mono inline-flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.22em] text-[#f97316]">
                  <Calculator className="h-4 w-4" />
                  01 • Financiamento ou À Vista
                </span>
                <span className="v2-font-mono text-[10px] uppercase tracking-[0.16em] text-white/50">
                  2 cliques
                </span>
              </div>

              <h3 className="v2-font-display mt-3 text-3xl font-bold uppercase leading-none sm:text-4xl">
                CONSULTE SUA PARCELA REAL
              </h3>
              <p className="mt-2 text-xs leading-relaxed text-white/70 sm:text-sm">
                Taxas especiais de feirão pelo <strong>C6 Bank</strong> e{' '}
                <strong>Viacredi Alto Vale</strong>, com a 1ª parcela só depois do Carnaval.
              </p>

              {/* Seletor de forma */}
              <div className="mt-6 grid grid-cols-2 gap-2">
                {(
                  [
                    { id: 'financiamento', label: 'Financiar' },
                    { id: 'avista', label: 'Comprar à vista' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => handleFormaChange(opt.id)}
                    className={`v2-font-mono py-3 text-[11px] font-bold uppercase tracking-[0.16em] transition ${
                      forma === opt.id
                        ? 'bg-[#f97316] text-white'
                        : 'border border-white/15 bg-white/5 text-white/70 hover:text-white'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              {/* Faixas */}
              <div className="mt-6">
                <p className="v2-font-mono text-[10px] uppercase tracking-[0.2em] text-white/55">
                  {forma === 'financiamento'
                    ? 'Quanto pretende dar de entrada?'
                    : 'Qual faixa de valor você busca?'}
                </p>
                <div className="mt-3 grid gap-2 sm:grid-cols-2">
                  {opcoesFaixa.map((item) => {
                    const active = faixa === item;
                    return (
                      <button
                        key={item}
                        type="button"
                        onClick={() => setFaixa(item)}
                        className={`flex items-center gap-2 border px-3.5 py-3 text-left text-xs font-medium transition ${
                          active
                            ? 'border-[#f97316] bg-[#f97316]/15 text-white'
                            : 'border-white/10 bg-white/[0.03] text-white/75 hover:border-white/30'
                        }`}
                      >
                        <CheckCircle2
                          className={`h-4 w-4 shrink-0 ${
                            active ? 'text-[#f97316]' : 'text-white/25'
                          }`}
                        />
                        <span>{item}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="mt-8 border-t border-white/10 pt-6">
              <div className="mb-5 flex flex-wrap items-center gap-2.5">
                {FEIRAO_CONFIG.bancosParceiros.map((banco) => (
                  <div
                    key={banco.id}
                    className="flex h-10 items-center justify-center rounded px-3"
                    style={{ backgroundColor: banco.bgColor }}
                  >
                    <img
                      src={banco.logoPath}
                      alt={banco.nome}
                      className="max-h-6 w-auto object-contain"
                    />
                  </div>
                ))}
              </div>

              <button
                type="submit"
                className="v2-btn-chamfer flex w-full items-center justify-center gap-2 bg-[#f97316] px-7 py-4 text-xs font-bold text-white hover:bg-[#ea580c]"
              >
                <WhatsappIcon className="h-4 w-4" />
                Ver simulação real no WhatsApp
              </button>

              <p className="mt-3 flex items-start gap-1.5 text-[11px] leading-relaxed text-white/45">
                <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#f97316]" />
                <span>{CAMPAIGN_COPY.legal}</span>
              </p>
            </div>
          </form>

          {/* COLUNA 2: AVALIAÇÃO DO USADO NA TROCA (STUDIO WHITE) */}
          <form
            id="troca"
            onSubmit={handleTrocaSubmit}
            className="scroll-mt-24 flex flex-col justify-between border border-[#090b0e]/10 bg-white p-7 sm:p-10 lg:col-span-6"
          >
            <div>
              <div className="flex items-center justify-between gap-3">
                <span className="v2-font-mono inline-flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.22em] text-[#f97316]">
                  <RefreshCw className="h-4 w-4" />
                  02 • Seu Carro como Entrada
                </span>
                <span className="v2-font-mono text-[10px] uppercase tracking-[0.16em] text-[#5b6472]">
                  Avaliação rápida
                </span>
              </div>

              <h3 className="v2-font-display mt-3 text-3xl font-bold uppercase leading-none text-[#090b0e] sm:text-4xl">
                AVALIE SEU USADO NA TROCA
              </h3>
              <p className="mt-2 text-xs leading-relaxed text-[#5b6472] sm:text-sm">
                Use seu carro atual como entrada ou troco na troca. Avaliamos pelas 4 lojas para você não perder dinheiro na negociação.
              </p>

              <div className="mt-7 space-y-5">
                <div>
                  <label className="v2-font-mono block text-[10px] uppercase tracking-[0.2em] text-[#5b6472]">
                    Modelo e versão do seu carro *
                  </label>
                  <input
                    type="text"
                    value={modelo}
                    onChange={(e) => setModelo(e.target.value)}
                    placeholder="Ex: Onix LT 1.0, HB20 Comfort, Tracker..."
                    className="mt-2 w-full border-b border-[#090b0e]/20 bg-transparent pb-2.5 text-sm font-medium text-[#090b0e] placeholder:text-[#5b6472]/60 focus:border-[#f97316] focus:outline-none"
                  />
                </div>

                <div className="grid gap-5 sm:grid-cols-2">
                  <div>
                    <label className="v2-font-mono block text-[10px] uppercase tracking-[0.2em] text-[#5b6472]">
                      Ano *
                    </label>
                    <input
                      type="text"
                      inputMode="numeric"
                      maxLength={4}
                      value={ano}
                      onChange={(e) => setAno(e.target.value.replace(/\D/g, '').slice(0, 4))}
                      placeholder="Ex: 2020"
                      className="mt-2 w-full border-b border-[#090b0e]/20 bg-transparent pb-2.5 text-sm font-medium text-[#090b0e] placeholder:text-[#5b6472]/60 focus:border-[#f97316] focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="v2-font-mono block text-[10px] uppercase tracking-[0.2em] text-[#5b6472]">
                      KM aproximada *
                    </label>
                    <input
                      type="text"
                      inputMode="numeric"
                      value={km}
                      onChange={(e) => setKm(e.target.value.replace(/[^\d.]/g, ''))}
                      placeholder="Ex: 65.000"
                      className="mt-2 w-full border-b border-[#090b0e]/20 bg-transparent pb-2.5 text-sm font-medium text-[#090b0e] placeholder:text-[#5b6472]/60 focus:border-[#f97316] focus:outline-none"
                    />
                  </div>
                </div>
              </div>

              {erroTroca && (
                <p className="mt-4 text-xs font-semibold text-red-600" role="alert">
                  {erroTroca}
                </p>
              )}
            </div>

            <div className="mt-8 border-t border-[#090b0e]/10 pt-6">
              <button
                type="submit"
                className="v2-btn-chamfer flex w-full items-center justify-center gap-2 bg-[#051f29] px-7 py-4 text-xs font-bold text-white hover:bg-[#f97316]"
              >
                <WhatsappIcon className="h-4 w-4" />
                Avaliar meu carro no WhatsApp
              </button>
              <p className="mt-3 text-center text-[11px] text-[#5b6472]">
                Avaliação sujeita à vistoria presencial no feirão em Rio do Sul.
              </p>
            </div>
          </form>
        </div>
      </div>
    </section>
  );
}
