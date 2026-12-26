import type { Carta } from '../../../src/cartas.ts';

const nombrePalo: Record<Carta['palo'], string> = {
  espada: 'Espada',
  basto: 'Basto',
  oro: 'Oro',
  copa: 'Copa',
};

function valorCarta(numero: Carta['numero']): string {
  if (numero === 10) return 'Sota';
  if (numero === 11) return 'Caballo';
  if (numero === 12) return 'Rey';
  return String(numero);
}

export function CartaVisual({ carta, compacta = false }: { carta: Carta; compacta?: boolean }) {
  const nombre = `${valorCarta(carta.numero)} de ${nombrePalo[carta.palo]}`;
  return (
    <span className={`carta${compacta ? ' carta-compacta' : ''}`}>
      <img
        src={`/cartas/${carta.palo}-${carta.numero}.jpg`}
        alt={nombre}
        draggable={false}
        decoding="async"
      />
    </span>
  );
}
