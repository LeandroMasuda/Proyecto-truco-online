import { randomBytes, randomInt } from 'node:crypto';
import type { Server, Socket } from 'socket.io';
import { z } from 'zod';
import { crearMazo, mezclar, repartir, type Carta } from './cartas.ts';
import {
  aplicarAccion,
  crearPartida,
  verPartida,
  type AccionJugador,
  type CantoEnvido,
  type CantoTruco,
  type EstadoPartida,
  type Objetivo,
  type VistaJugador,
} from './partida.ts';
import type { Jugador } from './reglas.ts';
import type { LimitePorIp } from './configuracionServidor.ts';

export type AccionCliente =
  | { tipo: 'jugar-carta'; carta: Carta }
  | { tipo: 'cantar-truco'; canto: CantoTruco }
  | { tipo: 'responder-truco'; acepta: boolean }
  | { tipo: 'cantar-envido'; canto: CantoEnvido }
  | { tipo: 'responder-envido'; acepta: boolean }
  | { tipo: 'irse-al-mazo' };

export type Respuesta<T> =
  | { ok: true; data: T }
  | { ok: false; error: { codigo: string; mensaje: string } };

type Ack<T> = (respuesta: Respuesta<T>) => void;

export type AvisoRival =
  | { tipo: 'desconectado' }
  | { tipo: 'reconectado' }
  | { tipo: 'conectado' }
  | { tipo: 'listo'; ronda: number };

export interface ClienteAServidor {
  'sala:crear': (payload: { objetivo: Objetivo }, ack: Ack<{ codigo: string; token: string }>) => void;
  'sala:unirse': (payload: { codigo: string }, ack: Ack<{ token: string }>) => void;
  'partida:reconectar': (payload: { token: string }, ack: Ack<{ codigo: string }>) => void;
  'partida:accion': (payload: { accion: AccionCliente }, ack: Ack<{ aplicada: true }>) => void;
  'ronda:lista': (
    payload: { ronda: number },
    ack: Ack<{ ronda: number; yaEstabaListo: boolean }>,
  ) => void;
}

interface VentanaSolicitudes {
  cantidad: number;
  venceEn: number;
}

export interface ServidorACliente {
  'partida:estado': (vista: VistaJugador) => void;
  'rival:estado': (aviso: AvisoRival) => void;
}

interface JugadorSala {
  jugador: Jugador;
  token: string;
  codigoSala: string;
  socketId: string | null;
  listoParaRonda: number | null;
}

interface Sala {
  codigo: string;
  objetivo: Objetivo;
  jugadores: [JugadorSala | null, JugadorSala | null];
  estado: EstadoPartida | null;
  timerInactividad: ReturnType<typeof setTimeout> | null;
  timerReparto: ReturnType<typeof setTimeout> | null;
}

export interface OpcionesServidor {
  azar?: () => number;
  inactividadSalaMs?: number;
  repartoAutomaticoMs?: number;
  cabeceraIpCliente?: string;
  limiteCreacionSala?: LimitePorIp;
  limiteIntentosUnion?: LimitePorIp;
}

export interface ControlServidor {
  cerrar(): void;
}

type SocketTruco = Socket<ClienteAServidor, ServidorACliente>;
type IoTruco = Server<ClienteAServidor, ServidorACliente>;

const codigoSalaSchema = z.object({ codigo: z.string().regex(/^[A-HJ-NP-Z2-9]{6}$/) }).strict();
const crearSalaSchema = z.object({ objetivo: z.union([z.literal(15), z.literal(30)]) }).strict();
const tokenSchema = z.object({ token: z.string().regex(/^[A-Za-z0-9_-]{43}$/) }).strict();
const listaSchema = z.object({ ronda: z.number().int().positive() }).strict();

