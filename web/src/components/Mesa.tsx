import type { Jugador } from '../../../src/reglas.ts';
import type { Baza, VistaJugador } from '../../../src/partida.ts';
import { CartaVisual } from './CartaVisual.tsx';

function nombreJugador(jugador: Jugador, propio: Jugador): string {
  return jugador === propio ? 'Vos' : 'Rival';
}

function resultadoBaza(baza: Baza, propio: Jugador): string {
  if (baza.resultado === undefined) return 'En juego';
  if (baza.resultado === null) return 'Parda';
  return `Baza para ${nombreJugador(baza.resultado, propio)}`;
}

export function Mesa({ vista }: { vista: VistaJugador }) {
  const jugadores = [0, 1] as const;
  return (
    <section className="panel panel-mesa">
      <div className="titulo-panel">
        <div>
          <p className="sobretitulo">LA MESA</p>
          <h2>Cartas jugadas</h2>
        </div>
        <span className="contador-cartas">Rival: {vista.cartasRivalSinJugar} sin jugar</span>
      </div>
      <div className="lista-bazas">
        {vista.historialBazas.map((baza, indice) => (
          <article className="baza" key={`baza-${indice + 1}`}>
            <div className="baza-titulo">
              <strong>Baza {indice + 1}</strong>
              <span>{resultadoBaza(baza, vista.jugador)}</span>
            </div>
            <div className="cartas-baza">
              {jugadores.map((jugador) => {
                const carta = baza.cartas[jugador];
                return (
                <div className="carta-jugada" key={jugador}>
                  <small>{nombreJugador(jugador, vista.jugador)}</small>
                  {carta === null
                    ? <span className="carta-vacia">Esperando</span>
                    : <CartaVisual carta={carta} />}
                </div>
                );
              })}
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
