const FRUITS = ['🍓','🍌','🍉','🍇','🍍','🍒','🥝','🍊'];
let cards = [], first = null, second = null, locked = true, started = false;
let score = 0, pairs = 0, seconds = 90, timer = null, audio = null, soundOn = true;

const $ = id => document.getElementById(id);
const ui = {
  score: $('score'), time: $('time'), pairs: $('pairs'), progress: $('progress'),
  message: $('message'), overlay: $('overlay'), modalEmoji: $('modal-emoji'),
  modalTitle: $('modal-title'), modalText: $('modal-text'), start: $('start'),
  sound: $('sound-toggle')
};

const config = {
  type: Phaser.AUTO, parent: 'game-container', width: 640, height: 520,
  transparent: true,
  scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
  scene: { create }
};
const game = new Phaser.Game(config);

function create() {
  this.cardObjects = [];
  this.redraw = () => drawCards(this);
  drawCards(this);
}

function drawCards(scene) {
  scene.cardObjects.forEach(o => o.destroy());
  scene.cardObjects = [];

  const cols = 4, gap = 14;
  const cw = Math.min(136, (scene.scale.width - 50 - gap * 3) / 4);
  const ch = Math.min(112, (scene.scale.height - 50 - gap * 3) / 4);
  const sx = (scene.scale.width - (4 * cw + 3 * gap)) / 2 + cw / 2;
  const sy = (scene.scale.height - (4 * ch + 3 * gap)) / 2 + ch / 2;

  cards.forEach((card, i) => {
    const x = sx + (i % cols) * (cw + gap);
    const y = sy + Math.floor(i / cols) * (ch + gap);
    const revealed = card.open || card.matched;

    const shadow = scene.add.rectangle(x, y + 5, cw, ch, 0x070311, .55);
    const glow = scene.add.rectangle(x, y, cw + 16, ch + 16, 0xff69c8, 0)
      .setStrokeStyle(4, 0xff9be0, 0);
    const face = scene.add.rectangle(x, y, cw, ch,
      card.matched ? 0x244b46 : (revealed ? 0x52316e : 0x302047), 1)
      .setStrokeStyle(2, card.matched ? 0x7cf0c6 : (revealed ? 0xffa0d5 : 0x9365c5), 1);
    const label = scene.add.text(x, y, revealed ? card.fruit : '✦', {
      fontFamily: 'Arial', fontSize: cw < 110 ? '34px' : '44px',
      color: '#ffffff', fontStyle: 'bold'
    }).setOrigin(.5);

    // التفاعل مربوط بوجه الكرت نفسه، مش بالحاوية أو بكرت آخر.
    if (!card.matched && !card.open && started && !locked) {
      face.setInteractive({ useHandCursor: true });
      face.on('pointerover', () => {
        if (!started || locked || card.open || card.matched) return;
        glow.setFillStyle(0xff69c8, .23).setStrokeStyle(4, 0xffa4e2, 1);
        face.setStrokeStyle(3, 0xffb5e8, 1);
        scene.tweens.killTweensOf([face, label, glow]);
        scene.tweens.add({ targets: [face, label, glow], scale: 1.075, duration: 130, ease: 'Back.Out' });
        shadow.y = y + 9;
      });
      face.on('pointerout', () => {
        glow.setFillStyle(0xff69c8, 0).setStrokeStyle(4, 0xffa4e2, 0);
        face.setStrokeStyle(2, 0x9365c5, 1);
        scene.tweens.killTweensOf([face, label, glow]);
        scene.tweens.add({ targets: [face, label, glow], scale: 1, duration: 130, ease: 'Sine.Out' });
        shadow.y = y + 5;
      });
      face.on('pointerdown', () => flipCard(i));
    }

    scene.cardObjects.push(shadow, glow, face, label);
  });
}

function shuffledDeck() {
  return Phaser.Utils.Array.Shuffle([...FRUITS, ...FRUITS]).map((fruit, id) =>
    ({ id, fruit, open: false, matched: false }));
}

function initAudio() {
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  if (!audio) audio = new AC();
  if (audio.state === 'suspended') audio.resume();
}
function beep(freq, duration=.13, type='sine', volume=.07, delay=0) {
  if (!soundOn) return;
  initAudio();
  if (!audio) return;
  const osc = audio.createOscillator(), gain = audio.createGain();
  const t = audio.currentTime + delay;
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  gain.gain.setValueAtTime(.0001, t);
  gain.gain.exponentialRampToValueAtTime(volume, t + .015);
  gain.gain.exponentialRampToValueAtTime(.0001, t + duration);
  osc.connect(gain); gain.connect(audio.destination);
  osc.start(t); osc.stop(t + duration + .03);
}
function flipSound(){ beep(520,.08,'triangle',.06); }
function matchSound(){ [660,830,1040].forEach((f,i)=>beep(f,.17,'sine',.075,i*.12)); }
function wrongSound(){ beep(260,.16,'triangle',.07); beep(190,.18,'triangle',.06,.13); }
function winSound(){ [523,659,784,1047].forEach((f,i)=>beep(f,.23,'sine',.075,i*.14)); }
function loseSound(){ [392,330,262].forEach((f,i)=>beep(f,.24,'triangle',.06,i*.17)); }

