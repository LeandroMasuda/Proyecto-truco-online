import { crearMazo, type Carta } from './cartas.ts';
import { envido, ganadorRonda, compararCartas, type Jugador, type Resultado } from './reglas.ts';

export type Objetivo = 15 | 30;
export type NivelTruco = 1 | 2 | 3 | 4;
export type CantoTruco = 'truco' | 'retruco' | 'vale-cuatro';
export type CantoEnvido = 'envido' | 'real-envido' | 'falta-envido';
export type Fase = 'jugando-baza' | 'esperando-truco' | 'esperando-envido' | 'entre-rondas' | 'partida-terminada';

export interface Baza {
  cartas: [Carta | null, Carta | null];
  resultado: Resultado | undefined;
}

export interface TrucoPendiente {
  nivelPropuesto: Exclude<NivelTruco, 1>;
  cantadoPor: Jugador;
  debeResponder: Jugador;
  puntosAlNoQuerer: NivelTruco;
}

export interface EnvidoPendiente {
  cantos: CantoEnvido[];
  cantadoPor: Jugador;
  debeResponder: Jugador;
  puntosAlNoQuerer: number;
}

export type ResultadoEnvido =
  | { tipo: 'querido'; ganador: Jugador; tantosGanador: number; puntos: number }
  | { tipo: 'no-querido'; ganador: Jugador; puntos: number };

export interface EstadoPartida {
  objetivo: Objetivo;
  tantos: [number, number];
  ronda: number;
  mano: Jugador;
  fase: Fase;
  manosOriginales: [Carta[], Carta[]];
  cartasRestantes: [Carta[], Carta[]];
  historialBazas: Baza[];
  turno: Jugador;
  nivelTrucoAceptado: NivelTruco;
  quienPuedeSubirTruco: Jugador | null;
  trucoPendiente: TrucoPendiente | null;
  envidoCerrado: boolean;
  envidoPendiente: EnvidoPendiente | null;
  resultadoEnvido: ResultadoEnvido | null;
  ganadorRonda: Jugador | null;
  ganadorPartida: Jugador | null;
}

export type AccionJugador =
  | { tipo: 'jugar-carta'; jugador: Jugador; carta: Carta }
  | { tipo: 'cantar-truco'; jugador: Jugador; canto: CantoTruco }
  | { tipo: 'responder-truco'; jugador: Jugador; acepta: boolean }
  | { tipo: 'cantar-envido'; jugador: Jugador; canto: CantoEnvido }
  | { tipo: 'responder-envido'; jugador: Jugador; acepta: boolean }
  | { tipo: 'irse-al-mazo'; jugador: Jugador };

export type AccionSistema = { tipo: 'repartir'; manos: [Carta[], Carta[]] };
export type Accion = AccionJugador | AccionSistema;

export interface VistaJugador {
  jugador: Jugador;
  objetivo: Objetivo;
  tantos: [number, number];
  ronda: number;
  mano: Jugador;
  fase: Fase;
  turno: Jugador;
  cartasOriginalesPropias: Carta[];
  cartasPropiasSinJugar: Carta[];
  cartasRivalSinJugar: number;
  historialBazas: Baza[];
  nivelTrucoAceptado: NivelTruco;
  quienPuedeSubirTruco: Jugador | null;
  trucoPendiente: TrucoPendiente | null;
  envidoCerrado: boolean;
  envidoPendiente: EnvidoPendiente | null;
  resultadoEnvido: ResultadoEnvido | null;
  ganadorRonda: Jugador | null;
  ganadorPartida: Jugador | null;
}

const otro = (jugador: Jugador): Jugador => jugador === 0 ? 1 : 0;
const copiarCarta = (carta: Carta): Carta => ({ ...carta });
const mismaCarta = (a: Carta, b: Carta): boolean => a.numero === b.numero && a.palo === b.palo;
const siguienteNivel = (nivel: NivelTruco): Exclude<NivelTruco, 1> | undefined =>
  nivel === 1 ? 2 : nivel === 2 ? 3 : nivel === 3 ? 4 : undefined;

