# Brief de reprise : l'atelier d'Olimp'Toiture

Rédigé le 13 décembre 2026 pour Freebuff, qui reprend le développement de l'application.
À lire en entier avant la première modification. Le journal daté des livraisons est dans
`transmission/RELAIS-PRO.md` (section « Où reprendre ») : c'est là que tu notes à ton tour
ce que tu livres.

## 1. Le projet en trois phrases

L'atelier est l'application de chantier d'Olimpio De Azevedo, couvreur-zingueur à
Montbrison (Loire) : chantiers, clients, devis, factures, relances, rapports de fin de
travaux pour les particuliers, et suivi professionnel des bâtiments (plans annotés,
repères, photos, équipements, rapport PDF) pour les entreprises. Elle est conçue et
maintenue par KOZUKA (Sandy), qui la vend à Olimpio avec son site. Une démonstration
publique, avec des données fictives, sert à la présenter.

## 2. Où travailler (le plus important)

- **Dépôt : `sana316dev/olimp-atelier`, branche `main`.** Ce dépôt est **public**.
- **Jamais dans `sana316dev/olimp-toitures`.** C'est le dépôt du site. Ton commit du
  8 décembre (photos de la vue validée) y avait été poussé, sur les branches
  `codex/atelier-suivi-professionnel` et `exploration/atelier-pro` : il a été reporté ici
  (commit `11dd97a`) et ces branches ne doivent plus recevoir de travail sur l'atelier.
