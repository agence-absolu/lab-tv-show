import vertexSource from './shaders/crt.vert?raw';
import fragmentSource from './shaders/crt.frag?raw';

function compile(gl, type, source) {
  const shader = gl.createShader(type);
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    throw new Error(gl.getShaderInfoLog(shader));
  }
  return shader;
}

/**
 * Rendu WebGL de l'écran cathodique sur un canevas.
 * Renvoie null si WebGL n'est pas disponible.
 */
export function createCrt(canvas) {
  const gl = canvas.getContext('webgl', { alpha: true, antialias: false, premultipliedAlpha: true });
  if (!gl) return null;

  const program = gl.createProgram();
  gl.attachShader(program, compile(gl, gl.VERTEX_SHADER, vertexSource));
  gl.attachShader(program, compile(gl, gl.FRAGMENT_SHADER, fragmentSource));
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    throw new Error(gl.getProgramInfoLog(program));
  }
  gl.useProgram(program);

  // Un quad plein écran en triangle strip.
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const position = gl.getAttribLocation(program, 'aPosition');
  gl.enableVertexAttribArray(position);
  gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);

  const uniform = (name) => gl.getUniformLocation(program, name);
  const loc = {
    res: uniform('uRes'),
    texAspect: uniform('uTexAspect'),
    time: uniform('uTime'),
    scale: uniform('uScale'),
    flash: uniform('uFlash'),
    static: uniform('uStatic'),
    roll: uniform('uRoll'),
    dot: uniform('uDot'),
    signal: uniform('uSignal'),
    mono: uniform('uMono'),
  };

  // Texture de la source (vidéo ou mire). Tailles quelconques : pas de mipmap, bords bloqués.
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, 1, 1, 0, gl.RGB, gl.UNSIGNED_BYTE, new Uint8Array(3));

  let source = null;
  let aspect = 4 / 3;
  let lastFrame = -1;
  let live = false;

  // live : canevas redessiné à chaque image (vidéo + incrustations).
  function setSource(element, options = {}) {
    source = element;
    live = Boolean(options.live);
    lastFrame = -1;
  }

  // N'envoie au GPU que les images nouvelles.
  function upload() {
    if (!source) return;
    if (source instanceof HTMLVideoElement) {
      if (source.readyState < source.HAVE_CURRENT_DATA || !source.videoWidth) return;
      if (source.currentTime === lastFrame) return;
      lastFrame = source.currentTime;
      aspect = source.videoWidth / source.videoHeight;
    } else if (live) {
      aspect = source.width / source.height;
    } else {
      // Canevas ou image fixe : un seul envoi, une fois l'image chargée.
      if (lastFrame === 0 || source.complete === false) return;
      lastFrame = 0;
      aspect = (source.naturalWidth || source.width) / (source.naturalHeight || source.height);
    }
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, source);
  }

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const { width, height } = canvas.getBoundingClientRect();
    canvas.width = Math.max(1, Math.round(width * dpr));
    canvas.height = Math.max(1, Math.round(height * dpr));
    gl.viewport(0, 0, canvas.width, canvas.height);
  }

  function render(state, time) {
    upload();
    gl.uniform2f(loc.res, canvas.width, canvas.height);
    gl.uniform1f(loc.texAspect, aspect);
    gl.uniform1f(loc.time, time);
    gl.uniform2f(loc.scale, state.scaleX, state.scaleY);
    gl.uniform1f(loc.flash, state.flash);
    gl.uniform1f(loc.static, state.static);
    gl.uniform1f(loc.roll, state.roll);
    gl.uniform1f(loc.dot, state.dot);
    gl.uniform1f(loc.signal, state.signal);
    gl.uniform1f(loc.mono, state.mono);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  return { setSource, resize, render };
}
