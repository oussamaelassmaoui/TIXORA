# TIXORA V34.1 — Private Events (mise à jour du noyau)

## Base et périmètre
Patch incrémental construit sur la copie cumulative V33 + « TIXORA-Mise-a-jour-Production-Images-PDF.zip » du 26 décembre. Comparer vos fichiers déployés si vous avez des modifications plus récentes. Ne pas remplacer la base, les secrets, les dépendances installées ou le stockage. Aucun déploiement n'a été effectué.

### Parcours
Administration → Événements privés (admin et gestionnaire). Créer un événement avec client payeur, lieu/date/capacité, prix de prestation et seuil d'émission. Par défaut, 100 % du prix doit avoir été reçu. Les invités ne créent pas de compte, ne s'inscrivent pas et ne paient rien. Aucun événement privé ne rejoint le catalogue public.
1. Télécharger le modèle CSV (ou importer un classeur XLSX du client). Associer les colonnes et vérifier l'aperçu avant confirmation. Le nom est obligatoire ; si aucune colonne de quantité n'est sélectionnée, 1 personne par invitation. Email, téléphone, catégorie et table facultatifs. Inscrire les numéros de téléphone sous forme de texte dans Excel pour préserver les zéros initiaux.
2. Les imports ajoutent les nouveaux invités ; les doublons exacts sur nom normalisé + email + téléphone sont ignorés (les homonymes nécessitent un identifiant distinct, ici email/téléphone). Modifier les invités individuellement : le QR déjà émis est conservé. Révocation explicite uniquement. Les imports ne suppriment rien. La capacité est vérifiée côté serveur.
3. Dans Design PDF, choisir le modèle, l'accent, le message, le format A4/A5/A6, orientation, langue FR/AR et affichage des personnes, table et marque. Importer éventuellement un fond JPG/PNG/WebP. Cliquer Enregistrer, puis Aperçu du design enregistré. L'aperçu PDF est marqué non valable et ne contient aucun QR actif. Le fond est stocké sur le disque privé. Les anciens fonds sont conservés ; ne pas les supprimer automatiquement.
4. Dans Paiement client, enregistrer uniquement un paiement effectivement reçu (espèces, virement ou autre) avec une référence unique. Le seuil choisi est verrouillé après le premier paiement. Il n'y a pas de capture de paiement en ligne ni de débit automatique. Le journal de paiements est append-only ; il ne permet pas encore de rectifier un reçu, rembourser ou annuler une écriture. Vérifier le montant avant confirmation.
5. Lorsque le seuil est atteint, cliquer Émettre les invitations. Jusqu'à 500 nouvelles invitations par clic ; répéter si nécessaire. Les QR privés portent un préfixe P- et sont générés aléatoirement côté serveur. Les QR publics ne sont pas modifiés. Télécharger les PDF individuels ou par lots de 20 pages. Les lots suivent un ordre stable tant que la liste n'est pas modifiée. Les PDF ne contiennent ni prix de prestation ni informations financières.
6. Email individuel disponible si adresse présente. Le job utilise la queue tickets existante et SMTP. Il conserve un statut, empêche les envois répétés automatiques et signale les erreurs. Après une panne SMTP ambiguë, vérifier que le message n'est pas déjà arrivé avant de relancer un statut failed. Un statut sending bloqué nécessite une vérification manuelle (pas de renvoi automatique). Pour WhatsApp, télécharger le PDF et le partager manuellement ; pas d'API payante.
7. Dans Contrôle & équipe, affecter les contrôleurs qui n'ont pas d'affectation publique exclusive. Le contrôleur retrouve ses événements privés autorisés du jour dans sa page habituelle TIXORA PRO. Le module de scan privé est séparé du scanner public. Un QR privé est vérifié puis le contrôleur saisit combien de personnes entrent. Le serveur verrouille la ligne lors de la validation, empêche le dépassement de la capacité d'invitation et journalise l'opération. Les validateurs doivent rester connectés. Les entrées ne sont autorisées que le jour de l'événement (Africa/Casablanca).
8. Annuler ou clôturer l'événement désactive les invitations ; action définitive, pas de suppression physique. L'export CSV de la liste est disponible pour un secours imprimé.

Limites : fichier XLSX (première feuille, ligne 1 = en-têtes) ou CSV UTF-8, 400 Kio, 500 lignes par import, 32 colonnes ; XLS ancien non pris en charge. XLSX exige PHP zip et dom, CSV reste possible sans ZIP. Formules XLSX refusées (coller les valeurs). 5 000 invitations actives / événement, 10 000 places. Pas de page publique RSVP, pas de plan de salle graphique, pas de génération ZIP, pas d'envoi massif, pas de devis/factures, tâches, rappels automatiques ou scan hors ligne dans cette première tranche. Les numéros de table sont des champs texte, non un plan de salle. Le PDF permet une personnalisation par choix de modèle/champs/fond, pas encore un éditeur libre drag-and-drop ou logo séparé.

