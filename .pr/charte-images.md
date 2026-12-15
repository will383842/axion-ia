## Charte images v3.4 + mode d'emploi

PR visée : base `chore/bilan-charte-v2` (branche de travail : `docs/charte-images-v2`).

### Changements

- `docs/charte/CHARTE-AXION-IA-COM.md` (v3.3 → 3.4, journal et version mis à jour) :
  - § 13.5 : format 1200 × 675, zone sûre 1200 × 630 ; aucun prix ni montant ; JPEG/PNG < 300 Ko ; métadonnées de crédit Axion-IA.com ; `ImageObject` et alt soigné ; mot « réseau » interdit dans les images.
  - § 10 : articles = illustration de rubrique, fin des photos Unsplash ; style unique des cartes (fond 14100e, trame de points, deux lueurs, deux étoiles à 4 branches, logo rectangle sur pilule blanche, titre Manrope 800 de 8 mots max avec un mot coloré souligné, côté droit en dégradé de la couleur du rôle).
- Nouveau `docs/images/MODE-EMPLOI-AJOUTER-IMAGE.md` : dépôt via image-bank (upload, texte alternatif, publication, rotation des photos du fondateur).

### Vérifications

Documentation seule : aucun code touché. Prettier passé sur les trois fichiers. `charte-axion-ia-com.html` (aperçus) non mis à jour : à faire si la direction veut une recette visible de la carte.
Le lockfile n'a pas été touché.
