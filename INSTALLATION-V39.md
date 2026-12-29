# TIXORA V39 — Éditeur visuel de plan de salle

Mise à jour incrémentale **V38 → V39**, frontend et backend. L’éditeur se trouve dans **Administration > Plan de salle**. Aucun déploiement ni changement de base réelle n'a été effectué.

## Utilisation
1. Créer un événement de test (date du jour ou future). Dans les tarifs de l’événement, créer par exemple VIP (30 places, 350 MAD) et Standard (40 places, 150 MAD), avec des capacités indépendantes dont le total correspond à la capacité physique (70 ici).
2. Dans Plan de salle, sélectionner l’événement, puis « Numéroté au choix » ou « Numéroté automatique ».
3. Sélectionner une zone. Configurer le nombre de sièges par rangée (1–40), la couleur et l’allée après le siège souhaité (0 = sans allée). Exemple VIP : 10 sièges, allée après le 5e ; Standard : 12 sièges, allée après le 6e. La dernière rangée de chaque zone est ajustée automatiquement.
4. Réordonner les zones par glisser-déposer dans la liste sur PC, ou avec les flèches Vers la scène / Vers l’entrée sur PC, tablette et mobile. Aperçu immédiat, zoom et navigation par groupes de 12 rangées. Jusqu’à 5 000 sièges et 8 tarifs. La scène et l’entrée sont fixes ; ce n’est pas un éditeur libre de formes, de sièges individuels ou de tables privées.
5. Enregistrer / générer le plan après vérification. Le brouillon ne crée aucun siège. Si un plan existant sans commande est régénéré, les sièges et leurs blocages manuels sont réinitialisés après confirmation. Le serveur refuse de régénérer tout plan lié à une commande, même annulée. Les places libres peuvent toujours être bloquées individuellement. Les capacités sont modifiables via les tarifs de l’événement avant numérotation (ou après retour au placement libre, si aucune commande n’existe).
6. Côté client, la catégorie sélectionnée affiche les rangées, la couleur et l’allée enregistrées. En placement automatique, priorité aux places contiguës sans traverser une allée ; si aucun groupe contigu ne suffit, le comportement existant (premières places disponibles) s’applique.

Les anciens plans restent lisibles sans régénération. Les réservations, identifiants des places des événements avec commandes, billets, QR et règles V38 sont conservés. Les plans privés avec tables ne sont pas modifiés. Pas de nouvelle dépendance ni de secret requis.

## Installation locale (Windows)
Sauvegarder le code V38 et la base de données. Extraire ce ZIP à la racine du projet contenant `package.json` et `backend/`, en fusionnant les dossiers. Utiliser une base de test séparée à jour jusqu’à V38. Depuis `backend/` :

```powershell
php artisan migrate:status
php artisan migrate --pretend --path=database/migrations/2026_12_29_000019_add_seating_studio_layout.php
php artisan migrate --path=database/migrations/2026_12_29_000019_add_seating_studio_layout.php
```

Migration additive : seule la colonne JSON nullable `events.seat_layout` est ajoutée. Aucune donnée existante n’est supprimée. Ne pas lancer `migrate:fresh` ni `rollback` sur la base réelle. Redémarrer Laravel avec la procédure habituelle, puis, depuis la racine Next.js :

```powershell
npm.cmd run typecheck
npm.cmd run dev
```

## Tests exécutés
- TypeScript : OK. ESLint : 0 erreur, 5 avertissements préexistants.
- Tests Node : 59/59 fichiers réussis, y compris géométrie du plan, ordre des zones, allée, limites, rendu SSR et contrats source.
- Build standalone Serv00 : OK ; `server.js` généré. Smoke HTTP : 20 routes FR/AR avec API locale de test (fictive).

## Recette avant production
Tester un nouvel événement à 2 tarifs indépendants, aperçu, couleurs, rangées et allée différentes ; enregistrer, recharger, vérifier le plan client ; réserver une place, vérifier que la structure se verrouille ; bloquer/libérer une place libre et vérifier qu'une place vendue ne peut pas être bloquée ; tester l'ancienne structure, le placement automatique et le rendu FR/AR sur PC/tablette/mobile. Vérifier qu’un collaborateur ne peut accéder qu’à ses événements.

Le test Laravel ajouté se lance sur une base de test isolée uniquement (PHP/Composer et dépendances installés) :
```sh
php artisan test --filter=SeatingV28Test
```
Les contrôles PHP réels et navigateur ne sont pas exécutables dans l’environnement utilisé pour préparer l’archive : PHP et Chromium fonctionnel indisponibles. Les tests Node comprennent des simulations et des vérifications du code, pas une validation de MySQL ou de Serv00.

## Serv00 (uniquement après validation locale et sauvegarde)
Installer backend/frontend ensemble pendant une fenêtre de maintenance. Sauvegarder MySQL, appliquer la migration ciblée ci-dessus sur la bonne base et vérifier le statut. Redémarrer le backend selon la procédure habituelle. Depuis le projet frontend :
```sh
npm run build:serv00
test -f .next/standalone/server.js || exit 1
mkdir -p .next/standalone/.next
cp -R public .next/standalone/
cp -R .next/static .next/standalone/.next/
devil www restart tixora.osm.serv00.net
```
Ne pas modifier .env, APP_KEY ni secrets. Si une erreur apparaît après utilisation, conserver les données et corriger ; ne pas supprimer la colonne ni régénérer un plan utilisé.
