'use client';

import { useEffect, useRef } from 'react';

/**
 * Faz o "voltar" do celular fechar a janela aberta em vez de sair do site
 * (dentro do Instagram/Facebook, sair do site é perder a visita).
 */
export function useVoltarFecha(aberto: boolean, fechar: () => void): void {
  const fecharRef = useRef(fechar);
  useEffect(() => {
    fecharRef.current = fechar;
  });

  useEffect(() => {
    if (!aberto) return;
    const anterior = history.scrollRestoration;
    history.scrollRestoration = 'manual'; // ao voltar, a página fica onde estava
    history.pushState(null, '', location.href);
    let voltou = false;
    const aoVoltar = () => {
      voltou = true;
      fecharRef.current();
    };
    window.addEventListener('popstate', aoVoltar);
    return () => {
      window.removeEventListener('popstate', aoVoltar);
      // fechou pelo X ou arrastando: desfaz o passo extra do histórico
      if (!voltou) history.back();
      setTimeout(() => {
        history.scrollRestoration = anterior;
      }, 300);
    };
  }, [aberto]);
}
