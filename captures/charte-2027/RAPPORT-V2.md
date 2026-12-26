# Relevé charte des pages 2027, version 2

Relevé du 26/12/2026 sur `origin/main`, commit `b554a2d0`. Il reprend chaque constat du premier relevé (`captures/charte-2027/RAPPORT.md`, branche `captures/releve-charte-2027`, commit `620b79e4`). Lecture seule : aucun fichier du site n’a été modifié.

## L’essentiel

- **49 défauts du premier relevé sont corrigés sur `main`** : 3 bleus, 40 lignes à tiret long ou émoji, 6 cibles tactiles au téléphone.
- **Un bouton bleu reste visible.** Il est sur la page 404 servie hors du gabarit, par exemple pour une adresse de questionnaire incomplète, et sur la page de panne. Le premier relevé ne l’avait pas vu.
- **331 lignes gardent un tiret long**, dont une avec un émoji : 103 sont sûres à corriger, 228 touchent des textes légaux ou le catalogue des formations.
- **Le texte indicatif des champs est trop pâle sur 13 pages** (contraste de 2,15 à 3,57 pour 4,5 demandés). Un seul ajout dans le socle le corrige.
- **Les tailles de h2 n’ont pas bougé** : 30 clés à 72 px, 57 à 56 px. Cette décision reste la plus importante.
- **Aucun débordement horizontal à 390 px, aucun texte courant sous le seuil de contraste, un seul h1 par page.**

## Méthode et limites

- Même méthode que le premier relevé : copie locale du commit, navigateur à 390 px puis 1 440 px, volets repliés puis ouverts. 331 adresses mesurées, soit 662 mesures sans erreur.
- **Différence** : une base d’essai a été ajoutée. Elle permet de mesurer 5 clés que le premier relevé n’avait que lues : `blog-article`, `carriere-offre`, `carriere-postuler`, et, sur leur écran de refus, `verifier-attestation` et `questionnaire-client`. L’écran de refus d’une mission de l’`espace-formateur` est mesuré aussi. Les textes de cette base sont des exemples : leurs tirets ne sont pas comptés.
- **Échantillon** pour les gabarits à grand nombre de pages : 25 fiches FAQ sur 86, 12 fiches de glossaire, 45 pages de cas concrets, 6 connaissances. Leurs textes écrits dans le code sont relevés en entier.
- **11 clés sur 123 jamais affichées**, faute de données ou de jeton : `actualite`, `avis-fiche`, `avis-facette`, `avis-donner`, `avis-collaborateur`, `galerie-fiche`, `guide`, `porte-apporteur`, `appel-annuler`, `appel-reporter`, `presse-communique`. Les écrans connectés de l’espace formateur sont lus dans le code seulement.
- **Contraste** : mesuré sur tous les textes posés sur une couleur unie, puis sur 774 textes posés sur un dégradé (une page par clé, ordinateur). Les survols et les messages d’erreur ne sont pas mesurés.
- **Sûr** : affichage pur, sans effet sur le sens, le droit ou un autre écran. **À décider** : choix de style, texte légal ou contractuel, dérogation déjà prise, composant partagé.
- La charte interdit les émojis (§ 11) mais ne dit toujours rien des tirets longs.

## 1. Constats du premier relevé : corrigé ou non

### Couleurs (3 corrigés sur 14)

| Constat | Fichier:ligne sur `main` | État |
| --- | --- | --- |
| Liens de glossaire bleus | `src/components/marketing/TermesGlossaireLies.tsx:40` | **Corrigé** |
| Pastille « Audit IA » cochée, bleue | `src/components/forms/UnifiedContactForm.tsx:303` | **Corrigé** |
| Ombre bleue du bouton de candidature d’apporteur | `src/components/forms/commercial-application/ui.tsx:195` | **Corrigé** |
| Pastille violette `#7a2c96` d’un outil | `public/refonte/pages/galerie-guides-stack.css:217` | Non corrigé, à décider |
| Encart Systeme.io bleu ciel | `public/refonte/pages/partenaires.css:68, 69, 74, 80` | Non corrigé, à décider (dérogation du 20/12) |
| Framboise foncé `#8f1239` | `public/refonte/pages/partenaires.css:26, 29` | Non corrigé, à décider (dérogation du 20/12) |
| Jeton `--color-sable` inexistant | `public/refonte/pages/blog-gabarit-chiffres.css:11, 69, 86` | Non corrigé, sûr |
| Jeton `--color-surface` inexistant | `public/refonte/pages/blog-gabarit-cas.css:62`, `blog-gabarit-definition.css:36` | Non corrigé, sûr |
| Jetons `--color-bg-sand` et `--color-ivoire` inexistants | `public/refonte/pages/methodo-transparence.css:412` | Non corrigé, sûr |
| Texte indicatif en gris `--color-gray-600` | `public/refonte/pages/espaces-connectes.css:107` (était 105) | Non corrigé, sûr |
| Codes couleur en dur du simulateur | `public/refonte/pages/simulateur.css:10 à 303` | Non corrigé, sûr |
| Codes en dur de la page QR | `public/refonte/pages/landing-qr.css:7 à 14` | Non corrigé, à décider |
| Encre et gris froids du cadre de signature | `src/components/portail/SignaturePad.tsx:77, 145, 175` | Non corrigé, à décider |
| `#3b2c22` dans un dessin de /appel | `src/app/[locale]/appel/_v2027/sprite-2027.ts:7` | Non corrigé, sûr |

### Tirets longs et émojis (40 lignes corrigées sur 366)

Comparaison ligne par ligne entre les deux commits. Les numéros de ligne n’ont pas bougé. Les fichiers non corrigés n’ont aucune ligne corrigée : chaque fichier est traité en entier ou pas du tout.

