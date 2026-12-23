export type VariablesEntorno = Readonly<Record<string, string | undefined>>;

export interface LimitePorIp {
  maximo: number;
  ventanaMs: number;
}

export interface ConfiguracionServidor {
  puerto: number;
  origenesPermitidos: string[];
  repartoAutomaticoMs: number;
  cabeceraIpCliente?: string;
  limiteCreacionSala: LimitePorIp;
  limiteIntentosUnion: LimitePorIp;
}

const ORIGENES_DESARROLLO = [
  'http://localhost:3000',
  'http://127.0.0.1:3000',
  'http://localhost:5173',
  'http://127.0.0.1:5173',
];
const VENTANA_LIMITES_MS = 60_000;
const MAXIMO_TIMEOUT_MS = 2_147_483_647;

function leerEntero(
  entorno: VariablesEntorno,
  nombre: string,
  predeterminado: number,
  minimo: number,
  maximo = Number.MAX_SAFE_INTEGER,
): number {
  const texto = entorno[nombre] ?? String(predeterminado);
  if (!/^\d+$/.test(texto.trim())) {
    throw new Error(`${nombre} debe ser un número entero.`);
  }
  const valor = Number(texto);
  if (!Number.isSafeInteger(valor) || valor < minimo || valor > maximo) {
    throw new Error(`${nombre} debe estar entre ${minimo} y ${maximo}.`);
  }
  return valor;
}

function leerOrigenesPermitidos(entorno: VariablesEntorno): string[] {
  const valor = entorno.ALLOWED_ORIGINS;
  if (valor === undefined) return [...ORIGENES_DESARROLLO];
  if (valor.trim() === '') return [];

  const origenes = valor.split(',').map((elemento) => {
    const texto = elemento.trim();
    let url: URL;
    try {
      url = new URL(texto);
    } catch {
      throw new Error(`ALLOWED_ORIGINS contiene un origen inválido: "${texto}".`);
    }
    if (
      (url.protocol !== 'http:' && url.protocol !== 'https:')
      || url.username !== ''
      || url.password !== ''
      || url.pathname !== '/'
      || url.search !== ''
      || url.hash !== ''
    ) {
      throw new Error(`ALLOWED_ORIGINS debe contener orígenes HTTP(S), sin rutas: "${texto}".`);
    }
    return url.origin;
  });
  return [...new Set(origenes)];
}

export function leerConfiguracionServidor(entorno: VariablesEntorno): ConfiguracionServidor {
  const cabeceraIp = entorno.TRUCO_CABECERA_IP_CLIENTE?.trim().toLowerCase();
  if (cabeceraIp !== undefined && cabeceraIp !== '' && !/^[a-z0-9-]+$/.test(cabeceraIp)) {
    throw new Error('TRUCO_CABECERA_IP_CLIENTE debe ser un nombre de cabecera HTTP válido.');
  }
  return {
    puerto: leerEntero(entorno, 'PORT', 3000, 0, 65535),
    origenesPermitidos: leerOrigenesPermitidos(entorno),
    repartoAutomaticoMs: leerEntero(entorno, 'TRUCO_REPARTO_MS', 4000, 0, MAXIMO_TIMEOUT_MS),
    ...(cabeceraIp === undefined || cabeceraIp === '' ? {} : { cabeceraIpCliente: cabeceraIp }),
    limiteCreacionSala: {
      maximo: leerEntero(entorno, 'TRUCO_CREAR_SALA_MAX_POR_MINUTO', 5, 1),
      ventanaMs: VENTANA_LIMITES_MS,
    },
    limiteIntentosUnion: {
      maximo: leerEntero(entorno, 'TRUCO_UNIR_SALA_MAX_POR_MINUTO', 10, 1),
      ventanaMs: VENTANA_LIMITES_MS,
    },
  };
}

export function origenPermitido(
  origen: string | undefined,
  origenesPermitidos: readonly string[],
): boolean {
  return origen === undefined || origenesPermitidos.includes(origen);
}
