import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { aplicarAccion, crearPartida, verPartida } from '../../src/partida.ts';
import type { Carta } from '../../src/cartas.ts';
import { ResultadoEnvidoVisible } from '../src/components/EstadoCantos.tsx';

test('muestra ganador y tantos del envido sin revelar cartas del rival', () => {
  const manos: [Carta[], Carta[]] = [
    [
      { numero: 1, palo: 'espada' },
      { numero: 7, palo: 'oro' },
      { numero: 6, palo: 'oro' },
    ],
    [
      { numero: 1, palo: 'basto' },
      { numero: 7, palo: 'espada' },
      { numero: 5, palo: 'copa' },
    ],
  ];
  let estado = crearPartida(15, manos, 0);
  estado = aplicarAccion(estado, { tipo: 'cantar-envido', jugador: 0, canto: 'envido' });
  estado = aplicarAccion(estado, { tipo: 'responder-envido', jugador: 1, acepta: true });

  const vista = verPartida(estado, 1);
  const markup = renderToStaticMarkup(createElement(ResultadoEnvidoVisible, { vista }));
  assert.match(markup, /El rival ganó el envido con 33 tantos y sumó 2 puntos/);
  assert.doesNotMatch(markup, /espada|oro|basto|copa/i);
});
