# Pantalla de partida

La partida está pensada primero para celular. La mesa usa un paño verde, las
cartas propias y las jugadas se dibujan con SVG propios, y el tanteador muestra
fósforos agrupados de cinco. A 30 puntos, el marcador separa malas y buenas.

```text
+--------------------------------------+
| TRUCO     CONEXIÓN / RIVAL     SALA  |
|        VOS 07   A 15   RIVAL 05      |
|           TURNO: TE TOCA             |
| CARTAS DEL RIVAL       [##] [##] [##]|
| CANTO PENDIENTE: TRUCO               |
| MESA                                 |
| BAZA 1          BAZA 2       BAZA 3  |
| VOS [carta]     VOS [ -- ]   VOS ... |
| RIV [ -- ]      RIV [carta]  RIV ... |
| Ganaste         Ganó rival   Sin jugar|
| TU MANO        [carta] [carta] [carta]|
| ACCIONES: solo las habilitadas        |
+--------------------------------------+
```

Las tres bazas se mantienen en columnas, con cartas reconocibles, espacios
vacíos y el resultado de cada una. La mano propia y las acciones disponibles
están debajo de la mesa. Los botones tienen un área táctil amplia; si el
contenido no entra en el viewport, la pantalla permite desplazamiento vertical
en lugar de comprimir u ocultar controles.

El contenedor de partida ocupa `100dvh` y respeta las áreas seguras del celular.
El resultado del envido ocupa la franja del canto cuando no hay acciones de
envido habilitadas; nunca aparece junto con esos botones. Los cantos pendientes
tienen prioridad y muestran quién debe responder. La ronda terminada muestra
el ganador y el botón opcional «Estoy listo»; el estado de desconexión del rival
y el fin de partida tienen avisos propios.

Al jugar una carta, esta se desplaza brevemente hacia la mesa. Las animaciones
respetan `prefers-reduced-motion: reduce`. No se muestran las cartas de la mano
del rival y la interfaz no cambia reglas, servidor ni eventos.
