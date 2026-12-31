# Contrôle des cinq PDF « imprimeur »

Fabriqués avec le code du dépôt (`rendreCartePdf(modele, "complet")` et `rendreFlyerPdf(…, "imprimeur")`), données fictives (Camille Exemple, 06 00 00 00 00, QR vers https://axion-ia.com/fr, e-mail fictif en `.invalid` sur la carte). Lecture faite directement dans les fichiers : `pdffonts`, `pdfinfo`, `qpdf` et `mutool` ne sont pas installés ici.

| Fichier               | Poids   | Pages | MediaBox (mm) | TrimBox (mm)  | Polices (type / incorporées)                                                                                           | Type 3 | Standard non incorporée | Chiffré | Version PDF |
| --------------------- | ------- | ----- | ------------- | ------------- | ---------------------------------------------------------------------------------------------------------------------- | ------ | ----------------------- | ------- | ----------- |
| 1-carte-de-visite.pdf | 86,5 Ko | 2     | 88,0 × 58,0   | 85,0 × 55,0   | 3 (Fraunces-Italic, Manrope-ExtraLight, Manrope-Bold) : sous-ensembles TrueType/CID, 3 `FontFile` : toutes incorporées | non    | non                     | non     | 1.3         |
| 2-depliant.pdf        | 1,92 Mo | 2     | 303,0 × 216,0 | 297,0 × 210,0 | 2 (Manrope-Bold, Manrope-ExtraLight) : 2 `FontFile` : toutes incorporées                                               | non    | non                     | non     | 1.3         |
| 3-journee-ia.pdf      | 1,51 Mo | 2     | 213,0 × 300,0 | 210,0 × 297,0 | 2 (Manrope-Bold, Manrope-ExtraLight) : toutes incorporées                                                              | non    | non                     | non     | 1.3         |
| 4-formations.pdf      | 1,68 Mo | 2     | 213,0 × 300,0 | 210,0 × 297,0 | idem                                                                                                                   | non    | non                     | non     | 1.3         |
| 5-automatisations.pdf | 1,46 Mo | 2     | 213,0 × 300,0 | 210,0 × 297,0 | idem                                                                                                                   | non    | non                     | non     | 1.3         |

## Ce qui est conforme

- 2 pages partout, aucun fichier chiffré, aucune police Type 3, aucune police standard (Helvetica, etc.) non incorporée : seules des polices CIDFontType2 en sous-ensemble sont présentes.
- Les MediaBox correspondent exactement aux formats attendus (88 × 58, 303 × 216, 213 × 300) : ce sont les formats **avec fond perdu**.

## Points à connaître / ce qui ne va pas

- **Version PDF 1.3** (pdfkit). Un imprimeur exigeant du PDF/X-1a ou du 1.4 minimum peut refuser ou convertir. Aucune déclaration PDF/X, aucun profil ICC / OutputIntent n'a été cherché ni garanti.
- **Colorimétrie non vérifiée** : le contrôle n'a pas examiné l'espace colorimétrique ; pdfkit produit du RVB par défaut, alors que l'impression attend souvent du CMJN. À confirmer.
- **TrimBox ≠ MediaBox** : l'écart est voulu (fond perdu de 3 mm sur la carte, 3 mm sur les flyers et le dépliant ; TrimBox 85 × 55, 297 × 210, 210 × 297). Si l'imprimeur attend 88 × 58 comme « format fini », c'est un malentendu de vocabulaire : le format fini est la TrimBox.
- Les `BleedBox` sont arrondies au millième de point (cohérent avec la MediaBox).
- Contrôle visuel du rendu (QR, débords, images) non effectué : seules les structures ont été lues. Les images des flyers pèsent 1,5 à 2 Mo par fichier, résolution non mesurée.
