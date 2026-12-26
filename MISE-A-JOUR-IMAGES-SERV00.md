# TIXORA — Images multipart / Serv00

## Portée et diagnostic

Correctif sur la copie locale cumulative TIXORA V33 (post-correctif Cloudflare), et non sur une copie vérifiée de la branche GitHub actuellement déployée. Comparer les fichiers avant remplacement si le code Serv00 a évolué. Aucun accès SSH, journal Nginx, trafic authentifié de production ni accès MySQL n'a été utilisé. Aucun fichier d'environnement, secret ou donnée existante n'a été modifié.

Défauts observés dans la copie : les couvertures et les deux images du profil organisateur étaient encodées en Base64 dans JSON. Le proxy lisait toujours `req.text()` et imposait `application/json`. Une image binaire de 2 Mo peut produire environ 2,67 Mo de Base64, avant l'enveloppe JSON ; deux images peuvent dépasser 5 Mo. Le stockage de l'image pouvait également précéder certaines validations métier. Une limite Nginx `client_max_body_size` génère normalement une réponse 413, pas 400. Le motif exact du HTTP 400 Serv00 ne peut donc pas être confirmé sans le journal côté hébergeur et la réponse réseau de la requête échouée. Ne pas communiquer Cookie, Authorization, clé, corps Base64 ou données client. Demander les lignes d'erreur à l'heure de l'échec, le statut, la taille, le Content-Type et si le backend a reçu la requête.

## Nouveau contrat

- Fichiers JPEG, PNG, WebP ; source navigateur 8 Mio / 5000 × 5000 au maximum. Redimensionnement par Canvas : côté long ≤1920 (couvertures) ou ≤1024 (logo). WebP en priorité, PNG/JPEG de repli. Maximum transmis 400 Kio par fichier.
- `POST /api/admin/events` : création JSON sans nouvelle image, multipart avec nouvelle image.
- `POST /api/admin/events/{id}/multipart` : modification avec nouvelle image. `PUT /api/admin/events/{id}` : modification JSON sans nouvelle image.
- `POST /api/admin/organizer-profiles/{id}/multipart` : logo/couverture. `PUT` sans nouvelle image.
- Multipart : champ texte `metadata` = objet JSON de métadonnées, champs fichier `cover` (événement), `logoUpload` et `coverUpload` (organisateur). Édition en POST car PHP traite normalement les fichiers multipart POST. Le proxy laisse intact le boundary, contrôle authentification et origine, limite multipart à 900 Kio, retourne des erreurs JSON. Les requêtes JSON ordinaires restent JSON.
- Laravel vérifie les permissions existantes et l'appartenance, type MIME détecté, taille et dimensions, nom aléatoire et extension imposée. Contrôles sans extension GD obligatoire ; validation d'en-tête MIME/dimensions, pas une ré-encodage/scan anti-malware serveur. Le navigateur ré-encode les nouvelles images normales.
- Stockage persistant `backend/storage/app/public/event-covers`, référence MySQL `/api/covers/<32 caractères hex>.<extension>`. Servir via Laravel et le proxy ; anciens fichiers du disque local privé restent lisibles. Les images Base64 raster JPEG/PNG/WebP valides déjà présentes sont restituées en lecture seule (limites de compatibilité 2 Mo décodés et 5000 pixels/côté). Pas de conversion SQL, pas de suppression. Les colonnes existantes sont varchar(255) dans les migrations de cette copie ; de longues données Base64 ne peuvent y tenir sans modification préalable du schéma.
- Aucune nouvelle migration nécessaire. La photo de profil prise en charge est le logo/avatar organisateur : cette copie ne contient aucun formulaire d'avatar personnel utilisateur/client. QR code généré localement et polices PDF Base64 ne sont pas des uploads.
- Les fichiers nouvellement créés lors d'une transaction échouée sont nettoyés après vérification des références. En cas d'incertitude DB, conservation. Remplacement ou retrait volontaire garde les anciens fichiers par sécurité. L'inventaire `php artisan tixora:images-audit --list` est strictement en lecture seule ; un résultat « sans référence courante » n'est pas une autorisation de suppression. Les fichiers historiques peuvent servir aux sauvegardes ou au rollback.
- Aperçu local via URL objet, indicateur de compression puis progression XHR et sauvegarde. Les anciennes images ne sont pas renvoyées en modification. Le rendu PDF reconnaît WebP et images historiques. Sharp reste une dépendance préexistante ; si son module ne charge pas, jsPDF produit un billet avec un rendu de couverture simplifié (ou fond violet si décodage impossible).

