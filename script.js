(() => {
  /**
   * Pong — Canvas
   * Clavier:
   *  - W/S : paddle gauche
   *  - ArrowUp/ArrowDown : paddle droite (en mode 2 joueurs)
   *  - Space : pause
   *  - Enter : servir / recommencer
   *  - O : options
   *
   * Mobile/tactile:
   *  - glisser sur la moitié gauche/droite du canvas pour déplacer la palette.
   */

  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');

  const scoreL = document.getElementById('scoreL');
  const scoreR = document.getElementById('scoreR');
  const hint = document.getElementById('hint');

  const panel = document.getElementById('panel');
  const closePanelBtn = document.getElementById('closePanel');
  const applyBtn = document.getElementById('apply');
  const resetBtn = document.getElementById('resetDefaults');

  const modeEl = document.getElementById('mode');
  const difficultyEl = document.getElementById('difficulty');
  const winScoreEl = document.getElementById('winScore');
  const ballSpeedEl = document.getElementById('ballSpeed');
  const paddleSizeEl = document.getElementById('paddleSize');
  const paddleSpeedEl = document.getElementById('paddleSpeed');
  const touchEl = document.getElementById('touch');

  const ballSpeedVal = document.getElementById('ballSpeedVal');
  const paddleSizeVal = document.getElementById('paddleSizeVal');
  const paddleSpeedVal = document.getElementById('paddleSpeedVal');

  const modeLabel = document.getElementById('modeLabel');
  const winScoreLabel = document.getElementById('winScoreLabel');

  const W = canvas.width;
  const H = canvas.height;

  const DEFAULTS = {
    mode: 'two', // two | single
    difficulty: 'normal', // easy | normal | hard
    winScore: 9,
    ballSpeed: 520,
    paddleSize: 110,
    paddleSpeed: 560,
    touch: true,
  };

  const settings = loadSettings();

  const state = {
    paused: false,
    awaitingServe: true,
    gameOver: false,
    lastTime: performance.now(),
    score: { l: 0, r: 0 },
    keys: new Set(),
    serveDir: 1,

    // touch tracking
    pointer: {
      leftId: null,
      rightId: null,
    },
  };

  const paddles = {
    l: { x: 40, y: H/2, w: 14, h: settings.paddleSize, speed: settings.paddleSpeed },
    r: { x: W - 40, y: H/2, w: 14, h: settings.paddleSize, speed: settings.paddleSpeed },
  };

  const ball = {
    x: W/2,
    y: H/2,
    r: 9,
    vx: 0,
    vy: 0,
    speed: settings.ballSpeed,
    maxSpeed: 980,
  };

  function clamp(v, a, b){ return Math.max(a, Math.min(b, v)); }

  function loadSettings(){
    try {
      const raw = localStorage.getItem('pong_bbr_settings');
      if (!raw) return { ...DEFAULTS };
      const parsed = JSON.parse(raw);
      return { ...DEFAULTS, ...parsed };
    } catch {
      return { ...DEFAULTS };
    }
  }

  function saveSettings(){
    localStorage.setItem('pong_bbr_settings', JSON.stringify(settings));
  }

  function applySettingsToGame(){
    paddles.l.h = settings.paddleSize;
    paddles.r.h = settings.paddleSize;
    paddles.l.speed = settings.paddleSpeed;
    paddles.r.speed = settings.paddleSpeed;
    ball.speed = settings.ballSpeed;

    winScoreLabel.textContent = String(settings.winScore);
    modeLabel.textContent = settings.mode === 'single'
      ? `Mode: 1 joueur (IA: ${labelDifficulty(settings.difficulty)})`
      : 'Mode: 2 joueurs (local)';
  }

  function syncUIFromSettings(){
    modeEl.value = settings.mode;
    difficultyEl.value = settings.difficulty;
    winScoreEl.value = String(settings.winScore);
    ballSpeedEl.value = String(settings.ballSpeed);
    paddleSizeEl.value = String(settings.paddleSize);
    paddleSpeedEl.value = String(settings.paddleSpeed);
    touchEl.checked = !!settings.touch;

    ballSpeedVal.textContent = String(settings.ballSpeed);
    paddleSizeVal.textContent = String(settings.paddleSize);
    paddleSpeedVal.textContent = String(settings.paddleSpeed);
  }

  function labelDifficulty(d){
    if (d === 'easy') return 'Facile';
    if (d === 'hard') return 'Difficile';
    return 'Normal';
  }

  function openPanel(){
    panel.hidden = false;
    hint.textContent = 'Options ouvertes — Appliquer pour relancer';
  }

  function closePanel(){
    panel.hidden = true;
    hint.textContent = settings.mode === 'single'
      ? 'W/S = gauche • Entrée = servir • Espace = pause • O = options'
      : 'W/S = gauche • ↑/↓ = droite • Entrée = servir • Espace = pause • O = options';
  }

  function resetRound(direction){
    state.awaitingServe = true;
    ball.x = W/2;
    ball.y = H/2;
    ball.vx = 0;
    ball.vy = 0;

    paddles.l.y = H/2;
    paddles.r.y = H/2;

    state.serveDir = direction;
    hint.textContent = state.gameOver
      ? 'Partie terminée — Entrée pour recommencer'
      : 'Point marqué — Entrée pour servir';
  }

  function serve(){
    if (!state.awaitingServe || state.gameOver) return;
    state.awaitingServe = false;

    const angle = (Math.random() * 0.8 - 0.4); // ~[-0.4, 0.4] rad
    const dir = state.serveDir ?? (Math.random() < 0.5 ? -1 : 1);

    ball.speed = settings.ballSpeed;
    ball.vx = Math.cos(angle) * ball.speed * dir;
    ball.vy = Math.sin(angle) * ball.speed;

    closePanel();
  }

  function setScore(){
    scoreL.textContent = String(state.score.l);
    scoreR.textContent = String(state.score.r);
  }

  function newGame(){
    state.score.l = 0;
    state.score.r = 0;
    state.gameOver = false;
    state.paused = false;
    setScore();
    resetRound(Math.random() < 0.5 ? -1 : 1);
    hint.textContent = 'Entrée pour démarrer • Espace = pause • O = options';
  }

  function paddleRect(p){
    return {
      left: p.x - p.w/2,
      right: p.x + p.w/2,
      top: p.y - p.h/2,
      bottom: p.y + p.h/2,
    };
  }

  function circleRectCollision(cx, cy, cr, r){
    const closestX = clamp(cx, r.left, r.right);
    const closestY = clamp(cy, r.top, r.bottom);
    const dx = cx - closestX;
    const dy = cy - closestY;
    return (dx*dx + dy*dy) <= cr*cr;
  }

  function reflectFromPaddle(p){
    const rel = (ball.y - p.y) / (p.h/2);
    const relClamped = clamp(rel, -1, 1);

    ball.speed = clamp(ball.speed * 1.04, settings.ballSpeed, ball.maxSpeed);

    const maxAngle = 0.87;
    const angle = relClamped * maxAngle;

    const dir = (p === paddles.l) ? 1 : -1;
    ball.vx = Math.cos(angle) * ball.speed * dir;
    ball.vy = Math.sin(angle) * ball.speed;

    // Spin via input
    const movingUp = (p === paddles.l)
      ? state.keys.has('KeyW')
      : state.keys.has('ArrowUp');
    const movingDown = (p === paddles.l)
      ? state.keys.has('KeyS')
      : state.keys.has('ArrowDown');

    if (movingUp) ball.vy -= 40;
    if (movingDown) ball.vy += 40;
  }

  function aiTargetY(){
    // Prédit grossièrement l'intersection avec la ligne de la palette droite.
    // Ajoute une petite erreur dépendant de la difficulté.

    const rX = paddles.r.x;
    if (ball.vx <= 0) return H/2; // quand la balle s'éloigne, recentre

    const timeToReach = (rX - ball.x) / ball.vx;
    let predictedY = ball.y + ball.vy * timeToReach;

    // rebonds murs haut/bas (miroir)
    const top = 8 + ball.r;
    const bottom = H - 8 - ball.r;
    const span = bottom - top;

    // normalise
    let y = predictedY - top;
    // reflection trick for multiple bounces
    const period = 2 * span;
    y = ((y % period) + period) % period;
    if (y > span) y = period - y;
    predictedY = top + y;

    // erreur
    let err = 0;
    if (settings.difficulty === 'easy') err = 36;
    else if (settings.difficulty === 'normal') err = 20;
    else err = 10;

    // bruit stable-ish
    const noise = (Math.sin(performance.now() / 180) + Math.sin(performance.now() / 260)) * 0.5;
    predictedY += noise * err;

    return clamp(predictedY, paddles.r.h/2 + 8, H - paddles.r.h/2 - 8);
  }

  function aiSpeed(){
    if (settings.difficulty === 'easy') return settings.paddleSpeed * 0.62;
    if (settings.difficulty === 'hard') return settings.paddleSpeed * 1.05;
    return settings.paddleSpeed * 0.82;
  }

  function update(dt){
    if (state.paused || state.awaitingServe || state.gameOver) return;

    const l = paddles.l;
    const r = paddles.r;

    // gauche: clavier toujours actif
    if (state.keys.has('KeyW')) l.y -= l.speed * dt;
    if (state.keys.has('KeyS')) l.y += l.speed * dt;

    // droite: clavier si 2 joueurs
    if (settings.mode === 'two'){
      if (state.keys.has('ArrowUp')) r.y -= r.speed * dt;
      if (state.keys.has('ArrowDown')) r.y += r.speed * dt;
    } else {
      // IA
      const target = aiTargetY();
      const diff = target - r.y;
      const maxMove = aiSpeed() * dt;
      r.y += clamp(diff, -maxMove, maxMove);
    }

    l.y = clamp(l.y, l.h/2 + 8, H - l.h/2 - 8);
    r.y = clamp(r.y, r.h/2 + 8, H - r.h/2 - 8);

    // ball
    ball.x += ball.vx * dt;
    ball.y += ball.vy * dt;

    // murs haut/bas
    if (ball.y - ball.r <= 8){
      ball.y = 8 + ball.r;
      ball.vy *= -1;
    }
    if (ball.y + ball.r >= H - 8){
      ball.y = H - 8 - ball.r;
      ball.vy *= -1;
    }

    // collision palettes
    const rl = paddleRect(l);
    const rr = paddleRect(r);

    if (ball.vx < 0 && circleRectCollision(ball.x, ball.y, ball.r, rl)){
      ball.x = rl.right + ball.r + 0.5;
      reflectFromPaddle(l);
    }

    if (ball.vx > 0 && circleRectCollision(ball.x, ball.y, ball.r, rr)){
      ball.x = rr.left - ball.r - 0.5;
      reflectFromPaddle(r);
    }

    // but
    if (ball.x + ball.r < 0){
      state.score.r += 1;
      setScore();
      if (state.score.r >= settings.winScore){
        state.gameOver = true;
        hint.textContent = 'Victoire DROITE — Entrée pour recommencer';
        return;
      }
      resetRound(-1);
      state.serveDir = -1;
    }
    if (ball.x - ball.r > W){
      state.score.l += 1;
      setScore();
      if (state.score.l >= settings.winScore){
        state.gameOver = true;
        hint.textContent = 'Victoire GAUCHE — Entrée pour recommencer';
        return;
      }
      resetRound(1);
      state.serveDir = 1;
    }
  }

  function draw(){
    ctx.clearRect(0, 0, W, H);

    // cadre
    ctx.save();
    ctx.strokeStyle = 'rgba(255,255,255,0.45)';
    ctx.lineWidth = 2;
    ctx.strokeRect(8, 8, W - 16, H - 16);
    ctx.restore();

    // ligne du milieu
    ctx.save();
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.setLineDash([10, 12]);
    ctx.beginPath();
    ctx.moveTo(W/2, 16);
    ctx.lineTo(W/2, H - 16);
    ctx.stroke();
    ctx.restore();

    // paddles
    function drawPaddle(p){
      ctx.save();
      ctx.fillStyle = 'rgba(255,255,255,0.92)';
      const x = p.x - p.w/2;
      const y = p.y - p.h/2;
      roundRect(ctx, x, y, p.w, p.h, 8);
      ctx.fill();
      ctx.restore();
    }
    drawPaddle(paddles.l);
    drawPaddle(paddles.r);

    // ball
    ctx.save();
    ctx.fillStyle = 'rgba(255,255,255,0.96)';
    ctx.beginPath();
    ctx.arc(ball.x, ball.y, ball.r, 0, Math.PI*2);
    ctx.fill();
    ctx.restore();

    // overlays
    if (state.paused){
      overlay('PAUSE', 'Espace pour reprendre');
    } else if (state.awaitingServe){
      overlay('PONG', state.gameOver ? 'Entrée pour recommencer' : 'Entrée pour servir');
    } else if (state.gameOver){
      overlay('FIN', 'Entrée pour recommencer');
    }
  }

  function overlay(title, subtitle){
    ctx.save();
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    roundRect(ctx, W/2 - 240, H/2 - 80, 480, 160, 14);
    ctx.fill();

    ctx.fillStyle = 'rgba(255,255,255,0.95)';
    ctx.font = '700 44px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(title, W/2, H/2 - 10);

    ctx.fillStyle = 'rgba(255,255,255,0.80)';
    ctx.font = '500 16px system-ui, sans-serif';
    ctx.fillText(subtitle, W/2, H/2 + 28);
    ctx.restore();
  }

  function roundRect(ctx, x, y, w, h, r){
    const rr = Math.min(r, w/2, h/2);
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.arcTo(x + w, y, x + w, y + h, rr);
    ctx.arcTo(x + w, y + h, x, y + h, rr);
    ctx.arcTo(x, y + h, x, y, rr);
    ctx.arcTo(x, y, x + w, y, rr);
    ctx.closePath();
  }

  function loop(now){
    const dt = Math.min(0.033, (now - state.lastTime) / 1000);
    state.lastTime = now;
    update(dt);
    draw();
    requestAnimationFrame(loop);
  }

  // --- UI bindings
  function updateSliderLabels(){
    ballSpeedVal.textContent = String(ballSpeedEl.value);
    paddleSizeVal.textContent = String(paddleSizeEl.value);
    paddleSpeedVal.textContent = String(paddleSpeedEl.value);
  }

  ballSpeedEl.addEventListener('input', updateSliderLabels);
  paddleSizeEl.addEventListener('input', updateSliderLabels);
  paddleSpeedEl.addEventListener('input', updateSliderLabels);

  closePanelBtn.addEventListener('click', closePanel);

  applyBtn.addEventListener('click', () => {
    settings.mode = modeEl.value;
    settings.difficulty = difficultyEl.value;
    settings.winScore = clamp(parseInt(winScoreEl.value || '9', 10), 1, 99);
    settings.ballSpeed = clamp(parseInt(ballSpeedEl.value, 10), 300, 900);
    settings.paddleSize = clamp(parseInt(paddleSizeEl.value, 10), 70, 170);
    settings.paddleSpeed = clamp(parseInt(paddleSpeedEl.value, 10), 360, 900);
    settings.touch = !!touchEl.checked;

    saveSettings();
    applySettingsToGame();
    newGame();
    closePanel();
  });

  resetBtn.addEventListener('click', () => {
    Object.assign(settings, DEFAULTS);
    saveSettings();
    syncUIFromSettings();
    applySettingsToGame();
    newGame();
    closePanel();
  });

  // --- input: keyboard
  window.addEventListener('keydown', (e) => {
    if (e.code === 'KeyO'){
      e.preventDefault();
      if (panel.hidden) openPanel();
      else closePanel();
      return;
    }

    if (e.code === 'Space'){
      e.preventDefault();
      if (!state.gameOver && !state.awaitingServe){
        state.paused = !state.paused;
      }
      return;
    }

    if (e.code === 'Enter'){
      e.preventDefault();
      if (state.gameOver){
        newGame();
      } else {
        serve();
      }
      return;
    }

    state.keys.add(e.code);
  });

  window.addEventListener('keyup', (e) => {
    state.keys.delete(e.code);
  });

  // --- input: touch/pointer on canvas
  function canvasToGameY(clientY){
    const rect = canvas.getBoundingClientRect();
    const y = (clientY - rect.top) / rect.height * H;
    return clamp(y, 8, H - 8);
  }

  function pointerSide(clientX){
    const rect = canvas.getBoundingClientRect();
    const x = (clientX - rect.left) / rect.width;
    return x < 0.5 ? 'left' : 'right';
  }

  function handlePointerMove(side, y){
    if (!settings.touch) return;
    if (side === 'left'){
      paddles.l.y = clamp(y, paddles.l.h/2 + 8, H - paddles.l.h/2 - 8);
    } else {
      if (settings.mode === 'two'){
        paddles.r.y = clamp(y, paddles.r.h/2 + 8, H - paddles.r.h/2 - 8);
      }
    }
  }

  canvas.addEventListener('pointerdown', (e) => {
    if (!settings.touch) return;
    canvas.setPointerCapture(e.pointerId);
    const side = pointerSide(e.clientX);
    const y = canvasToGameY(e.clientY);

    if (side === 'left') state.pointer.leftId = e.pointerId;
    else state.pointer.rightId = e.pointerId;

    handlePointerMove(side, y);
  });

  canvas.addEventListener('pointermove', (e) => {
    if (!settings.touch) return;
    const y = canvasToGameY(e.clientY);

    if (state.pointer.leftId === e.pointerId) handlePointerMove('left', y);
    if (state.pointer.rightId === e.pointerId) handlePointerMove('right', y);
  });

  function releasePointer(id){
    if (state.pointer.leftId === id) state.pointer.leftId = null;
    if (state.pointer.rightId === id) state.pointer.rightId = null;
  }

  canvas.addEventListener('pointerup', (e) => releasePointer(e.pointerId));
  canvas.addEventListener('pointercancel', (e) => releasePointer(e.pointerId));

  // Kickoff
  syncUIFromSettings();
  applySettingsToGame();
  newGame();
  requestAnimationFrame(loop);
})();
