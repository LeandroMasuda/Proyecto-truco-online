import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { io as crearCliente, type Socket as SocketCliente } from 'socket.io-client';
import { Server as IoServer } from 'socket.io';
import {
  crearServidorTruco,
  type AvisoRival,
  type ClienteAServidor,
  type Respuesta,
  type ServidorACliente,
} from '../src/servidor.ts';
import type { VistaJugador } from '../src/partida.ts';

interface Fixture {
  url: string;
  io: IoServer<ClienteAServidor, ServidorACliente>;
  sockets: SocketCliente[];
  crearCliente(cabeceras?: Record<string, string>): Promise<SocketCliente>;
  cerrar(): Promise<void>;
}

async function iniciarFixture(opciones: Parameters<typeof crearServidorTruco>[1] = {}): Promise<Fixture> {
  const httpServer = createServer();
  const io = new IoServer<ClienteAServidor, ServidorACliente>(httpServer);
  const control = crearServidorTruco(io, opciones);
  await new Promise<void>((resolve, reject) => {
    httpServer.once('error', reject);
    httpServer.listen(0, resolve);
  });
  const address = httpServer.address();
  if (address === null || typeof address === 'string') throw new Error('No se pudo leer el puerto del servidor.');
  const url = `http://127.0.0.1:${address.port}`;
  const sockets: SocketCliente[] = [];
  return {
    url,
    io,
    sockets,
    async crearCliente(cabeceras) {
      const socket = crearCliente(url, {
        transports: ['websocket'],
        reconnection: false,
        timeout: 1000,
        ...(cabeceras === undefined ? {} : { extraHeaders: cabeceras }),
      });
      sockets.push(socket);
      await new Promise<void>((resolve, reject) => {
        socket.once('connect', resolve);
        socket.once('connect_error', reject);
      });
      return socket;
    },
    async cerrar() {
      control.cerrar();
      for (const socket of sockets) socket.disconnect();
      await new Promise<void>((resolve) => io.close(() => resolve()));
    },
  };
}

function solicitar<T>(socket: SocketCliente, evento: string, payload: unknown): Promise<Respuesta<T>> {
  return new Promise((resolve) => socket.emit(evento, payload, resolve));
}

function datos<T>(respuesta: Respuesta<T>): T {
  if (!respuesta.ok) throw new Error(`${respuesta.error.codigo}: ${respuesta.error.mensaje}`);
  return respuesta.data;
}

function esperarEvento<T>(
  socket: SocketCliente,
  evento: string,
  coincide: (valor: T) => boolean = () => true,
  timeoutMs = 2000,
): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      socket.off(evento, alRecibir);
      reject(new Error(`Timeout esperando el evento ${evento}.`));
    }, timeoutMs);
    const alRecibir = (valor: T) => {
      if (!coincide(valor)) return;
      clearTimeout(timer);
      socket.off(evento, alRecibir);
      resolve(valor);
    };
    socket.on(evento, alRecibir);
  });
}

function esperarDesconexion(socket: SocketCliente, timeoutMs = 2000): Promise<void> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Timeout esperando la desconexión.')), timeoutMs);
    socket.once('disconnect', () => {
      clearTimeout(timer);
      resolve();
    });
  });
}

async function afirmarSinRondaNueva(
  socket: SocketCliente,
  ronda: number,
  duracionMs: number,
): Promise<void> {
  let recibida = false;
  const escuchar = (vista: VistaJugador) => {
    if (vista.ronda === ronda) recibida = true;
  };
  socket.on('partida:estado', escuchar);
  await new Promise((resolve) => setTimeout(resolve, duracionMs));
  socket.off('partida:estado', escuchar);
  assert.equal(recibida, false, `La ronda ${ronda} no debía repartirse todavía.`);
}

