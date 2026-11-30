# Parcours de recette

Ces scripts utilisent Python 3 avec le module `playwright` et un exécutable Chromium. Définir `CHROMIUM` si celui-ci est installé ailleurs que dans `/usr/bin/chromium`.

Après le build, lancer `python3 recette/chantier-prive.py`. Ce test démarre un serveur de recette temporaire sur le port 3212, crée ses données fictives et teste deux profils indépendants, le hors-ligne, le rapprochement des données et la restauration dans un troisième profil.

Pour l’acompte et l’avoir, démarrer `node server.mjs` dans un terminal puis lancer `python3 recette/acompte-solde.py` dans un autre. Ce scénario utilise le mode exemple. Les fichiers de contrôle sont écrits dans un dossier temporaire.

Avec le serveur local lancé sur le port 3210, exécuter aussi `python3 recette/documents-et-relances.py`. Ce parcours vérifie les PDF affichés et téléchargés avec pdftotext, les trois types de lignes, le RIB, les relances, la pagination, les annexes et les deux demandes après chantier.

Les scripts `photos-partage.py` et `commande-vocale.py` démarrent chacun un serveur temporaire. Le premier vérifie le vrai POST multipart de la cible de partage hors ligne et le classement après déverrouillage. Le second simule le navigateur vocal pour rejouer la clarification, la relecture, la validation et l’annulation.

Avec le serveur lancé, exécuter `python3 recette/interface.py` pour vérifier la stabilité des boutons, l’ouverture des aperçus, le mouvement réduit et l’absence de débordement horizontal à 320, 390 et 1440 pixels. Pour un serveur sur un autre port, renseigner `OLIMP_RECETTE_URL`.

Le scénario `feuillet-imprime.py` utilise PyMuPDF, Pillow et zxing-cpp en plus de Playwright. Il décode les QR de l’exemple sur le PDF A4 rendu en niveaux de gris. Il décode aussi les exports PNG et SVG du cadre Avis Google et vérifie le remplacement et la suppression du lien sur un chantier déjà remis, jusque dans le ZIP et l’impression groupée.

Le scénario `rapport-imprime.py` utilise Playwright et PyMuPDF pour vérifier une réception sur mobile, le PDF avant signature et la pagination des longues légendes et observations.

Après `npm run build:cloud`, exécuter `python3 recette/acces-personnels.py` en définissant `OLIMP_TEST_PG_ADMIN` vers un PostgreSQL local autorisant la création de bases temporaires. Chromium simule deux clés d’accès et trois appareils pour vérifier les invitations, les refus d’accès, le coffre partagé, la récupération après oubli et le déverrouillage hors ligne. Le script crée puis supprime sa propre base.
