export const DRINKS = Object.freeze({
  espresso: Object.freeze({ id: 'espresso', name: 'Espresso', icon: '☕', coffee: 70, milk: 0, price: 3 }),
  latte: Object.freeze({ id: 'latte', name: 'Latte', icon: '🥛', coffee: 45, milk: 55, price: 5 }),
  cappuccino: Object.freeze({ id: 'cappuccino', name: 'Cappuccino', icon: '🍵', coffee: 50, milk: 65, price: 6 }),
});

export const DRINK_IDS = Object.freeze(Object.keys(DRINKS));
export const ORDER_QUEUE_SIZE = 3;

export function gradePour(amount, target, tolerance = 12) {
  const difference = Math.abs(amount - target);
  const quality = difference <= 5 ? 'perfect' : difference <= tolerance ? 'good' : 'miss';
  return { amount, target, difference, quality };
}

export function evaluatePreparation(drinkId, coffeeAmount, milkAmount = 0) {
  const drink = DRINKS[drinkId];
  if (!drink) {
    throw new Error(`Unknown drink: ${drinkId}`);
  }
  const coffee = gradePour(coffeeAmount, drink.coffee);
  if (!drink.milk) {
    return { quality: coffee.quality, coffee, milk: null };
  }
  const milk = gradePour(milkAmount, drink.milk);
  const qualities = [coffee.quality, milk.quality];
  const quality = qualities.includes('miss') ? 'miss' : qualities.includes('good') ? 'good' : 'perfect';
  return { quality, coffee, milk };
}

export class CoffeeRushGame {
  constructor({ random = Math.random, now = () => Date.now(), duration = 90000 } = {}) {
    if (duration <= 0) {
      throw new Error('Duration must be positive');
    }
    this.random = random;
    this.now = now;
    this.duration = duration;
    this.reset();
  }

  reset() {
    this.state = 'idle';
    this.score = 0;
    this.combo = 0;
    this.bestCombo = 0;
    this.served = 0;
    this.missed = 0;
    this.orders = [];
    this.selectedOrderId = null;
    this.nextOrderId = 1;
    this.startedAt = 0;
    this.timeLeft = this.duration;
  }

  start() {
    this.reset();
    this.state = 'playing';
    this.startedAt = this.now();
    for (let index = 0; index < ORDER_QUEUE_SIZE; index += 1) {
      this.addOrder(this.startedAt);
    }
    return this.getSnapshot();
  }

  addOrder(timestamp = this.now()) {
    const drinkIndex = Math.min(DRINK_IDS.length - 1, Math.floor(this.random() * DRINK_IDS.length));
    const drinkId = DRINK_IDS[drinkIndex];
    const vip = this.random() < 0.2;
    const elapsed = this.state === 'playing' ? Math.max(0, timestamp - this.startedAt) : 0;
    const difficulty = Math.min(1, elapsed / this.duration);
    const basePatience = 18000 - difficulty * 6000;
    const maxPatience = Math.round(vip ? basePatience * 0.75 : basePatience);
    const order = {
      id: this.nextOrderId++,
      drinkId,
      vip,
      createdAt: timestamp,
      expiresAt: timestamp + maxPatience,
      maxPatience,
    };
    this.orders.push(order);
    return order;
  }

  getMultiplier() {
    return 1 + Math.min(Math.max(0, this.combo - 1), 8) * 0.25;
  }

  selectOrder(orderId) {
    if (!this.orders.some((order) => order.id === orderId)) {
      return false;
    }
    this.selectedOrderId = orderId;
    return true;
  }

  update({ refill = true } = {}) {
    if (this.state !== 'playing') {
      return this.getSnapshot();
    }
    const current = this.now();
    this.timeLeft = Math.max(0, this.duration - (current - this.startedAt));
    const expired = this.orders.filter((order) => order.expiresAt <= current);
    if (expired.length > 0) {
      const expiredIds = new Set(expired.map((order) => order.id));
      this.missed += expired.length;
      this.combo = 0;
      this.orders = this.orders.filter((order) => !expiredIds.has(order.id));
      if (expiredIds.has(this.selectedOrderId)) {
        this.selectedOrderId = null;
      }
    }
    if (this.timeLeft <= 0) {
      this.state = 'gameover';
      this.selectedOrderId = null;
      return this.getSnapshot();
    }
    if (refill) {
      while (this.orders.length < ORDER_QUEUE_SIZE) {
        this.addOrder(current);
      }
    }
    return this.getSnapshot();
  }

  prepare(orderId, drinkId, coffeeAmount, milkAmount = 0) {
    if (this.state !== 'playing') {
      return { result: 'inactive' };
    }
    this.update({ refill: false });
    if (this.state !== 'playing') {
      return { result: 'inactive' };
    }
    const order = this.orders.find((item) => item.id === orderId);
    if (!order) {
      return { result: 'unknown-order' };
    }
    if (drinkId !== order.drinkId) {
      this.combo = 0;
      return { result: 'wrong-drink', combo: 0 };
    }
    const evaluation = evaluatePreparation(drinkId, coffeeAmount, milkAmount);
    if (evaluation.quality === 'miss') {
      this.combo = 0;
      return { result: 'miss', ...evaluation, combo: 0 };
    }
    const drink = DRINKS[drinkId];
    this.combo += 1;
    this.bestCombo = Math.max(this.bestCombo, this.combo);
    const multiplier = this.getMultiplier();
    const qualityBonus = evaluation.quality === 'perfect' ? 2 : 1;
    const vipBonus = order.vip ? 3 : 0;
    const earned = Math.round((drink.price + qualityBonus + vipBonus) * multiplier);
    this.score += earned;
    this.served += 1;
    this.orders = this.orders.filter((item) => item.id !== orderId);
    if (this.selectedOrderId === orderId) {
      this.selectedOrderId = null;
    }
    return {
      result: 'served',
      quality: evaluation.quality,
      earned,
      combo: this.combo,
      multiplier,
      order: { ...order },
    };
  }

  getSnapshot() {
    const current = this.now();
    const timeLeft = this.state === 'playing'
      ? Math.max(0, this.duration - (current - this.startedAt))
      : this.timeLeft;
    return {
      state: this.state,
      score: this.score,
      combo: this.combo,
      bestCombo: this.bestCombo,
      served: this.served,
      missed: this.missed,
      timeLeft,
      selectedOrderId: this.selectedOrderId,
      multiplier: this.getMultiplier(),
      orders: this.orders.map((order) => ({
        ...order,
        patience: Math.max(0, order.expiresAt - current),
      })),
    };
  }
}
