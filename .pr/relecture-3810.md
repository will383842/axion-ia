# Relecture PR 3810 : affiche A4 de la Journée IA (branche `fix/affiche-journee-ia-cgv`)

- Relu le 16/12/2026, commit `b215ec4f` (un seul commit sur `origin/main`).
- Audit d'origine : `origin/verdict/audit-final:.pr/audit-final.md`, section 2 (NO-GO).
- Le code de la PR n'a pas été modifié.

## Verdict : **À CORRIGER**

Le fond est bon : les quatre écarts bloquants de l'audit sont corrigés, et les chiffres du PDF correspondent aux CGV et à `pricing.ts`.

Mais deux points restent à corriger avant l'allumage :

1. **Chevauchement créé par la PR dans le héros du recto.** Le paragraphe « … Votre rapport chiffre les gains trouvés chez vous. » touche maintenant l'étiquette « au moins » de la mini-jauge.
2. **Un prix sans sa zone.** « Vous payez 1 490 € HT une fois » ne dit pas « métropole ».

Les deux corrections sont petites (voir la fin).

## Méthode

- Lecture de `git diff origin/main...HEAD` (6 fichiers, +215 / −83).
- Rendu réel avec `rendreAfficheJourneeIaPdf` :
  - palettes « elle », « lui » et neutre ;
  - sorties « bureau » et « imprimeur » ;
  - données de test : un prénom et un nom longs (« Marie-Josephine DELACROIX-BERTRAND »).
- Lecture des deux pages :
  - en image, à 110 et 300 ppp ;
  - en texte, avec `pdftotext -layout` et `-bbox`.
- Même rendu fait sur `origin/main` pour comparer.
- QR décodé avec jsQR à 300, 110 et 72 ppp.
- Tests : `vitest run src/features/apporteurs-reseau/supports src/content/__tests__` et la route PDF. Prettier et ESLint sur les 6 fichiers.

## 1. Écarts de l'audit : état