async function crearPartidaEnRed(
  fixture: Fixture,
  objetivo: 15 | 30 = 15,
): Promise<{
  cliente0: SocketCliente;
  cliente1: SocketCliente;
  codigo: string;
  token0: string;
  token1: string;
  vista0: VistaJugador;
  vista1: VistaJugador;
}> {
  const cliente0 = await fixture.crearCliente();
  const cliente1 = await fixture.crearCliente();
  const vista0Promesa = esperarEvento<VistaJugador>(cliente0, 'partida:estado');
  const vista1Promesa = esperarEvento<VistaJugador>(cliente1, 'partida:estado');
  const crear = datos(await solicitar<{ codigo: string; token: string }>(
    cliente0,
    'sala:crear',
    { objetivo },
  ));
  const unir = datos(await solicitar<{ token: string }>(
    cliente1,
    'sala:unirse',
    { codigo: crear.codigo },
  ));
  const [vista0, vista1] = await Promise.all([vista0Promesa, vista1Promesa]);
  return {
    cliente0,
    cliente1,
    codigo: crear.codigo,
    token0: crear.token,
    token1: unir.token,
    vista0,
    vista1,
  };
}

function serializar(valor: unknown): string {
  return JSON.stringify(valor);
}

async function terminarRondaPorNoQuiero(
  cliente0: SocketCliente,
  cliente1: SocketCliente,
  vistaInicial: VistaJugador,
  faseFinal: 'entre-rondas' | 'partida-terminada' = 'entre-rondas',
): Promise<[VistaJugador, VistaJugador]> {
  const llamador = vistaInicial.turno;
  const socketLlamador = llamador === 0 ? cliente0 : cliente1;
  const socketRespondedor = llamador === 0 ? cliente1 : cliente0;
  const estadoLlamador = esperarEvento<VistaJugador>(
    socketLlamador,
    'partida:estado',
    (vista) => vista.trucoPendiente !== null,
  );
  datos(await solicitar(socketLlamador, 'partida:accion', {
    accion: { tipo: 'cantar-truco', canto: 'truco' },
  }));
  const pendiente = await estadoLlamador;
  assert.equal(pendiente.trucoPendiente?.debeResponder, 1 - llamador);

  const estadoFinalLlamador = esperarEvento<VistaJugador>(
    socketLlamador,
    'partida:estado',
    (vista) => vista.fase === faseFinal,
  );
  const estadoFinalRespondedor = esperarEvento<VistaJugador>(
    socketRespondedor,
    'partida:estado',
    (vista) => vista.fase === faseFinal,
  );
  datos(await solicitar(socketRespondedor, 'partida:accion', {
    accion: { tipo: 'responder-truco', acepta: false },
  }));
  const vistas = await Promise.all([estadoFinalLlamador, estadoFinalRespondedor]);
  assert.equal(vistas[0].fase, faseFinal);
  assert.equal(vistas[1].fase, faseFinal);
  return llamador === 0 ? [vistas[0], vistas[1]] : [vistas[1], vistas[0]];
}

async function terminarRondaPorValeCuatro(
  cliente0: SocketCliente,
  cliente1: SocketCliente,
  vistaInicial: VistaJugador,
  faseFinal: 'entre-rondas' | 'partida-terminada',
): Promise<[VistaJugador, VistaJugador]> {
  const llamador = vistaInicial.turno;
  const socketLlamador = llamador === 0 ? cliente0 : cliente1;
  const socketRespondedor = llamador === 0 ? cliente1 : cliente0;
  datos(await solicitar(socketLlamador, 'partida:accion', {
    accion: { tipo: 'cantar-truco', canto: 'truco' },
  }));
  datos(await solicitar(socketRespondedor, 'partida:accion', {
    accion: { tipo: 'cantar-truco', canto: 'retruco' },
  }));
  datos(await solicitar(socketLlamador, 'partida:accion', {
    accion: { tipo: 'cantar-truco', canto: 'vale-cuatro' },
  }));

  const estadoFinalLlamador = esperarEvento<VistaJugador>(
    socketLlamador,
    'partida:estado',
    (vista) => vista.fase === faseFinal,
  );
  const estadoFinalRespondedor = esperarEvento<VistaJugador>(
    socketRespondedor,
    'partida:estado',
    (vista) => vista.fase === faseFinal,
  );
  datos(await solicitar(socketRespondedor, 'partida:accion', {
    accion: { tipo: 'responder-truco', acepta: false },
  }));
  const vistas = await Promise.all([estadoFinalLlamador, estadoFinalRespondedor]);
  return llamador === 0 ? [vistas[0], vistas[1]] : [vistas[1], vistas[0]];
}

