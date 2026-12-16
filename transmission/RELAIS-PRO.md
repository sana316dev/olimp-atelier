# Olimp’Toiture — suivi des sites professionnels

## Où reprendre

> **16 décembre 2026 : simplicité d'abord (retours de Sandy pour Olimpio).** Olimpio n'aime
> pas la technique : l'atelier doit l'accueillir et dire quoi faire. Livré :
> - accueil « Bonjour Olimpio » avec quatre gestes en grand (Nouveau chantier, Photos,
>   Faire un devis, Parler) ; la liste des nouveautés de la démo est repliée dans
>   « Découvrir l'exemple » ; présentation en trois écrans au premier lancement
>   (`src/bienvenue.jsx`), à revoir par « Comment ça marche ? » ;
> - téléphone : barre d'onglets en bas (Accueil, Chantiers, Clients, Devis, Plus) ;
> - le geste « retour » reste dans l'atelier (historique par page, chantier, onglet ;
>   une fenêtre ouverte se ferme d'abord) et, au retour de Google Maps ou d'une autre
>   app, l'atelier rouvre au même endroit (identifiants seulement, 6 h) ;
> - fiche chantier : nom, puis adresse, puis aussitôt « Voir le toit vu du ciel »
>   (`src/vue-aerienne.jsx`) : vue IGN à faire glisser et zoomer, « Capturer cette vue »
>   range la capture dans les photos du chantier ; aussi depuis l'onglet Photos ;
> - client : Professionnel (par défaut) ou Particulier en deux grandes cases, SIRET
>   facultatif ; dans la fiche chantier, seuls nom et téléphone, le reste sur demande ;
> - menus libres (`libre` sur `Field`) : « Autre, à écrire… » pour l'intervention et
>   les champs descriptifs des équipements ; `lib()` affiche le texte libre partout
>   (PDF compris). Restent fermés : ce qui pilote un calcul ou une règle (statut,
>   type de sortie de toit, système de ligne de vie, taille de fenêtre, TVA) ;
> - rapports : photos Avant et Après en deux colonnes, autant qu'on veut de chaque
>   côté, dans l'éditeur comme dans le PDF.

