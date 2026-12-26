import type { VistaJugador } from '../../../src/partida.ts';

function Fosforos({ cantidad }: { cantidad: number }) {
  const completos = Math.floor(cantidad / 5);
  const restantes = cantidad % 5;
  return (
    <span className="fosforos" aria-label={`${cantidad} tantos`}>
      {Array.from({ length: completos }, (_, indice) => (
        <span className="grupo-fosforos" key={`cinco-${indice}`} aria-hidden="true">
          <i /><i /><i /><i /><b />
        </span>
      ))}
      {restantes > 0 && (
        <span className="grupo-fosforos grupo-parcial" aria-hidden="true">
          {Array.from({ length: restantes }, (_, indice) => <i key={indice} />)}
        </span>
      )}
    </span>
  );
}

function PuntajeFosforos({ puntos, objetivo }: { puntos: number; objetivo: 15 | 30 }) {
  if (objetivo === 15) return <Fosforos cantidad={puntos} />;
  const malas = Math.min(puntos, 15);
  const buenas = Math.max(puntos - 15, 0);
  return (
    <span className="marcas-por-etapa">
      <span><small>Malas</small><Fosforos cantidad={malas} /></span>
      <span><small>Buenas</small><Fosforos cantidad={buenas} /></span>
    </span>
  );
}

export function Marcador({ vista }: { vista: VistaJugador }) {
  const rival: 0 | 1 = vista.jugador === 0 ? 1 : 0;
  return (
    <section className="marcador panel" aria-label="Puntaje">
      <div className="marcador-jugador">
        <div className="marcador-nombre">
          <span>Vos</span>
          <strong>{vista.tantos[vista.jugador]}</strong>
          {vista.mano === vista.jugador && <small>Mano</small>}
        </div>
        <PuntajeFosforos puntos={vista.tantos[vista.jugador]} objetivo={vista.objetivo} />
      </div>
      <div className="marcador-centro">
        <span>Ronda {vista.ronda}</span>
        <strong>A {vista.objetivo}</strong>
      </div>
      <div className="marcador-jugador">
        <div className="marcador-nombre">
          <span>Rival</span>
          <strong>{vista.tantos[rival]}</strong>
          {vista.mano === rival && <small>Mano</small>}
        </div>
        <PuntajeFosforos puntos={vista.tantos[rival]} objetivo={vista.objetivo} />
      </div>
    </section>
  );
}
