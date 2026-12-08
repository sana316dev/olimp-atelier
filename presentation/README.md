# Présentation de l’application

Deux livrables, prêts à présenter à un client ou à intégrer à un portfolio.

| Fichier | Usage |
| --- | --- |
| `olimp-atelier-presentation.pdf` | Support 16:9, 19 pages : l'app, le chiffrage fourniture et main-d'œuvre, le plan lié au devis, la marge du chantier, les documents, les équipements de toiture (lignes de vie, fenêtres, sorties de toit), la proposition toiture-terrasse et ce qui a été livré le 7 décembre. |
| `olimp-atelier-dossier.pdf` | Dossier A4, 6 pages : usage, charte, documents, suivi toiture et équipements, accès privé et passage au pilote terrain. |
| `olimp-atelier-presentation.html` | Source du support, images dans `assets/`. |
| `olimp-atelier-dossier.html` | Source du dossier. |

## Régénérer les PDF

Les deux pages sont autonomes (aucune dépendance). Ouvrir le fichier HTML
dans un navigateur, puis « Imprimer » :

- support : format paysage personnalisé 1280 × 720 px, marges nulles,
  « graphiques d’arrière-plan » activé ;
- dossier : A4 portrait, marges par défaut du navigateur.

## Captures

Les images de `assets/` ont été prises sur la démo de l’application (les `photo-*` sont des photos de chantiers d'Olimp, les `doc-*` des pages des PDF de la démo)
(données fictives), en 1440 × 900 pour l’ordinateur et 390 × 844 pour le
téléphone. Pour les refaire : ouvrir la démo, se placer sur l’écran voulu,
puis capturer au format JPEG (qualité 82).

## Vidéo de démonstration

`demo/olimp-atelier-demo.mp4` : format 9:16 (1080 × 1920), filmée sur la vraie
démo (données fictives, photos de chantiers d'Olimp) : accueil, chantier, devis
chiffré, aperçu PDF, dossier de fin de travaux du particulier, suivi
professionnel avec la marge du chantier, la ligne de vie et les fenêtres de toit, la sortie de poêle
et son contrôle de débouché, puis le rapport pro qui en sort. Voix off :
`demo/script-voix.md`. Pour la refaire :
`npm run build:demo && presentation/demo/assembler.sh` (Chrome et ffmpeg
requis). Le relevé sur orthophoto IGN n'y figure pas : il demande l'accès au
service de l'IGN, à filmer depuis un poste connecté.