| Fichier | Lignes | Nombre | État |
| --- | --- | ---: | --- |
| `src/content/stack-ia-details.ts` | 69, 137, 169, 187, 228, 239, 280, 375, 384 | 9 | **Corrigé** |
| `src/app/[locale]/espace-formateur/_v2027/AFaire.tsx` | 233, 295, 296, 342 | 4 | **Corrigé** |
| `src/components/forms/commercial-application/CommercialApplicationWizard.tsx` | 375, 394, 484 | 3 | **Corrigé** |
| `src/content/livres.ts` | 114, 120, 153 | 3 | **Corrigé** |
| `src/app/[locale]/appel/reserver/actions.ts` | 202, 432, 535 | 3 | **Corrigé** |
| `src/components/reviews/ChampsAvisClient.tsx` | 119, 138 | 2 | **Corrigé** |
| `src/components/forms/commercial-application/ui.tsx` | 315, 332 | 2 | **Corrigé** |
| `src/app/[locale]/centre-aide/_v2027/contenu-2027.ts` | 16, 24 | 2 | **Corrigé** |
| `src/app/[locale]/espace-formateur/remuneration/_v2027/Honoraires.tsx` | 188, 221 | 2 | **Corrigé** |
| `src/app/[locale]/espace-formateur/sessions/[id]/_v2027/Formation.tsx` | 282, 338 | 2 | **Corrigé** |
| `src/components/espace-formateur/EcheancesFormateur.tsx` | 78, 113 | 2 | **Corrigé** |
| `src/components/reviews/ReviewQrCta.tsx` | 43 | 1 | **Corrigé** |
| `src/app/[locale]/interventions/dirigeant-vision-strategique/_v2027/contenu-2027.ts` | 84 | 1 | **Corrigé** |
| `src/app/[locale]/interventions/dirigeants/_v2027/contenu-2027.ts` | 64 | 1 | **Corrigé** |
| `src/app/[locale]/espace-formateur/mission/[token]/_v2027/Mission.tsx` | 117 | 1 | **Corrigé** |
| `src/app/[locale]/appel/_v2027/jeton.tsx` | 316 | 1 | **Corrigé** |
| `src/components/booking/CalendlySlotPicker.tsx` | 396 | 1 | **Corrigé** |
| `src/content/formations/catalog-v2.ts` | 217, 221, 453, 455, 481, 639, 695, 759, 760, 764, 767, 839, 1044, 1046, 1048, 1372, 1375, 1376, 1379, 1653, 1669, 1670, 1672, 1675, 1679, 1716, 1909, 1968, 1972, 1973, 1976, 1981, 2199, 2209, 2247, 2255, 2263, 2267, 2268, 2269, 2272, 2273, 2277, 2501, 2553, 2561, 2565, 2569, 2570, 2571, 2573, 2574, 2579, 2815, 2825, 2862, 2870, 2878, 2886, 2891, 2896, 3209, 3216, 3253, 3257, 3269, 3273, 3274, 3283, 3514, 3570, 3583, 3585, 3586, 3589, 3592, 3790, 3864, 3865, 3870, 4168, 4172, 4184, 4192, 4198, 4199, 4200, 4201, 4202, 4206, 4458, 4505, 4513, 4521, 4522, 4523, 4525, 4526, 4527, 4528, 4531, 4757, 4761, 4797, 4801, 4805, 4809, 4821, 4822, 4825, 4826, 4831, 5052, 5062, 5112, 5116, 5122, 5123, 5125, 5126, 5130, 5351, 5391, 5403, 5415, 5420, 5422, 5423, 5426, 5429, 5621, 5626, 5672, 5680, 5688, 5692, 5693, 5694, 5696, 5698, 5702, 6046, 6054, 6090, 6102, 6110, 6114, 6119, 6121, 6124, 6338, 6378, 6390, 6398, 6402, 6406, 6409, 6412, 6416, 6627, 6637, 6671 | 162 | Non corrigé, à décider |
| `src/app/[locale]/faq/_v2027/contenu-faq-2027.ts` | 144, 378, 379, 428, 473, 474, 479, 609, 705, 800, 841, 842, 877, 938, 994, 1004, 1006, 1054, 1055, 1060, 1090, 1144, 1436, 1451, 1480, 1496, 1497, 1504, 1545, 1547, 1590, 1634, 1698, 1701, 1729, 1870, 1871, 1910, 1963, 1965, 1989, 2009, 2133, 2165, 2216, 2231, 2793, 2794, 2823, 2865, 2935, 3006, 3071, 3131, 3167, 3168, 3213, 3214, 3250, 3318, 3387, 3438, 3620, 3685, 3694, 3719, 3746, 3776, 3809, 3909, 3966, 3968, 4018, 4033, 4058, 4100, 4101, 4150, 4215, 4249, 4263, 4267, 4371, 4416, 4450, 4464, 4467, 4490, 4507 | 89 | Non corrigé, sûr |
| `src/content/legal.ts` | 112, 131, 267, 601, 648, 688, 700, 749, 779, 958, 969, 989, 993, 997, 1378, 1382, 1389, 1393, 1394, 1414, 1418, 1446, 1450, 1457, 1461, 1465, 1469, 1475 | 28 | Non corrigé, à décider |
| `src/content/subprocessors.ts` | 117, 168, 249, 265, 290, 325, 332, 376, 399, 526, 655, 734, 770, 796, 800, 822, 846, 890, 926, 943 | 20 | Non corrigé, à décider |
| `src/app/[locale]/sous-processeurs/page.tsx` | 83, 85, 99, 129, 135, 472, 529, 583, 589 | 9 | Non corrigé, à décider |
| `src/components/roi/v2/ReportView.tsx` | 161, 175, 210, 357 | 4 | Non corrigé, sûr |
| `src/components/careers/WidgetBuilder.tsx` | 213, 221, 235 | 3 | Non corrigé, sûr |
| `src/content/prevention-violences.ts` | 49, 53 | 2 | Non corrigé, à décider |
| `src/app/[locale]/accessibilite/_v2027/CorpsAccessibilite.tsx` | 118, 157 | 2 | Non corrigé, à décider |
| `src/components/roi/v2/ReportEmailForm.tsx` | 122, 146 | 2 | Non corrigé, sûr |
| `src/content/visio-annonce-textes.ts` | 102 | 1 | Non corrigé, à décider |
| `src/app/[locale]/accessibilite/page.tsx` | 160 | 1 | Non corrigé, à décider |
| `src/app/[locale]/mes-donnees/_v2027/contenu-2027.ts` | 24 | 1 | Non corrigé, à décider |
| `src/app/[locale]/vivier-opposition/page.tsx` | 75 | 1 | Non corrigé, à décider |
| `src/app/[locale]/vivier-opposition/_v2027/Vivier2027.tsx` | 74 | 1 | Non corrigé, à décider |

### Cibles tactiles (6 corrigées sur 10 au téléphone, 0 sur 4 à l’ordinateur)

