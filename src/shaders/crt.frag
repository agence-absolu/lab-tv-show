// Écran cathodique : courbure, balayage, masque RGB, neige, perte de synchro,
// et ouverture de l'image à l'allumage (point → ligne → plein écran).
precision highp float;

varying vec2 vUv;

uniform sampler2D uTex;
uniform vec2 uRes;          // taille du canevas en pixels physiques
uniform float uTexAspect;   // largeur / hauteur de la source
uniform float uTime;

uniform vec2 uScale;        // ouverture de l'image (x, y) de 0 à 1
uniform float uFlash;       // surexposition du faisceau
uniform float uStatic;      // neige
uniform float uRoll;        // défilement vertical (synchro qui décroche)
uniform float uDot;         // point rémanent à l'extinction
uniform float uSignal;      // présence de l'image

const float CURVE = 0.11;   // bombé du verre
const float CORNER = 0.09;  // arrondi des coins de l'image
const vec3 GLASS = vec3(0.05, 0.055, 0.05);  // noir du tube allumé
const vec3 BEAM = vec3(0.85, 0.93, 1.0);     // blanc bleuté du faisceau

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453);
}

// Déforme les coordonnées comme sur un tube bombé.
vec2 bend(vec2 uv) {
  vec2 c = uv * 2.0 - 1.0;
  return c + c * (c.yx * c.yx) * CURVE;
}

// 1 dans le rectangle arrondi de l'image, 0 au-dehors.
float frame(vec2 c) {
  vec2 a = vec2(uRes.x / uRes.y, 1.0);
  vec2 q = abs(c) * a - (a - CORNER);
  float d = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - CORNER;
  float aa = 3.0 / uRes.y;
  return 1.0 - smoothstep(-aa, aa, d);
}

void main() {
  float t = uTime;
  float screenAspect = uRes.x / uRes.y;

  vec2 c = bend(vUv);
  vec2 uv = c * 0.5 + 0.5;
  float inside = frame(c);

  // Ouverture : l'image tient dans un rectangle centré de taille uScale.
  vec2 d = abs(uv - 0.5) - uScale * 0.5;
  float aa = 1.5 / uRes.y;
  float open = (1.0 - smoothstep(-aa, aa, d.x)) * (1.0 - smoothstep(-aa, aa, d.y));
  vec2 p = (uv - 0.5) / max(uScale, vec2(0.0001)) + 0.5;

  // Synchro : lignes qui tremblent, image qui défile verticalement.
  float row = floor(p.y * 260.0);
  float wobble = (hash(vec2(row, floor(t * 24.0))) - 0.5) * (0.0015 + uStatic * 0.03);
  wobble += sin(p.y * 10.0 + t * 2.5) * 0.0006;
  vec2 s = vec2(p.x + wobble, fract(p.y + uRoll));
  float rolling = step(0.0005, fract(uRoll));
  float bar = smoothstep(0.0, 0.04, s.y) * (1.0 - smoothstep(0.96, 1.0, s.y));

  // Cadrage « cover » de la source dans l'écran.
  vec2 st = s - 0.5;
  if (screenAspect > uTexAspect) {
    st.y *= uTexAspect / screenAspect;
  } else {
    st.x *= screenAspect / uTexAspect;
  }
  st += 0.5;

  // Aberration chromatique.
  float ca = 0.0012 + uStatic * 0.006;
  vec3 col = vec3(
    texture2D(uTex, st + vec2(ca, 0.0)).r,
    texture2D(uTex, st).g,
    texture2D(uTex, st - vec2(ca, 0.0)).b
  ) * uSignal;
  col *= mix(1.0, bar, rolling);

  // Neige et grain permanent.
  float grain = hash(floor(gl_FragCoord.xy / 2.0) + fract(t * 7.13) * 100.0);
  col = mix(col, vec3(grain), uStatic);
  col += (grain - 0.5) * 0.05;

  // Lignes de balayage, qui suivent la courbure.
  float scan = 0.5 + 0.5 * sin(uv.y * uRes.y * 3.14159 / 1.5);
  col *= 0.76 + 0.24 * scan;

  // Masque à trous RGB, discret.
  float m = mod(gl_FragCoord.x, 3.0);
  col *= vec3(m < 1.0 ? 1.0 : 0.86, (m >= 1.0 && m < 2.0) ? 1.0 : 0.86, m >= 2.0 ? 1.0 : 0.86);

  // Scintillement et vignettage.
  col *= 0.97 + 0.03 * hash(vec2(floor(t * 60.0), 1.0));
  float v = max(16.0 * uv.x * uv.y * (1.0 - uv.x) * (1.0 - uv.y), 0.0);
  col *= pow(v, 0.2) * 1.15;

  // Faisceau surexposé à l'allumage ; le noir d'un tube allumé reste gris.
  col = mix(col, BEAM * 1.5, uFlash);
  col = clamp(GLASS + col * (1.0 - GLASS), 0.0, 1.0);

  // Halo autour de la ligne lumineuse et point rémanent au centre.
  float dist = length(max(d, 0.0) * vec2(screenAspect, 1.0));
  float r = length((uv - 0.5) * vec2(screenAspect, 1.0));
  vec3 light = BEAM * (
    exp(-dist * 45.0) * uFlash * 0.7 * (1.0 - open) +
    (exp(-r * 70.0) * 1.5 + exp(-r * 16.0) * 0.25) * uDot
  ) * inside;

  // Canevas transparent hors de l'image : le verre de la photo reste visible.
  // Sortie en alpha prémultiplié.
  float a = open * inside;
  float alpha = min(a + max(light.r, max(light.g, light.b)), 1.0);
  gl_FragColor = vec4(min(col * a + light, vec3(alpha)), alpha);
}
