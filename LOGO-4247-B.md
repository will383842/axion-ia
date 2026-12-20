# Suite de LOGO-4247 (PR #4247, branche claude/page-apporteur-claire) : adresse nouvelle pour que les moteurs renouvellent la vignette

Lis d'abord `verdict/logo-4247:RAPPORT.md` (travail déjà fait). Commence par `git fetch origin && git merge origin/main`.

1. Nouvelle adresse publique de la photo avec logo : ajoute un marqueur de version du logo dans le NOM du fichier servi (par exemple `<slug>-<collaboratrice|collaborateur>-axion-ia-<version>-l2-<largeur>.<webp|avif>`). Il est produit par `adressePhoto` (`src/lib/equipe/photo-adresse.ts`) et lu par `analyserNomPhoto`. Tout ce qui cite la photo utilise la nouvelle adresse : `<img>` du héros, `contentUrl`/`url` de l'ImageObject du JSON-LD, `<image:loc>` de `sitemaps/images-equipe.xml`, aperçus de « Ma page ».
2. L'ANCIENNE adresse (sans `-l2`) répond une redirection 301 vers la nouvelle, mêmes largeur et format, si la fiche est publiée. Sinon, elle répond comme aujourd'hui (404). Aucune boucle de redirection.
3. Nom de fichier et texte alternatif : ils citent déjà le prénom, le métier (collaboratrice/collaborateur), la ville et Axion-IA.com. Vérifie-le et garde-le par un test : un test sur l'alt du héros et un test sur le nom produit par `adressePhoto`.
4. Tests : la nouvelle adresse est servie (200, avec logo) ; l'ancienne donne 301 vers la nouvelle ; le JSON-LD et le sitemap citent la nouvelle.
5. Règles « Avant de pousser » de CONSIGNES.md. Rapport sur `verdict/logo-4247-b` (RAPPORT.md).
