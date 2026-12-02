import { gsap } from 'gsap';
import './style.scss';
import { createCrt } from './crt.js';
import { createSound } from './sound.js';
import { createTestCard } from './testcard.js';

// Vidéo diffusée à l'allumage : déposer le fichier dans public/video/.
// Tant qu'il manque, le poste affiche la mire.
const VIDEO_URL = `${import.meta.env.BASE_URL}video/emission.mp4`;

const scene = document.querySelector('[data-scene]');
const stage = scene.querySelector('.Stage');
const screen = scene.querySelector('[data-screen]');
const canvas = scene.querySelector('[data-canvas]');
const button = scene.querySelector('[data-power]');
const label = button.querySelector('.Stage-powerLabel');
const hint = scene.querySelector('[data-hint]');

const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const sound = createSound();
const testCard = createTestCard();

const video = document.createElement('video');
video.src = VIDEO_URL;
video.playsInline = true;
video.preload = 'auto';
let hasVideo = false;
video.addEventListener('loadeddata', () => { hasVideo = true; });
video.addEventListener('error', () => { hasVideo = false; });

// État de l'écran, animé par GSAP et lu par le shader à chaque image.
const state = { scaleX: 0, scaleY: 0, flash: 0, static: 0, roll: 0, dot: 0, signal: 0 };
let isOn = false;
let timeline = null;
let source = testCard;

/**
 * Couleur moyenne de l'image diffusée, échantillonnée sur 8 × 8 pixels
 * dix fois par seconde : elle teinte la lumière projetée dans la cuisine.
 */
const probe = document.createElement('canvas');
probe.width = 8;
probe.height = 8;
const probeCtx = probe.getContext('2d', { willReadFrequently: true });
const tint = { r: 0.8, g: 0.85, b: 1, luma: 0.6 };
let lastProbe = -1;

function sampleTint(time) {
  if (time - lastProbe < 0.1) return;
  if (source === video && video.readyState < video.HAVE_CURRENT_DATA) return;
  lastProbe = time;
  probeCtx.drawImage(source, 0, 0, 8, 8);
  const data = probeCtx.getImageData(0, 0, 8, 8).data;
  let r = 0;
  let g = 0;
  let b = 0;
  for (let i = 0; i < data.length; i += 4) {
    r += data[i];
    g += data[i + 1];
    b += data[i + 2];
  }
  const n = (data.length / 4) * 255;
  tint.r += (r / n - tint.r) * 0.4;
  tint.g += (g / n - tint.g) * 0.4;
  tint.b += (b / n - tint.b) * 0.4;
  tint.luma = 0.3 * tint.r + 0.59 * tint.g + 0.11 * tint.b;
}

// Intensité et teinte de la lumière du tube, en variables CSS.
function updateGlow(time) {
  sampleTint(time);
  const area = Math.min(state.scaleX * state.scaleY * 4, 1);
  const beam = Math.max(state.flash, state.static * 0.7);
  const level = (Math.max(beam, state.signal * (0.3 + 0.7 * tint.luma)) * (0.35 + 0.65 * area) + state.dot * 0.2)
    * (0.93 + 0.07 * Math.random());
  const mix = (c) => Math.round((c + (1 - c) * beam) * 255);
  scene.style.setProperty('--glow', (level * 0.55).toFixed(3));
  scene.style.setProperty('--glow-rgb', `${mix(tint.r)} ${mix(tint.g)} ${mix(tint.b)}`);
}

const crt = createCrt(canvas);

if (crt) {
  let idleDrawn = false;
  new ResizeObserver(() => {
    crt.resize();
    idleDrawn = false;
  }).observe(canvas);

  // Poste éteint et animation finie : une dernière image, puis plus rien.
  gsap.ticker.add((time) => {
    const busy = isOn || timeline?.isActive();
    if (!busy && idleDrawn) return;
    crt.render(state, time);
    updateGlow(time);
    idleDrawn = !busy;
  });
} else {
  // Sans WebGL : la vidéo s'affiche telle quelle dans l'écran.
  video.className = 'Stage-fallback';
  screen.append(video);
}

function setSource(next) {
  source = next;
  lastProbe = -1;
  crt?.setSource(next);
}

function startProgram() {
  if (hasVideo) {
    video.currentTime = 0;
    video.play().catch(() => {});
  }
  setSource(hasVideo ? video : testCard);
}

function updateButton() {
  stage.classList.toggle('is-on', isOn);
  stage.classList.add('was-used');
  hint.classList.add('is-hidden');
  button.setAttribute('aria-pressed', String(isOn));
  label.textContent = isOn ? 'Éteindre la télévision' : 'Allumer la télévision';
}

function powerOn() {
  isOn = true;
  updateButton();
  timeline?.kill();
  startProgram();
  sound.powerOn();

  if (reduceMotion) {
    timeline = gsap.timeline()
      .set(state, { scaleX: 1, scaleY: 1, flash: 0, static: 0, roll: 0, dot: 0 })
      .fromTo(state, { signal: 0 }, { signal: 1, duration: 0.4 });
    return;
  }

  // Point lumineux → ligne horizontale → ouverture verticale, surexposée,
  // puis la neige se dissipe pendant que l'image accroche sa synchro.
  timeline = gsap.timeline()
    .set(state, { scaleX: 0.003, scaleY: 0.006, flash: 1, static: 1, roll: 0, dot: 0, signal: 0 })
    .to(state, { scaleX: 1, duration: 0.22, ease: 'power3.out' }, 0.06)
    .to(state, { scaleY: 1, duration: 0.45, ease: 'expo.out' }, '>-0.02')
    .to(state, { flash: 0, duration: 0.7, ease: 'power2.out' }, '<0.05')
    .to(state, { signal: 1, duration: 0.6, ease: 'power1.in' }, '<0.1')
    .to(state, { static: 0, duration: 1.6, ease: 'power3.in' }, '<')
    .to(state, { roll: 3, duration: 1.8, ease: 'power3.out' }, '<');
}

function powerOff() {
  isOn = false;
  updateButton();
  timeline?.kill();
  video.pause();
  sound.powerOff();

  if (reduceMotion) {
    timeline = gsap.timeline()
      .to(state, { signal: 0, duration: 0.3 })
      .set(state, { scaleX: 0, scaleY: 0 });
    return;
  }

  // L'image s'écrase en ligne, puis en point qui s'éteint lentement.
  timeline = gsap.timeline()
    .to(state, { flash: 0.9, static: 0, duration: 0.1, ease: 'power1.out' })
    .to(state, { scaleY: 0.006, duration: 0.2, ease: 'power3.in' }, 0)
    .to(state, { scaleX: 0.003, duration: 0.16, ease: 'power3.in' })
    .set(state, { scaleX: 0, scaleY: 0, flash: 0, dot: 1 })
    .to(state, { dot: 0, duration: 1.2, ease: 'power2.out' });
}

// Fin de l'émission : un coup de neige et retour à la mire.
video.addEventListener('ended', () => {
  if (!isOn) return;
  setSource(testCard);
  sound.glitch();
  if (!reduceMotion) gsap.fromTo(state, { static: 0.8 }, { static: 0, duration: 0.7, ease: 'power2.in' });
});

button.addEventListener('click', () => (isOn ? powerOff() : powerOn()));
