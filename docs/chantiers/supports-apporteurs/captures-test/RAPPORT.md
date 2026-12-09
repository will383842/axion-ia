# Mes supports — preuve d'affichage (2026-12-09)

Rendu statique de la vraie page (`supports/page.tsx`, interrupteur `APPORTEUR_SUPPORTS_FICHES_ENABLED` allumé, apporteur FICTIF, accès aux données simulé), CSS compilé depuis `globals.css`, Chromium à 320 et 1280 px. Aucune base, aucune production touchée. Polices : repli système (les vraies polices ne sont pas chargées).

## Vérifié

- 14 fichiers de tests existants (346 tests) : verts.
- Menu : 5 entrées à 1280 px (colonne) ; à 320 px, 4 onglets en bas + « Compte » en haut.
- Liste : 4 fiches validées livrées ; 13 cartes si toutes les fiches (S02 à S17) étaient validées ; recherche sans réponse OK.
- Aucun défilement horizontal, aucun élément qui déborde (320 et 1280).
- Titre 36 px (320) / 44 px (1280). Aucun « Grenoble », aucun « depuis 2023 », aucun « ! », jamais « Axion-IA » seul (page et 11 PDF).
- PDF S02 à S11 et S17 générés par la route du dépôt, texte propre. QR décodé (jsQR, 200 dpi) sur S02, S07, S08, S10 : `https://axion-ia.com/c/abcdefghjk`. S11 et S17 n'ont pas de QR par conception.

## Non vérifié

- Serveur Next réel, base, jeton signé réel, polices réelles, accueil « Que voulez-vous faire ? », PDF imprimeur (fond perdu), QR sur S03 à S06, S09.

## Défauts (texte sous 18 px, critère de la mission)

- `supports/../_vues/VueMesSupports.tsx:25` pastille « Pour vous seul » 16 px ; `:154` libellé « Chercher une fiche » 16 px.
- `_vues/VueSupports.tsx:186,191,195,205,238,249,264,265,276` : 16 px ; `:187,228,253` : 15 px.
- Aperçu de la carte de visite : textes de 7 à 13 px à 320 px (aperçu réduit d'une carte imprimée, probablement voulu).
- Seules 2 fiches du catalogue sont `valideeParWill: true` (`catalogue.ts:46,60`) : S02 à S17 restent masquées tant que Will ne les valide pas.

## Note de CI (PR de preuve)

Ouvrir la PR en brouillon puis la passer en « prête » dans la même minute lance deux runs sur le même commit : celui de l'ouverture rejoue `draft: true` et fait échouer les deux verdicts à l'étape « Refus en brouillon ». Un commit ultérieur relance un run propre.
