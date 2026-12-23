import type { Carta } from './cartas.ts';

export type Jugador = 0 | 1;
/** null significa parda (empate). */
export type Resultado = Jugador | null;

/** Jerarquía del truco: cuanto más alto, más fuerte. */
export function fuerza({ numero, palo }: Carta): number {
  if (numero === 1 && palo === 'espada') return 14;
  if (numero === 1 && palo === 'basto') return 13;
  if (numero === 7 && palo === 'espada') return 12;
  if (numero === 7 && palo === 'oro') return 11;
  const resto = { 3: 10, 2: 9, 1: 8, 12: 7, 11: 6, 10: 5, 7: 4, 6: 3, 5: 2, 4: 1 };
  return resto[numero];
}

export function compararCartas(a: Carta, b: Carta): Resultado {
  const diferencia = fuerza(a) - fuerza(b);
  if (diferencia === 0) return null;
  return diferencia > 0 ? 0 : 1;
}

/** Devuelve el ganador de la ronda, o undefined si todavía no está definida. */
export function ganadorRonda(bazas: readonly Resultado[], mano: Jugador): Jugador | undefined {
  for (const jugador of [0, 1] as const) {
    if (bazas.filter((b) => b === jugador).length === 2) return jugador;
  }
  const [primera, segunda, tercera] = bazas;
  if (primera === null) {
    if (segunda !== undefined && segunda !== null) return segunda;
    if (tercera !== undefined) return tercera ?? mano;
    return undefined;
  }
  if (segunda === null || tercera === null) return primera;
  return undefined;
}

export function envido(cartas: readonly Carta[]): number {
  const valor = (c: Carta) => (c.numero >= 10 ? 0 : c.numero);
  let mejor = Math.max(...cartas.map(valor));
  cartas.forEach((a, i) => {
    for (const b of cartas.slice(i + 1)) {
      if (a.palo === b.palo) mejor = Math.max(mejor, 20 + valor(a) + valor(b));
    }
  });
  return mejor;
}
