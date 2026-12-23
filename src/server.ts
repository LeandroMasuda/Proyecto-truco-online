import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';
import { Server } from 'socket.io';
import { leerConfiguracionServidor, origenPermitido } from './configuracionServidor.ts';
import { crearServidorTruco } from './servidor.ts';
import { crearManejadorWeb } from './servidorWeb.ts';

const configuracion = leerConfiguracionServidor(process.env);
const directorioWeb = fileURLToPath(new URL('../web/dist/', import.meta.url));

const httpServer = createServer(crearManejadorWeb(directorioWeb));
const io = new Server(httpServer, {
  cors: { origin: configuracion.origenesPermitidos },
  allowRequest: (request, callback) => {
    callback(null, origenPermitido(request.headers.origin, configuracion.origenesPermitidos));
  },
});
const control = crearServidorTruco(io, {
  repartoAutomaticoMs: configuracion.repartoAutomaticoMs,
  cabeceraIpCliente: configuracion.cabeceraIpCliente,
  limiteCreacionSala: configuracion.limiteCreacionSala,
  limiteIntentosUnion: configuracion.limiteIntentosUnion,
});

httpServer.listen(configuracion.puerto, () => {
  const address = httpServer.address();
  const actualPort = typeof address === 'object' && address !== null
    ? address.port
    : configuracion.puerto;
  console.log(`Servidor de truco escuchando en el puerto ${actualPort}.`);
});

function cerrar(): void {
  control.cerrar();
  io.close();
}

process.once('SIGINT', cerrar);
process.once('SIGTERM', cerrar);
