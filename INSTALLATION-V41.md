# TIXORA V41 — Notifications Center PRO + catégories responsive

Correctif incrémental pour V40. Contient frontend Next.js, backend Laravel et **une migration additive obligatoire** (trois nouvelles tables). Aucune donnée historique n'est supprimée, aucun identifiant ticket, paiement, QR ou PDF n'est modifié. Aucun nouveau package npm ou Composer, aucun secret fourni.

## Fonctionnement

- L'accueil affiche le compteur de notifications non lues du compte connecté, actualisé toutes les 45 secondes lorsque la page est visible.
- Dans Mes billets > Centre de notifications, les notifications persistantes sont actualisées toutes les 20 secondes lorsque la page est visible. Elles sont paginées par 30 ; marquer individuellement ou toutes comme lues met à jour MySQL. Le compteur est commun aux sessions du même compte.
- Enregistrement transactionnel lors d'une nouvelle réservation, confirmation du paiement et création des billets, annulation, expiration d'une réservation numérotée, demande ou confirmation de remboursement, changement de date/horaire/lieu, retrait ou republication d'un événement. Rappel pour commandes payées actives dans les 24 h précédant une heure connue, par le scheduler. Le retrait du catalogue ne signifie pas qu'un remboursement a été effectué.
- Pas de reconstitution d'un historique fictif : les notifications commencent après installation de V41. Les anciennes réservations restent consultables dans Mes billets.
- Web Push optionnel : consentement explicite, abonnement associé à la session, endpoint chiffré au repos, révocation à la déconnexion/expiration. Le service worker affiche une alerte générique bilingue sans identifiant, QR, nom ou montant. Le clic ouvre Mes billets. Le scheduler traite le maximum de huit appareils par passage, réessaie les échecs transitoires avec temporisation et ignore les notifications déjà lues ou anciennes de plus de 24 h. L'acceptation HTTP d'un push n'est pas une preuve de réception. Sans configuration push, le centre de notifications reste utilisable. Aucun envoi SMTP supplémentaire. Ce n'est pas un système WebSocket ni une garantie d'instantanéité.
- Grille catégories : l'intitulé utilise une ligne entière sous l'icône et la flèche, pas de colonne étroite ; grille adaptative et deux colonnes sur mobile, FR/AR.

## 1. Installer sur une copie locale de V40

Sauvegarder le frontend et le backend, et réaliser une sauvegarde MySQL vérifiée. Extraire le ZIP à la racine (package.json) ; fusionner les dossiers. Le backend doit déjà inclure les migrations précédentes.

Vérifier que les tests Laravel utilisent une base dédiée SQLite en mémoire (phpunit.xml), jamais MySQL de production. Depuis backend :

```powershell
php artisan migrate:status
php artisan migrate --path=database/migrations/2026_12_29_000020_create_customer_notifications.php --pretend
php artisan test --filter=CustomerNotificationsTest
php artisan test --filter=CustomerAccountTest
php artisan test --filter=RefundTest
php artisan test --filter=SeatingV28Test
php artisan test --filter=EventoraApiTest
php artisan migrate --path=database/migrations/2026_12_29_000020_create_customer_notifications.php
```

Ne pas utiliser migrate:fresh. La migration est nécessaire avant de tester une réservation avec le backend V41, car les notifications sont écrites dans la même transaction.

Depuis la racine du frontend :

```powershell
npm.cmd run typecheck
npm.cmd run lint
node --test tests/notifications-v41.test.mjs
npm.cmd run dev
```

Ouvrir /fr ou /ar. Tester une nouvelle réservation de test, vérifier le compteur et le centre après connexion, confirmer le paiement avec l'admin, vérifier les deux messages, lire puis se reconnecter. Tester un autre compte, expiration, remboursements, changement d'événement et catégories aux largeurs 320, 390, 768, 1024 et 1440 px, FR/AR. Ne pas effectuer de réservation de recette en production.

## 2. Option Web Push (après tests du centre)

