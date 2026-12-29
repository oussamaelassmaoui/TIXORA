# TIXORA V34.3 — Invitations privées ZIP
Patch frontend incrémental pour **V34.2 déjà installée**. Conserve les PDF individuels, PDF groupés, emails, QR, archives et toutes les protections existantes.

Dans Administration → Événements privés → événement → Invités :
1. Atteindre le seuil de paiement et émettre les invitations.
2. Cliquer ZIP 1–19 (exemple pour 19 invitations).
3. Attendre la progression et extraire le fichier ZIP : un PDF par invitation émise non révoquée, nommé avec un numéro et le nom de l'invité. Une invitation de plusieurs personnes reste un seul PDF, avec le QR et la quantité d'origine.
4. Envoyer le PDF voulu à son invité. Ne pas envoyer le ZIP entier aux invités, il contient leurs données personnelles.

Lots de 20 invitations maximum par ZIP, limite 64 Mio côté navigateur. Les événements plus grands ont plusieurs boutons ZIP. Les noms homonymes sont distingués par le numéro. Les PDF sont téléchargés séquentiellement via leurs routes authentifiées existantes ; une erreur annule le lot sans produire de ZIP incomplet. Un changement détecté de statut/liste pendant la génération demande de recommencer. En cas de limitation HTTP 429 (route PDF 30 requêtes/minute), attendre avant de relancer le lot. Les archives des événements clôturés suivent la logique V34.2 (sans QR). Le fichier ZIP est assemblé dans le navigateur ; aucune extension PHP zip, dépendance nouvelle, migration, modification des secrets ou écriture de fichier sur Serv00.

## Installation
Sauvegarder les fichiers source existants puis copier src/ dans le projet frontend V34.2. Les tests sont facultatifs pour le déploiement. Aucun fichier backend à copier.
Sur la machine de développement :
```sh
npm run typecheck
npx eslint src/components/admin/private-events.tsx src/lib/private-invitation-zip.ts
node --test tests/private-invitation-zip.test.mjs
npm run build:serv00
```
Le test nécessite Node 24 et Python 3 ainsi que le renderer V34.2 déjà présent. Déployer le standalone selon votre méthode Serv00 existante, notamment copier public/ et .next/static/ dans .next/standalone/. Exemple si le chemin est le vôtre :
```sh
cd "$HOME/domains/tixora.osm.serv00.net/public_nodejs"
npm run build:serv00
test -f .next/standalone/server.js || exit 1
mkdir -p .next/standalone/.next
cp -R public .next/standalone/
cp -R .next/static .next/standalone/.next/
devil www restart tixora.osm.serv00.net
```
Conserver le démarrage Passenger existant. Ne pas transférer des modules natifs incompatibles avec FreeBSD.

## Vérification locale
TypeScript, lint ciblé et build standalone Next.js testés sur copie Linux. Deux tests ZIP vérifient un vrai lot de 19 PDF séparés, noms UTF-8, CRC, exactitude des octets, absence de collisions et rejet des noms dangereux. Pas de test navigateur Serv00 ni de production effectué. Tester sur votre installation V34.2, attendre le téléchargement complet puis ouvrir le ZIP et vérifier les PDF et QR avant envoi.
