# Atelier Olimp’Toitures

Application de chantier pour Olimpio De Azevedo. L’exemple de la maison des Tilleuls utilise un client, des prix et une intervention fictifs. Les deux photos illustrent un avant/après simulé.

## Ouvrir l’atelier professionnel

L’atelier professionnel et son espace d’essai utilisent la même application installable (`npm run build:cloud`), chacun avec sa propre base, son compteur de factures et ses clés d’accès. Le projet Vercel `olimp-atelier` suit la branche `production` de ce dépôt, à la racine. La branche `main` porte la version suivante (suivi professionnel) : elle est publiée en aperçu et passe en ligne quand on la fusionne dans `production`. Son PostgreSQL Neon et ses fonctions Vercel se trouvent à Francfort (`fra1`). La fonction utilise `POSTGRES_URL` ou `DATABASE_URL`.

1. À la première connexion, choisir **Ouvrir mon atelier privé → Première connexion avec mon invitation**. Saisir l’adresse invitée et son code personnel à usage unique, puis enregistrer une clé d’accès dans le gestionnaire de mots de passe de l’appareil. Chaque personne a sa propre invitation et sa propre clé. Le navigateur demande une validation par empreinte, visage ou code de l’appareil.
2. Choisir **Vérifier mon identité** puis saisir la phrase de passe du coffre commun. Le premier appareil crée le coffre si celui-ci est vide. Un nouvel appareil retrouve le coffre existant avec la même phrase et une clé d’accès disponible sur cet appareil ou via le téléphone. La première ouverture requiert Internet. Un appareil déjà utilisé peut ensuite déverrouiller sa copie locale pendant 48 heures après la dernière vérification en ligne, avec la clé d’accès et la phrase. La synchronisation et l’émission définitive des factures requièrent une session serveur active.
3. Dans **Réglages → Sauvegarde et appareils → Ma fiche de secours**, saisir la phrase actuelle et confirmer son identité pour télécharger sa fiche personnelle `.olimp-secours`. La conserver en lieu sûr, accessible depuis un autre appareil. Pour retrouver la phrase, se connecter en ligne, ouvrir **Phrase de passe oubliée**, sélectionner sa fiche et valider sa propre clé d’accès. Cette récupération nécessite une fiche créée avant l’oubli. Chacun prépare la sienne. L’export des dossiers chiffrés est une sauvegarde distincte.

### Administrer les deux accès hébergés

Dans **Vercel → Settings → Environment Variables → Production**, définir `OLIMP_ACCESS_KEY` comme secret permanent de 32 octets aléatoires encodé en base64url et `OLIMP_ACCESS` comme configuration JSON contenant `origin` (l’adresse HTTPS officielle exacte) et `members` (une ou deux entrées associant chaque adresse e-mail en minuscules à l’empreinte SHA-256 hexadécimale de son code d’invitation aléatoire de 32 octets encodé en base64url). Le serveur vérifie cette liste à chaque accès en ligne. Pour ouvrir la deuxième place, ajouter uniquement son adresse et l’empreinte d’un nouveau code, conserver les autres valeurs, redéployer puis remettre le code par un canal privé. Les invitations, clés d’accès et fiches sont propres à chaque environnement. La connexion Vercel ne requiert aucune clé de liaison partagée.

La fonction crée le schéma privé `olimp_private` lors de la première connexion autorisée. La phrase de passe et la clé de déchiffrement restent sur les appareils. La base conserve le coffre chiffré, découpé en fragments de 1 Mio, ainsi que sa version et le compteur de factures. La publication du coffre complet et l’attribution du numéro utilisent la même transaction. Un transfert interrompu conserve la version précédente. Les fragments abandonnés depuis plus de 24 heures sont supprimés au prochain transfert. Le coffre synchronisé accepte jusqu’à 128 Mio de texte chiffré encodé. L’export chiffré dans **Réglages** permet de conserver une copie indépendante de l’hébergement.

## La démonstration publique

Elle est publiée avec l’atelier, au même déploiement : https://olimp-atelier.vercel.app/demo/
(`vercel.json` enchaîne `build:cloud` puis `build:demo` et copie `dist-demo` dans `dist/demo`).
La démo et l’atelier réel sortent donc toujours du même code : mêmes fonctions, seules les
données diffèrent (fictives et en mémoire dans la démo). L’ancienne adresse
`olimp-atelier-demo.vercel.app` était un export manuel du 30 novembre : ne plus l’utiliser.

