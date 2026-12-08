# Site de recettes — mode d'emploi

## Lancer le site
Prérequis : Node.js 18 ou plus (aucune autre installation).

```bash
cd site-recettes
node server.js
```
Mot de passe par defaut : `selmalabest`
Windows (PowerShell) : `$env:ADMIN_PASSWORD="selmalabest"; node server.js`

- Site public : http://localhost:3000
- Espace privé (ajout de recettes) : http://localhost:3000/admin

## Qui peut publier ?
Uniquement la personne qui connaît le mot de passe administrateur. Le mot de passe par defaut est `selmalabest`, ou celui defini dans `ADMIN_PASSWORD`. Les visiteurs peuvent seulement lire.
Le serveur refuse toute création, modification ou suppression sans connexion, bloque
après 5 mauvais mots de passe (10 min) et utilise un cookie de session sécurisé.

## Ajouter une recette
1. Aller sur `/admin`, se connecter.
2. Remplir le formulaire (titre, photo, ingrédients un par ligne, étapes une par ligne) et cliquer « Publier ».
3. La recette apparaît immédiatement sur l'accueil (badge « Nouveau » pendant 14 jours) et dans « Recettes ».

## Personnaliser
- Nom, réseaux sociaux, e-mail : haut de `public/js/app.js` (objet `SITE`)
- Couleurs et polices : variables en haut de `public/css/style.css`
- Texte « À propos » : `public/a-propos.html`
- Titre/descriptions des pages : balises `<title>` et `<meta>` de chaque page HTML

## Mise en ligne
Hébergez le dossier sur un serveur Node (Render, Railway, Fly.io, VPS…) :
- définissez la variable d'environnement `ADMIN_PASSWORD`
- activez HTTPS (obligatoire pour un site en production)
- conservez les dossiers `data/` et `uploads/` sur un volume persistant : ils contiennent les recettes et les photos