- **Mise en ligne : `git push origin main` puis `git push origin main:production`.**
  Le projet Vercel `olimp-atelier` suit la branche `production`. Les deux branches restent
  identiques. Pas de `vercel deploy` en ligne de commande : il envoie le code dans le mauvais
  projet (c'est ce qui a produit les deux déploiements en erreur sur le projet du site).
- **Adresses en ligne :**
  - atelier réel : `https://olimp-atelier.vercel.app/` (accès par invitation et clé
    d'accès) ;
  - démonstration : `https://olimp-atelier.vercel.app/demo/`.
- `vercel.json` construit les deux à chaque déploiement :
  `build:cloud`, puis `build:demo` copié dans `dist/demo`. **La démo et l'app réelle
  sortent du même code** : seules les données diffèrent.

## 3. Lancer, tester, construire

```sh
npm ci
npm test              # 100 tests, tous doivent passer
npm run build:demo    # démo autonome dans dist-demo/index.html
npm run build:cloud   # app hébergée dans dist/
```

Node 22 ou plus. Pour essayer la démo en local, servir `dist-demo/` avec un petit serveur
HTTP (par exemple `python3 -m http.server`) et ouvrir `http://localhost:<port>/`.
Le dossier `recette/` contient des parcours de recette (Python, Playwright).

## 4. Carte du code

| Fichier | Rôle |
|---|---|
| `src/app.jsx` | Coquille de l'app : navigation, pages, onglets d'un chantier, modales, encart « nouveautés » de la démo (`nouveautesDemo`) |
| `src/model.js` | Modèles vides (`jobBlank`, `quoteBlank`, `line`…) et **toutes les données de la démo** (fonction `demo()`) |
| `src/session.js`, `src/vault.js` | Coffre chiffré local (AES-GCM, phrase de passe), session de démo |
| `cloud/`, `api/` | Fonctions Vercel : accès nominatifs (WebAuthn), coffre chiffré dans Neon (Postgres, Francfort) |
| `src/dashboard.jsx` | Accueil |
| `src/pro-reports.jsx` | Suivi professionnel : liste des suivis, éditeur de visite (`EditVisit`), vues validées, rapports pro dans « Rapports et pièces » (`RapportsPro`) |
| `src/plan-editor.jsx` | Éditeur de plan : fond importé ou orthophoto IGN, repères (point, ligne, surface), échelle, équipements |
| `src/orthophoto.js`, `src/geo.js` | Mosaïque BD ORTHO de l'IGN (sans clé), géocodage Géoplateforme |
| `src/verrou.js` | Vues validées : version figée datée, la dernière part au client |
| `src/prix.js`, `src/marge-chantier.jsx` | Prix d'un ouvrage repéré (fourniture, main-d'œuvre, achat), marge du chantier |
| `src/equipements.js`, `src/equipements-ui.jsx` | Lignes de vie, fenêtres de toit, stores et volets, sorties de toit |
| `src/feuille-route.js` | Feuille de route imprimée pour l'équipe |
| `src/pro-report-file.js`, `src/document-files.js` | PDF : rapport pro, devis, factures, rapports de fin de travaux |
| `src/dictee.js`, `src/voice-command.jsx` | Dictée et commande vocale |
| `src/demo-ign.js` | Chantier de démo « Toit relevé sur la vue IGN », chargé à l'ouverture de la démo |
| `presentation/` | Support de présentation, dossier A4, vidéo de démo et son script de voix off |

## 5. Règles de travail (non négociables)

1. **Tout en français**, interface, messages de commit et documentation.
2. **Jamais de tiret cadratin** dans les textes produits (interface, PDF, docs).
3. **Dépôt public : aucun secret**, aucune donnée réelle. Pas de clé, pas de code
   d'invitation, pas d'empreinte, pas d'adresse ni de nom de client réel. Les données de
   démo restent fictives et marquées « exemple ».
4. **Ne touche pas aux accès ni à la base** : variables `OLIMP_ACCESS`,
   `OLIMP_ACCESS_KEY`, base Neon `olimp-atelier-db`. C'est Sandy qui les gère. Le coffre
   d'Olimpio est chiffré avec sa phrase : personne d'autre ne peut le lire, et c'est voulu.
5. **Toute nouvelle fonction doit se voir dans la démo.** Ajoute les données d'exemple
   dans `demo()` (`src/model.js`) et, si c'est une nouveauté à montrer, une ligne dans
   `nouveautesDemo` (`src/app.jsx`). Les chantiers de démo sont repérés par `demoKey`
   (`bellevue`, `pontet`, `ign`) : ne renomme pas ces clés.
6. **Un test pour chaque correction de bug**, dans `test/`. Vérifie qu'il échoue sans la
   correction.
7. **Vérifie dans un navigateur avant de pousser**, en largeur bureau (1440 px) et mobile
   (390 px), sur la démo construite. Ouvre au moins une fois le PDF concerné.
8. **Commits petits**, un sujet par commit, message en français qui dit ce que
   l'utilisateur gagne.
9. **Qualité premium** : Sandy vend un outil haut de gamme. Pas de fonction à moitié
   finie en ligne ; mieux vaut moins, mais abouti.

## 6. Ce qui est en ligne au 13 décembre

- Devis, factures, acomptes, avoirs, relances, signature sur place, réception avec
  réserves, rapports de fin de travaux avant/après, feuillet de recommandation et QR des
  avis Google.
- Suivi professionnel : plans étalonnés ou orthophoto IGN, repères, photos rattachées à un
  ouvrage, totaux de surfaces (projetée et développée selon la pente), export ZIP
  réimportable, météo de visite.
- Chiffrage en deux parts (fourniture et main-d'œuvre), prix d'achat, marge du chantier
  (jamais visible du client), plan lié au devis (survol d'une ligne : son repère s'allume).
- Équipements : lignes de vie, fenêtres de toit, stores et volets, sorties de toit (poêle,
  chaudière, cheminée, VMC, crosses).
- Vues validées : version figée et datée, la dernière part au client ; la vue figée montre
  ses photos et le repère de chacune (ton commit).
- Dictée sur le chantier, feuille de route imprimée.
- Démo : accueil avec huit nouveautés qui ouvrent l'exemple au bon endroit ; Entrepôt
  Bellevue chiffré avec vue validée ; toit relevé sur la vue IGN.

## 7. Pièges connus

- **`prix: null` dans une vue validée.** `validerVue` fige `prix: m.prix || null`. Toute
  fonction qui lit un prix doit accepter `null` (`prix = prix || {}`), sinon le rapport pro
  ne se génère plus. Corrigé le 13 décembre dans `src/prix.js`, test dans
  `test/verrou.test.mjs`.
- **Les erreurs de génération PDF sont avalées** par `src/pdf-preview.jsx`, qui affiche
  seulement « Aperçu indisponible sur cet appareil ». Pour déboguer, journalise l'erreur du
  `.catch` temporairement, puis retire le journal.
- **L'orthophoto IGN vient du réseau** (`data.geopf.fr`). Dans la démo, le chantier IGN
  n'apparaît que si l'image arrive ; sans réseau, l'encart propose « Nouveau suivi ».
- **Les dates de la démo suivent le jour** (`todayISO()`) : ne compare pas des dates en
  dur dans les tests de la démo.
- **Service worker** : il ne met en cache que la racine et les icônes, en réseau d'abord.
  La démo (`/demo/`) n'en a pas.
- **Les quantités décimales s'affichent avec un point** dans l'éditeur de devis
  (« 21.5 ml »). À passer au format français (virgule), sans toucher aux valeurs stockées.

## 8. Ce qui reste, par ordre de priorité

1. **Format français des quantités décimales** dans l'éditeur de devis et ses aperçus
   (voir pièges). Petit, visible, utile.
2. **Relecture de la démo comme Olimpio** : parcourir chaque ligne de l'encart
   « nouveautés » sur téléphone, noter ce qui accroche, corriger. Garder le ton : phrases
   courtes, mots du métier, pas de jargon informatique.
3. **README** : la partie « espace d'essai » est à retirer si Sandy confirme qu'elle a
   supprimé le projet `olimp-atelier-essai`. Demande-lui avant.
4. **Outil toiture-terrasse** : décrit dans `presentation/propositions-a-presenter.md`.
   **Ne rien développer** avant la réponse d'Olimpio à la question posée en tête du
   document (pose-t-il les membranes, ou seulement l'entretien et la recherche de fuite ?).
5. Hors de ton périmètre, à laisser à Sandy : invitation d'Olimpio, remise à zéro du
   coffre, choix d'un hébergement commercial (le plan Vercel actuel est réservé à un usage
   non commercial), validation des mentions de factures par son comptable, dépôt de la
   facture électronique sur une plateforme agréée (l'app ne prépare que le fichier).

## 9. Rendre compte

- Note datée en tête de « Où reprendre » dans `transmission/RELAIS-PRO.md` : ce qui a
  changé, où, et ce qui reste.
- À Sandy, en mots simples : ce qu'Olimpio verra de différent, où le voir dans la démo,
  et toute décision qui lui revient.
