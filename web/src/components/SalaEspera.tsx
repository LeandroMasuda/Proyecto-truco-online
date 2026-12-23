import { AvisoError } from './AvisoError.tsx';

export function SalaEspera({
  codigo,
  conectado,
  error,
  alCopiar,
  alCerrarError,
}: {
  codigo: string | null;
  conectado: boolean;
  error: string | null;
  alCopiar: () => void;
  alCerrarError: () => void;
}) {
  return (
    <main className="pantalla-espera">
      <AvisoError mensaje={error} alCerrar={alCerrarError} />
      <section className="panel tarjeta-espera">
        <span className="marca-icono" aria-hidden="true">T</span>
        <p className="sobretitulo">SALA CREADA</p>
        <h1>Esperando al rival</h1>
        <p>Compartí este código para que se una a la partida.</p>
        <div className="codigo-grande" aria-label={`Código de sala ${codigo ?? ''}`}>
          {codigo ?? '------'}
        </div>
        <button className="boton-principal" type="button" disabled={codigo === null} onClick={alCopiar}>
          Copiar código
        </button>
        <p className={`estado-conexion ${conectado ? 'conectado' : ''}`}>
          <span aria-hidden="true" />
          {conectado ? 'La sala está abierta' : 'Reconectando…'}
        </p>
      </section>
    </main>
  );
}