| Constat | Fichier:ligne sur `main` | État |
| --- | --- | --- |
| « Calculez vos gains avec le simulateur » | `public/refonte/pages/journee-ia.css:88` | **Corrigé au téléphone** (22 px à l’ordinateur) |
| Liens de glossaire | `src/components/marketing/TermesGlossaireLies.tsx:40` | **Corrigé au téléphone** (31 px à l’ordinateur) |
| « Voir tout le glossaire » | `src/components/marketing/TermesGlossaireLies.tsx:49` | **Corrigé au téléphone** (23 px à l’ordinateur) |
| « Un échange » | `public/refonte/pages/formations-listes.css:228` | **Corrigé au téléphone** (24 px à l’ordinateur) |
| Fil d’Ariane « Livres » | `public/refonte/pages/livre-fiche.css:610` | **Corrigé** |
| « Nous écrire. » | `src/components/espace-ressources/v2027/Chassis.tsx:133` | **Corrigé au téléphone** (23 px à l’ordinateur) |
| Fil d’Ariane « Blog » des rubriques : 32 px de large | `public/refonte/pages/blog-rubrique.css:55` | Non corrigé, sûr |
| « Voir les offres ouvertes » : 24 px de haut | `src/app/[locale]/carrieres/candidature-spontanee/_v2027/Corps.tsx:98` | Non corrigé, sûr |
| Liste des villes : 41 px de haut | `src/components/careers/WidgetBuilder.tsx:155` | Non corrigé, sûr |
| Curseur du nombre d’offres : 16 px de haut | `src/components/careers/WidgetBuilder.tsx:198` | Non corrigé, sûr |
| Liens du pied, ordinateur : 32 px | `public/refonte/nav-2027.css:1348, 1830` | Non corrigé, à décider |
| Fil d’Ariane de l’audit, ordinateur : 20 px | `public/refonte/pages/audit.css:199` | Non corrigé, à décider |
| Fil d’Ariane de la Journée IA, ordinateur : 24 px | `public/refonte/pages/journee-ia.css:53` | Non corrigé, à décider |
| Fil d’Ariane des sites web, ordinateur : 24 px | `public/refonte/pages/sites-web.css:119` | Non corrigé, à décider |

### Tailles de h2, h1 multiples, en-têtes et pieds

| Constat | Fichier:ligne sur `main` | État |
| --- | --- | --- |
| h2 différents de la charte (66 clés) | `public/refonte/socle-2027.css:27` | Non corrigé, à décider ; 70 clés avec les 4 nouvelles mesures |
| Plus d’un h1 | aucun | Toujours aucun |
| En-tête et pied masqués, simulateur en tunnel | `src/components/lp/FunnelShellStyle.tsx:28, 29` | Inchangé, à décider |
| En-tête et pied masqués, annonces Indeed et Leboncoin | `src/components/recrutement/TunnelFacebookShell.tsx:29, 30, 38` | Inchangé, à décider |
| En-tête et pied masqués, vidéo et commissions d’apporteur | `src/app/[locale]/apporteur-affaires/_v2027/Coquille.tsx:17, 18, 65` | Inchangé, à décider |
| En-tête et pied masqués, cadre d’offres intégré | `src/app/[locale]/carrieres/widget/layout.tsx:27, 28` | Inchangé, à décider |
| Bandeau d’appel retiré, Journée IA | `public/refonte/pages/journee-ia.css:143` | Déjà décidé le 19/12 |
| Bandeau d’appel retiré, tarifs | `public/refonte/pages/tarifs.css:202` | Déjà décidé le 19/12 |
| Deux en-têtes et deux pieds, espace ressources et attestation | `src/components/espace-ressources/v2027/Chassis.tsx:70, 126` | Inchangé, à décider |
| Second en-tête, espace formateur | `src/app/[locale]/espace-formateur/_coquille-2027.tsx:63` | Inchangé, à décider |
| En-tête propre sans pied, porte apporteur | `src/components/pages-2027/portes/CartePorte2027.tsx:39` | Inchangé, à décider |
| En-tête et pied propres, page QR | `src/app/qr/[slug]/_v2027/html-qr.tsx:77, 87` | Inchangé, à décider |
| Mise en page à part, questionnaire client | `src/app/questionnaire/layout.tsx` | Inchangé, à décider |

## 2. Ce qui reste

### 2.1 Couleurs hors charte (13 constats)

Les 11 constats non corrigés du § 1, plus deux nouveaux, bleus tous les deux :

| Pages | Fichier:ligne | Constat | Classement |
| --- | --- | --- | --- |
| Page 404 hors gabarit et page de panne | `src/app/erreur-racine.css:87, 97, 15` | bouton « Retour à l’accueil » bleu `#1a4dd9`, survol `#0f3aae`, halo bleu ; mesuré sur `/questionnaire/x` | **Sûr** |
| `carrieres-widget-builder` | `src/app/globals.css:692` | halo bleu derrière les blocs de code (`.bg-mocha-rich`) | **Sûr** |

Hors relevé : d’autres bleus subsistent dans les corps des anciennes versions de page (`src/app/[locale]/un-a-un/page.tsx`, `formations/page.tsx`, `AuditHero.tsx`…). Ils ne s’affichent sur aucune page mesurée. Leur retrait relève du chantier `--color-primary` (§ 15 de la charte).

### 2.2 Tirets longs (331 lignes)

Les 326 lignes non corrigées du § 1, plus 5 lignes de l’espace formateur absentes du premier relevé, toutes sûres :

| Fichier | Lignes | Où |
| --- | --- | --- |
| `src/app/[locale]/espace-formateur/sessions/[id]/page.tsx` | 155 | lieu de la formation |
| `src/components/espace-formateur/AvisBilanForm.tsx` | 55 | choix « pas de note » |
| `src/components/espace-formateur/EmargementGroupe.tsx` | 247, 580, 584 | feuille de présence |

**Contenus venus de la base, non comptés** : les fiches de connaissances, les articles et leurs extraits sur /fr/ressources portent aussi des tirets longs dans les données d’essai. À vérifier dans la base en ligne.

### 2.3 Émojis (1 ligne)

`src/components/careers/WidgetBuilder.tsx:213` (🙏), déjà comptée avec les tirets. Sûr.

### 2.4 Harmonie entre pages

**Titres h2, ordinateur** (charte § 7 : 72 px). À décider.

| Taille | Clés | Liste |
| --- | ---: | --- |
| 72 px | 30 | mêmes pages que le premier relevé |
| 72 px et 22 px | 1 | `blog-article` |
| 56 px | 57 | les 55 du premier relevé, plus `landing-qr` et `carriere-offre` |
| Autre taille | 13 | `implantations` (64), `charte-editoriale` et `corrections` (49,3), `erreur` (48), `apporteur-video-merci` (40), `espace-formateur` (30), `appel` et `vivier-opposition` (28), `legal` et `accessibilite` (26), `sous-processeurs` (24), `questionnaire-barometre` (20), `verifier-attestation` (16) |
| Aucun h2 visible | 11 | `simulateur-tunnel`, `porte-formateur`, `espace-ressources`, `questionnaire-client`, `desabonnement`, `carriere-postuler`, `candidature-spontanee`, `carrieres-widget`, `completer-candidature`, `candidature-supprimer`, `apporteur-commissions` |
| Non mesurées | 11 | liste au début du rapport |

