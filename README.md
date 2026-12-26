# Truco online

Truco argentino para dos jugadores, sin flor. El servidor es la autoridad:
mezcla y reparte, valida cada acción y envía a cada jugador únicamente su vista
privada. Las salas y las sesiones viven en memoria y se pierden cuando el
proceso se reinicia.

## Créditos de las cartas

Las imágenes de la baraja son recortes de [Spanish deck Fournier.jpg](https://commons.wikimedia.org/wiki/File:Spanish_deck_Fournier.jpg),
fotografía de [Cantabrucu](https://commons.wikimedia.org/wiki/User:Cantabrucu),
publicada bajo [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/deed.es).
Los recortes están en `web/public/cartas/`.

## Cómo jugar

1. Un jugador crea una sala y elige jugar a 15 o 30 puntos.
2. Comparte el código de seis caracteres; el segundo jugador lo ingresa para
   unirse.
3. Cada jugador ve sus propias cartas, las cartas jugadas, el puntaje, el turno
   y los cantos pendientes. El servidor vuelve a validar cada acción.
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

```powershell
npm ci
```

## Desarrollo local

Para correr cliente y servidor separados durante el desarrollo, usá dos
terminales:

```powershell
npm run server
```

```powershell
npm run web:dev
```

Abrí `http://localhost:5173` en dos sesiones de navegador. Vite sirve la
interfaz y reenvía Socket.IO al servidor local.

## Ejecutar como un único servicio

Compilá la interfaz y luego iniciá Node:

```powershell
npm run web:build
npm start
```

El mismo proceso sirve `web/dist`, el endpoint `GET /healthz` y Socket.IO. El
servidor escucha en el puerto de `PORT` (por defecto `3000`).

| Variable | Predeterminado | Uso |
| --- | --- | --- |
| `PORT` | `3000` | Puerto HTTP; en Render se usa el puerto asignado al servicio. |
| `ALLOWED_ORIGINS` | Orígenes locales | Orígenes web permitidos, separados por coma. Configurá el origen público exacto, por ejemplo `https://truco.onrender.com`, sin ruta. |
| `TRUCO_REPARTO_MS` | `4000` | Pausa de reparto en milisegundos; acepta `0`. |
| `TRUCO_CREAR_SALA_MAX_POR_MINUTO` | `5` | Creaciones de sala permitidas por IP por minuto. |
| `TRUCO_UNIR_SALA_MAX_POR_MINUTO` | `10` | Intentos de unión por IP por minuto; cuenta también códigos inválidos. |
| `TRUCO_CABECERA_IP_CLIENTE` | — | Cabecera de IP de un proxy confiable. Usala solo si el proxy la reemplaza; de otro modo se usa la dirección de conexión. |

La interfaz conecta Socket.IO con el mismo origen desde el que se descargó.
`ALLOWED_ORIGINS` controla las conexiones de navegador y no acepta comodines.
El token de reconexión queda en `sessionStorage`; no lo compartas.

## Verificaciones

```powershell
npm test
npm run typecheck
npm run web:build
```

GitHub Actions ejecuta estas verificaciones en cada push y pull request.

## Limitaciones del estado en memoria

- Las salas, los puntajes y los tokens se pierden al reiniciar, escalar o
  desplegar el servicio.
- Mantené una sola instancia. Varias réplicas no compartirían salas ni sesiones.
- Una desconexión durante un reinicio o despliegue no permite recuperar una
  partida cuyo proceso ya perdió el estado.
