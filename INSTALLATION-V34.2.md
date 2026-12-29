# TIXORA V34.2 — Correctif événements privés
Patch incrémental **uniquement sur V34.1 installée**. Copier les fichiers aux mêmes emplacements ; sauvegarder les fichiers remplacés et la base MySQL avant toute mise en production. Ni migration, ni modification de .env, ni nouvelle dépendance. Les données et codes QR restent inchangés.

## Corrige le cas "completed" avant la date
Le statut technique draft reste compatible avec la base V34.1. Affichage calculé par le serveur (date Africa/Casablanca) :
- Brouillon : paiement requis (seuil non atteint).
- Confirmé : seuil atteint, événement futur.
- En cours : seuil atteint, jour de l'événement (pas d'heure de fin configurée).
- Date passée · à clôturer : événement resté ouvert après sa date.
- Terminé et Annulé : clôture explicite.

Le bouton Rouvrir l'événement apparaît dans le détail uniquement pour un administrateur si l'événement est Terminé et sa date est aujourd'hui ou future. La route POST /api/admin/private-events/{id}/reopen vérifie le rôle et le statut dans une transaction avec verrou ; le journal d'audit existant trace l'action. Une annulation définitive ou une date passée ne peut pas être rouverte par ce bouton. Les paiements, affectations, invités, entrées et codes ne sont ni effacés ni réinitialisés. Les QR émis redeviennent utilisables uniquement sous les règles originales (seuil atteint, date du jour, contrôleur autorisé, places restantes, invitation non révoquée).
Le bouton Terminer demande confirmation ; ne le cliquer qu'après la fin de l'événement.

Dans Invités, les PDF déjà émis et non révoqués sont téléchargeables individuellement ou par lot même après clôture/annulation. Les archives sont régénérées depuis les données conservées, explicitement marquées ARCHIVE — NON VALABLE et sans QR. Ce ne sont pas des copies binaires des PDF originaux. Aucun PDF émis ne peut être généré pour un invité jamais émis, ni pour une invitation révoquée. L'envoi SMTP continue à utiliser le chemin strict (pas d'envoi d'archive). Les aperçus restent non valables.
Les événements futurs ne sont pas scannables : le contrôle est disponible seulement le jour prévu avec paiement suffisant. Le scanner du contrôleur garde sa protection serveur.

## Installation
Sur une copie de développement, appliquer les fichiers du patch puis lancer :
```sh
npm run typecheck
npx eslint src/components/admin/private-events.tsx 'src/app/api/[...path]/route.ts'
node --test tests/private-invitations.test.mjs
npm run build:serv00
node tests/private-events-proxy.mjs
```
Le test PDF nécessite pdftoppm, pdftotext et Sharp en développement seulement. Le bundle portable est fourni ; pas besoin de npm dans Laravel.

Backend : copier les fichiers backend/ dans le véritable dossier Laravel, y compris le renderer .mjs compilé. Conserver fonts/, licenses/, .env, vendor/ et le stockage existants. Dans le vrai dossier Laravel :
```sh
php -l app/Http/Controllers/PrivateEventController.php
php -l app/Services/PrivateInvitationPdf.php
php -l routes/api.php
# Tests uniquement en développement avec SQLite :memory: et dépendances dev.
php artisan test --filter=PrivateEventsTest
```
Ne jamais lancer RefreshDatabase sur la base de production. Après validation et accord :
```sh
php artisan optimize:clear
php artisan config:cache
php artisan route:list --path=private-events
php artisan queue:restart
```
Vérifier la relance habituelle du worker tickets. Aucune migration n'est nécessaire.

Frontend : copier src/ dans le projet Next.js, reconstruire via le mécanisme Serv00 déjà fonctionnel. Exemple, uniquement si le chemin correspond à votre installation :
```sh
cd "$HOME/domains/tixora.osm.serv00.net/public_nodejs"
npm run build:serv00
test -f .next/standalone/server.js || exit 1
mkdir -p .next/standalone/.next
cp -R public .next/standalone/
cp -R .next/static .next/standalone/.next/
devil www restart tixora.osm.serv00.net
```
Conserver le fichier de démarrage Passenger existant. Si le build est effectué ailleurs, conserver votre méthode de transfert compatible FreeBSD.

## Recette
1. Ouvrir un événement Terminé de date future (ex. 31/12/2026). En admin, cliquer Rouvrir l'événement et confirmer.
2. Vérifier que 20 invitations, 39 places et 1 500 MAD (si ce sont les données existantes) sont toujours présents, ainsi que les contrôleurs.
3. Invités → Émettre les invitations si non émises ; PDF individuel et lot. Vérifier l'ancien QR d'un invité déjà émis (sans réinitialiser les entrées).
4. Clôturer un événement de test et télécharger son archive PDF : mention non valable, QR absent. Vérifier que le scan est refusé.
5. Un gestionnaire ne doit pas pouvoir rouvrir. Un scanner ne doit pas pouvoir accéder à la gestion. Un événement annulé ou daté dans le passé ne peut pas être rouvert.
6. Le jour prévu : scanner un QR privé, refuser dépassement de places, contrôler les QR publics existants.

## Vérifications effectuées
- TypeScript et lint ciblé : réussis.
- Build Next.js standalone webpack : réussi.
- 8 tests PDF : réussis (3 formats/orientations/FR-AR, aperçu sans QR, lot 20, rejet QR public, fond WebP, archive non valable et sans QR).
- Proxy HTTP standalone : réussi avec backend de test simulé, y compris nouvelle route reopen.
- Tests Laravel ajoutés (permissions, réouverture, maintien code/paiements/entrées, refus après annulation/date passée), non exécutés ici : PHP/Composer indisponibles.
- Aucune modification sur Serv00 et aucun déploiement réalisé. Il reste à faire la recette Laravel/Serv00 avant utilisation en production.
