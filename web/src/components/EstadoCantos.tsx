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

export function EstadoCantos({ vista }: { vista: VistaJugador }) {
  const envido = vista.envidoPendiente;
  const truco = vista.trucoPendiente;
  return (
    <section className="panel panel-cantos">
      <p className="sobretitulo">CANTOS</p>
      {envido !== null ? (
        <div>
          <h2>Envido pendiente</h2>
          <p>{envido.cantos.map((canto) => nombreEnvido[canto]).join(' + ')}</p>
          <p className="texto-secundario">
            {envido.debeResponder === vista.jugador ? 'Te toca responder.' : 'Esperando respuesta del rival.'}
          </p>
          {truco !== null && (
            <p className="aviso-prioridad">
              El envido está primero. Después se retoma: {nombreNivel(truco.nivelPropuesto)}.
            </p>
          )}
        </div>
      ) : truco !== null ? (
        <div>
          <h2>{nombreNivel(truco.nivelPropuesto)} pendiente</h2>
          <p>
            {truco.debeResponder === vista.jugador ? 'Te toca responder.' : 'Esperando respuesta del rival.'}
          </p>
          <p className="texto-secundario">Nivel aceptado: {vista.nivelTrucoAceptado} punto(s).</p>
        </div>
      ) : (
        <div>
          <h2>{nombreNivel(vista.nivelTrucoAceptado)}</h2>
          <p className="texto-secundario">Apuesta actual: {vista.nivelTrucoAceptado} punto(s).</p>
        </div>
      )}
    </section>
  );
}
