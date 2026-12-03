import './calage.scss';
import { PHOTO, SCREEN, formatScreen, screenCurve, screenGeometry } from './screen.js';

// Mode réglage du contour de l'écran (?calage, en développement seulement) :
// des points de passage à déplacer sur la photo, la courbe lisse qui passe
// par eux et l'écran allumé découpé dessus, en direct.

const NS = 'http://www.w3.org/2000/svg';
const HANDLE_RADIUS = 6; // px à l'écran, quel que soit le zoom
const MIN_POINTS = 4;

function svg(tag, attributes = {}) {
  const element = document.createElementNS(NS, tag);
  for (const [key, value] of Object.entries(attributes)) element.setAttribute(key, value);
  return element;
}

function range(key, label, min, max, step, value) {
  return `
    <label class="Calage-field">
      <span class="Calage-label">${label}</span>
      <input type="range" min="${min}" max="${max}" step="${step}" value="${value}" data-key="${key}" />
      <output class="Calage-value" data-for="${key}"></output>
    </label>`;
}

export function startCalage({ stage, screen, button }) {
  let points = SCREEN.points.map((p) => [...p]);
  let selected = -1;
  let drag = null;
  const history = [];

  // Calque de travail sur la photo : la courbe, puis les poignées.
  const overlay = svg('svg', { 'aria-hidden': 'true', class: 'Calage-overlay', viewBox: `0 0 ${PHOTO.width} ${PHOTO.height}` });
  const outline = svg('polygon', { class: 'Calage-curve' });
  const handles = svg('g');
  overlay.append(outline, handles);
  stage.append(overlay);

  const panel = document.createElement('form');
  panel.className = 'Calage';
  panel.innerHTML = `
    <details open>
      <summary class="Calage-title">Calage de l’écran</summary>
      <ul class="Calage-help">
        <li>Glisser un point pour le déplacer ; flèches : 1 px, Maj + flèches : 10 px.</li>
        <li>Double-clic sur la photo : ajoute un point sur la courbe la plus proche.</li>
        <li>Alt + clic sur un point, ou Suppr : le retire.</li>
        <li>Cmd/Ctrl + Z : annule la dernière modification.</li>
        <li>Le zoom se centre sur le point sélectionné.</li>
      </ul>
      <fieldset class="Calage-group">
        <legend>Affichage</legend>
        ${range('zoom', 'Zoom', 1, 4, 0.1, 1)}
        ${range('opacity', 'Écran', 0, 100, 5, 100)}
        <label class="Calage-check">
          <input type="checkbox" data-key="outline" checked /> Courbe et points
        </label>
      </fieldset>
      <p class="Calage-count"></p>
      <div class="Calage-actions">
        <button type="button" data-action="save">Enregistrer</button>
        <button type="button" data-action="copy">Copier</button>
        <button type="button" data-action="reset">Annuler</button>
      </div>
      <p class="Calage-status" role="status"></p>
    </details>`;
  document.body.append(panel);

  const status = panel.querySelector('.Calage-status');
  const count = panel.querySelector('.Calage-count');
  const outputs = Object.fromEntries([...panel.querySelectorAll('output')].map((o) => [o.dataset.for, o]));

  // Pixels de la photo sous le pointeur, zoom compris.
  function toPhoto(event) {
    const point = new DOMPoint(event.clientX, event.clientY).matrixTransform(overlay.getScreenCTM().inverse());
    return [Math.round(point.x), Math.round(point.y)];
  }

  function remember() {
    history.push(points.map((p) => [...p]));
    if (history.length > 100) history.shift();
    status.textContent = '';
  }

  function render() {
    const geometry = screenGeometry({ points });
    Object.assign(screen.style, {
      clipPath: geometry.shape,
      height: geometry.height,
      left: geometry.left,
      top: geometry.top,
      width: geometry.width,
    });
    outline.setAttribute('points', screenCurve(points).curve.map((p) => p.join(',')).join(' '));

    const radius = HANDLE_RADIUS / overlay.getScreenCTM().a;
    handles.replaceChildren(...points.map(([x, y], index) => svg('circle', {
      class: `Calage-handle${index === selected ? ' is-selected' : ''}`,
      cx: x,
      cy: y,
      'data-index': index,
      r: radius,
    })));
    count.textContent = selected >= 0
      ? `${points.length} points — point ${selected + 1} : ${points[selected].join(', ')}`
      : `${points.length} points`;
  }

  function remove(index) {
    if (points.length <= MIN_POINTS) {
      status.textContent = `Il faut garder au moins ${MIN_POINTS} points.`;
      return;
    }
    remember();
    points.splice(index, 1);
    selected = -1;
    render();
  }

  overlay.addEventListener('pointerdown', (event) => {
    const index = event.target.dataset?.index;
    if (index === undefined) return;
    event.preventDefault();
    document.activeElement?.blur(); // les flèches reviennent aux points
    if (event.altKey) {
      remove(Number(index));
      return;
    }
    remember();
    selected = Number(index);
    drag = event.pointerId;
    overlay.setPointerCapture(drag);
    render();
  });

  overlay.addEventListener('pointermove', (event) => {
    if (event.pointerId !== drag) return;
    points[selected] = toPhoto(event);
    render();
  });

  overlay.addEventListener('pointerup', (event) => {
    if (event.pointerId === drag) drag = null;
  });

  // Nouveau point : sur le tronçon de courbe le plus proche du clic.
  overlay.addEventListener('dblclick', (event) => {
    if (event.target.dataset?.index !== undefined) return;
    const [x, y] = toPhoto(event);
    const { curve, segments } = screenCurve(points);
    let nearest = 0;
    curve.forEach(([cx, cy], i) => {
      const [nx, ny] = curve[nearest];
      if (Math.hypot(cx - x, cy - y) < Math.hypot(nx - x, ny - y)) nearest = i;
    });
    remember();
    selected = segments[nearest] + 1;
    points.splice(selected, 0, [x, y]);
    render();
  });

  window.addEventListener('keydown', (event) => {
    if (event.target.closest?.('.Calage')) return;
    if ((event.metaKey || event.ctrlKey) && event.key === 'z') {
      event.preventDefault();
      if (history.length) {
        points = history.pop();
        selected = Math.min(selected, points.length - 1);
        render();
      }
      return;
    }
    if (selected < 0) return;
    const step = event.shiftKey ? 10 : 1;
    const moves = { ArrowDown: [0, step], ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step] };
    if (moves[event.key]) {
      event.preventDefault();
      if (!event.repeat) remember();
      points[selected] = [points[selected][0] + moves[event.key][0], points[selected][1] + moves[event.key][1]];
      render();
    } else if (event.key === 'Delete' || event.key === 'Backspace') {
      event.preventDefault();
      remove(selected);
    } else if (event.key === 'Escape') {
      selected = -1;
      render();
    }
  });

  function view(key, value) {
    if (key === 'zoom') {
      // Centré sur le point sélectionné, sinon sur l'écran entier.
      const xs = points.map(([x]) => x);
      const ys = points.map(([, y]) => y);
      const [cx, cy] = selected >= 0
        ? points[selected]
        : [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2];
      stage.style.transformOrigin = `${(cx / PHOTO.width) * 100}% ${(cy / PHOTO.height) * 100}%`;
      stage.style.transform = `scale(${value})`;
      outputs.zoom.value = `× ${value}`;
      render(); // poignées à taille constante
    } else if (key === 'opacity') {
      screen.style.opacity = value / 100;
      outputs.opacity.value = `${value} %`;
    } else if (key === 'outline') {
      overlay.classList.toggle('is-hidden', !value);
    }
  }

  panel.addEventListener('input', ({ target }) => {
    view(target.dataset.key, target.type === 'checkbox' ? target.checked : Number(target.value));
  });

  panel.addEventListener('click', async ({ target }) => {
    const { action } = target.dataset;
    if (action === 'reset') {
      remember();
      points = SCREEN.points.map((p) => [...p]);
      selected = -1;
      render();
      status.textContent = 'Points enregistrés rétablis.';
    } else if (action === 'copy') {
      await navigator.clipboard.writeText(formatScreen({ points }));
      status.textContent = 'Copié dans le presse-papiers.';
    } else if (action === 'save') {
      const response = await fetch('/__calage', { body: JSON.stringify({ points }), method: 'POST' });
      status.textContent = response.ok
        ? 'Enregistré dans src/screen.js, rechargement…'
        : `Échec : ${await response.text()}`;
    }
  });

  new ResizeObserver(render).observe(stage);
  view('zoom', 1);
  view('opacity', 100);

  // Poste allumé d'office : c'est l'image allumée qu'on cale.
  if (button.getAttribute('aria-pressed') !== 'true') button.click();
}
