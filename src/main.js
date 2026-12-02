import { gsap } from 'gsap';
import './style.scss';
import { createCrt } from './crt.js';
import { createSound } from './sound.js';
import { createTestCard } from './testcard.js';

// Vidéo diffusée à l'allumage : déposer le fichier dans public/video/.
// Tant qu'il manque, le poste affiche la mire.
const VIDEO_URL = `${import.meta.env.BASE_URL}video/emission.mp4`;

const tv = document.querySelector('[data-tv]');
const screen = document.querySelector('[data-screen]');
const canvas = document.querySelector('[data-canvas]');
const button = document.querySelector('[data-power]');
const label = button.querySelector('.Tv-powerLabel');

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

const crt = createCrt(canvas);

if (crt) {
  let idleDrawn = false;
  new ResizeObserver(() => {
    crt.resize();
    idleDrawn = false;
  }).observe(canvas);

  // Poste éteint et animation finie : une seule image suffit.
  gsap.ticker.add((time) => {
    const busy = isOn || timeline?.isActive();
    if (!busy && idleDrawn) return;
    crt.render(state, time);
    idleDrawn = !busy;
  });
} else {
  // Sans WebGL : la vidéo s'affiche telle quelle dans l'écran.
  video.className = 'Tv-fallback';
  screen.append(video);
}

function setSource() {
  if (hasVideo) {
    video.currentTime = 0;
    video.play().catch(() => {});
  }
  crt?.setSource(hasVideo ? video : testCard);
}

function updateButton() {
  tv.classList.toggle('is-on', isOn);
  button.setAttribute('aria-pressed', String(isOn));
  label.textContent = isOn ? 'Éteindre la télévision' : 'Allumer la télévision';
}

function powerOn() {
  isOn = true;
  updateButton();
  timeline?.kill();
  setSource();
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
  crt?.setSource(testCard);
  sound.glitch();
  if (!reduceMotion) gsap.fromTo(state, { static: 0.8 }, { static: 0, duration: 0.7, ease: 'power2.in' });
});

button.addEventListener('click', () => (isOn ? powerOff() : powerOn()));
