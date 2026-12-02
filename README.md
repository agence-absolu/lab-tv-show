# Démo Lab Absolu

Une démo de plus dans l’univers du Lab Absolu.

Démo du lab Absolu, publiée sur **https://lab.agence-absolu.com/tv-show/**.

## Développement

```bash
npm install
npm run dev       # http://localhost:5173/tv-show/
npm run build     # compile dans dist/
npm run preview   # prévisualise dist/ sur le même sous-chemin
```

Le site est servi depuis un sous-répertoire du lab : `vite.config.js` déduit la
base des chemins du nom npm (`tv-show`). `BASE_PATH=/ npm run build` pour une
racine de domaine.

## Le poste

- `src/shaders/crt.frag` : l'effet cathodique (courbure, balayage, neige,
  synchro, ouverture point → ligne → écran). Les réglages fixes sont les
  constantes en tête de fichier.
- `src/main.js` : les timelines GSAP d'allumage et d'extinction, qui pilotent
  les uniforms du shader.
- `src/style.scss` : la scène. La photo (Francisco Andreotti, Unsplash) couvre
  l'écran, cadrée sur le poste ; l'écran et le bouton sont posés en % de la
  photo, d'après des mesures faites sur l'original 4000 × 6000 (variables en
  tête de fichier).

Programme : à l'allumage, la mire ; quelques secondes plus tard, changement
de chaîne vers l'émission ; à la fin de la vidéo, retour à la mire.
L'émission se dépose dans `public/video/emission.mp4` (H.264 + AAC). Sans
elle, le poste diffuse l'image fixe `src/assets/benjamin.webp`. Elle est cadrée en *cover* dans un écran
4:3 : un cadrage paysage, visage centré, se rogne le moins.

## Publication

`.github/workflows/deploy.yml` compile et envoie `dist/` par rsync sur SSH dans
`lab.agence-absolu.com/lab-projects/tv-show/` à chaque push sur `main` — ou à
la demande, onglet Actions. Le hub sert ce dossier sur `/tv-show/` sans
aucune configuration de son côté.

### 1. Le dépôt

```bash
gh repo create agence-absolu/lab-tv-show --public --source=. --push
```

**Public, obligatoirement** : les secrets SSH sont définis au niveau de
l'organisation `agence-absolu`, et GitHub ne les partage qu'avec les dépôts
publics (limite du plan gratuit). Un dépôt privé verrait son workflow échouer
faute de secrets.

### 2. Les secrets

Rien à créer dans le dépôt : le workflow lit ceux de l'organisation
(Settings de l'organisation › Secrets and variables › Actions).

| Secret | Contenu |
| --- | --- |
| `LAB_SSH_HOST` | hôte SSH Infomaniak (`…ssh.hosting-ik.com`) |
| `LAB_SSH_USER` | compte SSH |
| `LAB_SSH_PASSWORD` | mot de passe |
| `LAB_SSH_KNOWN_HOSTS` | facultatif — sortie de `ssh-keyscan <hôte>`, pour épingler l'empreinte du serveur |

Sans le dernier, le workflow relève l'empreinte du serveur au premier contact
et la croit sur parole. Un secret de dépôt du même nom, s'il en existe un,
prime sur celui de l'organisation.

Pourquoi un mot de passe et pas une clé : chez Infomaniak, l'authentification
par clé n'est pas disponible sur un site Node.js et le port FTP est filtré.

### 3. Pousser

Premier push sur `main` : le workflow compile, envoie, et la démo apparaît sur
la page d'accueil du lab.

## Règles du hub

- le slug (`"name"` de `package.json`) est en minuscules : lettres, chiffres,
  tirets ;
- `index.html` est revalidé à chaque visite, le reste est mis en cache un an —
  les bundles portent une empreinte dans leur nom (Vite le fait) ;
- une URL sans extension qui ne correspond à aucun fichier retombe sur
  `index.html` (routage côté client).