## Installation manuelle — préparation et tests
1. Sauvegarder la base MySQL, le code et le stockage Laravel (privé/public), hors document root. Ne pas exporter .env ni données client dans GitHub. Tester d'abord dans une copie/staging ; ne pas utiliser migrate:fresh. Ne pas écraser les fichiers modifiés localement sans les comparer.
2. Copier les fichiers du patch aux mêmes emplacements dans votre projet. Le dossier EXEMPLES-V34 contient uniquement un aperçu et le modèle CSV : ne pas le déployer. Sur une installation séparée Serv00, le contenu de backend/ est à copier dans le vrai répertoire Laravel (pas dans le dossier Next). Le renderer portable doit rester dans resources/ticket-pdf/, avec fonts/ et licenses/. Aucun npm nécessaire côté Laravel. Les autres fichiers vont dans le projet Next. Les .env ne sont pas inclus.
3. Backend (remplacer le chemin par le chemin réel). Vérifier Node et les extensions PHP, puis valider la syntaxe et les tests sur un environnement isolé. Le test Laravel utilise SQLite :memory:, selon phpunit.xml ; ne jamais le lancer sur un DB de production ni modifier ses paramètres pour pointer vers MySQL de production.

```sh
cd /chemin/reel/vers/laravel
php -v
node -v
php -r 'foreach(["zip","dom","mbstring","pdo_sqlite"] as $x) echo $x,": ",extension_loaded($x)?"OK":"absent",PHP_EOL;'
php -r 'echo function_exists("proc_open") ? "proc_open OK\n" : "proc_open absent\n";'
php -l app/Http/Controllers/PrivateEventController.php
php -l app/Services/PrivateGuestSheet.php
php -l app/Services/PrivateInvitationPdf.php
php -l app/Jobs/SendPrivateInvitation.php
php -l database/migrations/2026_12_29_000016_create_private_events.php
php -l routes/api.php
php -l app/Providers/AppServiceProvider.php
php artisan test --filter=PrivateEventsTest
```

Aucun nouveau package Composer/Node requis. Si les dev dependencies ne sont pas installées, exécuter le test sur une copie de développement avec Composer install (et SQLite). Vérifier que le PHP web a également les extensions et proc_open. Si nécessaire, utiliser le chemin Node déjà configuré dans EVENTORA_NODE_BINARY (ne pas partager le fichier .env). Garder APP_DEBUG=false.

Après tests et accord de mise en production, appliquer la migration additive :
```sh
php artisan migrate --pretend
php artisan migrate --force
php artisan optimize:clear
php artisan config:cache
php artisan route:list --path=private
php artisan queue:restart
```
Vérifier que le worker tickets habituel est relancé par votre mécanisme existant. Ce patch ne configure pas le superviseur ni le cron Serv00. En cas de rollback applicatif, conserver les nouvelles tables ; le down refuse d'effacer les données privées existantes.

4. Frontend sur machine de développement ou build Linux déjà utilisé :
```sh
npm run typecheck
npm run lint
node --test tests/private-invitations.test.mjs
npm run build:serv00
node tests/private-events-proxy.mjs
```
Le test PDF utilise pdftoppm et Sharp uniquement pour vérifier les QR rasterisés sur machine de développement ; pas de Sharp dans le renderer de production. Si vous modifiez scripts/render-private-invitation.mjs, reconstruire son bundle sur une machine compatible avec esbuild : `node scripts/build-private-renderer.mjs`, puis recopier le .mjs compilé dans Laravel.

Sur votre frontend Serv00 (chemin d'exemple, confirmer avant d'exécuter) :
```sh
cd "$HOME/domains/tixora.osm.serv00.net/public_nodejs"
test -f package.json || exit 1
npm run build:serv00
test -f .next/standalone/server.js || exit 1
mkdir -p .next/standalone/.next
cp -R public .next/standalone/
cp -R .next/static .next/standalone/.next/
# Après validation uniquement, conserver le fichier de démarrage Passenger existant :
devil www restart tixora.osm.serv00.net
```
Si votre build est réalisé ailleurs, transférer le standalone compatible avec votre environnement existant selon votre procédure actuelle. Ne pas remplacer une installation fonctionnelle par une copie native Linux incompatible FreeBSD. Aucun secret inclus.

## Tests de recette
- Créer événement de test, importer fichier CSV et XLSX, vérifier mapping, doublons, capacité.
- Préparer aperçu avant paiement, vérifier qu'émission et PDF réel sont refusés.
- Enregistrer acompte insuffisant puis solde, réutiliser la même référence et vérifier absence de double paiement.
- Émettre, télécharger PDF individuel et par lot, vérifier QR et absence de montant.
- Modifier le nom/les places d'un invité, vérifier code stable ; scanner 2 puis 2 sur invitation de 4, refuser la 5e entrée ; vérifier un contrôleur non affecté.
- Vérifier l'absence dans le catalogue public, les erreurs d'accès anonyme, un QR public toujours fonctionnel.
- Tester email, l'état de queue et réception réelle, PWA mobile, puis annuler l'événement de test.
- Tester une ancienne invitation/billet public et les fonctions existantes après déploiement.

## État des vérifications
Sur la copie Linux : Next typecheck, lint (4 avertissements préexistants image, 0 erreur), build standalone, 43 tests JS (dont 7 tests PDF privés ; le premier passage comptait 42 avant ajout du test fond WebP), génération PDF et décodage QR, et proxy HTTP via backend simulé. Les tests PHP sont fournis, mais PHP/Composer/Laravel runtime ne sont pas disponibles dans cet environnement : impossible de confirmer migration MySQL, règles Laravel exécutées, envoi SMTP ou compatibilité réelle Serv00. Aucune vérification de production. Ne pas déployer avant recette backend.