Six clés mêlent 72 et 56 px : `audit-niveau`, `formation-fiche`, `coaching`, `formations-metiers`, `blog-rubrique`, `implantations`.

**Titres h1**. À décider avec les h2. À 1 440 px, ils vont de 42 à 136 px ; la charte demande environ 116 px. Au téléphone, ils vont de 28 à 63 px, contre environ 66 px. Seules `apporteur-video-merci` et `livre-fiche` dépassent 100 px à l’ordinateur.

**En-têtes et pieds** : les 9 écarts à décider du § 1, sans changement. Partout ailleurs, l’en-tête et le pied du socle sont présents.

**Boutons** (charte § 9 : 56 px de haut, forme de pilule, graisse 700 ou 800). La grande majorité est conforme.

| Bouton | Mesure | Fichier:ligne | Classement |
| --- | --- | --- | --- |
| « Envoyer ma demande » : `audit-demande`, `demande-devis`, `interventions-demande`, `presse` | 48 px, coins de 8 px, graisse 600 ; la page contact a le bon bouton | `src/components/forms/UnifiedContactForm.tsx:1422` | **Sûr** |
| Bandeau cookies, « Refuser » et « Accepter », toutes les pages | 41 px, coins de 8 px, graisse 500 | `src/components/analytics/CookieConsent.tsx:662, 670` | À décider |
| `preferences-cookies`, « Accepter Clarity » | 44 px, coins de 8 px | même famille de composants | À décider |
| `podcast`, « Envoyer ma demande » | 48 px | `src/components/forms/PodcastRequestForm.tsx:227` | À décider |
| `avis-deposer`, « Envoyer mon avis » | 48 px | `src/components/reviews/CadreFormulaireAvis.tsx:65` | À décider |
| `diagnostic`, « Commencer » | 48 px, coins de 12 px | composant du questionnaire | À décider |
| `observatoire`, « Appliquer » | 48 px, graisse 500 | filtre de la page | À décider |
| `recherche`, `erreur`, `blog` : boutons de recherche | 48, 50 et 44 px | feuilles de page | À décider (3 boutons) |
| `espace-ressources`, « Recevoir mon lien » | 56 px, coins de 12 px | `public/refonte/pages/espaces-connectes.css:61` | À décider |

### 2.5 Qualité

**Cibles sous 44 px au téléphone** : 4, toutes sûres (§ 1). Les liens dans une phrase ne sont pas comptés, comme dans le premier relevé.

**Cibles sous 44 px à l’ordinateur** : les 4 du § 1, plus 4 nouvelles. À décider ensemble.

| Pages | Fichier:ligne | Constat |
| --- | --- | --- |
| Toutes | `src/components/analytics/CookieConsent.tsx:609, 662, 670` | bandeau cookies : boutons de 41 px, « Personnaliser » de 23 px |
| Pages dont le fil d’Ariane a un mot court | `public/refonte/socle-2027.css:390` | « FAQ » : 29 px de large |
| `accueil` | `public/refonte/pages/accueil.css:124, 343` | pastilles des métiers et des régions : 36 px de haut |
| 5 liens corrigés au téléphone seulement | voir § 1 | 22 à 31 px de haut |

**Contrastes**

| Pages | Fichier:ligne | Constat | Classement |
| --- | --- | --- | --- |
| `audit-demande`, `demande-devis`, `interventions-demande`, `presse` | `src/components/ui/input.tsx:11`, `src/components/ui/textarea.tsx:12` | texte indicatif : 2,15 | **Sûr**, par le socle |
| `blog`, `aide`, `connaissances`, `carrieres`, `candidature-spontanee`, `faq`, `glossaire`, `recherche`, `porte-formateur` | aucune couleur déclarée | texte indicatif : 3,35 à 3,57 | **Sûr**, par le socle |
| `audit-demande`, `demande-devis`, `interventions-demande`, `presse` (1,87) ; `observatoire`, `apporteur-video`, `carrieres-widget-builder` (1,35) ; `connaissances` (1,32) | `src/components/ui/input.tsx:11`, `textarea.tsx:12` et feuilles de page | contour des champs sous 3:1 (§ 14) ; la charte demande 2 px en `#7d7364` (§ 9) | À décider |

Texte courant : aucun défaut mesuré.

**Débordement à 390 px** : aucun, sur 331 adresses. Deux fils d’Ariane longs sont coupés net au bord, sans faire défiler la page : `formation-fiche` (séminaire) et `blog-article`. Non comptés.

**Textes sous 14 px au téléphone** (§ 14). À décider, car la mise en page change : bandeau cookies (13 px), formulaire de demande (12 à 13,5 px), candidature spontanée (12 px), générateur de cadre d’offres (12 px), dossier d’apporteur (12 px), simulateur en tunnel (12 px), « .com » du logo des annonces (12,1 px), page 404 hors gabarit (13 px).

## 3. Défauts restants par famille

| Famille | Restants | Sûr | À décider | Unité |
| --- | ---: | ---: | ---: | --- |
| Couleurs hors charte (2 nouveaux bleus compris) | 13 | 8 | 5 | constats |
| Tirets longs | 331 | 103 | 228 | lignes |
| Émojis (déjà comptés avec les tirets) | 1 | 1 | 0 | ligne |
| Harmonie : h2 | 70 | 0 | 70 | clés |
| Harmonie : h1 | 1 | 0 | 1 | constat |
| Harmonie : en-têtes et pieds | 9 | 0 | 9 | constats |
| Harmonie : boutons | 11 | 1 | 10 | boutons |
| Qualité : cibles au téléphone | 4 | 4 | 0 | constats |
| Qualité : cibles à l’ordinateur | 8 | 0 | 8 | constats |
| Qualité : contraste du texte indicatif | 1 | 1 | 0 | constat, 13 clés |
| Qualité : contour des champs | 1 | 0 | 1 | constat, 8 clés |
| Qualité : textes sous 14 px | 8 | 0 | 8 | emplacements |
| Qualité : contraste du texte courant | 0 | 0 | 0 | |
| Qualité : débordement à 390 px | 0 | 0 | 0 | pages |

## 4. Corrections sûres à faire

Liste vérifiée le 26/12/2026 : les 156 remplacements ont été appliqués mot pour mot dans une copie jetable, supprimée depuis. Chaque « avant » a été trouvé à la ligne indiquée, et les 108 fichiers de tests qui citent ces fichiers passent (2 105 tests réussis, 1 ignoré). La vérification des types et la suite complète n’ont pas été lancées. Les quatre cibles tactiles et le texte indicatif ont aussi été contrôlés dans le navigateur.

