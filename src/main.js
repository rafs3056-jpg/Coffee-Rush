import { CoffeeRushGame, DRINKS, DRINK_IDS, gradePour } from './game.js';

const CUSTOMERS = [
  { name: 'Léa', avatar: '👩' },
  { name: 'Max', avatar: '👨' },
  { name: 'Zoé', avatar: '🧑' },
  { name: 'Noah', avatar: '🧔' },
  { name: 'Mia', avatar: '👧' },
  { name: 'Hugo', avatar: '👦' },
];

const BEST_KEY = 'coffee-rush-best';
const SOUND_KEY = 'coffee-rush-sound';
const game = new CoffeeRushGame();
const elements = {
  menu: document.getElementById('menu-screen'),
  game: document.getElementById('game-screen'),
  gameover: document.getElementById('gameover-screen'),
  start: document.getElementById('start-button'),
  restart: document.getElementById('restart-button'),
  menuButton: document.getElementById('menu-button'),
  sound: document.getElementById('sound-button'),
  menuBest: document.getElementById('menu-best-score'),
  score: document.getElementById('score'),
  time: document.getElementById('time'),
  combo: document.getElementById('combo'),
  multiplier: document.getElementById('multiplier'),
  orderCount: document.getElementById('order-count'),
  orders: document.getElementById('orders'),
  selectionHint: document.getElementById('selection-hint'),
  drinks: document.getElementById('drinks'),
  gauge: document.getElementById('gauge'),
  gaugeLabel: document.getElementById('gauge-label'),
  gaugeValue: document.getElementById('gauge-value'),
  gaugeZone: document.getElementById('gauge-zone'),
  gaugePerfect: document.getElementById('gauge-perfect'),
  gaugeFill: document.getElementById('gauge-fill'),
  gaugeMarker: document.getElementById('gauge-marker'),
  prepare: document.getElementById('prepare-button'),
  feedback: document.getElementById('feedback'),
  finalScore: document.getElementById('final-score'),
  finalServed: document.getElementById('final-served'),
  finalCombo: document.getElementById('final-combo'),
  finalMissed: document.getElementById('final-missed'),
  newRecord: document.getElementById('new-record'),
};

let snapshot = game.getSnapshot();
let selectedDrinkId = null;
let preparation = null;
let animationFrame = null;
let orderSignature = '';
let stationSignature = '';
let soundEnabled = readStorage(SOUND_KEY) !== 'off';
let audioContext = null;

function readStorage(key) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeStorage(key, value) {
  try {
    localStorage.setItem(key, value);
  } catch {
    return;
  }
}

function readNumber(key) {
  return Number(readStorage(key)) || 0;
}

function formatMoney(value) {
  return `${value} €`;
}

function formatMultiplier(value) {
  return `x${value.toFixed(2).replace(/\.?0+$/, '')}`;
}

function formatTime(milliseconds) {
  const total = Math.max(0, Math.ceil(milliseconds / 1000));
  const minutes = Math.floor(total / 60);
  const seconds = String(total % 60).padStart(2, '0');
  return `${minutes}:${seconds}`;
}

function customerFor(order) {
  return CUSTOMERS[order.id % CUSTOMERS.length];
}

function showScreen(name) {
  elements.menu.hidden = name !== 'menu';
  elements.game.hidden = name !== 'game';
  elements.gameover.hidden = name !== 'gameover';
  window.scrollTo(0, 0);
  if (name === 'menu') {
    updateBestLabel();
  }
}

function updateBestLabel() {
  elements.menuBest.textContent = formatMoney(readNumber(BEST_KEY));
}

function setFeedback(message, type = '') {
  elements.feedback.textContent = message;
  elements.feedback.className = `feedback ${type}`.trim();
}

function ensureAudio() {
  if (!soundEnabled) {
    return;
  }
  const AudioContext = window.AudioContext || window.webkitAudioContext;
  if (!AudioContext) {
    return;
  }
  if (!audioContext) {
    audioContext = new AudioContext();
  }
  if (audioContext.state === 'suspended') {
    audioContext.resume();
  }
}

