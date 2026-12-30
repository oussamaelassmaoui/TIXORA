# TIXORA V41.1 — Notifications personnalisées et suppression

Mise à jour incrémentale **à installer sur V41**. Aucun package supplémentaire, aucun changement de clé VAPID, de configuration d'environnement, de QR, de billets, de commandes ni de paiements.

## Nouveautés
- Dans Mes billets > Centre de notifications : bouton Tout supprimer, confirmation explicite et poubelle par notification. Fonctionne également sur les notifications déjà lues. La suppression concerne toutes les pages du compte et est persistante entre appareils.
- Les notifications sont masquées par une date de suppression en base, pas effacées physiquement. Les marques de déduplication sont conservées afin qu'un rappel déjà supprimé ne soit pas recréé par le scheduler. Le compteur exclut les notifications masquées. Les notifications futures restent possibles. Les alertes déjà affichées dans le panneau Android/iOS ne sont pas retirées par ce bouton.
- Push : le service worker conserve uniquement la langue FR/AR choisie. Sur réception d'un signal VAPID existant, il demande le type de dernière notification non lue et admissible associée à l'appareil et à la session. Il affiche un message adapté (réservation, paiement, rappel, annulation, remboursement, etc.). Le transport actuel reste inchangé. Si plusieurs signaux se chevauchent, le type peut correspondre à la dernière activité admissible plutôt qu'au signal exact. En cas de réseau indisponible, de session expirée ou de réponse non valide, une alerte générique dans la langue choisie demeure. Aucun nom, montant, QR ou identifiant de réservation n'est affiché dans le push.
- En cas de suppression pendant qu'un push est déjà en transit, une alerte générique peut encore apparaître. La suppression ne désactive pas les futures alertes.

## Installation locale (Windows)
Sauvegarder frontend, backend et MySQL. Vérifier que la base de tests Laravel est SQLite en mémoire, jamais la production.
Extraire la mise à jour à la racine du frontend, fusionner les dossiers (backend inclus). Ne pas écraser les fichiers d'environnement. Vérifier que la migration V41 est déjà appliquée.
Depuis backend :
```powershell
php artisan migrate:status
php artisan migrate --path=database/migrations/2026_12_30_000021_add_dismissed_at_to_customer_notifications.php --pretend
php artisan test --filter=CustomerNotificationsTest
php artisan migrate --path=database/migrations/2026_12_30_000021_add_dismissed_at_to_customer_notifications.php
php artisan optimize:clear
```
Depuis le frontend :
```powershell
npm.cmd run typecheck
npm.cmd run lint
node --test tests/push-personalized-v411.test.mjs
npm.cmd run dev
```

## Serv00 — après recette locale et sauvegardes
Préparer un créneau de maintenance. Copier d'abord **uniquement la nouvelle migration** dans le backend existant V41 ; effectuer la migration avant de mettre en service le reste des fichiers V41.1.
Depuis le backend :
```sh
php artisan migrate:status
php artisan migrate --path=database/migrations/2026_12_30_000021_add_dismissed_at_to_customer_notifications.php --pretend
php artisan migrate --path=database/migrations/2026_12_30_000021_add_dismissed_at_to_customer_notifications.php --force
```
La migration ajoute une colonne nullable et un index à la table existante. Ne pas lancer migrate:fresh ni rollback de la migration. Après réussite, copier les autres fichiers backend puis :
```sh
php artisan optimize:clear
php artisan schedule:list
```
Conserver APP_DEBUG=false et la clé VAPID existante. Conserver le scheduler déjà fonctionnel.
Copier ensuite les fichiers frontend dans le projet existant. Depuis sa racine :
```sh
npm run build:serv00
test -f .next/standalone/server.js || exit 1
mkdir -p .next/standalone/.next
cp -R public .next/standalone/
cp -R .next/static .next/standalone/.next/
devil www restart tixora.osm.serv00.net
```
Ces chemins supposent la même configuration Passenger que V41. Ne pas redémarrer si le build échoue. Ne pas régénérer la clé push. Sur le téléphone, rouvrir le site une fois en ligne afin que le nouveau service worker puisse s'activer. Actualiser si nécessaire. La nouvelle notification doit être générée après l'activation.

## Recette manuelle (compte de test)
1. Ouvrir Mes billets > Centre de notifications. Supprimer une notification, actualiser et vérifier qu'elle reste masquée.
2. Cliquer Tout supprimer, annuler, vérifier que les notifications restent visibles. Confirmer ensuite. Vérifier le compteur à zéro, l'état vide puis la persistance après reconnexion et sur un autre appareil.
3. Vérifier que les réservations/billets restent présents, qu'un autre compte ne change pas et qu'une nouvelle notification apparaît normalement.
4. Vérifier les boutons sur mobile/desktop et en FR/AR. Générer une nouvelle activité sur une préproduction, fermer l'application, attendre le scheduler et vérifier la réception du push dans la langue choisie. Vérifier le clic et le fallback hors ligne/expiration.
5. Pour revenir à V41, restaurer les fichiers sauvegardés et reconstruire ; garder la colonne et l'index pour conserver les marqueurs de suppression. V41 ne tient pas compte des marqueurs et peut réafficher les notifications masquées.

## Résultats vérifiés dans l'environnement de développement
- Node.js 24.24.0 : typecheck réussi, lint réussi (0 erreur, 4 avertissements déjà présents), 63/63 fichiers de tests Node réussis.
- Build production Next.js standalone (`npm run build:serv00`) réussi.
- Smoke HTTP de la build standalone : 5 routes FR/AR/worker et 12 requêtes API privées contre une API simulée, réussi (authentification, CSRF, suppression individuelle/totale, aperçu push).
- Tests unitaires du service worker simulé réussis : FR/AR, fallback, clic, respect de la confidentialité.
- PHP n'est pas installé dans cet environnement. La migration MySQL, les tests Laravel ajoutés, la recette visuelle réelle et les notifications push réelles de cette version n'ont pas été exécutés. Effectuer la recette avant déploiement. Aucun déploiement effectué.
