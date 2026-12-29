# TIXORA V37 — Professional Edition (mise à jour de V36)

Archive incrémentale, à appliquer sur **V36** avec son backend V35 et les mises à jour antérieures. Le ZIP contient uniquement les fichiers ajoutés ou modifiés, pas la base de données ni les paramètres secrets. Aucun changement de dépendances, de routes Laravel, de schéma SQL ou d'identifiants QR. Aucun déploiement réalisé.

## Contenu fonctionnel
1. Création / édition publique et privée : formulaires en trois étapes, navigation arrière, validation des champs et conservation des valeurs entre étapes. Duplication d'un événement en nouvelle fiche (date à saisir, tarifs publics avec nouveaux identifiants, statut public brouillon par défaut). La duplication ne copie pas les réservations, invitations, paiements, QR, plan de salle ni le fichier de couverture. Le créateur peut choisir ensuite de publier. Les options propres à la fiche privée (design, équipe, historique financier) ne sont pas clonées. La sauvegarde reste celle des API existantes.
2. Invités privés : filtres RSVP, compteurs (nombre d'invités, non nombre de personnes), recherche, sélection multi-invités, ZIP des invitations déjà émises par lots de 20, envoi groupé de 20 emails au plus, réutilisant l'API existante; pas de renvoi automatique en cas d'erreur, pas d'envoi aux adresses déjà en file, en cours ou marquées envoyées. Le contrôle de cohérence du ZIP et la reprise 429 V34.4 sont conservés. Les rappels individuels existants restent dans Gestion PRO.
3. PDF privé : aperçu de disposition adapté à l'orientation portrait/paysage, coordonnées modifiables, glisser-déposer existant, couleur, police, fond, format et aperçu PDF réellement généré après enregistrement. Pas de nouveau format de PDF ou de modification des QR. Les tailles de texte individuelles, couleurs individuelles et studio de billets publics ne sont pas ajoutés.
4. Plans : simulation des rangées du plan public avant génération (premières trois rangées, indicatif), nombre de rangées et taille finale; zones respectées. Le verrouillage du serveur si des commandes existent reste obligatoire. Plan privé : déplacements de tables par glisser-déposer ou X/Y, puis enregistrement explicite. Les contrôles serveur et l'affectation des invités existants restent présents.
5. Mes billets : filtres toutes dates / à venir / passés combinés avec les statuts existants, affichage QR plein écran sur téléphone. PDF, calendrier, session et contrôle de validité existants conservés.
6. Scanner public : recherche locale dans l'historique d'entrées déjà autorisé (nom, événement, opérateur), compteur filtré / total. Cela ne permet pas de chercher dans la liste complète des invités non entrés ; le scan privé et la validation serveur restent inchangés.
7. Paiement privé : aperçu de l'acompte minimum, reste avant émission, solde et progression. Les vrais paiements, reçus, devis, projets de factures et dépenses V35 restent utilisables. Un échéancier avec dates et lignes de devis personnalisées n'est pas ajouté.
8. Tableau de bord et rapports : filtrage du graphique de ventes nettes confirmées par 7, 14 ou 30 jours et événement, total de la période. Les métriques générales et répartition espèces/en ligne restent globales. Pas de nouveau rapport PDF filtré.
9. Équipe : tableau de lecture des droits par rôle reflétant les gates Laravel existants; l'autorisation effective dépend toujours du serveur et de l'affectation. Les droits personnalisables par compte ne sont pas ajoutés. Aucun élargissement des rôles.
10. Réservation publique depuis l'accueil : étapes coordonnées, billets/tarif/places/promo, récapitulatif avec prix réel en MAD, confirmation par API existante. La vérification serveur, le verrou de soumission et le mécanisme de remise en état après erreur demeurent inchangés. Pas de réintroduction de V19 (2FA, blocage de nouvelle réservation, « Réessayer la même réservation »). La fiche événement séparée garde son formulaire existant.

## Installation locale
1. Faire une copie de sauvegarde du dossier frontend V36, en conservant notamment .env.local et le backend existant.
2. Décompresser V37; copier les dossiers src/ et tests/ par-dessus les dossiers existants en gardant les mêmes chemins. Ne pas supprimer les fichiers V36 absents de cette archive. Copier aussi ce guide à la racine.
3. Depuis PowerShell à la racine du frontend :
```powershell
npm.cmd run typecheck
npm.cmd run dev
```
4. Lancer Laravel comme d'habitude. Aucun artisan migrate nécessaire pour V37. Ne pas exécuter migrate:fresh.

## Recette avant production
- Créer et modifier un événement dans les trois étapes (FR puis AR) avec couverture, tarifs, catégorie et statut; revenir en arrière et vérifier que les données restent présentes.
- Dupliquer un événement public et privé, confirmer qu'une nouvelle fiche est créée et que les anciennes commandes, QR et paiements demeurent inchangés.
- Événement privé : importer CSV, enregistrer le paiement réel, émettre les invitations, filtrer les RSVP, sélectionner et télécharger un ZIP de test. Vérifier chaque PDF et un envoi groupé vers des adresses de test uniquement.
- Modifier le design et l'orientation, enregistrer et ouvrir le PDF pour vérifier l'absence de chevauchement; scanner un QR de test.
- Simuler les rangées avant création, vérifier le refus d'un plan déjà verrouillé, déplacer une table privée et enregistrer puis actualiser.
- Vérifier la réservation depuis l'accueil, les quantités, promos, choix de siège, total et retour arrière; tester un événement complet et une réponse réseau interrompue.
- Vérifier Mes billets, QR sur écran mobile, scanner, paiements, graphiques et menu Équipe selon des comptes de test distincts. Tester Chrome/Edge, Safari/iOS, Android et PWA, à 320, 390, 768, 1024, 1440 px. Ne pas faire des tests destructifs sur les billets réels.

## Tests réellement exécutés
- npm run typecheck : OK.
- ESLint ciblé sur les 9 composants TSX modifiés : OK.
- npm run build:serv00 : OK, .next/standalone/server.js généré.
- node --test tests/*.test.mjs (tests historiques, avant ajout du nouveau fichier) : 55 réussis, 0 échec. Premier lancement : 5 tests historiques avaient un chargeur TS incomplet depuis l'import de private-zip-retry dans ticket-pdf. Leur chargeur a été réparé sans changer les assertions ni simuler ce module. Second lancement réussi.
- node --test tests/professional-v37.test.mjs : OK (rendu SSR FR/AR et contrats du code, pas interaction navigateur).
- python tests/responsive-browser.py --http : 20 routes FR/AR, API fixture locale : OK.
- node tests/private-events-proxy.mjs : OK (authentification, origine, chemins privés, multipart, paiement JSON, PDF, limites; API simulée).
- PHP/Laravel et serveur Serv00 de production : non testés (PHP absent de l'environnement). Pas de test visuel automatisé navigateur disponible, pas de validation réelle Android/iOS ou PWA, ni de test de bout en bout avec des vrais comptes ou emails. Les tests de contrat source ne prouvent pas l'autorisation serveur ou le comportement interactif. Recette manuelle obligatoire.

## Installation Serv00 après recette et sauvegarde
Depuis votre vrai dossier frontend (adapter le chemin à l'installation existante) :
```sh
cd "$HOME/domains/tixora.osm.serv00.net/public_nodejs"
npm run build:serv00
test -f .next/standalone/server.js || exit 1
mkdir -p .next/standalone/.next
cp -R public .next/standalone/
cp -R .next/static .next/standalone/.next/
devil www restart tixora.osm.serv00.net
```
Conserver le lancement Passenger et les secrets existants. Ne pas déployer avant la recette. Retour arrière : restaurer les fichiers frontend V36 sauvegardés, reconstruire, puis redémarrer Passenger. Le backend n'ayant pas changé, aucune migration de retour n'est nécessaire.

## Fichiers
Voir FICHIERS-V37.txt. Les 6 fichiers de tests historiques (5 tests et leur chargeur partagé) ne sont pas nécessaires au fonctionnement du site mais permettent de rejouer correctement la suite.
