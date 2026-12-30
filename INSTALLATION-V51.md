# TIXORA V51 — Scanner Offline (mise à jour de V50)

## Périmètre
Scanner hors connexion des billets publics dans TIXORA PRO, en français et arabe. Le scanner des invitations privées, la réservation, le paiement, PDF et QR restent inchangés. Le lien « Scanner Offline » est visible dans le scanner de l'équipe et dans Administration > Scanner. Adresse : /pro/offline-scanner.html?lang=fr.

## Utilisation
1. Sur un téléphone de confiance en HTTPS, connectez-vous avec un compte staff autorisé.
2. Ouvrez Scanner Offline ; choisissez un événement publié du jour (heure Casablanca), acceptez le mode poste dédié puis « Télécharger et activer ». Le cache statique doit être prêt avant l'activation.
3. Le serveur fournit les empreintes des billets payés, non consommés et non remboursés, maximum 5 000. Un poste exclusif est réservé pendant 2 h maximum, sans dépasser minuit à Casablanca. Le scanner connecté ordinaire est volontairement bloqué pour cet événement pendant la période ; les autres événements ne le sont pas.
4. En cas de coupure, restez sur le poste ou rouvrez-le depuis la page hors connexion de TIXORA PRO. Caméra ou saisie manuelle. « Admis localement — à synchroniser » signifie résultat provisoire ; doublon local, billet absent ou session expirée sont refusés.
5. Au retour du réseau, la page ouverte tente de synchroniser toutes les 15 secondes, ou utilisez « Synchroniser maintenant ». Même compte staff autorisé nécessaire. Le serveur revalide les droits, la date, le statut événement, le paiement, le remboursement, la preuve du lot, l'état du QR et l'unicité. « Confirmés » = validations serveur. Vérifiez les conflits.
6. Après synchronisation de toutes les entrées et vérification des conflits, cliquez « Clôturer et libérer le poste ». Le serveur confirme avant effacement du stockage local. À expiration, le contrôle connecté reprend ; la synchronisation reste possible le jour même. Le lendemain, les entrées non confirmées sont signalées refusées, conformément à la règle de contrôle le jour de l'événement.

## Limites et sécurité
- Un seul appareil/poste par événement. Ne copiez pas le profil du navigateur et ne partagez pas le compte. Clôturez avant déconnexion. En cas de perte de l'appareil, attendez l'expiration ; réconciliez les entrées avant d'activer un nouveau poste. Les autres scanners connectés reçoivent un HTTP 409 explicite jusqu'à clôture ou expiration.
- Le verrou serveur et les transactions empêchent deux validations définitives du même billet. Aucune garantie absolue contre deux entrées physiques après expiration, si le poste est contourné, ou si un billet est remboursé pendant la coupure. Ne préparez le poste que lorsque la liste des ventes est définitive, évitez ventes et remboursements pendant la coupure.
- Les empreintes SHA-256, références et preuves signées du lot sont stockées dans IndexedDB. Ni QR brut, ni noms, emails ou mots de passe. Seule l'interface statique est précachée ; aucune API privée n'est mise en cache. Le stockage local n'est pas une sauvegarde : ne le videz pas, n'utilisez pas le mode privé, ne changez pas l'heure. Une révocation de compte ne peut être connue hors ligne ; elle sera contrôlée à la synchronisation.
- La synchronisation automatique nécessite la page ouverte. Aucune mutation en arrière-plan via le service worker. L'heure de contrôle en base est l'heure de confirmation serveur.
- Les reçus de synchronisation sont idempotents et les opérations sont journalisées. Le journal local affiche les 100 derniers résultats.
- HTTPS, IndexedDB, Service Worker, Web Crypto et autorisation caméra nécessaires. Le lot maximal n'a pas été testé sur un téléphone réel. Le scanner des invitations privées reste connecté.

## Installation sur V50 (Windows, local)
Sauvegardez code et base ; fusionnez les fichiers à la racine de TIXORA V50. Conservez vos fichiers d'environnement et adaptations.
```powershell
cd backend
php artisan migrate:status
php artisan migrate
php artisan route:clear
cd ..
npm.cmd run typecheck
npm.cmd run lint
node --test tests/offline-scanner-v51.test.mjs tests/pwa-v33.test.mjs
npm.cmd run dev
```
La migration 2026_12_30_000023_create_offline_scanner_tables.php crée deux nouvelles tables (offline_scan_sessions et offline_scan_receipts), sans modification ou suppression de billet existant. Aucun nouveau package ni changement de variable d'environnement. Ne pas utiliser migrate:fresh.
Sur une **base de test séparée**, exécutez :
```sh
cd backend
php artisan test --filter=OfflineScannerTest
```