## Ouvrir la version locale livrée

L’archive contient l’application compilée, le serveur et les sources. Sur un ordinateur équipé de Node.js 22 ou ultérieur, ouvrir un terminal dans le dossier extrait et lancer la commande suivante. Le serveur local utilise les modules standard de Node. Pour une première création, configurer sa clé de liaison comme indiqué sous **Relier les appareils**.

```sh
node server.mjs
```

Ouvrir http://127.0.0.1:3210 dans le navigateur. Le téléphone peut accéder à une installation privée servie en HTTPS. Pour explorer les données fictives, exécuter séparément `npm ci` puis `npm run build:demo` et ouvrir `dist-demo/index.html`. Conserver la même adresse de l’application pour retrouver le stockage local.

## Essayer un chantier

1. Dans l’exemple, ouvrir **La maison des Tilleuls**. Sous **Rapports et pièces**, ouvrir **Fin de travaux**, compléter les observations et télécharger le PDF ou le ZIP. Le ZIP contient les originaux de chaque zone et les annexes. **Marquer comme remis** conserve les informations du chantier et ouvre la préparation d’une demande d’avis. Une correction peut prendre la forme d’une nouvelle version.
2. Sous **Devis et factures**, ouvrir le devis accepté. **Créer la facture** prépare une facture simple. **Facturer un acompte** prépare une facture d’acompte puis, après encaissement, une facture de solde qui reprend le montant et le numéro de l’acompte. Un avoir intégral peut être créé depuis la pièce émise.
3. Créer un autre chantier pour essayer le parcours complet. Dans le devis, **Dicter** accepte par exemple « huit mètres de gouttière zinc et deux descentes ». Relire les deux lignes puis préciser prix, TVA et conditions avant émission. Les modèles de devis personnels conservent leurs lignes, quantités, remises et notes.
4. Dans **Atelier privé**, créer une phrase de passe. L’espace professionnel démarre vide avec seize prestations et matériaux et quatre modèles de devis éditables à l’usage. Renseigner ses tarifs dans **Catalogue** et ses mentions dans **Réglages**. La démonstration reste en mémoire et se réinitialise au rechargement.

## Sur place et au bureau

Le coffre local utilise Dexie et IndexedDB. La phrase de passe dérive une clé AES-GCM 256 bits via PBKDF2-SHA-256, avec un sel aléatoire et 310 000 itérations. Le coffre se verrouille au rechargement, sur commande et après quinze minutes d’inactivité. Enregistrer les formulaires avant de quitter ou de verrouiller la session. Les photos restent associées à leur zone. L’export de sauvegarde comprend les modèles, le catalogue et les originaux. **Réglages** donne accès aux cinq derniers instantanés automatiques, espacés d’au moins une journée d’utilisation. Pour assurer la reprise après la perte d’un appareil, conserver une copie du fichier chiffré hors de l’appareil et sa phrase de passe séparément.

Après une première ouverture en HTTPS ou sur localhost, le service worker permet de recharger la version installée hors ligne. Une facture peut être préparée hors connexion. L’édition définitive utilise le compteur du service partagé.

La dictée utilise le moteur français du navigateur quand il est disponible. L’utilisateur active lui-même le micro et relit la transcription. Certains navigateurs transmettent l’audio au fournisseur de reconnaissance vocale. Le clavier et son micro système permettent aussi de remplir la zone de transcription. L’application ne conserve aucun enregistrement audio.

## Relier les appareils

Pour un hébergement local avec `server.mjs`, utiliser une seule instance du processus Node, un répertoire privé persistant et une origine HTTPS identique pour les deux appareils. Le serveur écoute par défaut sur l’interface de boucle locale, adaptée à un proxy TLS sur la même machine. La variable `OLIMP_DATA_DIR` choisit le dossier de stockage. Le serveur met à jour le fichier par renommage atomique. Un répertoire éphémère ou plusieurs processus indépendants ne conviennent pas au compteur. Conserver des sauvegardes serveur de ce répertoire.

Générer la clé de liaison une fois sur l’hôte privé puis la conserver dans le gestionnaire de secrets du service. Exemple sous un shell POSIX, pour une première configuration locale de recette.

```sh
node -e "console.log(require('node:crypto').randomBytes(32).toString('base64url'))"
OLIMP_SYNC_TOKEN='remplacer-par-la-cle-generee' OLIMP_DATA_DIR='./private-data' node server.mjs
```

