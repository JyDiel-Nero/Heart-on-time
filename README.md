# Cœur assaisonné — site (Git + Cloudflare Pages + Decap CMS)

## Structure
- `index.html` : le site (une page, navigation par `#ete`, `#desert`, `#oasis`, `#printemps`, `#integrale`, `#acheter`). Il lit tout son contenu dans `data/`.
- `data/*.json` : **tous les textes et titres** (modifiés par le CMS, ne pas éditer à la main sauf besoin).
- `admin/` : le CMS, ouvert sur `https://VOTRE-DOMAINE/admin`.
- `functions/api/auth.js` : connexion GitHub du CMS.

## 1. Mise en ligne (une fois)
1. Créer un repo GitHub, y pousser ce dossier.
2. Cloudflare → Workers & Pages → Create → Pages → Connect to Git → choisir le repo. Build command : vide. Output directory : `/` (racine).
3. Dans `admin/config.yml`, remplacer `repo:` (nom réel du repo) et `base_url:` (domaine réel du site).

## 2. Activer la connexion au CMS (une fois)
1. GitHub → Settings → Developer settings → OAuth Apps → New OAuth App. Homepage URL : `https://VOTRE-DOMAINE`. Callback URL : `https://VOTRE-DOMAINE/api/auth`.
2. Cloudflare Pages → votre projet → Settings → Variables and secrets : ajouter `OAUTH_CLIENT_ID` et `OAUTH_CLIENT_SECRET`, puis redéployer.

## 3. Modifier les textes
`/admin` → « Textes des pages » (accueil, Intégrale, menu, pied de page) ou « Les quatre tomes ». Chaque « Publier » crée un commit : Cloudflare redéploie en ~1 minute.

## 4. Ajouter un lien d’achat
`/admin` → « Acheter les livres » → Liens d’achat → Ajouter : choisir le livre (tome 1 à 4 ou Intégrale), le format (numérique ou physique), le nom de la boutique (texte du bouton) et le lien. Le lien apparaît sur la page du livre et sur la page Acheter. Décocher « Afficher ce lien » le masque sans le supprimer.

## Limites
Les palettes de couleurs de chaque tome sont dans le CSS d’`index.html`. Le CMS modifie les textes, pas les palettes (hors les deux pastilles de couleur par tome).
