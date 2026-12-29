# TIXORA V37.1 — Correctif réservation espèces

Correctif incrémental à installer sur V37, **frontend ET backend**. Aucune migration nouvelle, aucune dépendance nouvelle, aucun secret modifié et aucun déploiement effectué.

## Diagnostic et changements

- La route Laravel POST /orders utilisait `throttle:8,1`, tandis que le catalogue et les catégories étaient actualisés toutes les 15 secondes avec d'autres limites numériques. Cette configuration risque de mélanger les compteurs de requêtes publiques par domaine/IP. V37.1 isole la réservation dans un limiteur nommé `public-reservations`, toujours limité à **8 requêtes/minute par IP telle que vue par Laravel**. Les limites anti-abus ne sont pas désactivées. Référence : https://laravel.com/docs/12.x/routing#rate-limiting.
- Le proxy Next.js attend 30 secondes au lieu de 12 uniquement pour POST /orders. Erreurs 429 (avec Retry-After, même si la réponse n'est pas JSON), 500, 502, 503, 504 distinguées. Référence de diagnostic aléatoire et journal serveur sans nom, email ni identifiant de réservation; aucun détail SQL exposé.
- La clé de réservation aléatoire est conservée en mémoire de la page tant que la réponse n'est pas confirmée pour les mêmes données. Elle est retirée après réussite. Modifications des coordonnées, événement, choix de sièges, tarif/promotion ou quantité : nouvelle clé pour une nouvelle combinaison. Si les données reviennent à une combinaison dont l'issue est inconnue, sa clé d'origine est reprise. Le contrôleur Laravel existant et son index unique empêchent les doublons pour la même clé.
- Pas de renvoi automatique, ni de blocage permanent des réservations, ni de nouvelle authentification 2FA. Pendant un appel, le bouton affiche « Réservation en cours… » et la fenêtre ne peut pas être fermée par clic extérieur/Échap. Après réponse ou erreur, l'action est de nouveau disponible sous réserve des validations existantes. En cas de stock modifié ou épuisé, vérifier Mes billets au lieu de forcer une réservation. Le bouton ordinaire est conservé.
- La clé est en mémoire seulement, sans persistance locale de données personnelles : la fermer/recharger complètement la page efface les tentatives. Vérifier les commandes déjà enregistrées avant un nouvel essai après rechargement ou modification de la sélection. Ne jamais annuler automatiquement les anciennes commandes.
- Ce correctif élimine une cause plausible et améliore le traitement des échecs; aucun journal de production ni code HTTP de la capture initiale n'a été fourni. Il ne prouve donc pas la cause exacte du problème observé. Si Serv00 transmet une IP commune à Laravel, le quota restant peut être partagé entre visiteurs. Ne pas faire confiance sans validation à un header IP fourni par le client.

## Installation locale (Windows)

1. Sauvegarder les fichiers V37 et le backend. Extraire le ZIP à la racine du projet Next.js (celle du package.json et du dossier backend). Fusionner les dossiers `src`, `backend`, `tests`, ne pas supprimer leur contenu existant.
2. Dans le dossier backend, vérifier que la migration existante `2026_12_23_000010_add_security_controls` est déjà exécutée (elle crée reservation_key et reservation_fingerprint). V37.1 ne crée aucune colonne.

```powershell
cd backend
php artisan migrate:status
php artisan route:clear
php artisan config:clear
php artisan route:list --path=api/orders -v
```

La route POST api/orders doit afficher throttle:public-reservations. Si une migration est en attente, identifier la migration et sauvegarder la base avant de décider de l'appliquer. Ne pas utiliser migrate:fresh ni changer APP_KEY.

3. Redémarrer Laravel s'il tournait déjà et Next.js.

```powershell
cd ..
npm.cmd run typecheck
npm.cmd run dev
```

## Serv00 après essai local

Appliquer les deux dossiers aux répertoires réels du frontend et du backend (API séparée). Sur le backend, depuis le dossier contenant artisan, exécuter `php artisan route:clear`, `php artisan config:clear`, vérifier `php artisan route:list --path=api/orders -v`. Si la configuration de production recrée habituellement ses caches, suivre le processus de déploiement habituel. Sur le frontend, utiliser `npm run build:serv00`, puis copier assets et redémarrer Passenger comme indiqué dans INSTALLATION-V37.md. Ne pas modifier les secrets.

## Recette (base de test uniquement)

- Attendre plusieurs rafraîchissements du catalogue, puis créer une réservation d'essai. Vérifier Administration > Commandes : une seule commande. Répéter après un échec réseau, sans modifier les données et sans recharger la page. Vérifier la référence. Ne jamais tester avec des réservations réelles.
- Le test Laravel intégré vérifie que 24 GET catalogue/catégories n'épuisent pas le quota de POST, que le même identifiant ne crée qu'une commande et que la neuvième demande de réservation est bloquée. Exécuter seulement dans un environnement de test isolé (SQLite mémoire, phpunit.xml fourni) :
```sh
cd backend
php artisan test --filter=test_reservation_retry_does_not_allocate_twice
```
- Si 429 : conserver le délai Retry-After ; si 500/503/504 : envoyer les codes HTTP, la référence diagnostic et les logs Laravel expurgés de données personnelles. Ne pas recliquer en boucle.

## Tests exécutés

TypeScript, ESLint ciblé, build Next.js standalone, tests JS simulés et smoke HTTP locaux. PHP/Composer non disponibles dans l'environnement de préparation : le test Laravel ajouté n'a pas été exécuté. Aucun test avec des commandes réelles ni validation de production Serv00; validation à effectuer avant déploiement.