function playTone(frequency, duration = 0.08, delay = 0, type = 'sine') {
  if (!soundEnabled) {
    return;
  }
  ensureAudio();
  if (!audioContext) {
    return;
  }
  const oscillator = audioContext.createOscillator();
  const gain = audioContext.createGain();
  const start = audioContext.currentTime + delay;
  oscillator.type = type;
  oscillator.frequency.setValueAtTime(frequency, start);
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(0.16, start + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  oscillator.connect(gain);
  gain.connect(audioContext.destination);
  oscillator.start(start);
  oscillator.stop(start + duration + 0.02);
}

function playServeSound(quality) {
  if (quality === 'perfect') {
    playTone(660, 0.08);
    playTone(880, 0.12, 0.08);
  } else {
    playTone(520, 0.1);
  }
}

function playErrorSound() {
  playTone(160, 0.16, 0, 'sawtooth');
}

function updateSoundButton() {
  elements.sound.textContent = soundEnabled ? '🔊' : '🔇';
  elements.sound.setAttribute('aria-label', soundEnabled ? 'Désactiver le son' : 'Activer le son');
  elements.sound.setAttribute('aria-pressed', String(soundEnabled));
}

function renderStats() {
  elements.score.textContent = formatMoney(snapshot.score);
  elements.time.textContent = formatTime(snapshot.timeLeft);
  elements.time.classList.toggle('urgent', snapshot.timeLeft <= 10000);
  elements.combo.textContent = formatMultiplier(snapshot.multiplier);
  elements.multiplier.textContent = snapshot.combo > 0 ? `${snapshot.combo} d’affilée` : 'Pas de combo';
  elements.orderCount.textContent = `${snapshot.orders.length} client${snapshot.orders.length > 1 ? 's' : ''}`;
}

function renderOrders() {
  const signature = `${snapshot.orders.map((order) => `${order.id}:${order.drinkId}:${order.vip}`).join('|')}|${snapshot.selectedOrderId}`;
  if (signature !== orderSignature) {
    orderSignature = signature;
    elements.orders.replaceChildren();
    snapshot.orders.forEach((order) => {
      const drink = DRINKS[order.drinkId];
      const customer = customerFor(order);
      const selected = order.id === snapshot.selectedOrderId;
      const button = document.createElement('button');
      button.type = 'button';
      button.className = `order-card${selected ? ' selected' : ''}${order.vip ? ' vip' : ''}`;
      button.dataset.orderId = String(order.id);
      button.setAttribute('aria-pressed', String(selected));
      button.disabled = Boolean(preparation);
      button.innerHTML = `<span class="order-top"><span class="avatar">${customer.avatar}</span>${order.vip ? '<span class="vip-badge">VIP</span>' : ''}</span><span class="customer-name">${customer.name}</span><span class="order-drink-icon">${drink.icon}</span><strong>${drink.name}</strong><span class="order-price">${drink.price} €</span><span class="patience-track"><span class="patience-fill"></span></span>`;
      button.addEventListener('click', () => selectOrder(order.id));
      elements.orders.append(button);
    });
  }
  updatePatience();
}

function updatePatience() {
  const ordersById = new Map(snapshot.orders.map((order) => [order.id, order]));
  elements.orders.querySelectorAll('.order-card').forEach((card) => {
    const order = ordersById.get(Number(card.dataset.orderId));
    const fill = card.querySelector('.patience-fill');
    if (!order || !fill) {
      return;
    }
    const ratio = order.maxPatience > 0 ? order.patience / order.maxPatience : 0;
    fill.style.width = `${Math.max(0, Math.min(100, ratio * 100))}%`;
    card.classList.toggle('low-patience', ratio <= 0.3);
  });
}

function renderDrinks() {
  elements.drinks.replaceChildren();
  DRINK_IDS.forEach((drinkId) => {
    const drink = DRINKS[drinkId];
    const button = document.createElement('button');
    const selected = selectedDrinkId === drinkId;
    const recipe = drink.milk ? `${drink.coffee}% café · ${drink.milk}% lait` : `${drink.coffee}% café`;
    button.type = 'button';
    button.className = `drink-button${selected ? ' selected' : ''}`;
    button.dataset.drink = drinkId;
    button.disabled = !snapshot.selectedOrderId || Boolean(preparation);
    button.setAttribute('aria-pressed', String(selected));
    button.innerHTML = `<span class="drink-icon">${drink.icon}</span><strong>${drink.name}</strong><small>${recipe}</small>`;
    button.addEventListener('click', () => selectDrink(drinkId));
    elements.drinks.append(button);
  });
}

function renderStation() {
  const order = snapshot.orders.find((item) => item.id === snapshot.selectedOrderId);
  if (!order) {
    selectedDrinkId = null;
  }
  const signature = `${snapshot.selectedOrderId}|${selectedDrinkId}|${preparation ? 'active' : 'idle'}`;
  if (signature === stationSignature) {
    return;
  }
  stationSignature = signature;
  if (!order) {
    elements.selectionHint.textContent = 'Choisis d’abord une commande.';
  } else if (!selectedDrinkId) {
    elements.selectionHint.textContent = `Commande ${DRINKS[order.drinkId].name}. Choisis la boisson à préparer.`;
  } else {
    elements.selectionHint.textContent = `${DRINKS[selectedDrinkId].name} sélectionné. Maintiens le bouton pour doser.`;
  }
  renderDrinks();
  elements.prepareButton.disabled = !preparation && !canPrepare();
  if (!preparation) {
    elements.prepareButton.textContent = 'Maintiens pour préparer';
  }
}

function renderAll() {
  renderStats();
  renderOrders();
  renderStation();
}

function canPrepare() {
  return game.state === 'playing' && Boolean(snapshot.selectedOrderId) && Boolean(selectedDrinkId) && !preparation;
}

function selectOrder(orderId) {
  if (preparation || game.state !== 'playing') {
    return;
  }
  if (game.selectOrder(orderId)) {
    selectedDrinkId = null;
    snapshot = game.getSnapshot();
    stationSignature = '';
    renderOrders();
    renderStation();
    playTone(420, 0.04);
  }
}

function selectDrink(drinkId) {
  if (preparation || !snapshot.selectedOrderId) {
    return;
  }
  selectedDrinkId = drinkId;
  stationSignature = '';
  renderStation();
  playTone(480, 0.04);
}

function setZone(element, target, tolerance) {
  const start = Math.max(0, target - tolerance);
  const end = Math.min(100, target + tolerance);
  element.style.left = `${start}%`;
  element.style.width = `${end - start}%`;
}

function updateGaugeTarget() {
  if (!preparation) {
    return;
  }
  const drink = DRINKS[preparation.drinkId];
  const target = preparation.phase === 'coffee' ? drink.coffee : drink.milk;
  elements.gaugeLabel.textContent = preparation.phase === 'coffee' ? 'Café' : 'Lait';
  setZone(elements.gaugeZone, target, 12);
  setZone(elements.gaugePerfect, target, 5);
  elements.gaugeFill.style.width = '0%';
  elements.gaugeMarker.style.left = '0%';
  elements.gaugeValue.textContent = '0%';
}

function animateGauge() {
  if (!preparation) {
    return;
  }
  const elapsed = performance.now() - preparation.startedAt;
  const progress = (elapsed % 1400) / 1400;
  const amount = progress <= 0.5 ? progress * 200 : (1 - progress) * 200;
  preparation.amount = amount;
  elements.gaugeFill.style.width = `${amount}%`;
  elements.gaugeMarker.style.left = `${amount}%`;
  elements.gaugeValue.textContent = `${Math.round(amount)}%`;
  animationFrame = requestAnimationFrame(animateGauge);
}

function startPreparation(event) {
  event.preventDefault();
  if (!canPrepare()) {
    return;
  }
  ensureAudio();
  preparation = {
    orderId: snapshot.selectedOrderId,
    drinkId: selectedDrinkId,
    phase: 'coffee',
    coffeeAmount: null,
    milkAmount: 0,
    amount: 0,
    startedAt: performance.now(),
  };
  elements.gauge.hidden = false;
  elements.prepare.classList.add('holding');
  elements.prepare.textContent = 'Relâche pour doser le café';
  elements.orders.querySelectorAll('button').forEach((button) => {
    button.disabled = true;
  });
  elements.drinks.querySelectorAll('button').forEach((button) => {
    button.disabled = true;
  });
  if (event.pointerId !== undefined) {
    elements.prepare.setPointerCapture(event.pointerId);
  }
  updateGaugeTarget();
  setFeedback('Maintiens, puis relâche dans la zone verte.');
  animateGauge();
}

function cancelPreparation() {
  if (animationFrame !== null) {
    cancelAnimationFrame(animationFrame);
  }
  animationFrame = null;
  preparation = null;
  orderSignature = '';
  stationSignature = '';
  elements.gauge.hidden = true;
  elements.prepare.classList.remove('holding');
  elements.prepare.textContent = 'Maintiens pour préparer';
}

function finishPreparation() {
  if (!preparation) {
    return;
  }
  const current = preparation;
  if (current.phase === 'coffee') {
    cancelAnimationFrame(animationFrame);
    animationFrame = null;
    current.coffeeAmount = Math.round(current.amount);
    const drink = DRINKS[current.drinkId];
    if (drink.milk) {
      current.phase = 'milk';
      current.amount = 0;
      current.startedAt = performance.now();
      elements.prepare.textContent = 'Relâche pour doser le lait';
      updateGaugeTarget();
      const quality = gradePour(current.coffeeAmount, drink.coffee).quality;
      const message = quality === 'perfect'
        ? 'Café parfait ! Place au lait.'
        : quality === 'good'
          ? 'Café correct ! Place au lait.'
          : 'Café raté… essaie de sauver le lait.';
      setFeedback(message, quality === 'miss' ? 'error' : '');
      animateGauge();
      return;
    }
    current.milkAmount = 0;
    finalizePreparation(current);
    return;
  }
  current.milkAmount = Math.round(current.amount);
  finalizePreparation(current);
}

function finalizePreparation(current) {
  if (animationFrame !== null) {
    cancelAnimationFrame(animationFrame);
  }
  animationFrame = null;
  preparation = null;
  orderSignature = '';
  stationSignature = '';
  elements.gauge.hidden = true;
  elements.prepare.classList.remove('holding');
  const result = game.prepare(current.orderId, current.drinkId, current.coffeeAmount, current.milkAmount);
  snapshot = game.update();
  if (snapshot.state === 'gameover') {
    finishGame();
    return;
  }
  if (result.result === 'served') {
    selectedDrinkId = null;
    const message = result.quality === 'perfect'
      ? `Parfait ! +${result.earned} € · combo x${result.combo}`
      : `Bien servi ! +${result.earned} € · combo x${result.combo}`;
    setFeedback(message, 'success');
    playServeSound(result.quality);
    if (navigator.vibrate) {
      navigator.vibrate(result.quality === 'perfect' ? 35 : 20);
    }
  } else if (result.result === 'wrong-drink') {
    setFeedback('Mauvaise boisson ! La commande reste, change de boisson.', 'error');
    playErrorSound();
  } else if (result.result === 'miss') {
    setFeedback('Dosage raté ! La commande reste, réessaie.', 'error');
    playErrorSound();
    if (navigator.vibrate) {
      navigator.vibrate([20, 40, 20]);
    }
  } else if (result.result === 'unknown-order') {
    setFeedback('Cette commande a expiré. Choisis une nouvelle commande.', 'error');
  } else {
    setFeedback('La préparation a été annulée.', 'error');
  }
  renderAll();
}

function startGame() {
  ensureAudio();
  cancelPreparation();
  game.start();
  snapshot = game.getSnapshot();
  selectedDrinkId = null;
  showScreen('game');
  renderAll();
  setFeedback('Choisis une commande pour commencer.');
  playTone(520, 0.08);
}

function finishGame() {
  cancelPreparation();
  snapshot = game.getSnapshot();
  if (snapshot.state !== 'gameover') {
    return;
  }
  const previousBest = readNumber(BEST_KEY);
  const isRecord = snapshot.score > previousBest;
  if (isRecord) {
    writeStorage(BEST_KEY, String(snapshot.score));
  }
  elements.finalScore.textContent = formatMoney(snapshot.score);
  elements.finalServed.textContent = String(snapshot.served);
  elements.finalCombo.textContent = String(snapshot.bestCombo);
  elements.finalMissed.textContent = String(snapshot.missed);
  elements.newRecord.hidden = !isRecord;
  showScreen('gameover');
  playTone(440, 0.12);
  playTone(330, 0.18, 0.14);
}

function returnToMenu() {
  cancelPreparation();
  game.reset();
  snapshot = game.getSnapshot();
  selectedDrinkId = null;
  showScreen('menu');
}

function tick() {
  if (game.state !== 'playing' || elements.game.hidden) {
    return;
  }
  const previousSelected = snapshot.selectedOrderId;
  snapshot = game.update();
  if (snapshot.state === 'gameover') {
    finishGame();
    return;
  }
  if (preparation && snapshot.selectedOrderId !== preparation.orderId) {
    cancelPreparation();
    renderAll();
    setFeedback('Commande expirée, préparation annulée.', 'error');
    return;
  }
  renderStats();
  renderOrders();
  if (previousSelected !== snapshot.selectedOrderId) {
    if (!snapshot.selectedOrderId) {
      selectedDrinkId = null;
    }
    stationSignature = '';
    renderStation();
  }
}

elements.start.addEventListener('click', startGame);
elements.restart.addEventListener('click', startGame);
elements.menuButton.addEventListener('click', returnToMenu);
elements.prepare.addEventListener('pointerdown', startPreparation);
elements.prepare.addEventListener('pointerup', finishPreparation);
elements.prepare.addEventListener('pointercancel', () => {
  cancelPreparation();
  renderAll();
  setFeedback('Préparation annulée.');
});
elements.prepare.addEventListener('contextmenu', (event) => event.preventDefault());
elements.prepare.addEventListener('keydown', (event) => {
  if ((event.code === 'Space' || event.code === 'Enter') && !event.repeat) {
    startPreparation(event);
  }
});
elements.prepare.addEventListener('keyup', (event) => {
  if (event.code === 'Space' || event.code === 'Enter') {
    event.preventDefault();
    finishPreparation();
  }
});
elements.sound.addEventListener('click', () => {
  soundEnabled = !soundEnabled;
  writeStorage(SOUND_KEY, soundEnabled ? 'on' : 'off');
  updateSoundButton();
  if (soundEnabled) {
    ensureAudio();
    playTone(660, 0.08);
  }
});

updateSoundButton();
updateBestLabel();
showScreen('menu');
setInterval(tick, 100);

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  });
}
