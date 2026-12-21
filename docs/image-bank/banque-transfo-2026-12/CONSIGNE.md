# Consigne : publier les 24 visuels de transformation dans la galerie (PR en BROUILLON, ne pas fusionner)

Sources : ./sources/*.jpg (1080x1080, texte alternatif en EXIF 270). Modèle : docs/image-bank/banque-2026-12/fiches.json et son test.
Étapes :

1. public/images/<slug>.webp, .avif, -thumb.webp ; slugs « axion-ia-<message>-carre » (jamais de préfixe williams-jullin) ; aucune marque C2PA ; XMP via scripts/image-bank/ecrire-xmp.mts.
2. docs/image-bank/banque-transfo-2026-12/fiches.json ; faire lire ce lot par scripts/seed-images.cjs et le copier dans .github/workflows/image-bank-seed.yml ; test ; transcriptions.json ; classement.ts par familles : charges et coûts, marge et rentabilité, chiffre d'affaires et ventes, productivité, transformation.
3. Chaque page doit être UNIQUE et de forte valeur (Williams) : métier différent, exemple concret, comment nous le mettons en place (audit, formation, intégration, automatisation), 4 questions fréquentes propres, liens vers la page service et les images voisines, 300 mots au moins, respect des limites de longueur. Deux messages proches = deux angles réellement différents. Ajouter un test qui refuse deux descriptions ou FAQ trop semblables.
4. Interdits : aucun chiffre de résultat, témoignage ou client inventé ; ni garanti, gratuit, prix, €, %, Grenoble, « ! » ; « Axion-IA.com ». Ne pas écrire que le résultat est promis : expliquer le mécanisme.
5. Ne pas toucher au blog. pnpm lint et tests ciblés, puis PR en brouillon avec la liste des pages.
6. Voix (Williams) : ne jamais parler de Williams Jullin seul ; « Williams Jullin et ses collaborateurs » ou « nos équipes », ton sobre, sans prétention ni superlatif.
