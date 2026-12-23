import type { AccionCliente } from '../../../src/servidor.ts';
import type { VistaJugador } from '../../../src/partida.ts';
import { CartaVisual } from './CartaVisual.tsx';

export function ManoPropia({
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
  const jugables = acciones.filter(
    (accion): accion is Extract<AccionCliente, { tipo: 'jugar-carta' }> => accion.tipo === 'jugar-carta',
  );
  return (
    <section className="panel panel-mano">
      <div className="titulo-panel">
        <div>
          <p className="sobretitulo">TUS CARTAS</p>
          <h2>Tu mano</h2>
        </div>
        {jugables.length > 0 && <span className="texto-secundario">Elegí una para jugar</span>}
      </div>
      <div className="mano">
        {vista.cartasPropiasSinJugar.map((carta) => {
          const accion = jugables.find(
            (posible) => posible.carta.numero === carta.numero && posible.carta.palo === carta.palo,
          );
          return accion === undefined ? (
            <div className="carta-en-mano" key={`${carta.numero}-${carta.palo}`}>
              <CartaVisual carta={carta} />
            </div>
          ) : (
            <button
              className="boton-carta"
              key={`${carta.numero}-${carta.palo}`}
              type="button"
              disabled={ocupado}
              aria-label={`Jugar ${carta.numero} de ${carta.palo}`}
              onClick={() => alElegir(accion)}
            >
              <CartaVisual carta={carta} />
            </button>
          );
        })}
        {vista.cartasPropiasSinJugar.length === 0 && <p className="texto-secundario">No te quedan cartas.</p>}
      </div>
    </section>
  );
}