Sur le premier appareil de cette version locale, entrer la clé lors de la création du coffre. **Réglages → Synchronisation privée** permet de la mettre à jour. Sur le second, ouvrir la même adresse, choisir **Atelier privé → Relier un deuxième appareil** et saisir la même phrase de passe et la clé. La clé de liaison est conservée chiffrée sur l’appareil et exclue des exports. **Oublier la liaison** l’efface localement. Changer la clé côté serveur révoque la liaison de tous les appareils. Le serveur transfère le coffre chiffré et conserve le compteur de pièces émises.

La synchronisation est disponible sur commande, au retour du réseau et après un enregistrement dans un espace relié. Les enregistrements indépendants fusionnent. Deux modifications concurrentes du même document déclenchent un conflit explicite. Les réglages permettent d’exporter la copie locale et de reprendre la version du serveur. La taille d’un fichier joint est limitée à 16 Mio. Le serveur limite le transfert du coffre complet à 128 Mio.

## Origine des composants

- **Voltis**, dépôt `sana316dev/voltis-devis-electricien`, version `01e00289d1c7e3f5598dfb8fe85695ff066d96b6`. Modèles et duplication des lignes, calculs, formatage, numérotation, PDF et génération XML CII dans `src/voltis`. Les modèles et l’export ont été adaptés à la couverture et à la zinguerie.
- **Kit Flash Chantier**, dépôt `sana316dev/kozuka`, branche `codex/kit-chantier-remise-simple`, version `44d1e3fe0e90bff83542038c8dbd7238e0792ccc`. Le moteur de mise en page de `remise-rapide.js` alimente le rapport multipage, les légendes et les diptyques par zone dans `src/kit/report.js`.
- Photos d’illustration et sceau issus des assets Olimp’Toitures. Les données de Berj’Elec et sa base Dexie Cloud restent dans leur propre environnement.

## Reconstruire et vérifier

```sh
npm ci
npm run build
npm test
```

Les tests Node contrôlent les calculs, les modèles métier, la conservation des pièces, la fusion et l’attribution concurrente des numéros. Le dossier `recette` contient les parcours Chromium de vérification complémentaire. Pour les rejouer, installer Python Playwright et Chromium puis exécuter les scripts d’après `recette/README.md`.

## Avant usage avec de vrais clients

Valider les tarifs, les adresses de facturation, les taux applicables et les mentions de devis, facture, acompte, solde et avoir avec Olimpio et son comptable. Le chiffrage applique un taux par document. L’export XML CII est un fichier de travail. Le transport sur une plateforme agréée et la conformité au profil électronique choisi restent à intégrer et à valider. La remise se fait par PDF ou ZIP. Les avis se préparent dans la messagerie avec le lien Google renseigné par Olimpio. L’envoi lui appartient.

## Aperçus et suivi client

L’accueil et le registre des documents donnent accès aux PDF. Le lecteur embarqué utilise PDF.js pour afficher les pages sur ordinateur et mobile. Les commandes de pagination, de zoom, d’impression et de téléchargement fonctionnent avec le document généré. Le partage utilise la feuille de partage du système sur les navigateurs compatibles.

Chaque devis regroupe main-d’œuvre, matériaux et frais annexes avec une icône, une teinte et un sous-total HT. Le RIB de l’entreprise se renseigne dans les réglages. Le brouillon permet de choisir les coordonnées de virement à inclure sur la pièce.

L’interface reprend le papier chaud, l’ardoise et la terre cuite du site Olimp’Toitures. Les reflets des panneaux varient légèrement sur ordinateur. Les cibles tactiles restent stables. L’atelier tient compte des préférences système de mouvement réduit, de transparence réduite et de contraste renforcé.

La rubrique **Relances** propose un premier suivi sept jours après l’envoi du devis et le lendemain de l’échéance d’une facture encore à encaisser. Le montant tient compte des paiements et des avoirs intégraux. Olimpio peut programmer une autre date, préparer un e-mail ou un SMS, ou consigner un appel. La confirmation d’un contact alimente l’historique et propose une nouvelle échéance à sept jours. Le logiciel de messagerie de l’artisan réalise l’envoi.

