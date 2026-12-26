import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Carta, Numero, Palo } from '../src/cartas.ts';
import {
  aplicarAccion,
  crearPartida,
  verPartida,
  type Accion,
  type EstadoPartida,
} from '../src/partida.ts';
import type { Jugador } from '../src/reglas.ts';

const c = (numero: Numero, palo: Palo): Carta => ({ numero, palo });
const mano0 = [c(1, 'espada'), c(7, 'oro'), c(6, 'oro')];
const mano1 = [c(1, 'basto'), c(7, 'espada'), c(5, 'copa')];

function nueva(
  objetivo: 15 | 30 = 15,
  mano: Jugador = 0,
  manos: [Carta[], Carta[]] = [mano0, mano1],
): EstadoPartida {
  return crearPartida(objetivo, manos, mano);
}

function actuar(estado: EstadoPartida, accion: Accion): EstadoPartida {
  return aplicarAccion(estado, accion);
}

function cantoEnvido(estado: EstadoPartida, jugador: Jugador, canto: 'envido' | 'real-envido' | 'falta-envido') {
  return actuar(estado, { tipo: 'cantar-envido', jugador, canto });
}

function responderEnvido(estado: EstadoPartida, jugador: Jugador, acepta: boolean) {
  return actuar(estado, { tipo: 'responder-envido', jugador, acepta });
}

function jugar(estado: EstadoPartida, jugador: Jugador, carta: Carta) {
  return actuar(estado, { tipo: 'jugar-carta', jugador, carta });
}

function conTantos(estado: EstadoPartida, tantos: [number, number]): EstadoPartida {
  return { ...estado, tantos };
}

test('el segundo jugador puede cantar envido después de la carta del mano', () => {
  let estado = jugar(nueva(), 0, mano0[0]);
  estado = cantoEnvido(estado, 1, 'envido');
  assert.equal(estado.fase, 'esperando-envido');
  assert.equal(responderEnvido(estado, 0, true).envidoCerrado, true);
});

test('el envido interrumpe un truco pendiente y luego vuelve a pedir respuesta al mismo jugador', () => {
  let estado = actuar(nueva(), { tipo: 'cantar-truco', jugador: 0, canto: 'truco' });
  estado = cantoEnvido(estado, 1, 'envido');
  assert.equal(estado.trucoPendiente?.debeResponder, 1);
  estado = responderEnvido(estado, 0, true);
  assert.equal(estado.fase, 'esperando-truco');
  assert.equal(estado.trucoPendiente?.debeResponder, 1);
  assert.equal(estado.envidoCerrado, true);
  estado = actuar(estado, { tipo: 'responder-truco', jugador: 1, acepta: true });
  assert.equal(estado.nivelTrucoAceptado, 2);
  assert.equal(estado.quienPuedeSubirTruco, 1);
  assert.equal(estado.fase, 'jugando-baza');
});

test('conserva las tres cartas originales y el historial de cartas jugadas por baza', () => {
  let estado = jugar(nueva(), 0, mano0[0]);
  estado = jugar(estado, 1, mano1[0]);
  assert.deepEqual(estado.manosOriginales[0], mano0);
  assert.deepEqual(estado.cartasRestantes[0], mano0.slice(1));
  assert.deepEqual(estado.historialBazas[0].cartas, [mano0[0], mano1[0]]);
  assert.equal(estado.historialBazas[0].resultado, 0);
});

test('VistaJugador incluye sus cartas, el conteo del rival y no expone sus cartas sin jugar', () => {
  const estado = jugar(nueva(), 0, mano0[0]);
  const vista = verPartida(estado, 0);
  assert.deepEqual(vista.cartasOriginalesPropias, mano0);
  assert.deepEqual(vista.cartasPropiasSinJugar, mano0.slice(1));
  assert.equal(vista.cartasRivalSinJugar, 3);
  assert.equal('manosOriginales' in vista, false);
  assert.equal('cartasRestantes' in vista, false);
  assert.equal(JSON.stringify(vista).includes(JSON.stringify(mano1[1])), false);
  assert.deepEqual(vista.historialBazas[0].cartas, [mano0[0], null]);
});