function exigir(condicion: unknown, mensaje: string): asserts condicion {
  if (!condicion) throw new Error(mensaje);
}

function clonarManos(manos: [Carta[], Carta[]]): [Carta[], Carta[]] {
  return [manos[0].map(copiarCarta), manos[1].map(copiarCarta)];
}

function validarReparto(manos: [Carta[], Carta[]]): void {
  exigir(Array.isArray(manos) && manos.length === 2, 'El reparto debe contener las manos de dos jugadores.');
  exigir(manos[0].length === 3 && manos[1].length === 3, 'Cada jugador debe recibir exactamente 3 cartas.');
  const mazo = crearMazo();
  const seisCartas = [...manos[0], ...manos[1]];
  for (const carta of seisCartas) {
    exigir(mazo.some((valida) => mismaCarta(valida, carta)), 'El reparto contiene una carta inválida.');
  }
  exigir(new Set(seisCartas.map((carta) => `${carta.numero}-${carta.palo}`)).size === 6,
    'No puede haber cartas repetidas en el reparto.');
}

function nuevaBaza(): Baza {
  return { cartas: [null, null], resultado: undefined };
}

export function crearPartida(
  objetivo: Objetivo,
  manos: [Carta[], Carta[]],
  mano: Jugador,
): EstadoPartida {
  exigir(objetivo === 15 || objetivo === 30, 'El objetivo debe ser 15 o 30 puntos.');
  exigir(mano === 0 || mano === 1, 'La mano debe ser el jugador 0 o 1.');
  validarReparto(manos);
  const originales = clonarManos(manos);
  return {
    objetivo,
    tantos: [0, 0],
    ronda: 1,
    mano,
    fase: 'jugando-baza',
    manosOriginales: originales,
    cartasRestantes: clonarManos(originales),
    historialBazas: [nuevaBaza()],
    turno: mano,
    nivelTrucoAceptado: 1,
    quienPuedeSubirTruco: null,
    trucoPendiente: null,
    envidoCerrado: false,
    envidoPendiente: null,
    resultadoEnvido: null,
    ganadorRonda: null,
    ganadorPartida: null,
  };
}

function clonarEstado(estado: EstadoPartida): EstadoPartida {
  return {
    ...estado,
    tantos: [...estado.tantos],
    manosOriginales: clonarManos(estado.manosOriginales),
    cartasRestantes: clonarManos(estado.cartasRestantes),
    historialBazas: estado.historialBazas.map((baza) => ({
      cartas: [
        baza.cartas[0] === null ? null : copiarCarta(baza.cartas[0]),
        baza.cartas[1] === null ? null : copiarCarta(baza.cartas[1]),
      ],
      resultado: baza.resultado,
    })),
    trucoPendiente: estado.trucoPendiente === null ? null : { ...estado.trucoPendiente },
    envidoPendiente: estado.envidoPendiente === null
      ? null
      : { ...estado.envidoPendiente, cantos: [...estado.envidoPendiente.cantos] },
    resultadoEnvido: estado.resultadoEnvido === null ? null : { ...estado.resultadoEnvido },
  };
}

function faseActiva(estado: EstadoPartida): Fase {
  if (estado.envidoPendiente !== null) return 'esperando-envido';
  if (estado.trucoPendiente !== null) return 'esperando-truco';
  return 'jugando-baza';
}

function sumarPuntos(
  estado: EstadoPartida,
  jugador: Jugador,
  puntos: number,
): void {
  estado.tantos[jugador] += puntos;
  if (estado.tantos[jugador] >= estado.objetivo) {
    estado.ganadorPartida = jugador;
    estado.fase = 'partida-terminada';
    estado.trucoPendiente = null;
    estado.envidoPendiente = null;
  }
}