## Vérifications avant déploiement

Dans un répertoire de travail de test, avec PHP 8.3, Composer, pdo_sqlite et fileinfo :
```sh
cd backend
composer install
php artisan test --filter=ImageUploadsTest
php artisan test --filter='EventoraApiTest|OrganizerProfileTest|OrganizerAccessTest'
```
Les tests utilisent SQLite en mémoire suivant phpunit.xml. Ne jamais lancer de tests de base de données avec des variables externes pointant sur MySQL de production. Tester aussi manuellement : création avec image, édition sans changer l'image, édition WebP, publication, logo + couverture simultanés, ancien fichier et ancien Base64, limites MIME/taille/dimensions, accès d'un autre organisateur, vérification d'un PDF.

Sur poste de développement Linux :
```sh
npm run typecheck
npm run lint
node --test tests/*.test.mjs
npm run build:serv00
node tests/image-upload-proxy.mjs
# Facultatif, avec un Chromium fonctionnel :
node tests/image-upload-browser.mjs
```
Le test proxy utilise un serveur amont local simulé et un vrai serveur Next standalone : ce n'est pas un test Laravel ou Serv00.

## Déploiement manuel Serv00 — uniquement après validation et accord

Les chemins sont à confirmer sur l'hébergement. Le chemin standard Node.js de Serv00 est `$HOME/domains/tixora.osm.serv00.net/public_nodejs`. Pour Laravel, utiliser le répertoire réel contenant artisan, PAS le document root public s'il est séparé. Vérifier que le chemin du renderer PDF déjà configuré reste valide. Ne déplacer ni .env, ni stockage, ni base de données.

1. Dans la session SSH, créer une sauvegarde privée avant de remplacer les fichiers :
```sh
FRONT="$HOME/domains/tixora.osm.serv00.net/public_nodejs"
# Adapter à l'emplacement du projet Laravel déjà installé :
BACK="/chemin/reel/vers/laravel"
test -f "$FRONT/package.json" && test -f "$BACK/artisan" || exit 1
umask 077
BACKUP="$HOME/tixora-backup-$(date +%Y%m%d-%H%M%S)"
mkdir -p "$BACKUP"
tar -czf "$BACKUP/laravel-storage.tgz" -C "$BACK/storage" app
tar -czf "$BACKUP/frontend-source.tgz" -C "$FRONT" src next.config.ts package.json
tar -czf "$BACKUP/backend-source.tgz" -C "$BACK" app routes
```
Sauvegarder aussi MySQL via l'outil de sauvegarde Serv00 ou `mysqldump -h HOTE -u UTILISATEUR -p --single-transaction BASE > "$BACKUP/mysql.sql"` (remplacer les trois paramètres, saisir le mot de passe à l'invite). Vérifier les sauvegardes. Ne pas envoyer les sauvegardes à GitHub.

2. Comparer / intégrer les fichiers de l'archive à la version réellement déployée. Frontend dans FRONT, fichiers sous backend/ dans BACK (sans ajouter un second backend/). Conserver la configuration Passenger et les variables de production, dont LARAVEL_API_URL et EVENTORA_PUBLIC_ORIGIN. Ne pas écraser un package.json ou next.config.ts Serv00 divergent : fusionner seulement le script build:serv00 et le réglage standalone si nécessaire.

3. Backend (aucune migration liée au correctif) :
```sh
cd "$BACK"
php -v
php -m | grep -Ei 'fileinfo|pdo_mysql'
php -r 'foreach(["upload_max_filesize","post_max_size","file_uploads"] as $k) echo $k."=".ini_get($k).PHP_EOL;'
mkdir -p storage/app/public/event-covers
test -w storage/app/public/event-covers || exit 1
php artisan optimize:clear
php artisan migrate:status
php artisan config:cache
php artisan route:list --path=api/admin/events
php artisan route:list --path=api/admin/organizer-profiles
php artisan about --only=environment
php artisan tixora:images-audit
```
Vérifier APP_DEBUG=false (ne pas afficher le contenu .env). Les limites PHP affichées en CLI peuvent être différentes du PHP web ; demander confirmation Serv00. Minimum nécessaire : upload_max_filesize ≥400 Kio, post_max_size ≥900 Kio, file_uploads activé, fileinfo disponible. La route /api/covers sert les fichiers sans storage:link ; conserver un lien existant. Si un lien public classique est réellement nécessaire et absent : `php artisan storage:link` (sans --force). Ne pas modifier les limites Nginx sans preuve et autorisation de l'hébergeur.