« ⏎ » marque un retour à la ligne. Une ligne citée plusieurs fois reçoit toutes ses corrections. Après les corrections, lancer Prettier sur les fichiers touchés : il recompose un paragraphe de `ReportView.tsx`.

### 4.1 Couleurs

`src/app/erreur-racine.css`

| Ligne | Avant | Après | Note |
| ---: | --- | --- | --- |
| 15 | `rgba(26, 77, 217, 0.06)` | `rgba(178, 63, 22, 0.06)` | halo bleu, page 404 et page de panne hors gabarit |
| 87 | `background-color: #1a4dd9;` | `background-color: #b23f16;` | bouton bleu |
| 97 | `background-color: #0f3aae;` | `background-color: #8c3010;` | survol bleu |

`src/app/globals.css`

| Ligne | Avant | Après | Note |
| ---: | --- | --- | --- |
| 692 | `rgba(26, 77, 217, 0.14)` | `rgba(178, 63, 22, 0.14)` | halo bleu, `.bg-mocha-rich` |

`public/refonte/pages/blog-gabarit-chiffres.css`

| Ligne | Avant | Après | Note |
| ---: | --- | --- | --- |
| 11, 69, 86 | `var(--color-sable, #f1ece1)` | `var(--color-sand)` | jeton inexistant |

`public/refonte/pages/blog-gabarit-cas.css`

| Ligne | Avant | Après | Note |
| ---: | --- | --- | --- |
| 62 | `var(--color-surface, #fff)` | `var(--color-paper)` | jeton inexistant |

`public/refonte/pages/blog-gabarit-definition.css`

| Ligne | Avant | Après | Note |
| ---: | --- | --- | --- |
| 36 | `var(--color-surface, #fff)` | `var(--color-paper)` | jeton inexistant |

`public/refonte/pages/methodo-transparence.css`

| Ligne | Avant | Après | Note |
| ---: | --- | --- | --- |
| 412 | `var(--color-bg-sand, var(--color-ivoire))` | `var(--color-sand)` | jetons inexistants |

`public/refonte/pages/espaces-connectes.css`

| Ligne | Avant | Après | Note |
| ---: | --- | --- | --- |
| 107 | `var(--color-gray-600)` | `var(--color-fg-muted)` | gris hors § 4 bis |

`public/refonte/pages/simulateur.css`

| Ligne | Avant | Après | Note |
| ---: | --- | --- | --- |
| 10 | `#ffd27a` | `var(--color-pep-jaune-clair)` | rendu identique |
| 41 | `#8c3010` | `var(--color-terracotta-deep)` | rendu identique |
| 140 | `#b23f16` | `var(--color-terracotta)` | rendu identique |
| 33, 40, 53, 57, 72, 112, 141, 167, 173, 175, 193, 196, 215, 219, 228, 302, 303 | `#ffb000` | `var(--color-pep-safran)` | rendu identique |
| 174 | `#ffb000` | `var(--color-pep-safran)` | rendu identique ; toutes les occurrences de la ligne |
| 44, 49, 95, 108, 186, 187, 195, 201, 202, 205, 213, 222, 231 | `#fff` | `var(--color-paper)` | rendu identique |

`src/app/[locale]/appel/_v2027/sprite-2027.ts`

| Ligne | Avant | Après | Note |
| ---: | --- | --- | --- |
| 7 | `#3b2c22` | `#3d362f` | mocha doux ; toutes les occurrences |

### 4.2 Cibles, contraste et bouton

`public/refonte/pages/blog-rubrique.css`

| Ligne | Avant | Après | Note |
| ---: | --- | --- | --- |
| 55 | `.p27 .br-hero-t > .p27-fil { order: 1; }` | `.p27 .br-hero-t > .p27-fil { order: 1; } ⏎ .p27 .br-hero-t > .p27-fil a { min-width: 44px; }` | « Blog » passe de 32 à 44 px de large |

`src/app/[locale]/carrieres/candidature-spontanee/_v2027/Corps.tsx`

| Ligne | Avant | Après | Note |
| ---: | --- | --- | --- |
| 98 | `<Link href="/fr/carrieres" prefetch={false}>` | `<Link ⏎                 href="/fr/carrieres" ⏎                 prefetch={false} ⏎                 className="inline-flex min-h-11 items-center" ⏎               >` | 24 à 44 px de haut |

`src/components/careers/WidgetBuilder.tsx`

| Ligne | Avant | Après | Note |
| ---: | --- | --- | --- |
| 155 | `mt-2 w-full rounded-xl` | `mt-2 min-h-11 w-full rounded-xl` | liste des villes, 41 à 44 px |
| 198 | `accent-terracotta w-full` | `accent-terracotta h-11 w-full` | curseur, 16 à 44 px |

`public/refonte/socle-2027.css`

| Ligne | Avant | Après | Note |
| ---: | --- | --- | --- |
| 400 | `@media (prefers-reduced-motion: reduce) {` | `/* Texte indicatif des champs : 4,5:1 au moins (charte § 14). */ ⏎ .p27 input::placeholder, ⏎ .p27 textarea::placeholder { ⏎   color: var(--color-fg-muted); ⏎   opacity: 1; ⏎ } ⏎  ⏎ @media (prefers-reduced-motion: reduce) {` | 2,15 à 3,57 avant ; 6,59 au moins après |

`src/components/forms/UnifiedContactForm.tsx`

| Ligne | Avant | Après | Note |
| ---: | --- | --- | --- |
| 1422 | `size="lg"` | `size="xl" ⏎         shape="pill"` | 48 px et coins de 8 px, contre 56 px et pilule (§ 9) |

### 4.3 Tirets longs et émoji

`src/app/[locale]/faq/_v2027/contenu-faq-2027.ts`

