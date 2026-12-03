// Verre de l'écran sur la photo originale (4000 × 6000 px), biseau compris :
// une courbe fermée et lisse (spline de Catmull-Rom centripète) qui passe
// par les points ci-dessous, en px de la photo, dans le sens horaire.
// vite.config.js en tire les variables $screen-* de style.scss.
// Réglable à l'œil en développement avec ?calage, qui réécrit le bloc suivant.
// calage:début
export const SCREEN = {
  points: [
    [2501, 3423],
    [2498, 3627],
    [2447, 3921],
    [2198, 3969],
    [1956, 3975],
    [1690, 3963],
    [1445, 3920],
    [1393, 3725],
    [1381, 3489],
    [1393, 3254],
    [1454, 3048],
    [1692, 2995],
    [1964, 2987],
    [2242, 2995],
    [2478, 3052],
    [2502, 3238],
  ],
};
// calage:fin

export const PHOTO = { width: 4000, height: 6000 };

const SAMPLES = 16; // points calculés entre deux points de passage

function lerp(a, b, ta, tb, t) {
  const u = (t - ta) / (tb - ta);
  return [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u];
}

// Paramètre centripète : racine de la distance, pour ni boucle ni pointe.
function knot(a, b) {
  return Math.max(Math.hypot(b[0] - a[0], b[1] - a[1]) ** 0.5, 1e-6);
}

/**
 * Contour lissé en px de la photo. Renvoie aussi, pour chaque point
 * calculé, l'indice du point de passage qui ouvre son tronçon.
 */
export function screenCurve(points, samples = SAMPLES) {
  const curve = [];
  const segments = [];
  const n = points.length;
  for (let i = 0; i < n; i += 1) {
    const p0 = points[(i - 1 + n) % n];
    const p1 = points[i];
    const p2 = points[(i + 1) % n];
    const p3 = points[(i + 2) % n];
    const t1 = knot(p0, p1);
    const t2 = t1 + knot(p1, p2);
    const t3 = t2 + knot(p2, p3);
    for (let j = 0; j < samples; j += 1) {
      const t = t1 + (t2 - t1) * (j / samples);
      const a1 = lerp(p0, p1, 0, t1, t);
      const a2 = lerp(p1, p2, t1, t2, t);
      const a3 = lerp(p2, p3, t2, t3, t);
      curve.push(lerp(lerp(a1, a2, 0, t2, t), lerp(a2, a3, t1, t3, t), t1, t2, t));
      segments.push(i);
    }
  }
  return { curve, segments };
}

/** Boîte de l'écran en % de la photo, et contour en % de cette boîte. */
export function screenGeometry(s) {
  const { curve } = screenCurve(s.points);
  const xs = curve.map(([x]) => x);
  const ys = curve.map(([, y]) => y);
  const x = Math.min(...xs);
  const y = Math.min(...ys);
  const w = Math.max(...xs) - x;
  const h = Math.max(...ys) - y;
  const shape = curve
    .map(([px, py]) => `${(((px - x) / w) * 100).toFixed(2)}% ${(((py - y) / h) * 100).toFixed(2)}%`)
    .join(', ');
  return {
    left: `${((x / PHOTO.width) * 100).toFixed(3)}%`,
    top: `${((y / PHOTO.height) * 100).toFixed(3)}%`,
    width: `${((w / PHOTO.width) * 100).toFixed(3)}%`,
    height: `${((h / PHOTO.height) * 100).toFixed(3)}%`,
    shape: `polygon(${shape})`,
  };
}

/** Des points de passage valides : au moins 4 couples de nombres. */
export function isScreen(s) {
  return Array.isArray(s?.points)
    && s.points.length >= 4
    && s.points.every((p) => Array.isArray(p) && p.length === 2 && p.every(Number.isFinite));
}

/** Le bloc SCREEN tel qu'il s'écrit dans ce fichier. */
export function formatScreen(s) {
  const lines = s.points.map(([x, y]) => `    [${Math.round(x)}, ${Math.round(y)}],`);
  return `export const SCREEN = {\n  points: [\n${lines.join('\n')}\n  ],\n};`;
}
