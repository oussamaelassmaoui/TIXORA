<p align="center">
  <img src="public/branding/logo-navbar-dark.webp" alt="TIXORA" width="300">
</p>

<h1 align="center">TIXORA — Vos événements, en un clic</h1>

<p align="center">
  Plateforme de billetterie électronique et de gestion événementielle.<br>
  Une expérience pour les participants, les organisateurs et les équipes de contrôle.
</p>

<p align="center">
  <img src="public/branding/icon-192.png" alt="TIXORA" width="64">
  &nbsp;&nbsp;
  <img src="public/branding/pro-icon-192.png" alt="TIXORA PRO" width="64">
</p>

## Présentation

**TIXORA V33** réunit la découverte d'événements, la réservation de places, l'émission de billets électroniques et la gestion des opérations dans une même plateforme.

Deux interfaces sont disponibles : **TIXORA**, destinée aux participants, et **TIXORA PRO**, destinée aux équipes professionnelles. Elles utilisent la même API et la même base de données. Les deux disposent d'une configuration Progressive Web App (PWA) pour les navigateurs compatibles.

## Fonctionnalités

| Participants — TIXORA | Équipes — TIXORA PRO |
| --- | --- |
| Découverte, recherche et filtrage des événements | Dashboard, statistiques et gestion des événements |
| Catégories, tarifs et disponibilités des places | Gestion des capacités, tarifs et plans de salle |
| Réservation et choix de places selon l'événement | Suivi des commandes et confirmation des paiements en espèces |
| Espace Mes billets avec connexion par code e-mail | Billets PDF, envoi par e-mail et contrôle QR |
| Favoris, partage et ajout au calendrier | Codes promotionnels, annulations et remboursements |
| Affichage multidevise indicatif, prix de référence en MAD | Gestion des collaborateurs, commissions et profils organisateurs |
| Français, arabe RTL, traduction publique optionnelle | Permissions par rôle et journal d'audit |

Les opérations nécessitant des données à jour restent en ligne. Les PWA ne conservent pas les commandes, les billets, les QR ou les données privées dans leur cache hors connexion.

### Rôles

| Rôle | Accès |
| --- | --- |
| Administrateur | Administration et paramètres globaux selon les règles du backend |
| Gestionnaire | Gestion opérationnelle des événements et commandes selon ses permissions |
| Collaborateur / Organisateur | Gestion de ses propres événements, suivi financier et profil public |
| Contrôleur | Contrôle d'accès et historique des entrées autorisées |

Les autorisations sont vérifiées par Laravel ; le rôle n'est pas sélectionné par l'utilisateur lors de la connexion.

## Architecture technique

| Composant | Technologie |
| --- | --- |
| Frontend | Next.js 16.5.3, React 19, TypeScript, Tailwind CSS 4 |
| Backend | PHP 8.3+, Laravel 12, Laravel Sanctum |
| Base de données | MySQL |
| Billets et contrôle | PDF générés par Node.js, QR codes, lecture caméra |
| E-mails | SMTP et file d'attente Laravel |
| Applications | Manifestes PWA et service workers |
| Traduction facultative | Microsoft Azure Translator |

```text
Navigateur / application PWA
             │ HTTPS
             ▼
       Next.js frontend
             │ /api/* — proxy serveur
             ▼
         API Laravel
          │       │
          ▼       ▼
        MySQL   Worker e-mails / PDF
```

### Structure du dépôt

```text
TIXORA/
├── src/
│   ├── app/               # Routes publiques, PRO et API proxy
│   ├── components/        # Interfaces clients et équipe
│   └── lib/               # Services et utilitaires frontend
├── public/                # Images, logos, manifestes et workers PWA
├── backend/
│   ├── app/               # Contrôleurs, services, modèles et jobs
│   ├── database/          # Migrations et seeders
│   ├── routes/            # Routes API et commandes Artisan
│   └── resources/         # Catalogue de traduction
├── scripts/               # Rendu des PDF, utilitaires
├── tests/                 # Tests Node.js et HTTP
├── .env.example           # Exemple frontend sans secrets
├── package.json
└── README.md
```

## Installation locale

### Prérequis

- Git, Node.js 20.9 ou supérieur et npm.
- PHP 8.3 ou supérieur, Composer 2 et extensions PHP requises par Laravel, dont PDO MySQL, mbstring, OpenSSL, XML et fileinfo.
- MySQL et une base dédiée. SQLite et son extension PDO sont requis pour les tests PHP configurés en mémoire.
- Un serveur SMTP si l'on souhaite recevoir les codes de connexion client et les billets électroniques.

Les commandes ci-dessous sont conçues pour Windows PowerShell. Exécuter depuis la racine du dépôt, qui contient `package.json` et le dossier `backend`.

