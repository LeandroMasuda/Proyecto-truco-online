# Truco online

Truco argentino para dos jugadores, sin flor. El servidor es la autoridad:
mezcla y reparte, valida cada acción y envía a cada jugador únicamente su vista
privada. No hay interfaz de reglas separada ni comunicación directa entre
jugadores.

## Cómo jugar

1. Un jugador crea una sala y elige jugar a 15 o 30 puntos.
2. Comparte el código de seis caracteres; el segundo jugador lo ingresa para
   unirse.
3. Cada jugador ve sus propias cartas, las cartas jugadas, el puntaje, el turno
   y los cantos pendientes. Los botones se limitan a las acciones disponibles;
   el servidor vuelve a validar cada acción.
4. Envido tiene prioridad sobre el truco y solo se puede cantar durante la
   primera baza. Si ambos empatan en el envido, gana la mano.
5. La ronda siguiente se reparte automáticamente tras 4 segundos. Si ambos
   pulsan **Estoy listo**, avanza antes; si alguien se desconecta, la pausa se
   detiene y vuelve a empezar cuando reconecta.
6. La partida termina cuando un jugador alcanza el objetivo.

## Requisitos e instalación

- Node.js `^20.19.0` o `>=22.12.0`.
- npm.

Desde la raíz del proyecto:

```sh
npm ci
```

## Ejecutar en desarrollo

Usá dos terminales:

```sh
npm run server
```

```sh
npm run web:dev
```

Abrí `http://localhost:5173` en dos sesiones de navegador (por ejemplo, una
ventana privada y otra normal). Vite sirve la interfaz y envía Socket.IO vía proxy al
servidor local en el puerto 3000.

## Ejecutar como un único servicio

Compilá la interfaz y luego iniciá Node:

```sh
npm run web:build
npm run server
```

El mismo proceso sirve `web/dist`, el endpoint `GET /healthz` y Socket.IO. En
producción, configurá las variables del servicio antes de iniciarlo:

| Variable | Predeterminado | Uso |
| --- | --- | --- |
| `PORT` | `3000` | Puerto HTTP; se enlaza al puerto asignado por el hosting. |
| `ALLOWED_ORIGINS` | `http://localhost:3000,http://127.0.0.1:3000,http://localhost:5173,http://127.0.0.1:5173` | Orígenes web permitidos, separados por coma. Configurá el origen público exacto, por ejemplo `https://truco.example.com`; no se admiten comodines ni rutas. |
| `TRUCO_REPARTO_MS` | `4000` | Pausa de reparto en milisegundos; acepta `0`. |
| `TRUCO_CREAR_SALA_MAX_POR_MINUTO` | `5` | Creaciones de sala permitidas por IP en una ventana fija de un minuto. |
| `TRUCO_UNIR_SALA_MAX_POR_MINUTO` | `10` | Intentos de unión por IP en una ventana fija de un minuto; también cuenta códigos inválidos. |
| `TRUCO_CABECERA_IP_CLIENTE` | — | Cabecera opcional de un proxy confiable para obtener la IP real. Configurala solo si el proxy reemplaza esa cabecera; si no, se usa la dirección de la conexión. |

Ejemplo en PowerShell:

```powershell
$env:PORT = "3000"
$env:ALLOWED_ORIGINS = "https://truco.example.com"
$env:TRUCO_REPARTO_MS = "4000"
npm run server
```

La interfaz guarda el token de reconexión en `sessionStorage`. No lo compartas:
permite recuperar el asiento del jugador mientras el proceso conserve la sala.

## Arquitectura y decisiones

- `src/partida.ts` mantiene la lógica pura de las reglas; el servidor no la
  reemplaza ni la duplica.
- `src/servidor.ts` administra salas, sesiones por token, reparto y vistas
  privadas. Los mensajes entrantes se validan con Zod y las acciones se
  identifican por la sesión Socket.IO, nunca por un jugador enviado por el
  cliente.
- `src/servidorWeb.ts` sirve el build de Vite y el fallback de la SPA.
  `src/configuracionServidor.ts` valida las variables de entorno y los orígenes.
- `web/src/domain/accionesDisponibles.ts` decide qué controles mostrar; esto es
  solo una ayuda de interfaz, no una frontera de seguridad. La validación final
  siempre ocurre en el servidor.
- El avance automático evita que la ronda dependa de una confirmación. El botón
  de listo es opcional y solo adelanta la pausa si los dos jugadores están
  conectados y listos.
- Las salas y los límites por IP viven en memoria para mantener la primera
  versión sencilla.

## Verificaciones

```sh
npm test
npm run typecheck
npm run web:build
```

GitHub Actions ejecuta los tres comandos en cada push y pull request.

## Limitaciones antes de escalar

- **Estado volátil:** salas, puntajes, tokens y límites se pierden al reiniciar
  o desplegar. Una recarga del navegador reconecta solo mientras la sala siga
  viva en ese mismo proceso.
- **Una instancia:** no escales a varias réplicas. Sin almacenamiento compartido,
  adaptador Socket.IO y enrutamiento apropiado, cada instancia tendría salas y
  sesiones distintas.
- **Desconexiones durante despliegues:** el hosting puede cerrar WebSockets al
  reemplazar la instancia; las partidas en curso no se recuperan tras perder el
  estado del proceso.
- **Límites por IP:** detrás de un proxy, configurá `TRUCO_CABECERA_IP_CLIENTE`
  únicamente con una cabecera que el proxy sobrescriba. Confiar en una cabecera
  que el cliente puede falsificar permite evadir el límite.
- **Sesiones:** el token se guarda en `sessionStorage`, sin cuentas ni
  persistencia entre dispositivos o pestañas independientes.
