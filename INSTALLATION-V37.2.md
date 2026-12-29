# TIXORA V37.2 — Lisibilité globale et tri des billets

Correctif incrémental à installer sur V37.1 (frontend ET backend). Sauvegarder les fichiers avant remplacement ; fusionner les dossiers sans supprimer les autres fichiers. Aucune migration, dépendance, modification des secrets, des QR codes, des réservations ou des données existantes. Aucun déploiement réalisé.

## Corrections
- Les règles V36 de retour à la ligne (`overflow-wrap:anywhere`) réduisaient la largeur intrinsèque des colonnes et autorisaient la coupure de mots tels que « Espèces », « Payé », « Remboursé » et « Utilisé ». Les six feuilles CSS du site ont été revues : public, compte client, fiche événement, organisateurs, PWA, administration/PRO. Retour à la ligne naturel, avec coupure de secours pour les chaînes exceptionnellement longues. Les identifiants et adresses e-mail conservent une gestion spécifique.
- Tous les tableaux admin utilisent une largeur minimale et leur conteneur à défilement horizontal. Commandes, billets et contrôle ont des largeurs adaptées. Les statuts, dates, moyens de paiement et libellés d'action restent sur une ligne ; les boutons Commandes/Billets sont groupés verticalement. Les codes complets sont conservés et peuvent occuper plusieurs lignes lisibles. Sur les petits écrans, il faut faire défiler le tableau horizontalement, plutôt que comprimer les colonnes. Les styles, couleurs et actions existants sont conservés.
- Administration > Billets : tri décroissant par date réelle de création du billet (`tickets.created_at`), puis par identifiant numérique en cas d'égalité. Le contrôleur conserve les restrictions existantes de visibilité. Compatibilité avec l'ancienne API qui renvoyait les tickets par ID croissant, sans date de création. Toujours uniquement les billets payés et non remboursés dans cette liste ; l'ordre du scanner est indépendant et utilise la date de contrôle.
- Aucun changement au mécanisme de réservation V37.1.

## Installation Windows
1. Après sauvegarde, extraire le ZIP à la racine du projet (celle du package.json et du dossier backend), fusionner src/, backend/ et tests/.
2. Redémarrer Laravel si nécessaire. Pas de nouvelle migration.
3. Depuis PowerShell à la racine du frontend :
```powershell
npm.cmd run typecheck
npm.cmd run dev
```
4. Dans le navigateur, actualiser avec Ctrl+F5. Pour une PWA déjà installée, fermer puis rouvrir l'application après mise à jour.

## Installation Serv00 après validation locale
Copier les fichiers backend dans le répertoire réel de Laravel, les fichiers src dans le frontend Next.js. Suivre le processus habituel de build standalone et de redémarrage Passenger (voir INSTALLATION-V37.md). Dans le dossier frontend, avec Node et l'environnement habituels :
```sh
npm run build:serv00
test -f .next/standalone/server.js || exit 1
mkdir -p .next/standalone/.next
cp -R public .next/standalone/
cp -R .next/static .next/standalone/.next/
devil www restart tixora.osm.serv00.net
```
Utiliser le chemin et démarrage Passenger déjà configurés. Si l'API PHP conserve du code ancien en cache OPcache, utiliser le mécanisme de redémarrage/rechargement PHP habituel de l'hébergement. Ne pas changer APP_KEY ni exécuter de migration destructive.

## Vérifications
- TypeScript : OK ; build standalone Next.js : OK (server.js généré).
- ESLint ciblé sur les fichiers TS/TSX et test JS modifiés : OK.
- Tests Node : 57/57 fichiers de test réussis, dont tri des billets, compatibilité API et contrats CSS.
- Smoke HTTP local : 20 routes FR/AR, données API de test, OK.
- Test visuel automatisé préparé pour 320, 390, 768, 1024, 1440 px en FR/AR (test de largeur du document, pages privées, tableaux, statuts/actions et tri). Non exécuté jusqu'au rendu : binaire Chromium absent. Exécuter `python tests/responsive-browser.py` après installation de Playwright/Chromium et le build.
- Test Laravel enrichi dans EventoraApiTest.php (ordre et date des billets). PHP non disponible ici, donc non exécuté. À exécuter uniquement sur une base de test isolée, avec la configuration phpunit.xml.
- Vérifier Commandes (paiement, statut, actions), Billets (deux émissions consécutives, la plus récente en haut), scanner (dernier contrôle en haut), puis les autres pages public/admin et PRO à différentes tailles en FR/AR. Vérifier aussi les textes très longs, l'absence de défilement global, l'accès à toutes les colonnes par défilement local et le comportement PWA.
- Le rendu réel sur Serv00 et sur appareils mobiles n'a pas été vérifié. Aucun déploiement.

## Retour arrière
Restaurer uniquement les fichiers de V37.1 sauvegardés, reconstruire le frontend et redémarrer les services concernés. Aucune migration de retour requise.
