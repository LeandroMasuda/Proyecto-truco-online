import { readFile, stat } from 'node:fs/promises';
import { extname, isAbsolute, relative, resolve, sep } from 'node:path';
import type { IncomingMessage, ServerResponse } from 'node:http';

const TIPOS_CONTENIDO: Record<string, string> = {
  '.css': 'text/css; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.ico': 'image/x-icon',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.webmanifest': 'application/manifest+json',
  '.woff2': 'font/woff2',
};

function responder(
  response: ServerResponse,
  estado: number,
  tipo: string,
  cuerpo: string,
  esHead: boolean,
): void {
  response.writeHead(estado, {
    'Content-Type': tipo,
    'X-Content-Type-Options': 'nosniff',
    'Cache-Control': 'no-store',
  });
  response.end(esHead ? undefined : cuerpo);
}

function esNoEncontrado(error: unknown): boolean {
  return typeof error === 'object' && error !== null && 'code' in error
    && (error.code === 'ENOENT' || error.code === 'ENOTDIR');
}

async function servirSolicitud(
  request: IncomingMessage,
  response: ServerResponse,
  directorioWeb: string,
): Promise<void> {
  const metodo = request.method ?? 'GET';
  const esHead = metodo === 'HEAD';
  if (metodo !== 'GET' && !esHead) {
    response.setHeader('Allow', 'GET, HEAD');
    responder(response, 405, 'text/plain; charset=utf-8', 'Método no permitido.', false);
    return;
  }

  let ruta: string;
  try {
    ruta = decodeURIComponent(new URL(request.url ?? '/', 'http://localhost').pathname);
  } catch {
    responder(response, 400, 'text/plain; charset=utf-8', 'Ruta inválida.', esHead);
    return;
  }

  if (ruta === '/healthz') {
    responder(response, 200, 'application/json; charset=utf-8', '{"ok":true}', esHead);
    return;
  }

  const archivo = resolve(directorioWeb, `.${ruta}`);
  const relativo = relative(directorioWeb, archivo);
  if (relativo === '..' || relativo.startsWith(`..${sep}`) || isAbsolute(relativo)) {
    responder(response, 404, 'text/plain; charset=utf-8', 'No encontrado.', esHead);
    return;
  }

  let destino = archivo;
  try {
    const informacion = await stat(destino);
    if (informacion.isDirectory()) destino = resolve(destino, 'index.html');
    else if (!informacion.isFile()) {
      responder(response, 404, 'text/plain; charset=utf-8', 'No encontrado.', esHead);
      return;
    }
  } catch (error) {
    if (!esNoEncontrado(error)) {
      console.error('No se pudo consultar un archivo estático.', error);
      responder(response, 500, 'text/plain; charset=utf-8', 'Error al leer el sitio.', esHead);
      return;
    }
    if (extname(ruta) !== '') {
      responder(response, 404, 'text/plain; charset=utf-8', 'No encontrado.', esHead);
      return;
    }
    destino = resolve(directorioWeb, 'index.html');
  }

  try {
    const contenido = await readFile(destino);
    const extension = extname(destino).toLowerCase();
    const esAssetVersionado = relative(directorioWeb, destino).startsWith(`assets${sep}`);
    response.writeHead(200, {
      'Content-Type': TIPOS_CONTENIDO[extension] ?? 'application/octet-stream',
      'Content-Length': contenido.length,
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': esAssetVersionado ? 'public, max-age=31536000, immutable' : 'no-cache',
    });
    response.end(esHead ? undefined : contenido);
  } catch (error) {
    if (!esNoEncontrado(error)) {
      console.error('No se pudo leer un archivo estático.', error);
      responder(response, 500, 'text/plain; charset=utf-8', 'Error al leer el sitio.', esHead);
      return;
    }
    if (destino === resolve(directorioWeb, 'index.html')) {
      responder(
        response,
        503,
        'text/plain; charset=utf-8',
        'La web todavía no está compilada. Ejecutá npm run web:build.',
        esHead,
      );
      return;
    }
    responder(response, 404, 'text/plain; charset=utf-8', 'No encontrado.', esHead);
  }
}

export function crearManejadorWeb(directorioWeb: string) {
  const raiz = resolve(directorioWeb);
  return (request: IncomingMessage, response: ServerResponse): void => {
    void servirSolicitud(request, response, raiz).catch((error: unknown) => {
      console.error('Error inesperado sirviendo la web.', error);
      if (!response.headersSent) {
        responder(
          response,
          500,
          'text/plain; charset=utf-8',
          'Error al servir la web.',
          request.method === 'HEAD',
        );
      } else {
        response.destroy(error instanceof Error ? error : undefined);
      }
    });
  };
}
