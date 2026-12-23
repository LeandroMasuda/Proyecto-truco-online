import { useState } from 'react';
import { GameScreen } from './components/GameScreen.tsx';
import { LobbyScreen } from './components/LobbyScreen.tsx';
import { SalaEspera } from './components/SalaEspera.tsx';
import { useTruco } from './useTruco.ts';

export function App() {
  const partida = useTruco();
  const [errorLocal, setErrorLocal] = useState<string | null>(null);
  const [copiado, setCopiado] = useState(false);
  const error = errorLocal ?? partida.error;

  async function copiarCodigo(): Promise<void> {
    if (partida.codigo === null) return;
    try {
      await navigator.clipboard.writeText(partida.codigo);
      setCopiado(true);
      window.setTimeout(() => setCopiado(false), 1800);
    } catch {
      setErrorLocal('No se pudo copiar el código. Seleccionalo y copialo manualmente.');
    }
  }

  function limpiarError(): void {
    setErrorLocal(null);
    partida.limpiarError();
  }

  if (partida.vista !== null) {
    return (
      <GameScreen
        vista={partida.vista}
        codigo={partida.codigo}
        conectado={partida.conectado}
        ocupado={partida.ocupado}
        error={error}
        avisoRival={partida.avisoRival}
        listoEnRonda={partida.listoEnRonda}
        enviarAccion={partida.enviarAccion}
        marcarListo={partida.marcarListo}
        copiarCodigo={copiarCodigo}
        limpiarError={limpiarError}
        avisoCopiado={copiado}
      />
    );
  }

  if (partida.token !== null || partida.esperandoRival) {
    return (
      <SalaEspera
        codigo={partida.codigo}
        conectado={partida.conectado}
        error={error}
        alCopiar={() => void copiarCodigo()}
        alCerrarError={limpiarError}
      />
    );
  }

  return (
    <LobbyScreen
      conectado={partida.conectado}
      ocupado={partida.ocupado}
      error={error}
      crearSala={partida.crearSala}
      unirseSala={partida.unirseSala}
      limpiarError={limpiarError}
    />
  );
}
