import { readFileSync, writeFileSync } from 'node:fs';
import { defineConfig } from 'vite';
import { SCREEN, formatScreen, isScreen, screenGeometry } from './src/screen.js';

// Le site est servi depuis un sous-répertoire du lab (lab.agence-absolu.com/<slug>/).
// Le slug est le nom npm du projet : rien à régler ici, la démo se déploie
// dans le dossier qui porte son nom.
// BASE_PATH surcharge au besoin (racine de domaine : BASE_PATH=/).
const { name } = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8'));
const base = process.env.BASE_PATH || `/${name}/`;

// Contour du verre (src/screen.js), passé aux styles en variables Sass.
const screen = screenGeometry(SCREEN);
const screenVariables = ['left', 'top', 'width', 'height', 'shape']
  .map((key) => `$screen-${key}: ${screen[key]};`)
  .join('\n');

// Mode ?calage : « Enregistrer » réécrit le bloc SCREEN de src/screen.js.
// Le serveur redémarre de lui-même, la page se recharge avec le contour.
const screenFile = new URL('./src/screen.js', import.meta.url);

function calage() {
  return {
    name: 'calage',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/__calage', (req, res) => {
        if (req.method !== 'POST') {
          res.statusCode = 405;
          res.end();
          return;
        }
        let body = '';
        req.on('data', (chunk) => { body += chunk; });
        req.on('end', () => {
          try {
            const values = JSON.parse(body);
            if (!isScreen(values)) throw new Error('Il faut au moins 4 points de passage');
            const source = readFileSync(screenFile, 'utf8');
            const next = source.replace(
              /(\/\/ calage:début\n)[\s\S]*?(\n\/\/ calage:fin)/,
              `$1${formatScreen(values)}$2`,
            );
            writeFileSync(screenFile, next);
            res.statusCode = 204;
            res.end();
          } catch (error) {
            res.statusCode = 400;
            res.end(error.message);
          }
        });
      });
    },
  };
}

export default defineConfig({
  base,
  css: {
    preprocessorOptions: {
      scss: { additionalData: `${screenVariables}\n` },
    },
  },
  plugins: [calage()],
  server: { open: true },
});
