# TIXORA V34.4 – correction ZIP HTTP 429
Mise à jour cumulative frontend V34.3 + correctif de limitation. Compatible avec backend V34.2. L'erreur "Trop de demandes" correspond au statut HTTP 429. La route PDF individuelle Laravel utilise déjà throttle:30,1. L'origine exacte de la réponse de production nécessite ses logs ; ils ne sont pas disponibles ici.

L'export conserve les PDF déjà obtenus en mémoire. Sur 429, il respecte Retry-After (secondes ou date), plus une seconde de marge ; sinon attend 65 secondes. Un compte à rebours est affiché. Il reprend le même PDF, ou la vérification finale, sans refaire les précédents. Maximum deux reprises par requête, pas de reprise sur 401/403/404/409/5xx. Si le serveur demande plus de 120 secondes, l'export s'arrête plutôt que de retenter trop tôt. Bouton Annuler export ZIP. Pas de ZIP incomplet. La sécurité et le rate limit restent intacts, aucune modification Laravel, aucun changement de QR ni données.

## Installation
Sauvegarder le frontend, copier les fichiers src/ aux emplacements correspondants. Aucun changement de .env, de base de données, de dépendances ou de serveur Laravel. Conserver les paramètres et le démarrage Passenger existants.
Sur copie de développement :
```sh
npm run typecheck
npx eslint src/lib/private-zip-retry.ts src/lib/ticket-pdf.ts src/lib/api.ts src/components/admin/private-events.tsx 'src/app/api/[...path]/route.ts'
node --test tests/private-zip-retry.test.mjs
npm run build:serv00
node tests/private-events-proxy.mjs
```
Le test proxy nécessite le renderer V34.2 existant. Après validation, reconstruire et redémarrer le frontend Serv00 selon votre procédure habituelle, par exemple (vérifier le vrai chemin) :
```sh
cd "$HOME/domains/tixora.osm.serv00.net/public_nodejs"
npm run build:serv00
test -f .next/standalone/server.js || exit 1
mkdir -p .next/standalone/.next
cp -R public .next/standalone/
cp -R .next/static .next/standalone/.next/
devil www restart tixora.osm.serv00.net
```
Aucune action ni déploiement automatique. En production, vérifier ZIP 1–19 sur événement de test, attendre le compte à rebours si 429 et vérifier les PDF séparés. Un blocage persistant après deux reprises doit être diagnostiqué avec les logs (référence de la réponse, sans données privées). En attendant cette mise à jour, laisser passer 65 secondes sans demande PDF avant de relancer manuellement le ZIP.

Vérifications locales : TypeScript OK ; ESLint ciblé OK ; build standalone OK ; 4 tests de reprise OK ; proxy simulé OK (429, Retry-After, référence, PDF, auth). Aucun test de production Serv00.
