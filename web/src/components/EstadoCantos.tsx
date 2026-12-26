import * as React from 'react';
import type { VistaJugador } from '../../../src/partida.ts';

const nombreEnvido: Record<string, string> = {
  envido: 'Envido',
  'real-envido': 'Real envido',
  'falta-envido': 'Falta envido',
};

function nombreNivel(nivel: number): string {
  if (nivel === 2) return 'Truco';
  if (nivel === 3) return 'Retruco';
  if (nivel === 4) return 'Vale cuatro';
  return 'Sin truco cantado';
}

export function ResultadoEnvidoVisible({ vista }: { vista: VistaJugador }) {
  const resultado = vista.resultadoEnvido;
  if (resultado === null) return null;

  const nombreGanador = resultado.ganador === vista.jugador ? 'Vos' : 'El rival';
  const verbo = resultado.ganador === vista.jugador ? 'ganaste' : 'ganó';
  const sumar = resultado.ganador === vista.jugador ? 'sumaste' : 'sumó';
  const puntos = `${resultado.puntos} ${resultado.puntos === 1 ? 'punto' : 'puntos'}`;

  return (
    <p className="resultado-envido" aria-live="polite">
      {resultado.tipo === 'querido'
        ? `${nombreGanador} ${verbo} el envido con ${resultado.tantosGanador} tantos y ${sumar} ${puntos}.`
        : `Envido no querido: ${nombreGanador} ${resultado.ganador === vista.jugador ? 'sumás' : 'suma'} ${puntos}.`}
    </p>
  );
}

export function EstadoCantos({ vista }: { vista: VistaJugador }) {
  const envido = vista.envidoPendiente;
  const truco = vista.trucoPendiente;
  if (envido === null && truco === null) return null;

  return (
    <section className="panel-cantos" aria-live="polite">
      {envido !== null ? (
        <>
          <strong>{envido.cantos.map((canto) => nombreEnvido[canto]).join(' + ')}</strong>
          {truco !== null && (
            <small>El envido está primero; después se retoma {nombreNivel(truco.nivelPropuesto)}.</small>
          )}
        </>
      ) : truco !== null ? (
        <strong>{nombreNivel(truco.nivelPropuesto)}</strong>
      ) : null}
    </section>
  );
}