const numeroCartaSchema = z.union([
  z.literal(1), z.literal(2), z.literal(3), z.literal(4), z.literal(5),
  z.literal(6), z.literal(7), z.literal(10), z.literal(11), z.literal(12),
]);
const paloCartaSchema = z.enum(['espada', 'basto', 'oro', 'copa']);
const cartaSchema = z.object({ numero: numeroCartaSchema, palo: paloCartaSchema }).strict();
const accionClienteSchema = z.discriminatedUnion('tipo', [
  z.object({ tipo: z.literal('jugar-carta'), carta: cartaSchema }).strict(),
  z.object({ tipo: z.literal('cantar-truco'), canto: z.enum(['truco', 'retruco', 'vale-cuatro']) }).strict(),
  z.object({ tipo: z.literal('responder-truco'), acepta: z.boolean() }).strict(),
  z.object({ tipo: z.literal('cantar-envido'), canto: z.enum(['envido', 'real-envido', 'falta-envido']) }).strict(),
  z.object({ tipo: z.literal('responder-envido'), acepta: z.boolean() }).strict(),
  z.object({ tipo: z.literal('irse-al-mazo') }).strict(),
]);
const accionSchema = z.object({ accion: accionClienteSchema }).strict();

const ALFABETO_CODIGO = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const INACTIVIDAD_POR_DEFECTO_MS = 30 * 60 * 1000;
const REPARTO_AUTOMATICO_POR_DEFECTO_MS = 4000;
const LIMITE_CREACION_POR_DEFECTO: LimitePorIp = { maximo: 5, ventanaMs: 60_000 };
const LIMITE_UNION_POR_DEFECTO: LimitePorIp = { maximo: 10, ventanaMs: 60_000 };
const LIMPIEZA_LIMITES_MS = 60_000;

function responder<T>(ack: Ack<T> | undefined, respuesta: Respuesta<T>): void {
  if (typeof ack === 'function') ack(respuesta);
}

function exito<T>(data: T): Respuesta<T> {
  return { ok: true, data };
}

function fallo<T>(codigo: string, mensaje: string): Respuesta<T> {
  return { ok: false, error: { codigo, mensaje } };
}

function primerErrorZod(error: z.ZodError): string {
  const issue = error.issues[0];
  if (issue === undefined) return 'El mensaje tiene una forma inválida.';
  const campo = issue.path.length === 0 ? 'payload' : issue.path.join('.');
  return `${campo}: ${issue.message}`;
}

function crearCodigo(salas: Map<string, Sala>): string {
  let codigo: string;
  do {
    codigo = Array.from({ length: 6 }, () => ALFABETO_CODIGO[randomInt(ALFABETO_CODIGO.length)]).join('');
  } while (salas.has(codigo));
  return codigo;
}

function crearToken(): string {
  return randomBytes(32).toString('base64url');
}

function aAccionJugador(accion: AccionCliente, jugador: Jugador): AccionJugador {
  switch (accion.tipo) {
    case 'jugar-carta':
      return { ...accion, jugador };
    case 'cantar-truco':
      return { ...accion, jugador };
    case 'responder-truco':
      return { ...accion, jugador };
    case 'cantar-envido':
      return { ...accion, jugador };
    case 'responder-envido':
      return { ...accion, jugador };
    case 'irse-al-mazo':
      return { tipo: 'irse-al-mazo', jugador };
  }
}

function obtenerError(error: unknown): string {
  return error instanceof Error ? error.message : 'La acción fue rechazada.';
}

function validarLimite(limite: LimitePorIp, nombre: string): void {
  if (!Number.isSafeInteger(limite.maximo) || limite.maximo < 1) {
    throw new Error(`${nombre}.maximo debe ser un entero positivo.`);
  }
  if (!Number.isFinite(limite.ventanaMs) || limite.ventanaMs <= 0) {
    throw new Error(`${nombre}.ventanaMs debe ser un número positivo.`);
  }
}

function consumirIntento(
  ventanas: Map<string, VentanaSolicitudes>,
  ip: string,
  limite: LimitePorIp,
  ahora: number,
): number {
  const actual = ventanas.get(ip);
  if (actual === undefined || actual.venceEn <= ahora) {
    ventanas.set(ip, { cantidad: 1, venceEn: ahora + limite.ventanaMs });
    return 0;
  }
  if (actual.cantidad >= limite.maximo) return actual.venceEn - ahora;
  actual.cantidad += 1;
  return 0;
}

function obtenerIpCliente(socket: SocketTruco, cabecera?: string): string {
  const valor = cabecera === undefined ? undefined : socket.handshake.headers[cabecera];
  const ip = Array.isArray(valor) ? valor[0] : valor;
  const primeraIp = ip?.split(',')[0]?.trim();
  return primeraIp !== undefined && primeraIp.length > 0 && primeraIp.length <= 128
    ? primeraIp
    : socket.handshake.address;
}

