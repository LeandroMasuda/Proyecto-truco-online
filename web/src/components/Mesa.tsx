import type { Jugador } from '../../../src/reglas.ts';
import type { Baza, VistaJugador } from '../../../src/partida.ts';
import { CartaVisual } from './CartaVisual.tsx';

function nombreJugador(jugador: Jugador, propio: Jugador): string {
  return jugador === propio ? 'Vos' : 'Rival';
}

function resultadoBaza(baza: Baza, propio: Jugador): string {
  if (baza.resultado === undefined) return 'En juego';
  if (baza.resultado === null) return 'Parda';
  return baza.resultado === propio ? 'Ganaste' : 'Ganó rival';
}

export function Mesa({ vista }: { vista: VistaJugador }) {
  const rival: Jugador = vista.jugador === 0 ? 1 : 0;
  const ordenVisual: Jugador[] = [rival, vista.jugador];
  const bazas = [0, 1, 2] as const;
  return (
    <section className="panel-mesa" aria-label="Mesa de juego">
      <div className="lista-bazas" aria-label="Resultado de las tres bazas">
        {bazas.map((indice) => {
          const baza = vista.historialBazas[indice];
          const resultado = baza === undefined ? 'Sin jugar' : resultadoBaza(baza, vista.jugador);
          const enJuego = baza !== undefined && baza.resultado === undefined;
          return (
            <article
              className={`baza${enJuego ? ' baza-en-juego' : ''}`}
              key={`baza-${indice + 1}`}
              aria-label={`Baza ${indice + 1}: ${resultado}`}
            >
              <div className="cartas-baza">
                {ordenVisual.map((jugador) => {
                  const carta = baza?.cartas[jugador] ?? null;
                  return carta === null ? null : (
                    <div
                      className={`carta-jugada ${jugador === vista.jugador ? 'carta-propia' : 'carta-rival'}`}
                      key={jugador}
                      aria-label={nombreJugador(jugador, vista.jugador)}
                    >
                      <CartaVisual carta={carta} compacta />
                    </div>
                  );
                })}
              </div>
              {baza?.resultado !== undefined && (
                <span className="resultado-baza">{resultado}</span>
              )}
            </article>
          );
        })}
      </div>
    </section>
  );
}