function finalizarRonda(estado: EstadoPartida, ganador: Jugador, puntos: number): void {
  estado.ganadorRonda = ganador;
  estado.trucoPendiente = null;
  estado.envidoPendiente = null;
  sumarPuntos(estado, ganador, puntos);
  if (estado.fase !== 'partida-terminada') estado.fase = 'entre-rondas';
}

function validarJugadorActivo(estado: EstadoPartida, jugador: Jugador): void {
  exigir(jugador === 0 || jugador === 1, 'Jugador inválido.');
  exigir(estado.fase !== 'partida-terminada', 'La partida ya terminó.');
  exigir(estado.fase !== 'entre-rondas', 'Hay que repartir la próxima ronda antes de jugar.');
}

function valorCantosAceptados(cantos: readonly CantoEnvido[]): number {
  return cantos.reduce((total, canto) => total + (canto === 'envido' ? 2 : canto === 'real-envido' ? 3 : 0), 0);
}

function valorFaltaEnvido(estado: EstadoPartida, ganador: Jugador): number {
  const mayorPuntaje = Math.max(...estado.tantos);
  if (estado.objetivo === 30 && estado.tantos[0] < 15 && estado.tantos[1] < 15) {
    return estado.objetivo - estado.tantos[ganador];
  }
  return estado.objetivo - mayorPuntaje;
}

function puntosEnvidoAceptado(estado: EstadoPartida, cantos: readonly CantoEnvido[], ganador: Jugador): number {
  if (cantos.includes('falta-envido')) return valorFaltaEnvido(estado, ganador);
  return valorCantosAceptados(cantos);
}

function ganadorEnvido(estado: EstadoPartida): Jugador {
  const puntos0 = envido(estado.manosOriginales[0]);
  const puntos1 = envido(estado.manosOriginales[1]);
  if (puntos0 === puntos1) return estado.mano;
  return puntos0 > puntos1 ? 0 : 1;
}

function validarSiguienteCantoEnvido(cantos: readonly CantoEnvido[], nuevo: CantoEnvido): void {
  exigir(!cantos.includes('falta-envido'), 'No se puede cantar después de falta envido.');
  const cantidadEnvido = cantos.filter((canto) => canto === 'envido').length;
  const cantidadReal = cantos.filter((canto) => canto === 'real-envido').length;
  exigir(nuevo !== 'envido' || cantidadEnvido < 2, 'Solo se pueden cantar dos envidos.');
  exigir(nuevo !== 'envido' || cantidadReal === 0, 'No se puede cantar envido después de real envido.');
  exigir(nuevo !== 'real-envido' || cantidadReal < 1, 'Solo se puede cantar un real envido.');
}

function puntosRechazoEnvido(cantosPrevios: readonly CantoEnvido[]): number {
  const acumulado = valorCantosAceptados(cantosPrevios);
  return acumulado === 0 ? 1 : acumulado;
}

function validarPuedeCantarEnvido(estado: EstadoPartida, jugador: Jugador): void {
  exigir(!estado.envidoCerrado, 'El envido ya está cerrado en esta ronda.');
  exigir(estado.historialBazas.length === 1, 'El envido solo se puede cantar en la primera baza.');
  if (estado.envidoPendiente !== null) {
    exigir(estado.envidoPendiente.debeResponder === jugador, 'No le corresponde responder el envido a ese jugador.');
    return;
  }
  exigir(estado.historialBazas[0].cartas[jugador] === null, 'No se puede cantar envido después de jugar una carta.');
  if (estado.trucoPendiente !== null) {
    exigir(estado.trucoPendiente.debeResponder === jugador,
      'Solo quien debe responder el truco puede interrumpirlo para cantar envido.');
  } else {
    exigir(estado.turno === jugador, 'No es el turno de ese jugador.');
  }
}

