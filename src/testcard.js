/**
 * Mire dessinée en 2D, diffusée quand aucune vidéo n'est disponible
 * ou une fois l'émission terminée.
 */
export function createTestCard() {
  const canvas = document.createElement('canvas');
  canvas.width = 640;
  canvas.height = 480;
  const ctx = canvas.getContext('2d');
  const { width: w, height: h } = canvas;

  // Barres de couleur.
  const bars = ['#c0c0c0', '#c0c000', '#00c0c0', '#00c000', '#c000c0', '#c00000', '#0000c0'];
  const bw = w / bars.length;
  bars.forEach((color, i) => {
    ctx.fillStyle = color;
    ctx.fillRect(i * bw, 0, bw + 1, h * 0.67);
  });

  // Bande inversée.
  [...bars].reverse().forEach((color, i) => {
    ctx.fillStyle = i % 2 ? '#111' : color;
    ctx.fillRect(i * bw, h * 0.67, bw + 1, h * 0.08);
  });

  // Dégradé de gris.
  for (let i = 0; i < 6; i += 1) {
    const g = Math.round((i / 5) * 235);
    ctx.fillStyle = `rgb(${g},${g},${g})`;
    ctx.fillRect((i * w) / 6, h * 0.75, w / 6 + 1, h * 0.25);
  }

  // Cercle de centrage et cartouche.
  ctx.strokeStyle = '#fff';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(w / 2, h / 2, h * 0.36, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = '#111';
  ctx.fillRect(w * 0.27, h * 0.4, w * 0.46, h * 0.2);
  ctx.fillStyle = '#f2efe9';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 44px system-ui, sans-serif';
  ctx.fillText('TV SHOW', w / 2, h * 0.475);
  ctx.font = '18px system-ui, sans-serif';
  ctx.fillText('LAB ABSOLU', w / 2, h * 0.55);

  return canvas;
}