### 1. Installer les dépendances frontend

```powershell
npm ci
if (!(Test-Path .env.local)) { Copy-Item .env.example .env.local }
```

Le fichier `.env.local` doit contenir en local :

```dotenv
LARAVEL_API_URL=http://127.0.0.1:8000/api
EVENTORA_SECURE_COOKIE=false
```

Conserver les paramètres facultatifs de l'exemple. Ne pas définir d'origine de production différente de l'adresse utilisée pour le test local.

### 2. Préparer Laravel et MySQL

Créer une base dédiée via phpMyAdmin ou un client MySQL (nom proposé, à adapter si nécessaire) :

```sql
CREATE DATABASE eventora_db CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
```

Dans PowerShell :

```powershell
cd backend
if (!(Test-Path .env)) { Copy-Item .env.example .env }
composer install
```

Configurer les paramètres dans `backend/.env` avec les informations de votre serveur MySQL :

```dotenv
DB_CONNECTION=mysql
DB_HOST=127.0.0.1
DB_PORT=3306
DB_DATABASE=eventora_db
DB_USERNAME=VOTRE_UTILISATEUR_MYSQL
DB_PASSWORD=VOTRE_MOT_DE_PASSE_MYSQL
QUEUE_CONNECTION=database
DB_QUEUE_RETRY_AFTER=150
```

Pour une **nouvelle installation uniquement**, créer la clé d'application si elle est vide, appliquer les migrations et créer le premier administrateur :

```powershell
php artisan key:generate
php artisan migrate
php artisan eventora:admin
```

La commande `eventora:admin` demande un e-mail et un mot de passe de 12 caractères minimum. Aucun identifiant administrateur par défaut n'est fourni.

> Si une installation existe déjà, conserver sa clé APP_KEY et ses fichiers d'environnement. Sauvegarder la base avant toute migration. Ne jamais lancer `migrate:fresh` sur une base contenant des données utiles.

### 3. Démarrer les services

Ouvrir les terminaux suivants en parallèle :

**Terminal 1 — Laravel (dans backend)**

```powershell
php artisan serve --host=127.0.0.1 --port=8000
```

**Terminal 2 — Next.js (à la racine)**

```powershell
npm run dev
```

**Terminal 3 — Traitement des e-mails et billets (dans backend)**

```powershell
php artisan queue:work database --queue=tickets --tries=1 --timeout=75 -v
```

**Terminal 4 — Planificateur Laravel (dans backend)**

```powershell
php artisan schedule:work
```

Le planificateur vérifie notamment l'expiration des réservations de places numérotées. En production, utiliser un superviseur pour le worker et un planificateur correctement configuré.

### 4. Accéder aux interfaces

