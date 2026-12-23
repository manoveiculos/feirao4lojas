/** Relógio simulado para os testes: o tempo anda normalmente, mas a partir da data escolhida. */
const Real = Date;
let desvio = 0;

export function irPara(iso: string): void {
  desvio = Real.parse(iso) - Real.now();
}

globalThis.Date = new Proxy(Real, {
  construct: (alvo, args) => (args.length ? Reflect.construct(alvo, args) : new alvo(alvo.now() + desvio)),
  get: (alvo, p) => (p === 'now' ? () => alvo.now() + desvio : Reflect.get(alvo, p)),
}) as DateConstructor;

irPara('2026-12-16T14:00:00-03:00');