test('no querer envido paga lo acumulado antes del último canto y 1 si era el primero', () => {
  let estado = cantoEnvido(nueva(), 0, 'envido');
  estado = responderEnvido(estado, 1, false);
  assert.deepEqual(estado.tantos, [1, 0]);
  assert.deepEqual(estado.resultadoEnvido, {
    tipo: 'no-querido',
    ganador: 0,
    puntos: 1,
  });

  estado = cantoEnvido(nueva(), 0, 'envido');
  estado = cantoEnvido(estado, 1, 'envido');
  estado = cantoEnvido(estado, 0, 'real-envido');
  estado = responderEnvido(estado, 1, false);
  assert.deepEqual(estado.tantos, [4, 0]);
  assert.deepEqual(estado.resultadoEnvido, {
    tipo: 'no-querido',
    ganador: 0,
    puntos: 4,
  });
});

test('quien ya jugó puede subir un envido que le cantaron', () => {
  let estado = jugar(nueva(), 0, mano0[0]);
  estado = cantoEnvido(estado, 1, 'envido');
  estado = cantoEnvido(estado, 0, 'real-envido');
  assert.deepEqual(estado.envidoPendiente?.cantos, ['envido', 'real-envido']);
  assert.equal(estado.envidoPendiente?.debeResponder, 1);
});

test('no se puede cantar envido después de real envido', () => {
  let estado = cantoEnvido(nueva(), 0, 'envido');
  estado = cantoEnvido(estado, 1, 'real-envido');
  assert.throws(
    () => cantoEnvido(estado, 0, 'envido'),
    /después de real envido/i,
  );
});

test('envido más real envido aceptados suman 5 puntos', () => {
  let estado = cantoEnvido(nueva(), 0, 'envido');
  estado = cantoEnvido(estado, 1, 'real-envido');
  estado = responderEnvido(estado, 0, true);
  assert.deepEqual(estado.tantos, [5, 0]);
});

test('falta envido querida suma solo lo que falta para llegar al objetivo', () => {
  let estado = conTantos(nueva(15), [10, 8]);
  estado = cantoEnvido(estado, 0, 'envido');
  estado = cantoEnvido(estado, 1, 'real-envido');
  estado = cantoEnvido(estado, 0, 'falta-envido');
  estado = responderEnvido(estado, 1, true);
  assert.deepEqual(estado.tantos, [15, 8]);
  assert.equal(estado.ganadorPartida, 0);
});

test('guarda y muestra el resultado querido sin revelar las cartas del rival', () => {
  let estado = cantoEnvido(nueva(), 0, 'envido');
  estado = responderEnvido(estado, 1, true);

  const esperado = {
    tipo: 'querido',
    ganador: 0,
    tantosGanador: 33,
    puntos: 2,
  };
  assert.deepEqual(estado.resultadoEnvido, esperado);

  const vistaRival = verPartida(estado, 1);
  assert.deepEqual(vistaRival.resultadoEnvido, esperado);
  assert.equal('manosOriginales' in vistaRival, false);
  assert.equal('cartasRestantes' in vistaRival, false);
  assert.deepEqual(vistaRival.cartasPropiasSinJugar, mano1);
  assert.equal(JSON.stringify(vistaRival).includes(JSON.stringify(mano0[0])), false);
});

test('valida los límites de las combinaciones y falta envido solo como último canto', () => {
  let estado = cantoEnvido(nueva(), 0, 'envido');
  estado = cantoEnvido(estado, 1, 'envido');
  estado = cantoEnvido(estado, 0, 'real-envido');
  estado = cantoEnvido(estado, 1, 'falta-envido');
  assert.deepEqual(estado.envidoPendiente?.cantos, ['envido', 'envido', 'real-envido', 'falta-envido']);
  assert.throws(() => cantoEnvido(estado, 0, 'envido'), /cerrado|falta envido/i);

  let dosEnvidos = cantoEnvido(nueva(), 0, 'envido');
  dosEnvidos = cantoEnvido(dosEnvidos, 1, 'envido');
  assert.throws(() => cantoEnvido(dosEnvidos, 0, 'envido'), /dos envidos/i);

  const realEnvido = cantoEnvido(nueva(), 0, 'real-envido');
  assert.throws(() => cantoEnvido(realEnvido, 1, 'real-envido'), /un real envido/i);
});