4. Frontend sur FreeBSD :
```sh
cd "$FRONT"
node -v
npm -v
# Si dépendances absentes ou installation à actualiser, npm ci avec le lockfile réel.
npm run typecheck
npm run build:serv00
test -f .next/standalone/server.js || exit 1
mkdir -p .next/standalone/.next
cp -R public .next/standalone/
cp -R .next/static .next/standalone/.next/
```
Next.js documente FreeBSD sans bindings Turbopack natifs, ce qui impose Webpack (fallback SWC WASM). La commande ci-dessus emploie --webpack. Si le build échoue à cause de la plateforme, de la mémoire, du compilateur ou de dépendances, conserver la version en production. Compiler dans un environnement Linux, transférer le build généré et installer/résoudre les dépendances runtime adaptées à FreeBSD ; jamais copier des binaires natifs Linux vers FreeBSD comme s'ils étaient compatibles. Cette voie de repli doit être testée sur Serv00, pas présumée fonctionnelle.

5. Passenger : conserver la configuration et le nom de fichier d'entrée existants. Si l'entrée est app.js à la racine de FRONT et n'est pas déjà reliée au standalone, sauvegarder app.js avant adaptation. Exemple minimal à adapter à la configuration existante (ne pas effacer les réglages de port ou d'environnement établis) :
```js
process.env.NODE_ENV = 'production';
require('./.next/standalone/server.js');
```
Ne pas lancer un second serveur public à la main. Depuis SSH, seulement après tests et autorisation :
```sh
devil www restart tixora.osm.serv00.net
```
Puis vérifier les fonctionnalités via le domaine réel, le journal Laravel et Nginx. Si le worker de file d'attente utilise du code PHP chargé avant le déploiement, le redémarrer selon la procédure déjà en place. Ce n'est pas nécessaire pour les uploads eux-mêmes.

Sources officielles :
- https://nginx.org/en/docs/http/ngx_http_core_module.html#client_max_body_size
- https://laravel.com/docs/12.x/validation
- https://laravel.com/docs/12.x/filesystem
- https://nextjs.org/docs/app/api-reference/turbopack
- https://nextjs.org/docs/app/api-reference/config/next-config-js/output
- https://docs.serv00.com/Node.js/

## Résultats vérifiés dans l'environnement local

| Vérification | Résultat |
|---|---|
| npm run typecheck | Réussi |
| npm run lint | 0 erreurs, 4 avertissements préexistants concernant img |
| TIXORA_STANDALONE=1 npm run build | Réussi (Turbopack sur Linux) |
| npm run build:serv00 | Réussi avec Webpack sur Linux ; FreeBSD non vérifié |
| node --test tests/*.test.mjs | 35 réussis, 0 échoué |
| tests/image-upload-proxy.mjs | Réussi avec vrai serveur Next standalone et amont local simulé |
| tests/sample-tickets.mjs | PDF FR/AR générés (Sharp disponible ici) |
| tests/image-upload-browser.mjs | Bloqué : le binaire Chromium réel n'est pas installé, le wrapper système renvoie 127 |
| Laravel PHPUnit / MySQL | Non exécutés : PHP, Composer et vendor absents dans l'environnement |
| Serv00 production | Non testée par une modification authentifiée ; aucun déploiement |

## Liste des fichiers du correctif
- `backend/app/Http/Controllers/CustomerController.php`
- `backend/app/Http/Controllers/EventoraController.php`
- `backend/app/Http/Controllers/OrganizerProfileController.php`
- `backend/app/Services/ImageUploads.php`
- `backend/app/Services/TicketPdf.php`
- `backend/routes/api.php`
- `backend/routes/console.php`
- `backend/tests/Feature/ImageUploadsTest.php`
- `scripts/render-ticket.mjs`
- `src/app/api/[...path]/route.ts`
- `src/components/admin/dashboard.tsx`
- `src/components/admin/gate.tsx`
- `src/components/admin/image-upload-field.tsx`
- `src/components/admin/organizer-profile-manager.tsx`
- `src/lib/api.ts`
- `src/lib/audit.ts`
- `src/lib/event-seo.ts`
- `src/lib/events.ts`
- `src/lib/prepare-cover.ts`
- `tests/image-upload-browser.mjs`
- `tests/image-upload-proxy.mjs`
- `tests/image-upload.test.mjs`
- `next.config.ts`
- `package.json`
- `MISE-A-JOUR-IMAGES-SERV00.md`
