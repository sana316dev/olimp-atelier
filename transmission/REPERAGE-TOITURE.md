# Repérage d'un toit et premier métré — pistes

## La démarche actuelle

Pour un nouveau chantier, Olimpio part de l'adresse, ouvre Google Maps, zoome
jusqu'à retrouver le bon toit, puis estime l'emprise à vue pour son premier
métré. C'est rapide, mais : pas de trace dans le dossier, un écart de surface
difficile à retrouver, deux personnes ne trouvent pas forcément le même
bâtiment, et les conditions Google interdisent de reproduire ces vues dans un
document commercial.

## Ce que l'application sait déjà faire

- `src/plan-editor.jsx` : importer une image, l'étalonner avec une distance
  connue, tracer des repères, des longueurs et des surfaces, avec la source et
  l'attribution du plan.
- `src/roof-measure.js` : passer d'une surface projetée à une surface de
  rampant selon la pente.
- Le suivi professionnel rattache déjà chaque intervention à un bâtiment et à
  une vue numérotée.

Autrement dit, **la mesure existe déjà**. Ce qui manque, c'est
l'approvisionnement de l'image : trouver le bon bâtiment sans passer par une
capture Google.

## Option A — Repérage sur orthophoto IGN, greffé sur l'éditeur existant (recommandée)

Parcours visé : adresse saisie → orthophoto centrée sur le bâtiment →
l'utilisateur désigne l'emprise → l'échelle est déjà connue → surface projetée,
puis surface de rampant → lignes de devis.

Briques à utiliser :

- **Géocodage** : `data.geopf.fr/geocodage/search?q=…` (IGN, gratuit).
- **Orthophoto** : WMTS `ORTHOIMAGERY.ORTHOPHOTOS`, 20 cm, sur
  `data.geopf.fr/wmts`. Licence Etalab 2.0 : réutilisation autorisée avec
  attribution, ce qui règle le problème des captures Google.
- **Cadastre** (facultatif) : `apicarto.ign.fr/api/cadastre/parcelle` pour
  retrouver la parcelle et confirmer qu'on est sur le bon bâtiment.
- **Altimétrie** : `data.geopf.fr/altimetrie` (RGE ALTI) — utile pour le
  terrain, pas pour la pente du toit.

À vérifier avant de coder : quotas et CORS des services, conditions
d'attribution exactes, résolution disponible à l'échelle de Montbrison, et
comportement hors ligne (mettre la dalle en cache avec le chantier).

Gain : plus de zapping dans Google Maps, une image légale et archivable, une
échelle juste, un métré reproductible d'une visite à l'autre. Effort estimé :
environ deux jours (recherche d'adresse, dallage WMTS, pré-remplissage de
l'éditeur). Limite : la pente n'est pas dans l'image.

## Option B — Pente lue au téléphone

La boussole et l'accéléromètre sont déjà mobilisés dans les outils de terrain.
Ajouter un inclinomètre (`beta`/`gamma` de `DeviceOrientationEvent`) donne la
pente d'un versant en quelques secondes ; la surface de rampant se déduit
ensuite de la surface projetée. Un quart de journée, à coupler avec l'option A.

## Option C — Le client fournit la vue

Déjà annoncé dans la section professionnelle du site : un plan ou une vue
aérienne dont le client maîtrise les droits. Zéro développement, mais dépend
du client. Complément utile, pas remplacement.

## Option D — Capture d'écran Google Maps

À écarter. Les conditions Google interdisent l'extraction et la réutilisation
des images ; un rapport commercial bâti dessus est fragile juridiquement. On
peut conserver le lien de localisation cliquable déjà présent dans l'onglet de
suivi, sans reproduire la vue.

## Ce qu'il ne faut pas promettre

- une précision inférieure à 5 % sans vérification sur site ;
- une pente déduite d'une photo ;
- une surface « fiscale » ou contractuelle ;
- le remplacement de la visite (support, équipements masqués, accès).

## Ordre de mise en œuvre proposé

1. Bouton « Repérer un bâtiment » dans le chantier : adresse → orthophoto IGN.
2. Dalle de deux ou trois tuiles autour du point, attribution affichée.
3. Tracé de l'emprise → surface projetée.
4. Inclinomètre → pente → surface de rampant.
5. « Reporter au devis » sur les lignes en m² déjà existantes.

## Questions pour Olimpio

- Quelles quantités passent réellement dans ses devis : mètres linéaires de
  gouttière, m² de rampant, nombre de descentes ?
- Accepte-t-il une pente lue au téléphone, ou préfère-t-il la saisir ?
- Ses clients professionnels fournissent-ils parfois un plan du bâtiment ?