test('dos clientes reciben únicamente su VistaJugador al iniciar la partida', async (t) => {
  const fixture = await iniciarFixture();
  t.after(() => fixture.cerrar());
  const partida = await crearPartidaEnRed(fixture);

  assert.match(partida.codigo, /^[A-HJ-NP-Z2-9]{6}$/);
  assert.equal(partida.vista0.jugador, 0);
  assert.equal(partida.vista1.jugador, 1);
  for (const carta of partida.vista1.cartasOriginalesPropias) {
    assert.equal(serializar(partida.vista0).includes(serializar(carta)), false);
  }
  for (const carta of partida.vista0.cartasOriginalesPropias) {
    assert.equal(serializar(partida.vista1).includes(serializar(carta)), false);
  }
  assert.equal('cartasRestantes' in partida.vista0, false);
  assert.equal('manosOriginales' in partida.vista1, false);
});

test('valida acciones, rechaza jugador/repartir del cliente y no altera el turno ante error', async (t) => {
  const fixture = await iniciarFixture();
  t.after(() => fixture.cerrar());
  const partida = await crearPartidaEnRed(fixture);

  const inyectarJugador = await solicitar(partida.cliente0, 'partida:accion', {
    accion: { tipo: 'irse-al-mazo', jugador: 0 },
  });
  assert.equal(inyectarJugador.ok, false);
  if (!inyectarJugador.ok) assert.equal(inyectarJugador.error.codigo, 'MENSAJE_INVALIDO');

  const intentarRepartir = await solicitar(partida.cliente0, 'partida:accion', {
    accion: { tipo: 'repartir', manos: [[], []] },
  });
  assert.equal(intentarRepartir.ok, false);
  if (!intentarRepartir.ok) assert.equal(intentarRepartir.error.codigo, 'MENSAJE_INVALIDO');

  const noEsTurno = partida.vista0.turno === 0 ? 1 : 0;
  const clienteIncorrecto = noEsTurno === 0 ? partida.cliente0 : partida.cliente1;
  const carta = (noEsTurno === 0 ? partida.vista0 : partida.vista1).cartasPropiasSinJugar[0];
  const rechazada = await solicitar(clienteIncorrecto, 'partida:accion', {
    accion: { tipo: 'jugar-carta', carta },
  });
  assert.equal(rechazada.ok, false);
  if (!rechazada.ok) assert.equal(rechazada.error.codigo, 'ACCION_INVALIDA');
});

test('valida la forma de cada mensaje de sala, sesión y ronda', async (t) => {
  const fixture = await iniciarFixture();
  t.after(() => fixture.cerrar());
  const cliente0 = await fixture.crearCliente();
  const cliente1 = await fixture.crearCliente();

  const objetivoInvalido = await solicitar(cliente0, 'sala:crear', { objetivo: 20 });
  assert.equal(objetivoInvalido.ok, false);
  if (!objetivoInvalido.ok) assert.equal(objetivoInvalido.error.codigo, 'MENSAJE_INVALIDO');

  const sala = datos(await solicitar<{ codigo: string; token: string }>(
    cliente0,
    'sala:crear',
    { objetivo: 30 },
  ));
  const unirseConCampoExtra = await solicitar(cliente1, 'sala:unirse', {
    codigo: sala.codigo,
    jugador: 1,
  });
  assert.equal(unirseConCampoExtra.ok, false);
  if (!unirseConCampoExtra.ok) assert.equal(unirseConCampoExtra.error.codigo, 'MENSAJE_INVALIDO');

  const vista0Promesa = esperarEvento<VistaJugador>(cliente0, 'partida:estado');
  const vista1Promesa = esperarEvento<VistaJugador>(cliente1, 'partida:estado');
  datos(await solicitar(cliente1, 'sala:unirse', { codigo: sala.codigo }));
  const [vista0, vista1] = await Promise.all([vista0Promesa, vista1Promesa]);
  assert.equal(vista0.objetivo, 30);
  assert.equal(vista1.objetivo, 30);

  const tokenInvalido = await solicitar(cliente1, 'partida:reconectar', { token: 'corto' });
  assert.equal(tokenInvalido.ok, false);
  if (!tokenInvalido.ok) assert.equal(tokenInvalido.error.codigo, 'MENSAJE_INVALIDO');
  const rondaSinNumero = await solicitar(cliente0, 'ronda:lista', {});
  assert.equal(rondaSinNumero.ok, false);
  if (!rondaSinNumero.ok) assert.equal(rondaSinNumero.error.codigo, 'MENSAJE_INVALIDO');
});

