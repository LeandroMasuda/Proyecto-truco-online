import { useCallback, useEffect, useRef, useState } from 'react';
import { io, type Socket } from 'socket.io-client';
import type { Carta } from '../../src/cartas.ts';
import type { VistaJugador } from '../../src/partida.ts';
import type {
  AccionCliente,
  AvisoRival,
  ClienteAServidor,
  Respuesta,
  ServidorACliente,
} from '../../src/servidor.ts';

const TOKEN_KEY = 'truco.token';
const CODIGO_KEY = 'truco.codigo';
const TIMEOUT_ACK_MS = 7000;

type SocketTruco = Socket<ServidorACliente, ClienteAServidor>;

function promesaAck<T>(
  emitir: (ack: (respuesta: Respuesta<T>) => void) => void,
): Promise<Respuesta<T>> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('El servidor no respondió a tiempo.')), TIMEOUT_ACK_MS);
    emitir((respuesta) => {
      clearTimeout(timer);
      resolve(respuesta);
    });
  });
}

function obtenerTokenGuardado(): string | null {
  return sessionStorage.getItem(TOKEN_KEY);
}

export function useTruco() {
  const socketRef = useRef<SocketTruco | null>(null);
  const tokenRef = useRef<string | null>(obtenerTokenGuardado());
  const vistaRef = useRef<VistaJugador | null>(null);
  const solicitudEnCurso = useRef(false);
  const [token, setToken] = useState<string | null>(tokenRef.current);
  const [codigo, setCodigo] = useState<string | null>(() => sessionStorage.getItem(CODIGO_KEY));
  const [vista, setVista] = useState<VistaJugador | null>(null);
  const [esperandoRival, setEsperandoRival] = useState(tokenRef.current !== null);
  const [conectado, setConectado] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [avisoRival, setAvisoRival] = useState<AvisoRival | null>(null);
  const [listoEnRonda, setListoEnRonda] = useState<number | null>(null);

  const borrarSesion = useCallback(() => {
    sessionStorage.removeItem(TOKEN_KEY);
    sessionStorage.removeItem(CODIGO_KEY);
    tokenRef.current = null;
    vistaRef.current = null;
    setToken(null);
    setCodigo(null);
    setVista(null);
    setEsperandoRival(false);
    setAvisoRival(null);
    setListoEnRonda(null);
  }, []);

  const ejecutarSolicitud = useCallback(async <T,>(
    enviar: () => Promise<Respuesta<T>>,
  ): Promise<T | null> => {
    const socket = socketRef.current;
    if (socket === null || !socket.connected) {
      setError('No hay conexión con el servidor.');
      return null;
    }
    if (solicitudEnCurso.current) return null;

    solicitudEnCurso.current = true;
    setOcupado(true);
    setError(null);
    try {
      const respuesta = await enviar();
      if (!respuesta.ok) {
        if (respuesta.error.codigo === 'TOKEN_INVALIDO') {
          borrarSesion();
          setError('La sesión ya no existe. Volvé a crear una sala o unite con un código.');
        } else {
          setError(respuesta.error.mensaje);
        }
        return null;
      }
      return respuesta.data;
    } catch (fallo) {
      setError(fallo instanceof Error ? fallo.message : 'No se pudo completar la solicitud.');
      return null;
    } finally {
      solicitudEnCurso.current = false;
      setOcupado(false);
    }
  }, [borrarSesion]);

  useEffect(() => {
    const url = import.meta.env.VITE_SOCKET_URL || window.location.origin;
    const socket = io(url, {
      autoConnect: false,
      transports: ['websocket'],
    }) as SocketTruco;
    socketRef.current = socket;

    const reconectarSesion = async () => {
      const tokenGuardado = tokenRef.current;
      if (tokenGuardado === null) return;
      const respuesta = await ejecutarSolicitud(() => promesaAck<{ codigo: string }>((ack) => {
        socket.emit('partida:reconectar', { token: tokenGuardado }, ack);
      }));
      if (respuesta === null) return;
      sessionStorage.setItem(CODIGO_KEY, respuesta.codigo);
      setCodigo(respuesta.codigo);
      if (vistaRef.current === null) setEsperandoRival(true);
    };

    socket.on('connect', () => {
      setConectado(true);
      void reconectarSesion();
    });
    socket.on('disconnect', () => setConectado(false));
    socket.on('connect_error', (fallo) => {
      setError(`No se pudo conectar con el servidor: ${fallo.message}`);
    });
    socket.on('partida:estado', (nuevaVista) => {
      const anterior = vistaRef.current;
      vistaRef.current = nuevaVista;
      setVista(nuevaVista);
      setEsperandoRival(false);
      if (anterior === null || anterior.ronda !== nuevaVista.ronda) {
        setListoEnRonda(null);
        setAvisoRival((actual) => actual?.tipo === 'desconectado' ? actual : { tipo: 'conectado' });
      }
    });
    socket.on('rival:estado', setAvisoRival);
    socket.connect();

    return () => {
      socket.removeAllListeners();
      socket.disconnect();
      socketRef.current = null;
    };
  }, [ejecutarSolicitud]);

  const guardarSesion = useCallback((nuevoToken: string, nuevoCodigo: string) => {
    tokenRef.current = nuevoToken;
    sessionStorage.setItem(TOKEN_KEY, nuevoToken);
    sessionStorage.setItem(CODIGO_KEY, nuevoCodigo);
    setToken(nuevoToken);
    setCodigo(nuevoCodigo);
    setEsperandoRival(vistaRef.current === null);
    setAvisoRival(null);
    setListoEnRonda(null);
  }, []);

  const crearSala = useCallback(async (objetivo: 15 | 30): Promise<void> => {
    const socket = socketRef.current;
    if (socket === null) return;
    const respuesta = await ejecutarSolicitud(() => promesaAck<{ codigo: string; token: string }>((ack) => {
      socket.emit('sala:crear', { objetivo }, ack);
    }));
    if (respuesta !== null) guardarSesion(respuesta.token, respuesta.codigo);
  }, [ejecutarSolicitud, guardarSesion]);

  const unirseSala = useCallback(async (codigoIngresado: string): Promise<void> => {
    const socket = socketRef.current;
    if (socket === null) return;
    const codigoNormalizado = codigoIngresado.trim().toUpperCase();
    const respuesta = await ejecutarSolicitud(() => promesaAck<{ token: string }>((ack) => {
      socket.emit('sala:unirse', { codigo: codigoNormalizado }, ack);
    }));
    if (respuesta !== null) guardarSesion(respuesta.token, codigoNormalizado);
  }, [ejecutarSolicitud, guardarSesion]);

  const enviarAccion = useCallback(async (accion: AccionCliente): Promise<void> => {
    const socket = socketRef.current;
    if (socket === null) return;
    await ejecutarSolicitud(() => promesaAck<{ aplicada: true }>((ack) => {
      socket.emit('partida:accion', { accion }, ack);
    }));
  }, [ejecutarSolicitud]);

  const marcarListo = useCallback(async (): Promise<void> => {
    const socket = socketRef.current;
    const ronda = vistaRef.current?.ronda;
    if (socket === null || ronda === undefined) return;
    const respuesta = await ejecutarSolicitud(() => promesaAck<{ ronda: number; yaEstabaListo: boolean }>((ack) => {
      socket.emit('ronda:lista', { ronda }, ack);
    }));
    if (respuesta !== null) setListoEnRonda(respuesta.ronda);
  }, [ejecutarSolicitud]);

  const limpiarError = useCallback(() => setError(null), []);

  return {
    token,
    codigo,
    vista,
    esperandoRival,
    conectado,
    ocupado,
    error,
    avisoRival,
    listoEnRonda,
    crearSala,
    unirseSala,
    enviarAccion,
    marcarListo,
    borrarSesion,
    limpiarError,
  };
}
