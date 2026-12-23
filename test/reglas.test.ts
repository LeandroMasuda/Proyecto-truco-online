import { test } from 'node:test';
import assert from 'node:assert/strict';
import { crearMazo, type Carta, type Numero, type Palo } from '../src/cartas.ts';
import { compararCartas, envido, ganadorRonda } from '../src/reglas.ts';

const c = (numero: Numero, palo: Palo): Carta => ({ numero, palo });

test('el mazo tiene 40 cartas distintas', () => {
  assert.equal(new Set(crearMazo().map((x) => `${x.numero}${x.palo}`)).size, 40);
});

test('jerarquía y pardas', () => {
  assert.equal(compararCartas(c(1, 'espada'), c(1, 'basto')), 0);
  assert.equal(compararCartas(c(3, 'oro'), c(7, 'oro')), 1);
  assert.equal(compararCartas(c(4, 'oro'), c(4, 'copa')), null);
});

test('definición de la ronda', () => {
  assert.equal(ganadorRonda([0, 0], 1), 0);
  assert.equal(ganadorRonda([0, 1], 0), undefined);
  assert.equal(ganadorRonda([0, 1, null], 1), 0);
  assert.equal(ganadorRonda([0, null], 1), 0);
  assert.equal(ganadorRonda([null, 1], 0), 1);
  assert.equal(ganadorRonda([null, null], 1), undefined);
  assert.equal(ganadorRonda([null, null, null], 1), 1);
});

test('envido', () => {
  assert.equal(envido([c(7, 'oro'), c(6, 'oro'), c(1, 'copa')]), 33);
  assert.equal(envido([c(12, 'oro'), c(11, 'oro'), c(5, 'copa')]), 20);
  assert.equal(envido([c(12, 'oro'), c(4, 'basto'), c(6, 'copa')]), 6);
});
