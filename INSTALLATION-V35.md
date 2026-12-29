# TIXORA V35 — Gestion privée PRO
Mise à jour à appliquer sur V34.4 (backend V34.2 et frontend V34.4 déjà installés). Elle ne remplace pas le projet complet. Aucun nouveau service externe ni package npm/Composer à installer pour cette mise à jour.

## Fonctionnalités
Administration > Événements privés > ouvrir un événement > Gestion PRO.
- Commercial : devis PDF, projet de facture (document non fiscal à valider), reçu des paiements, rapport final, identité de l'entreprise, historique par email exact du client. Les documents sont enregistrés en snapshots. Les identifiants internes de documents ne constituent pas une numérotation fiscale certifiée.
- Correction d'un paiement : admin uniquement, annulation comptable motivée et tracée, sans supprimer le paiement initial. Ce n'est pas un remboursement bancaire. Les totaux sont recalculés ; si le seuil n'est plus atteint, l'émission/le contrôle des invitations est bloqué, sans changer les QR existants. Les reçus annulés téléchargés à nouveau sont signalés comme tels.
- RSVP : générer un lien individuel privé, confirmé/refusé/en attente. Lien sans compte ni paiement ; une réponse vaut pour l'invitation entière. Régénérer invalide le lien précédent. Partage WhatsApp manuel du lien ; joindre le PDF manuellement. Pas d'envoi automatique WhatsApp.
- Tables : créer des tables (300 maximum), capacité et position X/Y, affecter les invités. Contrôle serveur de capacité. Il s'agit de places par table, pas de sièges numérotés individuels. En cas d'anciennes affectations libres, définir les tables correspondantes avant de modifier les invités ou importer.
- Organisation : prestataires, dépenses et état de règlement, checklist, échéances et marge dans le rapport.
- Design PDF : mise en page déplaçable et positions numériques, fond, logo client, police, modèles réutilisables. Aperçu indicatif ; vérifier le vrai PDF avant émission (superpositions et textes longs). Les ZIP de PDF individuels et la reprise après 429 de V34.4 sont conservés. Police limitée aux polices intégrées, pas de téléchargement arbitraire de polices.
- Rappels : option désactivée par défaut, envoi email programmé dans les 24 heures précédant l'événement pour invitations éligibles avec email. Un rappel par invitation, aucun nouvel essai automatique après échec ; consulter les statuts et logs. Les écrans PRO sont principalement en français ; RSVP public FR/AR.
- Le client organisateur paye la prestation ; les invités ne réservent ni ne payent de billets publics via ce module.

## Sauvegarde et recette (avant production)
1. Sauvegarder code frontend/backend, base MySQL et tous les fichiers de stockage Laravel (notamment les fonds et logos privés). Conserver les fichiers d'environnement existants, ne pas les partager. Utiliser votre procédure MySQL habituelle avec accès confidentiel.
2. Copier les fichiers du ZIP aux chemins correspondants dans une **copie de recette** V34.4. Ne pas écraser les .env, vendor, node_modules ou les données.
3. Backend, depuis le répertoire Laravel (PHP 8.3+ avec extensions déjà requises par le projet) :
```sh
php -l app/Http/Controllers/PrivateBusinessController.php
php -l app/Http/Controllers/PrivateEventController.php
php -l app/Services/PrivateFinance.php
php -l app/Services/PrivateInvitationPdf.php
php -l app/Jobs/SendPrivateReminder.php
php -l database/migrations/2026_12_29_000017_private_event_business.php
php artisan migrate:status
php artisan migrate --pretend
```
Vérifier que seules les migrations attendues sont en attente. La nouvelle migration ajoute des colonnes et 5 tables. Aucun effacement prévu. Le DDL MySQL n'est pas nécessairement transactionnel ; sauvegarde et recette indispensables. Ne pas utiliser migrate:fresh, migrate:reset ou rollback V35 (refus automatique par la migration).
Après validation de la base de recette :
```sh
php artisan migrate
php artisan optimize:clear
php artisan route:list --path=private
```
Les tests PHPUnit doivent utiliser une base de test isolée, jamais la base de production. Vérifier la configuration PHPUnit/SQLite avant exécution :
```sh
php artisan test --filter='PrivateEventsTest|PrivateBusinessTest'
```
4. Frontend, depuis le répertoire Next.js :
```sh
npm run typecheck
npx eslint src/components/admin/private-events.tsx src/components/admin/private-business.tsx src/components/admin/private-layout-editor.tsx src/components/private-rsvp.tsx 'src/app/[locale]/rsvp/page.tsx' 'src/app/api/[...path]/route.ts'
node --test tests/private-invitations.test.mjs tests/private-invitation-zip.test.mjs tests/private-zip-retry.test.mjs tests/private-business.test.mjs
npm run build:serv00
node tests/private-events-proxy.mjs
```
5. Recette manuelle : événement privé fictif, paiement et seuil, reçu / devis / projet facture, annulation justifiée, ancien QR inchangé, invitations PDF et ZIP, RSVP token refusé/régénéré, table complète, dépenses et rapport, modèle logo, permissions admin/gestionnaire/contrôleur et absence de fuite des données privées. Tester export/import existant. Vérifier les PDF sur mobile et desktop, scanner le QR de la recette. Ne pas envoyer de messages à de véritables invités.

## Installation Serv00 (seulement après recette et accord)
Backend : appliquer les fichiers et la migration avant d'activer le nouveau frontend ; utiliser une fenêtre de maintenance si nécessaire. Dans le répertoire Laravel de production :
```sh
php artisan migrate:status
php artisan migrate --force
php artisan optimize:clear
php artisan config:cache
php artisan queue:restart
php artisan schedule:list
```
Conserver APP_DEBUG=false et les secrets existants. Ne pas activer les rappels avant validation SMTP/queue. Si vous voulez les rappels, le scheduler Laravel doit fonctionner (cron existant appelant `php artisan schedule:run` toutes les minutes ou un processus `php artisan schedule:work` supervisé, pas les deux). Le worker existant de la file tickets doit fonctionner. Tester avec une adresse de test. Vérifier les contraintes de processus/cron du compte Serv00 ; ne pas lancer de processus en doublon.
Frontend : adapter le chemin à votre installation existante :
```sh
cd "$HOME/domains/tixora.osm.serv00.net/public_nodejs"
npm run build:serv00
test -f .next/standalone/server.js || exit 1
mkdir -p .next/standalone/.next
cp -R public .next/standalone/
cp -R .next/static .next/standalone/.next/
devil www restart tixora.osm.serv00.net
```
Ne pas lancer ces commandes automatiquement. Si une anomalie apparaît, arrêter l'activation ; garder les sauvegardes et les nouvelles données. Une ancienne version du code peut être restaurée seulement après vérification de compatibilité (notamment paiements annulés et seuils) : ne pas rétablir une ancienne base par-dessus les nouvelles transactions sans plan de récupération.

## Résultats locaux
TypeScript : réussi.
ESLint ciblé sur les fichiers modifiés : réussi.
Build Next.js standalone : réussi.
19 tests JS : réussis (PDF, QR, logo, ZIP, 429 et documents commerciaux).
Proxy HTTP avec backend simulé : réussi (auth, routes, multipart, paiement, RSVP, PDF et 429).
PHP/Composer non disponibles dans l'environnement de préparation : syntaxe PHP, migrations MySQL, tests Laravel, SMTP et recette intégrale Serv00 non exécutés. Aucun déploiement effectué. Ne pas considérer la production validée.
