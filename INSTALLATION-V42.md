# TIXORA V42 — Email Design PRO

Correctif incrémental pour **V41.1**. Ne pas installer sur une version antérieure. Aucun nouveau package, aucune modification de SMTP, de VAPID, des QR codes, du renderer PDF, des paiements, des réservations ou des fichiers d'environnement. Pas de déploiement effectué.

## 1. Modèles disponibles
13 variantes en français/arabe : réservation, paiement + PDF, rappel public 24 h, modification d'événement, retrait du catalogue (sans prétendre que l'événement est annulé ni qu'un remboursement est confirmé), republication, annulation de réservation, expiration, demande de remboursement / billets annulés, remboursement confirmé, code de connexion, invitation privée + PDF, rappel privé.

HTML en tables et styles inline, version texte alternative, logo public et photo publique autorisée, référence, informations réelles, liens vers le compte. Les images externes peuvent être bloquées par la messagerie ; le texte reste lisible. Les anciens visuels Base64 ne sont ni incorporés ni migrés ; l'email reste sans photo dans ce cas. Aucune photo privée n'est exposée. Langue : commande (ticket_locale), demande de code, ou langue du design PDF privé déjà enregistrée. Les langues non prises en charge retombent sur FR. Le lien calendrier ouvre la section calendrier de la page publique (Google Agenda ou fichier ICS existant, pas une inscription automatique). Les invitations et codes de connexion n'incluent pas de lien de compte inutile. L'adresse du site utilise EVENTORA_WEBSITE si c'est un origin HTTPS valide, sinon l'adresse Serv00 historique.

L'API Mailer Laravel 12 accepte une vue HTML + texte et un callback : https://api.laravel.com/docs/12.x/Illuminate/Mail/Mailer.html. Les PDF gardent leur pièce jointe et leur nom existants. Le code de connexion garde son expiration et ses protections. Les confirmations de paiement et les remboursements gardent les jobs historiques, sans nouvelle livraison en double.

## 2. Envoi des nouveaux emails
Les notifications nouvelles et éligibles reçoivent un état email pending dans la transaction existante. Pas de SMTP sur la route de réservation. Le scheduler, chaque minute, transfère au plus 20 messages vers la queue database/tickets. Le worker existant traite les jobs ; un claim atomique par notification évite une seconde tentative automatique après succès ou échec ambigu. Le scheduler et la queue doivent utiliser la base Laravel par défaut. Les notifications historiques ne sont pas rejouées. Un nouveau rappel d'une réservation plus ancienne mais encore à venir peut être généré normalement. Les messages devenus obsolètes (ex. réservation déjà payée avant envoi), expirés, ou pour un événement dont les informations ont encore changé sont ignorés ; les nouveaux emails peuvent donc arriver avec délai. Supprimer une notification du centre n'annule pas un email transactionnel. Un email accepté par SMTP ne garantit pas sa réception. Les échecs restent en état failed sans réessai automatique pour éviter un doublon.

## 3. Installer localement
Sauvegarder les fichiers source et MySQL. S'assurer que V41.1 et ses deux migrations notifications sont présentes. Copier la nouvelle migration dans backend avant d'activer le reste. En environnement de test uniquement (SQLite mémoire, jamais la base de production) :
```powershell
cd backend
php artisan migrate:status
php artisan migrate --path=database/migrations/2026_12_30_000022_add_notification_email_outbox.php --pretend
php artisan test --filter=TransactionalEmailTest
php artisan test --filter=CustomerAccountTest
php artisan test --filter=EventoraApiTest
php artisan test --filter=CustomerNotificationsTest
php artisan test --filter=RefundTest
php artisan test --filter=PrivateEventsTest
php artisan migrate --path=database/migrations/2026_12_30_000022_add_notification_email_outbox.php
php artisan optimize:clear
php artisan tixora:email-preview payment_confirmed fr
php artisan tixora:email-preview payment_confirmed ar
```
La commande de prévisualisation crée un fichier HTML avec données fictives dans storage/app/private/email-previews ; aucun envoi, aucun accès client. Ouvrir le fichier localement. Pour les autres modèles, remplacer payment_confirmed par le type (voir service TransactionalEmail). Le test local réel des files et SMTP doit se faire avec des boîtes de test et une base de test.