> **Reprise par Freebuff : lire d’abord `transmission/BRIEF-FREEBUFF.md`.**
> **8 décembre 2026.** L'application vit dans `sana316dev/olimp-atelier` (branches `main` et
> `production`, identiques). Six commits du 7 décembre avaient été faits par erreur sur
> `sana316dev/olimp-toitures`, branche `codex/atelier-suivi-professionnel` (fourniture et
> main-d'œuvre séparées, marge du chantier, plan lié au devis, dictée, vues validées
> figées, feuille de route, support de présentation) : ils sont reportés ici. Cette
> branche de `olimp-toitures` ne doit plus recevoir de travail sur l'atelier.
> La démo publique est servie par le même déploiement, à `/demo/`.
> L'écran de connexion de l'atelier hébergé propose un lien vers cette démo. Le support de
> présentation (20 pages, avec une page sur le site) est aussi publié sur le site, à
> `olimp-toitures.vercel.app/presentation/` (non indexé). La vidéo a sa voix off (Émilie,
> Fish Audio), script dans `presentation/demo/script-voix.md`. Le kit remis à Olimpio
> (fiche de connexion, dossier A4, présentation, vidéo, proposition commerciale) reste hors
> dépôt : il contient son nom et un prix.
> **13 décembre** : l'accueil de la démo liste huit nouveautés qui ouvrent l'exemple au bon
> endroit (`nouveautesDemo` dans `app.jsx`, chantiers repérés par `demoKey`). Entrepôt
> Bellevue a un devis chiffré (fourniture, main-d'œuvre, achats) et une vue validée avec
> photos liées. Le toit relevé sur la vue IGN (`src/demo-ign.js`) se charge à l'ouverture
> de la démo et n'apparaît que si l'orthophoto arrive. Bug corrigé : un repère sans prix
> dans une vue validée empêchait de générer le rapport pro (`prix: null`).
> **Reste avant la mise en service** : créer son invitation dans `OLIMP_ACCESS` puis
> redéployer, régler l'entreprise et le catalogue avec lui, faire valider factures et
> mentions par son comptable, choisir un hébergement commercial (Vercel Hobby est réservé à
> un usage non commercial).

Dépôt `sana316dev/olimp-toitures`. Le site en service est issu de `main`, l’atelier privé de `codex/atelier-olimpio` et la démonstration portfolio d’un export statique distinct. Les travaux présentés ici sont préparés sur `codex/site-toitures-professionnelles` (site, base `07b68a1`) et `codex/atelier-suivi-professionnel` (application, base `3cc8e2f`). Les deux branches peuvent être relues et intégrées indépendamment. Les données d’essai, de production et de portfolio sont distinctes.

## Lecture des deux photographies

La première porte « Suivi de chantier · Page 1/6 ». Seule la page de garde est disponible. La seconde photographie agrandit la carte de l’entreprise. La pagination ne révèle pas le contenu des pages suivantes. L’en-tête du rapport distingue le donneur d’ordre, le destinataire et le lieu des travaux. Trois vues aériennes du bâtiment localisent des interventions différentes. Les blocs précisent le bâtiment, l’adresse et la nature des travaux. Les opérations citées concernent les caniveaux, des éléments translucides, une étanchéité bitumineuse et une descente. Un avertissement est propre à ce dossier. Le rapport fourni contient les coordonnées d’un tiers. Utiliser uniquement des exemples fictifs en démonstration et conserver les originaux chez le client.

L’identité portée sur la carte est **OLIMP’TOITURE**, au singulier. Sa marque est un chevron orange suivi de trois pans gris inclinés, avec un nom clair sur fond sombre. Le redessin est une interprétation vectorielle de la photo, à comparer avec le fichier d’impression si Olimpio le retrouve. Conserver les domaines et les identifiants techniques actuels. Les coordonnées de la carte peuvent dater ; leur publication suppose une confirmation par Olimpio.

## Choix métier

Conserver le devis, la facture, la réception signée et le rapport avant/après des particuliers. Pour une entreprise, ajouter au chantier le donneur d’ordre, le contact, les bâtiments et les ouvrages repérés. Le livrable professionnel sert au responsable du site pour retrouver la zone concernée et le travail demandé. Un suivi opérationnel et la réception signée ont des usages différents. Prévoir des visites successives et des références stables d’un plan au devis. Utiliser les catégories urgence, diagnostic, réparation, entretien et amélioration pour organiser l’offre. Le cas client atteste certaines opérations, sans établir de contrat d’astreinte, de certification ou de délai d’intervention. [Services ATTILA](https://www.attila.fr/nos-services/)

## Opportunité de pré-métré

Commencer avec un plan ou une orthophoto dont le client maîtrise les droits. Étalonner avec une distance horizontale connue, puis pointer ouvrages, longueurs et polygones. Conserver l’origine du plan et distinguer surface projetée, surface de rampant et quantités vérifiées sur site. L’image seule ne permet pas de confirmer la pente, les dimensions intérieures d’un lanterneau, la résistance du support ou l’accès. Avant de chiffrer, vérifier les cotes, les équipements masqués et la faisabilité sur place. Un pilote peut comparer cinq dossiers déjà mesurés et chronométrer le gain entre repérage et préparation du devis.

Google Maps peut servir au repérage par lien externe. Avant toute reproduction de fonds cartographiques dans un rapport commercial, vérifier les conditions du fournisseur pour cet usage. Pour automatiser ultérieurement, étudier la Géoplateforme IGN, ses orthophotos, leur date d’acquisition, les conditions d’attribution et la résolution locale, puis dériver les longueurs dans un système métrique approprié. Le catalogue WMTS annonce la couche `ORTHOIMAGERY.ORTHOPHOTOS`. [Catalogue IGN](https://data.geopf.fr/wmts?SERVICE=WMTS&REQUEST=GetCapabilities) · [Conditions Google Maps](https://www.google.com/intl/fr/help/terms_maps/)

## À demander à Olimpio

- Si elles existent encore, récupérer les pages suivantes anonymisées et le master vectoriel du logo. Quels éléments reportent-ils après chaque visite, avec quel état et quelles photos ?
- Identifier la personne qui lit le document et distinguer site, interlocuteur, signataire et payeur. Le client veut-il recevoir un suivi de visite, un rapport final, ou les deux ?
- Demander quelle cote fiable est disponible pour étalonner une vue et quelles unités passent réellement dans ses devis (mètres linéaires, m², unités).
- Confirmer les prestations à présenter, l’ancienneté des coordonnées de la carte et les clauses qu’il souhaite soumettre à validation pour ses clients professionnels.
