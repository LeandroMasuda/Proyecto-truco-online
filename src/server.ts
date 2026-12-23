import { createServer } from 'node:http';
import { Server } from 'socket.io';
import { crearServidorTruco } from './servidor.ts';

const port = Number(process.env.PORT ?? 3000);
if (!Number.isInteger(port) || port < 0 || port > 65535) {
  throw new Error('PORT debe ser un puerto entre 0 y 65535.');
}

const httpServer = createServer();
const io = new Server(httpServer);
const repartoAutomaticoMs = process.env.TRUCO_REPARTO_MS === undefined
  ? undefined
  : Number(process.env.TRUCO_REPARTO_MS);
const control = crearServidorTruco(
  io,
  repartoAutomaticoMs === undefined ? {} : { repartoAutomaticoMs },
);

httpServer.listen(port, () => {
  const address = httpServer.address();
  const actualPort = typeof address === 'object' && address !== null ? address.port : port;
  console.log(`Servidor de truco escuchando en el puerto ${actualPort}.`);
});

function cerrar(): void {
  control.cerrar();
  io.close();
}

process.once('SIGINT', cerrar);
process.once('SIGTERM', cerrar);
