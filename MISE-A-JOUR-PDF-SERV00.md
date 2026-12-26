# TIXORA — Correctif PDF et images (mise à jour cumulative Serv00)

## Diagnostic vérifié / limites

Copie de travail : TIXORA V33 cumulative avec le correctif images multipart. Aucun accès SSH, aucun journal de production, aucun essai authentifié sur des billets réels, aucune modification de GitHub, des secrets ou de MySQL. Les tentatives de lecture des URL publiques via l'outil web n'ont pas abouti ; cela ne prouve pas que le site est indisponible. Comparer cette archive à la branche effectivement déployée.

Défaut confirmé dans le code précédent : TicketPdf.php construit le chemin du script à partir de dirname(base_path()) + scripts/render-ticket.mjs et exige les dépendances et ressources de cette arborescence. Or Laravel et le Frontend sont déployés sur deux domaines distincts et Next standalone ne garantit pas la présence des scripts externes à son runtime. Un test isolé sans node_modules reproduit le problème de dépendance de l'ancien renderer ; le nouveau renderer autonome fonctionne dans un répertoire temporaire séparé. Autres causes plausibles, NON confirmées sur Serv00 : Node introuvable dans le PATH du PHP web, fonctions proc_open désactivées, permission de lecture, processus tué par les quotas, anciennes dépendances Sharp natives. L'ancienne erreur Windows CSPRNG ne démontre pas la cause FreeBSD. Le message générique du navigateur ne suffit pas pour identifier laquelle de ces causes s'est produite en production.

Le fichier `backend/resources/ticket-pdf/render-ticket.mjs` est maintenant autonome (jsPDF, qrcode et dépendances JS groupées) avec polices DejaVu, logos, images de catégories et notices de licence. Le renderer de production ne charge pas Sharp. Le script original conserve un chemin facultatif Sharp en développement ; le renderer portable utilise une découpe et un dégradé directement dans le PDF, visuellement proche du design original, et un fond violet si l'image n'est pas décodable. Les images d'événements restent sur le disque public Laravel ; les anciennes références sur le disque privé et les Base64 valides sont lus si disponibles. Aucune URL distante n'est téléchargée par le renderer. Aucune modification des identifiants, des QR codes, du contrôle des accès ou des données. Les commandes CLI ne nécessitent pas de base.

## Installation manuelle (ne pas déployer avant validation)

Le correctif images est inclus. Lire également MISE-A-JOUR-IMAGES-SERV00.md, mais suivre le présent guide pour le renderer PDF ; il remplace l'ancienne hypothèse d'un renderer dans le parent de Laravel. La copie de `backend/resources/ticket-pdf/` ENTIÈRE vers `resources/ticket-pdf/` côté Laravel est obligatoire pour l'installation isolée (inclut le .mjs, les polices, licences et ressources). Ne pas la placer dans le document root public.

1. Suivre la sauvegarde privée dans le guide images (source, stockage et MySQL). Vérifier les chemins réels. Ne pas remplacer .env, config du serveur, données, vendor et node_modules par la copie de développement. Comparer les fichiers si la branche de production a divergé.
2. Dans le répertoire Laravel, vérifier le runtime :

```sh
cd /chemin/reel/vers/laravel
test -f artisan || exit 1
test -r resources/ticket-pdf/render-ticket.mjs || exit 1
test -r resources/ticket-pdf/fonts/DejaVuSans.ttf || exit 1
command -v node
node -v
php -v
php -r 'echo "proc_open: ", function_exists("proc_open") ? "available" : "unavailable", PHP_EOL;'
php artisan optimize:clear
```

La commande de test est `php artisan tixora:pdf-check` (ci-dessous). Utiliser la version Node 24 déjà configurée sur Serv00. Si Node n'est pas résolu par PHP, définir manuellement EVENTORA_NODE_BINARY dans le .env EXISTANT du backend sur le chemin absolu de l'exécutable retourné par `command -v node` (pas une clé ni le chemin Windows). TIXORA_PDF_RENDERER est facultatif ; ne pas le définir si le bundle est au chemin standard. Vérifier APP_DEBUG=false par `php artisan about --only=environment` sans afficher .env. Si proc_open est désactivé, demander à Serv00 une solution autorisée ; ne pas contourner les limitations.

```sh
php artisan config:cache
php artisan tixora:pdf-check
php artisan route:list --path=pdf
```

Le test doit afficher "PDF renderer OK" et la taille du fichier ; il ne crée ni commande ni billet réel et n'envoie aucun mail. La réussite CLI ne garantit pas que PHP web a les mêmes permissions, PATH ou limites de temps. Si le test échoue, consulter les lignes TIXORA PDF generation failed dans les journaux Laravel.

3. Frontend (root du projet réel, par défaut public_nodejs) :

```sh
cd "$HOME/domains/tixora.osm.serv00.net/public_nodejs"
test -f package.json || exit 1
npm run typecheck
npm run build:serv00
test -f .next/standalone/server.js || exit 1
mkdir -p .next/standalone/.next
cp -R public .next/standalone/
cp -R .next/static .next/standalone/.next/
```

