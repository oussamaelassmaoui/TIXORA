# TIXORA V39.1 — Visual Seat Selection (Frontend)

Correctif incrémental à appliquer **sur V39** (frontend et backend V39 déjà installés). Aucun nouveau package, migration, secret ou fichier d'environnement. Aucun déploiement automatique.

## Nouveautés
- Dans l'étape Billets d'un événement en placement « Numéroté au choix », le plan complet affiche toutes les zones du serveur, dans l'ordre du plan d'administration : une scène, rangées, couleurs, allées et tarifs, entrée.
- Cliquer sur un siège disponible choisit sa catégorie. Pour une autre zone, la sélection précédente et le code promotionnel appliqué sont réinitialisés, et la quantité revient à 1 ; le siège cliqué est immédiatement sélectionné. Un seul tarif par commande, comme avant. En restant dans la même zone, choisir jusqu'à la quantité saisie, dans la limite existante de 5 billets par commande. Cliquer à nouveau sur un siège sélectionné ou son étiquette le retire.
- Actualisation des places toutes les 15 secondes et bouton Actualiser. Les sièges réservés, vendus et bloqués restent non sélectionnables. Le serveur Laravel continue à vérifier l'inventaire, la catégorie et les identifiants lors de la réservation.
- La fenêtre de réservation numérotée est élargie sur PC. Mode Ajuster, zoom +/−, un seul défilement horizontal partagé si la salle dépasse la largeur de l’écran, pas de défilement vertical imbriqué dans chaque zone. Au-delà de 12 rangées, navigation par pages dans chaque zone pour limiter le nombre de sièges rendus. Les zones restent visibles ensemble.
- Prix unitaire en MAD dans le plan ; les conversions indicatives et les montants/promotion du formulaire existant sont conservés.
- Pour un ancien plan sans configuration V39, le véritable ordre et les sièges existants sont conservés ; une couleur par défaut est déduite, sans créer d'allée fictive. Les événements à placement libre ou automatique conservent leur fonctionnement précédent.
- Pas de modification de l'API, de la base, des QR, des billets PDF, ni des règles de remboursement. Pas de mélange de tarifs au sein d'une commande (contrat API historique).

## Installation locale
1. Sauvegarder les fichiers V39. Extraire l'archive à la racine du projet (dossier contenant package.json), en fusionnant les dossiers.
2. Ne pas lancer de migration pour V39.1. Si V39 n'a pas été installé, l'installer d'abord selon son propre guide et sa migration additive.
3. Dans PowerShell, à la racine :
```powershell
npm.cmd run typecheck
npm.cmd run dev
```
4. Tester avec un événement de test en « Numéroté au choix », par exemple 30 VIP et 40 Standard, avec couleurs et allées distinctes enregistrées. Vérifier les deux zones, l'ordre des sièges, le zoom, la sélection de plusieurs places du même tarif, le changement de tarif par un clic sur un siège, le retrait d'une place, les promotions, PC/tablette/mobile en FR/AR. Vérifier qu'un siège réservé/vendu/bloqué est désactivé et qu'une place devenue indisponible est retirée après actualisation. Ne réaliser les réservations de recette que dans un environnement de test.

## Tests exécutés
- TypeScript : réussi.
- ESLint : 0 erreur, 5 avertissements préexistants.
- Node : 60/60 fichiers réussis (test V39.1 : ordre des zones, géométrie, état indisponible, compatibilité ancien plan, sélection isolée par catégorie, pagination 5000 sièges, SSR FR/AR et contrats source).
- Build production standalone Serv00 : réussi, server.js généré.
- HTTP : 20 routes FR/AR réussies avec API locale fictive.
- Les tests SSR ne remplacent pas une recette interactive : Chromium n'est pas installé dans cet environnement, donc pas de vérification visuelle ou de clics réels sur PC/tablette/mobile. La réservation sur Laravel/MySQL et le site de production ne sont pas testés ici.

## Serv00 (après sauvegarde et recette)
Le backend V39 reste inchangé. Depuis le dossier du frontend, avec l'environnement habituel :
```sh
npm run build:serv00
test -f .next/standalone/server.js || exit 1
mkdir -p .next/standalone/.next
cp -R public .next/standalone/
cp -R .next/static .next/standalone/.next/
devil www restart tixora.osm.serv00.net
```
Ne pas modifier les secrets ou la base de données. En cas de retour en arrière, restaurer uniquement les fichiers frontend V39 sauvegardés, sans rollback de la migration V39.
