# Impression des fiches chez Vistaprint : spécification (Opus, 09/12/2026) — FAIT FOI pour le gabarit PDF

Sources : vistaprint.fr/supports-marketing/flyers ; vistaprint.com/hub/prepress-checklist/ ; help-center 360051218811, 360060410751, 360059872572. Vistaprint France ne publie pas de gabarit chiffré A4/A5 : on retient la norme 3 mm de fond perdu (couvre le 1,5 mm publié pour l'A6) et 5 mm de zone de sécurité. Étape 0 (humaine, plus tard) : relever le gabarit dans le configurateur ; s'il diffère, ajuster seulement FP et SECU.

## Faits Vistaprint
Formats finis A5 148x210, A4 210x297 ; papiers mat/glacé 130-400 g ; recto/verso possible ; 25 exemplaires minimum ; PDF conseillé ; CMJN (Vistaprint convertit le RVB lui-même) ; 300 dpi ; fichiers jusqu'à 1 Go ; polices incorporées ; pas de PDF/X exigé ; QR à tester avant impression.

## Décisions pour le gabarit react-pdf (modèle : carte-visite-pdf.tsx)
1. Constantes FP = 3 mm (fond perdu), SECU = 5 mm. PAGE_A4 = 216x303 mm, PAGE_A5 = 154x216 mm ; bord = FP+SECU = 8 mm du bord de la page. Test : tailles exactes ; aucune position de texte/QR < bord.
2. Fonds, bandes, halos, arches vont jusqu'au bord de la page (fond perdu compris) ; contenu décalé de FP. Test : rendu PNG, aucun pixel blanc pur sur les 3 mm de bord.
3. Pied : texte à ≥ 5 mm du bord fini (hauteur 3 + 11 mm).
4. Mentions : ≥ 9 pt gras sur fond foncé, 8 pt seulement sur fond clair. Corps ≥ 10,5 pt. Corriger aussi les fontSize 7 de la carte (lignes ~167 et ~232) en 8. Test : aucune taille < 8.
5. Palette « impression » appliquée au seul PDF : #ff5a1f → #f05a28 ; #ff8a4c → #f58b4f ; #ffb000 → #fdb515 (à valider sur épreuve). Pas de texte blanc < 10 pt sur safran/corail.
6. QR : correction M, côté ≥ 22 mm, marge blanche ≥ 3,5 mm, modules #14100e sur blanc pur, vectoriel, jamais sur dégradé ; test de décodage du rendu (URL /c/<code>).
7. Supprimer dans le PDF : trame de points, ombres, opacités < 15 % sur du texte ; pas de cadre/liseré fin parallèle au bord ; pas de traits de coupe.
8. Une page par PDF ; deux sorties par fiche : « Imprimeur » (avec fond perdu) et « Bureau » (A4 exact sans fond perdu). Nom de fichier neutre avec le format : fiche-journee-ia-axion-ia-com-A4-imprimeur.pdf. Un format = un gabarit (un A4 commandé en A5 réduit le corps à 7,4 pt) : le guide et le nom disent le format.
9. CMJN/PDF/X : react-pdf ne sait pas ; on reste en RVB vectoriel. Ghostscript seulement si l'épreuve déçoit.

## Quoi imprimer
S10 Prochaine étape : A5 recto mat 170 g, 50 ex. S02 Services et S03 Journée IA : A4 recto mat 170 g, 25 ex. chacune. S05, S06, S07, S08, S09 : PDF par e-mail ou impression bureau (S08 en pro seulement pour un salon). S04 Loi IA : éteinte tant que non allumée. S11 et S17 : bureau seulement, jamais chez l'imprimeur. Pack de départ : S10 x50 + S02 x25 + S03 x25 ; une épreuve payée par Axion-IA.com avant d'ouvrir le guide aux apporteurs (reco : oui).

## Guide « Commander mes fiches » (texte espace apporteur, Vistaprint cité « par exemple », sans affiliation ni prix)
1. Dans « Mes supports », cliquez « Télécharger pour l'imprimeur » sur la fiche voulue.
2. Sur vistaprint.fr, ouvrez « Flyers et dépliants », choisissez le MÊME format que la fiche (A4 ou A5), non plié, vertical.
3. Papier mat 170 g, recto seulement.
4. « Importer votre création » : envoyez le PDF tel quel.
5. Dans l'aperçu : le fond touche la ligne extérieure, textes et QR restent dans la ligne de sécurité ; scannez le QR avec votre téléphone.
6. Commencez par 25 exemplaires (50 pour « Prochaine étape »), puis validez.

## Pièges
Prix figé sur S03 imprimée : garder « Tarif à jour : axion-ia.com/fr/journee-ia + date ». Rien n'est payé par Axion-IA.com (l'apporteur commande lui-même). Oranges plus ternes sur papier : l'épreuve tranche. QR stable à vie (/c/<code>).
