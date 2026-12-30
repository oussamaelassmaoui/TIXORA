# TIXORA V43–V50 — mise à jour progressive depuis V42

## Périmètre
Cette archive différentielle est à fusionner avec TIXORA V42. Elle contient les sources modifiées, pas un projet complet. Elle ne remplace ni le backend Laravel ni les migrations déjà appliquées. Aucune dépendance nouvelle, aucun secret, aucune modification de schéma ni de QR. Le design sombre/violet et les rôles existants sont conservés.

- V43 : étapes accessibles avec progression, coordonnées et places visibles dans la confirmation. La réservation utilise toujours le flux existant (mêmes validation serveur, clé de requête, règles de paiement et remboursement).
- V44 : recherche des commandes du compte par référence, titre, ville ou lieu en français/arabe, compatible avec les filtres existants. Le lien depuis une notification efface la recherche pour retrouver la réservation. Aucun identifiant de billet modifié.
- V45 : signal sonore opt-in pour les résultats serveur valide/déjà utilisé/invalide dans les deux interfaces de scan public. Le son est optionnel et est réinitialisé au remontage de l'écran. Le scan privé reste inchangé. L'historique du contrôleur couvre uniquement les entrées autorisées déjà chargées.
- V46 : comparaison des ventes nettes entre deux périodes égales, selon la date de paiement et les remboursements confirmés actuels ; export CSV de la période sélectionnée. Les données d'un collaborateur restent celles autorisées par l'API. Le rapport d'événements existant reste global à son périmètre.
- V47 : filtre de date (toutes/à venir/passées), compteur et jauges de remplissage dans Administration > Événements. Le tri par création récent et le verrouillage des plans existants sont conservés.
- V48 : synthèse CSV à partir des chiffres du rapport financier serveur, montants en MAD, cellules textuelles protégées contre les formules de tableur. Aucun flux bancaire nouveau et aucun changement des écritures.
- V49 : recherche par lieu, intervalle de dates facultatif, tri prix décroissant, nombre de résultats. Une date de début sans fin conserve l'ancien filtre exact ; une date de fin seule limite les événements à cette date.
- V50 : dans Administration > Sécurité et journal d'audit, test manuel de l'API de santé et compteurs des états de courriel sur les commandes chargées. Le test de santé n'est pas un test MySQL, cron ou SMTP. Le workflow GitHub qualité est indépendant du déploiement, ne publie rien. L'outil de sauvegarde existant est conservé (voir ci-dessous).

## Avant installation
1. Sauvegarder les fichiers de la version installée et la base réelle avec votre procédure habituelle. Garder les variables d'environnement, la configuration Passenger et les images. Ne pas utiliser migrate:fresh.
2. Comparer l'archive à votre copie V42. Fusionner les fichiers en conservant les correctifs locaux éventuels. Les fichiers sont relatifs à la racine frontend. Ne pas écraser une version plus récente sans comparaison.
3. Aucun changement de backend, aucune migration supplémentaire V50, aucun changement de clé VAPID, aucun redémarrage Laravel requis pour cette archive.

## Windows, test local
Depuis la racine TIXORA :
```powershell
npm.cmd run typecheck
npm.cmd run lint
node --test tests/pro-v50.test.mjs
npm.cmd run dev
```
Pour tester le build standalone sous PowerShell :
```powershell
$env:TIXORA_STANDALONE = "1"
npx.cmd next build --webpack
Remove-Item Env:TIXORA_STANDALONE
```

## Serv00 — seulement après recette et validation
Depuis la racine frontend existante, avec l'environnement Node et Passenger déjà configurés :
```sh
npm run typecheck
npm run lint
npm run build:serv00
test -f .next/standalone/server.js || exit 1
mkdir -p .next/standalone/.next
cp -R public .next/standalone/
cp -R .next/static .next/standalone/.next/
devil www restart tixora.osm.serv00.net
```
Ne redémarrer qu'après succès du build. Conserver votre entrée Passenger existante. Tester ensuite le site en production. En cas de problème, restaurer les fichiers V42 sauvegardés, refaire le build et redémarrer Passenger. Aucun rollback SQL V50 nécessaire. Ne pas effacer les tickets existants.

