import type { Carta } from '../../../src/cartas.ts';

const nombrePalo: Record<Carta['palo'], string> = {
  espada: 'Espada',
  basto: 'Basto',
  oro: 'Oro',
  copa: 'Copa',
};

export function CartaVisual({ carta }: { carta: Carta }) {
  return (
    <span className={`carta carta-${carta.palo}`} aria-label={`${carta.numero} de ${nombrePalo[carta.palo]}`}>
      <strong>{carta.numero}</strong>
      <small>{nombrePalo[carta.palo]}</small>
    </span>
  );
}