Dans **Fin de travaux → Avis et recommandations**, **Rapport et feuillet à imprimer** rassemble le rapport et une dernière page A4 avec carte de contact détachable. Le client peut scanner la carte pour enregistrer les coordonnées professionnelles. Dans **Réglages → Avis Google**, enregistrer le lien « Demander des avis » de la fiche Google. Le QR code affiché à côté se télécharge seul en PNG haute définition ou en SVG pour l’impression. Chaque nouvel export du feuillet, du rapport avec feuillet et du ZIP reprend le dernier lien enregistré, y compris après la remise du chantier. Le feuillet seul reste disponible dans l’aperçu et peut être joint au ZIP. Après remise, les demandes d’avis et de recommandation possèdent chacune leur message et leur historique.

## Photos et commande vocale

Depuis **Ajouter des photos**, choisir la photothèque ou l’appareil photo, puis le chantier. L’onglet **Photos** du chantier réunit les originaux. Dans une zone du rapport, **Choisir dans les photos du chantier** reprend les prises de vue existantes. Les photos sont comprises dans la sauvegarde chiffrée et la synchronisation.

Sur un appareil compatible avec la réception de fichiers par une PWA installée (notamment Chrome sous Android), le menu **Partager → Atelier Olimp → choisir le chantier** reçoit les photos même hors connexion après la première ouverture du coffre. Le service worker chiffre les images pour cet appareil avant leur classement. Les lots non classés expirent après 24 heures et sont purgés au prochain accès. Sur iPhone, utiliser **Ajouter des photos** depuis l’accueil ou le chantier. La disponibilité du menu de partage dépend du système. La version servie en HTTPS ou sur localhost active la réception système.

**Commande vocale** comprend plusieurs actions dans une phrase. Créer un client et son chantier, dicter un constat ou un rapport, préparer un devis avec quantités et prix HT, programmer une visite, lire le planning ou les relances, et préparer ou dater une relance sont pris en charge. Après activation du micro, l’atelier demande le chantier en cas d’ambiguïté et lit la proposition. Dire « valider », « corriger » ou « annuler ». Les modifications sont enregistrées ensemble après confirmation. Les commandes sont disponibles quand l’application est ouverte. Pour un trajet, activer et régler le micro à l’arrêt. La transcription dépend du navigateur, de la langue installée et parfois du réseau.

## Constater une fuite et chiffrer sur place

Dans **Chantiers → Photos**, ouvrir une photo puis toucher le point à signaler. Le clavier permet de placer le repère au centre, puis de le déplacer avec les flèches. Dicter ou saisir le constat, le relire puis l’enregistrer ou choisir **Préparer une ligne de devis**. Vérifier la prestation, la quantité, l’unité et le prix proposé par le catalogue. Choisir un brouillon du même chantier ou créer un devis. Le repère permet ensuite de retrouver le devis. La photo originale est conservée.

## Signer sur le téléphone

Sur un devis valide et complet, choisir **Faire signer le devis sur place**. Pour la réception, ouvrir **Fin de travaux**, renseigner les réserves éventuelles et choisir **Faire signer la réception sur place**. Le client peut relire le PDF, indiquer son nom, donner son accord puis tracer et confirmer sa signature. Pour la réception, deux cases indépendantes et décochées lui permettent d’autoriser la publication des photos sur le site internet et sur les réseaux sociaux. Il peut signer sans les cocher. Le document relu, le procès-verbal et le dossier conservent ses choix. L’atelier conserve le PDF signé, la version présentée en pièce jointe et son empreinte SHA-256. Le devis passe à l’état accepté. La réception et la remise du dossier peuvent être consignées séparément. Une nouvelle version doit être signée à nouveau.

Le tracé recueilli est une signature manuscrite sur écran. L’identité est déclarée et l’heure vient de l’appareil. Le procédé ne comprend ni contrôle d’identité par un tiers ni horodatage qualifié.

## Démonstration Vercel

Pour une présentation publique, construire avec `npm run build:demo` et publier uniquement le contenu de `dist-demo` dans un projet statique distinct. Les données fictives et les signatures de démonstration restent dans la mémoire de l’onglet. Un rechargement réinitialise l’exemple. Le projet de présentation utilise uniquement les fichiers statiques.

## Recette PostgreSQL

Avec une instance PostgreSQL locale réservée aux essais, définir `OLIMP_TEST_PG_ADMIN` pour un compte de recette autorisé à créer une base puis lancer `npm test`. Le scénario crée une base temporaire, teste une interruption, un transfert supérieur à 5 Mio et deux émissions simultanées, puis supprime sa base. Sans cette variable, seuls les tests indépendants de PostgreSQL s’exécutent.
