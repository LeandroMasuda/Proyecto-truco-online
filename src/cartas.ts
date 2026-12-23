export const PALOS = ['espada', 'basto', 'oro', 'copa'] as const;
export const NUMEROS = [1, 2, 3, 4, 5, 6, 7, 10, 11, 12] as const;

export type Palo = (typeof PALOS)[number];
export type Numero = (typeof NUMEROS)[number];
export interface Carta { numero: Numero; palo: Palo }

export function crearMazo(): Carta[] {
  return PALOS.flatMap((palo) => NUMEROS.map((numero) => ({ numero, palo })));
}

/** Fisher-Yates. El azar se puede inyectar para tener tests reproducibles. */
export function mezclar<T>(items: readonly T[], azar: () => number = Math.random): T[] {
  const copia = [...items];
  for (let i = copia.length - 1; i > 0; i--) {
    const j = Math.floor(azar() * (i + 1));
    [copia[i], copia[j]] = [copia[j], copia[i]];
  }
  return copia;
}

export function repartir(mazo: readonly Carta[]): [Carta[], Carta[]] {
  return [mazo.slice(0, 3), mazo.slice(3, 6)];
}
