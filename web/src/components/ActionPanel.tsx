import type { AccionCliente } from '../../../src/servidor.ts';
import type { VistaJugador } from '../../../src/partida.ts';

function etiquetaAccion(accion: AccionCliente): string {
  switch (accion.tipo) {
    case 'cantar-truco':
      return accion.canto === 'vale-cuatro'
        ? 'Vale cuatro'
        : accion.canto === 'retruco' ? 'Retruco' : 'Truco';
    case 'cantar-envido':
      return accion.canto === 'real-envido'
        ? 'Real envido'
        : accion.canto === 'falta-envido' ? 'Falta envido' : 'Envido';
    case 'responder-truco':
    case 'responder-envido':
      return accion.acepta ? 'Quiero' : 'No quiero';
    case 'irse-al-mazo':
      return 'Irse al mazo';
    case 'jugar-carta':
      return `Jugar ${accion.carta.numero} de ${accion.carta.palo}`;
  }
}

function claveAccion(accion: AccionCliente, indice: number): string {
  if (accion.tipo === 'jugar-carta') return `${accion.tipo}-${accion.carta.numero}-${accion.carta.palo}`;
  return `${accion.tipo}-${'canto' in accion ? accion.canto : 'acepta' in accion ? accion.acepta : indice}`;
}

function BotonesAccion({
  acciones,
  ocupado,
  alElegir,
}: {
  acciones: AccionCliente[];
  ocupado: boolean;
  alElegir: (accion: AccionCliente) => void;
}) {
  return (
    <>
      {acciones.map((accion, indice) => (
        <button
          key={claveAccion(accion, indice)}
          className={accion.tipo === 'responder-envido' || accion.tipo === 'responder-truco'
            ? 'boton-respuesta'
            : 'boton-secundario'}
          type="button"
          disabled={ocupado}
          onClick={() => alElegir(accion)}
        >
          {etiquetaAccion(accion)}
        </button>
      ))}
    </>
  );
}

export function ActionPanel({
  vista,
  acciones,
  ocupado,
  alElegir,
}: {
  vista: VistaJugador;
  acciones: AccionCliente[];
  ocupado: boolean;
  alElegir: (accion: AccionCliente) => void;
}) {
  const cantosEnvido = acciones.filter((accion) => accion.tipo === 'cantar-envido');
  const respuestasEnvido = acciones.filter((accion) => accion.tipo === 'responder-envido');
  const accionesTruco = acciones.filter(
    (accion) => accion.tipo === 'cantar-truco' || accion.tipo === 'responder-truco',
  );
  const irse = acciones.find((accion) => accion.tipo === 'irse-al-mazo');
  const puedeResponder = respuestasEnvido.length > 0 || accionesTruco.some(
    (accion) => accion.tipo === 'responder-truco',
  );
  const esMiTurno = vista.turno === vista.jugador;
  const puedeElegir = acciones.some((accion) => accion.tipo !== 'jugar-carta');

  return (
    <section className="panel panel-acciones" aria-label="Acciones disponibles">
      <div className="encabezado-acciones">
        <div>
          <p className="sobretitulo">TU JUGADA</p>
          <h2>
            {puedeResponder ? 'Respondé el canto' : puedeElegir && esMiTurno ? 'Elegí una acción' : 'Esperá tu turno'}
          </h2>
        </div>
        {ocupado && <span className="esperando-respuesta">Esperando respuesta…</span>}
      </div>

      {cantosEnvido.length > 0 && (
        <div className="grupo-acciones prioridad-envido">
          <p>Envido</p>
          <BotonesAccion acciones={cantosEnvido} ocupado={ocupado} alElegir={alElegir} />
        </div>
      )}

      {respuestasEnvido.length > 0 && (
        <div className="grupo-acciones">
          <p>Resolver envido</p>
          <BotonesAccion acciones={respuestasEnvido} ocupado={ocupado} alElegir={alElegir} />
        </div>
      )}

      {accionesTruco.length > 0 && (
        <div className="grupo-acciones">
          <p>{vista.trucoPendiente === null ? 'Truco' : 'Responder al truco'}</p>
          <BotonesAccion acciones={accionesTruco} ocupado={ocupado} alElegir={alElegir} />
        </div>
      )}

      {irse !== undefined && (
        <div className="grupo-acciones accion-riesgo">
          <BotonesAccion acciones={[irse]} ocupado={ocupado} alElegir={alElegir} />
        </div>
      )}

      {acciones.filter((accion) => accion.tipo !== 'jugar-carta').length === 0 && (
        <p className="texto-secundario">
          {vista.fase === 'entre-rondas' ? 'La próxima ronda empieza automáticamente.' : 'Esperando al rival.'}
        </p>
      )}
    </section>
  );
}