test('ronda:lista exige la ronda actual, es idempotente y avisa al rival sin cartas', async (t) => {
  const fixture = await iniciarFixture({ repartoAutomaticoMs: 500 });
  t.after(() => fixture.cerrar());
  const partida = await crearPartidaEnRed(fixture);
  const fueraDeFase = await solicitar(partida.cliente0, 'ronda:lista', { ronda: 1 });
  assert.equal(fueraDeFase.ok, false);
  if (!fueraDeFase.ok) assert.equal(fueraDeFase.error.codigo, 'FASE_INVALIDA');

  await terminarRondaPorNoQuiero(partida.cliente0, partida.cliente1, partida.vista0);
  const rondaDesactualizada = await solicitar(partida.cliente1, 'ronda:lista', { ronda: 2 });
  assert.equal(rondaDesactualizada.ok, false);
  if (!rondaDesactualizada.ok) assert.equal(rondaDesactualizada.error.codigo, 'RONDA_DESACTUALIZADA');
  let avisosListo = 0;
  let estadosRondaDos = 0;
  partida.cliente1.on('rival:estado', (aviso: AvisoRival) => {
    if (aviso.tipo === 'listo') avisosListo += 1;
  });
  partida.cliente0.on('partida:estado', (vista: VistaJugador) => {
    if (vista.ronda === 2) estadosRondaDos += 1;
  });
  const avisoListo = esperarEvento<AvisoRival>(
    partida.cliente1,
    'rival:estado',
    (aviso) => aviso.tipo === 'listo',
  );
  const primero = await solicitar<{ ronda: number; yaEstabaListo: boolean }>(
    partida.cliente0,
    'ronda:lista',
    { ronda: 1 },
  );
  assert.deepEqual(datos(primero), { ronda: 1, yaEstabaListo: false });
  assert.deepEqual(await avisoListo, { tipo: 'listo', ronda: 1 });
  const repetido = await solicitar<{ ronda: number; yaEstabaListo: boolean }>(
    partida.cliente0,
    'ronda:lista',
    { ronda: 1 },
  );
  assert.deepEqual(datos(repetido), { ronda: 1, yaEstabaListo: true });
  await new Promise((resolve) => setTimeout(resolve, 30));
  assert.equal(avisosListo, 1);

  const rondaNueva0 = esperarEvento<VistaJugador>(
    partida.cliente0,
    'partida:estado',
    (vista) => vista.ronda === 2,
  );
  const rondaNueva1 = esperarEvento<VistaJugador>(
    partida.cliente1,
    'partida:estado',
    (vista) => vista.ronda === 2,
  );
  const listoSegundo = await solicitar<{ ronda: number; yaEstabaListo: boolean }>(
    partida.cliente1,
    'ronda:lista',
    { ronda: 1 },
  );
  assert.deepEqual(datos(listoSegundo), { ronda: 1, yaEstabaListo: false });
  const [vista0, vista1] = await Promise.all([rondaNueva0, rondaNueva1]);
  assert.equal(vista0.fase, 'jugando-baza');
  assert.equal(vista1.fase, 'jugando-baza');
  await new Promise((resolve) => setTimeout(resolve, 550));
  assert.equal(estadosRondaDos, 1);

  const repetidoViejo = await solicitar(partida.cliente0, 'ronda:lista', { ronda: 1 });
  assert.equal(repetidoViejo.ok, false);
  if (!repetidoViejo.ok) assert.equal(repetidoViejo.error.codigo, 'FASE_INVALIDA');
});

