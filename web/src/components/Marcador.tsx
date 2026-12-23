import type { VistaJugador } from '../../../src/partida.ts';

export function Marcador({ vista }: { vista: VistaJugador }) {
  const rival: 0 | 1 = vista.jugador === 0 ? 1 : 0;
  return (
    <section className="marcador panel" aria-label="Puntaje">
      <div className={vista.turno === vista.jugador ? 'marcador-jugador activo' : 'marcador-jugador'}>
        <span>Vos</span>
        <strong>{vista.tantos[vista.jugador]}</strong>
        {vista.mano === vista.jugador && <small>Mano</small>}
      </div>
      <div className="marcador-centro">
        <span>Ronda {vista.ronda}</span>
        <strong>A {vista.objetivo}</strong>
      </div>
      <div className={vista.turno === rival ? 'marcador-jugador activo' : 'marcador-jugador'}>
        <span>Rival</span>
        <strong>{vista.tantos[rival]}</strong>
        {vista.mano === rival && <small>Mano</small>}
      </div>
    </section>
  );
}
