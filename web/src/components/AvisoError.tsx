export function AvisoError({
  mensaje,
  alCerrar,
}: {
  mensaje: string | null;
  alCerrar: () => void;
}) {
  if (mensaje === null) return null;
  return (
    <div className="aviso-error" role="alert">
      <span>{mensaje}</span>
      <button className="boton-cerrar" type="button" onClick={alCerrar} aria-label="Cerrar aviso">
        Cerrar
      </button>
    </div>
  );
}
