# TIXORA V40 — Frontend Premium

Mise à jour incrémentale sur **V39.1**. Uniquement le frontend Next.js et ses tests. Pas de nouveau package, migration, modification des secrets ou du backend Laravel. Les billets, QR, commandes, règles de remboursement et identifiants existants sont conservés.

## Changements
- Accueil modernisé avec recherche, découverte par ville, suggestions basées sur les favoris et les événements disponibles, filtres date/prix maximum en MAD/gratuit/disponibilité, tri par date ou prix. Le tri initial du catalogue est conservé (ordre des derniers ajouts fourni par le serveur).
- Fiches événements enrichies à partir des données réelles : couverture, lieu, date, organisateur, tarifs, conditions d’annulation, partage, favoris, calendrier et réservation.
- Récapitulatif dynamique dans le formulaire de réservation : tarif, quantité, places sélectionnées, promotion et total. Les étapes et appels de réservation existants sont conservés.
- Plan de salle agrandi, navigation par zone et suggestion de sièges libres contigus dans la même zone (sans franchir une allée). Les contrôles sur le serveur restent les mêmes.
- Espace Mes billets : filtres, états, compte à rebours en jours pour les événements à venir et centre d’activité privé représentant les statuts actuels des commandes. Le bouton de consultation ne change pas les données serveur. Ce n’est pas un historique de notifications ni un système push.
- Mise en page responsive PC/tablette/mobile, FR/AR. La logique de traduction et de devise existante reste en place.

## Installer localement
1. Faire une sauvegarde de la V39.1.
2. Extraire l’archive à la racine de TIXORA (dossier contenant package.json), fusionner les dossiers, remplacer les fichiers correspondants.
3. Dans PowerShell :
```powershell
npm.cmd run typecheck
npm.cmd run lint
node --test tests/frontend-premium-v40.test.mjs
npm.cmd run dev
```
4. Ouvrir http://127.0.0.1:3000/fr et http://127.0.0.1:3000/ar.

## Recette manuelle avant publication
Utiliser un environnement de test, pas les réservations de production.
- Accueil : vérifier FR, AR, mobile, tablette, PC; recherche, tri, filtres, devise, favoris.
- Fiche événement : vérifier les informations réelles, liens, partage, calendrier, tarifs.
- Réservation : tester placement libre et choix numéroté, quantité, promotion, changement de zone, suggestion contiguë, actualisation des places, confirmation unique et réception du billet.
- Mes billets : connexion, affichage des statuts existants, filtres, PDF et QR, remboursement. Déconnexion puis connexion avec un autre compte : aucune commande du premier compte ne doit rester visible.
- Le centre d’activité affiche les états courants du compte, pas la livraison d’e-mails ni des notifications push.
- Vérifier que les interfaces d’administration et les événements privés restent inchangés.

## Serv00 (après recette et sauvegarde du frontend)
Dans le dossier frontend, conserver l’environnement habituel :
```sh
npm run build:serv00
test -f .next/standalone/server.js || exit 1
mkdir -p .next/standalone/.next
cp -R public .next/standalone/
cp -R .next/static .next/standalone/.next/
devil www restart tixora.osm.serv00.net
```
Ne pas lancer de migration pour V40. Retour arrière : restaurer les fichiers frontend V39.1 sauvegardés puis reconstruire.

## Résultats des vérifications locales
- TypeScript : réussi.
- ESLint : 0 erreur, 4 avertissements (images organisateurs et variable non utilisée dans un ancien test PDF).
- Suite Node : 61/61 tests réussis, y compris V40 (filtres, recommandations, sièges contigus, portefeuille, statuts, contrat du formulaire de réservation).
- Build production standalone Serv00 : réussi, fichier .next/standalone/server.js généré.
- Smoke HTTP : 20 routes FR/AR réussies avec une API locale de test.
- Pas de recette visuelle dans un navigateur réel ni de transaction sur Laravel/MySQL de production. Aucun déploiement effectué. La recette manuelle reste nécessaire.
