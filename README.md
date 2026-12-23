# Truco online

Juego de truco argentino para dos jugadores. Las reglas se ejecutan en el
servidor; las salas y las sesiones se guardan en memoria, por lo que se pierden
al reiniciar el proceso.

## Requisitos

- Node.js compatible con el proyecto.
- npm.

Instalá las dependencias desde la raíz:

```powershell
npm install
```

## Desarrollo local

Abrí dos terminales en la carpeta del proyecto.

Terminal 1, servidor Socket.IO:

```powershell
npm run server
```

El servidor escucha en `http://localhost:3000`. El intervalo para repartir la
ronda siguiente se configura con `TRUCO_REPARTO_MS` en milisegundos; por defecto
es de 4000 ms.

Terminal 2, cliente web:

```powershell
npm run web:dev
```

Abrí `http://localhost:5173`. Vite redirige `/socket.io` al servidor local.
Para probar con dos jugadores, usá una ventana normal y otra privada, o dos
navegadores distintos; creá una sala en uno y uní el otro usando el código.
Cada sesión conserva su token en `sessionStorage` para reconectarse al recargar
la pestaña.

## Comprobaciones

```powershell
npm test
npm run web:typecheck
npm run web:build
```