| Ligne | Avant | Après | Note |
| ---: | --- | --- | --- |
| 144 | `nne, Le Havre, Dijon, Angers — et plus généralement ` | `nne, Le Havre, Dijon, Angers, et plus généralement ` |  |
| 378 | `aucun lock-in technologique — vous n’êtes lié ni à ` | `aucun lock-in technologique : vous n’êtes lié ni à ` |  |
| 379 | `ment utilisés en entreprise — ChatGPT, Claude et Gemini — ainsi que les extensi` | `ment utilisés en entreprise (ChatGPT, Claude et Gemini) ainsi que les extensi` |  |
| 428 | `ustom de qualité production — Node.js, Python, TypeScript, infrastructures cloud-native — directement dans VOS ` | `ustom de qualité production (Node.js, Python, TypeScript, infrastructures cloud-native) directement dans VOS ` |  |
| 473 | `n montant, un échelonnement — acompte au démarrage, solde à la livraison — peut être convenu et ` | `n montant, un échelonnement (acompte au démarrage, solde à la livraison) peut être convenu et ` |  |
| 474 | ` qui apparaît sur la facture — pas de régie, pas de ` | ` qui apparaît sur la facture, pas de régie, pas de ` |  |
| 479 | `"Devis établis hors taxes — la TVA française à 20` | `"Devis établis hors taxes : la TVA française à 20` |  |
| 609 | `e répétitif à faible valeur — saisie, classement, rédaction d’e-mails standards, comptes-rendus de réunion, recherche d’informations — et libère du temps su` | `e répétitif à faible valeur (saisie, classement, rédaction d’e-mails standards, comptes-rendus de réunion, recherche d’informations) et libère du temps su` |  |
| 705 | `es heures, jamais des euros — la conversion financi` | `es heures, jamais des euros : la conversion financi` |  |
| 800 | `ntier data pour en profiter — un assistant bien con` | `ntier data pour en profiter : un assistant bien con` |  |
| 841 | ` la qualité de vos consignes — pas la marque inscrit` | ` la qualité de vos consignes, pas la marque inscrit` |  |
| 842 | `plus utilisés en entreprise — ChatGPT, Claude et Gemini — sur vos propres tâche` | `plus utilisés en entreprise (ChatGPT, Claude et Gemini) sur vos propres tâche` |  |
| 877 | `A, les scores sur deux axes — ROI estimé et complexité technique —, chiffre chacune en e` | `A, les scores sur deux axes (ROI estimé et complexité technique), chiffre chacune en e` |  |
| 938 | `ec des notes à retranscrire — on repart avec ce qu’` | `ec des notes à retranscrire : on repart avec ce qu’` |  |
| 994 | `les réflexes de vérification — pas l’ensemble du pay` | `les réflexes de vérification, pas l’ensemble du pay` |  |
| 1004 | `érative agit sur des tâches — écrire, chercher, résumer, classer, analyser — qui existent dans n’i` | `érative agit sur des tâches (écrire, chercher, résumer, classer, analyser) qui existent dans n’i` |  |
| 1006 | `ulent des données sensibles — santé, juridique, finance —, les modèles open-sou` | `ulent des données sensibles (santé, juridique, finance), les modèles open-sou` |  |
| 1054 | `rise-t-il plusieurs modèles — ChatGPT, Claude, Gemini, et des modèles ouverts comme Llama ou Mistral déployables chez vous — ou n’est-il que le re` | `rise-t-il plusieurs modèles (ChatGPT, Claude, Gemini, et des modèles ouverts comme Llama ou Mistral déployables chez vous) ou n’est-il que le re` |  |
| 1055 | `ui reste chez vous à la fin — le rapport, les consi` | `ui reste chez vous à la fin : le rapport, les consi` |  |
| 1060 | `"Plusieurs modèles maîtrisés — pas le revendeur d’un` | `"Plusieurs modèles maîtrisés, pas le revendeur d’un` |  |
| 1090 | `r les sujets plus sensibles — données de santé, dossiers clients confidentiels, R&D, RH — on passe sur une infr` | `r les sujets plus sensibles (données de santé, dossiers clients confidentiels, R&D, RH), on passe sur une infr` |  |
| 1144 | ` régulier et sans ambiguïté — recopier des lignes d’un fichier vers un logiciel, déclencher une relance à date fixe — l’automatisation clas` | ` régulier et sans ambiguïté (recopier des lignes d’un fichier vers un logiciel, déclencher une relance à date fixe), l’automatisation clas` |  |
| 1436 | `le périmètre varie vraiment — déploiement multi-cas, plateforme sur mesure — sont chiffrés après c` | `le périmètre varie vraiment (déploiement multi-cas, plateforme sur mesure) sont chiffrés après c` |  |
| 1451 | `reviennent systématiquement — une base légale pour ` | `reviennent systématiquement : une base légale pour ` |  |
| 1480 | ` Beaucoup d’usages courants — synthèse de documents internes, rédaction, veille — n’en manipulent quasi` | ` Beaucoup d’usages courants (synthèse de documents internes, rédaction, veille) n’en manipulent quasi` |  |
| 1496 | `ogue est découpé par métier — RH, marketing, commercial, finance, juridique, achats, relation client, production, IT — et par secteur d’acti` | `ogue est découpé par métier (RH, marketing, commercial, finance, juridique, achats, relation client, production, IT) et par secteur d’acti` |  |
| 1497 | `plus utilisés en entreprise — ChatGPT, Claude et Gemini — sont pratiqués côte à` | `plus utilisés en entreprise (ChatGPT, Claude et Gemini) sont pratiqués côte à` |  |
| 1504 | `emini pratiqués côte à côte — on apprend à choisir"` | `emini pratiqués côte à côte : on apprend à choisir"` |  |
| 1545 | `d’intelligence artificielle — recherche sémantique,` | `d’intelligence artificielle : recherche sémantique,` |  |
| 1547 | `au design ni à la structure — WordPress, Webflow, S` | `au design ni à la structure : WordPress, Webflow, S` |  |
| 1590 | `prise entière mais sur vous — votre temps, vos déci` | `prise entière mais sur vous : votre temps, vos déci` |  |
| 1634, 4507 | `portunités, c’est l’audit IA — une prestation distin` | `portunités, c’est l’audit IA, une prestation distin` |  |
| 1698 | `chiffrage des gains attendus — exactement les pièces` | `chiffrage des gains attendus, exactement les pièces` |  |
| 1701 | `gionaux et fiscaux existent — aucun n’est automatiq` | `gionaux et fiscaux existent : aucun n’est automatiq` |  |
| 1729 | `lui, se chiffre au périmètre — et seulement une fois` | `lui, se chiffre au périmètre, et seulement une fois` |  |
| 1870 | `e par fonction d’entreprise — service client, ventes et prospection, marketing, administratif, ressources humaines, données et pilotage, production, communication interne — parce que le bon poin` | `e par fonction d’entreprise (service client, ventes et prospection, marketing, administratif, ressources humaines, données et pilotage, production, communication interne) parce que le bon poin` |  |
| 1871 | `un point de contrôle humain — l’automatisation s’ar` | `un point de contrôle humain : l’automatisation s’ar` |  |
| 1910 | `rie invisible mais décisive — monitoring, gestion d` | `rie invisible mais décisive : monitoring, gestion d` |  |
| 1963 | `données, utilise des outils — envoyer un e-mail, mettre à jour une fiche CRM, générer un document —, enchaîne plusieurs é` | `données, utilise des outils (envoyer un e-mail, mettre à jour une fiche CRM, générer un document), enchaîne plusieurs é` |  |
| 1965 | `me. Les décisions sensibles — un engagement financier, une réponse client délicate — gardent un point de c` | `me. Les décisions sensibles (un engagement financier, une réponse client délicate) gardent un point de c` |  |
| 1989 | `apes, et produit un résultat — pas un message.",` | `apes, et produit un résultat, pas un message.",` |  |
| 2009 | `ot répond, un agent IA agit — c’est toute la différence. Le chatbot rend une réponse à une question posée, puis attend la suivante : il informe. L’agent, lui, enchaîne plusieurs étapes seul à partir d’un objectif : il cherche l’information dans vos systèmes, la synthétise, puis déclenche une action — créer une fiche dans le CRM, envoyer une relance, produire un rapport.",` | `ot répond, un agent IA agit : c’est toute la différence. Le chatbot rend une réponse à une question posée, puis attend la suivante : il informe. L’agent, lui, enchaîne plusieurs étapes seul à partir d’un objectif : il cherche l’information dans vos systèmes, la synthétise, puis déclenche une action (créer une fiche dans le CRM, envoyer une relance, produire un rapport).",` |  |
| 2133 | `produire du contenu nouveau — texte, code, images, synthèses, traductions — à partir d’une simple` | `produire du contenu nouveau (texte, code, images, synthèses, traductions) à partir d’une simple` |  |
| 2165 | `A présentées avec assurance — les « hallucinations » —, la dépendance à un f` | `A présentées avec assurance (les « hallucinations »), la dépendance à un f` |  |
| 2216 | `aine sur tout ce qui engage — juridique, financier, RH, communication externe — et mesurer la qualité` | `aine sur tout ce qui engage (juridique, financier, RH, communication externe) et mesurer la qualité` |  |
| 2231 | `t sur vos documents validés — procédures, contrats types, base de connaissances — plutôt que de le lais` | `t sur vos documents validés (procédures, contrats types, base de connaissances) plutôt que de le lais` |  |
| 2793 | `artie répétitive du travail — la validation, elle, ` | `artie répétitive du travail ; la validation, elle, ` |  |
| 2794 | `e. Sur les champs critiques — montants, taux, mentions obligatoires — une étape de validati` | `e. Sur les champs critiques (montants, taux, mentions obligatoires), une étape de validati` |  |
| 2823 | `extraction sur un seul flux — les factures fournisseurs, par exemple — calibré sur vos docum` | `extraction sur un seul flux (les factures fournisseurs, par exemple) calibré sur vos docum` |  |
| 2865 | `vide. Les règles d’escalade — transfert à un agent, ouverture d’un ticket, collecte du contact pour rappel — sont fixées au cadrag` | `vide. Les règles d’escalade (transfert à un agent, ouverture d’un ticket, collecte du contact pour rappel) sont fixées au cadrag` |  |
| 2935 | `question en langage naturel — « retrouve la clause de résiliation » — pour obtenir le passa` | `question en langage naturel (« retrouve la clause de résiliation ») pour obtenir le passa` |  |
| 3006 | `"Oui — l’IA agrège vos donné` | `"Oui, l’IA agrège vos donné` |  |
| 3071 | `ce que chacun donne vraiment — par exemple en format` | `ce que chacun donne vraiment, par exemple en format` |  |
| 3131 | ` montrent vite leurs limites — et pas celles qu’on i` | ` montrent vite leurs limites, et pas celles qu’on i` |  |
| 3167 | `s contenus que vous générez — cela se vérifie dans ` | `s contenus que vous générez ; cela se vérifie dans ` |  |
| 3168 | `roche d’une œuvre existante — style reconnaissable, composition, formulation — reste une prise de ri` | `roche d’une œuvre existante (style reconnaissable, composition, formulation) reste une prise de ri` |  |
| 3213 | `pas ses biais, il les hérite — puis les reformule da` | `pas ses biais, il les hérite, puis les reformule da` |  |
| 3214 | `on qui affecte une personne — l’IA prépare, l’humai` | `on qui affecte une personne : l’IA prépare, l’humai` |  |
| 3250 | `oient généralement l’inverse — mais elles varient d’` | `oient généralement l’inverse, mais elles varient d’` |  |
| 3318 | ` pas d’IA dans l’entreprise — elle produit une lign` | ` pas d’IA dans l’entreprise : elle produit une lign` |  |
| 3387 | `. Un référent métier motivé — le « champion » interne — porte l’usage au quot` | `. Un référent métier motivé (le « champion » interne) porte l’usage au quot` |  |
| 3438 | `otre taille et votre secteur — pas un rapport théori` | `otre taille et votre secteur, pas un rapport théori` |  |
| 3620 | `t. On pose d’abord le cadre — ce qu’une IA sait faire, ce qu’elle fait mal, et les données qui ne sortent jamais de l’entreprise — puis chaque notion es` | `t. On pose d’abord le cadre (ce qu’une IA sait faire, ce qu’elle fait mal, et les données qui ne sortent jamais de l’entreprise) puis chaque notion es` |  |
| 3685 | `plus utilisés en entreprise — ChatGPT, Claude et Gemini — pour que chacun sache` | `plus utilisés en entreprise (ChatGPT, Claude et Gemini) pour que chacun sache` |  |
| 3694 | `n indépendante des éditeurs — la méthode survit au ` | `n indépendante des éditeurs : la méthode survit au ` |  |
| 3719 | `end à formuler et à vérifier — ce qui reste vrai qua` | `end à formuler et à vérifier, ce qui reste vrai qua` |  |
| 3746 | `"Aucun prérequis — le format accueille a` | `"Aucun prérequis : le format accueille a` |  |
| 3776 | `enir un résultat exploitable — pas une réponse génér` | `enir un résultat exploitable, pas une réponse génér` |  |
| 3809 | `que pour les autres équipes — formuler une demande structurée, choisir le bon assistant, vérifier avant de diffuser, protéger les données — appliqués cette fois ` | `que pour les autres équipes (formuler une demande structurée, choisir le bon assistant, vérifier avant de diffuser, protéger les données) appliqués cette fois ` |  |
| 3909 | `fe sur vos outils existants — CRM, ERP, messagerie, agenda — via leurs API ou des ` | `fe sur vos outils existants (CRM, ERP, messagerie, agenda) via leurs API ou des ` |  |
| 3966 | `de vos informations réelles — procédures, fiches produits, base d’articles — et cite le document d` | `de vos informations réelles (procédures, fiches produits, base d’articles) et cite le document d` |  |
| 3968 | `ur alimente tous les canaux — site, Slack, Teams, messagerie — donc vous ne maintene` | `ur alimente tous les canaux (site, Slack, Teams, messagerie) donc vous ne maintene` |  |
| 4018 | `s systèmes, on parle d’agent — un autre type de proj` | `s systèmes, on parle d’agent, un autre type de proj` |  |
| 4033 | `’on modélise l’enchaînement — validations, branches conditionnelles, relances, escalades — et qu’on fixe les seu` | `’on modélise l’enchaînement (validations, branches conditionnelles, relances, escalades) et qu’on fixe les seu` |  |
| 4058 | `e flux réel de bout en bout — étapes, déclencheurs, points de décision, exceptions — et on chiffre le temp` | `e flux réel de bout en bout (étapes, déclencheurs, points de décision, exceptions) et on chiffre le temp` |  |
| 4100 | `La stack suit vos objectifs — Next.js, Nuxt, Laravel, Symfony, Django, Rails ou le CMS que vous utilisez déjà — et jamais l’inverse."` | `La stack suit vos objectifs (Next.js, Nuxt, Laravel, Symfony, Django, Rails ou le CMS que vous utilisez déjà) et jamais l’inverse."` |  |
| 4101 | ` propriétaire de l’ensemble — code source, bases de` | ` propriétaire de l’ensemble : code source, bases de` |  |
| 4150 | ` fixe sur un périmètre écrit — pas de régie. Sécurit` | ` fixe sur un périmètre écrit, pas de régie. Sécurit` |  |
| 4215 | `t pas plutôt que d’inventer — quand la question sor` | `t pas plutôt que d’inventer ; quand la question sor` |  |
| 4249 | `ule brique suffit à démarrer — souvent la recherche ` | `ule brique suffit à démarrer, souvent la recherche ` |  |
| 4263 | `e API ou un flux de contenu — WordPress, Webflow, S` | `e API ou un flux de contenu : WordPress, Webflow, S` |  |
| 4267 | ` widget JavaScript ou plugin — sans toucher au desig` | ` widget JavaScript ou plugin, sans toucher au desig` |  |
| 4371 | `rt à trancher au bon moment — quel usage industrialiser, lequel abandonner, quand passer d’une pratique personnelle à un déploiement d’équipe, quand ne rien faire.",` | `rt à trancher au bon moment (quel usage industrialiser, lequel abandonner, quand passer d’une pratique personnelle à un déploiement d’équipe, quand ne rien faire).",` |  |
| 4416 | `ient à n’importe quel poste — responsable administr` | `ient à n’importe quel poste : responsable administr` |  |
| 4450 | `et du contenu de la journée — un cadre ou un manage` | `et du contenu de la journée : un cadre ou un manage` |  |
| 4464 | `plus utilisés en entreprise — ChatGPT, Claude et Gemini — ainsi que les extensi` | `plus utilisés en entreprise (ChatGPT, Claude et Gemini) ainsi que les extensi` |  |
| 4467 | ` 7 à 8 h, une seule personne — jamais un groupe",` | ` 7 à 8 h, une seule personne, jamais un groupe",` |  |
| 4490 | `r, transcripteurs de réunion — sur vos propres compt` | `r, transcripteurs de réunion, sur vos propres compt` |  |

