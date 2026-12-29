# TIXORA V38 — Frais d’annulation dynamiques

Mise à jour incrémentale à appliquer sur **V37.2 (frontend et backend)**. Les corrections précédentes (réservation, responsive, tri des billets) sont conservées. Aucun frais de service ajouté au prix de vente. Aucun déploiement effectué.

## Fonctionnement
- Administration > Événements > créer/modifier > étape Publication : sélectionner Pourcentage du prix payé ou Montant fixe par billet (MAD), puis saisir la valeur. 0 = gratuit. Le pourcentage est limité à 100 %, le montant fixe à 1 000 000 MAD et, lors du calcul, plafonné au prix effectivement payé par billet. Le calcul en centimes est arrondi par billet, puis multiplié par le nombre de billets annulés. Les promotions sont prises en compte.
- La page de confirmation de réservation affiche la règle et une estimation de remboursement des billets sélectionnés. Laravel vérifie la règle acceptée et enregistre un instantané dans la commande. Si une règle tarifaire change entre l'affichage et la requête, la réservation est refusée pour permettre au client de relire les conditions. Les anciennes réservations et remboursements sont initialisés à zéro frais par la migration ; aucune réévaluation rétroactive.
- Mes billets : le client voit le prix payé des billets concernés, les frais et le montant à rembourser avant validation. Aucune retenue sur une réservation impayée annulée. Le serveur calcule lui-même le montant et contrôle la propriété, les droits, les QR déjà utilisés, le délai et l'absence de demande en cours. Les QR concernés sont toujours invalidés dès l'annulation, avec libération du stock. Pas de nouveau workflow d'approbation/refus de la demande.
- Administration > Remboursements : par défaut, les frais prévus s'appliquent ; un administrateur ou collaborateur autorisé peut cocher « Remboursement intégral ». Les événements non publiés sont traités sans frais par cette action. Une annulation de l'événement ne crée pas automatiquement un remboursement collectif. Confirmer le remboursement uniquement après restitution effective ; si montant nul, confirmer l'absence de somme à reverser. Paiement toujours manuel. L'historique indique les frais et le remboursement ; l'email les détaille si SMTP/queue sont actifs.
- Reçu PDF téléchargeable par le personnel autorisé et le client dans son historique confirmé. Document récapitulatif en français, généré dans le navigateur à partir des données de remboursement autorisées ; ce n'est pas une facture fiscale ou preuve bancaire. Aucun changement de QR ou des PDF billets.
- Espace financier : frais confirmés et en attente affichés séparément. Le net = montant encaissé moins remboursements confirmés ; les frais confirmés sont déjà compris dans ce net, et ne sont jamais additionnés une deuxième fois. La règle existante de partage des recettes nettes selon commission est conservée : pas d'attribution supplémentaire ni exclusive à TIXORA. Le système de règlements et les droits des rôles ne changent pas.
- Vérifier avant activation que les conditions de vente et les frais appliqués sont conformes aux obligations applicables. La valeur par défaut est zéro.

## Installation locale (Windows)
1. Sauvegarder les dossiers V37.2 et la base de données. Extraire le ZIP à la racine du projet contenant package.json et backend/. Fusionner les dossiers plutôt que les remplacer intégralement. Ne pas modifier les fichiers d'environnement.
2. Depuis le dossier backend (contenant artisan), contrôler la connexion à la **bonne base de test** ; exécuter :
```powershell
php artisan migrate:status
php artisan migrate --pretend --path=database/migrations/2026_12_29_000018_add_cancellation_fees.php
php artisan migrate --path=database/migrations/2026_12_29_000018_add_cancellation_fees.php
```
La migration ajoute 5 colonnes : type/valeur dans events et orders, fee_cents dans ticket_refunds. Toutes les valeurs initiales sont zéro frais. N'exécuter la migration que sur une base sauvegardée et à jour jusqu'à V37.2. Ne pas utiliser migrate:fresh ou rollback sur une base réelle.
3. Redémarrer Laravel et le frontend. Depuis la racine Next.js :
```powershell
npm.cmd run typecheck
npm.cmd run dev
```
4. Créer un événement de test à 200 MAD avec 15 %, réserver et marquer payé. Annuler un billet : 30 MAD de frais, 170 MAD à rembourser. Confirmer seulement dans cet environnement de test. Vérifier le reçu PDF et l'historique. Tester aussi montant fixe, promotion, annulation partielle, prix inférieur aux frais, zéro frais, exemption complète, ancienne commande, commande impayée, double confirmation et QR déjà scanné.

## Tests et validation
- TypeScript : OK. ESLint ciblé : OK. Build standalone Serv00 : OK.
- 58/58 fichiers de tests Node : OK, dont test V38 du calcul, arrondi, plafond, remise, exemption, compatibilité ancienne API, binaire du reçu PDF et contrats source.
- Smoke HTTP local : 20 routes FR/AR avec API fictive : OK.
- Le test Laravel `RefundTest` a été enrichi pour vérifier les validations d'API, l'instantané des frais, la promotion, la séparation des droits et l'exemption. PHP/Composer absents dans l'environnement de préparation, donc test Laravel et migration non exécutés. Exécuter **uniquement sur une base de test isolée** avec les dépendances Composer et phpunit.xml disponibles :
```sh
php artisan test --filter=RefundTest
```
- Le rendu navigateur PC/tablette/mobile, le téléchargement dans iOS/PWA et le fonctionnement Serv00 n'ont pas été vérifiés ici ; Chromium absent. Recette avant mise en production indispensable.

## Serv00 (après sauvegarde et validation locale)
Mettre le site en maintenance pendant l'installation cohérente frontend/backend. Sur le backend, sauvegarder MySQL, appliquer la migration ciblée ci-dessus (chemin réel du projet), vérifier `php artisan migrate:status`, puis relancer le worker de queue selon la procédure d'hébergement habituelle. Sur le frontend, dans le répertoire contenant package.json avec l'environnement habituel :
```sh
npm run build:serv00
test -f .next/standalone/server.js || exit 1
mkdir -p .next/standalone/.next
cp -R public .next/standalone/
cp -R .next/static .next/standalone/.next/
devil www restart tixora.osm.serv00.net
```
Ne pas déployer automatiquement, ni modifier APP_KEY/SMTP/secrets. En cas de problème après activation de frais, ne pas revenir au code V37.2 seul : il ne connaît pas les règles V38. Suspendre les nouvelles réservations/remboursements concernés et corriger en conservant les instantanés et l'historique. Ne pas retirer les colonnes après utilisation.
