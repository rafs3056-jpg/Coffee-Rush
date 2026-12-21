import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CoffeeRushGame,
  ORDER_QUEUE_SIZE,
  evaluatePreparation,
  gradePour,
} from '../src/game.js';

function createGame() {
  let current = 0;
  const game = new CoffeeRushGame({ random: () => 0.5, now: () => current, duration: 90000 });
  game.start();
  return {
    game,
    setTime(value) {
      current = value;
    },
  };
}

function setSingleOrder(game, overrides = {}) {
  game.orders = [{
    id: 1,
    drinkId: 'espresso',
    vip: false,
    createdAt: 0,
    expiresAt: 18000,
    maxPatience: 18000,
    ...overrides,
  }];
  game.selectedOrderId = 1;
}

test('gradePour distinguise parfait, correct et raté', () => {
  assert.equal(gradePour(70, 70).quality, 'perfect');
  assert.equal(gradePour(60, 70).quality, 'good');
  assert.equal(gradePour(40, 70).quality, 'miss');
});

test('un espresso ne demande pas de lait', () => {
  const result = evaluatePreparation('espresso', 70, 100);
  assert.equal(result.quality, 'perfect');
  assert.equal(result.milk, null);
});

test('un latte demande un dosage parfait du café et du lait', () => {
  assert.equal(evaluatePreparation('latte', 45, 55).quality, 'perfect');
  assert.equal(evaluatePreparation('latte', 45, 30).quality, 'miss');
  assert.equal(evaluatePreparation('latte', 52, 55).quality, 'good');
});

test('start initialise trois commandes et le chrono', () => {
  const { game } = createGame();
  const snapshot = game.getSnapshot();
  assert.equal(snapshot.state, 'playing');
  assert.equal(snapshot.orders.length, ORDER_QUEUE_SIZE);
  assert.equal(snapshot.timeLeft, 90000);
  assert.equal(snapshot.score, 0);
});

test('une bonne préparation rapporte des points et fait augmenter le combo', () => {
  const { game } = createGame();
  setSingleOrder(game);
  const result = game.prepare(1, 'espresso', 70);
  assert.equal(result.result, 'served');
  assert.equal(result.quality, 'perfect');
  assert.equal(result.earned, 5);
  assert.equal(game.score, 5);
  assert.equal(game.combo, 1);
  assert.equal(game.served, 1);
  assert.equal(game.orders.length, 0);
});

test('le multiplicateur augmente avec le combo', () => {
  const { game } = createGame();
  setSingleOrder(game);
  game.prepare(1, 'espresso', 70);
  setSingleOrder(game, { id: 2 });
  const result = game.prepare(2, 'espresso', 60);
  assert.equal(result.quality, 'good');
  assert.equal(result.combo, 2);
  assert.equal(result.multiplier, 1.25);
  assert.equal(result.earned, 5);
  assert.equal(game.score, 10);
});

test('une mauvaise boisson casse le combo sans retirer la commande', () => {
  const { game } = createGame();
  setSingleOrder(game);
  game.combo = 4;
  const result = game.prepare(1, 'latte', 45, 55);
  assert.equal(result.result, 'wrong-drink');
  assert.equal(game.combo, 0);
  assert.equal(game.orders.length, 1);
  assert.equal(game.served, 0);
});

test('une préparation ratée casse le combo mais permet de réessayer', () => {
  const { game } = createGame();
  setSingleOrder(game);
  game.combo = 3;
  const result = game.prepare(1, 'espresso', 20);
  assert.equal(result.result, 'miss');
  assert.equal(game.combo, 0);
  assert.equal(game.orders.length, 1);
});

test('une commande expirée est comptée et le combo est réinitialisé', () => {
  const { game, setTime } = createGame();
  setSingleOrder(game);
  game.combo = 2;
  setTime(18000);
  const snapshot = game.update();
  assert.equal(snapshot.missed, 1);
  assert.equal(snapshot.combo, 0);
  assert.equal(snapshot.orders.length, ORDER_QUEUE_SIZE);
  assert.equal(snapshot.selectedOrderId, null);
});

test('la partie se termine quand le chrono arrive à zéro', () => {
  const { game, setTime } = createGame();
  setTime(90000);
  const snapshot = game.update();
  assert.equal(snapshot.state, 'gameover');
  assert.equal(snapshot.timeLeft, 0);
  assert.deepEqual(snapshot.orders, []);
});

test('les clients VIP rapportent un bonus', () => {
  const { game } = createGame();
  setSingleOrder(game, { vip: true });
  const result = game.prepare(1, 'espresso', 70);
  assert.equal(result.result, 'served');
  assert.equal(result.earned, 8);
});