| Écart de l'audit | État dans le PDF rendu | Preuve |
| --- | --- | --- |
| 1. Outre-mer et étranger annoncés à 1 490 € HT | **Corrigé.** En-tête : « 1 490 € HT en France métropolitaine, 1 690 € HT outre-mer et hors de France ». Mention du verso : « Prix de la journée (CGV art. 47.5) … ; le prix applicable figure au devis ». Plus d'« outre-mer compris ». | `affiche-journee-ia.ts:73-74,173` ; CGV `legal.ts:476` (47.5) ; `pricing.ts:474,487` |
| 2. « GRATUIT 1 AN » / « 12 mois inclus » (Bras droit IA) | **Corrigé.** Pastille « Dès que vous êtes client », « mis à votre disposition », « plus de productivité, plus de rentabilité » : c'est la formule de `bras-droit-ia.ts` (`BRAS_DROIT_IA.ligne`). Ni durée, ni « gratuit », ni « offert » dans le texte extrait du PDF. | `affiche-journee-ia.ts:104-105,238` |
| 3. Déduction sans ses conditions de la CGV 47.7 | **Corrigé.** Mention `**` présente au recto et au verso. Elle reprend : recommandée dans le rapport, signé sous 60 jours, au moins 5 000 € HT, hors abonnements, hébergement et maintenance, une seule fois, jamais si la journée est remboursée. Plus aucun « vos 1 490 € HT sont déduits » : le texte dit « le prix de la journée est déduit ». | `journee-ia-commun.ts:164` ; `affiche-journee-ia.ts:146-150,175,277-282,300` |
| 4. « Votre kit conformité IA, offert » | **Retiré** (recto et verso). La carte est remplacée par « Une attestation pour chacun », que la CGV 49 porte (« Une attestation mentionnant les objectifs, la nature et la durée de l'action… », `legal.ts:494`). | `affiche-journee-ia.ts:153` ; `affiche-journee-ia-pdf.tsx:1346` |
| QR vers `/fr/equipe/<slug>` | **Corrigé.** Le QR mène au lien court `/c/<code>`, qui renvoie en 302 vers la page de la personne ou vers l'accueil, jamais en 404 (`src/app/c/[[...code]]/route.ts`). Décodé : `https://axion-ia.com/c/AB12CD`, version 3, à 300, 110 et 72 ppp. | `affiche-journee-ia-donnees.ts:59-68` |
| Marge blanche du QR (3,5 modules) | **Corrigé** : 4 modules (`MARGE_QR_MODULES`). | `affiche-journee-ia-pdf.tsx:198-205` |
| « Plus de 6 fois le prix » | **Retiré.** Remplacé par « Chiffrés dans votre rapport. » | `affiche-journee-ia.ts:88-91` |
| « Rien qu'en prenant la journée, vous gagnez : » écrit en dur | **Corrigé.** Le texte vient maintenant de `TITRE_PILE`, et les tests de texte le voient. | `affiche-journee-ia.ts:99` ; `affiche-journee-ia-pdf.tsx:712-716` |
| SIREN écrit à la main, ville du greffe absente | **Corrigé** : « AXION IA SAS, RCS Grenoble 108 018 631 », lu dans `IDENTITE_LEGALE`. | `affiche-journee-ia.ts:170-171` ; `identite-legale-ssot.ts:51,66,70` |

## 2. Chiffres du PDF rendu, un par un

| Ce que dit l'affiche (texte extrait) | Source | Conforme |
| --- | --- | --- |
| 1 490 € HT en France métropolitaine ; 1 690 € HT outre-mer et hors de France | CGV 47.5 ; `pricing.ts:474,487` | oui |
| 1 788 € TTC (verso, précisé « en France métropolitaine ») | 1 490 × 1,2 | oui |
| Moins de 100 € HT par personne formée (métropole, groupe de 15) | 1 490 / 15 = 99,33 ; CGV 47.1 (b) : 15 à défaut | oui |
| Jusqu'à 15 personnes ; rapport sous 10 jours ouvrés | CGV 47.1 (b) et (c) | oui |
| Moins de 10 000 € HT par an : journée remboursée intégralement, hors heures de dépassement et hors part payée par un financeur | CGV 47.10 (a) : prix TVA comprise, hors dépassement, dans la limite de ce que le Client a lui-même payé | oui |
| Demande écrite sous 30 jours après la remise du rapport | CGV 47.10 (f) ; `journee-ia-commun.ts:32` | oui |
| Décideur et équipe prévue présents à l'audit | CGV 47.10 (d) | oui |
| Un remboursement par SIREN ou groupe | CGV 47.10 (e) | oui |
| « Gains chiffrés au rapport, non encaissés » ; « Exemple de calcul, non garanti » | CGV 47.10 (c) | oui |
| Déduction : 60 jours, au moins 5 000 € HT, recommandée dans le rapport, une seule fois, pas si la journée est remboursée | CGV 47.7 ; `journee-ia-commun.ts:89,103` | oui (voir la remarque C) |
| Exemple au verso : 4 × 2 h × 45 sem. × 30 €/h = 10 800 € | 4 × 2 × 45 × 30 = 10 800 ; 45 semaines (CGV 47.10 b) | oui |

- **Gratuités et durées.** La seule gratuité écrite est « Échange gratuit, sans engagement » (l'appel). Elle était déjà sur l'affiche avant la PR, et l'offre publique la porte (« appel gratuit », `src/app/[locale]/_accueil/contenu.ts:279`, `prix-audit-ia/contenu.ts:142`). L'affiche ne donne aucune autre gratuité et aucune durée qui ne soit pas écrite ailleurs.
- **Marque.** Le logo Axion-IA.com, « Votre contact Axion-IA.com » et « Williams Jullin, fondateur d'Axion-IA.com » sont présents. La raison sociale n'apparaît que dans la mention légale.
- **Mots interdits** (texte extrait) : ni « collaborateur », ni « apporteur », ni « ! », ni « obligatoire », ni « kit conformité », ni « offert », ni « GRATUIT 1 ».

## 3. Points à corriger

### A. Chevauchement dans le héros du recto (créé par la PR) : **bloquant**

- **Où.** Sous « de gains identifiés par an.* », la ligne « gains trouvés chez vous. » vient se coller sur l'étiquette « au moins » de la mini-jauge (« au moins / 10 000 € ↑ / identifiés par an »). Les deux textes se recouvrent horizontalement (x 116–179 pt contre 133–171 pt).
- **Mesure** (`pdftotext -bbox`, page 1, palette « elle », bureau) :

  | | Boîte de « chez vous. » | Boîte de « au moins » | Recouvrement des boîtes | Écart entre les lettres (300 ppp) |
  | --- | --- | --- | --- | --- |
  | PR | y 216,4 → 233,4 pt | y 227,9 → 240,2 pt | **5,5 pt** | ≈ 0,5 mm |
  | `origin/main` | 231,5 → 248,5 pt | 247,0 → 259,3 pt | 1,5 pt | ≈ 2,3 mm |

  À la lecture, les deux lignes paraissent soudées (visible dès 110 ppp). Le défaut est identique en sortie imprimeur et pour les trois palettes.
- **Cause.** `affiche-journee-ia-pdf.tsx:579` réduit `hauteurHero` de 101,5 à 95 mm, et `affiche-journee-ia-pdf.tsx:659` porte `marginTop` de la mini-jauge de 4 à 6 mm. Le paragraphe remonte de 15 pt, la jauge de 19 pt.
- **Correctif probable.** Rendre à la jauge l'écart d'origine : environ 2 mm de plus entre le paragraphe et la jauge. Par exemple :
  - remettre `hauteurHero` à 101,5 mm ;
  - ou réduire ailleurs (avec 95 mm, `marginTop: mm(4)` ne suffit pas, puisque le paragraphe remonte lui aussi).

  Ajouter un test qui mesure l'écart avec `pdftotext -bbox` (comme `fiches-sans-debordement.spec.tsx` pour les autres fiches), pour que ce chevauchement ne revienne pas sans être vu.
- **À ne pas confondre.** Le « 10 000 » géant qui mord sur « identifiés » est voulu. Il est identique sur `main`.

### B. « Vous payez 1 490 € HT une fois » sans zone : **à corriger**

- **Où.** `affiche-journee-ia-pdf.tsx:667` (`<Legende haut="Vous payez" grand={PROMESSE.prix} bas="une fois" />`).
- **Problème.** C'est le seul prix de l'affiche qui ne porte pas « métropole ». Tous les autres le portent : `affiche-journee-ia.ts:73-74,150,163-164,282`. Un client d'outre-mer lit, dans le héros, « Vous payez 1 490 € HT ». L'en-tête juste au-dessus donne les deux prix, mais la CGV 47.5 n'en applique qu'un selon le lieu.
- **Correctif.** `bas="une fois, en métropole"`, ou `PROMESSE.prix` complété. Placer ce libellé dans `PROMESSE` pour que les tests de texte le voient, car il est écrit en dur dans le rendu, comme l'était « Rien qu'en prenant la journée ».

### C. Remarques non bloquantes

1. **Liste d'exclusions de la déduction.** « hors abonnements, hébergement, maintenance » reprend la phrase publique `DEDUCTION_JOURNEE_IA` (`journee-ia-commun.ts:157`). Elle est plus courte que la CGV 47.7, qui exclut aussi l'utilisation de l'IA, les déplacements facturés et les débours, borne la déduction aux sommes effectivement payées et la dit ni remboursable ni cessible. Le renvoi « CGV art. 47.7 » couvre ce manque, et l'affiche n'en dit pas plus que l'offre publique.
2. **Légende du QR.** « Scannez : la page de <prénom> » est imprimée quand la page est en ligne (`affiche-journee-ia.ts:408-411`). Si la page est retirée plus tard, le lien `/c/<code>` mène à l'accueil : il n'y a pas de 404, mais la légende ne correspond plus.
3. **Nouvel ordre du QR non testé.** Aucun test ne couvre le nouvel ordre code court d'abord, page ensuite, dans `lireModeleAffiche` (`affiche-journee-ia-donnees.ts:59-68`). Le seul test de route (`route-affiche-journee-ia.spec.ts:42`) simule le modèle.
4. **Mentions collées à la bande du bas.** La dernière ligne des mentions touche presque la bande, sur les deux pages (≈ 0,4 mm). C'était déjà le cas sur `main` ; la PR descend le texte de 1,7 pt. Rien n'est coupé : tout le texte est extrait.

## 4. Tests : aucun n'est affaibli

- `affiche-journee-ia.spec.tsx` :
  - Les assertions qui figeaient les écarts (« GRATUIT 1 AN », « outre-mer compris », « Plus de 6 fois le prix », kit offert) sont **inversées** en `not.toContain` / `not.toMatch`, ce qui renforce le contrôle.
  - Seul assouplissement : `(?<!RCS )Grenoble` (ligne 96). Il est étroit et justifié : il n'autorise Grenoble que dans la mention légale du greffe.
- Nouveau `affiche-journee-ia-cgv.spec.ts` (114 lignes). Il contrôle :
  - les deux prix ;
  - l'absence d'« outre-mer compris » ;
  - la formule publique du Bras droit IA ;
  - les conditions de la déduction et le non-cumul ;
  - l'absence de « N fois » et de kit ;
  - la mention lue dans `IDENTITE_LEGALE` ;
  - l'absence de texte en dur pour le titre de la pile ;
  - les 4 modules de marge du QR.
- Résultats :
  - `vitest run src/features/apporteurs-reseau/supports src/content/__tests__` : **112 fichiers, 1 858 tests verts** (3 ignorés), après `prisma generate`.
  - Route PDF de l'affiche : 3 fichiers, 36 tests verts.
  - Prettier et ESLint : propres sur les 6 fichiers.
- Aucun test ne mesure la mise en page du héros : c'est pour cela que le point A est passé.

## 5. Ce qu'il reste à faire

1. Corriger A (écart sous le paragraphe du héros) et B (« en métropole » sous « Vous payez »).
2. Rendre de nouveau le PDF et contrôler à l'œil le haut du recto.
3. Garder l'interrupteur `equipe.apporteur_affiche_journee_ia` éteint jusque-là.