test('subir con retruco acepta el truco pendiente y al no querer paga solo el nivel aceptado', () => {
  let estado = actuar(nueva(), { tipo: 'cantar-truco', jugador: 0, canto: 'truco' });
  estado = actuar(estado, { tipo: 'cantar-truco', jugador: 1, canto: 'retruco' });
  assert.equal(estado.nivelTrucoAceptado, 2);
  assert.equal(estado.trucoPendiente?.nivelPropuesto, 3);
  assert.equal(estado.trucoPendiente?.puntosAlNoQuerer, 2);
  estado = actuar(estado, { tipo: 'responder-truco', jugador: 0, acepta: false });
  assert.deepEqual(estado.tantos, [0, 2]);
  assert.equal(estado.ganadorRonda, 1);
});

test('vale cuatro implica aceptar el retruco; rechazarlo paga 3', () => {
  let estado = actuar(nueva(), { tipo: 'cantar-truco', jugador: 0, canto: 'truco' });
  estado = actuar(estado, { tipo: 'cantar-truco', jugador: 1, canto: 'retruco' });
  estado = actuar(estado, { tipo: 'cantar-truco', jugador: 0, canto: 'vale-cuatro' });
  assert.equal(estado.nivelTrucoAceptado, 3);
  assert.equal(estado.trucoPendiente?.nivelPropuesto, 4);
  estado = actuar(estado, { tipo: 'responder-truco', jugador: 1, acepta: false });
  assert.deepEqual(estado.tantos, [3, 0]);
});

test('solo quien aceptó el canto anterior puede subir el truco', () => {
  let estado = actuar(nueva(), { tipo: 'cantar-truco', jugador: 0, canto: 'truco' });
  estado = actuar(estado, { tipo: 'responder-truco', jugador: 1, acepta: true });
  assert.equal(estado.quienPuedeSubirTruco, 1);
  assert.throws(
    () => actuar(estado, { tipo: 'cantar-truco', jugador: 0, canto: 'retruco' }),
    /Solo quien aceptó/i,
  );
});

test('quien aceptó el truco puede subirlo en su turno posterior', () => {
  const manos: [Carta[], Carta[]] = [
    [c(4, 'copa'), c(3, 'copa'), c(2, 'copa')],
    [c(1, 'espada'), c(7, 'oro'), c(3, 'oro')],
  ];
  let estado = actuar(nueva(15, 0, manos), { tipo: 'cantar-truco', jugador: 0, canto: 'truco' });
  estado = actuar(estado, { tipo: 'responder-truco', jugador: 1, acepta: true });
  estado = jugar(estado, 0, manos[0][0]);
  estado = jugar(estado, 1, manos[1][0]);
  assert.equal(estado.turno, 1);
  estado = actuar(estado, { tipo: 'cantar-truco', jugador: 1, canto: 'retruco' });
  assert.equal(estado.trucoPendiente?.nivelPropuesto, 3);
  assert.equal(estado.trucoPendiente?.puntosAlNoQuerer, 2);
});

test('irse al mazo suma el nivel aceptado, no el canto de truco pendiente', () => {
  let estado = actuar(nueva(), { tipo: 'irse-al-mazo', jugador: 0 });
  assert.deepEqual(estado.tantos, [0, 1]);

  estado = actuar(nueva(), { tipo: 'cantar-truco', jugador: 0, canto: 'truco' });
  estado = actuar(estado, { tipo: 'irse-al-mazo', jugador: 1 });
  assert.deepEqual(estado.tantos, [1, 0]);

  estado = actuar(nueva(), { tipo: 'cantar-truco', jugador: 0, canto: 'truco' });
  estado = actuar(estado, { tipo: 'responder-truco', jugador: 1, acepta: true });
  estado = actuar(estado, { tipo: 'irse-al-mazo', jugador: 0 });
  assert.deepEqual(estado.tantos, [0, 2]);
});