## 4. Serv00 (uniquement après tests)
Avoir une sauvegarde MySQL vérifiée et un créneau de maintenance. Copier **d'abord le nouveau fichier de migration**, sans remplacer encore CustomerNotifications.php. Depuis le backend Serv00 :
```sh
php artisan migrate:status
php artisan migrate --path=database/migrations/2026_12_30_000022_add_notification_email_outbox.php --pretend
php artisan migrate --path=database/migrations/2026_12_30_000022_add_notification_email_outbox.php --force
```
Ne pas utiliser migrate:fresh ou rollback. La migration ajoute seulement trois colonnes nullables et un index ; aucune suppression. Si migration V41.1 absente, terminer V41.1 avant cette version. Après réussite, copier les autres fichiers backend V42 y compris resources/views/emails. Garder APP_DEBUG=false, les clés, les paramètres SMTP et queue existants. Depuis backend :
```sh
php artisan optimize:clear
php artisan schedule:list
php artisan queue:restart
php artisan tixora:email-preview payment_confirmed fr
```
Vérifier que le worker supervisé/relancé écoute database/tickets. Si running manuellement, reprendre une seule instance de chaque processus dans les sessions prévues :
```sh
php artisan queue:work database --queue=tickets --tries=1 --timeout=75
# Dans une autre session, uniquement si aucun cron schedule:run ni scheduler actif :
php artisan schedule:work
```
Ne pas démarrer de doublon. Le schedule et le worker doivent lire le nouveau code. Si le scheduler est un processus permanent, arrêter puis relancer proprement son instance existante après mise à jour. Ne pas régénérer la clé VAPID.

Le frontend contient un seul changement, l'ancre du calendrier. Fusionner le fichier avec la version existante puis depuis la racine frontend :
```sh
npm run build:serv00
test -f .next/standalone/server.js || exit 1
mkdir -p .next/standalone/.next
cp -R public .next/standalone/
cp -R .next/static .next/standalone/.next/
devil www restart tixora.osm.serv00.net
```
Ne redémarrer qu'après build réussi.

## 5. Recette de test à effectuer
- Vérifier le code de connexion réel dans une boîte de test (FR/AR, expiration et vérification). Réserver, laisser le worker traiter, confirmer les espèces, vérifier les deux emails et PDF joint lisible avec QR inchangé. Tester le bouton compte et le calendrier.
- Annulation d'une réservation non payée, demande puis confirmation d'un remboursement partiel avec les montants réels et les frais. Vérifier absence d'envoi en double, y compris en cas de job dupliqué.
- Rappel 24 h (heure connue, réservation payée), modification de date/lieu/heure, retrait et republication. Vérifier qu'une modification obsolète ne produit pas un nouveau message trompeur.
- Invitation privée et rappel selon leur configuration existante, test du PDF joint et de l'arabe. Vérifier absence de divulgation de coordonnées ou de QR dans le corps des emails hors pièce jointe prévue.
- Tester Gmail/Outlook sur téléphone et PC, avec et sans chargement des images. Vérifier la partie texte.
- En cas de retour V41.1 : arrêter les nouveaux envois, restaurer les fichiers, conserver les colonnes et les données. Attention aux jobs V42 déjà en queue : les traiter ou les neutraliser avant de retirer leur classe, avec sauvegarde et revue de la file ; ne pas purger la queue entière. Ne pas renvoyer les messages déjà traités.

## 6. Vérifications
- TypeScript : réussi. ESLint : 0 erreur, 4 avertissements préexistants.
- Suite Node : 64/64 fichiers de tests réussis, dont garde-fous V42 de code source. Le test V42 a également été relancé après les derniers ajustements backend.
- Build production Next.js standalone Serv00 : réussi.
- Smoke HTTP standalone V41.1 (régression) : 5 routes FR/AR/worker et 12 requêtes privées sur API simulée, réussi.
- PHP et Composer non disponibles dans l'environnement de développement. Les tests Laravel, le rendu réel Blade/MIME, la migration MySQL, le test SMTP, et la mise en page réelle dans Gmail/Outlook n'ont pas été exécutés. La recette ci-dessus est obligatoire avant production. Aucun email réel envoyé, aucune modification du serveur.