Le push nécessite HTTPS, un navigateur compatible, le service worker public et l'autorisation du client. Sur iOS, utiliser une PWA installée sur l'écran d'accueil compatible. Les services push acceptés par l'implémentation sont les endpoints HTTPS allowlistés de Google FCM, Mozilla et Apple. Un endpoint hors allowlist est refusé. L'intégration exacte à ces fournisseurs n'a pas pu être testée dans cet environnement ; particulièrement tester iOS/Safari avant de l'annoncer comme compatible.

Vérifier que PHP OpenSSL est disponible et que APP_URL est une URL HTTPS publique valide, sans exposer ni modifier d'autres secrets. Sur le serveur backend, générer une clé persistante une seule fois :

```sh
php -m | grep -i openssl
php artisan tixora:push-key
php artisan schedule:list
```

La clé privée est créée dans storage/app/private/tixora-vapid.pem, permissions 0600. Ne jamais la publier, la copier dans public, ni la régénérer à chaque déploiement. Sauvegarder la clé avec les secrets du serveur. Le navigateur reçoit uniquement la clé publique. Le transport VAPID signe en ES256 via OpenSSL, sans payload privé.

Le scheduler Laravel existant doit fonctionner avec la nouvelle version. Utiliser une seule instance de schedule:work (ou le cron déjà configuré schedule:run toutes les minutes), pas les deux. Vérifier schedule:list. Les rappels sont examinés toutes les 15 minutes et les alertes push traitées chaque minute. Pour un test contrôlé avec un compte et un événement de test hors production, activer les alertes dans le centre, effectuer une nouvelle réservation, fermer l'onglet puis laisser le scheduler délivrer l'alerte. Vérifier le clic, désactiver les alertes, puis vérifier qu'une déconnexion arrête les alertes futures de la session. Les files expirées/révoquées sont purgées sans toucher aux billets.

## 3. Serv00 (uniquement après recette locale et sauvegardes)

Installer les fichiers backend V41 en période de maintenance, puis depuis le backend Serv00 :

```sh
php artisan migrate:status
php artisan migrate --path=database/migrations/2026_12_29_000020_create_customer_notifications.php --pretend
php artisan migrate --path=database/migrations/2026_12_29_000020_create_customer_notifications.php --force
php artisan optimize:clear
php artisan schedule:list
```

Conserver APP_DEBUG=false. Ne pas modifier les secrets. Activer le push uniquement si les tests précédents réussissent. Depuis le frontend :

```sh
npm run build:serv00
test -f .next/standalone/server.js || exit 1
mkdir -p .next/standalone/.next
cp -R public .next/standalone/
cp -R .next/static .next/standalone/.next/
devil www restart tixora.osm.serv00.net
```

En cas de retour arrière, restaurer les fichiers V40 sauvegardés (frontend et backend), reconstruire et redémarrer ; conserver les nouvelles tables pour ne pas perdre leur historique, ne pas lancer de rollback destructif. Aucun déploiement n'a été effectué.

## Vérifications réellement réalisées

- TypeScript : réussi.
- ESLint : zéro erreur, quatre avertissements préexistants.
- Suite Node : 62/62 fichiers de tests réussis. Test V41 renforcé et relancé après la suite : contrat de persistance, contrôle d'accès source, proxy réel avec API simulée (cookie, CSRF, pagination, no-store), comportement du service worker simulé et CSS.
- Build Next.js production standalone Serv00 : réussi.
- Smoke standalone : 5 routes publiques FR/AR/service worker et 5 requêtes privées de l'inbox avec une API locale simulée, réussi.
- PHP/Composer non installés dans l'environnement d'exécution : la nouvelle migration et les tests Laravel fournis n'ont pas été exécutés. Impossible de confirmer leur fonctionnement sur MySQL/Serv00, ni un envoi réel Web Push. Le binaire Chromium est absent malgré un lanceur installé : pas de recette visuelle réelle ; utiliser la liste de recette ci-dessus.