function cantarEnvido(estado: EstadoPartida, jugador: Jugador, canto: CantoEnvido): void {
  validarPuedeCantarEnvido(estado, jugador);
  if (estado.envidoPendiente === null) {
    estado.envidoPendiente = {
      cantos: [canto],
      cantadoPor: jugador,
      debeResponder: otro(jugador),
      puntosAlNoQuerer: 1,
    };
  } else {
    const pendiente = estado.envidoPendiente;
    exigir(pendiente.debeResponder === jugador, 'No le corresponde responder el envido a ese jugador.');
    validarSiguienteCantoEnvido(pendiente.cantos, canto);
    estado.envidoPendiente = {
      cantos: [...pendiente.cantos, canto],
      cantadoPor: jugador,
      debeResponder: pendiente.cantadoPor,
      puntosAlNoQuerer: puntosRechazoEnvido(pendiente.cantos),
    };
  }
  estado.fase = 'esperando-envido';
}

function responderEnvido(estado: EstadoPartida, jugador: Jugador, acepta: boolean): void {
  const pendiente = estado.envidoPendiente;
  exigir(pendiente !== null, 'No hay un envido pendiente para responder.');
  exigir(pendiente.debeResponder === jugador, 'No le corresponde responder el envido a ese jugador.');
  estado.envidoPendiente = null;
  estado.envidoCerrado = true;
  if (!acepta) {
    estado.resultadoEnvido = {
      tipo: 'no-querido',
      ganador: pendiente.cantadoPor,
      puntos: pendiente.puntosAlNoQuerer,
    };
    sumarPuntos(estado, pendiente.cantadoPor, pendiente.puntosAlNoQuerer);
  } else {
    const ganador = ganadorEnvido(estado);
    const puntos = puntosEnvidoAceptado(estado, pendiente.cantos, ganador);
    estado.resultadoEnvido = {
      tipo: 'querido',
      ganador,
      tantosGanador: envido(estado.manosOriginales[ganador]),
      puntos,
    };
    sumarPuntos(estado, ganador, puntos);
  }
  if (estado.fase !== 'partida-terminada') estado.fase = faseActiva(estado);
}

function cantarTruco(estado: EstadoPartida, jugador: Jugador, canto: CantoTruco): void {
  exigir(estado.envidoPendiente === null, 'Hay que resolver el envido antes de cantar truco.');
  const pendiente = estado.trucoPendiente;
  if (pendiente !== null) {
    exigir(pendiente.debeResponder === jugador, 'No le corresponde responder el truco a ese jugador.');
    const nivelSiguiente = siguienteNivel(pendiente.nivelPropuesto);
    const cantoEsperado = pendiente.nivelPropuesto === 2 ? 'retruco' : 'vale-cuatro';
    exigir(nivelSiguiente !== undefined && canto === cantoEsperado,
      'Para subir un truco pendiente, hay que aceptar y cantar el siguiente nivel.');
    estado.nivelTrucoAceptado = pendiente.nivelPropuesto;
    estado.quienPuedeSubirTruco = jugador;
    estado.envidoCerrado = true;
    estado.trucoPendiente = {
      nivelPropuesto: nivelSiguiente,
      cantadoPor: jugador,
      debeResponder: pendiente.cantadoPor,
      puntosAlNoQuerer: pendiente.nivelPropuesto,
    };
    estado.fase = 'esperando-truco';
    return;
  }

  exigir(estado.fase === 'jugando-baza', 'No se puede cantar truco en esta fase.');
  exigir(estado.turno === jugador, 'No es el turno de ese jugador.');
  const nivel = canto === 'truco' ? 2 : canto === 'retruco' ? 3 : 4;
  exigir(siguienteNivel(estado.nivelTrucoAceptado) === nivel, 'El canto no corresponde al nivel de truco actual.');
  if (nivel > 2) {
    exigir(estado.quienPuedeSubirTruco === jugador, 'Solo quien aceptó el canto anterior puede subir el truco.');
  }
  estado.trucoPendiente = {
    nivelPropuesto: nivel,
    cantadoPor: jugador,
    debeResponder: otro(jugador),
    puntosAlNoQuerer: estado.nivelTrucoAceptado,
  };
  estado.fase = 'esperando-truco';
}

