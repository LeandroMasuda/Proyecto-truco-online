import { useEffect, useRef, useState } from 'react';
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
  const [cartaAnimada, setCartaAnimada] = useState<string | null>(null);
  const temporizadorAnimacion = useRef<number | null>(null);
  useEffect(() => () => {
    if (temporizadorAnimacion.current !== null) window.clearTimeout(temporizadorAnimacion.current);
  }, []);
  const jugables = acciones.filter(
    (accion): accion is Extract<AccionCliente, { tipo: 'jugar-carta' }> => accion.tipo === 'jugar-carta',
  );
  return (
    <section className="panel panel-mano">
      <div className="titulo-panel">
        <h2>Tu mano</h2>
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
              className={`boton-carta${cartaAnimada === `${carta.numero}-${carta.palo}` ? ' carta-jugandose' : ''}`}
              key={`${carta.numero}-${carta.palo}`}
              type="button"
              disabled={ocupado}
              aria-label={`Jugar ${carta.numero} de ${carta.palo}`}
              onClick={() => {
                const clave = `${carta.numero}-${carta.palo}`;
                setCartaAnimada(clave);
                if (temporizadorAnimacion.current !== null) window.clearTimeout(temporizadorAnimacion.current);
                temporizadorAnimacion.current = window.setTimeout(
                  () => setCartaAnimada((actual) => actual === clave ? null : actual),
                  170,
                );
                alElegir(accion);
              }}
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