export function crearServidorTruco(io: IoTruco, opciones: OpcionesServidor = {}): ControlServidor {
  const azar = opciones.azar ?? (() => randomInt(0x1_0000_0000) / 0x1_0000_0000);
  const inactividadMs = opciones.inactividadSalaMs ?? INACTIVIDAD_POR_DEFECTO_MS;
  const repartoAutomaticoMs = opciones.repartoAutomaticoMs ?? REPARTO_AUTOMATICO_POR_DEFECTO_MS;
  const limiteCreacionSala = opciones.limiteCreacionSala ?? LIMITE_CREACION_POR_DEFECTO;
  const limiteIntentosUnion = opciones.limiteIntentosUnion ?? LIMITE_UNION_POR_DEFECTO;
  if (!Number.isFinite(inactividadMs) || inactividadMs <= 0) {
    throw new Error('inactividadSalaMs debe ser un número positivo.');
  }
  if (!Number.isFinite(repartoAutomaticoMs) || repartoAutomaticoMs < 0) {
    throw new Error('repartoAutomaticoMs debe ser un número no negativo.');
  }
  validarLimite(limiteCreacionSala, 'limiteCreacionSala');
  validarLimite(limiteIntentosUnion, 'limiteIntentosUnion');

  const salas = new Map<string, Sala>();
  const sesionesPorToken = new Map<string, JugadorSala>();
  const sesionesPorSocket = new Map<string, JugadorSala>();
  const intentosCrearSala = new Map<string, VentanaSolicitudes>();
  const intentosUnirseSala = new Map<string, VentanaSolicitudes>();
  let cerrado = false;

  const timerLimpiezaLimites = setInterval(() => {
    const ahora = Date.now();
    for (const ventanas of [intentosCrearSala, intentosUnirseSala]) {
      for (const [ip, ventana] of ventanas) {
        if (ventana.venceEn <= ahora) ventanas.delete(ip);
      }
    }
  }, LIMPIEZA_LIMITES_MS);
  timerLimpiezaLimites.unref?.();

  function emitirAviso(sala: Sala, destinatario: Jugador, aviso: AvisoRival): void {
    const sesion = sala.jugadores[destinatario];
    if (sesion?.socketId !== null && sesion?.socketId !== undefined) {
      io.to(sesion.socketId).emit('rival:estado', aviso);
    }
  }

  function emitirEstado(sala: Sala): void {
    if (sala.estado === null) return;
    for (const sesion of sala.jugadores) {
      if (sesion?.socketId !== null && sesion?.socketId !== undefined) {
        io.to(sesion.socketId).emit('partida:estado', verPartida(sala.estado, sesion.jugador));
      }
    }
  }

  function limpiarSala(sala: Sala): void {
    if (sala.timerInactividad !== null) clearTimeout(sala.timerInactividad);
    if (sala.timerReparto !== null) clearTimeout(sala.timerReparto);
    sala.timerInactividad = null;
    sala.timerReparto = null;
  }

  function eliminarSala(codigo: string): void {
    const sala = salas.get(codigo);
    if (sala === undefined) return;
    limpiarSala(sala);
    salas.delete(codigo);
    for (const sesion of sala.jugadores) {
      if (sesion === null) continue;
      sesionesPorToken.delete(sesion.token);
      if (sesion.socketId !== null) {
        sesionesPorSocket.delete(sesion.socketId);
        io.sockets.sockets.get(sesion.socketId)?.disconnect(true);
        sesion.socketId = null;
      }
    }
  }

  function tocarSala(sala: Sala): void {
    if (sala.timerInactividad !== null) clearTimeout(sala.timerInactividad);
    sala.timerInactividad = setTimeout(() => eliminarSala(sala.codigo), inactividadMs);
    sala.timerInactividad.unref?.();
  }

  function ambosConectados(sala: Sala): boolean {
    return sala.jugadores.every(
      (sesion) => sesion !== null
        && sesion.socketId !== null
        && io.sockets.sockets.has(sesion.socketId),
    );
  }

  function pausarReparto(sala: Sala): void {
    if (sala.estado?.fase !== 'entre-rondas' || sala.timerReparto === null) return;
    clearTimeout(sala.timerReparto);
    sala.timerReparto = null;
  }

  function enviarEstadoRivalActual(sala: Sala, sesion: JugadorSala, socket: SocketTruco): void {
    const rival = sala.jugadores[sesion.jugador === 0 ? 1 : 0];
    if (rival === null) return;
    if (rival.socketId === null) {
      socket.emit('rival:estado', { tipo: 'desconectado' });
      return;
    }
    const ronda = sala.estado?.ronda;
    if (ronda !== undefined && rival.listoParaRonda === ronda) {
      socket.emit('rival:estado', { tipo: 'listo', ronda });
    } else {
      socket.emit('rival:estado', { tipo: 'conectado' });
    }
  }

  function repartirSiguienteRonda(sala: Sala): void {
    const estado = sala.estado;
    if (estado === null || estado.fase !== 'entre-rondas' || !ambosConectados(sala)) return;
    if (sala.timerReparto !== null) clearTimeout(sala.timerReparto);
    sala.timerReparto = null;
    const manos = repartir(mezclar(crearMazo(), azar));
    sala.estado = aplicarAccion(estado, { tipo: 'repartir', manos });
    for (const sesion of sala.jugadores) {
      if (sesion !== null) sesion.listoParaRonda = null;
    }
    tocarSala(sala);
    emitirEstado(sala);
  }

  function programarRepartoAutomatico(sala: Sala, ronda: number): void {
    if (sala.timerReparto !== null) clearTimeout(sala.timerReparto);
    sala.timerReparto = null;
    if (sala.estado?.fase !== 'entre-rondas' || sala.estado.ronda !== ronda || !ambosConectados(sala)) {
      return;
    }
    sala.timerReparto = setTimeout(() => {
      if (sala.estado?.fase === 'entre-rondas' && sala.estado.ronda === ronda) {
        repartirSiguienteRonda(sala);
      }
    }, repartoAutomaticoMs);
    sala.timerReparto.unref?.();
  }

  function validarSocketLibre(socket: SocketTruco): boolean {
    return !sesionesPorSocket.has(socket.id);
  }

  function buscarSesion(socket: SocketTruco): JugadorSala | undefined {
    return sesionesPorSocket.get(socket.id);
  }

  function buscarSala(sesion: JugadorSala): Sala | undefined {
    return salas.get(sesion.codigoSala);
  }

  function notificarRivalDesconectado(socket: SocketTruco): void {
    const sesion = sesionesPorSocket.get(socket.id);
    if (sesion === undefined || sesion.socketId !== socket.id) return;
    sesionesPorSocket.delete(socket.id);
    sesion.socketId = null;
    const sala = buscarSala(sesion);
    if (sala === undefined) return;
    tocarSala(sala);
    pausarReparto(sala);
    emitirAviso(sala, sesion.jugador === 0 ? 1 : 0, { tipo: 'desconectado' });
  }

  function manejarCrearSala(
    socket: SocketTruco,
    payload: unknown,
    ack: Ack<{ codigo: string; token: string }>,
  ): void {
    const esperaMs = consumirIntento(
      intentosCrearSala,
      obtenerIpCliente(socket, opciones.cabeceraIpCliente),
      limiteCreacionSala,
      Date.now(),
    );
    if (esperaMs > 0) {
      responder(ack, fallo(
        'LIMITE_SUPERADO',
        `Se alcanzó el límite de creación de salas. Intentá de nuevo en ${Math.ceil(esperaMs / 1000)} segundo(s).`,
      ));
      return;
    }
    const parseado = crearSalaSchema.safeParse(payload);
    if (!parseado.success) {
      responder(ack, fallo('MENSAJE_INVALIDO', primerErrorZod(parseado.error)));
      return;
    }
    if (!validarSocketLibre(socket)) {
      responder(ack, fallo('SOCKET_OCUPADO', 'Este socket ya ocupa un asiento en una sala.'));
      return;
    }
    const codigo = crearCodigo(salas);
    const token = crearToken();
    const sesion: JugadorSala = {
      jugador: 0,
      token,
      codigoSala: codigo,
      socketId: socket.id,
      listoParaRonda: null,
    };
    const sala: Sala = {
      codigo,
      objetivo: parseado.data.objetivo,
      jugadores: [sesion, null],
      estado: null,
      timerInactividad: null,
      timerReparto: null,
    };
    salas.set(codigo, sala);
    sesionesPorToken.set(token, sesion);
    sesionesPorSocket.set(socket.id, sesion);
    tocarSala(sala);
    responder(ack, exito({ codigo, token }));
  }

  function manejarUnirse(
    socket: SocketTruco,
    payload: unknown,
    ack: Ack<{ token: string }>,
  ): void {
    const esperaMs = consumirIntento(
      intentosUnirseSala,
      obtenerIpCliente(socket, opciones.cabeceraIpCliente),
      limiteIntentosUnion,
      Date.now(),
    );
    if (esperaMs > 0) {
      responder(ack, fallo(
        'LIMITE_SUPERADO',
        `Se alcanzó el límite de intentos para unirse. Intentá de nuevo en ${Math.ceil(esperaMs / 1000)} segundo(s).`,
      ));
      return;
    }
    const parseado = codigoSalaSchema.safeParse(payload);
    if (!parseado.success) {
      responder(ack, fallo('MENSAJE_INVALIDO', primerErrorZod(parseado.error)));
      return;
    }
    if (!validarSocketLibre(socket)) {
      responder(ack, fallo('SOCKET_OCUPADO', 'Este socket ya ocupa un asiento en una sala.'));
      return;
    }
    const sala = salas.get(parseado.data.codigo);
    if (sala === undefined) {
      responder(ack, fallo('SALA_NO_ENCONTRADA', 'No existe una sala con ese código.'));
      return;
    }
    if (sala.jugadores[1] !== null || sala.estado !== null) {
      responder(ack, fallo('SALA_LLENA', 'La sala ya tiene dos jugadores.'));
      return;
    }
    const token = crearToken();
    const sesion: JugadorSala = {
      jugador: 1,
      token,
      codigoSala: sala.codigo,
      socketId: socket.id,
      listoParaRonda: null,
    };
    sala.jugadores[1] = sesion;
    sesionesPorToken.set(token, sesion);
    sesionesPorSocket.set(socket.id, sesion);
    const manos = repartir(mezclar(crearMazo(), azar));
    const mano: Jugador = azar() < 0.5 ? 0 : 1;
    sala.estado = crearPartida(sala.objetivo, manos, mano);
    tocarSala(sala);
    emitirEstado(sala);
    responder(ack, exito({ token }));
  }

  function manejarReconectar(
    socket: SocketTruco,
    payload: unknown,
    ack: Ack<{ codigo: string }>,
  ): void {
    const parseado = tokenSchema.safeParse(payload);
    if (!parseado.success) {
      responder(ack, fallo('MENSAJE_INVALIDO', primerErrorZod(parseado.error)));
      return;
    }
    const actual = sesionesPorSocket.get(socket.id);
    const sesion = sesionesPorToken.get(parseado.data.token);
    if (sesion === undefined) {
      responder(ack, fallo('TOKEN_INVALIDO', 'El token de reconexión no es válido o expiró.'));
      return;
    }
    if (actual !== undefined && actual !== sesion) {
      responder(ack, fallo('SOCKET_OCUPADO', 'Este socket ya ocupa un asiento en otra sala.'));
      return;
    }
    const sala = buscarSala(sesion);
    if (sala === undefined) {
      sesionesPorToken.delete(sesion.token);
      responder(ack, fallo('TOKEN_INVALIDO', 'La sala asociada al token expiró.'));
      return;
    }
    if (sesion.socketId !== null && sesion.socketId !== socket.id) {
      const socketAnterior = sesion.socketId;
      sesionesPorSocket.delete(socketAnterior);
      sesion.socketId = null;
      io.sockets.sockets.get(socketAnterior)?.disconnect(true);
    }
    sesion.socketId = socket.id;
    sesionesPorSocket.set(socket.id, sesion);
    tocarSala(sala);
    const rival = sesion.jugador === 0 ? 1 : 0;
    emitirAviso(sala, rival, { tipo: 'reconectado' });
    if (sala.estado !== null) {
      socket.emit('partida:estado', verPartida(sala.estado, sesion.jugador));
    }
    enviarEstadoRivalActual(sala, sesion, socket);
    if (sala.estado?.fase === 'entre-rondas') {
      programarRepartoAutomatico(sala, sala.estado.ronda);
    }
    responder(ack, exito({ codigo: sala.codigo }));
  }

  function manejarAccion(
    socket: SocketTruco,
    payload: unknown,
    ack: Ack<{ aplicada: true }>,
  ): void {
    const parseado = accionSchema.safeParse(payload);
    if (!parseado.success) {
      responder(ack, fallo('MENSAJE_INVALIDO', primerErrorZod(parseado.error)));
      return;
    }
    const sesion = buscarSesion(socket);
    if (sesion === undefined) {
      responder(ack, fallo('SESION_REQUERIDA', 'Primero hay que crear o unirse a una sala.'));
      return;
    }
    const sala = buscarSala(sesion);
    if (sala?.estado === null || sala === undefined) {
      responder(ack, fallo('PARTIDA_NO_INICIADA', 'La partida todavía no comenzó.'));
      return;
    }
    let nuevoEstado: EstadoPartida;
    try {
      nuevoEstado = aplicarAccion(sala.estado, aAccionJugador(parseado.data.accion, sesion.jugador));
    } catch (error) {
      responder(ack, fallo('ACCION_INVALIDA', obtenerError(error)));
      return;
    }
    sala.estado = nuevoEstado;
    tocarSala(sala);
    emitirEstado(sala);
    if (nuevoEstado.fase === 'entre-rondas') {
      for (const jugador of sala.jugadores) {
        if (jugador !== null) jugador.listoParaRonda = null;
      }
      programarRepartoAutomatico(sala, nuevoEstado.ronda);
    }
    responder(ack, exito({ aplicada: true }));
  }

  function manejarLista(
    socket: SocketTruco,
    payload: unknown,
    ack: Ack<{ ronda: number; yaEstabaListo: boolean }>,
  ): void {
    const parseado = listaSchema.safeParse(payload);
    if (!parseado.success) {
      responder(ack, fallo('MENSAJE_INVALIDO', primerErrorZod(parseado.error)));
      return;
    }
    const sesion = buscarSesion(socket);
    if (sesion === undefined) {
      responder(ack, fallo('SESION_REQUERIDA', 'Primero hay que crear o unirse a una sala.'));
      return;
    }
    const sala = buscarSala(sesion);
    if (sala?.estado === null || sala === undefined) {
      responder(ack, fallo('PARTIDA_NO_INICIADA', 'La partida todavía no comenzó.'));
      return;
    }
    if (sala.estado.fase !== 'entre-rondas') {
      responder(ack, fallo('FASE_INVALIDA', 'ronda:lista solo se acepta entre rondas.'));
      return;
    }
    if (parseado.data.ronda !== sala.estado.ronda) {
      responder(ack, fallo('RONDA_DESACTUALIZADA', 'El número no coincide con la ronda pendiente.'));
      return;
    }
    tocarSala(sala);
    if (sesion.listoParaRonda === sala.estado.ronda) {
      responder(ack, exito({ ronda: sala.estado.ronda, yaEstabaListo: true }));
      return;
    }
    sesion.listoParaRonda = sala.estado.ronda;
    emitirAviso(sala, sesion.jugador === 0 ? 1 : 0, {
      tipo: 'listo',
      ronda: sala.estado.ronda,
    });
    const ambosListos = sala.jugadores.every(
      (jugador) => jugador !== null && jugador.listoParaRonda === sala.estado?.ronda,
    ) && ambosConectados(sala);
    const ronda = sala.estado.ronda;
    responder(ack, exito({ ronda, yaEstabaListo: false }));
    if (ambosListos) repartirSiguienteRonda(sala);
  }

  function manejarConexion(socket: SocketTruco): void {
    if (cerrado) {
      socket.disconnect(true);
      return;
    }
    socket.on('sala:crear', (payload, ack) => manejarCrearSala(socket, payload, ack));
    socket.on('sala:unirse', (payload, ack) => manejarUnirse(socket, payload, ack));
    socket.on('partida:reconectar', (payload, ack) => manejarReconectar(socket, payload, ack));
    socket.on('partida:accion', (payload, ack) => manejarAccion(socket, payload, ack));
    socket.on('ronda:lista', (payload, ack) => manejarLista(socket, payload, ack));
    socket.on('disconnect', () => notificarRivalDesconectado(socket));
  }

  io.on('connection', manejarConexion);

  return {
    cerrar(): void {
      if (cerrado) return;
      cerrado = true;
      clearInterval(timerLimpiezaLimites);
      io.off('connection', manejarConexion);
      for (const codigo of salas.keys()) eliminarSala(codigo);
    },
  };
}