L'archive contient déjà le renderer compilé : inutile de faire npm install sur le backend ou de compiler esbuild/Sharp sur FreeBSD. Si besoin de régénérer le bundle après une future modification de scripts/render-ticket.mjs, exécuter `npm ci` puis `npm run pdf:bundle` sur une machine de développement compatible, et copier à nouveau le dossier backend/resources/ticket-pdf complet. Le script build:serv00 utilise Webpack (FreeBSD ne dispose pas des bindings natifs Turbopack documentés par Next.js).

4. Après accord de déploiement seulement, conserver le fichier de démarrage Passenger existant (il doit charger .next/standalone/server.js), puis :

```sh
devil www restart tixora.osm.serv00.net
```

Pour le worker Laravel, si un worker permanent existe, exécuter `php artisan queue:restart` puis vérifier que le superviseur le relance. Cela ne renvoie pas automatiquement les anciens mails. Aucun migrate nécessaire pour ce correctif.

5. Tester dans le navigateur authentifié : admin aperçu et téléchargement, client propre ticket/commande, invité après paiement, ancien ticket et nouveau test, image WebP/base64, QR au scanner sans le valider définitivement (utiliser un billet de test), téléchargement mobile iOS/Android/PWA. Ne jamais scanner un vrai billet pour le marquer utilisé. Vérifier que l'utilisateur A ne peut pas télécharger le billet de B. Déconnexion, puis vérifier erreur 401. Les workers PWA existants ne mettent pas les API/documents privés en cache.

## Erreurs et diagnostic

Dans DevTools > Network, cliquer sur la requête /pdf et relever le statut, Content-Type, Content-Disposition et X-Tixora-Pdf-Ref. Ne pas partager URL intégrale si elle contient le code réel du billet, token, cookie, Authorization, email ou PDF client. La nouvelle référence aléatoire à 32 hex est non liée au billet. Dans la console du frontend, les erreurs proxy indiquent le statut upstream et un code de raison ; les logs Laravel indiquent reference, stage, exit_code, durée, classe d'exception et marqueurs diagnostiques autorisés. Les commandes, chemins complets, stderr arbitraire et données du billet ne sont pas enregistrés par les nouveaux logs.

```sh
# Dans le répertoire Laravel réel, après reproduire l'erreur :
grep 'TIXORA PDF generation failed' storage/logs/laravel.log | tail -n 5
grep 'TIXORA PDF request failed' storage/logs/laravel.log | tail -n 5
```

Selon configuration, le journal peut être daté : utiliser le fichier approprié.
- renderer_path : bundle absent/non lisible ;
- node_start : impossible de démarrer le processus (permission/exécutable) ;
- node_not_found : code 127 ;
- node_execute : processus en erreur ou délai dépassé ; consulter exit_code et marqueurs autorisés ;
- PDF_FONT_FAILED : fichier de police illisible/manquant ;
- PDF_COVER_FALLBACK : couverture indisponible/non décodable, PDF peut rester valide ;
- pdf_validation : contenu manquant, invalide/tronqué ou >8 Mio ;
- proxy unexpected_content_type / invalid_pdf / upstream_status / timeout : réponse backend refusée/incorrecte ;
- 401 : reconnecter ; 403 / 404 : permission ou commande inexistante ; 409 : paiement non confirmé ; 429 : limite de demandes ; 502 / 503 / 504 : backend/transport en erreur.

## Tests

Les tests Laravel TicketPdfRuntimeTest, EventoraApiTest, OrganizerAccessTest, CustomerAccountTest, RefundTest et StaffAccessTest sont à lancer dans un environnement de test SQLite en mémoire (jamais contre la base de production). Exemple :
```sh
cd backend
composer install
php artisan test --filter='TicketPdfRuntimeTest|EventoraApiTest|OrganizerAccessTest|CustomerAccountTest|RefundTest|StaffAccessTest'
```

Tests de développement :
```sh
npm run typecheck
npm run lint
node --test tests/*.test.mjs
npm run build:serv00
node tests/ticket-pdf-proxy.mjs
node tests/image-upload-proxy.mjs
```

Les tests de proxy démarrent un vrai Next standalone et un faux backend local, sans identifiants réels. Les tests PDF créent 10 pages synthétiques FR/AR et décodent les QR rasterisés. Les binaires PDF de test ne sont pas inclus dans cette archive. Tests Laravel, navigateur réel iOS/Android/Desktop, et runtime FreeBSD à valider ; PHP/Composer et Chromium complet étaient absents ici. Pas de promesse que Serv00 a déjà été réparé en production.

Sources : https://nextjs.org/docs/app/api-reference/config/next-config-js/output ; https://nextjs.org/docs/app/api-reference/turbopack ; https://docs.serv00.com/Node.js/ ; https://symfony.com/doc/current/components/process.html .

## Résultats constatés (Node.js 24.24.0 / Linux)

