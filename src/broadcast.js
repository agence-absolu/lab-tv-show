import silhouetteUrl from './assets/benjamin-silhouette.webp';

/**
 * Image diffusée pendant l'émission : la vidéo, et une nuée de petits cœurs
 * gris en pixel art qui surgissent de derrière les épaules de Benjamin une
 * fois qu'il a fini de parler. Dessinée dans un canevas que le shader reçoit
 * comme source : les cœurs passent au phosphore comme le reste.
 */

// Silhouette de Benjamin, une par image sur la partie muette de la vidéo
// (segmentation de personnes de macOS, 12,5 images/s à partir de 2,8 s),
// en planche de 6 colonnes de 280 × 208 px. Redessiné par-dessus les cœurs,
// il passe devant eux.
const MATTE = { cols: 6, count: 33, fps: 12.5, height: 208, start: 2.8, width: 280 };

// Cœur en pixel art : x = remplissage, h = reflet ; le contour se calcule.
const PATTERN = [
  '.xx.xx.',
  'xhxxxxx',
  'xxxxxxx',
  '.xxxxx.',
  '..xxx..',
  '...x...',
];
const SHADES = [165, 185, 205, 225]; // gris du remplissage

// Départs derrière les épaules (fractions de l'image), en partant vers
// l'extérieur : -1 à gauche, 1 à droite.
const SHOULDERS = [
  { out: -1, x: [0.36, 0.43], y: [0.68, 0.8] },
  { out: 1, x: [0.6, 0.67], y: [0.68, 0.8] },
];
const RATE = 14; // cœurs par seconde et par épaule

const random = (min, max) => min + Math.random() * (max - min);

// Un sprite par nuance, à 1 px par pixel du dessin, contour compris.
function sprite(grey) {
  const w = PATTERN[0].length + 2;
  const h = PATTERN.length + 2;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  const filled = (x, y) => PATTERN[y - 1]?.[x - 1] && PATTERN[y - 1][x - 1] !== '.';
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const cell = PATTERN[y - 1]?.[x - 1];
      let color = null;
      if (cell === 'x') color = grey;
      else if (cell === 'h') color = Math.min(grey + 40, 255);
      else if (filled(x - 1, y) || filled(x + 1, y) || filled(x, y - 1) || filled(x, y + 1)) color = 55;
      if (color !== null) {
        ctx.fillStyle = `rgb(${color} ${color} ${color})`;
        ctx.fillRect(x, y, 1, 1);
      }
    }
  }
  return canvas;
}

export function createBroadcast(video, { heartsFrom }) {
  const canvas = document.createElement('canvas');
  canvas.width = 1120;
  canvas.height = 832;
  const ctx = canvas.getContext('2d');

  // Benjamin découpé sur sa silhouette, à poser sur les cœurs.
  const front = document.createElement('canvas');
  const frontCtx = front.getContext('2d');
  const silhouette = new Image();
  silhouette.src = silhouetteUrl;

  const sprites = SHADES.map(sprite);
  let hearts = [];
  let last = null;
  const next = SHOULDERS.map(() => 0); // délai avant le prochain cœur, par épaule

  // Chaque cœur a sa trajectoire : il part vers l'extérieur en montant, avec
  // deux ondulations de fréquences tirées au hasard et une vitesse qui fluctue.
  function spawn(shoulder) {
    const { width: w, height: h } = canvas;
    hearts.push({
      age: 0,
      drift: shoulder.out * random(0.03, 0.12) * w,
      life: random(1.4, 2.6),
      sprite: sprites[Math.floor(Math.random() * sprites.length)],
      speed: random(0.16, 0.34) * h,
      surge: { amount: random(0.1, 0.4), freq: random(1, 3), phase: random(0, Math.PI * 2) },
      unit: Math.round(random(3, 6)), // taille d'un pixel du dessin, en px de la vidéo
      waves: [
        { amp: random(0.004, 0.018) * w, freq: random(1.5, 4.5), phase: random(0, Math.PI * 2) },
        { amp: random(0.002, 0.008) * w, freq: random(5, 9), phase: random(0, Math.PI * 2) },
      ],
      x: random(...shoulder.x) * w,
      y: random(...shoulder.y) * h,
    });
  }

  function drawHearts(dt) {
    ctx.imageSmoothingEnabled = false;
    hearts = hearts.filter((heart) => heart.age < heart.life);
    for (const heart of hearts) {
      heart.age += dt;
      const { age, surge, unit, waves } = heart;
      heart.y -= heart.speed * (1 + Math.sin(surge.phase + age * surge.freq) * surge.amount) * dt;
      heart.x += heart.drift * dt;
      const t = age / heart.life;
      // Disparition par paliers, pas en fondu : plus « 8 bits ».
      ctx.globalAlpha = Math.ceil(Math.min((1 - t) / 0.4, 1) * 3) / 3;
      const x = heart.x + waves.reduce((sum, w) => sum + Math.sin(w.phase + age * w.freq) * w.amp, 0);
      const { width: sw, height: sh } = heart.sprite;
      // Position calée sur la grille du dessin.
      const px = Math.round((x - (sw * unit) / 2) / unit) * unit;
      const py = Math.round((heart.y - (sh * unit) / 2) / unit) * unit;
      ctx.drawImage(heart.sprite, px, py, sw * unit, sh * unit);
    }
    ctx.globalAlpha = 1;
    ctx.imageSmoothingEnabled = true;
  }

  // Benjamin repassé devant : la vidéo découpée sur sa silhouette du moment.
  function drawFront() {
    if (!silhouette.complete || !silhouette.naturalWidth) return;
    const frame = Math.min(Math.max(Math.round((video.currentTime - MATTE.start) * MATTE.fps), 0), MATTE.count - 1);
    front.width = canvas.width;
    front.height = canvas.height;
    frontCtx.drawImage(video, 0, 0, front.width, front.height);
    frontCtx.globalCompositeOperation = 'destination-in';
    frontCtx.drawImage(
      silhouette,
      (frame % MATTE.cols) * MATTE.width,
      Math.floor(frame / MATTE.cols) * MATTE.height,
      MATTE.width,
      MATTE.height,
      0,
      0,
      front.width,
      front.height,
    );
    frontCtx.globalCompositeOperation = 'source-over';
    ctx.drawImage(front, 0, 0);
  }

  function draw(now) {
    if (canvas.width !== video.videoWidth && video.videoWidth) {
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
    }
    const dt = last === null ? 0 : Math.min(now - last, 0.1);
    last = now;

    // Retour au début de la vidéo : plus aucun cœur.
    if (video.currentTime < heartsFrom) {
      hearts = [];
      next.fill(0);
    } else if (!video.paused && !video.ended) {
      // Départs irréguliers, indépendants d'une épaule à l'autre.
      SHOULDERS.forEach((shoulder, i) => {
        next[i] -= dt;
        while (next[i] <= 0) {
          spawn(shoulder);
          next[i] += -Math.log(1 - Math.random()) / RATE;
        }
      });
    }

    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    if (hearts.length) {
      drawHearts(dt);
      drawFront();
    }
  }

  function reset() {
    hearts = [];
    next.fill(0);
    last = null;
  }

  return { canvas, draw, reset };
}