function responderTruco(estado: EstadoPartida, jugador: Jugador, acepta: boolean): void {
  const pendiente = estado.trucoPendiente;
  exigir(pendiente !== null, 'No hay un truco pendiente para responder.');
  exigir(estado.envidoPendiente === null, 'Hay que resolver el envido antes de responder el truco.');
  exigir(pendiente.debeResponder === jugador, 'No le corresponde responder el truco a ese jugador.');
  estado.trucoPendiente = null;
  estado.envidoCerrado = true;
  if (!acepta) {
    finalizarRonda(estado, pendiente.cantadoPor, pendiente.puntosAlNoQuerer);
    return;
  }
  estado.nivelTrucoAceptado = pendiente.nivelPropuesto;
  estado.quienPuedeSubirTruco = pendiente.nivelPropuesto === 4 ? null : jugador;
  estado.fase = 'jugando-baza';
}

function jugarCarta(estado: EstadoPartida, jugador: Jugador, carta: Carta): void {
  exigir(estado.fase === 'jugando-baza', 'No se puede jugar una carta mientras hay un canto pendiente.');
  exigir(estado.turno === jugador, 'No es el turno de ese jugador.');
  exigir(estado.historialBazas.length <= 3, 'La ronda ya no admite más bazas.');
  const manoRestante = estado.cartasRestantes[jugador];
  const indice = manoRestante.findIndex((enMano) => mismaCarta(enMano, carta));
  exigir(indice !== -1, 'El jugador no tiene esa carta sin jugar.');
  const baza = estado.historialBazas[estado.historialBazas.length - 1];
  exigir(baza.cartas[jugador] === null, 'Ese jugador ya jugó en esta baza.');
  manoRestante.splice(indice, 1);
  baza.cartas[jugador] = copiarCarta(carta);
  if (estado.historialBazas.length === 1 && baza.cartas[0] !== null && baza.cartas[1] !== null) {
    estado.envidoCerrado = true;
  }
  if (baza.cartas[0] === null || baza.cartas[1] === null) {
    estado.turno = otro(jugador);
    return;
  }

  baza.resultado = compararCartas(baza.cartas[0], baza.cartas[1]);
  const resultados = estado.historialBazas
    .map((resuelta) => resuelta.resultado)
    .filter((resultado): resultado is Resultado => resultado !== undefined);
  const ganador = ganadorRonda(resultados, estado.mano);
  if (ganador !== undefined) {
    finalizarRonda(estado, ganador, estado.nivelTrucoAceptado);
    return;
  }
  if (estado.historialBazas.length === 3) {
    throw new Error('No se pudo determinar el ganador después de la tercera baza.');
  }
  estado.historialBazas.push(nuevaBaza());
  estado.turno = baza.resultado === null ? estado.mano : baza.resultado;
}

function irseAlMazo(estado: EstadoPartida, jugador: Jugador): void {
  if (estado.envidoPendiente !== null) {
    exigir(estado.envidoPendiente.debeResponder === jugador, 'No le corresponde actuar a ese jugador.');
  } else if (estado.trucoPendiente !== null) {
    exigir(estado.trucoPendiente.debeResponder === jugador, 'No le corresponde actuar a ese jugador.');
  } else {
    exigir(estado.turno === jugador, 'No es el turno de ese jugador.');
  }

  if (estado.envidoPendiente !== null) {
    const pendiente = estado.envidoPendiente;
    estado.envidoPendiente = null;
    estado.envidoCerrado = true;
    estado.resultadoEnvido = {
      tipo: 'no-querido',
      ganador: pendiente.cantadoPor,
      puntos: pendiente.puntosAlNoQuerer,
    };
    sumarPuntos(estado, pendiente.cantadoPor, pendiente.puntosAlNoQuerer);
    if (estado.fase === 'partida-terminada') return;
  }
  finalizarRonda(estado, otro(jugador), estado.nivelTrucoAceptado);
}