test('la ronda se reparte automáticamente aunque ninguno emita ronda:lista', async (t) => {
  const fixture = await iniciarFixture({ repartoAutomaticoMs: 250 });
  t.after(() => fixture.cerrar());
  const partida = await crearPartidaEnRed(fixture);
  const siguiente0 = esperarEvento<VistaJugador>(
    partida.cliente0,
    'partida:estado',
    (vista) => vista.ronda === 2,
  );
  const siguiente1 = esperarEvento<VistaJugador>(
    partida.cliente1,
    'partida:estado',
    (vista) => vista.ronda === 2,
  );
  await terminarRondaPorNoQuiero(partida.cliente0, partida.cliente1, partida.vista0);
  await afirmarSinRondaNueva(partida.cliente0, 2, 80);
  const [vista0, vista1] = await Promise.all([siguiente0, siguiente1]);
  assert.equal(vista0.ronda, 2);
  assert.equal(vista1.ronda, 2);
});

test('pausa el reparto si alguien se desconecta y reinicia la espera al reconectar', async (t) => {
  const pausaMs = 250;
  const fixture = await iniciarFixture({ repartoAutomaticoMs: pausaMs });
  t.after(() => fixture.cerrar());
  const partida = await crearPartidaEnRed(fixture);
  await terminarRondaPorNoQuiero(partida.cliente0, partida.cliente1, partida.vista0);

  const avisoDesconexion = esperarEvento<AvisoRival>(
    partida.cliente0,
    'rival:estado',
    (aviso) => aviso.tipo === 'desconectado',
  );
  partida.cliente1.disconnect();
  await avisoDesconexion;
  await afirmarSinRondaNueva(partida.cliente0, 2, pausaMs + 50);

  const clienteReconectado = await fixture.crearCliente();
  const estadoReconectado = esperarEvento<VistaJugador>(
    clienteReconectado,
    'partida:estado',
    (vista) => vista.fase === 'entre-rondas',
  );
  const siguiente0 = esperarEvento<VistaJugador>(
    partida.cliente0,
    'partida:estado',
    (vista) => vista.ronda === 2,
  );
  const siguiente1 = esperarEvento<VistaJugador>(
    clienteReconectado,
    'partida:estado',
    (vista) => vista.ronda === 2,
  );
  datos(await solicitar(clienteReconectado, 'partida:reconectar', { token: partida.token1 }));
  assert.equal((await estadoReconectado).ronda, 1);
  await afirmarSinRondaNueva(partida.cliente0, 2, 80);
  const [vista0, vista1] = await Promise.all([siguiente0, siguiente1]);
  assert.equal(vista0.ronda, 2);
  assert.equal(vista1.ronda, 2);
});

test('no reparte una ronda dos veces ni después de terminar la partida', async (t) => {
  const fixture = await iniciarFixture({ repartoAutomaticoMs: 80 });
  t.after(() => fixture.cerrar());
  const partida = await crearPartidaEnRed(fixture);
  let vista0 = partida.vista0;

  for (let ronda = 1; ronda <= 9; ronda += 1) {
    if (ronda < 9) {
      const proximaRonda0 = esperarEvento<VistaJugador>(
        partida.cliente0,
        'partida:estado',
        (vista) => vista.ronda === ronda + 1,
      );
      const proximaRonda1 = esperarEvento<VistaJugador>(
        partida.cliente1,
        'partida:estado',
        (vista) => vista.ronda === ronda + 1,
      );
      await terminarRondaPorValeCuatro(
        partida.cliente0,
        partida.cliente1,
        vista0,
        'entre-rondas',
      );
      const [vistaNueva0, vistaNueva1] = await Promise.all([proximaRonda0, proximaRonda1]);
      assert.equal(vistaNueva0.ronda, ronda + 1);
      assert.equal(vistaNueva1.ronda, ronda + 1);
      vista0 = vistaNueva0;
    } else {
      const [final0] = await terminarRondaPorValeCuatro(
        partida.cliente0,
        partida.cliente1,
        vista0,
        'partida-terminada',
      );
      assert.ok(final0.ganadorPartida !== null);
      assert.equal(final0.ronda, 9);
      assert.equal(Math.max(...final0.tantos), 15);
    }
  }

  const rondaTrasFin = await solicitar(partida.cliente0, 'ronda:lista', { ronda: 9 });
  assert.equal(rondaTrasFin.ok, false);
  if (!rondaTrasFin.ok) assert.equal(rondaTrasFin.error.codigo, 'FASE_INVALIDA');
  await afirmarSinRondaNueva(partida.cliente0, 10, 100);
});