test('irse al mazo con envido pendiente paga su rechazo y el puntaje de ronda', () => {
  let estado = cantoEnvido(nueva(), 0, 'envido');
  estado = actuar(estado, { tipo: 'irse-al-mazo', jugador: 1 });
  assert.deepEqual(estado.tantos, [2, 0]);
  assert.equal(estado.fase, 'entre-rondas');
});

test('falta envido a 15 vale lo que le falta al líder aunque gane quien va perdiendo', () => {
  const manos: [Carta[], Carta[]] = [
    [c(7, 'espada'), c(1, 'copa'), c(3, 'oro')],
    [c(7, 'oro'), c(6, 'oro'), c(2, 'copa')],
  ];
  let estado = conTantos(nueva(15, 0, manos), [10, 8]);
  estado = cantoEnvido(estado, 0, 'falta-envido');
  estado = responderEnvido(estado, 1, true);
  assert.deepEqual(estado.tantos, [10, 13]);
  assert.equal(estado.ganadorPartida, null);
});

test('a 30, falta envido en malas da la partida a quien gana el envido', () => {
  const manos: [Carta[], Carta[]] = [
    [c(7, 'oro'), c(6, 'oro'), c(1, 'espada')],
    [c(5, 'copa'), c(4, 'basto'), c(2, 'oro')],
  ];
  let estado = conTantos(nueva(30, 0, manos), [10, 12]);
  estado = cantoEnvido(estado, 0, 'falta-envido');
  estado = responderEnvido(estado, 1, true);
  assert.deepEqual(estado.tantos, [30, 12]);
  assert.equal(estado.ganadorPartida, 0);
});

test('a 30 fuera de malas, falta envido vale lo que falta al líder', () => {
  let estado = conTantos(nueva(30), [20, 26]);
  estado = cantoEnvido(estado, 0, 'falta-envido');
  estado = responderEnvido(estado, 1, true);
  assert.deepEqual(estado.tantos, [24, 26]);
  assert.equal(estado.ganadorPartida, null);
});

test('un envido empatado lo gana la mano', () => {
  const empatadas: [Carta[], Carta[]] = [
    [c(7, 'oro'), c(6, 'oro'), c(1, 'espada')],
    [c(7, 'copa'), c(6, 'copa'), c(1, 'basto')],
  ];
  let estado = cantoEnvido(nueva(15, 1, empatadas), 1, 'envido');
  estado = responderEnvido(estado, 0, true);
  assert.equal(estado.tantos[1], 2);
  assert.equal(estado.tantos[0], 0);
});

test('el puntaje de ronda termina la partida en cuanto alcanza el objetivo', () => {
  let estado = conTantos(nueva(15), [14, 0]);
  estado = jugar(estado, 0, mano0[0]);
  estado = jugar(estado, 1, mano1[0]);
  estado = jugar(estado, 0, mano0[1]);
  estado = jugar(estado, 1, mano1[2]);
  assert.equal(estado.tantos[0], 15);
  assert.equal(estado.fase, 'partida-terminada');
  assert.equal(estado.ganadorPartida, 0);
});

test('repartir es una acción del sistema entre rondas y alterna la mano', () => {
  let estado = nueva();
  estado = jugar(estado, 0, mano0[0]);
  estado = jugar(estado, 1, mano1[0]);
  estado = jugar(estado, 0, mano0[1]);
  estado = jugar(estado, 1, mano1[2]);
  assert.equal(estado.fase, 'entre-rondas');
  estado = actuar(estado, { tipo: 'repartir', manos: [mano1, mano0] });
  assert.equal(estado.ronda, 2);
  assert.equal(estado.mano, 1);
  assert.equal(estado.turno, 1);
  assert.equal(estado.nivelTrucoAceptado, 1);
  assert.equal(estado.envidoCerrado, false);
});

test('rechaza acciones inválidas con error claro y sin mutar el estado previo', () => {
  const estado = nueva();
  assert.throws(
    () => jugar(estado, 1, mano1[0]),
    /No es el turno/i,
  );
  assert.equal(estado.turno, 0);
  assert.deepEqual(estado.cartasRestantes[0], mano0);
});
