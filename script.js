(() => {
  /**
   * Pong (2 joueurs local) — Canvas
   * - W/S : paddle gauche
   * - ArrowUp/ArrowDown : paddle droite
   * - Space : pause
   * - Enter : relancer (quand un point est marqué ou partie finie)
   */

  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');

  const scoreL = document.getElementById('scoreL');
  const scoreR = document.getElementById('scoreR');
  const hint = document.getElementById('hint');

  const W = canvas.width;
  const H = canvas.height;

  const WIN_SCORE = 9;

  const state = {
    paused: false,
    awaitingServe: true,
    gameOver: false,
    lastTime: performance.now(),
    score: { l: 0, r: 0 },
    keys: new Set(),
  };

  const paddles = {
    l: { x: 40, y: H/2, w: 14, h: 110, speed: 560 },
    r: { x: W - 40, y: H/2, w: 14, h: 110, speed: 560 },
  };

  const ball = {
    x: W/2,
    y: H/2,
    r: 9,
    vx: 0,
    vy: 0,
    speed: 520,
    maxSpeed: 920,
  };

  function clamp(v, a, b){ return Math.max(a, Math.min(b, v)); }

  function resetRound(direction /* -1 left serve -> ball goes right? */){
    state.awaitingServe = true;
    ball.x = W/2;
    ball.y = H/2;
    ball.vx = 0;
    ball.vy = 0;

    // recentre les paddles
    paddles.l.y = H/2;
    paddles.r.y = H/2;

    state.serveDir = direction; // -1 => vers gauche, +1 => vers droite
    hint.textContent = state.gameOver
      ? 'Partie terminée — Entrée pour recommencer'
      : 'Point marqué — Entrée pour servir';
  }

  function serve(){
    if (!state.awaitingServe || state.gameOver) return;
    state.awaitingServe = false;

    const angle = (Math.random() * 0.8 - 0.4); // ~[-0.4, 0.4] rad
    const dir = state.serveDir ?? (Math.random() < 0.5 ? -1 : 1);
    ball.speed = 520;
    ball.vx = Math.cos(angle) * ball.speed * dir;
    ball.vy = Math.sin(angle) * ball.speed;

    hint.textContent = 'W/S = gauche • ↑/↓ = droite • Espace = pause';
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
    hint.textContent = 'Entrée pour démarrer • W/S = gauche • ↑/↓ = droite • Espace = pause';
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
    // Influence de l'endroit où la balle touche la palette
    const rel = (ball.y - p.y) / (p.h/2); // [-1, 1]
    const relClamped = clamp(rel, -1, 1);

    // Augmente un peu la vitesse
    ball.speed = clamp(ball.speed * 1.04, 520, ball.maxSpeed);

    // Angle de rebond (max ~50°)
    const maxAngle = 0.87;
    const angle = relClamped * maxAngle;

    const dir = (p === paddles.l) ? 1 : -1;
    ball.vx = Math.cos(angle) * ball.speed * dir;
    ball.vy = Math.sin(angle) * ball.speed;

    // Petit bonus si la palette bouge (effet "spin")
    const movingUp = (p === paddles.l)
      ? state.keys.has('KeyW')
      : state.keys.has('ArrowUp');
    const movingDown = (p === paddles.l)
      ? state.keys.has('KeyS')
      : state.keys.has('ArrowDown');

    if (movingUp) ball.vy -= 40;
    if (movingDown) ball.vy += 40;
  }

  function update(dt){
    if (state.paused || state.awaitingServe || state.gameOver) return;

    // paddles
    const l = paddles.l;
    const r = paddles.r;

    if (state.keys.has('KeyW')) l.y -= l.speed * dt;
    if (state.keys.has('KeyS')) l.y += l.speed * dt;
    if (state.keys.has('ArrowUp')) r.y -= r.speed * dt;
    if (state.keys.has('ArrowDown')) r.y += r.speed * dt;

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
      // replacer pour éviter de rester "dans" la palette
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
      if (state.score.r >= WIN_SCORE){
        state.gameOver = true;
        hint.textContent = 'Victoire DROITE — Entrée pour recommencer';
        return;
      }
      resetRound(-1); // vers gauche pour servir? (donne un avantage au perdant)
      state.serveDir = -1;
    }
    if (ball.x - ball.r > W){
      state.score.l += 1;
      setScore();
      if (state.score.l >= WIN_SCORE){
        state.gameOver = true;
        hint.textContent = 'Victoire GAUCHE — Entrée pour recommencer';
        return;
      }
      resetRound(1);
      state.serveDir = 1;
    }
  }

  function draw(){
    // fond transparent (le canvas a déjà un fond CSS)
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

  window.addEventListener('keydown', (e) => {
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

  // Kickoff
  newGame();
  requestAnimationFrame(loop);
})();