test('notifica desconexión y reconexión; el token devuelve el asiento y la vista privada', async (t) => {
  const fixture = await iniciarFixture();
  t.after(() => fixture.cerrar());
  const partida = await crearPartidaEnRed(fixture);
  const desconectado = esperarEvento<AvisoRival>(
    partida.cliente1,
    'rival:estado',
    (aviso) => aviso.tipo === 'desconectado',
  );
  partida.cliente0.disconnect();
  assert.deepEqual(await desconectado, { tipo: 'desconectado' });

  const reconectado = await fixture.crearCliente();
  const avisoReconectado = esperarEvento<AvisoRival>(
    partida.cliente1,
    'rival:estado',
    (aviso) => aviso.tipo === 'reconectado',
  );
  const estadoPrivado = esperarEvento<VistaJugador>(reconectado, 'partida:estado');
  const estadoRival = esperarEvento<AvisoRival>(reconectado, 'rival:estado');
  const resultado = datos(await solicitar<{ codigo: string }>(
    reconectado,
    'partida:reconectar',
    { token: partida.token0 },
  ));
  assert.equal(resultado.codigo, partida.codigo);
  assert.equal((await estadoPrivado).jugador, 0);
  assert.deepEqual(await avisoReconectado, { tipo: 'reconectado' });
  assert.deepEqual(await estadoRival, { tipo: 'conectado' });
});

test('un socket no puede ocupar más de una sala y una sala no admite un tercer jugador', async (t) => {
  const fixture = await iniciarFixture();
  t.after(() => fixture.cerrar());
  const cliente0 = await fixture.crearCliente();
  const cliente1 = await fixture.crearCliente();
  const cliente2 = await fixture.crearCliente();
  const cliente3 = await fixture.crearCliente();
  const salaA = datos(await solicitar<{ codigo: string; token: string }>(
    cliente0,
    'sala:crear',
    { objetivo: 15 },
  ));
  const salaB = datos(await solicitar<{ codigo: string; token: string }>(
    cliente1,
    'sala:crear',
    { objetivo: 30 },
  ));

  const segundoAsiento = datos(await solicitar<{ token: string }>(
    cliente2,
    'sala:unirse',
    { codigo: salaA.codigo },
  ));
  assert.ok(segundoAsiento.token);
  const salaLlena = await solicitar(cliente3, 'sala:unirse', { codigo: salaA.codigo });
  assert.equal(salaLlena.ok, false);
  if (!salaLlena.ok) assert.equal(salaLlena.error.codigo, 'SALA_LLENA');

  const mismoSocketOtraSala = await solicitar(cliente0, 'sala:unirse', { codigo: salaB.codigo });
  assert.equal(mismoSocketOtraSala.ok, false);
  if (!mismoSocketOtraSala.ok) assert.equal(mismoSocketOtraSala.error.codigo, 'SOCKET_OCUPADO');

  const mismoSocketOtraCreacion = await solicitar(cliente0, 'sala:crear', { objetivo: 30 });
  assert.equal(mismoSocketOtraCreacion.ok, false);
  if (!mismoSocketOtraCreacion.ok) assert.equal(mismoSocketOtraCreacion.error.codigo, 'SOCKET_OCUPADO');
});

