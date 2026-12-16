# Contrôle des PDF « imprimeur » pour Vistaprint France (16/12/2026)

Code : `origin/main` @ `9864cf29`. Personne **fictive** (Camille Test, Lyon, tél. `04 00 00 00 00`, `camille.test@exemple.test`, palette « collaboratrice », QR factice `axion-ia.com/c/abcdefghjk`), aucune photo. Rendu par un test Vitest jetable (non versionné) appelant `rendreCartePdf` et `rendreFichePdf(…, "imprimeur")`, les mêmes fonctions que les routes de l'espace apporteur. Aucun code produit modifié. Fichiers dans `.pr/vistaprint-pdfs/` (PDF + PNG 150 ppp de chaque page).

## Résultat en bref

| Contrôle | Carte 85×55 | Fiche A5 | Fiche A4 |
|---|---|---|---|
| Page (pdfinfo) | **88 × 58 mm** (249,45 × 164,41 pt), 1 page recto, 1 page verso, 2 pages « complet » | 154 × 216 mm (436,54 × 612,28 pt) | 216 × 303 mm (612,28 × 858,90 pt) |
| Fini attendu + fond perdu 3 mm | 91 × 61 mm | 154 × 216 mm | 216 × 303 mm |
| Conforme au fond perdu 3 mm ? | **NON : 1,5 mm par côté** | oui | oui |
| Polices (pdffonts) | Fraunces Italic, Manrope ExtraLight, Manrope Bold : toutes incorporées (emb = yes, sous-ensemble) | Manrope Bold/Medium, Fraunces Italic : incorporées | Manrope ExtraLight/Bold/Medium, Fraunces Italic : incorporées |
| Images (pdfimages) | aucune image raster | aucune | aucune |
| Résolution ≥ 250 ppp | sans objet : tout est vectoriel, QR compris (netteté illimitée) | idem | idem |
| Marge de sécurité ≥ 3 mm (texte → bord fini) | 3,8 mm mini (verso, bas) ; 4,5 mm ailleurs | 5,9 mm mini (bas) | 4,9 mm mini (bas) |
| TrimBox / BleedBox | absentes (= MediaBox) | idem | idem |

## Écart à corriger côté carte

La carte est produite à 88 × 58 mm, soit **1,5 mm de fond perdu par côté**, pas 3 mm. Le test du dépôt (`carte-visite-pdf.spec.tsx`) l'impose, et les fiches A4/A5 sont, elles, à 3 mm. Si Vistaprint France attend un fichier 91 × 61 mm (3 mm de fond perdu), le PDF actuel serait trop petit de 1,5 mm par côté : il faudrait l'agrandir (au risque d'un liseré blanc) ou le refaire. Les fonds (dégradé sombre au recto, crème au verso) sont à décaler de 1,5 mm de plus. À trancher par Will ; je n'ai rien modifié.

## Défauts visuels relevés (PNG regardés)

- **Fiche A4 « services »** : la pastille « Sans engagement » est **coupée par l'arche « IA »** (« Sans engagemer »). Défaut de mise en page, visible à l'impression.
- **Fiche A4** : la légende « Scannez pour me joindre » (rose) passe sur le cercle orange du pied : lisibilité moyenne.
- Fiche A5 « prochaine étape » et carte recto/verso : rien à signaler ; le QR est net et dans la zone de sécurité.

## Comparaison avec Vistaprint France : limites de la vérification

Je n'ai pas pu lire les gabarits officiels de vistaprint.fr : l'hôte n'est pas joignable depuis cette session (hors des domaines autorisés). Les valeurs ci-dessus viennent de recherches web (sources tierces et pages Vistaprint hors France) et sont **à confirmer sur le gabarit téléchargeable** du produit :
- formats finis : carte 85 × 55 mm, flyer A5 148 × 210 mm, affiche A4 210 × 297 mm ;
- fond perdu : 3 mm (0,125 po) de chaque côté, donc 91 × 61, 154 × 216 et 216 × 303 mm ;
- résolution : 300 ppp à 100 % de la taille finale (ici sans objet, tout est vectoriel) ;
- zone de sécurité : Vistaprint ne donne pas de chiffre dans les sources lues ; les guides courants disent 3 mm à 5 mm à l'intérieur de la coupe. Tout le texte respecte 3 mm ; **seule la fiche A5 (5,9 mm mini) tient aussi 5 mm ; la fiche A4 (4,93 mm, bas) et la carte (3,8 mm, verso, bas) ne la tiennent pas**.

## Notes de méthode

- Les marges sont mesurées sur les boîtes de texte (`pdftotext -bbox`) rapportées au bord fini (page − fond perdu). Les formes et le logo (vectoriels, hors texte) ont été vérifiés à l'œil sur les PNG : le logo et le QR de la carte sont à ≥ 4,5 mm du bord fini.
- « Affiche A4 » : l'espace apporteur propose l'affiche Journée IA (recto-verso, avec photo de la personne) ; elle n'était pas dans le périmètre demandé (fiche A4 standard `services` utilisée comme A4). La fiche A5 est `prochaine-etape`, la seule du catalogue en A5.
- Couleurs : les PDF sont en RVB (pas de profil CMYK, pas de PDF/X). Vistaprint convertit à l'import ; non vérifié.