`src/components/roi/v2/ReportView.tsx`

| Ligne | Avant | Après | Note |
| ---: | --- | --- | --- |
| 161 | `votre métier — et il` | `votre métier, et il` |  |
| 175 | `les euros — jamais` | `les euros, jamais` |  |
| 210 | `l&apos;effort — pas par` | `l&apos;effort, pas par` |  |
| 357 | `crédible — vérifiez` | `crédible : vérifiez` |  |

`src/components/roi/v2/ReportEmailForm.tsx`

| Ligne | Avant | Après | Note |
| ---: | --- | --- | --- |
| 122 | `indésirables — et gardez` | `indésirables, et gardez` |  |
| 146 | `cette page — pour le relire` | `cette page, pour le relire` |  |

`src/components/careers/WidgetBuilder.tsx`

| Ligne | Avant | Après | Note |
| ---: | --- | --- | --- |
| 213 | `conserver — c'est gratuit en échange de ça 🙏.` | `conserver : c'est gratuit en échange.` | tiret et émoji |
| 214 | `Please keep it — that's the only thing we ask in return 🙏.` | `Please keep it: that's the only thing we ask in return.` | même phrase en anglais |
| 221 | `"Format 1 — iframe (le plus simple)" : "Format 1 — iframe (simplest)"` | `"Format 1 : iframe (le plus simple)" : "Format 1: iframe (simplest)"` |  |
| 235 | `"Format 2 — script (auto-redimensionné)" : "Format 2 — script (auto-resizing)"` | `"Format 2 : script (auto-redimensionné)" : "Format 2: script (auto-resizing)"` |  |

