import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Carta } from '../../src/cartas.ts';
import type { VistaJugador } from '../../src/partida.ts';
import { accionesDisponibles } from '../src/domain/accionesDisponibles.ts';

const cartas: Carta[] = [
  { numero: 1, palo: 'espada' },
  { numero: 7, palo: 'oro' },
  { numero: 3, palo: 'copa' },
];

function vista(overrides: Partial<VistaJugador> = {}): VistaJugador {
  return {
    jugador: 0,
    objetivo: 15,
    tantos: [0, 0],
    ronda: 1,
    mano: 0,
    fase: 'jugando-baza',
    turno: 0,
    cartasOriginalesPropias: cartas,
    cartasPropiasSinJugar: cartas,
    cartasRivalSinJugar: 3,
    historialBazas: [{ cartas: [null, null], resultado: undefined }],
    nivelTrucoAceptado: 1,
    quienPuedeSubirTruco: null,
    trucoPendiente: null,
    envidoCerrado: false,
    envidoPendiente: null,
    resultadoEnvido: null,
    ganadorRonda: null,
    ganadorPartida: null,
    ...overrides,
  };
}

function tiene(
  resultado: ReturnType<typeof accionesDisponibles>,
  tipo: string,
  detalle?: string,
): boolean {
  return resultado.some((accion) => {
    if (accion.tipo !== tipo) return false;
    if (detalle === undefined) return true;
    return 'canto' in accion && accion.canto === detalle;
  });
}

test('en turno ofrece cartas, truco, envido y mazo', () => {
  const acciones = accionesDisponibles(vista());
  assert.equal(acciones.filter((accion) => accion.tipo === 'jugar-carta').length, 3);
  assert.equal(tiene(acciones, 'cantar-truco', 'truco'), true);
  assert.equal(tiene(acciones, 'cantar-envido', 'envido'), true);
  assert.equal(tiene(acciones, 'cantar-envido', 'real-envido'), true);
  assert.equal(tiene(acciones, 'cantar-envido', 'falta-envido'), true);
  assert.equal(tiene(acciones, 'irse-al-mazo'), true);
});

test('no ofrece acciones fuera de turno ni durante el fin de partida', () => {
  assert.deepEqual(accionesDisponibles(vista({ turno: 1 })), []);
  assert.deepEqual(accionesDisponibles(vista({ fase: 'entre-rondas' })), []);
  assert.deepEqual(accionesDisponibles(vista({ fase: 'partida-terminada' })), []);
});

test('envido está primero ante un truco pendiente y permite responder o subirlo', () => {
  const acciones = accionesDisponibles(vista({
    jugador: 1,
    turno: 0,
    fase: 'esperando-truco',
    trucoPendiente: {
      nivelPropuesto: 2,
      cantadoPor: 0,
      debeResponder: 1,
      puntosAlNoQuerer: 1,
    },
  }));
  const primerCanto = acciones.findIndex((accion) => accion.tipo === 'cantar-envido');
  const respuestaTruco = acciones.findIndex((accion) => accion.tipo === 'responder-truco');
  assert.ok(primerCanto >= 0 && primerCanto < respuestaTruco);
  assert.equal(tiene(acciones, 'responder-truco'), true);
  assert.equal(tiene(acciones, 'cantar-truco', 'retruco'), true);
  assert.equal(tiene(acciones, 'jugar-carta'), false);
});