## Sauvegarde existante (facultatif)
Le dépôt contient déjà scripts/backup-db.mjs ; cet utilitaire n'a pas été modifié. Utiliser un fichier client MySQL privé (chmod 600), un dossier de sauvegarde hors web (chmod 700), les vrais chemins et le nom réel de la base, puis :
```sh
node scripts/backup-db.mjs /chemin/prive/client.cnf NOM_BASE /chemin/prive/backups
```
L'utilitaire n'assure pas la sauvegarde des fichiers image/PDF. Sauvegarder séparément le stockage Laravel et vérifier la restauration sur une base de test. Aucune sauvegarde de production n'a été exécutée par cette mise à jour.

## Recette manuelle sur une base de test
- PC, tablette et mobile 320/390/768/1024/1440 px, FR et AR : filtres, résumé, boutons, tableaux et absence de débordement.
- Réserver une place libre, un tarif complet, une place numérotée, un code promotionnel valide/invalide. Essayer réseau interrompu et double clic. Vérifier commande unique, confirmation paiement, PDF et notification.
- Dans Mes billets : filtre, recherche sans accents, référence, résultat vide, ouverture depuis notification, déconnexion, connexion d'un autre client.
- Scan avec son désactivé/activé, contrôle valide puis déjà utilisé et invalide ; un échec réseau ne doit pas donner de signal de validation. Tester caméra et son sur appareils réels.
- Administration : dates futures/passées, tri récent, occupation, comparaison sur périodes et CSV ; vérifier les limites réelles de visibilité d'un collaborateur/manager/scanner.
- Finance : export après confirmation d'un remboursement, taux non configuré et plafonds ; comparer au rapport et vérifier qu'aucune écriture n'a été créée.
- Vérifier la santé API puis couper le backend de test ; constater résultat différent. Les compteurs reflètent les commandes chargées, pas l'ensemble de la queue Laravel.
- Vérifier restauration, cron, worker, envoi SMTP et alertes push sur le serveur existant, sans régénérer VAPID.

## Résultats locaux constatés
- Node.js 24.24.0 / Linux ; Next.js 16.5.3.
- npm run typecheck : réussi.
- npm run lint : 0 erreur, 4 avertissements préexistants (3 images et 1 import inutilisé dans un test PDF).
- node --test tests/*.test.mjs : 65 tests réussis, 0 échec.
- npm run build:serv00 : réussi ; .next/standalone/server.js généré.
- Smoke HTTP sur serveur local : 20 routes FR/AR/PWA via API simulée ; 5 routes et 12 requêtes privées notifications sur le vrai standalone avec API simulée.
- PHP/Composer et binaire Chromium absents : pas de test Laravel/MySQL, d'interaction visuelle navigateur, de périphérique physique, de Serv00 production, ni de SMTP réel. Aucun déploiement, aucune modification de données.
- Le workflow GitHub qualité est préparé, mais n'a pas été exécuté sur GitHub.
- La maquette était une orientation : cette mise à jour améliore les interfaces existantes et n'est pas une reproduction pixel par pixel. Pas de supervision permanente ni d'automatisation de sauvegarde ; l'API de santé et les états chargés sont des indicateurs limités.

## Fichiers dans l'archive
- `INSTALLATION-V50.md`
- `.github/workflows/quality.yml`
- `src/app/globals.css`
- `src/components/admin/dashboard.tsx`
- `src/components/admin/finance-panel.tsx`
- `src/components/admin/operations-panel.tsx`
- `src/components/admin/scanner-workspace.tsx`
- `src/components/customer-account.tsx`
- `src/components/home.tsx`
- `src/components/step-form.tsx`
- `src/lib/customer.ts`
- `src/lib/discovery.ts`
- `src/lib/pro-report.ts`
- `src/lib/scan-feedback.ts`
- `tests/finance-v27.test.mjs`
- `tests/pro-v50.test.mjs`