`src/app/[locale]/espace-formateur/sessions/[id]/page.tsx`

| Ligne | Avant | Après | Note |
| ---: | --- | --- | --- |
| 155 | `.join(" — ")` | `.join(", ")` | lieu affiché dans la vue 2027 |

`src/components/espace-formateur/AvisBilanForm.tsx`

| Ligne | Avant | Après | Note |
| ---: | --- | --- | --- |
| 55 | `"—"` | `"Sans note"` | le nom accessible dit déjà « Pas de note » |

`src/components/espace-formateur/EmargementGroupe.tsx`

| Ligne | Avant | Après | Note |
| ---: | --- | --- | --- |
| 247 | `{d.jourLisible} — {d.demiJourneeLisible}` | `{d.jourLisible}, {d.demiJourneeLisible}` |  |
| 580 | `` `Contresignature — ${ `` | `` `Contresignature : ${ `` | nom accessible |
| 584 | `Votre contresignature — {` | `Votre contresignature : {` |  |

## 5. Décisions attendues

1. **h1 et h2** : appliquer l’échelle de la charte partout, ou écrire l’échelle réelle dans la charte ?
2. **Tirets longs** : écrire la règle dans la charte, et l’appliquer ou non aux textes légaux et au catalogue des formations ? Changer un tiret des CGV change l’empreinte scellée à la signature des devis (`src/content/cgv-empreinte.ts`).
3. **Encart Systeme.io et framboise foncé** : écrire la dérogation du 20/12 dans la charte, ou repasser aux couleurs de la charte ?
4. **Espace ressources** : garder deux en-têtes et deux pieds, ou n’en garder qu’un ?
5. **44 px à l’ordinateur** : exiger aussi cette taille pour le pied, les fils d’Ariane et le bandeau cookies ?
6. **Champs et boutons des formulaires** : passer tous les champs au contour de la charte et tous les boutons d’envoi à 56 px ?
