import type { AccionCliente, AvisoRival } from '../../../src/servidor.ts';
import type { VistaJugador } from '../../../src/partida.ts';
import { accionesDisponibles } from '../domain/accionesDisponibles.ts';
import { ActionPanel } from './ActionPanel.tsx';
import { AvisoError } from './AvisoError.tsx';
import { EstadoCantos, ResultadoEnvidoVisible } from './EstadoCantos.tsx';
import { ManoPropia } from './ManoPropia.tsx';
import { Marcador } from './Marcador.tsx';
import { Mesa } from './Mesa.tsx';

function textoAvisoRival(aviso: AvisoRival | null): string {
  if (aviso === null || aviso.tipo === 'conectado') return 'Rival conectado';
  if (aviso.tipo === 'desconectado') return 'El rival se desconectó';
  if (aviso.tipo === 'reconectado') return 'El rival volvió a conectarse';
  return `El rival está listo para la ronda ${aviso.ronda}`;
}

function ResultadoRonda({
  vista,
  listo,
  ocupado,
  marcarListo,
}: {
  vista: VistaJugador;
  listo: boolean;
  ocupado: boolean;
  marcarListo: () => Promise<void>;
}) {
  if (vista.fase !== 'entre-rondas' || vista.ganadorRonda === null) return null;
  return (
    <section className="resultado-ronda" aria-live="polite">
      <div>
        <p className="sobretitulo">RONDA {vista.ronda}</p>
        <h2>{vista.ganadorRonda === vista.jugador ? 'Ganaste la ronda' : 'El rival ganó la ronda'}</h2>
        <p>La próxima ronda empieza automáticamente.</p>
      </div>
      <button
        className="boton-principal"
        type="button"
        disabled={listo || ocupado}
        onClick={() => void marcarListo()}
      >
        {listo ? 'Listo' : 'Estoy listo'}
      </button>
    </section>
  );
}

function FinPartida({ vista }: { vista: VistaJugador }) {
  const gano = vista.ganadorPartida === vista.jugador;
  const rival: 0 | 1 = vista.jugador === 0 ? 1 : 0;
  return (
    <section className="fin-partida" aria-live="polite">
      <span className="marca-icono" aria-hidden="true">T</span>
      <p className="sobretitulo">PARTIDA TERMINADA</p>
      <h1>{gano ? '¡Ganaste!' : 'Ganó el rival'}</h1>
      <p>Partida a {vista.objetivo} puntos</p>
      <ResultadoEnvidoVisible vista={vista} />
      <div className="resultado-final">
        <span>Vos <strong>{vista.tantos[vista.jugador]}</strong></span>
        <span>Rival <strong>{vista.tantos[rival]}</strong></span>
      </div>
      <p className="texto-secundario">Podés cerrar esta pestaña. La sala se limpiará por inactividad.</p>
    </section>
  );
}

export function GameScreen({
  vista,
  codigo,
  conectado,
  ocupado,
  error,
  avisoRival,
  listoEnRonda,
  enviarAccion,
  marcarListo,
  copiarCodigo,
  limpiarError,
  avisoCopiado,
}: {
  vista: VistaJugador;
  codigo: string | null;
  conectado: boolean;
  ocupado: boolean;
  error: string | null;
  avisoRival: AvisoRival | null;
  listoEnRonda: number | null;
  enviarAccion: (accion: AccionCliente) => Promise<void>;
  marcarListo: () => Promise<void>;
  copiarCodigo: () => Promise<void>;
  limpiarError: () => void;
  avisoCopiado: boolean;
}) {
  const acciones = accionesDisponibles(vista);
  const fin = vista.fase === 'partida-terminada';

  return (
    <main className="partida">
      <header className="barra-superior">
        <div className="marca-en-linea" aria-label="Truco online">
          <span className="marca-icono pequeno" aria-hidden="true">T</span>
          <strong>Truco</strong>
        </div>
        <div className="barra-avisos">
          <span className={`estado-chip ${conectado ? 'conectado' : 'desconectado'}`}>
            {conectado ? 'Conectado' : 'Reconectando'}
          </span>
          <span className={`estado-chip ${avisoRival?.tipo === 'desconectado' ? 'desconectado' : ''}`}>
            {textoAvisoRival(avisoRival)}
          </span>
        </div>
        <button className="boton-codigo" type="button" onClick={() => void copiarCodigo()}>
          {avisoCopiado ? 'Código copiado' : `Sala ${codigo ?? ''} · Copiar`}
        </button>
      </header>

      <AvisoError mensaje={error} alCerrar={limpiarError} />

      {fin ? (
        <FinPartida vista={vista} />
      ) : (
        <>
          <Marcador vista={vista} />
          <section className="estado-turno">
            <span className="punto-turno" aria-hidden="true" />
            {vista.fase === 'entre-rondas'
              ? 'Ronda terminada'
              : vista.turno === vista.jugador ? 'Te toca jugar' : 'Turno del rival'}
          </section>
          <EstadoCantos vista={vista} />
          <Mesa vista={vista} />
          <ManoPropia
            vista={vista}
            acciones={acciones}
            ocupado={ocupado}
            alElegir={(accion) => void enviarAccion(accion)}
          />
          <ActionPanel
            vista={vista}
            acciones={acciones}
            ocupado={ocupado}
            alElegir={(accion) => void enviarAccion(accion)}
          />
          {vista.fase === 'entre-rondas' && (
            <ResultadoRonda
              vista={vista}
              listo={listoEnRonda === vista.ronda}
              ocupado={ocupado}
              marcarListo={marcarListo}
            />
          )}
        </>
      )}
    </main>
  );
}