## Serv00 via le workflow GitHub Actions existant
Le workflow de déploiement utilisateur consulté est manuel (check/deploy), avec autorisation explicite des migrations. Ne pas remplacer le workflow. Après recette, revue de migration et sauvegarde :
- mode : check d'abord ;
- mode : deploy avec allow_migrations: true uniquement après validation ;
- allow_node_dependency_changes : pas nécessaire pour V51.
Vérifiez migration et présence du dossier public/pro dans le standalone. Ne pas déployer pendant un contrôle actif.
Alternative manuelle, depuis le backend déjà configuré et sauvegardé :
```sh
php artisan migrate:status
php artisan migrate --force
php artisan route:clear
php artisan config:clear
```
Depuis le frontend déjà configuré :
```sh
npm run build:serv00
test -f .next/standalone/server.js || exit 1
mkdir -p .next/standalone/.next
cp -R public .next/standalone/
cp -R .next/static .next/standalone/.next/
devil www restart tixora.osm.serv00.net
```
Gardez la configuration Passenger. Vérifiez que le nouveau service worker est actif avant la préparation. Fermez et rouvrez TIXORA PRO en ligne si nécessaire.

## Recette obligatoire avant utilisation réelle
Sur base de test, avec deux téléphones et un événement publié du jour :
- Scanner connecté normal avant activation ; préparer A ; préparation et scan connecté B refusés pour le même événement, autres événements inchangés.
- Désactiver Wi-Fi et données mobiles de A. Scanner QR valide, même QR, inconnu, QR privé. Tester réouverture de la page offline, caméra Android/iOS et saisie manuelle ; doublon toujours refusé.
- Reconnecter et synchroniser, vérifier une seule entrée définitive en base. Simuler réponse perdue après écriture, réessayer (même reçu). Rembourser un billet entre préparation et sync : refus attendu.
- Tester staff hors affectation, désactivation compte, expiration et passage de minuit, clôture et retour au contrôle connecté.
- Tester stockage indisponible, refus de caméra, conflit de session, et charge réelle prévue. Ne pas utiliser en événement réel avant réussite.

## Retour à V50
Réconciliez/clôturez tous les postes et sauvegardez. Restaurez les fichiers V50, y compris le worker et les routes, reconstruisez puis redémarrez frontend. Gardez les nouvelles tables et reçus pour audit ; pas de rollback SQL destructeur.

## Bundle scanner
Le bundle minifié contient jsQR déjà présent dans les dépendances, licence conservée. Sources dans scripts/.
```sh
npx esbuild scripts/offline-scanner.mjs --bundle --minify --target=es2020 --outfile=public/pro/offline-scanner-v51.js --banner:js='/* eslint-disable */ /* TIXORA V51 generated bundle; jsQR Apache-2.0; see jsqr-LICENSE.txt */'
```

## Résultats locaux constatés
- Node 24.24.0 / Linux ; Next.js 16.5.3.
- TypeScript réussi ; ESLint 0 erreur, 4 avertissements préexistants.
- Suite Node : 69 tests réussis, 0 échec. Tests ciblés : format et intégrité du lot, doublon local, expiration, synchronisation, réponse incomplète et worker statique.
- Build production standalone réussi, serveur .next/standalone/server.js généré.
- Smoke HTTP du vrai serveur standalone : interface statique, liens FR/AR, endpoints protégés, absence de cache API, rejet d'origine étrangère, préparation/sync/clôture avec API simulée.
- PHP/Composer et Chromium fonctionnel absents dans l'environnement. Tests Laravel fournis mais non exécutés ; migration MySQL, permissions et verrous DB réels, synchronisation réelle, caméra, IndexedDB/service worker sur appareils, performances et Serv00 non validés. Aucun déploiement ni changement de données de production.

## Fichiers de la mise à jour
- INSTALLATION-V51.md
- backend/app/Http/Controllers/EventoraController.php
- backend/app/Http/Controllers/OfflineScannerController.php
- backend/app/Http/Middleware/AuditStaffMutation.php
- backend/database/migrations/2026_12_30_000023_create_offline_scanner_tables.php
- backend/routes/api.php
- backend/tests/Feature/OfflineScannerTest.php
- public/pro-sw.js
- public/pro/jsqr-LICENSE.txt
- public/pro/offline-scanner-v51.css
- public/pro/offline-scanner-v51.js
- public/pro/offline-scanner.html
- public/pwa/pro-offline-fr.html
- public/pwa/pro-offline-ar.html
- scripts/offline-scanner-core.mjs
- scripts/offline-scanner.mjs
- src/app/api/[...path]/route.ts
- src/components/admin/dashboard.tsx
- src/components/admin/scanner-workspace.tsx
- src/components/pwa.tsx
- src/lib/audit.ts
- tests/offline-scanner-v51-http.mjs
- tests/offline-scanner-v51.test.mjs
- tests/pwa-v33.test.mjs
