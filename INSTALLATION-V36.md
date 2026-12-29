# TIXORA V36 — Responsive intégral ciblé (mise à jour V35)

Ce patch frontend se superpose à V35 déjà installée. Il s'agit d'une correction de mise en page, sans modification Laravel, MySQL, secrets, droits, paiements, identifiants QR, réservations ou moteur PDF.

## Causes observées dans les sources
Les conteneurs grid de la finance et des événements privés utilisaient une colonne implicite de taille automatique. Un titre, une option de select ou une ligne d'invité longue peut imposer sa largeur minimale intrinsèque au parent. Les boutons d'événements privés héritaient aussi de white-space:nowrap hors du breakpoint téléphone. Cela correspond aux débordements visibles sur les captures fournies. Les autres espaces ont été revus pour les mêmes risques. Les pages utilisent désormais des pistes minmax(0,1fr), des enfants compressibles, des titres et boutons multilignes, ainsi que des contrôles limités à leur conteneur. Aucun overflow-x:hidden global ne masque le problème.

## Périmètre
- Accueil, catégories, événements (3 colonnes sur grand écran, 2 sur tablette étroite, 1 sur mobile), navigation, réservation et choix des places, partage, calendrier.
- Fiche événement, annuaire et profil public organisateur, compte client, billets et modalités de remboursement.
- Administration : connexion, vue d'ensemble, événements, catégories, commandes, billets, clients, rapports, promotions, remboursements, équipe, journal d'audit, finances, traduction, profils organisateurs, scanner et plan de salle.
- Événements privés V34–V35 : liste, création/modification, invités, import CSV/XLSX, paiement, design PDF, contrôle, Gestion PRO (commercial, tables, RSVP, organisation, modèles/logo), aperçu PDF et page RSVP publique.
- Application PWA et PRO, profils d'accès scanner/gestionnaire/organisateur/admin, FR/AR RTL. Pages hors connexion relues : elles disposaient déjà d'une mise en page fluide ; pas de modification de leur contenu ou de leur cache.

Les tableaux larges et les plans de sièges conservent leur défilement local horizontal, et non celui de toute la page. Menu latéral repliable jusqu'à 1000 px. Les formulaires passent à une colonne sur mobile. Les options très longues des selects sont contenu dans le contrôle (le menu natif expose le texte). Les noms de tables longs sont ellipsés dans le plan uniquement, avec titre et nom accessible ; le nom complet demeure dans le formulaire. Le plan des tables garde ses coordonnées X/Y, mais avec une marge visuelle pour que les tables placées aux bords soient accessibles. Aucune donnée enregistrée n'est modifiée.

## Installer en local (Windows)
1. Sauvegarder les fichiers existants.
2. Décompresser l'archive et copier les dossiers src/ et tests/ en respectant les chemins. Ne pas remplacer le projet complet.
3. Depuis le dossier Next.js :
```powershell
npm.cmd run typecheck
npm.cmd run dev
```
4. Dans Chrome/Edge : F12, Ctrl+Shift+M, contrôler 320, 390, 768, 1024 et 1440 px, portrait/landscape, FR et AR, noms longs, fenêtres modales, menu, tableaux, pages privées et PRO. Tester la sélection de sièges, la position des tables, les formulaires et un QR de test. Aucun changement de .env ni de migration de base. Le backend V35 doit déjà être en place.

## Tests réalisés et non réalisés
- TypeScript : OK.
- ESLint ciblé (3 composants modifiés) : OK.
- Build de production Next.js standalone : OK.
- 34 tests JS de non-régression (mobile, calendrier, navigation, PWA/PRO, invitations, QR/PDF, ZIP et reprise 429) : OK.
- HTTP : 20 routes/pages FR/AR et hors connexion, avec API locale fictive : OK. Cela ne valide pas le CSS rendu.
- Proxy HTTP privé (auth, multipart, PDF et 429 simulé) : OK.
- Le test navigateur Playwright n'a pas pu démarrer : le lanceur Chromium existe mais son binaire est absent. Par conséquent aucune vérification visuelle réelle multi-écrans ni recette iOS/Android n'est confirmée. Le script inclus est un outil de recette à exécuter sur une machine disposant d'un navigateur. Il utilise uniquement des données synthétiques et des serveurs locaux ; jamais la production.

## Rejouer le test navigateur
Sous Linux, avec les dépendances Python Playwright et un Chromium installé (par exemple une machine de recette dédiée) :
```sh
npm run build:serv00
python tests/responsive-browser.py --http
# Avec Chromium fourni par Playwright :
python tests/responsive-browser.py
# Ou avec un chemin de navigateur Chromium compatible :
CHROMIUM=/usr/bin/chromium python tests/responsive-browser.py
```
Le mode --http ne dépend pas de Playwright. Le mode navigateur inclut des scénarios avec des textes volontairement longs. Il vérifie le débordement horizontal du document et de certains panneaux clés, sans assimiler les scrolls locaux voulus à une erreur. Lancer et compléter manuellement la recette des formulaires, statuts et rôles, et des navigateurs réels, avant production.

## Installation Serv00 après recette
Aucune nouvelle dépendance Node, aucune migration, aucune modification du backend. Conserver les paramètres Passenger actuels. Depuis le vrai répertoire frontend :
```sh
cd "$HOME/domains/tixora.osm.serv00.net/public_nodejs"
npm run build:serv00
test -f .next/standalone/server.js || exit 1
mkdir -p .next/standalone/.next
cp -R public .next/standalone/
cp -R .next/static .next/standalone/.next/
devil www restart tixora.osm.serv00.net
```
Si le chemin ou le mode de lancement diffère, utiliser la procédure existante. Recharger sans cache (Ctrl+F5 sur navigateur desktop). Pour PWA fermer et rouvrir, vérifier avec une connexion active. Ne pas supprimer les données de site/session sans nécessité.
Aucun déploiement n'a été effectué automatiquement. Retour arrière : restaurer uniquement les fichiers frontend sauvegardés et reconstruire.