| Interface | URL locale |
| --- | --- |
| Site public — français | [http://127.0.0.1:3000/fr](http://127.0.0.1:3000/fr) |
| Site public — arabe | [http://127.0.0.1:3000/ar](http://127.0.0.1:3000/ar) |
| Mes billets | [http://127.0.0.1:3000/fr/account](http://127.0.0.1:3000/fr/account) |
| Organisateurs | [http://127.0.0.1:3000/fr/organisateurs](http://127.0.0.1:3000/fr/organisateurs) |
| TIXORA PRO — français | [http://127.0.0.1:3000/pro/fr](http://127.0.0.1:3000/pro/fr) |
| TIXORA PRO — arabe | [http://127.0.0.1:3000/pro/ar](http://127.0.0.1:3000/pro/ar) |
| Ancien accès équipe (conservé) | [http://127.0.0.1:3000/fr/admin](http://127.0.0.1:3000/fr/admin) |
| Vérification de l'API Laravel | [http://127.0.0.1:8000/api/health](http://127.0.0.1:8000/api/health) |

## E-mails et services facultatifs

### SMTP

Pour envoyer les billets et permettre la connexion client par code e-mail, remplacer les valeurs vides dans `backend/.env` par les paramètres du fournisseur SMTP autorisé :

```dotenv
MAIL_MAILER=smtp
MAIL_SCHEME=smtp
MAIL_HOST=VOTRE_SERVEUR_SMTP
MAIL_PORT=587
MAIL_USERNAME=VOTRE_IDENTIFIANT_SMTP
MAIL_PASSWORD=VOTRE_MOT_DE_PASSE_SMTP
MAIL_FROM_ADDRESS=VOTRE_ADRESSE_AUTORISEE
MAIL_FROM_NAME=TIXORA
EVENTORA_TICKET_AUTO_EMAIL=true
EVENTORA_NODE_BINARY=node
```

Le port et le schéma doivent correspondre au fournisseur. Node.js doit être accessible au processus Laravel pour le rendu PDF. Après modification de la configuration, redémarrer Laravel et le worker. Le mode `log` ne réalise pas une livraison SMTP.

### Traduction et devises

Le français et l'arabe sont disponibles nativement. Pour activer les traductions publiques supplémentaires, configurer `TIXORA_TRANSLATION_ENABLED`, `AZURE_TRANSLATOR_KEY`, `AZURE_TRANSLATOR_REGION` et les limites dans `backend/.env`. La traduction Azure reste optionnelle et soumise au quota du fournisseur.

La conversion des devises est indicative ; les commandes et remboursements restent calculés en MAD. IPinfo est facultatif pour la détection du pays ; son token reste côté serveur dans `.env.local`.

## Installer TIXORA et TIXORA PRO

Ouvrir l'interface souhaitée dans un navigateur compatible, puis utiliser « Installer l'application » ou l'option d'installation du navigateur. Sur iPhone/iPad, utiliser Safari et son menu de partage pour ajouter l'application à l'écran d'accueil.

Les identifiants, icônes et manifestes des deux PWA sont distincts. En mode installé, PRO démarre sur l'espace équipe. Sur le même domaine, certains navigateurs limitent la coexistence de deux applications dont les scopes se chevauchent : installer PRO avant l'application clients si nécessaire. Les permissions et le stockage navigateur peuvent être partagés sur une même origine. Voir [le guide V33](INSTALLATION-V33.md).

Pour un smartphone, utiliser le domaine HTTPS réellement hébergé ; l'adresse 127.0.0.1 ne désigne que l'appareil local. Une connexion Internet est nécessaire aux réservations et au contrôle QR.

## Vérification et tests

Depuis la racine :

```powershell
npm run build
node --test tests/*.test.mjs
node tests/pwa-v33-http.mjs
node tests/pwa-v32-http.mjs
node tests/branding-v29-http.mjs
```

Tests Laravel (dans `backend`, avec les dépendances PHP installées) :

```powershell
php artisan test
```

Dernière validation de la V33 lors de sa préparation : compilation Next.js réussie, **34 tests Node.js réussis**, vérifications HTTP V33/V32/branding réussies. Les rôles et le backend des vérifications HTTP ont été simulés. La validation finale sur une vraie base MySQL, la délivrabilité SMTP, la caméra physique et l'installation native des deux PWA sur les appareils cibles restent à réaliser avant lancement.

## Hébergement et sécurité

- Servir Next.js en production (build puis démarrage, ou plateforme compatible avec son serveur) et Laravel derrière un serveur PHP adapté. Ce projet n'est pas un site statique autonome : GitHub Pages ne suffit pas à faire fonctionner le backend, les réservations ou les comptes.
- Déployer en HTTPS, configurer le domaine réel dans `EVENTORA_PUBLIC_ORIGIN` et `TIXORA_SITE_URL` et activer `EVENTORA_SECURE_COOKIE=true` côté frontend. Configurer `APP_ENV=production`, `APP_DEBUG=false` et l'URL du backend côté Laravel.
- Garder l'API Laravel inaccessible directement au public lorsque l'architecture de déploiement le permet ; le frontend doit pouvoir joindre son URL serveur.
- Prévoir une base et un stockage persistants, un moteur Node accessible pour les PDF, un worker e-mails, le planificateur, des sauvegardes et une supervision.
- Utiliser des comptes distincts, limiter les accès, vérifier les permissions et effectuer des tests de concurrence des ventes, remboursements et contrôles avant mise en production.
- Ne jamais publier les fichiers `.env`, `.env.local`, clés API, tokens, identifiants SMTP, base de données, sauvegardes ou données personnelles. Les exemples d'environnement ne doivent contenir que des valeurs non secrètes.
- **Paiement en ligne non intégré dans cette version.** Le système actuel permet la réservation et la confirmation du paiement en espèces par une équipe autorisée ; aucun débit bancaire réel n'est simulé.
- Le contrôle QR hors connexion n'est pas disponible. Ne pas confondre le mode PWA avec une application native distribuée sur les stores.

## Documentation et évolution

- [V30 — Connexion client persistante](INSTALLATION-V30.md)
- [V31 — Espace organisateur public](INSTALLATION-V31.md)
- [V32 — Application TIXORA PWA](INSTALLATION-V32.md)
- [V33 — Application TIXORA PRO](INSTALLATION-V33.md)

### Références techniques

- [Documentation Next.js](https://nextjs.org/docs)
- [Documentation Laravel 12](https://laravel.com/docs/12.x)
- [Laravel Sanctum](https://laravel.com/docs/12.x/sanctum)
- [Plusieurs PWA sur un même domaine](https://web.dev/articles/building-multiple-pwas-on-the-same-domain)

---

<p align="center"><strong>TIXORA</strong> — Vos événements, en un clic.</p>