test('en envido pendiente muestra quiero/no quiero y solo las subidas que permite la secuencia', () => {
  const acciones = accionesDisponibles(vista({
    jugador: 1,
    turno: 0,
    fase: 'esperando-envido',
    trucoPendiente: {
      nivelPropuesto: 2,
      cantadoPor: 0,
      debeResponder: 0,
      puntosAlNoQuerer: 1,
    },
    envidoPendiente: {
      cantos: ['envido', 'envido'],
      cantadoPor: 0,
      debeResponder: 1,
      puntosAlNoQuerer: 2,
    },
  }));
  assert.equal(acciones.some((accion) => accion.tipo === 'responder-envido' && accion.acepta), true);
  assert.equal(acciones.some((accion) => accion.tipo === 'responder-envido' && !accion.acepta), true);
  assert.equal(tiene(acciones, 'cantar-envido', 'envido'), false);
  assert.equal(tiene(acciones, 'cantar-envido', 'real-envido'), true);
  assert.equal(tiene(acciones, 'cantar-envido', 'falta-envido'), true);
  assert.equal(tiene(acciones, 'responder-truco'), false);
  assert.equal(tiene(acciones, 'irse-al-mazo'), true);
});

test('permite subir el envido pendiente aunque ya se haya jugado una carta propia', () => {
  const acciones = accionesDisponibles(vista({
    jugador: 0,
    turno: 1,
    fase: 'esperando-envido',
    historialBazas: [{ cartas: [cartas[0], null], resultado: undefined }],
    envidoPendiente: {
      cantos: ['envido'],
      cantadoPor: 1,
      debeResponder: 0,
      puntosAlNoQuerer: 1,
    },
  }));
  assert.equal(tiene(acciones, 'cantar-envido', 'real-envido'), true);
  assert.equal(tiene(acciones, 'responder-envido'), true);
});

test('no ofrece envido después de real envido', () => {
  const acciones = accionesDisponibles(vista({
    jugador: 0,
    fase: 'esperando-envido',
    envidoPendiente: {
      cantos: ['real-envido'],
      cantadoPor: 1,
      debeResponder: 0,
      puntosAlNoQuerer: 1,
    },
  }));
  assert.equal(tiene(acciones, 'cantar-envido', 'envido'), false);
  assert.equal(tiene(acciones, 'cantar-envido', 'real-envido'), false);
  assert.equal(tiene(acciones, 'cantar-envido', 'falta-envido'), true);
});

test('falta envido es el último canto y el segundo jugador aún puede cantarlo tras la carta del mano', () => {
  const despuesDeCartaDelMano = vista({
    jugador: 1,
    mano: 0,
    turno: 1,
    historialBazas: [{ cartas: [cartas[0], null], resultado: undefined }],
  });
  const accionesSegundo = accionesDisponibles(despuesDeCartaDelMano);
  assert.equal(tiene(accionesSegundo, 'cantar-envido', 'envido'), true);

  const accionesTrasFalta = accionesDisponibles(vista({
    jugador: 1,
    turno: 1,
    fase: 'esperando-envido',
    envidoPendiente: {
      cantos: ['envido', 'falta-envido'],
      cantadoPor: 0,
      debeResponder: 1,
      puntosAlNoQuerer: 2,
    },
  }));
  assert.equal(accionesTrasFalta.some((accion) => accion.tipo === 'responder-envido'), true);
  assert.equal(tiene(accionesTrasFalta, 'cantar-envido'), false);
});

test('oculta envido después de jugar la propia carta y solo permite la subida correcta del truco', () => {
  const trasJugarPropia = accionesDisponibles(vista({
    jugador: 0,
    turno: 0,
    historialBazas: [{ cartas: [cartas[0], null], resultado: undefined }],
  }));
  assert.equal(tiene(trasJugarPropia, 'cantar-envido'), false);

  const retruco = accionesDisponibles(vista({
    nivelTrucoAceptado: 2,
    quienPuedeSubirTruco: 0,
  }));
  assert.equal(tiene(retruco, 'cantar-truco', 'retruco'), true);
  assert.equal(tiene(retruco, 'cantar-truco', 'truco'), false);

  const valeCuatro = accionesDisponibles(vista({
    nivelTrucoAceptado: 3,
    quienPuedeSubirTruco: 0,
  }));
  assert.equal(tiene(valeCuatro, 'cantar-truco', 'vale-cuatro'), true);
});