function repartir(estado: EstadoPartida, manos: [Carta[], Carta[]]): EstadoPartida {
  exigir(estado.fase === 'entre-rondas', 'Solo se puede repartir entre rondas.');
  validarReparto(manos);
  const copia = clonarEstado(estado);
  copia.ronda += 1;
  copia.mano = otro(estado.mano);
  copia.fase = 'jugando-baza';
  copia.manosOriginales = clonarManos(manos);
  copia.cartasRestantes = clonarManos(manos);
  copia.historialBazas = [nuevaBaza()];
  copia.turno = copia.mano;
  copia.nivelTrucoAceptado = 1;
  copia.quienPuedeSubirTruco = null;
  copia.trucoPendiente = null;
  copia.envidoCerrado = false;
  copia.envidoPendiente = null;
  copia.resultadoEnvido = null;
  copia.ganadorRonda = null;
  return copia;
}

export function aplicarAccion(estado: EstadoPartida, accion: Accion): EstadoPartida {
  exigir(estado.fase !== 'partida-terminada', 'La partida ya terminó.');
  if (accion.tipo === 'repartir') return repartir(estado, accion.manos);
  validarJugadorActivo(estado, accion.jugador);
  const copia = clonarEstado(estado);
  switch (accion.tipo) {
    case 'jugar-carta':
      jugarCarta(copia, accion.jugador, accion.carta);
      break;
    case 'cantar-truco':
      cantarTruco(copia, accion.jugador, accion.canto);
      break;
    case 'responder-truco':
      responderTruco(copia, accion.jugador, accion.acepta);
      break;
    case 'cantar-envido':
      cantarEnvido(copia, accion.jugador, accion.canto);
      break;
    case 'responder-envido':
      responderEnvido(copia, accion.jugador, accion.acepta);
      break;
    case 'irse-al-mazo':
      irseAlMazo(copia, accion.jugador);
      break;
  }
  return copia;
}

function copiarBazas(bazas: readonly Baza[]): Baza[] {
  return bazas.map((baza) => ({
    cartas: [
      baza.cartas[0] === null ? null : copiarCarta(baza.cartas[0]),
      baza.cartas[1] === null ? null : copiarCarta(baza.cartas[1]),
    ],
    resultado: baza.resultado,
  }));
}

export function verPartida(estado: EstadoPartida, jugador: Jugador): VistaJugador {
  exigir(jugador === 0 || jugador === 1, 'Jugador inválido.');
  const rival = otro(jugador);
  return {
    jugador,
    objetivo: estado.objetivo,
    tantos: [...estado.tantos],
    ronda: estado.ronda,
    mano: estado.mano,
    fase: estado.fase,
    turno: estado.turno,
    cartasOriginalesPropias: estado.manosOriginales[jugador].map(copiarCarta),
    cartasPropiasSinJugar: estado.cartasRestantes[jugador].map(copiarCarta),
    cartasRivalSinJugar: estado.cartasRestantes[rival].length,
    historialBazas: copiarBazas(estado.historialBazas),
    nivelTrucoAceptado: estado.nivelTrucoAceptado,
    quienPuedeSubirTruco: estado.quienPuedeSubirTruco,
    trucoPendiente: estado.trucoPendiente === null ? null : { ...estado.trucoPendiente },
    envidoCerrado: estado.envidoCerrado,
    envidoPendiente: estado.envidoPendiente === null
      ? null
      : { ...estado.envidoPendiente, cantos: [...estado.envidoPendiente.cantos] },
    resultadoEnvido: estado.resultadoEnvido === null ? null : { ...estado.resultadoEnvido },
    ganadorRonda: estado.ganadorRonda,
    ganadorPartida: estado.ganadorPartida,
  };
}