- Ancien renderer copié seul dans un répertoire temporaire : exit 1, ERR_MODULE_NOT_FOUND (reproduction locale du manque de dépendances, pas preuve de l'erreur Serv00).
- Renderer portable copié sans node_modules : 5 scénarios (WebP uploadé, PNG Base64 historique, fichier manquant, JPG de catégorie, image invalide), 10 pages A4 valides, 10 codes QR décodés et exactement égaux aux codes d'entrée. Les deux sièges des exemples sont retrouvés dans le texte PDF. Exemple FR examiné visuellement. La couverture présente un dégradé PDF plutôt que le rendu Sharp d'origine.
- TypeScript : réussi ; ESLint : 0 erreurs, 4 avertissements img préexistants.
- 36/36 tests de régression JavaScript réussis.
- npm run build:serv00 : réussi sur Linux, fichier .next/standalone/server.js créé. Le build n'a pas été exécuté sur FreeBSD.
- Tests HTTP PDF et images avec le vrai serveur Next standalone / backend simulé : réussis. Octets PDF identiques, inline / attachment, no-store, refus des HTML et PDF tronqués / trop grands, erreurs 401/404/500, référence de corrélation. Content-Length est contrôlé s'il est présent ; le serveur peut choisir un transfert chunked.
- PHP, Composer, MySQL, Serv00 authentifié, appareils physiques : non testés. Aucun déploiement.

## Manifest cumulatif des fichiers

- `MISE-A-JOUR-IMAGES-SERV00.md`
- `MISE-A-JOUR-PDF-SERV00.md`
- `backend/app/Http/Controllers/CustomerController.php`
- `backend/app/Http/Controllers/EventoraController.php`
- `backend/app/Http/Controllers/OrganizerProfileController.php`
- `backend/app/Services/ImageUploads.php`
- `backend/app/Services/TicketPdf.php`
- `backend/config/eventora.php`
- `backend/resources/ticket-pdf/branding/logo-full-light.png`
- `backend/resources/ticket-pdf/branding/logo-navbar-white.png`
- `backend/resources/ticket-pdf/fonts/DejaVuSans-Bold.ttf`
- `backend/resources/ticket-pdf/fonts/DejaVuSans.ttf`
- `backend/resources/ticket-pdf/fonts/LICENSE.txt`
- `backend/resources/ticket-pdf/images/art.jpg`
- `backend/resources/ticket-pdf/images/conference.jpg`
- `backend/resources/ticket-pdf/images/festival.jpg`
- `backend/resources/ticket-pdf/images/music.jpg`
- `backend/resources/ticket-pdf/licenses/@babel-runtime-LICENSE`
- `backend/resources/ticket-pdf/licenses/canvg-LICENSE`
- `backend/resources/ticket-pdf/licenses/core-js-LICENSE`
- `backend/resources/ticket-pdf/licenses/dijkstrajs-LICENSE.md`
- `backend/resources/ticket-pdf/licenses/dompurify-LICENSE`
- `backend/resources/ticket-pdf/licenses/fast-png-LICENSE`
- `backend/resources/ticket-pdf/licenses/fflate-LICENSE`
- `backend/resources/ticket-pdf/licenses/html2canvas-LICENSE`
- `backend/resources/ticket-pdf/licenses/iobuffer-LICENSE`
- `backend/resources/ticket-pdf/licenses/jspdf-LICENSE`
- `backend/resources/ticket-pdf/licenses/pako-LICENSE`
- `backend/resources/ticket-pdf/licenses/performance-now-license.txt`
- `backend/resources/ticket-pdf/licenses/pngjs-LICENSE`
- `backend/resources/ticket-pdf/licenses/qrcode-license`
- `backend/resources/ticket-pdf/licenses/raf-LICENSE`
- `backend/resources/ticket-pdf/licenses/rgbcolor-LICENSE.md`
- `backend/resources/ticket-pdf/licenses/svg-pathdata-LICENSE`
- `backend/resources/ticket-pdf/render-ticket.mjs`
- `backend/routes/api.php`
- `backend/routes/console.php`
- `backend/tests/Feature/ImageUploadsTest.php`
- `backend/tests/Feature/TicketPdfRuntimeTest.php`
- `next.config.ts`
- `package-lock.json`
- `package.json`
- `scripts/build-ticket-renderer.mjs`
- `scripts/render-ticket.mjs`
- `src/app/api/[...path]/route.ts`
- `src/components/admin/dashboard.tsx`
- `src/components/admin/gate.tsx`
- `src/components/admin/image-upload-field.tsx`
- `src/components/admin/organizer-profile-manager.tsx`
- `src/components/admin/ticket-document.tsx`
- `src/components/customer-account.tsx`
- `src/components/home.tsx`
- `src/lib/api.ts`
- `src/lib/audit.ts`
- `src/lib/event-seo.ts`
- `src/lib/events.ts`
- `src/lib/prepare-cover.ts`
- `src/lib/ticket-pdf.ts`
- `tests/currency-v21.test.mjs`
- `tests/customer-session-v30.test.mjs`
- `tests/image-upload-browser.mjs`
- `tests/image-upload-proxy.mjs`
- `tests/image-upload.test.mjs`
- `tests/organizers-v31.test.mjs`
- `tests/security-v19.test.mjs`
- `tests/ticket-pdf-proxy.mjs`
- `tests/ticket-pdf.test.mjs`
