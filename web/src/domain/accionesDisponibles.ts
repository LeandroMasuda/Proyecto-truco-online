import type { AccionCliente } from '../../../src/servidor.ts';
import type { VistaJugador } from '../../../src/partida.ts';

function puedeCantarEnvido(vista: VistaJugador): boolean {
  if (vista.envidoCerrado || vista.historialBazas.length !== 1) return false;
  if (vista.envidoPendiente !== null) return vista.envidoPendiente.debeResponder === vista.jugador;
  if (vista.historialBazas[0].cartas[vista.jugador] !== null) return false;
  if (vista.trucoPendiente !== null) return vista.trucoPendiente.debeResponder === vista.jugador;
  return vista.fase === 'jugando-baza' && vista.turno === vista.jugador;
}

function cantosEnvidoDisponibles(vista: VistaJugador): AccionCliente[] {
  if (!puedeCantarEnvido(vista)) return [];
  const cantos = vista.envidoPendiente?.cantos ?? [];
  if (cantos.includes('falta-envido')) return [];

  const disponibles: AccionCliente[] = [];
  if (!cantos.includes('real-envido') && cantos.filter((canto) => canto === 'envido').length < 2) {
    disponibles.push({ tipo: 'cantar-envido', canto: 'envido' });
  }
  if (!cantos.includes('real-envido')) {
    disponibles.push({ tipo: 'cantar-envido', canto: 'real-envido' });
  }
  disponibles.push({ tipo: 'cantar-envido', canto: 'falta-envido' });
  return disponibles;
}

export function accionesDisponibles(vista: VistaJugador): AccionCliente[] {
  if (vista.fase === 'entre-rondas' || vista.fase === 'partida-terminada') return [];

  const envidoPendiente = vista.envidoPendiente;
  const trucoPendiente = vista.trucoPendiente;
  const jugador = vista.jugador;

  if (envidoPendiente !== null) {
    if (envidoPendiente.debeResponder !== jugador) return [];
    return [
      { tipo: 'responder-envido', acepta: true },
      { tipo: 'responder-envido', acepta: false },
      ...cantosEnvidoDisponibles(vista),
      { tipo: 'irse-al-mazo' },
    ];
  }

  if (trucoPendiente !== null) {
    if (trucoPendiente.debeResponder !== jugador) return [];
    const subir: AccionCliente[] = trucoPendiente.nivelPropuesto === 2
      ? [{ tipo: 'cantar-truco', canto: 'retruco' }]
      : trucoPendiente.nivelPropuesto === 3
        ? [{ tipo: 'cantar-truco', canto: 'vale-cuatro' }]
        : [];
    return [
      ...cantosEnvidoDisponibles(vista),
      { tipo: 'responder-truco', acepta: true },
      { tipo: 'responder-truco', acepta: false },
      ...subir,
      { tipo: 'irse-al-mazo' },
    ];
  }

  if (vista.fase !== 'jugando-baza' || vista.turno !== jugador) return [];

  const jugadas: AccionCliente[] = vista.cartasPropiasSinJugar.map(
    (carta): AccionCliente => ({ tipo: 'jugar-carta', carta }),
  );
  const acciones: AccionCliente[] = [...cantosEnvidoDisponibles(vista), ...jugadas];
  if (vista.nivelTrucoAceptado === 1) {
    acciones.push({ tipo: 'cantar-truco', canto: 'truco' });
  } else if (vista.quienPuedeSubirTruco === jugador && vista.nivelTrucoAceptado === 2) {
    acciones.push({ tipo: 'cantar-truco', canto: 'retruco' });
  } else if (vista.quienPuedeSubirTruco === jugador && vista.nivelTrucoAceptado === 3) {
    acciones.push({ tipo: 'cantar-truco', canto: 'vale-cuatro' });
  }
  acciones.push({ tipo: 'irse-al-mazo' });
  return acciones;
}