test('elimina una sala inactiva y sus códigos dejan de aceptar uniones', async (t) => {
  const fixture = await iniciarFixture({ inactividadSalaMs: 60 });
  t.after(() => fixture.cerrar());
  const creador = await fixture.crearCliente();
  const otro = await fixture.crearCliente();
  const sala = datos(await solicitar<{ codigo: string; token: string }>(
    creador,
    'sala:crear',
    { objetivo: 15 },
  ));
  const cierre = esperarDesconexion(creador);
  await cierre;

  const unirse = await solicitar(otro, 'sala:unirse', { codigo: sala.codigo });
  assert.equal(unirse.ok, false);
  if (!unirse.ok) assert.equal(unirse.error.codigo, 'SALA_NO_ENCONTRADA');
  const reconectar = await solicitar(otro, 'partida:reconectar', { token: sala.token });
  assert.equal(reconectar.ok, false);
  if (!reconectar.ok) assert.equal(reconectar.error.codigo, 'TOKEN_INVALIDO');
});

test('limita la creación de salas por IP y libera el cupo al vencer la ventana', async (t) => {
  const fixture = await iniciarFixture({
    limiteCreacionSala: { maximo: 1, ventanaMs: 60 },
  });
  t.after(() => fixture.cerrar());
  const cliente0 = await fixture.crearCliente();
  const cliente1 = await fixture.crearCliente();

  const primera = await solicitar<{ codigo: string; token: string }>(
    cliente0,
    'sala:crear',
    { objetivo: 15 },
  );
  assert.equal(primera.ok, true);

  const bloqueada = await solicitar(cliente1, 'sala:crear', { objetivo: 30 });
  assert.equal(bloqueada.ok, false);
  if (!bloqueada.ok) assert.equal(bloqueada.error.codigo, 'LIMITE_SUPERADO');

  await new Promise((resolve) => setTimeout(resolve, 80));
  const permitida = await solicitar(cliente1, 'sala:crear', { objetivo: 30 });
  assert.equal(permitida.ok, true);
});

test('limita por IP los intentos de unirse, aunque el código no exista', async (t) => {
  const fixture = await iniciarFixture({
    limiteIntentosUnion: { maximo: 2, ventanaMs: 60_000 },
  });
  t.after(() => fixture.cerrar());
  const creador = await fixture.crearCliente();
  const invitado = await fixture.crearCliente();
  const sala = datos(await solicitar<{ codigo: string; token: string }>(
    creador,
    'sala:crear',
    { objetivo: 15 },
  ));
  const letraAlternativa = sala.codigo[5] === 'A' ? 'B' : 'A';
  const codigoInexistente = `${sala.codigo.slice(0, 5)}${letraAlternativa}`;

  for (let intento = 0; intento < 2; intento += 1) {
    const respuesta = await solicitar(invitado, 'sala:unirse', { codigo: codigoInexistente });
    assert.equal(respuesta.ok, false);
    if (!respuesta.ok) assert.equal(respuesta.error.codigo, 'SALA_NO_ENCONTRADA');
  }

  const limitada = await solicitar(invitado, 'sala:unirse', { codigo: sala.codigo });
  assert.equal(limitada.ok, false);
  if (!limitada.ok) assert.equal(limitada.error.codigo, 'LIMITE_SUPERADO');
});

test('usa la cabecera de IP configurada cuando proviene del proxy confiable', async (t) => {
  const fixture = await iniciarFixture({
    cabeceraIpCliente: 'x-real-ip',
    limiteCreacionSala: { maximo: 1, ventanaMs: 60_000 },
  });
  t.after(() => fixture.cerrar());
  const clienteA = await fixture.crearCliente({ 'x-real-ip': '198.51.100.10' });
  const clienteB = await fixture.crearCliente({ 'x-real-ip': '198.51.100.11' });

  const salaA = await solicitar(clienteA, 'sala:crear', { objetivo: 15 });
  const salaB = await solicitar(clienteB, 'sala:crear', { objetivo: 30 });
  assert.equal(salaA.ok, true);
  assert.equal(salaB.ok, true);
});
