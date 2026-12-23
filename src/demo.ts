import { crearMazo, mezclar, repartir } from './cartas.ts';
import { envido } from './reglas.ts';

repartir(mezclar(crearMazo())).forEach((mano, i) => {
  const cartas = mano.map((c) => `${c.numero} de ${c.palo}`).join(', ');
  console.log(`Jugador ${i + 1}: ${cartas} (envido: ${envido(mano)})`);
});