function startGame() {
  initAudio();
  if (timer) timer.remove(false);
  cards = shuffledDeck();
  first = null; second = null; locked = false; started = true;
  score = 0; pairs = 0; seconds = 90;
  updateStats();
  ui.message.textContent = 'يلا! دوري على الفواكه المتشابهة 🍒';
  ui.overlay.classList.add('hidden');
  game.scene.scenes[0].redraw();

  // يبدأ الوقت هنا فقط بعد الضغط على زر ابدئي اللعب.
  timer = game.scene.scenes[0].time.addEvent({
    delay: 1000, loop: true,
    callback: () => {
      if (!started) return;
      seconds--;
      updateStats();
      if (seconds <= 0) finish(false);
    }
  });
}

function flipCard(index) {
  if (!started || locked) return;
  const card = cards[index];
  if (!card || card.open || card.matched) return;
  card.open = true;
  flipSound();

  if (first === null) {
    first = index;
    game.scene.scenes[0].redraw();
    return;
  }

  second = index;
  locked = true;
  game.scene.scenes[0].redraw();

  if (cards[first].fruit === cards[second].fruit) {
    cards[first].matched = true;
    cards[second].matched = true;
    score += 100; pairs++;
    first = null; second = null; locked = false;
    matchSound();
    ui.message.textContent = 'ممتاز! لقيتي زوج متطابق ✨';
    updateStats();
    game.scene.scenes[0].redraw();
    if (pairs === 8) finish(true);
  } else {
    score = Math.max(0, score - 10);
    wrongSound();
    ui.message.textContent = 'مش نفس الفاكهة، حاولي مرة ثانية 💜';
    updateStats();
    game.scene.scenes[0].time.delayedCall(850, () => {
      if (!started) return;
      cards[first].open = false;
      cards[second].open = false;
      first = null; second = null; locked = false;
      game.scene.scenes[0].redraw();
    });
  }
}

function updateStats() {
  ui.score.textContent = score;
  ui.time.textContent = seconds;
  ui.time.style.color = seconds <= 15 ? '#ff789d' : '#fff';
  ui.pairs.textContent = `${pairs} / 8`;
  ui.progress.style.width = `${pairs * 12.5}%`;
}

function finish(won) {
  if (!started) return;
  started = false; locked = true;
  if (timer) timer.remove(false);
  won ? winSound() : loseSound();
  ui.modalEmoji.textContent = won ? '🏆' : '⏰';
  ui.modalTitle.textContent = won ? 'مبرووووك! فزتي 🎉' : 'انتهى الوقت!';
  ui.modalText.textContent = won
    ? `جمعتي كل الأزواج وسجلتي ${score} نقطة.`
    : `جمعتي ${pairs} من 8 أزواج وسجلتي ${score} نقطة. جربي مرة ثانية!`;
  ui.start.textContent = 'العبِي من جديد ↻';
  ui.overlay.classList.remove('hidden');
  ui.message.textContent = won ? 'فزتي بالتحدّي! 🎊' : 'حظ أوفر في المرة الجاية 💗';
  game.scene.scenes[0].redraw();
}

$('restart').addEventListener('click', () => {
  if (timer) timer.remove(false);
  started = false; locked = true; first = null; second = null; seconds = 90;
  updateStats();
  ui.modalEmoji.textContent = '🍉';
  ui.modalTitle.textContent = 'نبدأوا من جديد؟';
  ui.modalText.textContent = 'عندك 90 ثانية لمطابقة 8 أزواج من الفواكه.';
  ui.start.textContent = 'ابدئي اللعب ←';
  ui.overlay.classList.remove('hidden');
  ui.message.textContent = 'الوقت متوقف لين تبدئي اللعب.';
  game.scene.scenes[0].redraw();
});
ui.start.addEventListener('click', startGame);
ui.sound.addEventListener('click', () => {
  soundOn = !soundOn;
  ui.sound.textContent = soundOn ? '🔊 الصوت يعمل' : '🔇 الصوت متوقف';
  if (soundOn) { initAudio(); beep(740,.12,'sine',.07); }
});

cards = shuffledDeck();
updateStats();
