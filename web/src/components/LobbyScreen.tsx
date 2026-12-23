import { useState, type FormEvent } from 'react';
import { AvisoError } from './AvisoError.tsx';

export function LobbyScreen({
  conectado,
  ocupado,
  error,
  crearSala,
  unirseSala,
  limpiarError,
}: {
  conectado: boolean;
  ocupado: boolean;
  error: string | null;
  crearSala: (objetivo: 15 | 30) => Promise<void>;
  unirseSala: (codigo: string) => Promise<void>;
  limpiarError: () => void;
}) {
  const [objetivo, setObjetivo] = useState<15 | 30>(15);
  const [codigo, setCodigo] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  async function enviarUnirse(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    const limpio = codigo.trim().toUpperCase();
    if (!/^[A-HJ-NP-Z2-9]{6}$/.test(limpio)) {
      setFormError('El código debe tener 6 caracteres.');
      return;
    }
    setFormError(null);
    await unirseSala(limpio);
  }

  return (
    <main className="lobby">
      <header className="marca">
        <span className="marca-icono" aria-hidden="true">T</span>
        <div>
          <p className="sobretitulo">PARTIDA ONLINE</p>
          <h1>Truco</h1>
        </div>
      </header>

      <AvisoError mensaje={error ?? formError} alCerrar={() => {
        limpiarError();
        setFormError(null);
      }} />

      <section className="panel lobby-panel">
        <p className="sobretitulo">NUEVA PARTIDA</p>
        <h2>Elegí el puntaje</h2>
        <div className="selector-objetivo" aria-label="Puntaje objetivo">
          {([15, 30] as const).map((puntos) => (
            <button
              key={puntos}
              className={objetivo === puntos ? 'opcion-seleccionada' : 'opcion'}
              type="button"
              aria-pressed={objetivo === puntos}
              onClick={() => setObjetivo(puntos)}
            >
              {puntos} puntos
            </button>
          ))}
        </div>
        <button
          className="boton-principal ancho-completo"
          type="button"
          disabled={!conectado || ocupado}
          onClick={() => void crearSala(objetivo)}
        >
          Crear sala
        </button>

        <div className="separador"><span>O</span></div>

        <form onSubmit={(evento) => void enviarUnirse(evento)}>
          <label htmlFor="codigo-sala">Unite con un código</label>
          <div className="fila-codigo">
            <input
              id="codigo-sala"
              value={codigo}
              onChange={(evento) => setCodigo(evento.target.value.toUpperCase())}
              maxLength={6}
              autoComplete="off"
              placeholder="ABC123"
              aria-describedby="ayuda-codigo"
            />
            <button className="boton-secundario" type="submit" disabled={!conectado || ocupado}>
              Unirme
            </button>
          </div>
          <small id="ayuda-codigo" className="texto-secundario">El código tiene 6 caracteres.</small>
        </form>
        <p className={`estado-conexion ${conectado ? 'conectado' : ''}`}>
          <span aria-hidden="true" />
          {conectado ? 'Conectado al servidor' : 'Conectando al servidor…'}
        </p>
      </section>
      <p className="pie">Una partida entre amigos. Sin vueltas.</p>
    </main>
  );
}
