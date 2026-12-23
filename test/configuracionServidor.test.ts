import { test } from 'node:test';
import assert from 'node:assert/strict';
import { leerConfiguracionServidor, origenPermitido } from '../src/configuracionServidor.ts';

test('usa valores de desarrollo y límites por defecto', () => {
  assert.deepEqual(leerConfiguracionServidor({}), {
    puerto: 3000,
    origenesPermitidos: [
      'http://localhost:3000',
      'http://127.0.0.1:3000',
      'http://localhost:5173',
      'http://127.0.0.1:5173',
    ],
    repartoAutomaticoMs: 4000,
    limiteCreacionSala: { maximo: 5, ventanaMs: 60_000 },
    limiteIntentosUnion: { maximo: 10, ventanaMs: 60_000 },
  });
});

test('lee el puerto, orígenes, pausa y umbrales configurables', () => {
  assert.deepEqual(leerConfiguracionServidor({
    PORT: '8080',
    ALLOWED_ORIGINS: 'https://truco.example, https://otro.example/',
    TRUCO_REPARTO_MS: '2500',
    TRUCO_CABECERA_IP_CLIENTE: ' X-Real-IP ',
    TRUCO_CREAR_SALA_MAX_POR_MINUTO: '3',
    TRUCO_UNIR_SALA_MAX_POR_MINUTO: '7',
  }), {
    puerto: 8080,
    origenesPermitidos: ['https://truco.example', 'https://otro.example'],
    repartoAutomaticoMs: 2500,
    cabeceraIpCliente: 'x-real-ip',
    limiteCreacionSala: { maximo: 3, ventanaMs: 60_000 },
    limiteIntentosUnion: { maximo: 7, ventanaMs: 60_000 },
  });
});

test('rechaza configuración numérica u origen inválidos', () => {
  assert.throws(() => leerConfiguracionServidor({ PORT: '3000.5' }), /PORT debe ser un número entero/);
  assert.throws(
    () => leerConfiguracionServidor({ ALLOWED_ORIGINS: 'https://truco.example/juego' }),
    /ALLOWED_ORIGINS debe contener orígenes HTTP\(S\), sin rutas/,
  );
  assert.throws(
    () => leerConfiguracionServidor({ TRUCO_UNIR_SALA_MAX_POR_MINUTO: '0' }),
    /TRUCO_UNIR_SALA_MAX_POR_MINUTO debe estar entre 1/,
  );
  assert.throws(
    () => leerConfiguracionServidor({ TRUCO_CABECERA_IP_CLIENTE: 'x-real-ip:forged' }),
    /TRUCO_CABECERA_IP_CLIENTE debe ser un nombre de cabecera HTTP válido/,
  );
  assert.throws(
    () => leerConfiguracionServidor({ TRUCO_REPARTO_MS: '2147483648' }),
    /TRUCO_REPARTO_MS debe estar entre 0 y 2147483647/,
  );
});

test('solo autoriza los orígenes configurados y permite clientes sin Origin', () => {
  const permitidos = ['https://truco.example'];
  assert.equal(origenPermitido('https://truco.example', permitidos), true);
  assert.equal(origenPermitido('https://sitio-ajeno.example', permitidos), false);
  assert.equal(origenPermitido(undefined, permitidos), true);
});
