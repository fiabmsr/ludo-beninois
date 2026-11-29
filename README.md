# Ludo Béninois

Jeu de Ludo selon les règles (au regarde de ce que j'ai eu à jouer quand j'étais enfant) pratiquées au Bénin : mode solo, mode local entre amis et mode en ligne temps réel (2 à 4 joueurs). En ligne, le créateur de la salle choisit sa couleur et les invités sont placés automatiquement (en face à face à 2 joueurs).

## L'histoire

Récemment, j'ai joué à plusieurs jeux de Ludo en ligne et sur Android, mais je me suis rendu compte que ça ne ressemblait pas du tout à celui qu'on pratique au Bénin. Mon grand frère, Christian FASSINOU, m'a confirmé que j'avais raison.

Comme je maîtrise Python et le développement web, j'ai décidé de coder ma propre version. En cours de route, entre les 12 règles spécifiques, les cas particuliers, le plateau et le mode en ligne, j'ai vu que le chantier était costaud et que je n'arriverais pas à tout boucler seul facilement. J'ai donc posé toute la logique et les règles, puis j'ai demandé à l'IA de m'épauler pour m'aider à construire et finaliser le jeu.

## Installation locale

```bash
pip install -r requirements.txt
```

## Lancement (PC et téléphone sur le même Wi-Fi)

```bash
python serveur.py
```

Le terminal affiche les deux adresses à ouvrir :
- PC : `http://localhost:3000`
- Téléphone : `http://<IP_LOCALE>:3000`

## Déploiement Docker / Coolify

Le dépôt contient un `Dockerfile`, un `docker-compose.yml` et un workflow `.github/workflows/docker.yml` :
- À chaque push sur `main`, GitHub lance les tests puis publie l'image sur `ghcr.io/<compte>/<depot>:latest`.
- Sur Coolify, utiliser cette image (port exposé `3000`, `FAIRE_CONFIANCE_PROXY=1`, `TZ=Africa/Porto-Novo`).
- Optionnel : ajouter les secrets GitHub `COOLIFY_WEBHOOK_URL` (et `COOLIFY_API_TOKEN` si requis) pour redéployer automatiquement après chaque push.
- `HEALTHCHECK` intégré sur `/`.

## Administration en ligne de commande

Aucune interface admin ni port admin n'est ouvert. Pour suivre les salles actives et la RAM :

- Taper `stats` directement dans le terminal du serveur.
- Ou exécuter dans un second terminal (ou dans le terminal du conteneur) :

```bash
python stats.py
```

## Tests

```bash
python -m unittest discover -s tests
```

## Auteur

Fait par [Ives FASSINOU](https://fiab.website).
