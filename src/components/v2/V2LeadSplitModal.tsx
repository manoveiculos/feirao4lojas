'use client';

import { useEffect, useState } from 'react';
import { CheckCircle2, ShieldCheck, X } from 'lucide-react';
import { toast } from 'sonner';
import { WhatsappIcon } from '@/components/WhatsappIcon';
import {
  buildGeneralWhatsappMessage,
  buildRefCarro,
  buildVehicleWhatsappMessage,
  FEIRAO_CONFIG,
  getSiglaFromCodigo,
  FOTO_EM_BREVE,
  usarFotoEmBreve,
} from '@/lib/config';
import {
  lerContatoSalvo,
  salvarContato,
  triggerWhatsappLead,
  type LeadOrigem,
} from '@/lib/tracking';
import type { Veiculo } from '@/lib/types';
import { formatPhoneBr } from './v2-utils';

export function V2LeadSplitModal({
  open,
  onClose,
  vehicle,
  headline = 'CONFIRMAR DISPONIBILIDADE',
  subtitle = 'Fale direto com a equipe do Acelera V3 no WhatsApp. Consultamos taxa real no C6 Bank e Viacredi sem compromisso.',
  origin = 'card',
  customMessage,
}: {
  open: boolean;
  onClose: () => void;
  vehicle?: Veiculo | null;
  headline?: string;
  subtitle?: string;
  origin?: LeadOrigem;
  customMessage?: string;
}) {
  const [nome, setNome] = useState('');
  const [whatsapp, setWhatsapp] = useState('');
  const [mensagem, setMensagem] = useState('');
  const [erro, setErro] = useState('');
  const [enviado, setEnviado] = useState(false);

  useEffect(() => {
    if (!open) return;
    setErro('');
    setEnviado(false);
    const salvo = lerContatoSalvo();
    if (salvo?.nome && !nome) setNome(salvo.nome);
    if (salvo?.whatsapp && !whatsapp) setWhatsapp(formatPhoneBr(salvo.whatsapp));
    setMensagem(
      customMessage ||
        (vehicle ? buildVehicleWhatsappMessage(vehicle) : buildGeneralWhatsappMessage())
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, vehicle?.codigo, customMessage]);

  if (!open) return null;

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErro('');
    const nomeLimpo = nome.trim();
    const digits = whatsapp.replace(/\D/g, '');
    if (nomeLimpo.length < 2) {
      setErro('Informe seu nome para continuarmos.');
      return;
    }
    if (digits.length < 10) {
      setErro('Informe um WhatsApp válido com DDD.');
      return;
    }

    salvarContato({ nome: nomeLimpo, whatsapp: digits });

    const primeiro = nomeLimpo.split(/\s+/)[0];
    const baseMsg =
      mensagem.trim() ||
      customMessage ||
      (vehicle ? buildVehicleWhatsappMessage(vehicle) : buildGeneralWhatsappMessage());
    const finalMsg = /^Olá!\s*/.test(baseMsg)
      ? baseMsg.replace(/^Olá!\s*/, `Olá! Sou ${primeiro}. `)
      : `Olá! Sou ${primeiro}. ${baseMsg}`;

    toast.success('Abrindo o WhatsApp com sua condição do feirão...');

    triggerWhatsappLead({
      message: finalMsg,
      tipo: vehicle ? 'carro' : 'geral',
      ref: vehicle ? buildRefCarro(vehicle.codigo) : 'AV3-V2-GERAL',
      loja_sigla: vehicle ? getSiglaFromCodigo(vehicle.codigo) : null,
      origem: origin,
      veiculo: vehicle
        ? {
            codigo: vehicle.codigo,
            modelo: vehicle.titulo,
            ano: vehicle.anoTexto,
            preco: vehicle.precoFormatado,
          }
        : undefined,
      nome: nomeLimpo,
      whatsapp: digits,
      isFormLead: true,
    });

    setEnviado(true);
  }

  const heroImg = vehicle ? vehicle.fotoCapa || FOTO_EM_BREVE : FEIRAO_CONFIG.campaignImage;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
    >
      <div
        className="relative grid w-full max-w-[840px] grid-cols-1 bg-[#16191f] text-white shadow-2xl md:grid-cols-12"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Botão X acessível em desktop e mobile */}
        <button
          type="button"
          onClick={onClose}
          aria-label="Fechar janela"
          className="absolute right-0 top-0 z-10 flex h-11 w-11 items-center justify-center bg-[#090b0e] text-[#f97316] transition hover:bg-[#f97316] hover:text-white md:-right-11"
        >
          <X className="h-5 w-5" />
        </button>

        {/* Coluna Esquerda (40%): Foto real do veículo */}
        <div className="relative hidden overflow-hidden bg-[#051f29] md:col-span-5 md:block">
          <img
            src={heroImg}
            onError={usarFotoEmBreve}
            alt={vehicle ? vehicle.titulo : 'Feirão Acelera V3'}
            className="h-full w-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/30 to-black/15" />
          <div className="absolute bottom-6 left-6 right-6">
            <p className="v2-font-mono text-[10px] uppercase tracking-[0.22em] text-[#f97316]">
              {vehicle ? `${vehicle.codigo} • ${vehicle.lojaNome}` : 'Feirão Acelera V3 • 4 Lojas'}
            </p>
            {vehicle ? (
              <>
                <p className="v2-font-display mt-1 text-2xl font-bold uppercase leading-tight text-white">
                  {vehicle.marca} {vehicle.modelo}
                </p>
                <p className="v2-font-display mt-1 text-xl font-bold text-orange-300">
                  {vehicle.precoFormatado}
                </p>
              </>
            ) : (
              <p className="v2-font-display mt-1 text-2xl font-bold uppercase leading-tight text-white">
                1ª parcela só depois do Carnaval
              </p>
            )}
          </div>
        </div>

        {/* Coluna Direita (60%): Formulário de baixíssimo atrito */}
        <div className="relative px-6 py-8 sm:px-10 sm:py-10 md:col-span-7">
          {enviado ? (
            <div className="flex flex-col items-start justify-center py-6">
              <div className="flex h-12 w-12 items-center justify-center bg-[#f97316]/15 text-[#f97316]">
                <CheckCircle2 className="h-6 w-6" />
              </div>
              <p className="v2-font-mono mt-4 text-[10px] uppercase tracking-[0.22em] text-[#f97316]">
                Conversa iniciada
              </p>
              <h3 className="v2-font-display mt-1 text-3xl font-bold uppercase tracking-wide text-white">
                Tudo certo, {nome.trim().split(/\s+/)[0]}!
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-white/70">
                Sua mensagem foi encaminhada para o WhatsApp oficial do Acelera V3. Você pode continuar navegando pelo estoque normalmente.
              </p>
              <div className="mt-6">
                <button
                  type="button"
                  onClick={onClose}
                  className="v2-btn-chamfer bg-[#f97316] px-7 py-3.5 text-[11px] font-bold text-white hover:bg-[#ea580c]"
                >
                  Voltar ao estoque
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-5">
              <div>
                <p className="v2-font-mono text-[10px] uppercase tracking-[0.24em] text-[#f97316]">
                  WhatsApp Oficial • 4 Lojas em Rio do Sul
                </p>
                <h3 className="v2-font-display mt-1 text-3xl font-bold uppercase leading-none tracking-wide text-white sm:text-4xl">
                  {headline}
                </h3>
                <p className="mt-2 text-xs leading-relaxed text-white/70 sm:text-sm">
                  {subtitle}
                </p>
              </div>

              {vehicle && (
                <div className="flex items-center gap-3 border border-white/10 bg-white/5 p-3 md:hidden">
                  <img
                    src={vehicle.fotoCapa || FOTO_EM_BREVE}
                    alt={vehicle.titulo}
                    onError={usarFotoEmBreve}
                    className="h-12 w-16 shrink-0 object-cover"
                  />
                  <div className="min-w-0">
                    <p className="truncate text-xs font-bold uppercase text-white">
                      {vehicle.marca} {vehicle.modelo}
                    </p>
                    <p className="v2-font-mono text-[11px] text-orange-300">
                      {vehicle.precoFormatado} • {vehicle.codigo}
                    </p>
                  </div>
                </div>
              )}

              <div className="space-y-4 pt-1">
                <div>
                  <label className="v2-font-mono block text-[10px] uppercase tracking-[0.2em] text-white/60">
                    Seu nome *
                  </label>
                  <input
                    type="text"
                    required
                    value={nome}
                    onChange={(e) => setNome(e.target.value)}
                    placeholder="Como podemos te chamar?"
                    className="mt-1.5 w-full border-b border-white/25 bg-transparent pb-2.5 text-sm text-white placeholder:text-white/35 focus:border-[#f97316] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="v2-font-mono block text-[10px] uppercase tracking-[0.2em] text-white/60">
                    WhatsApp com DDD *
                  </label>
                  <input
                    type="tel"
                    inputMode="tel"
                    required
                    value={whatsapp}
                    onChange={(e) => setWhatsapp(formatPhoneBr(e.target.value))}
                    placeholder="(47) 99999-9999"
                    className="mt-1.5 w-full border-b border-white/25 bg-transparent pb-2.5 text-sm text-white placeholder:text-white/35 focus:border-[#f97316] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="v2-font-mono block text-[10px] uppercase tracking-[0.2em] text-white/60">
                    Mensagem que vai no WhatsApp
                  </label>
                  <input
                    type="text"
                    value={mensagem}
                    onChange={(e) => setMensagem(e.target.value)}
                    className="mt-1.5 w-full border-b border-white/25 bg-transparent pb-2.5 text-xs text-white/85 placeholder:text-white/35 focus:border-[#f97316] focus:outline-none"
                  />
                </div>
              </div>

              {erro && (
                <p className="text-xs font-medium text-red-400" role="alert">
                  {erro}
                </p>
              )}

              <div className="pt-2">
                <button
                  type="submit"
                  className="v2-btn-chamfer flex w-full items-center justify-center gap-2.5 bg-[#f97316] px-7 py-4 text-xs font-bold text-white hover:bg-[#ea580c]"
                >
                  <WhatsappIcon className="h-4 w-4" />
                  Abrir conversa no WhatsApp
                </button>
                <p className="mt-3 flex items-center justify-center gap-1.5 text-[11px] text-white/50">
                  <ShieldCheck className="h-3.5 w-3.5 text-[#f97316]" />
                  Sem spam e sem compromisso • Atendimento direto do Feirão
                </p>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
