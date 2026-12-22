# Audit SEO et GEO des pages 2027 d'Axion-IA.com

Date : 22/12/2026. Dépôt `will383842/axion-ia`, commit `16f1d551` (`origin/main`). Audit en lecture seule : aucun fichier du site n'est modifié par cette PR, seul ce rapport est ajouté.

Demande de Will : « l'extrême perfection », et la refonte ne doit RIEN faire perdre de ce qui est déjà en place.

## 0. Cadre

### 0.1 Périmètre

Toutes les pages publiques qui ont une version 2027 (dossiers `_v2027` sous `src/app/[locale]` et hors locale), allumées ou non. L'interrupteur `src/lib/refonte/pages.ts` porte 119 clés : 80 à « nouvelle » (version 2027 en ligne), 39 à « ancienne » (version 2027 éteinte, visible en aperçu admin).

### 0.2 Sources lues

- Norme : `axion-plans-prive`, branche `refonte-2027`, `refonte-2027/12-seo-geo/NORME-SEO-GEO-PAGE.md` (points N1 à N36, § 0 bis et 0 ter), `ALIGNEMENT-SEO-OUTIL-16-12.md`, `A-REPORTER-DANS-LE-CODE.md` ; branche `main`, `refonte-2027/BRIEF-QUALITE-FABLE.md`.
- Code : `src/lib/seo.ts`, `src/lib/seo/*`, `src/app/sitemap.ts`, `src/app/robots.ts`, `src/app/_llms/*`, `src/lib/refonte/*`, `next.config.ts`, `src/i18n/routing.ts`, les `page.tsx` et les dossiers `_v2027`.

### 0.3 Méthode

1. **Rendu des deux versions.** Le site a été lancé en local (`next dev`, base factice `stub.invalid`, `NEXT_PUBLIC_SITE_URL=https://axion-ia.com`). 211 adresses ont été demandées deux fois, avec l'agent utilisateur de Googlebot et sans JavaScript : une fois avec toutes les clés à « ancienne » (état A), une fois avec toutes les clés à « nouvelle » (état N). L'interrupteur a été changé sur le disque le temps du relevé, puis remis ; il n'est pas dans cette PR.
2. **Mesure automatique** sur le HTML initial de chaque adresse : title, description, canonical, hreflang, robots, Open Graph, Twitter, H1, plan des titres, nœuds JSON-LD (types, `@id`, champs), questions du `FAQPage` comparées au texte visible, repliables, bloc `[data-en-bref]`, `time[datetime]`, mots de `<main>` (total, et visibles sans ouvrir un repliable), images (alt, dimensions, priorité), liens internes avec leurs ancres. Le script reprend celui de l'annexe A de la norme, étendu.
3. **Liens** : 262 cibles internes des pages 2027 ont été demandées une à une (statut, redirection).
4. **Lecture du code** des deux versions, famille par famille, pour dater chaque écart à une ligne.
5. **Rendu téléphone** (Chromium, 390 × 844) de 42 pages dans l'état réel du jour : élément LCP et décalages de mise en page.

### 0.4 Limites, à garder en tête en lisant les notes

- **Le site en ligne n'était pas joignable** depuis la session (refus du réseau). Rien n'a été mesuré en production. Ce qui est dit « en ligne » veut dire : la clé est à « nouvelle » dans `pages.ts` au commit `16f1d551`.
- **Base factice.** Les pages nourries par la base (articles de blog, actualités, avis, fiches de galerie, collaborateurs, communiqués) sont vides ou en 404 dans le relevé. Elles sont jugées par le code, et c'est écrit à chaque fois.
- **Serveur de développement.** Aucune mesure de temps (LCP, INP, TBT) n'est valable ici, et aucune n'est donnée. La taille du `<head>` n'est pas celle de la production (la CSS n'y est pas en ligne). Le poids du JavaScript par route n'a pas été mesuré (pas de construction complète).
- Les comptes de liens entrants portent sur les 211 adresses relevées, pas sur tout le site.
- Aucun chiffre de trafic, de position ou de citation par les IA n'est donné : je n'y ai pas accès.

### 0.5 Barème des notes

Chaque page part de 10, en SEO et en GEO, et perd des points par défaut constaté. Arrondi au demi-point.

- **SEO** : title hors 30-60 caractères, marque absente ou doublée, séparateur « | » ou « — » : −0,5 (−1 au-delà de 65) · description hors 120-158 : −0,5 (−1 sous 100, ou gabarit presque identique entre pages sœurs) · canonical faux ou absent : −2 · hreflang autre que `fr` + `x-default` : −1 · H1 différent de 1 : −2 ; saut de niveau : −0,5 · mot-clé principal de l'ancienne page sorti du title ET du H1 : −1 · type JSON-LD utile perdu : −1 par type, plafond −2,5 ; `ImageObject` ou `HowTo` retiré : −0,5 en tout · JSON-LD non conforme au visible : −1,5 · fil d'Ariane manquant ou différent du `BreadcrumbList` : −1 · liens : moins de 3 dans `<main>` −0,5 ; lien cassé ou redirigé −1 ; `?depuis=` −0,5 ; ancre générique −0,5 ; plus de la moitié des cibles perdues −0,5 · contenu indexable perdu : 30 à 50 % −0,5 ; plus de 50 % −1 ; question ou H2 à valeur de recherche perdu −0,5 à −1 · image sans `alt` −1, sans dimensions −0,5 · page indexable absente des plans, ou page `noindex` présente : −1 · robots faux : −1,5.
- **GEO** : pas de réponse directe sous le H1 : −1,5 ; bloc « En bref » hors 25-60 mots : −0,5 · aucune question-réponse visible : −1 ; plus de 30 % des questions perdues : −1 · faits non citables : −1 · entité non reliée à `/#organization`, ou offre et prix incohérents avec une autre page : −1 · pas de date visible : −1 ; pas de `dateModified` : −0,5 · contenu perdu : 30 à 50 % −0,75 ; plus de 50 % −1,5 · aucune source externe sur une page de chiffres ou de droit : −0,5 · absence ou erreur dans `llms.txt` : −0,5 · contenu rendu seulement en JavaScript : −2.
- Page technique (`noindex`, espace privé, confirmation) : SEO jugé sur robots, title, H1, absence au plan et absence de JSON-LD de contenu ; GEO « sans objet ».

Une note est un jugement appuyé sur des relevés, pas une mesure. Elle sert à classer et à choisir quoi corriger d'abord.

### 0.6 Décisions de Will respectées (jamais comptées comme fautes)

`WebSite.name` = « Axion-IA » dans le JSON-LD · mots « gratuit » et « partenaires » autorisés · image de partage 1200 × 630 pour les nouvelles images (l'existant en 1200 × 675 est signalé une fois, au socle) · robots des IA autorisés · aucun NOUVEAU `HowTo` (aucun n'a été ajouté : 0 page sur 211) · villes : index seulement si contenu local réel, `FAQPage` non exigé · Grenoble visible et « partout en France ».

---

## 1. Ce que dit le relevé, en une page

**Ce qui est tenu partout dans la version 2027** (211 adresses) : un seul H1 par page ; aucun saut de niveau de titre ; aucune image sans `alt` ; aucun JSON-LD invalide ; une seule `Organization` complète par page (sauf `/fr/galerie`, 2, défaut ancien) ; canonical vers soi sur toutes les pages indexables (les 3 doublons du coaching pointent `/fr/un-a-un`, voulu) ; hreflang `fr` + `x-default` ; aucun `hreflang="en"` ; aucun lien vers `/en/` ; aucun `nofollow` interne ; aucun title en double ; décalage de mise en page nul sur les 42 pages rendues au téléphone.

**Ce que la version 2027 apporte** : le bloc « En bref » `[data-en-bref]` passe de 7 pages à 162 pages indexables sur 166 ; la date visible `time[datetime]` de 53 à 131 pages ; le nœud `WebPage` avec `dateModified` de 51 à 111 pages ; le H1 porte `id="hero-heading"` sur 130 pages (cible du `speakable`) ; les descriptions presque identiques entre pages sœurs tombent de 93 paires à 27.

**Ce que la version 2027 fait perdre**, par ordre de gravité (détail aux § 2 à 4) :

1. **Données structurées retirées** : 21 nœuds `Course` (dont 13 sur des pages déjà en ligne), le `FAQPage` de 50 questions de `/fr/faq`, des `Service`, `ItemList`, `Person`, `WebPageElement`, et le `HowTo` de plusieurs pages, retiré hors de l'essai D21.
2. **Texte indexable** : beaucoup de pages d'offre perdent plus de la moitié de leurs mots (exemples mesurés : `/fr/audit` 2 742 → 708 ; `/fr/implementation` 3 739 → 882 ; `/fr/sites-web-augmentes` 3 957 → 849 ; fiche formation 3 618 → 1 043 ; `/fr/faq` 2 820 → 1 045), avec des questions de FAQ supprimées (fiche formation 11 → 3 ; Journée IA 15 → 8).
3. **Mots-clés sortis du title et du H1** : « PME » sur `/fr/audit`, « automatiser » sur `/fr/implementation`, « individuel » sur `/fr/un-a-un`.
4. **Liens `?depuis=`** : 205 liens `/fr/appel?depuis=…` sur 113 pages 2027, contre la décision du 16/12 (lien nu). Source unique.
5. **Plan d'images** : 76 des 109 images déclarées dans `sitemap-images-services.xml` ne sont plus dans le HTML des pages 2027 (9 dans l'ancienne version).
6. **Liens cassés ou redirigés** nés de la refonte : `/fr/secteurs/collectivites-public` (404) depuis `/fr/pour/administrations`, en ligne ; liens sans `/fr` ; lien vers une 301.
7. **Descriptions en gabarit** sur les fiches du glossaire et des outils IA, là où l'ancienne version donnait une phrase unique par fiche.
8. **`llms.txt`** cite encore l'accroche de l'ancien accueil et ne connaît ni les pages « L'IA pour… » ni les secteurs.

---

## 2. Socle : ce qui touche toutes les pages

Chaque point se corrige une seule fois. Référence `fichier:ligne` au commit `16f1d551`.

### S1. Liens `/fr/appel?depuis=…` (bloquant, en ligne)

- **Constat** : 205 liens vers `/fr/appel?depuis=…` dans `<main>`, sur 113 des pages 2027 relevées ; 3 liens `/fr/appel/apporteur?depuis=…` sur `/fr/devenir-commercial-ia`. L'ancienne version en gardait 34 (`?rdv=…&depuis=…`) sur 12 pages.
- **Règle** : lien nu vers `/fr/appel`, aucun paramètre (Will, 16/12 ; norme § 0 ter, point 1). `robots.txt` ne bloque que `utm_` et `ref=` sur `/appel` : chaque valeur de `depuis` est donc une adresse de plus à explorer.
- **Source** : `src/components/pages-2027/socle/BoutonAppel.tsx:23` : ``const href = `/fr${RDV.href}?depuis=${encodeURIComponent(depuis)}`;``.
- **Correction** : `const href = `/fr${RDV.href}`;` et, sur le `<Link>` de la ligne 26, `className={`${classe} ${classeEvenementAppel(depuis)}`.trim()}` (fonction déjà écrite : `src/lib/appel/evenement-appel.ts`, événement Plausible « Appel clic », aucun JavaScript ajouté). Puis retirer les liens en dur signalés dans les familles (§ 3). Ajouter `BoutonAppel.tsx` et les `Corps.tsx` des dossiers `_v2027` à la liste `BOUTONS` de `tests/unit/seo/une-seule-adresse-appel-h10.spec.ts:22-34` : aujourd'hui ce test ne lit aucun fichier `_v2027`, c'est pourquoi il est resté vert.
- Remarque : l'en-tête 2027 lie `/fr/contact?depuis=entete-ecrire` (`src/components/nav/v2027/nav-registre.ts:237-238`). La règle de Will vise l'appel ; même traitement conseillé (événement Plausible), car ce lien est sur toutes les pages.

### S2. Plan d'images des offres désaccordé des pages 2027 (bloquant, en ligne)

- **Constat** : pour les 41 pages relevées qui figurent dans `/sitemap-images-services.xml`, 109 images sont déclarées ; 76 ne sont plus dans le HTML de la version 2027 (9 dans l'ancienne). Exemples : `/fr` 10 images déclarées absentes ; `/fr/memo-isere` 7 ; `/fr/formations` 6 ; `/fr/journee-ia` 5 ; les 9 briques de mise en place, les 3 niveaux d'audit et `/fr/sites-web-augmentes` 2 chacune (`home-bandeau-team.avif`, `home-founder-william.avif`).
- **Effet** : Google reçoit un plan qui annonce des images qu'il ne trouve pas sur la page ; les nœuds `ImageObject` correspondants ont disparu du JSON-LD (accueil : 16 ; formations : 6…). Règle N30 : la même image dans la page, le JSON-LD et le plan.
- **Source** : manifeste `src/lib/seo/page-images.ts:282` (`PAGE_IMAGES_MANIFEST`), lu par le plan d'images et par `buildPageImageGraphJsonLd`.
- **Correction** : une entrée du manifeste par page 2027, avec les visuels réellement affichés (les `.svg` et `.webp` de `public/refonte/pages/...`), ou retrait de l'entrée quand la page n'a plus de photo. Fichier tenu par PC 3 (alignement § 2) : à annoncer au journal avant d'y toucher. Garder vert `tests/unit/seo/images-declarees-vs-rendues.spec.ts`, et l'étendre aux pages 2027 : il n'a pas vu l'écart.

### S3. Données structurées retirées sans passer par l'essai prévu

- **Constat** : la version 2027 n'ajoute aucun `HowTo` (conforme), mais elle en retire sur `/fr/formations`, `/fr/un-a-un`, `/fr/implementation` et les fiches formation ; elle retire aussi `Course`, `FAQPage`, `Service`, `ItemList`, `Person`, `WebPageElement` sur les pages listées au § 3.
- **Règle** : aucun retrait de JSON-LD dans une PR de refonte sans accord écrit de PC 3 ; le `HowTo` existant se retire par l'essai D21, avec témoin (norme § 0 bis point 6, alignement § 5 point 2).
- **Correction** : rebrancher les générateurs existants page par page (plans du § 3) ; pour les `HowTo` déjà retirés sur des pages en ligne, le déclarer à PC 3 pour qu'il les compte dans son essai. Faire lire les gabarits 2027 par la garde `scripts/seo/garde-jsonld.ts` et son fichier de témoins `scripts/seo/temoins-gabarits.json`.

### S4. `llms.txt` et `llms-full.txt` en retard sur la refonte

- **Accroche** : la 5e ligne de `llms.txt` est « On vous parle d’IA partout. Vous ne savez plus par où commencer. Nous, si. », le H1 de l'ANCIEN accueil. L'accueil en ligne dit « Mettez l’IA au travail chez vous. ». Source : `src/app/_llms/faits-communs.ts:50` (`SLOGAN_LLMS` lit `ACCUEIL.heros`, le contenu de l'ancienne page). Correction : lire le titre du contenu 2027 de l'accueil ; mettre à jour l'attendu de `src/app/_llms/llms-cible.spec.ts:175`.
- **Pages absentes des deux fichiers** alors qu'elles sont en ligne et au plan : les 7 pages `/fr/pour/<public>`, `/fr/secteurs`, `/fr/methodologie`, `/fr/roi`, `/fr/stack-ia`, `/fr/transparence`, `/fr/charte-editoriale`. Correction : une ligne par page dans `src/app/_llms/llms-txt-court.ts` (sections « Mise en place… » et « Ressources de référence », lignes 120 à 148), texte importé du bloc « En bref » de la page, jamais réécrit.
- **Durées** : `llms.txt` dit encore « de 4 heures à 2 jours » (formations) et « (7 à 8 heures) » (coaching), alors que les pages 2027 ne donnent plus de durée. Un moteur d'IA lit donc deux versions. À aligner dans `src/app/_llms/reference.ts` (`OFFRES`, ligne 63 et suivantes).
- Rien d'autre à redire : les 39 adresses de `llms.txt` et les 63 adresses relevées de `llms-full.txt` répondent 200.

### S5. Date visible et `dateModified` qui ne disent pas la même chose

Relevé sur les pages 2027 (règle N25 et N36 : une seule date, celle du contenu) :

| Page                                   | Date visible | `dateModified` du JSON-LD |
| -------------------------------------- | ------------ | ------------------------- |
| `/fr/observatoire-ia`                  | 2026-12-19   | 2026-07-01                |
| `/fr/accessibilite`                    | 2026-05-06   | 2026-10-16                |
| 6 articles de `/fr/centre-aide/<slug>` | 2026-12-19   | 2026-06-08                |

Correction : faire lire la même source aux deux (une entrée par page dans `DATES_EDITORIALES`, `src/lib/seo/fraicheur.ts:52-60`), comme le font déjà l'accueil, la Journée IA, `/fr/roi`.

Pages 2027 indexables sans aucune date visible (35 relevées), dont : `/fr/appel`, `/fr/blog`, `/fr/actualites`, `/fr/connaissances`, `/fr/ressources`, `/fr/centre-aide`, `/fr/galerie`, `/fr/equipe`, `/fr/implantations`, les régions et les villes, `/fr/rgpd`, `/fr/politique-deplacement`, `/fr/avis/charte`, `/fr/presse/kit-media`. Les hubs de listes peuvent s'en passer ; `/fr/equipe` et `/fr/implantations` l'avaient ou devraient l'avoir.

### S6. Page 404 : title doublé (défaut ancien, non corrigé par la refonte)

Une adresse inconnue à un seul segment rend « Page introuvable · Axion-IA.com » (31 caractères). Mais un `notFound()` appelé depuis une page existante rend « Page introuvable · Page not found · Axion-IA.com · Axion-IA.com » (63 caractères), dans les deux versions : relevé sur `/fr/ils-parlent-de-nous`, `/fr/retrouvez`, `/fr/appel/annuler`, `/fr/secteurs/btp-immobilier`. Décision de Will du 16/12 : 404 sans titre doublé. Source : `src/app/[locale]/not-found.tsx:26` écrit déjà la marque dans le title, et le gabarit du layout l'ajoute une seconde fois. Correction : y écrire « Page introuvable » seul (le gabarit pose « · Axion-IA.com »), sans la partie anglaise. La page 404 de la version 2027 est écrite mais branchée nulle part : la clé `erreur` ne commande rien (détail au § 3.7).

### S7. Méta robots écrite à la main sur 8 pages 2027

Le gabarit rend `<meta name="robots" content="index, follow">` et `<meta name="googlebot" content="index, follow, max-video-preview:-1, max-image-preview:large, max-snippet:-1">`. Huit pages 2027 écrivent leur propre balise (`/fr/secteurs` et ses fiches, `/fr/avis/deposer`, `/fr/avis/charte`, `/fr/galerie`). Le résultat reste indexable ; le défaut est de gabarit (N7 : jamais de `robots` redéclaré). Correction : passer par `buildProductMetadata` (`src/lib/seo.ts:382`).

### S8. Image de partage

148 pages indexables sur 166 déclarent 1200 × 675 (carte `/api/og/carte/...`), 18 déclarent 1200 × 630. Dix pages partagent `/api/og/images/audit-ia` et trois `/api/og/images/implementation-ia`. Décision de Will : 630 pour les nouvelles images, l'existant est aligné par la session images. Rien à faire dans une PR de page ; à suivre : une carte propre par page (point 2 de `A-REPORTER-DANS-LE-CODE.md`).
`twitter:site` est absent des 166 pages (ancien, connu). `og:title` porte la marque sur 129 pages et pas sur 37 : gabarit à unifier (la norme dit : `og:title` = title sans suffixe).

### S9. Sélecteurs `speakable` morts

Les pages 2027 visent `#hero-heading` et `[data-en-bref]`, qui existent. Restent, sur 15 nœuds de pages 2027, des sélecteurs hérités qui ne désignent rien (`.direct-answer`, `#axion-direct-answer`, `[itemprop="text"]`, `.speakable`, `[data-answer]`) : valeurs par défaut de `src/lib/seo/speakable-universal.ts:31-41`. À retirer du défaut ou à remplacer par les deux sélecteurs vivants.

### S10. Élément LCP (rendu téléphone, local, indicatif)

- Sur `/fr/journee-ia` et `/fr/contact`, le plus grand élément peint au premier écran du téléphone est le texte du bandeau de consentement (« Acceptez-vous Microsoft Clarity… »), pas le héros. À vérifier en production : si c'est aussi le cas, le LCP de ces pages dépend du bandeau.
- L'image LCP n'a pas `fetchpriority="high"` sur `/fr/formations`, les fiches formation, `/fr/un-a-un`, `/fr/a-propos`, `/fr/equipe/williams`. Sur 166 pages indexables 2027, 50 déclarent une image prioritaire et 116 aucune ; pour beaucoup le LCP est un texte, ce qui est bon pour la vitesse, mais le brief demande que l'image du héros soit l'élément LCP : à trancher une fois.
- `/fr/plan-du-site` déborde en largeur au téléphone (442 px de contenu pour 390). Défaut d'affichage mobile, donc d'ergonomie mobile pour Google.
- Décalage de mise en page : 0 au chargement et au défilement sur les 42 pages. Deux images sans dimensions : `/refonte/pages/ressources/scene-coaching.svg` sur `/fr/galerie`, le portrait du fondateur sur `/fr/appel/apporteur`.

### S11. Mots du brief qualité

- « AXION IA SAS » apparaît dans le texte visible de l'accueil 2027 (réponse « Qui est derrière Axion-IA.com ? »), de `/fr/a-propos`, `/fr/presse`, `/fr/implantations`. Le brief le réserve aux mentions légales et aux CGV. Pour les IA, la raison sociale aide à reconnaître l'entité ; elle est déjà dans `Organization.legalName` et dans `llms.txt`. À trancher par Will : je propose de la garder sur `/fr/a-propos` et `/fr/presse` seulement, et de la sortir de l'accueil et de `/fr/implantations`.
- « Axion-IA » seul : 273 fois dans `/fr/conditions-generales`, 16 dans la politique de confidentialité, 9 dans les mentions légales (textes anciens, repris tels quels).
- Aucune page 2027 relevée ne contient « Diagnostic IA », « Qualiopi » ou « certifié » dans son texte visible. Une description l'a encore (voir § 3.2).

---

## 3. Pages, famille par famille

Chaque bloc suit le même plan : notes, tableau ancienne / 2027, ce qui est perdu, ce qui est gagné, GEO, conseil « visuel avant le texte », plan de correction. « Allumée » : la version 2027 est en ligne. « Éteinte » : elle ne l'est pas encore. « Le relevé » désigne le rendu local des deux versions (§ 0.3).

### 3.1 Accueil, Journée IA, tarifs, appel, audit

Sources : le relevé (états A et N, serveur de dev, base factice, sans JavaScript) et code du dépôt (commit 16f1d551). Chemins relatifs à `axion-ia`. Toutes les clés de la famille sont à `"nouvelle"` dans `src/lib/refonte/pages.ts` (lignes 19 à 25, 39, 103, 149, 150) : ces pages 2027 sont donc allumées. L'en-tête de ce fichier (lignes 6 et 7) dit encore « toutes les autres clés restent à ancienne » : commentaire périmé.

Limites qui jouent ici : pas de mesure de vitesse ; le `<head>` relevé en dev passe de 5 à 7 Ko (A) à 67 à 106 Ko (N) selon la page, chiffre non valable pour la production (à mesurer en ligne face au plafond de 300 Ko) ; le bloc « derniers articles » de l'accueil 2027 est vide (base factice) ; les écrans à jeton répondent 404 sans jeton, ils sont lus dans le code.

---

#### `/fr` · clé `accueil` (allumée)

**Notes : SEO 9/10 · GEO 8/10.** Rien de cassé côté balises ; la page perd son graphe d'images, trois questions, les mots « PME » et « TPE », et son « En bref » descend tout en bas.

| Élément                       | Ancienne                                                                       | 2027                                                            | Verdict                                                |
| ----------------------------- | ------------------------------------------------------------------------------ | --------------------------------------------------------------- | ------------------------------------------------------ |
| title                         | « Axion-IA.com : l’IA concrète pour votre entreprise » (50)                    | « L’IA au travail dans votre entreprise · Axion-IA.com » (52)   | égal : longueur bonne, marque en suffixe               |
| description                   | 157 car.                                                                       | 140 car., cite 1 490 € HT                                       | égal                                                   |
| canonical / robots / hreflang | soi, index, fr + x-default                                                     | identique                                                       | égal                                                   |
| Open Graph et Twitter         | carte `/api/og/carte/page` 1200 × 675                                          | même image, titre sans marque                                   | égal (675 : autre session)                             |
| H1                            | « On vous parle d’IA partout. Vous ne savez plus par où commencer. Nous, si. » | « Mettez l’IA au travail chez vous. »                           | égal : un seul H1, plus court                          |
| plan des titres               | 10 H2, pas de saut                                                             | 10 H2, H3 et H4, pas de saut                                    | égal                                                   |
| JSON-LD                       | WebPage, Service, FAQPage (6), 16 ImageObject                                  | WebPage, Service, ItemList (6), FAQPage (8)                     | dégradé : 16 `ImageObject` retirés, `ItemList` gagné   |
| fil d'Ariane                  | sans objet                                                                     | sans objet                                                      | égal                                                   |
| liens internes de `<main>`    | 37 distincts, 4 avec `?depuis=`                                                | 46 distincts, aucun `?depuis=`                                  | mieux : toutes les cibles gardées, 10 secteurs ajoutés |
| mots de `<main>`              | 1 822 / 1 458 visibles                                                         | 1 766 / 938 visibles                                            | égal en total, moitié repliée                          |
| FAQ visibles                  | 6                                                                              | 8 (texte identique au JSON-LD)                                  | dégradé : 3 questions de l'ancienne perdues            |
| images                        | 16, alt partout, 15 sans dimensions                                            | 24, 9 alt utiles, 15 décoratives (alt vide), dimensions partout | mieux                                                  |
| plans du site                 | `sitemap/pages.xml` et plan d'images                                           | identique                                                       | égal (plan d'images à revoir, voir bas)                |
| `llms.txt`                    | ligne « Accueil : deux portes d’entrée »                                       | ligne inchangée                                                 | dégradé : la ligne décrit l'ancienne page              |

**Perdu ou dégradé** :

- 16 nœuds `ImageObject` (photos AVIF de l'ancienne page). Retrait voulu et cohérent : ces photos ne sont plus à l'écran (`src/app/[locale]/_v2027/jsonld-2027.ts:71-73`). Reste une perte de présence en recherche d'images (portrait de Williams compris).
- Questions disparues : « Combien coûte la Journée IA ? », « Et si l’audit trouve peu de gains ? », « Peut-on automatiser les devis et les relances avec l’IA ? » (ancienne liste : `src/app/[locale]/_accueil/contenu.ts:289-316`). « Par où commencer avec l’IA dans une PME ? » devient « ... dans une entreprise ? ».
- H2 disparus : « Deux façons de commencer avec l’IA dans votre organisation », « Axion-IA.com en bref », « Des implémentations IA sur mesure », « Six raisons concrètes de nous choisir », « Nous accompagnons les entreprises, associations et collectivités dans l’IA » (H3 « TPE », « PME »), « Axion-IA.com intervient dans tous les secteurs d’activité ».
- Mots-clés : « PME » passe de 4 à 0 occurrence dans `<main>`, « TPE » de 2 à 0.
- Mot interdit ajouté : « AXION IA SAS » dans une réponse visible et dans le `FAQPage` (`src/app/[locale]/_v2027/contenu-2027.ts:78`). L'ancienne page ne le disait pas.
- `ItemList` : « Coaching IA un à un » (`contenu-2027.ts:43`) alors que la carte visible dit « Coaching IA ».
- `dateModified` et date visible : 13 décembre 2026 dans A comme dans N. La version 2027 lit la date de la Journée IA (`jsonld-2027.ts:36`, `Corps.tsx:1909`) alors que tout le contenu a changé (maquette du 16/12).

**Gagné** : `ItemList` des six prestations, 8 questions au lieu de 6 avec texte identique au JSON-LD, dix liens vers les secteurs, images toutes dimensionnées, plus aucun `?depuis=`, plus de lien Unsplash.

**GEO** :

- Réponse directe sous le H1 : une phrase courte, sans le nom « Axion-IA.com ». Le bloc `[data-en-bref]` (46 mots, bon) est posé dans la section FAQ, dernière section de la page (`Corps.tsx:1878`). L'ancienne avait un « En bref » de 90 mots en deuxième section.
- Questions : 3 sur 6 perdues (50 %).
- Entités et prix : 1 490 € HT, « jusqu’à 15 personnes », 10 000 € HT, « CGV, art. 47.10 » : cohérents avec les autres pages. Le nœud `Service` de la Journée IA garde l'ancienne description (voir corrections communes).
- Date visible et `dateModified` présentes mais pas mises à jour. Source externe : EUR-Lex. Contenu lisible sans JavaScript.
- `llms.txt` : la ligne « Accueil : deux portes d’entrée » et la question « Par où commencer avec l’IA dans une PME ? » pointent vers `/fr`, qui ne dit plus ni l'un ni l'autre (`src/app/_llms/faits-communs.ts:186`).

**Visuel avant le texte** : garder les cartes et les 40 exemples tels quels, et remonter la phrase « En bref » juste sous le bouton du héros, en une ligne discrète. Les trois questions perdues tiennent dans le repliable de la FAQ existante, sans rien ajouter à l'écran.

**Plan de correction** :

1. `src/app/[locale]/_v2027/contenu-2027.ts:78` · « Axion-IA.com est une start-up française, AXION IA SAS, fondée par Williams Jullin. » · « Axion-IA.com est une start-up française fondée par Williams Jullin. » · mot interdit retiré (visible et JSON-LD).
2. `src/app/[locale]/_v2027/Corps.tsx:1878` · `<p className="bref reponse" data-en-bref>` dans la section FAQ · déplacer ce paragraphe (un seul exemplaire) dans le héros, après le bouton (section ouverte ligne 69) · GEO +0,5.
3. `src/app/[locale]/_v2027/contenu-2027.ts:51-84` · 8 questions · ajouter « Combien coûte la Journée IA ? » et « Peut-on automatiser les devis et les relances avec l’IA ? » (textes de `_accueil/contenu.ts:289` et `:304`, durées retirées), et remettre ligne 53 la question exacte « Par où commencer avec l’IA dans une PME ? » · GEO +1, SEO +0,5, `llms.txt` de nouveau juste.
4. `src/app/[locale]/_v2027/contenu-2027.ts:43` · « Coaching IA un à un » · « Coaching IA » · JSON-LD égal au visible.
5. `src/app/[locale]/_v2027/jsonld-2027.ts:36` et `Corps.tsx:1909` · `DATE_MISE_A_JOUR_JOURNEE_IA` (2026-12-13) · une constante propre à l'accueil 2027, à la date réelle de la dernière modification du texte · date exacte.

---

#### `/fr/journee-ia` · clé `journee-ia` (allumée)

**Notes : SEO 8/10 · GEO 7/10.** Balises et graphe tenus, mais 8 questions sur 15 et un tiers du texte ont disparu, et le nœud `Service` n'a plus la même description que sur les autres pages.

| Élément                       | Ancienne                                                                                                    | 2027                                                                        | Verdict                                                |
| ----------------------------- | ----------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------- | ------------------------------------------------------ |
| title                         | « Journée IA : gains chiffrés, dans vos locaux · Axion-IA.com » (59)                                        | « Journée IA : audit et formation IA chez vous · Axion-IA.com » (59)        | mieux : « audit » et « formation » dans le title       |
| description                   | 132 car.                                                                                                    | 155 car., prix et remboursement                                             | mieux                                                  |
| canonical / robots / hreflang | soi, index, fr + x-default                                                                                  | identique                                                                   | égal                                                   |
| Open Graph et Twitter         | carte `journee-ia` 1200 × 675                                                                               | même image                                                                  | égal                                                   |
| H1                            | « La Journée IA, dans vos locaux : nous regardons comment vous travaillez, puis nous chiffrons vos gains. » | « Journée IA, chez vous : au moins 10 000 € HT de gains identifiés par an » | égal : un seul H1                                      |
| plan des titres               | 10 H2, pas de saut                                                                                          | 8 H2, pas de saut                                                           | dégradé : H2 « article 4 » et « Combien coûte » perdus |
| JSON-LD                       | BreadcrumbList, Service, WebPage, FAQPage (15)                                                              | mêmes quatre types, FAQPage (8)                                             | dégradé : 7 questions de moins au balisage             |
| fil d'Ariane                  | Accueil > La Journée IA                                                                                     | Accueil > Journée IA (visible = JSON-LD)                                    | égal                                                   |
| liens internes de `<main>`    | 22 distincts, 11 avec paramètres                                                                            | 18 distincts, 3 `?depuis=`                                                  | dégradé : 2 cibles perdues, `?depuis=` reste           |
| mots de `<main>`              | 2 243 / 1 319                                                                                               | 1 508 / 749                                                                 | PERDU : 33 % de texte en moins                         |
| FAQ visibles                  | 15                                                                                                          | 8, identiques au JSON-LD                                                    | PERDU : 8 questions sans équivalent                    |
| images                        | 6, alt et dimensions                                                                                        | 17, 6 alt utiles, dimensions partout                                        | égal                                                   |
| plans du site                 | `pages.xml`, plan d'images                                                                                  | identique                                                                   | égal                                                   |
| `llms.txt`                    | 3 lignes                                                                                                    | inchangées                                                                  | dégradé : durées et « prix unique » absents de la page |

**Perdu ou dégradé** :

- Questions disparues (`src/app/[locale]/journee-ia/contenu.ts:301-370`) : « Combien coûte un audit IA pour une PME ? », « Comment calculez-vous les gains identifiés ? », « Combien de temps cela prend-il à nos équipes ? », « Quand recevons-nous le rapport ? », « Et nos données ? », « Nous utilisons déjà ChatGPT : qu’est-ce que la journée change ? », « Est-ce que ça marche dans notre secteur ? », « Faut-il connaître l’IA ? ».
- H2 disparus : « Former ses équipes à l’IA : une mesure au titre de l’article 4 » (avec 3 H3), « Combien coûte la Journée IA ? », « Combien vous coûtent ces heures ? », « La Journée IA, pour quelles organisations ? ».
- Liens perdus : `/fr/prix-audit-ia` (« Le détail du prix ») et `/fr/equipe/williams` (« Le parcours de Williams Jullin », remplacé par `/fr/equipe#carte`, `contenu-2027.ts:342`). `/fr/prix-audit-ia` n'a plus que 2 pages qui la lient.
- Source externe perdue : INSEE (`contenu.ts:161`). Reste EUR-Lex.
- Faits retirés : durées du déroulé (4 h de formation, 2 à 4 h d'audit), délais de remboursement de 30 jours. Retrait voulu d'après le code (`jsonld-2027.ts:4-5` : « aucune durée du déroulé »).
- `Service` : description, `audience` et `alternateName` propres à cette page (`journee-ia/_v2027/jsonld-2027.ts:33`, `:49`, `:54`) alors que `/fr` et `/fr/prix-audit-ia` émettent le même `@id` avec l'ancienne description (`src/lib/seo/journee-ia-service.ts:35`, `:40`, `:49`). Deux textes pour une seule entité.
- Langue : la page dit « partout en France, en français » (`contenu-2027.ts:400-401`, réponse « Où a lieu la Journée IA ? »), le `Service` partagé et `llms.txt` disent « en français ou en anglais » (`src/content/journee-ia-commun.ts:16`).
- Réponse « Combien de personnes... » : elle se termine par « Le texte officiel de l’article 4 : règlement (UE) 2024/1689 », hors sujet dans cette réponse et dans le `FAQPage` (`contenu-2027.ts:375-385`).
- 3 liens `/fr/appel?depuis=...` (`Corps.tsx:186`, `:295`, `:554`).

**Gagné** : title et description plus justes, question « Qu’est-ce que la Journée IA ? », prix TTC (1 788 €), FAQ identique au JSON-LD, liens `/fr/tarifs` et `/fr/cartographie`.

**GEO** :

- « En bref » de 52 mots, juste après le héros, bon. Il est dans un `<details>` fermé au téléphone (`Corps.tsx:189`) : présent dans le HTML, replié pour un rendu mobile.
- 53 % des questions perdues ; texte en baisse de 33 %.
- Prix 1 490 € HT, 15 personnes, 10 000 € HT, CGV 47.10 : cohérents avec accueil, tarifs et prix. Formule de remboursement en trois variantes proches, toutes vraies entre elles.
- Date visible (16 décembre 2026) et `dateModified` égales. Lisible sans JavaScript.
- `llms.txt` : « prix unique », « 2 à 250 salariés », « formation de 4 h » ne sont plus sur la page.

**Visuel avant le texte** : garder les quatre temps illustrés, et loger les huit questions perdues sous « Autres questions », déjà replié au téléphone. La section « article 4 » peut devenir une légende de deux lignes sous le visuel de la formation, avec le lien EUR-Lex.

**Plan de correction** :

1. `src/app/[locale]/journee-ia/_v2027/contenu-2027.ts:356-405` · 8 questions · ajouter après la ligne 405 les huit questions listées ci-dessus, réponses reprises de `journee-ia/contenu.ts:301-370` sans les durées retirées · SEO +1, GEO +1.
2. `src/app/[locale]/journee-ia/_v2027/contenu-2027.ts:363-365` · réponse « Combien coûte la Journée IA ? » sans lien · ajouter `liens: [{ texte: "le prix d’un audit IA", href: "/fr/prix-audit-ia" }]` et la phrase « Le détail : le prix d’un audit IA. » · lien entrant rendu.
3. `src/app/[locale]/journee-ia/_v2027/contenu-2027.ts:342` · un seul lien `/fr/equipe#carte` · ajouter le lien « Le parcours de Williams Jullin » vers `/fr/equipe/williams` · cible rendue.
4. `src/app/[locale]/journee-ia/_v2027/jsonld-2027.ts:40-64` · `buildServiceJsonLd` local · appeler `buildJourneeIaServiceJsonLd()` (`src/lib/seo/journee-ia-service.ts:25`) après avoir aligné `DESCRIPTION_SERVICE_JOURNEE_IA` (`src/content/journee-ia-commun.ts:188`) sur le texte 2027 · une seule description par `@id`, GEO +1.
5. `src/app/[locale]/journee-ia/_v2027/contenu-2027.ts:375-385` · phrase « Le texte officiel de l’article 4... » dans la réponse sur le nombre de personnes · la déplacer dans une question « La formation répond-elle à l’article 4 de l’AI Act ? » · réponse propre, H2 perdu compensé.
6. Liens d'appel : voir corrections communes (SEO +0,5).

---

#### `/fr/tarifs` · clé `tarifs` (allumée)

**Notes : SEO 9/10 · GEO 9/10.** Bonne refonte ; restent trois questions perdues et les deux liens à paramètre.

| Élément                       | Ancienne                                                               | 2027                                                                  | Verdict                                    |
| ----------------------------- | ---------------------------------------------------------------------- | --------------------------------------------------------------------- | ------------------------------------------ |
| title                         | « Tarifs Axion-IA.com · La Journée IA, le reste sur devis écrit » (61) | « Tarifs IA entreprise : toutes nos prestations · Axion-IA.com » (60) | mieux : 60, marque en suffixe              |
| description                   | 129 car.                                                               | 146 car.                                                              | mieux                                      |
| canonical / robots / hreflang | soi, index, fr + x-default                                             | identique                                                             | égal                                       |
| Open Graph et Twitter         | carte `tarifs`                                                         | même image                                                            | égal                                       |
| H1                            | « La Journée IA : 1 490 € HT »                                         | « Tarifs IA entreprise : des prix clairs, des gains concrets »        | mieux : le mot « tarifs » entre dans le H1 |
| plan des titres               | 8 H2                                                                   | 5 H2, 6 H3, pas de saut                                               | égal                                       |
| JSON-LD                       | CollectionPage, ItemList, BreadcrumbList, FAQPage (7)                  | mêmes types, `mainEntity` et `breadcrumb` reliés, FAQPage (8)         | mieux                                      |
| fil d'Ariane                  | Accueil > Tarifs                                                       | identique, visible = JSON-LD                                          | égal                                       |
| liens internes de `<main>`    | 10 distincts                                                           | 12 distincts, 2 `?depuis=`                                            | égal : aucune cible perdue                 |
| mots de `<main>`              | 1 141 / 782                                                            | 915 / 427                                                             | égal (baisse de 20 %)                      |
| FAQ visibles                  | 7                                                                      | 8, identiques au JSON-LD                                              | dégradé : 3 questions perdues              |
| images                        | 0                                                                      | 4 décoratives, dimensions présentes                                   | égal                                       |
| plans du site                 | `pages.xml`                                                            | identique                                                             | égal                                       |
| `llms.txt`                    | 1 ligne                                                                | inchangée, encore vraie                                               | égal                                       |

**Perdu ou dégradé** :

- Questions disparues : « Combien coûte une formation IA pour une PME ? », « Combien coûte une automatisation IA pour une PME ? », « Y a-t-il un engagement dans la durée ? ». Les deux premières disparaissent aussi de `/fr/prix-audit-ia`.
- H2 devenus H3 de cartes : « Formations IA en entreprise », « Coaching IA 1-to-1 » (avec « Collaborateur · 1 jour », « Dirigeant · 1 jour », « Coaching régulier 1-to-1 »), « Audit IA approfondi », « Implémentation IA », « Plateforme web augmentée à l'IA ».
- Lien CGV sans ancre : `/fr/conditions-generales` (`tarifs/_v2027/contenu-2027.ts:161`) alors que l'accueil et la Journée IA visent `#article-47`.
- 2 liens `?depuis=` (`tarifs/_v2027/Corps.tsx:170`, `:292`).

**Gagné** : « En bref » de 38 mots, date visible, `ItemList` reliée à la page, H1 sur le bon mot-clé.

**GEO** : « En bref » bon mais dans un `<details>` fermé (`Corps.tsx:173`) ; 8 questions visibles ; prix, 15 personnes et remboursement cohérents avec les pages sœurs ; date du 16 décembre 2026 visible et dans le JSON-LD ; lisible sans JavaScript ; 43 % des questions de l'ancienne page perdues.

**Visuel avant le texte** : les six cartes suffisent à l'écran. Les deux questions de prix (« formation », « automatisation ») vont dans la FAQ repliée, une phrase chacune, avec le lien vers la page de l'offre.

**Plan de correction** :

1. `src/app/[locale]/tarifs/_v2027/contenu-2027.ts:180-208` · 8 questions · ajouter « Combien coûte une formation IA pour une PME ? » et « Combien coûte une automatisation IA pour une PME ? » (réponses de l'ancienne page, sur devis écrit) · GEO +1, SEO +0,5.
2. `src/app/[locale]/tarifs/_v2027/contenu-2027.ts:161` · `href: "/conditions-generales"` · `href: "/conditions-generales#article-47"` · lien précis.
3. Liens d'appel : voir corrections communes.

---

#### `/fr/appel` · clé `appel` (allumée)

**Notes : SEO 8/10 · GEO 8,5/10.** Page plus riche qu'avant, mais le title et le H1 ne portent plus « IA » ni « gratuit », et le nœud `Service` a disparu.

| Élément                       | Ancienne                                                            | 2027                                      | Verdict                                                    |
| ----------------------------- | ------------------------------------------------------------------- | ----------------------------------------- | ---------------------------------------------------------- |
| title                         | « Diagnostic IA gratuit : par où commencer · Axion-IA.com » (55)    | « Réserver un appel · Axion-IA.com » (32) | dégradé : dans les bornes, mais sans « IA » ni « gratuit » |
| description                   | 153 car.                                                            | 141 car.                                  | égal                                                       |
| canonical / robots / hreflang | soi, index, fr + x-default                                          | identique                                 | égal                                                       |
| Open Graph et Twitter         | `/api/og/images/diagnostic-ia`                                      | `/api/og/carte/page/appel`                | égal                                                       |
| H1                            | « Diagnostic IA gratuit : 45 minutes pour savoir par où commencer » | « Réserver un appel »                     | dégradé : mot interdit retiré (bien), mot-clé « IA » perdu |
| plan des titres               | 2 H2                                                                | 3 H2, pas de saut                         | mieux                                                      |
| JSON-LD                       | Service, BreadcrumbList                                             | BreadcrumbList, WebPage, FAQPage (6)      | dégradé : `Service` PERDU ; `WebPage` et `FAQPage` gagnés  |
| fil d'Ariane                  | Accueil > Réserver un appel                                         | identique                                 | égal                                                       |
| liens internes de `<main>`    | 5 distincts                                                         | 9 distincts, aucun `?depuis=`             | mieux                                                      |
| mots de `<main>`              | 143 / 143                                                           | 485 / 335                                 | mieux                                                      |
| FAQ visibles                  | 0                                                                   | 6, identiques au JSON-LD                  | mieux                                                      |
| images                        | 0                                                                   | 2 décoratives                             | égal                                                       |
| plans du site                 | `pages.xml`                                                         | identique                                 | égal                                                       |
| `llms.txt`                    | ligne « Un échange »                                                | inchangée, vraie                          | égal                                                       |

**Perdu ou dégradé** : nœud `Service` (ancien nom « Diagnostic IA · Axion-IA.com », mot interdit : sa forme ne doit pas revenir telle quelle) ; durée « 45 minutes » (3 mentions) retirée, aucun fait chiffré ne reste ; aucune date visible (pas de `<time>`), alors que `dateModified` vaut 2026-12-19 (`appel/_v2027/contenu-2027.ts:11`) ; « En bref » de 24 mots, sans le nom de l'entreprise (`contenu-2027.ts:113-114`).

**Gagné** : mot « Diagnostic IA » retiré du title, du H1 et du H2 ; 6 questions ; liens vers presse, carrières, équipe ; porte « Décrire d’abord mon besoin ».

**GEO** : réponse directe sous le H1 présente mais courte (24 mots) ; 6 questions visibles ; `WebPage` relié à l'organisation ; pas de date visible ; lisible sans JavaScript ; `llms.txt` juste.

**Visuel avant le texte** : le calendrier reste le sujet de l'écran. La date de mise à jour tient en une ligne grise sous la FAQ, et la phrase d'en-tête peut nommer Axion-IA.com sans s'allonger d'une ligne.

**Plan de correction** :

1. `src/app/[locale]/appel/_v2027/contenu-2027.ts:110` · `TITRE_META = "Réserver un appel"` · `"Appel gratuit : par où commencer avec l’IA"` (title servi : « Appel gratuit : par où commencer avec l’IA · Axion-IA.com », 57 car.) · SEO +1. Le H1 « Réserver un appel » peut rester.
2. `src/app/[locale]/appel/_v2027/contenu-2027.ts:113-114` · « Un échange, en visio ou par téléphone, gratuit et sans engagement, pour voir où votre entreprise peut gagner du temps et de la marge. » (24 mots) · « Un échange avec Axion-IA.com, en visio ou par téléphone, gratuit et sans engagement, pour voir où l’IA peut faire gagner du temps et de la marge à votre entreprise. » (29 mots) · GEO +0,5.
3. `src/app/[locale]/appel/_v2027/jsonld-2027.ts:7-17` · `WebPage` seul · ajouter un `Service` par `buildServiceJsonLd` : `name` « Premier échange avec Axion-IA.com », `serviceType` « Premier échange gratuit, en visio ou par téléphone », `providerId` `https://axion-ia.com/#organization`, sans `Offer` ni durée · SEO +1.
4. `src/app/[locale]/appel/_v2027/Corps.tsx:145` (sous la FAQ, près de `PIED_FAQ`) · aucune date · ajouter « Page mise à jour le `<time dateTime={DATE_MAJ_ISO}>`19 décembre 2026`</time>` » avec les constantes de `contenu-2027.ts:11-12` · GEO +1.

---

#### `/fr/appel/apporteur`, `/fr/appel/demande-diagnostic`, `/fr/appel/reserver`, `/fr/appel/confirme`, `/fr/appel/annuler`, `/fr/appel/reporter` · clés `appel`, `appel-annuler`, `appel-reporter` (allumées)

**Notes : SEO 9,5/10 · GEO sans objet.** Écrans techniques bien fermés aux moteurs ; un seul défaut de forme sur deux titles.

| Élément                     | Ancienne                                                                                                            | 2027                                                                                                                                                                 | Verdict                     |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------- |
| robots                      | `noindex, nofollow` partout                                                                                         | `/apporteur`, `/annuler`, `/reporter` : inchangé ; `/reserver` et `/confirme` : `noindex, follow` ; `/demande-diagnostic` : `noindex, follow`, canonique `/fr/appel` | égal : toutes hors index    |
| title                       | « Confirmer votre rendez-vous · Axion-IA.com », etc.                                                                | « Vos coordonnées \| Axion-IA.com », « Votre échange est réservé \| Axion-IA.com »                                                                                   | dégradé : séparateur « \| » |
| statut relevé               | `/reserver` : 307 vers `/fr/appel?rdv=projet` ; `/confirme`, `/annuler`, `/reporter` : 404 sans jeton               | identique                                                                                                                                                            | égal                        |
| `/fr/appel/apporteur`       | 200, noindex, H1 unique, 189 mots                                                                                   | identique (même code, `appel/[type]/page.tsx:59-65`)                                                                                                                 | égal                        |
| JSON-LD de contenu          | aucun                                                                                                               | aucun                                                                                                                                                                | égal                        |
| plans du site, `robots.txt` | absents des plans ; `/*/appel/reserver`, `/reporter`, `/annuler`, `/confirme` interdits (`src/app/robots.ts:78-81`) | identique                                                                                                                                                            | égal                        |

**Perdu ou dégradé** : séparateur « | » dans deux titles (`src/app/[locale]/appel/_v2027/meta-2027.ts:25` et `:30`). La page 404 sert le title doublé « Page introuvable · Page not found · Axion-IA.com · Axion-IA.com » (défaut connu, A et N).
**Gagné** : `follow` sur les écrans 2 et 3.
**GEO** : sans objet.
**Visuel avant le texte** : rien à ajouter, ces écrans ne portent pas de contenu à indexer.
Non vérifié : le rendu 2027 de `/annuler`, `/reporter` et `/confirme` avec jeton (404 sans jeton dans le relevé) ; robots et titles lus dans `appel/annuler/page.tsx:62-63`, `appel/reporter/page.tsx:71-72`, `appel/_v2027/meta-2027.ts:24-32`.

---

#### `/fr/audit` · clé `audit` (allumée)

**Notes : SEO 5,5/10 · GEO 7,5/10.** C'est la régression la plus lourde de la famille : « PME » sort du title et du H1, trois quarts du texte et 22 liens partent, et le graphe d'images décrit des images qui ne sont plus sur la page.

| Élément                       | Ancienne                                                                                             | 2027                                                                | Verdict                                                                                       |
| ----------------------------- | ---------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| title                         | « Audit IA PME : où gagner du temps avec l’IA · Axion-IA.com » (58)                                  | « Audit IA en entreprise : où gagner du temps · Axion-IA.com » (58) | PERDU : « PME »                                                                               |
| description                   | 144 car., « votre PME »                                                                              | 149 car., sans « PME »                                              | dégradé                                                                                       |
| canonical / robots / hreflang | soi, index, fr + x-default                                                                           | identique                                                           | égal                                                                                          |
| Open Graph et Twitter         | `/api/og/images/audit-ia`                                                                            | même image                                                          | égal                                                                                          |
| H1                            | « Audit IA pour PME : où l’IA vous fait gagner du temps »                                            | « Audit IA en entreprise : où gagner du temps. »                    | PERDU : « PME »                                                                               |
| plan des titres               | 14 H2, pas de saut                                                                                   | 8 H2, pas de saut                                                   | dégradé                                                                                       |
| JSON-LD                       | BreadcrumbList, WebPageElement, FAQPage (9), Service, CollectionPage, ItemList, 4 ImageObject, HowTo | mêmes types sauf `WebPageElement` ; FAQPage (7)                     | dégradé : `WebPageElement` et `primaryImageOfPage` perdus, 4 ImageObject sans image à l'écran |
| fil d'Ariane                  | Accueil > Audit IA                                                                                   | identique                                                           | égal                                                                                          |
| liens internes de `<main>`    | 32 distincts                                                                                         | 13 distincts, 2 `?depuis=`                                          | PERDU : 22 cibles sur 31 (70 %)                                                               |
| mots de `<main>`              | 2 742 / 2 268                                                                                        | 708 / 353                                                           | PERDU : 74 % de texte en moins                                                                |
| FAQ visibles                  | 9                                                                                                    | 7, identiques au JSON-LD                                            | PERDU : 5 questions sur 9                                                                     |
| images                        | 17, alt partout, plusieurs sans dimensions                                                           | 5 décoratives, dimensions présentes                                 | dégradé : plus aucune image décrite                                                           |
| plans du site                 | `pages.xml`, plan d'images                                                                           | identique                                                           | égal (plan d'images à revoir)                                                                 |
| `llms.txt`                    | ligne « Audit IA »                                                                                   | inchangée, encore vraie (« 3 à 5 priorités » est sur la page)       | égal                                                                                          |

**Perdu ou dégradé** :

- « PME » : 21 occurrences dans `<main>` puis 0 ; « TPE » : 8 puis 0. Le mot-clé « audit IA PME » n'est plus servi par aucune balise de cette page.
- Questions disparues : « Comment démarre un audit IA avec Axion-IA.com ? », « Axion-IA.com peut-elle facturer en France ? », « Que faire si je ne sais pas par où commencer avec l'IA ? », « Que contient un audit IA pour une PME ? », « Combien coûte un audit IA pour une PME ? ».
- H2 disparus : « Un audit IA rigoureux et complet. » (méthode en 8 étapes), « Ce qu'un audit IA vous apporte, concrètement. » (5 H3 : vision, cas d'usage, gains chiffrés, décisions, feuille de route), « Un partenaire qui couvre toute la chaîne IA, de bout en bout. », « Des projets livrés, pour les PME et les TPE » (8 cas), « Le bon moment, c'est maintenant », « Et après l'audit, on exécute avec vous », « Votre entreprise présentée sur Axion-IA.com ».
- Liens perdus : les 18 régions (`/fr/implantations/<région>`), `/fr/formations` (« Formations IA »), `/fr/un-a-un` (« Coaching IA 1-to-1 »), `/fr/sites-web-augmentes` (« Sites web & SaaS IA »), `/fr/visibilite-entreprise`. Liens entrants dans le relevé : 64 pages liaient `/fr/audit` depuis leur `<main>` dans A, 35 dans N.
- JSON-LD : `buildPageImageGraphJsonLd` est gardé (`src/app/[locale]/audit/_v2027/jsonld-2027.ts:77`) et émet 4 `ImageObject` (`src/lib/seo/page-images.ts:582` et suivantes) ; aucune de ces 4 images n'est dans le HTML 2027 (0 balise `<img>` sur 4). Le commentaire du code dit que ce maintien attend l'essai D21.
- `WebPageElement` (porteur de `speakable` sur `h1`) retiré ; `speakable` reste sur `CollectionPage`. `primaryImageOfPage` retiré de `CollectionPage`.
- `HowTo` gardé et réécrit sur trois étapes visibles : conforme à la décision.
- 2 liens `?depuis=` (`audit/_v2027/pieces.tsx:39` et `:150`).

**Gagné** : « En bref » de 44 mots, date et auteur visibles, `datePublished` et `dateModified`, liens vers les trois niveaux avec ancres claires, lien « Le prix d’un audit ».

**GEO** : « En bref » présent, dans un `<details>` ouvert à l'ordinateur par la feuille de style seulement (`pieces.tsx:51`, `public/refonte/pages/audit.css:370`) ; définition citable en première question ; 56 % des questions perdues et 74 % du texte ; `Service` relié à l'organisation ; date du 19 décembre 2026 ; aucune source externe et presque plus de faits chiffrés (ni durée, ni étape datée).

**Visuel avant le texte** : la page peut rester courte à l'écran si les 8 étapes de la méthode reviennent en liste numérotée dans un repliable sous « Du premier échange à votre plan chiffré », et les 18 régions en liste de liens dans un repliable sous « Partout en France » (même procédé que « Cet audit, près de chez vous » des pages de niveau). Les cinq questions perdues vont dans la FAQ repliée.

**Plan de correction** :

1. `src/app/[locale]/audit/_v2027/contenu-2027.ts:35` · `titreMeta: "Audit IA en entreprise : où gagner du temps"` · `"Audit IA PME : où gagner du temps avec l’IA"` (title servi 58 car., celui de l'ancienne page) · SEO +1.
2. `src/app/[locale]/audit/_v2027/contenu-2027.ts:40` · H1 « Audit IA en entreprise : où gagner du temps. » · `{ avant: "Audit IA pour PME et entreprises : où ", accent: "gagner", apres: " du temps." }` · mot-clé rendu au H1.
3. `src/app/[locale]/audit/_v2027/contenu-2027.ts:36-37` · description sans « PME » · « Audit IA pour PME, ETI et collectivités : nous repérons les tâches que l’IA peut prendre et les chiffrons en heures et en euros. Sur devis écrit. » (145 car.).
4. `src/app/[locale]/audit/_v2027/contenu-2027.ts:122-150` · 7 questions · ajouter « Que contient un audit IA pour une PME ? », « Combien coûte un audit IA pour une PME ? » (réponse courte et lien `/fr/prix-audit-ia`), « Comment démarre un audit IA avec Axion-IA.com ? », « Que faire si je ne sais pas par où commencer avec l’IA ? » · SEO +1, GEO +1.
5. `src/app/[locale]/audit/_v2027/contenu-2027.ts:117-120` · bloc « Partout en France » avec un seul lien « Voir les villes » · ajouter un repliable listant les 18 régions (mêmes adresses que l'accueil 2027) et, dans les liens de fin (`HUB.fin.liens`, passée à `Nuit` dans `Corps.tsx:674`), `/fr/formations`, `/fr/un-a-un`, `/fr/sites-web-augmentes` · SEO +0,5.
6. `src/app/[locale]/audit/_v2027/contenu-2027.ts:108-116` et `Corps.tsx` (section « Du premier échange... ») · 3 étapes · ajouter en repliable la méthode en 8 étapes et les 5 apports de l'ancienne page (texte de l'ancienne `audit/page.tsx` et de ses composants `src/components/services/audit/`) · SEO +1, GEO +1,5 si le total repasse au-dessus de 1 900 mots, +0,75 au-dessus de 1 400.
7. `src/app/[locale]/audit/_v2027/jsonld-2027.ts:77-78` · 4 `ImageObject` d'images absentes · soit réafficher au moins l'infographie « 8 étapes » dans le repliable du point 6 (le graphe redevient vrai), soit retirer le graphe avec l'accord de PC 3 (garde O3, essai D21) · SEO +0,5.
8. Liens d'appel : voir corrections communes.

---

#### `/fr/audit/cible`, `/fr/audit/strategique-pme`, `/fr/audit/strategique-eti` · clé `audit-niveau` (allumée)

**Notes : SEO 8/10 · GEO 8/10.** Le double `FAQPage` est corrigé et les balises sont intactes ; le texte baisse de 40 % et les questions des pages PME et ETI ont presque toutes changé.

| Élément                       | Ancienne                                                                                                                                                                                                     | 2027                                                                                                                                                               | Verdict                                                                 |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------- |
| title                         | 59 / 58 / 60 car.                                                                                                                                                                                            | identiques                                                                                                                                                         | égal                                                                    |
| description                   | 147 / 157 / 149 car.                                                                                                                                                                                         | identiques                                                                                                                                                         | égal                                                                    |
| canonical / robots / hreflang | soi, index, fr + x-default                                                                                                                                                                                   | identique                                                                                                                                                          | égal                                                                    |
| Open Graph et Twitter         | carte par page                                                                                                                                                                                               | même image                                                                                                                                                         | égal                                                                    |
| H1                            | cible : « Audit IA d’un service : un plan chiffré en main » ; PME : « Audit stratégique IA pour PME : décider avec un plan chiffré » ; ETI : « Audit IA ETI et grand groupe : décider avec un plan chiffré » | cible : identique ; PME : « Audit stratégique IA : un plan chiffré pour la direction. » ; ETI : « Audit IA ETI et grands groupes : décider avec un plan chiffré. » | dégradé sur PME : « pour PME » sort du H1                               |
| plan des titres               | 11 H2                                                                                                                                                                                                        | 10 H2, pas de saut                                                                                                                                                 | égal                                                                    |
| JSON-LD                       | BreadcrumbList, 2 FAQPage, Service, HowTo, WebPage, 2 ImageObject                                                                                                                                            | BreadcrumbList, 1 FAQPage, WebPage, Service, HowTo                                                                                                                 | mieux pour le doublon ; 2 `ImageObject` et `primaryImageOfPage` retirés |
| fil d'Ariane                  | Accueil > Audit IA > Audit Ciblé                                                                                                                                                                             | Accueil > Audit IA > Audit ciblé (visible = JSON-LD)                                                                                                               | égal                                                                    |
| liens internes de `<main>`    | 71 distincts                                                                                                                                                                                                 | 75 distincts, 2 `?depuis=`                                                                                                                                         | égal : aucune cible perdue                                              |
| mots de `<main>`              | 1 452 / 1 324 / 1 339                                                                                                                                                                                        | 884 / 800 / 801 (352, 332 et 355 visibles)                                                                                                                         | PERDU : 39 à 40 %                                                       |
| FAQ visibles                  | 4                                                                                                                                                                                                            | 4, identiques au JSON-LD                                                                                                                                           | dégradé : 1, 3 et 3 questions remplacées                                |
| images                        | 10 ou 11, plusieurs sans dimensions                                                                                                                                                                          | 4 décoratives, dimensions présentes                                                                                                                                | dégradé : plus d'image décrite                                          |
| plans du site                 | `pages.xml`, plan d'images                                                                                                                                                                                   | identique                                                                                                                                                          | égal                                                                    |
| `llms.txt`                    | absentes                                                                                                                                                                                                     | absentes (la voisine `/fr/audit` y est)                                                                                                                            | égal, à ajouter                                                         |

**Perdu ou dégradé** :

- Cible : question « Combien de temps prend l'audit complet ? » ; H3 « Souveraineté & RGPD » ; H2 « Toutes les informations pratiques », « Les mots clés de cette page, expliqués simplement ».
- PME : « Quelle différence entre 20-50 salariés et 50-250 salariés ? », « Quelle charge interne pendant l'audit ? », « Et après l'audit, comment passer à l'action ? ».
- ETI : « Pourquoi un audit ETI est-il chiffré sur devis ? », « Qu'est-ce qui est remis au board, concrètement ? », « Et pour les groupes très grands (3+ BU, multi-sites, multinational) ? », « Quels secteurs ou conformités spécifiques ? ».
- Durées et délais retirés (« 2 h », « sous 30 jours ») : plus de fait chiffré sur ces pages.
- `HowTo` : chaque étape a le même texte en `name` et en `text` (`audit/_v2027/jsonld-2027.ts:108`), et la description reprend la meta description (`:107`). Gardé, donc pas une faute, mais pauvre.
- 2 liens `?depuis=` par page (`audit/_v2027/Corps.tsx:726` et `:973`).

**Gagné** : un seul `FAQPage` (défaut connu corrigé), « En bref » de 50, 32 et 35 mots, date et auteur visibles, `datePublished`, 49 liens de villes et 10 liens de secteurs gardés dans des repliables.

**GEO** : « En bref » présent (replié au téléphone) ; 4 questions visibles ; `Service` relié à l'organisation ; « sur devis », aucun montant, cohérent avec les tarifs ; date du 19 décembre 2026 ; absentes de `llms.txt` et `llms-full.txt`.

**Visuel avant le texte** : garder l'écran actuel et porter la FAQ de 4 à 7 questions, les nouvelles restant repliées. La durée et la charge interne tiennent dans une légende d'une ligne sous le visuel « Trois étapes ».

**Plan de correction** :

1. `src/app/[locale]/audit/_v2027/contenu-2027.ts:271-287`, `:372-388`, `:477-493` · 4 questions par page · ajouter les questions perdues listées ci-dessus (3 pour PME, 3 pour ETI, 1 pour cible), sans durée ni délai si la règle du registre l'interdit · SEO +0,5, GEO +1.
2. `src/app/[locale]/audit/_v2027/contenu-2027.ts:326` · H1 PME sans « PME » · « Audit stratégique IA pour PME : un plan chiffré pour la direction. » · mot-clé de l'URL rendu au H1.
3. `src/app/[locale]/audit/_v2027/jsonld-2027.ts:108` · `steps: n.etapes.liste.map((t) => ({ name: t, text: t }))` · donner à chaque étape une phrase propre (comme au hub, lignes 62 à 75) · `HowTo` utile.
4. `src/app/_llms/faits-communs.ts` (bloc des offres, près de la ligne 101) · rien sur les niveaux · à demander à PC 3 : une ligne par niveau d'audit · GEO +0,5.
5. Liens d'appel : voir corrections communes.

---

#### `/fr/audit/demande` · clé `audit-demande` (allumée)

**Notes : SEO 9,5/10 · GEO 10/10.** Page nettement améliorée ; seul le lien à paramètre reste à corriger.

| Élément                       | Ancienne                                                   | 2027                                                         | Verdict                     |
| ----------------------------- | ---------------------------------------------------------- | ------------------------------------------------------------ | --------------------------- |
| title                         | « Demander un audit IA : 6 questions · Axion-IA.com » (49) | « Demander un audit IA : six questions · Axion-IA.com » (51) | égal                        |
| description                   | 156 car.                                                   | 148 car.                                                     | égal                        |
| canonical / robots / hreflang | soi, index, fr + x-default                                 | identique                                                    | égal                        |
| Open Graph et Twitter         | carte `audit/demande`                                      | même image                                                   | égal                        |
| H1                            | « Demander un audit IA personnalisé »                      | « Votre audit IA : dites-nous ce que vous voulez gagner »    | égal                        |
| plan des titres               | aucun H2                                                   | 4 H2, pas de saut                                            | mieux                       |
| JSON-LD                       | BreadcrumbList                                             | BreadcrumbList, FAQPage (4), ContactPage                     | mieux                       |
| fil d'Ariane                  | Accueil > Audit IA > Demande                               | identique                                                    | égal                        |
| liens internes de `<main>`    | 3                                                          | 9 distincts, 2 `?depuis=`                                    | mieux, `?depuis=` à retirer |
| mots de `<main>`              | 254                                                        | 545 / 323                                                    | mieux                       |
| FAQ visibles                  | 0                                                          | 4                                                            | mieux                       |
| images                        | 0                                                          | 3 décoratives                                                | égal                        |
| plans du site                 | `pages.xml`                                                | identique                                                    | égal                        |
| `llms.txt`                    | absente                                                    | absente (formulaire)                                         | égal                        |

**Perdu ou dégradé** : le délai de réponse « 48 h » n'est plus écrit ; 2 liens `?depuis=` écrits en dur (`audit/demande/_v2027/Corps.tsx:74`, `audit/_v2027/contenu-2027.ts:548`) et un passé en paramètre (`Corps.tsx:117`).
**Gagné** : « En bref » de 46 mots, FAQ, `ContactPage`, date et auteur.
**GEO** : réponse directe, 4 questions, entité reliée, date visible, lisible sans JavaScript.
**Visuel avant le texte** : le formulaire reste seul à l'écran ; la FAQ repliée suffit.

---

#### `/fr/prix-audit-ia` · clé `prix-audit-ia` (allumée)

**Notes : SEO 8,5/10 · GEO 8/10.** Title enfin sous 60 caractères, mais trois questions de prix et un tiers du texte sont partis, et la réponse de `llms.txt` ne correspond plus à la page.

| Élément                       | Ancienne                                                                    | 2027                                                        | Verdict                                    |
| ----------------------------- | --------------------------------------------------------------------------- | ----------------------------------------------------------- | ------------------------------------------ |
| title                         | « Combien coûte un audit IA pour une entreprise ? · Axion-IA.com » (62)     | « Prix d’un audit IA en entreprise · Axion-IA.com » (47)    | mieux                                      |
| description                   | 152 car., coupée par « … »                                                  | 150 car., complète                                          | mieux                                      |
| canonical / robots / hreflang | soi, index, fr + x-default                                                  | identique                                                   | égal                                       |
| Open Graph et Twitter         | carte `prix-audit-ia`                                                       | même image                                                  | égal                                       |
| H1                            | « Combien coûte un audit IA pour une entreprise ? »                         | « Combien coûte un audit IA ? »                             | égal                                       |
| plan des titres               | 5 H2, 2 H3                                                                  | 3 H2                                                        | dégradé                                    |
| JSON-LD                       | BreadcrumbList, Service, WebPage, FAQPage (7, avec `@id` et `dateModified`) | mêmes types, FAQPage (5, sans `@id` ni `dateModified`)      | dégradé léger                              |
| fil d'Ariane                  | Accueil > Combien coûte un audit IA                                         | Accueil > Audit IA > Prix d’un audit IA (visible = JSON-LD) | mieux : rattachée à l'audit                |
| liens internes de `<main>`    | 5 distincts                                                                 | 10 distincts, 2 `?depuis=`                                  | mieux                                      |
| mots de `<main>`              | 740 / 460                                                                   | 467 / 206                                                   | PERDU : 37 %                               |
| FAQ visibles                  | 7                                                                           | 5, identiques au JSON-LD                                    | PERDU : 3 questions                        |
| images                        | 0                                                                           | 4 décoratives                                               | égal                                       |
| plans du site                 | `pages.xml`                                                                 | identique                                                   | égal                                       |
| `llms.txt`                    | question « Combien coûte un audit IA pour une PME ? »                       | inchangée                                                   | dégradé : réponse fausse pour la page 2027 |

**Perdu ou dégradé** :

- Questions disparues : « Combien coûte une formation IA pour une entreprise ? », « Combien coûte une automatisation IA pour une entreprise ? », « Comment démarrer, avant de décider ? ».
- H2 disparus : « Ce que comprend la Journée IA », « Formation et automatisation : sur devis écrit », « Ce qui fait varier le prix d’une formation ou d’une automatisation » (H3 « Pour une formation », « Pour une automatisation »).
- `llms.txt` répond « 2 à 4 h d’audit le matin, suivies de 4 h de formation l’après-midi, pour 1 490 € HT, prix unique » : aucune de ces durées, ni « prix unique », n'est sur la page 2027 (qui dit « prix forfaitaire », 3 fois).
- Le `Service` émis ici est l'ancienne description partagée (`prix-audit-ia/_v2027/jsonld-2027.ts:24`), différente de celle de `/fr/journee-ia`.
- Lien entrant perdu depuis `/fr/journee-ia`. 2 liens `?depuis=` (`prix-audit-ia/_v2027/Corps.tsx:53`, `:196`).

**Gagné** : title à 47 caractères, « En bref » de 49 mots, fil d'Ariane sous « Audit IA », date et auteur visibles.

**GEO** : réponse directe chiffrée (1 490 € HT, jusqu’à 15 personnes) ; 43 % des questions perdues ; texte en baisse de 37 % ; date du 19 décembre 2026 ; prix cohérent avec les autres pages.

**Visuel avant le texte** : un petit tableau à trois lignes (Journée IA : 1 490 € HT ; audit approfondi : sur devis ; formation ou mise en place : sur devis) remplace le texte perdu sans alourdir, et les deux questions de prix reviennent dans la FAQ repliée.

**Plan de correction** :

1. `src/app/[locale]/prix-audit-ia/_v2027/contenu-2027.ts:70-91` · 5 questions · ajouter « Combien coûte une formation IA pour une entreprise ? », « Combien coûte une automatisation IA pour une entreprise ? » (liens `/fr/formations`, `/fr/implementation`) et « Comment démarrer, avant de décider ? » · SEO +0,5, GEO +1.
2. `src/app/[locale]/prix-audit-ia/_v2027/Corps.tsx:80` (section « Les autres prestations, chiffrées pour vous ») · cartes seules · ajouter le repliable « Ce qui fait varier le prix » (texte de `prix-audit-ia/contenu.ts`) · SEO +0,5, GEO +0,75.
3. `src/app/_llms/faits-communs.ts` (réponse de référence « Combien coûte un audit IA pour une PME ? ») · durées et « prix unique » · à aligner par PC 3 sur le texte de la page, ou remettre les durées sur la page si elles restent vraies · GEO +0,5.
4. Liens d'appel : voir corrections communes.

---

#### `/fr/cartographie` · clé `cartographie` (allumée)

**Notes : SEO 9/10 · GEO 9/10.** Balises et graphe identiques ; le texte baisse d'un tiers et les réponses de la FAQ sont devenues très courtes.

| Élément                       | Ancienne                                                           | 2027                                                           | Verdict                                           |
| ----------------------------- | ------------------------------------------------------------------ | -------------------------------------------------------------- | ------------------------------------------------- |
| title                         | « Cartographie IA de l’entreprise, sur place · Axion-IA.com » (57) | identique                                                      | égal                                              |
| description                   | 155 car.                                                           | identique                                                      | égal                                              |
| canonical / robots / hreflang | soi, index, fr + x-default                                         | identique                                                      | égal                                              |
| Open Graph et Twitter         | carte `cartographie`                                               | même image                                                     | égal                                              |
| H1                            | « Cartographie IA de l’entreprise : service par service »          | « Cartographie IA de l’entreprise : où gagner temps et marge » | égal                                              |
| plan des titres               | 6 H2                                                               | 7 H2, pas de saut                                              | égal                                              |
| JSON-LD                       | BreadcrumbList, Service, WebPage, FAQPage (6)                      | mêmes types, FAQPage (5)                                       | égal                                              |
| fil d'Ariane                  | Accueil > Cartographie de l’entreprise                             | Accueil > Cartographie (visible = JSON-LD)                     | égal                                              |
| liens internes de `<main>`    | 3 distincts                                                        | 5 distincts, 1 `?depuis=`, `/fr` lié 3 fois                    | égal                                              |
| mots de `<main>`              | 651 / 424                                                          | 416 / 327                                                      | PERDU : 36 %                                      |
| FAQ visibles                  | 6                                                                  | 5, identiques au JSON-LD                                       | dégradé : 1 question perdue, réponses raccourcies |
| images                        | 0                                                                  | 4, dont 1 avec alt, dimensions présentes                       | mieux                                             |
| plans du site                 | `pages.xml`                                                        | identique                                                      | égal                                              |
| `llms.txt`                    | 1 ligne                                                            | inchangée, vraie                                               | égal                                              |

**Perdu ou dégradé** : question « Quand a-t-elle lieu ? » ; réponse à « Par où commencer avec l’IA dans une PME ? » passée de 65 à 16 mots et reformulée « dans une entreprise » (`cartographie/_v2027/contenu-2027.ts:65-66`) ; « Que reçoit-on à la fin ? » passée de 34 à 14 mots (`:69-70`) ; horaires du déroulé et exemple chiffré « 9 450 € » retirés ; « PME » : 2 occurrences puis 0 ; aucun lien vers `/fr/audit` (déjà absent de l'ancienne) ; 1 lien `?depuis=` (`cartographie/_v2027/Corps.tsx:141`).
**Gagné** : « En bref » de 35 mots, liens vers les guides et les outils IA, une illustration décrite, date du 20 décembre 2026.
**GEO** : réponse directe présente ; 5 questions ; `Service` relié ; date visible et `dateModified` égales ; lisible sans JavaScript ; `llms.txt` juste.
**Visuel avant le texte** : l'exemple fictif en barres reste le cœur de la page ; ajouter sa lecture en une légende (heures par semaine et total annuel) rend le chiffre citable sans ajouter de bloc.
**Plan de correction** (pour passer au-dessus de 9) :

1. `src/app/[locale]/cartographie/_v2027/contenu-2027.ts:65-66` · réponse de 16 mots · « Pour commencer avec l’IA dans une PME, partez de vos tâches, pas d’un outil. La cartographie les passe en revue service par service, les classe par gain, et le rapport les chiffre en heures et en euros. » et question « Par où commencer avec l’IA dans une PME ? » · GEO +0,5.
2. `src/app/[locale]/cartographie/_v2027/contenu-2027.ts:82-87` · 4 liens dont l'accueil · remplacer « L’accueil d’Axion-IA.com » par `{ nom: "L’audit IA", href: "/fr/audit" }` · lien utile, accueil lié une fois de moins.
3. Lien d'appel : voir corrections communes (SEO +0,5).

---

#### Corrections communes à la famille

1. **Liens `/fr/appel?depuis=...` : trois sources.**
   - `src/components/pages-2027/socle/BoutonAppel.tsx:23` · ``const href = `/fr${RDV.href}?depuis=${encodeURIComponent(depuis)}`;`` · ``const href = `/fr${RDV.href}`;`` et, ligne 26, `className={`${classe} ${classeEvenementAppel(depuis)}`}` (fonction de `src/lib/appel/evenement-appel.ts:24`, déjà utilisée par l'en-tête et le pied 2027). Corrige d'un coup Journée IA, tarifs, cartographie (par `src/components/pages-2027/ressources/commun.tsx:42`) et les autres familles qui importent ce bouton.
   - `src/app/[locale]/audit/_v2027/pieces.tsx:39` et `:150` · ``href={`/fr/appel?depuis=${depuis}`}`` · `href="/fr/appel"` avec la même classe d'événement. Corrige audit, niveaux, prix, demande (fin de page).
   - `src/app/[locale]/audit/demande/_v2027/Corps.tsx:74` et `src/app/[locale]/audit/_v2027/contenu-2027.ts:548` · `"/fr/appel?depuis=audit-demande-alternative"` · `"/fr/appel"`.
   - Ajouter ces fichiers à la liste `BOUTONS` de `tests/unit/seo/une-seule-adresse-appel-h10.spec.ts:21-33`, qui ne couvre aujourd'hui aucun composant 2027 de page.
   - Effet : +0,5 SEO sur huit pages. À noter : l'ancienne version portait aussi `?rdv=diagnostic&depuis=` sur ces pages ; ce n'est donc pas une perte, c'est une règle non appliquée.
2. **Une seule description pour le `Service` de la Journée IA.** `src/lib/seo/journee-ia-service.ts:25-49` (accueil, prix) et `src/app/[locale]/journee-ia/_v2027/jsonld-2027.ts:33-64` émettent le même `@id` avec deux descriptions, deux `audience` et deux `alternateName`. Garder la fabrique commune et y porter le texte 2027.
3. **Langue des interventions.** `src/content/journee-ia-commun.ts:16` dit « en français ou en anglais » (JSON-LD `Service`, `Organization`, `llms.txt`) ; la page Journée IA 2027 dit « en français ». À trancher par Will, puis une seule valeur partout.
4. **`llms.txt` et `llms-full.txt` (tenus par PC 3).** Lignes qui ne correspondent plus aux pages 2027 : « Accueil : deux portes d’entrée » (`src/app/_llms/faits-communs.ts:186`), « prix unique » (`:101`, `:152`), les réponses « 2 à 250 salariés », « 2 à 4 h », « formation de 4 h », et les questions « ... dans une PME ? » qui pointent vers des pages où « PME » n'apparaît plus. Deux voies : remettre ces faits dans les pages (repliables), ou faire réécrire les lignes.
5. **Plan d'images.** `/fr`, `/fr/journee-ia`, `/fr/audit` et les trois niveaux restent au plan `sitemap-images-services.xml`, nourri par `src/lib/seo/page-images.ts` (entrées lignes 247, 582, 942, 1000, 1029, 1151). Sur `/fr/audit` et les niveaux, les images déclarées ne sont plus dans le HTML 2027. Non vérifié pour `/fr` et `/fr/journee-ia` : le relevé du plan ne liste que les adresses de pages, pas les images.
6. **« En bref » replié.** Journée IA (`journee-ia/_v2027/Corps.tsx:189`), tarifs (`tarifs/_v2027/Corps.tsx:173`), audit et niveaux (`audit/_v2027/pieces.tsx:51`) : le bloc est dans un `<details>` sans attribut `open`, ouvert à l'ordinateur par CSS. Le texte est dans le HTML, donc lu par les robots ; un rendu mobile le voit fermé. Proposé : le sortir du repliable (une phrase de 35 à 50 mots ne pèse pas à l'écran) ou poser `open` côté serveur.
7. **« PME » et « TPE ».** Ces mots sortent de `/fr`, `/fr/audit`, `/fr/cartographie` et du H1 de `/fr/audit/strategique-pme`. Les remettre dans une question de FAQ par page suffit (voir les plans).
8. **Siège à Grenoble.** Le mot « Grenoble » n'est visible sur aucune des pages relevées de la famille, ni dans A ni dans N (pied de page compris) ; il n'existe que dans l'adresse du nœud `Organization`. Ce n'est pas une perte de la refonte, mais la décision « Grenoble visible » n'est pas tenue.
9. Images de partage en 1200 × 675 sur toute la famille : existant, traité par une autre session.

#### Régressions bloquantes de la famille

Toutes les pages de la famille sont déjà allumées (`src/lib/refonte/pages.ts`) : ce qui suit concerne donc des pages en ligne dès la prochaine mise en production de ce commit. Aucune page de la famille n'est éteinte.

Pages allumées, à corriger en premier :

1. `/fr/audit` : « PME » hors du title et du H1, 74 % de texte en moins, 5 questions sur 9 perdues, 22 liens sortants perdus dont les 18 régions, 4 `ImageObject` sans image à l'écran. Notes 5,5 et 7,5.
2. `/fr/journee-ia` : 8 questions sur 15 perdues (dont « Combien coûte un audit IA pour une PME ? »), section « article 4 » perdue, `Service` en deux versions selon la page, langue contredite.
3. Toute la famille : liens `/fr/appel?depuis=...` (18 liens relevés sur 9 pages), contraires à la décision H10 et non couverts par le test.
4. `/fr` : « AXION IA SAS » dans une réponse visible et dans le `FAQPage` ; « En bref » en bas de page ; date de mise à jour non actualisée.
5. `/fr/appel` : title et H1 sans « IA » ni « gratuit », `Service` retiré, aucune date visible.
6. `/fr/prix-audit-ia` et `/fr/tarifs` : les deux questions « Combien coûte une formation IA... » et « Combien coûte une automatisation IA... » ont disparu des deux pages à la fois.
7. `llms.txt` : plusieurs réponses citent des durées et la formule « prix unique » que les pages 2027 ne disent plus.

Non bloquant : écrans techniques d'appel (séparateur « | » dans deux titles), `/fr/audit/demande`, `/fr/cartographie`.

---

### 3.2 Formations et coaching

Sources : le relevé (états A et N), code du dépôt au commit 16f1d551. État des clés lu dans `src/lib/refonte/pages.ts` : `formations`, `formation-fiche`, `coaching`, `formations-metiers`, `interventions-demande` = allumées (en ligne) ; `formations-secteurs`, `interventions` = éteintes.
Rappel de méthode : serveur de dev et base factice. Aucune mesure de vitesse. Le site en ligne n'a pas été joint.
Décision à connaître avant de lire : `src/app/[locale]/formations/_v2027/fiche-donnees.ts:3` dit « Toute durée est retirée du texte public (décision du 16/12/2026) ». Le retrait des durées (title, H1, texte) n'est donc pas noté comme faute. Ses effets de bord (JSON-LD, `llms.txt`) le sont.

---

#### `/fr/formations` · clé `formations` (allumée)

**Notes : SEO 6/10 · GEO 8/10.** La page est plus claire et mieux reliée aux 21 fiches, mais elle perd 4 `Course`, 68 % de son texte et tout le maillage vers les régions.

| Élément                                | Ancienne                                                                                            | 2027                                                                                                                                       | Verdict                                                                  |
| -------------------------------------- | --------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------ |
| title (longueur)                       | « Formation IA en entreprise, sur vos outils · Axion-IA.com » (57)                                  | « Formation IA en entreprise, sur vos dossiers · Axion-IA.com » (59)                                                                       | égal, mot-clé gardé                                                      |
| description (longueur)                 | 157                                                                                                 | 128 : « Formation IA en entreprise : 4 formations générales, 9 par métier, 8 par secteur. Sur site ou à distance, par groupe, sur devis. » | égal, dans la plage                                                      |
| canonical / robots / hreflang          | soi / index, follow / fr + x-default                                                                | identique                                                                                                                                  | égal                                                                     |
| Open Graph et Twitter                  | titre = title, image `/api/og/images/formations-ia` 1200 × 675                                      | identique, description nouvelle                                                                                                            | égal                                                                     |
| H1                                     | « Formation IA en entreprise : vos équipes formées sur leurs vrais outils »                         | « Formation IA en entreprise : des équipes plus productives. »                                                                             | égal, un seul H1                                                         |
| plan des titres                        | 16 H2, 0 saut                                                                                       | 7 H2, 9 H3, 0 saut                                                                                                                         | dégradé, 9 H2 de moins                                                   |
| JSON-LD (types)                        | BreadcrumbList, FAQPage (9), Service, CollectionPage, ItemList (21), 6 ImageObject, HowTo, 4 Course | BreadcrumbList, FAQPage (7), CollectionPage, Service, ItemList (21)                                                                        | PERDU : 4 Course, HowTo, 6 ImageObject                                   |
| fil d'Ariane                           | visible + BreadcrumbList (Accueil > Formations IA)                                                  | identique, relié par `breadcrumb` @id                                                                                                      | mieux                                                                    |
| liens internes de `<main>` (distincts) | 36                                                                                                  | 33 (31 cibles hors paramètres)                                                                                                             | dégradé : 24 cibles sur 36 perdues (67 %)                                |
| mots de `<main>` (total / visibles)    | 2 083 / 1 621                                                                                       | 670 / 324                                                                                                                                  | PERDU : 68 % du texte                                                    |
| FAQ visibles                           | 9, hors `<details>` côté balisage, JSON-LD conforme                                                 | 7, JSON-LD identique au visible                                                                                                            | égal, 2 questions sans équivalent                                        |
| images (alt, dimensions)               | 15 images, 15 alt descriptifs, dimensions présentes                                                 | 4 images décoratives, alt vide, dimensions présentes                                                                                       | dégradé pour la recherche d'images                                       |
| plans du site                          | `pages.xml` ET `formations.xml`                                                                     | identique                                                                                                                                  | égal : doublon ancien, à corriger                                        |
| `llms.txt`                             | ligne « Formations IA » + question « Combien coûte une formation IA pour une PME ? »                | identique                                                                                                                                  | dégradé : la ligne dit « de 4 heures à 2 jours », la page ne le dit plus |

**Perdu ou dégradé**

- 4 nœuds `Course` (les 4 formations générales). Générateur : `buildCourseJsonLd` (`src/lib/seo.ts:2251`), appelé dans `src/app/[locale]/formations/page.tsx:288-301`, émis en `page.tsx:1602-1603`. La version 2027 (`_v2027/jsonld-2027.ts:18-50`, `grapheHub2027`) ne l'appelle pas.
- `HowTo` « Comment réserver votre formation IA en entreprise » (`page.tsx:308`) : retiré hors de l'essai D21. À signaler à PC 3, pas à remettre sans étapes visibles.
- 6 `ImageObject` (`buildPageImageGraphJsonLd`, `page.tsx:187`) et 11 images à alt descriptif.
- H2 disparus sans équivalent : « Comment réserver votre journée de formation », « Les formations IA équipe disponible partout en France. », « Un formateur dédié à votre entreprise », « Trois offres pour commencer et accélérer », « On vous oriente, à votre rythme ». H3 disparus : « Formule mensuelle », « Formule bi-mensuelle », « Pourquoi une formation IA récurrente en entreprise ? ».
- Questions disparues sans équivalent : « Vos formations IA sont-elles disponibles à Paris et en Île-de-France ? », « Garantie de résultat ? » (cette dernière contenait un mot interdit : retrait justifié). « Les formations de 2 jours sont-elles scindables ? » devient « Une formation longue peut-elle être étalée ? » (équivalent).
- Liens sortants perdus : 18 régions `/fr/implantations/*` (ancres « Île-de-France », « Auvergne-Rhône-Alpes »…) + « Voir toutes les régions » ; `/fr/un-a-un` « Coaching IA 1-to-1 » ; `/fr/audit` « Audit IA » ; `/fr/implementation` « Implémentation IA » ; `/fr/sites-web-augmentes` « Sites web & SaaS IA » ; `/fr/a-propos` « Découvrir l'approche Axion-IA.com ».
- 3 liens `?depuis=` : `/fr/appel?depuis=formations`, `?depuis=formations-regulier`, `?depuis=formations-fin`.

**Gagné** : liens directs vers les 17 fiches métier et secteur avec ancres courtes (« RH », « BTP »…), bloc « En bref », date visible, `dateModified`, FAQ strictement conforme au JSON-LD, plus de mot interdit dans la FAQ.

**GEO**

- Réponse directe : bloc « En bref » de 34 mots sous le H1, autonome et chiffré (21 formations, 2 à 15 personnes).
- Questions : 7 visibles, réponses de 36 à 64 mots, citables. Le prix de la Journée IA (1 490 € HT) est dit dans la FAQ, cohérent avec `llms.txt`.
- Entités : `Service` et `CollectionPage` reliés à `/#organization`. Les 4 formations ne sont plus des entités (`Course`) sur cette page.
- Date : visible (« 19 décembre 2026 ») et `dateModified` 2026-12-19.
- `llms.txt` : la ligne (`src/app/_llms/reference.ts:104`) et la question (`src/content/questions-reference.ts:64`) annoncent « de 4 heures à 2 jours ». La page ne donne plus aucune durée. Incohérence entre canaux.
- Contenu lisible sans JavaScript : oui.

**Visuel avant le texte** : garder les 4 cartes courtes, et ajouter sous chacune un `<details>` « Ce qu'on y apprend » de 2 à 3 lignes (objectifs du catalogue). Ajouter un `<details>` « Partout en France » avec les 18 régions, comme le font déjà les pages `interventions` 2027.

**Plan de correction**

1. `src/app/[locale]/formations/_v2027/jsonld-2027.ts:39-48` · actuel : le graphe s'arrête à `ItemList` · proposé : ajouter après `buildItemListJsonLd(...)` un `buildCourseJsonLd` par formation générale, avec les mêmes paramètres que `grapheFiche2027` (`jsonld-2027.ts:57-65`) : `path: /formations/<slugFr>`, `name: nomPublic(f)`, `description: sansDuree(f.metaDescriptionFr)`, `courseMode: getFormationCourseModes(f)`, `audienceType: "Équipes, dirigeants et collaborateurs opérationnels"`, `about: "IA opérationnelle (ChatGPT, Claude, Gemini)"`. Même `@id` `…#course` que la fiche. Le test `__tests__/formations-2027.spec.tsx:97` reste vert (aucun `Offer`). · effet : SEO +1.
2. `src/app/[locale]/formations/_v2027/contenu-2027.ts:111` (`FAQ_HUB`) · actuel : 7 questions · proposé : ajouter 2 questions. (a) « Vos formations IA sont-elles disponibles à Paris et en Île-de-France ? » : « Oui. Axion-IA.com forme vos équipes sur site à Paris, en Île-de-France et partout en France, ou à distance. Le lieu et les dates sont précisés au devis. » (b) « Comment réserver une formation IA ? » : « En trois temps. Vous réservez un appel ou vous nous écrivez. Nous préparons le programme à partir de votre secteur, de vos outils et de vos dossiers. Le formateur intervient ensuite sur votre site ou à distance. » · effet : SEO +0,5 (questions et contenu du `HowTo` gardés en visible).
3. `src/app/[locale]/formations/_v2027/CorpsHub.tsx:288` (nav « Pour aller plus loin ») · actuel : Journée IA, Tarifs, AI Act · proposé : ajouter `/fr/un-a-un` « Coaching IA », `/fr/audit` « Audit IA », `/fr/implementation` « Mise en place de l'IA » ; et avant cette nav un `<details>` « Partout en France » avec les 18 liens `/fr/implantations/<région>` + `/fr/implantations` « Toutes nos régions » · effet : SEO +0,5.
4. `src/components/pages-2027/socle/BoutonAppel.tsx:23` · actuel : `` `/fr${RDV.href}?depuis=${encodeURIComponent(depuis)}` `` · proposé : `` `/fr${RDV.href}` `` (origine du clic envoyée par l'événement Plausible) ; et `CorpsHub.tsx:264` · actuel `href="/fr/appel?depuis=formations-regulier"` · proposé `href="/fr/appel"` · effet : SEO +0,5.
5. `CorpsHub.tsx` (section des 4 formations générales) · actuel : une ligne d'appui par carte · proposé : un `<details>` par carte avec 3 objectifs du catalogue (`f.objectifsFr`, filtrés par `phraseOk`) · effet : SEO +0,5 à +1, GEO +0,75.
6. `src/app/_llms/reference.ts:104` et `src/content/questions-reference.ts:64` · actuel : « de 4 heures à 2 jours » · proposé : faire trancher par Will puis aligner (retirer la durée de `llms.txt`, ou la remettre sur la page). Fichiers tenus par PC 3 : passer par le journal · effet : GEO +0,5.
7. `HowTo` et `ImageObject` : déclarer le retrait au journal de PC 3 (essai D21, garde O3). Pas de remise sans contenu visible correspondant.

---

#### `/fr/formations/<slug>` (relevées : `ia-pour-bien-commencer`, `ia-pour-bien-commencer-journee`, `ia-pour-les-equipes`, `ia-pour-l-automatisation`, `ia-pour-les-rh`) · clé `formation-fiche` (allumée)

**Notes : SEO 6/10 · GEO 6,5/10.** Le `Course` est gardé, mais la fiche perd 71 à 75 % de son texte, 8 questions sur 11, le `Service`, et presque tous ses liens sortants (villes, secteurs, glossaire).

| Élément                                | Ancienne                                                                                                            | 2027                                                                                                           | Verdict                                                                |
| -------------------------------------- | ------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| title (longueur)                       | « Formation IA pour bien commencer — 4h · Axion-IA.com » (52) ; équipes 53 ; automatisation 52 ; journée 63 ; RH 60 | « Formation IA pour bien commencer · Axion-IA.com » (47) ; équipes 44 ; automatisation 42 ; journée 60 ; RH 60 | mieux : plus de « — », journée ramenée à 60 ; durée retirée (décision) |
| description (longueur)                 | 154 / 148 / 158 / 157 / 158                                                                                         | 149 / 121 / 150 / 144 / 149                                                                                    | égal, durées retirées (décision)                                       |
| canonical / robots / hreflang          | soi / index, follow / fr + x-default                                                                                | identique                                                                                                      | égal                                                                   |
| Open Graph et Twitter                  | og:title sans marque (« … — 4h ») sauf RH                                                                           | og:title = title complet, image `/api/og/carte/page/formations/<slug>`                                         | mieux                                                                  |
| H1                                     | « Formation IA pour bien commencer : comprendre l'IA et l'utiliser dès aujourd'hui (4 heures) »                     | « Formation IA pour bien commencer »                                                                           | égal, plus court, mot-clé gardé                                        |
| plan des titres                        | 14 ou 15 H2, 1 H4, 0 saut                                                                                           | 7 H2, 0 saut                                                                                                   | dégradé : 7 à 8 H2 de moins                                            |
| JSON-LD (types)                        | BreadcrumbList, FAQPage (11), Service, Course (+ `image`, `offers`, `courseWorkload`), HowTo                        | BreadcrumbList, FAQPage (2 à 4), WebPage, Course (+ `teaches`)                                                 | PERDU : Service, HowTo ; Course appauvri                               |
| fil d'Ariane                           | visible + BreadcrumbList 3 niveaux                                                                                  | identique                                                                                                      | égal                                                                   |
| liens internes de `<main>` (distincts) | 72 à 75                                                                                                             | 10 (RH : 16)                                                                                                   | PERDU : 64 cibles sur 71 (90 %)                                        |
| mots de `<main>` (total / visibles)    | 3 618 / 2 213 (RH : 4 452 / 2 418)                                                                                  | 1 043 / 330 (RH : 1 102 / 336)                                                                                 | PERDU : 71 à 75 %                                                      |
| FAQ visibles                           | 11                                                                                                                  | 3 (automatisation : 2 ; RH : 4)                                                                                | PERDU : 73 % des questions                                             |
| images (alt, dimensions)               | 11 images, alt présents, 10 sans dimensions                                                                         | 4 images décoratives, alt vide, dimensions présentes                                                           | mieux sur les dimensions, dégradé sur les alt                          |
| plans du site                          | `formations.xml` (une fois)                                                                                         | identique                                                                                                      | égal                                                                   |
| `llms.txt`                             | absente (ni `llms.txt` ni `llms-full.txt`)                                                                          | absente                                                                                                        | égal : manque ancien                                                   |

**Perdu ou dégradé**

- `Service` (`src/components/formations/FormationDetailPage.tsx:309`) et `HowTo` « Comment se déroule … » (`FormationDetailPage.tsx:338`) : non repris par `grapheFiche2027` (`_v2027/jsonld-2027.ts:53-79`). `HowTo` retiré hors de l'essai D21 : à signaler.
- `Course` : gardé (`jsonld-2027.ts:57-65`), mais sans `image`, sans `offers` (l'ancienne émettait `Offer` `category: "Paid"`, `seo.ts:2311`) et sans `courseWorkload` (plus de `duration`). Sans ces deux champs la fiche n'est plus éligible à l'affichage « Course info » de Google. Le test `__tests__/formations-2027.spec.tsx:125` interdit `Offer` : choix voulu, à faire confirmer par Will en connaissance de cause.
- H2 disparus : « Programme détaillé » (déroulé minuté dans 3 `<details>`), « Des résultats concrets et mesurables », « Toutes les informations pratiques », « Délais, méthodes, évaluation, reconnaissance & accessibilité », « Adaptée à votre secteur », « Tarif pour votre équipe », « Votre devis en 30 secondes », « Cette formation, près de chez vous », « Les mots clés de cette page, expliqués simplement ».
- Questions disparues (gabarit) : « Quelle différence entre la formation « … » et la Journée IA ? », « À qui s'adresse la formation « … » ? », « Quelle est la durée et le format de la formation ? », « Faut-il des prérequis ou du matériel particulier ? », « Quels outils d'IA vais-je apprendre à utiliser ? », « La formation est-elle adaptée à notre entreprise ? », « Que se passe-t-il après la formation ? ». Propres à une fiche : « 4 heures suffisent-elles vraiment ? », « Peut-on scinder les 2 jours ? », « Repart-on vraiment avec une automatisation qui fonctionne ? », « Nos équipes utilisent déjà l'IA — que va leur apporter cette journée ? ». Cause : filtre `QUESTION_ECARTEE` et plafond `.slice(0, 4)` (`_v2027/fiche-donnees.ts:126-135`).
- Liens sortants perdus par fiche : 48 liens `/fr/formations/par-ville/<ville>` (ancres « Formation IA Paris », « Formation IA Lyon »…), 10 liens `/fr/secteurs/<secteur>` (« Comptabilité & finance », « BTP & immobilier »…), 4 termes `/fr/glossaire/<terme>` + « Voir tout le glossaire de l'IA en entreprise » (`TermesGlossaireLies`, `[slug]/page.tsx:222`, absent de la branche 2027 `page.tsx:201-203`), `/fr/politique-confidentialite`. Sur 22 fiches, c'est le principal apport de liens internes des pages « formation par ville » qui disparaît.
- Écarts par URL : `ia-pour-bien-commencer-journee`, `ia-pour-les-equipes`, `ia-pour-l-automatisation` ont un « En bref » qui colle l'accroche du catalogue après deux-points, avec un tiret long et une phrase bancale (« …ou à distance : Et si vos équipes gagnaient du temps chaque jour ? Gagner du temps… », 42 à 47 mots). Cause : `fiche-donnees.ts:202-204`. `ia-pour-bien-commencer` : « En bref » de 25 mots, identique au socle commun, sans rien de propre à la formation. H2 « Cinq situations du quotidien IA pour bien commencer » : phrase bancale (`CorpsFiche.tsx:86`). `ia-pour-l-automatisation` : 2 questions seulement. `ia-pour-les-rh` : fiche écrite à la main (`contenu-2027.ts:164` et suivantes), 4 questions, bon « En bref » de 41 mots.
- 2 liens `?depuis=` par fiche (`CorpsFiche.tsx:144` et `:375`).
- Hors barème, à arbitrer : la fiche ne donne plus ni la durée, ni les prérequis en clair, ni les délais d'accès, que l'ancienne affichait sous « Délais, méthodes, évaluation, reconnaissance & accessibilité ».

**Gagné** : titres sans tiret long et dans la plage, `WebPage` avec `mainEntity` vers le `Course`, `teaches`, date visible et `dateModified`, images avec dimensions, FAQ conforme au JSON-LD.

**GEO**

- Réponse directe : « En bref » présent (25 à 47 mots) mais générique ou mal formé sur 4 fiches générales.
- Questions : 2 à 4 au lieu de 11. Les questions de comparaison (« différence avec la Journée IA ») sont celles que les IA reprennent le plus : elles ont disparu.
- Entités et prix : `Course` relié à `/#organization` ; « Sur devis écrit, hors taxes, par groupe, jamais par personne » cohérent avec le hub et `llms.txt`.
- Date : visible et `dateModified` 2026-12-19, signature « Williams Jullin » avec lien `/fr/equipe/williams`.
- Sources : la fiche cite l'AI Act (article 4) et le Code du travail (L.6313-7, R.6332-26) sans aucun lien externe.
- `llms.txt` : aucune fiche listée, alors que le hub l'est.

**Visuel avant le texte** : garder l'écran actuel et remettre le fond dans trois `<details>` natifs : « Programme détaillé » (les séquences du catalogue, sans minutage), « Toutes les questions » (jusqu'à 8), « Près de chez vous et par secteur » (liens villes et secteurs en liste compacte). Une légende sous la barre de répartition du temps suffit pour le reste.

**Plan de correction**

1. `src/app/[locale]/formations/_v2027/fiche-donnees.ts:127` · actuel : `/prix|tarif|co[uû]t|financ|journ[ée]e ia|dur[ée]e|combien de temps|qualiopi|opco|cpf/i` · proposé : retirer `journ[ée]e ia|` ; et `:135` · actuel `.slice(0, 4)` · proposé `.slice(0, 8)`. Les 3 premières restent ouvertes, le reste sous « Plus de questions » (comme `Faq … autresApres={3}` du hub, `CorpsHub.tsx:273`) · effet : SEO +0,5, GEO +1.
2. `src/app/[locale]/formations/_v2027/jsonld-2027.ts:66-78` · actuel : `[WebPage, Course]` · proposé : ajouter `buildServiceJsonLd({ locale: "fr", path, name: `${nomPublic(f)} · Axion-IA.com`, description: d.metaDescription, serviceType: "AI training", areasServed: [{ type: "Country", name: "France" }], dateModified: DATE_MAJ_2027 })`, comme le hub (`jsonld-2027.ts:30-38`) · effet : SEO +1.
3. `src/app/[locale]/formations/_v2027/CorpsFiche.tsx:338` (avant la section « voisines ») · actuel : rien · proposé : un `<details>` « Cette formation, près de chez vous » avec les liens `/fr/formations/par-ville/<ville>` de `getVillesCitablesMaillage().slice(0, 48)` (source : `FormationDetailPage.tsx:360`), et un `<details>` « Adaptée à votre secteur » avec les 10 liens `/fr/secteurs/<secteur>` · effet : SEO +0,5, liens entrants des pages villes et secteurs retrouvés.
4. `src/app/[locale]/formations/[slug]/page.tsx:201-203` · actuel : `return <CorpsFormationFiche2027 slug={slug} />` · proposé : rendre aussi les termes de `termesPourOffre("formation", cat.slugFr)` (liens `/fr/glossaire/<terme>`) dans un `<details>` « Les mots de cette page » du gabarit 2027 · effet : maillage glossaire retrouvé.
5. `src/app/[locale]/formations/_v2027/contenu-2027.ts:164` (`SURCOUCHE_FICHES`) · actuel : pas de `enBref` pour les 4 générales · proposé (socle commun puis phrase propre) : « Axion-IA.com forme vos équipes à l'IA sur leurs propres dossiers, de 2 à 15 personnes, sur site partout en France ou à distance. » suivi de : bien-commencer « Cette formation d'initiation, sans prérequis, apprend à comprendre l'IA, à choisir le bon outil et à l'utiliser sur une tâche réelle. Sur devis. » (46 mots) ; journée « Cette formation donne le temps de pratiquer davantage, en atelier guidé, après La Journée IA. Sur devis. » (40) ; équipes « Cette formation installe une pratique commune : rédaction, synthèse, consignes réutilisables. Sur devis. » (36) ; automatisation « Cette formation apprend à repérer les tâches répétitives et à bâtir une première automatisation sur un cas réel. Sur devis. » (43). Pour les 17 autres : corriger `fiche-donnees.ts:204` (remplacer « — » par une virgule, mettre l'accroche dans une phrase à part) · effet : qualité de la réponse directe, sans point de barème.
6. `CorpsFiche.tsx:86` · actuel : `` `${…} situations du quotidien ` `` + nom · proposé : `` `${…} situations du quotidien, traitées en formation` `` (accent sur « quotidien ») · effet : H2 lisible.
7. `CorpsFiche.tsx:296-327` (bloc « Format, matériel, évaluation et prix ») · actuel : articles de loi cités sans lien · proposé : une ligne « Sources : règlement (UE) 2024/1689, article 4 (https://eur-lex.europa.eu/eli/reg/2024/1689/oj) ; Code du travail, article L.6313-7 (lien Légifrance) » · effet : GEO +0,5.
8. `BoutonAppel.tsx:23` (correction commune) · effet : SEO +0,5.
9. `Course` : faire trancher par Will. Soit `courseWorkload` seul dans le JSON-LD (`duration: formationDureeIso(f.duree)` à `jsonld-2027.ts:57-65`), ce qui contredit « aucune durée » si la durée n'est pas visible ; soit on accepte de perdre « Course info ». Ne rien coder avant.
10. `src/app/_llms/reference.ts` (tenu par PC 3) · proposé : une ligne par fiche dans `llms-full.txt`, nom + URL + description sans durée · effet : GEO +0,5.

---

#### `/fr/formations/metiers` · clé `formations-metiers` (allumée)

**Notes : SEO 6,5/10 · GEO 8,5/10.** Liste nette et bien ancrée, mais 9 `Course` retirés, 61 % de texte en moins et plus aucun lien vers les régions.

| Élément                                | Ancienne                                                            | 2027                                                                                                                                                                 | Verdict                                      |
| -------------------------------------- | ------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------- |
| title (longueur)                       | « Formation IA par métier, sur vos tâches · Axion-IA.com » (54)     | identique (54)                                                                                                                                                       | égal                                         |
| description (longueur)                 | 140                                                                 | 154 : « 9 formations IA par métier : RH, marketing, commerciaux, finance, juridique, production, achats, relation client, IT. Cas concrets, par groupe, sur devis. » | égal                                         |
| canonical / robots / hreflang          | soi / index, follow / fr + x-default                                | identique                                                                                                                                                            | égal                                         |
| Open Graph et Twitter                  | image `/api/og/carte/page/formations/metiers`                       | identique                                                                                                                                                            | égal                                         |
| H1                                     | « Formation IA par métier : vos équipes sur leurs vraies tâches »   | « Formation IA par métier : des équipes plus productives »                                                                                                           | égal                                         |
| plan des titres                        | 5 H2, 9 H3 (« IA pour les RH »…), 0 saut                            | 4 H2, 0 H3, 0 saut                                                                                                                                                   | dégradé : 9 H3 nommant les formations perdus |
| JSON-LD (types)                        | BreadcrumbList, CollectionPage, ItemList (9), FAQPage (4), 9 Course | BreadcrumbList, CollectionPage, ItemList (9), FAQPage (4)                                                                                                            | PERDU : 9 Course                             |
| fil d'Ariane                           | Accueil > Formations IA > Formations par métier                     | Accueil > Formations > Par métier (visible et JSON-LD identiques)                                                                                                    | égal, libellés plus courts                   |
| liens internes de `<main>` (distincts) | 33                                                                  | 16 (14 cibles)                                                                                                                                                       | dégradé : 20 cibles sur 33 perdues (61 %)    |
| mots de `<main>` (total / visibles)    | 1 040 / 869                                                         | 402 / 207                                                                                                                                                            | PERDU : 61 %                                 |
| FAQ visibles                           | 4                                                                   | 4, mêmes questions, JSON-LD identique                                                                                                                                | égal                                         |
| images (alt, dimensions)               | 9 images avec alt                                                   | 4 décoratives, alt vide, dimensions présentes                                                                                                                        | dégradé                                      |
| plans du site                          | `pages.xml` ET `formations.xml`                                     | identique                                                                                                                                                            | égal : doublon ancien                        |
| `llms.txt`                             | URL citée dans la ligne « Formations IA »                           | identique                                                                                                                                                            | égal                                         |

**Perdu ou dégradé**

- 9 `Course` (RH, marketing, commerciaux, finance, juridique, production, achats, relation client, IT). Générateur : `buildCourseJsonLd` appelé dans `src/components/formations/FormationCategorieListing.tsx:145-157`, émis en `:327`. La version 2027 (`metiers/_v2027/jsonld-liste.ts:10-33`) n'émet que `CollectionPage` et `ItemList`.
- H3 disparus : « IA pour les RH », « IA pour le marketing », « IA pour les commerciaux », « IA pour la finance », « IA pour le juridique », « IA pour la production », « IA pour les achats », « IA pour la relation client », « IA pour l'IT ». H2 disparus : « Formations par métier disponible partout en France. », « Pas sûr que ce soit la bonne formation ? ».
- Liens perdus : 18 régions `/fr/implantations/*`, `/fr/implantations`, `/fr/contact` « Nous écrire ».
- 2 liens `?depuis=` (`formations-metiers`, `formations-metiers-fin`).
- Incohérence d'allumage : `formations-metiers` est allumée, sa sœur `formations-secteurs` est éteinte. Les deux pages se lient l'une l'autre avec deux gabarits différents.

**Gagné** : ancres descriptives (« RH Moins de tâches répétitives ») à la place de 18 « Voir le programme », « En bref » de 40 mots, date visible, `dateModified`.

**GEO** : « En bref » de 40 mots, chiffré (9 métiers, 2 à 15 personnes, sur devis). 4 questions visibles, identiques au JSON-LD. `CollectionPage` reliée à `/#organization`. Date visible et `dateModified`. Lisible sans JavaScript. Les formations ne sont plus des entités `Course` ici.

**Visuel avant le texte** : garder les 9 tuiles, donner à chaque tuile un vrai titre `<h3>` « IA pour les RH » et une ligne de légende tirée de l'accroche du catalogue. Régions dans un `<details>` « Partout en France ».

**Plan de correction**

1. `src/app/[locale]/formations/metiers/_v2027/jsonld-liste.ts:22-31` · actuel : `[CollectionPage, ItemList]` · proposé : ajouter `...formations.map((f) => buildCourseJsonLd({ locale: "fr", path: `/formations/${f.slugFr}`, name: nomPublic(f), description: sansDuree(f.metaDescriptionFr), courseMode: [...getFormationCourseModes(f)], audienceType: "Équipes, dirigeants et collaborateurs opérationnels", about: "IA opérationnelle (ChatGPT, Claude, Gemini)" }))`. Corrige aussi `/fr/formations/secteurs` (même fichier). Le test `__tests__/listes-2027.spec.tsx:110` reste vert · effet : SEO +1 sur les deux pages.
2. `src/app/[locale]/formations/metiers/_v2027/ListeFormations.tsx:87` · actuel : tuile avec `aria-label={nomPublic(f)}` et libellé court · proposé : titre de tuile en `<h3>` portant « IA pour les RH » (valeur `nomPublic(f)`) · effet : SEO +0,5.
3. `ListeFormations.tsx:139-146` (entre la FAQ et l'appel final) · proposé : `<details>` « Partout en France » avec les 18 régions + lien `/fr/contact` « Nous écrire » · effet : SEO +0,5.
4. `BoutonAppel.tsx:23` (commune) · effet : SEO +0,5.
5. `ListeFormations.tsx` (tuiles) · proposé : une phrase de légende par métier (accroche du catalogue passée par `phraseOk`) · effet : SEO +0,5, GEO +0,75.

---

#### `/fr/formations/secteurs` · clé `formations-secteurs` (éteinte)

**Notes : SEO 6,5/10 · GEO 8,5/10.** Même gabarit que la page métiers, mêmes pertes : 8 `Course`, 59 % du texte, les liens vers les régions.

| Élément                                | Ancienne                                                            | 2027                                                          | Verdict                                   |
| -------------------------------------- | ------------------------------------------------------------------- | ------------------------------------------------------------- | ----------------------------------------- |
| title (longueur)                       | « Formation IA par secteur : santé, BTP… · Axion-IA.com » (53)      | identique                                                     | égal                                      |
| description (longueur)                 | 144                                                                 | identique (144)                                               | égal                                      |
| canonical / robots / hreflang          | soi / index, follow / fr + x-default                                | identique                                                     | égal                                      |
| Open Graph et Twitter                  | image `/api/og/carte/page/formations/secteurs`                      | identique                                                     | égal                                      |
| H1                                     | « Formation IA par secteur : vos équipes sur leurs vrais dossiers » | « Formation IA par secteur : vos dossiers traités plus vite » | égal                                      |
| plan des titres                        | 5 H2, 8 H3                                                          | 4 H2, 0 H3                                                    | dégradé                                   |
| JSON-LD (types)                        | BreadcrumbList, CollectionPage, ItemList (8), FAQPage (4), 8 Course | BreadcrumbList, CollectionPage, ItemList (8), FAQPage (4)     | PERDU : 8 Course                          |
| fil d'Ariane                           | Accueil > Formations IA > Formations par secteur d'activité         | Accueil > Formations > Par secteur                            | égal                                      |
| liens internes de `<main>` (distincts) | 32                                                                  | 14 (12 cibles)                                                | dégradé : 20 cibles sur 32 perdues (62 %) |
| mots de `<main>` (total / visibles)    | 987 / 822                                                           | 402 / 224                                                     | PERDU : 59 %                              |
| FAQ visibles                           | 4                                                                   | 4, reformulées, mêmes sujets                                  | égal                                      |
| images                                 | 8 avec alt                                                          | 4 décoratives                                                 | dégradé                                   |
| plans du site                          | `pages.xml` ET `formations.xml`                                     | identique                                                     | égal : doublon ancien                     |
| `llms.txt`                             | URL citée dans la ligne « Formations IA »                           | identique                                                     | égal                                      |

**Perdu ou dégradé** : 8 `Course` (santé, BTP, immobilier, commerce, hôtellerie-restauration, industrie, transport et logistique, banque et assurance), même générateur (`FormationCategorieListing.tsx:145-157`). H3 disparus : « IA pour la santé », « IA pour le BTP », « IA pour l'immobilier », « IA pour le commerce », « IA pour l'hôtellerie-restauration », « IA pour l'industrie », « IA pour le transport et la logistique », « IA pour la banque et l'assurance ». 18 régions, `/fr/implantations`, `/fr/contact`. 2 liens `?depuis=`.
**Gagné** : H2 « Les règles de votre secteur, dans le programme », « En bref » de 44 mots, date visible, ancres descriptives.
**GEO** : « En bref » de 44 mots chiffré (8 secteurs). 4 questions conformes. Date et `dateModified`. Entités `Course` absentes.
**Visuel avant le texte** : comme la page métiers. Sous chaque tuile, une légende d'une ligne sur le document type du secteur (compte rendu de chantier, fiche produit…).
**Plan de correction** : les corrections 1 à 5 de la page métiers s'appliquent telles quelles (fichiers partagés : `metiers/_v2027/jsonld-liste.ts`, `metiers/_v2027/ListeFormations.tsx`). À faire avant d'allumer la clé.

---

#### `/fr/un-a-un` · clé `coaching` (allumée)

**Notes : SEO 6/10 · GEO 8/10.** La page définit bien le Coaching IA et garde 8 questions, mais elle perd le mot « individuel » du title et du H1, l'`ItemList`, 64 % du texte et ses liens vers les autres offres.

| Élément                                | Ancienne                                                                               | 2027                                                                                      | Verdict                                                                     |
| -------------------------------------- | -------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| title (longueur)                       | « Coaching IA individuel · dirigeants, cadres · Axion-IA.com » (58)                    | « Coaching IA : dirigeant ou collaborateur · Axion-IA.com » (55)                          | dégradé : « individuel » retiré                                             |
| description (longueur)                 | 122                                                                                    | 152                                                                                       | mieux                                                                       |
| canonical / robots / hreflang          | soi / index, follow / fr + x-default                                                   | identique                                                                                 | égal                                                                        |
| Open Graph et Twitter                  | og:title avec marque                                                                   | og:title « Coaching IA : dirigeant ou collaborateur » sans marque, image inchangée        | égal, détail à aligner                                                      |
| H1                                     | « Coaching IA individuel : une journée en tête-à-tête sur vos vraies tâches »          | « Coaching IA : en une journée, vos tâches allégées. »                                    | dégradé : « individuel », « tête-à-tête » retirés                           |
| plan des titres                        | 13 H2, 18 H3, 0 saut                                                                   | 8 H2, 9 H3, 0 saut                                                                        | dégradé                                                                     |
| JSON-LD (types)                        | BreadcrumbList, FAQPage (8), Service, CollectionPage, ItemList (2), HowTo, ImageObject | BreadcrumbList, FAQPage (8), Service (@id, audience), WebPage (about, primaryImageOfPage) | PERDU : ItemList, HowTo, ImageObject ; CollectionPage remplacée par WebPage |
| fil d'Ariane                           | Accueil > Coaching IA 1-to-1                                                           | Accueil > Coaching IA                                                                     | égal                                                                        |
| liens internes de `<main>` (distincts) | 28                                                                                     | 22 (20 cibles)                                                                            | égal : 9 cibles perdues (32 %)                                              |
| mots de `<main>` (total / visibles)    | 2 183 / 1 764                                                                          | 793 / 341                                                                                 | PERDU : 64 %                                                                |
| FAQ visibles                           | 8                                                                                      | 8, JSON-LD identique                                                                      | égal                                                                        |
| images                                 | 1 image avec alt                                                                       | 4 décoratives, alt vide                                                                   | égal                                                                        |
| plans du site                          | `pages.xml` (une fois)                                                                 | identique                                                                                 | égal                                                                        |
| `llms.txt`                             | ligne « Coaching IA individuel » + 3 questions dans `llms-full.txt`                    | identique                                                                                 | dégradé : la ligne dit « (7 à 8 heures) », la page ne le dit plus           |

**Perdu ou dégradé**

- Mot-clé « coaching IA individuel » : absent du title (`un-a-un/_v2027/contenu-2027.ts:21`) et du H1 (`:34`). `llms.txt` et les trois pages `interventions` qui ont cette page pour canonique l'appellent toujours « Coaching IA individuel ».
- `ItemList` « Formules de coaching 1-to-1 » (`un-a-un/page.tsx:286-298`), `HowTo` « Comment réserver votre coaching IA 1-to-1 » (`page.tsx:249`, retrait hors D21, verrouillé par `__tests__/coaching-2027.spec.tsx:180`), `ImageObject` (`page.tsx:299`).
- H2 disparus : « Comment réserver votre journée 1-to-1 », « Coaching régulier mensuel » (devenu « Pour durer : le Coaching IA régulier », équivalent), « Votre entreprise présentée sur Axion-IA.com », « Un expert rien que pour vous ». H3 disparus : « L'indépendant et le manager », « Les tâches qui sautent, métier par métier », « Formule mensuelle », « Formule bi-mensuelle ». Le H3 « Diagnostic IA de 45 minutes » (mot interdit) est retiré : bien.
- Questions disparues sans équivalent : « Combien de temps dure une journée de coaching ? » (décision durée), « Quels outils IA utilisez-vous en coaching ? » (les outils restent cités dans une autre réponse). « Garantie de résultat ? » devient « Peut-on compter sur un résultat chiffré ? » : bien.
- Liens perdus : `/fr/audit` « Audit IA », `/fr/implementation` « Implémentation IA », `/fr/sites-web-augmentes` « Sites web & SaaS IA », `/fr/visibilite-entreprise` « En savoir plus » (ancre générique : retrait sans regret), 5 régions d'outre-mer. Aucun lien vers `/fr/interventions/dirigeant-vision-strategique` (le format dirigeant), alors que le format collaborateur est lié.
- 3 liens `?depuis=` relevés (`coaching-heros`, `coaching-fin`, `coaching-pouce`) ; un 4e dans le code (`Corps.tsx:363`, `coaching-carte`).

**Gagné** : question de définition « Qu'est-ce que le Coaching IA ? », « Combien coûte le Coaching IA ? », tableau de choix Coaching / Journée IA / formation avec le prix 1 490 € HT, `Service` avec `@id` et `audience`, `WebPage` avec `about`, date visible, plus de mot interdit.

**GEO**

- Réponse directe : « En bref » de 39 mots, définition autonome en première phrase.
- Questions : 8 visibles, 37 à 57 mots, identiques au JSON-LD ; `FAQPage` datée.
- Entités et prix : `Service` relié à `/#organization` ; « sur devis » pour le coaching, 1 490 € HT pour la Journée IA : cohérent avec `/fr/formations` et `llms.txt`.
- Date : visible et `dateModified` 2026-12-19, `datePublished` présent.
- `llms.txt` : `src/content/questions-reference.ts:142` annonce « (7 à 8 heures) ». La page ne donne plus de durée.
- Lisible sans JavaScript : oui.

**Visuel avant le texte** : garder les deux cartes dirigeant et collaborateur, ajouter sous chacune un lien vers sa page de format et un `<details>` « Ce que contient la journée » en 4 lignes. Les cas « métier par métier » de l'ancienne page tiennent dans un tableau à deux colonnes replié.

**Plan de correction**

1. `src/app/[locale]/un-a-un/_v2027/contenu-2027.ts:21` · actuel : `"Coaching IA : dirigeant ou collaborateur"` · proposé : `"Coaching IA individuel : dirigeants, cadres"` (title servi : « Coaching IA individuel : dirigeants, cadres · Axion-IA.com », 58 caractères) · effet : SEO +0,5.
2. `contenu-2027.ts:41-42` (`EN_BREF`) · actuel : « Le Coaching IA d'Axion-IA.com est une journée de travail… » · proposé : « Le Coaching IA individuel d'Axion-IA.com est une journée de travail en tête-à-tête avec un expert, pour un dirigeant ou un collaborateur, sur ses vraies tâches, chez vous ou à distance. Elle donne un livrable écrit à son nom. Sur devis. » (40 mots). Le H1 de la maquette peut rester · effet : mot-clé gardé dans la réponse directe et dans `Service.description`.
3. `src/app/[locale]/un-a-un/_v2027/jsonld-2027.ts:79` · actuel : `[service, webPage, faq]` · proposé : ajouter `buildItemListJsonLd({ locale: "fr", path: CHEMIN, name: "Formats du Coaching IA", items: [...] })` avec les 2 formats visibles sur la page (dirigeant → `/fr/interventions/dirigeant-vision-strategique`, collaborateur → `/fr/interventions/coaching-decouverte`), sur le modèle de `un-a-un/page.tsx:286-298` · effet : SEO +1.
4. `src/app/[locale]/un-a-un/_v2027/Corps.tsx` (carte « Le dirigeant ») · actuel : pas de lien · proposé : lien « Le format dirigeant » vers `/fr/interventions/dirigeant-vision-strategique`, à côté de « Le format collaborateur » ; et dans la nav de fin, `/fr/audit` « Audit IA » et `/fr/implementation` « Mise en place de l'IA » · effet : maillage retrouvé.
5. `Corps.tsx:363` · actuel : `appelHref="/fr/appel?depuis=coaching-carte"` · proposé : `"/fr/appel"` ; `BarreAppelPouce.tsx:14` · actuel : `` `/fr/appel?depuis=${encodeURIComponent(depuis)}` `` · proposé : `"/fr/appel"` ; plus `BoutonAppel.tsx:23` (commune) · effet : SEO +0,5.
6. `Corps.tsx` (sections « Quatre temps » et « Ce que le Coaching IA vous remet ») · proposé : un `<details>` par temps (2 lignes) et un tableau replié « Exemples de tâches allégées, par métier » repris de l'ancienne page · effet : SEO +0,5 à +1, GEO +0,75.
7. `src/content/questions-reference.ts:142` (PC 3) · actuel : « (7 à 8 heures) » · proposé : aligner sur la décision durée · effet : GEO +0,5.
8. `HowTo`, `ImageObject` : retrait à déclarer au journal de PC 3 (D21).

---

#### `/fr/interventions/coaching-decouverte` · clé `interventions` (éteinte)

**Notes : SEO 8/10 · GEO 7/10.** Page courte et propre, `HowTo` gardé, mais 59 % de texte en moins, les 3 questions d'origine remplacées et quatre noms différents pour la même offre.

| Élément                                | Ancienne                                                                                  | 2027                                                | Verdict                                          |
| -------------------------------------- | ----------------------------------------------------------------------------------------- | --------------------------------------------------- | ------------------------------------------------ |
| title (longueur)                       | « Coaching IA · Découverte personnelle · 1 jour · Axion-IA.com » (60)                     | identique                                           | égal ; garde « 1 jour » malgré la décision durée |
| description (longueur)                 | 157, coupée par « … »                                                                     | identique                                           | égal                                             |
| canonical / robots / hreflang          | soi / index, follow / fr + x-default                                                      | identique                                           | égal                                             |
| Open Graph et Twitter                  | image `/api/og/carte/page/interventions/coaching-decouverte`                              | identique                                           | égal                                             |
| H1                                     | « Coaching IA · Découverte personnelle 1 jour pour démarrer »                             | « Coaching IA : du temps retrouvé sur votre poste » | égal                                             |
| plan des titres                        | 8 H2, 4 H3                                                                                | 6 H2                                                | dégradé                                          |
| JSON-LD (types)                        | BreadcrumbList, FAQPage (3), HowTo                                                        | BreadcrumbList, FAQPage (4), WebPage, HowTo         | mieux : WebPage ajoutée, HowTo gardé             |
| fil d'Ariane                           | Accueil > Coaching IA 1-to-1 > Coaching individuel > Coaching IA · Découverte personnelle | Accueil > Coaching IA > Collaborateurs              | égal, un niveau de moins                         |
| liens internes de `<main>` (distincts) | 27                                                                                        | 31                                                  | mieux                                            |
| mots de `<main>` (total / visibles)    | 1 076 / 909                                                                               | 439 / 249                                           | PERDU : 59 %                                     |
| FAQ visibles                           | 3                                                                                         | 4, toutes nouvelles                                 | dégradé : 3 questions d'origine perdues          |
| images                                 | 4 avec alt, 4 sans dimensions                                                             | 4 décoratives, dimensions présentes                 | mieux sur les dimensions                         |
| plans du site                          | `pages.xml`                                                                               | identique                                           | égal                                             |
| `llms.txt`                             | absente                                                                                   | absente                                             | égal : manque ancien                             |

**Perdu ou dégradé** : H2 « Le détail de votre journée », « 4 bénéfices concrets et chiffrés » (H3 « État des lieux complet de votre poste », « Prise en main des outils essentiels », « 3 à 5 méthodes opérationnelles maîtrisées », « Plan d'action chiffré pour aller plus loin »), « Ce que vous saurez faire — cas d'usage concret ». Questions perdues : « Je n'ai jamais utilisé l'IA, c'est pour moi ? », « Vous installez sur quel matériel ? », « Si je veux aller plus loin après la journée ? ». Nom de l'offre : « Découverte personnelle » (title), « optimisation du poste » (En bref), « Collaborateurs » (fil), « Coaching découverte » (liens des pages sœurs). 2 liens `?depuis=`.
**Gagné** : `WebPage` datée, « En bref » (57 mots), question prix, liens vers les pages sœurs et la Journée IA.
**GEO** : réponse directe présente (57 mots, à la limite haute). 4 questions visibles conformes. Relié à `/#organization` par `publisher`. Date visible. Aucune ligne dans `llms.txt`.
**Visuel avant le texte** : garder « Le coaching en quatre temps », et replier le détail de la journée dans un `<details>` par temps. Remettre les 3 questions d'origine sous « Plus de questions ».
**Plan de correction**

1. `src/app/[locale]/interventions/coaching-decouverte/_v2027/contenu-2027.ts:64` · actuel : `"Coaching IA · Découverte personnelle · 1 jour · Axion-IA.com"` · proposé : `"Coaching IA collaborateur, sur votre poste · Axion-IA.com"` (57) ; `:65-66` description · proposé : « Coaching IA individuel sur votre poste : tâches chronophages repérées, outils essentiels installés, 3 à 5 automatismes testés, plan chiffré. Sur devis. » (151) · effet : un seul nom, plus de durée, plus de coupure.
2. Même fichier, liste des questions · proposé : rajouter les 3 questions d'origine (texte de l'ancienne page, épuré des durées) · effet : SEO +0,5, GEO +1.
3. `BoutonAppel.tsx:23` (commune) · effet : SEO +0,5.
4. Contenu : `<details>` par temps avec le détail de l'ancienne section « Le détail de votre journée » · effet : SEO +0,5, GEO +0,75.

---

#### `/fr/interventions/dirigeants`, `/fr/interventions/individuel`, `/fr/interventions/dirigeant-vision-strategique` · clé `interventions` (éteinte)

**Notes : SEO 7,5/10 · GEO 7,5/10 (vision stratégique : GEO 7).** Trois pages dont la canonique est `/fr/un-a-un` (voulu, `src/lib/seo/coaching-canonical.ts:21-29`) : rien de cassé, mais 43 à 60 % de texte en moins et des questions toutes changées.

| Élément                                | Ancienne                                                                                                                                                   | 2027                                                                                                                                                                            | Verdict                                      |
| -------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------- |
| title (longueur)                       | dirigeants 60 ; individuel 58 ; vision 52                                                                                                                  | identiques                                                                                                                                                                      | égal                                         |
| description (longueur)                 | 155 (« … ») ; 142 ; 155 (« … »)                                                                                                                            | identiques                                                                                                                                                                      | égal ; individuel contient « Diagnostic IA » |
| canonical / robots / hreflang          | `/fr/un-a-un` / index, follow / aucun hreflang                                                                                                             | identique                                                                                                                                                                       | égal (voulu)                                 |
| Open Graph et Twitter                  | og:url `/fr/un-a-un`, image propre à chaque page                                                                                                           | identique                                                                                                                                                                       | égal                                         |
| H1                                     | « Journée 1-to-1 dirigeant pour y voir clair sur l'IA » ; « Coaching IA 1-to-1 sur votre propre poste » ; « Vision IA stratégique Le déclic en 1 journée » | « Coaching IA pour dirigeants : pilotez, ne subissez plus » ; « Coaching IA individuel : plus productif à votre poste » ; « Vision IA stratégique : vos leviers de croissance » | mieux                                        |
| plan des titres                        | 5 à 8 H2                                                                                                                                                   | 6 H2                                                                                                                                                                            | égal                                         |
| JSON-LD (types)                        | dirigeants : FAQPage (5), ItemList, 2 ImageObject ; individuel : FAQPage (5), 2 ImageObject ; vision : FAQPage (3), HowTo                                  | + WebPage partout ; ItemList gardée (dirigeants) et ajoutée (individuel) ; HowTo gardé (vision) ; plus d'ImageObject                                                            | égal ; ImageObject retirés                   |
| fil d'Ariane                           | Accueil > Accompagnement 1-to-1 > …                                                                                                                        | Accueil > Coaching IA > Dirigeants / Individuel                                                                                                                                 | égal                                         |
| liens internes de `<main>` (distincts) | 23 / 23 / 27                                                                                                                                               | 31 / 31 / 31                                                                                                                                                                    | mieux                                        |
| mots de `<main>` (total / visibles)    | 873 / 594 ; 863 / 593 ; 974 / 869                                                                                                                          | 346 / 203 ; 384 / 220 ; 556 / 314                                                                                                                                               | PERDU : 60 %, 56 %, 43 %                     |
| FAQ visibles                           | 5 / 5 / 3                                                                                                                                                  | 3 / 3 / 4                                                                                                                                                                       | dégradé : questions d'origine remplacées     |
| images                                 | 0 / 0 / 4 (sans dimensions)                                                                                                                                | 4 décoratives                                                                                                                                                                   | égal                                         |
| plans du site                          | absentes (`src/app/sitemap.ts:270-272`)                                                                                                                    | identique                                                                                                                                                                       | égal (voulu : non canoniques)                |
| `llms.txt`                             | absentes                                                                                                                                                   | absentes                                                                                                                                                                        | égal (voulu)                                 |

**Perdu ou dégradé** : questions perdues, dirigeants : « Pourquoi un format 1-to-1 plutôt qu'une formation collective ? », « C'est vraiment confidentiel ? », « Dirigeant ou collaborateur : quelle formule choisir ? », « Qu'est-ce que je repars avec ? » ; individuel : « À qui s'adresse le coaching IA individuel ? », « Comment se passe un coaching individuel ? », « Mes données restent-elles confidentielles ? », « Et si je veux aller plus loin après ? ». H2 perdus : « 2 profils dirigeant ciblés », « 3 profils qui en bénéficient », « 4 bénéfices concrets et chiffrés ». `individuel/_v2027/contenu-2027.ts:65-66` : la description contient « Diagnostic IA de 45 min » (mot interdit, déjà là dans l'ancienne). Vision : « En bref » de 62 mots (au-dessus de 60) ; description en capitales (« DANS SON SECTEUR ») avec tiret long. Dirigeants : le title dit « Interventions dirigeants », le H1 dit « Coaching IA pour dirigeants ». 2 liens `?depuis=` par page.
**Gagné** : H1 clairs avec « Coaching IA », `WebPage` datée, « En bref » (53, 59, 62 mots), question prix sur chaque page, maillage entre les quatre pages, le H2 « Réservez votre Diagnostic IA, 45 min » (mot interdit) disparaît.
**GEO** : réponse directe présente partout. 3 à 4 questions visibles, réponses courtes (19 à 43 mots). Offre et prix cohérents (« sur devis »). Date visible et `dateModified`. La question « Mes données restent-elles confidentielles ? » n'a plus de réponse sur ces pages.
**Visuel avant le texte** : ces pages ne portent pas le classement (canonique ailleurs) : rester court. Remettre seulement la question de confidentialité et la question « dirigeant ou collaborateur », sous « Plus de questions ».
**Plan de correction**

1. `src/app/[locale]/interventions/individuel/_v2027/contenu-2027.ts:65-66` · actuel : « …Diagnostic IA de 45 min, devis sous 48 h. » · proposé : « Coaching IA individuel pour managers et indépendants : une journée en tête-à-tête sur les tâches de votre poste, puis un livrable écrit. Sur devis. » (147) · effet : mot interdit retiré.
2. `src/app/[locale]/interventions/dirigeants/_v2027/contenu-2027.ts:58` · actuel : `"Interventions dirigeants · 1-to-1 stratégique · Axion-IA.com"` · proposé : `"Coaching IA pour dirigeants, en tête-à-tête · Axion-IA.com"` (58) ; `:59-60` · proposé : « Coaching IA pour dirigeants : une journée en tête-à-tête, panorama de votre secteur, leviers classés et note de cadrage. Pour un seul dirigeant. » (144).
3. `src/app/[locale]/interventions/dirigeant-vision-strategique/_v2027/contenu-2027.ts:82` · actuel : `"Vision IA stratégique · 1 jour 1-to-1 · Axion-IA.com"` · proposé : `"Vision IA stratégique : journée du dirigeant · Axion-IA.com"` (59) ; `:83-84` · proposé : « Vision IA stratégique : une journée en tête-à-tête pour un dirigeant. Panorama de votre secteur, 5 à 10 leviers classés, note de cadrage. Sur devis. » (148) ; `:20-21` `enBref` · proposé : « La Vision IA stratégique est une journée en tête-à-tête avec un expert d'Axion-IA.com, pour un seul dirigeant : panorama de ce que l'IA change dans son secteur, 5 à 10 leviers classés et une note de cadrage écrite. Sur devis, partout en France ou à distance. » (46 mots) · effet : GEO +0,5.
4. Questions : rajouter sur dirigeants « C'est vraiment confidentiel ? » et « Dirigeant ou collaborateur : quelle formule choisir ? » ; sur individuel « Mes données restent-elles confidentielles ? » et « Comment se passe un coaching individuel ? » (textes de l'ancienne page) · effet : SEO +0,5, GEO +1.
5. `BoutonAppel.tsx:23` (commune) · effet : SEO +0,5.

---

#### `/fr/interventions/demande` · clé `interventions-demande` (allumée)

**Notes : SEO 9/10 · GEO 9,5/10.** Formulaire amélioré (FAQ, « En bref », date), une seule réserve : le H1 ne dit plus de quoi il s'agit et le fil d'Ariane contredit le title.

| Élément                                | Ancienne                                                           | 2027                                                                                | Verdict                                         |
| -------------------------------------- | ------------------------------------------------------------------ | ----------------------------------------------------------------------------------- | ----------------------------------------------- |
| title (longueur)                       | « Demander une formation IA pour vos équipes · Axion-IA.com » (57) | identique                                                                           | égal                                            |
| description (longueur)                 | 145                                                                | identique                                                                           | égal                                            |
| canonical / robots / hreflang          | soi / index, follow / fr + x-default                               | identique                                                                           | égal                                            |
| Open Graph et Twitter                  | image `/api/og/carte/page/interventions/demande`                   | identique                                                                           | égal                                            |
| H1                                     | « Demander une formation IA pour vos équipes »                     | « Votre besoin, en quelques mots »                                                  | dégradé : plus de mot-clé dans le H1            |
| plan des titres                        | 1 H2, 3 H3                                                         | 2 H2                                                                                | égal                                            |
| JSON-LD (types)                        | BreadcrumbList, ContactPage (WebSite en ligne)                     | BreadcrumbList, ContactPage (@id, dateModified, breadcrumb, publisher), FAQPage (3) | mieux                                           |
| fil d'Ariane                           | Accueil > Formations IA > Demande                                  | Accueil > Coaching IA > Demande                                                     | dégradé : title « formation », fil « coaching » |
| liens internes de `<main>` (distincts) | 3                                                                  | 7                                                                                   | mieux                                           |
| mots de `<main>` (total / visibles)    | 384 / 384                                                          | 423 / 321                                                                           | mieux                                           |
| FAQ visibles                           | 0                                                                  | 3, identiques au JSON-LD                                                            | mieux                                           |
| images                                 | 0                                                                  | 2 décoratives                                                                       | égal                                            |
| plans du site                          | `pages.xml`                                                        | identique                                                                           | égal                                            |
| `llms.txt`                             | absente                                                            | absente                                                                             | égal (page de formulaire)                       |

**Perdu ou dégradé** : H2 « Une réponse personnalisée et un cadrage sur mesure » et ses 3 étapes (« Vous remplissez le formulaire », « Nous vous appelons », « Vous pré-réservez sur le calendrier ») : repris en partie par la question « Que se passe-t-il après l'envoi ? ». 1 lien `?depuis=interventions-demande`. Le formulaire affiche des tirets longs et « PME » dans la liste des effectifs (libellés de champ).
**Gagné** : `FAQPage`, « En bref » de 46 mots, date visible, `ContactPage` reliée à l'organisation, liens vers l'appel, les formations, le coaching, le contact.
**GEO** : réponse directe de 46 mots qui dit à quoi sert le formulaire et ce qui suit. 3 questions visibles. Date visible et `dateModified`.
**Visuel avant le texte** : rien à ajouter. Le formulaire d'abord, les 3 questions repliées dessous : c'est le bon dosage.
Corrections conseillées (notes déjà à 9) : `src/app/[locale]/interventions/demande/_v2027/contenu-2027.ts:16` · actuel `"Votre besoin, en quelques mots"` · proposé `"Votre demande de formation IA ou de coaching, en quelques mots"` ; fil d'Ariane : parent « Formations IA » (`/fr/formations`) comme l'ancienne page, puisque le title parle de formation ; `BoutonAppel.tsx:23` (commune).

---

#### Redirections `/fr/interventions`, `/fr/catalogue`, `/fr/formations/entreprise`, `/fr/formations/tarifs` · sans clé

**Notes : SEO 9,5/10 · GEO sans objet.** Les quatre redirections sont en place et aucune n'est annoncée dans un plan du site.

| Élément                     | Ancienne                                                                                | 2027      | Verdict                                                |
| --------------------------- | --------------------------------------------------------------------------------------- | --------- | ------------------------------------------------------ |
| `/fr/interventions`         | 301/308 vers `/fr/formations` (`next.config.ts:940-943`, `permanent: true`)             | identique | égal ; non relevée, lue dans le code                   |
| `/fr/catalogue`             | 307 vers `/fr/formations` (relevé A et N ; `src/app/[locale]/catalogue/page.tsx:83-84`) | identique | égal : temporaire voulu (masquage réversible des prix) |
| `/fr/formations/entreprise` | 301/308 vers `/fr/formations` (`next.config.ts:739-742`)                                | identique | égal ; non relevée, lue dans le code                   |
| `/fr/formations/tarifs`     | 301/308 vers `/fr/tarifs` (`next.config.ts:744-747`)                                    | identique | égal ; non relevée, lue dans le code                   |
| plans du site               | absentes (`src/app/sitemap.ts:223-224`, `:266`, `:978-979`)                             | identique | égal                                                   |
| liens internes entrants     | aucun dans le relevé N (`hrefs_sources.json` : 0 source)                                | idem      | égal                                                   |

**Perdu ou dégradé** : rien. `/formations` (sans `/fr`) répond 301 vers `/fr/formations` dans les deux états.
**Gagné** : sans objet.
**Réserve** : `/fr/catalogue` en 307 ne transmet pas le signal d'une redirection définitive. C'est le choix écrit dans le code tant que les prix sont masqués.

---

#### Corrections communes à la famille

1. **`?depuis=` sur tous les boutons d'appel 2027.** Source unique : `src/components/pages-2027/socle/BoutonAppel.tsx:23`. Proposé : lien nu `/fr/appel`, l'origine du clic passant par l'événement Plausible. Liens écrits en dur à corriger aussi : `formations/_v2027/CorpsHub.tsx:264`, `un-a-un/_v2027/Corps.tsx:363`, `un-a-un/_v2027/BarreAppelPouce.tsx:14`. Touche les 12 pages 2027 de la famille (2 à 4 liens par page).
2. **`Course` à rebrancher en trois endroits, avec le même générateur `buildCourseJsonLd` (`src/lib/seo.ts:2251`) et le même `@id` que la fiche** : hub (`formations/_v2027/jsonld-2027.ts:39-48`, 4 nœuds), liste métiers et liste secteurs (`formations/metiers/_v2027/jsonld-liste.ts:22-31`, 9 et 8 nœuds). Total : 21 nœuds perdus, 13 déjà en ligne (hub + métiers).
3. **Doublon de plans du site** : `/fr/formations`, `/fr/formations/metiers`, `/fr/formations/secteurs` sortent dans `pages.xml` ET dans `formations.xml` (relevé `sm/_sitemap_pages.xml.txt` lignes 2 à 4 et `sm/_sitemap_formations.xml.txt` lignes 1 à 3). Le builder `buildFormationsSitemap` (`src/app/sitemap.ts:1725-1793`) les émet ; `EXCLUDED_FROM_INDEX` (`src/app/sitemap.ts:215`) ne les retire pas de `pages.xml`. Proposé : ajouter `"/formations"`, `"/formations/metiers"`, `"/formations/secteurs"` à `EXCLUDED_FROM_INDEX` (après la ligne 224), comme c'est fait pour `"/glossaire"`. Les clés existent dans `src/i18n/routing.ts:44`, `:55`, `:56`. Fichier partagé avec PC 3 (#3708) : passer par le journal. Défaut ancien, pas une régression de la refonte.
4. **Maillage vers les régions** : les pages `interventions` 2027 ont un `<details>` « Partout en France » avec les 18 régions ; le hub, les deux listes et les fiches ne l'ont pas. Réutiliser ce bloc sur `/fr/formations`, `/fr/formations/metiers`, `/fr/formations/secteurs`.
5. **Durées : une décision, trois canaux qui ne disent pas la même chose.** Pages 2027 : aucune durée. `llms.txt` : « de 4 heures à 2 jours » (`src/app/_llms/reference.ts:104`, `src/content/questions-reference.ts:64`) et « (7 à 8 heures) » (`questions-reference.ts:142`). Titles des pages `interventions` : « 1 jour ». Slug du séminaire : `seminaire-ia-toute-l-entreprise-1j`. À faire trancher une fois, puis aligner.
6. **`HowTo` et `ImageObject` retirés hors essai D21** sur `/fr/formations`, les fiches et `/fr/un-a-un` (toutes en ligne) : à inscrire au journal de PC 3 (garde O3).
7. **Texte indexable** : toutes les pages d'offre de la famille perdent 56 à 75 % de leurs mots. La règle commune : chaque bloc visuel court reçoit un `<details>` natif de 2 à 4 lignes tiré du catalogue. Aucun texte caché hors `<details>`.

#### Régressions bloquantes de la famille

**Pages DÉJÀ allumées (en ligne) : à corriger sans attendre**

1. `/fr/formations` : 4 `Course` perdus, 68 % du texte, 18 liens de régions, liens vers Coaching, Audit, Mise en place. SEO 6.
2. `/fr/formations/<slug>` (22 fiches) : `Service` perdu, `Course` sans `offers` ni `courseWorkload`, 8 questions sur 11, 71 à 75 % du texte, 48 liens « formation par ville », 10 liens secteurs et les liens glossaire par fiche. SEO 6, GEO 6,5. C'est la régression la plus lourde de la famille.
3. `/fr/formations/metiers` : 9 `Course` perdus, 9 H3 nommant les formations, 61 % du texte. SEO 6,5.
4. `/fr/un-a-un` : « individuel » sorti du title et du H1, `ItemList` perdue, 64 % du texte. SEO 6.
5. `?depuis=` sur toutes ces pages et sur `/fr/interventions/demande` (contraire à la règle du lien nu).
6. `HowTo` retirés hors D21 sur trois gabarits en ligne.

**Pages éteintes : à corriger avant d'allumer**

1. `/fr/formations/secteurs` : 8 `Course`, 8 H3, 59 % du texte, régions. Se corrige avec la page métiers (fichiers partagés). Ne pas l'allumer avant ; et sa sœur métiers est déjà en ligne avec le même défaut.
2. Clé `interventions` (4 pages) : mot interdit « Diagnostic IA » dans la description de `/fr/interventions/individuel`, « 1 jour » dans deux titles, quatre noms pour le coaching collaborateur, questions d'origine à remettre, « En bref » de 62 mots sur la vision stratégique.

#### Non vérifié

- Les 17 autres fiches (12 métier et secteur hors RH, séminaire) : non relevées une par une ; longueurs de title et « En bref » lus seulement dans le code du gabarit.
- `/fr/interventions`, `/fr/formations/entreprise`, `/fr/formations/tarifs` : absentes du relevé ; redirections lues dans `next.config.ts`, statut réel non mesuré.
- `lastmod` des plans du site pour la famille : les fichiers de `sm/` ne gardent que les URL.
- Vitesse, taille du `<head>` en production, état du site en ligne : hors de portée du relevé.
- Liens entrants de l'état A vers la famille : `hrefs_sources.json` ne couvre que l'état N.

---

### 3.3 Mise en place de l’IA, sites web IA, cas d’usage, simulateur

Source : le relevé (états A et N, 43 URL de la famille) et code du dépôt au commit 16f1d551. État des clés lu dans `src/lib/refonte/pages.ts`.
Allumées (en ligne) : `mise-en-place`, `mise-en-place-brique`, `mise-en-place-index`, `mise-en-place-fonction`, `sites-web`, `sites-web-gabarit`, `simulateur`. Éteintes : `demande-devis`, `diagnostic`, `simulateur-tunnel`, `cas-usage-hub`, `cas-usage`.
Commun à toute la famille, non répété plus bas : canonical = l'URL, hreflang `fr` + `x-default` = canonical, `index, follow` (sauf pages techniques), un seul H1, aucun saut de titre, aucune image sans `alt` ni sans dimensions, aucun lien interne en 404 dans les deux états, tout le texte est dans le HTML sans JavaScript. Image de partage 1200 × 675 (`/api/og/...`) : alignée par une autre session, non comptée.

---

#### `/fr/implementation` · clé `mise-en-place` (allumée)

**Notes : SEO 5,5/10 · GEO 7/10.** La page en ligne a perdu les trois quarts de son texte, le mot « automatiser » du title et du H1, et deux questions de référence que `llms.txt` lui attribue encore.

| Élément                             | Ancienne                                                                                                     | 2027                                                                              | Verdict                                                         |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------- | --------------------------------------------------------------- |
| title (longueur)                    | « Automatiser votre entreprise avec l’IA · Axion-IA.com » (53)                                               | « Mise en place de l’IA dans votre entreprise · Axion-IA.com » (58)               | dégradé : « automatiser » sorti                                 |
| description (longueur)              | « Appels d’offres, notes de frais, service client : nous automatisons vos tâches... » (150)                  | « Mise en place de l’IA dans votre entreprise : service client, ventes... » (149) | dégradé : plus aucun mot « automatis... »                       |
| canonical / robots / hreflang       | conformes                                                                                                    | conformes                                                                         | égal                                                            |
| Open Graph et Twitter               | image `/api/og/images/implementation-ia`, 1200 × 675                                                         | même image, titres à jour                                                         | égal                                                            |
| H1                                  | « Automatiser votre entreprise avec l’IA, sur mesure »                                                       | « Mise en place de l’IA : la même équipe produit plus. »                          | dégradé : mot-clé de l'ancienne page absent                     |
| plan des titres                     | 13 H2, 36 H3                                                                                                 | 7 H2, 0 H3, aucun saut                                                            | dégradé : 6 H2 et tous les H3 de prestations retirés            |
| JSON-LD (types)                     | Service, CollectionPage, ItemList (8), ImageObject ×2, HowTo, BreadcrumbList, FAQPage (9), WebPageElement ×2 | CollectionPage, Service (`#service`), ItemList (17), BreadcrumbList, FAQPage (7)  | PERDU : HowTo, 2 ImageObject ; mieux : `@id`, `about`, `author` |
| fil d'Ariane                        | visible + `BreadcrumbList` (« Implémentation IA »)                                                           | visible + `BreadcrumbList` (« Mise en place de l’IA »)                            | égal                                                            |
| liens internes de `<main>`          | 40 cibles                                                                                                    | 25 cibles                                                                         | PERDU : 25 cibles sur 40 (62 %)                                 |
| mots de `<main>` (total / visibles) | 3 739 / 3 300                                                                                                | 882 / 520                                                                         | PERDU : 76 % du texte indexable                                 |
| FAQ visibles                        | 9 (toutes hors repliable)                                                                                    | 7, identiques au JSON-LD                                                          | dégradé : 4 questions sans équivalent                           |
| images                              | 2, alt et dimensions                                                                                         | 4 décoratives (`alt=""`, `aria-hidden`), dimensions                               | égal                                                            |
| plans du site                       | `pages.xml`                                                                                                  | `pages.xml`                                                                       | égal                                                            |
| `llms.txt`                          | 3 lignes (prestation + 2 questions)                                                                          | mêmes lignes, 2 devenues fausses                                                  | dégradé : questions citées absentes de la page                  |

**Perdu ou dégradé**

- Mot-clé : « automatiser / automatisation » n'est plus ni dans le title, ni dans le H1, ni dans la description, ni dans aucun H2 (`_v2027/contenu-2027.ts:22-33`).
- H2 disparus : « Deux façons d'implémenter l'IA selon votre point de départ. », « Ce qu'on construit, concrètement. », « Tout ce qu'on peut implémenter pour vous. » (16 H3 de prestations : agents IA, chatbots, RAG, vision, e-commerce, comptabilité, logistique...), « De l'idée à la prod, sans mauvaise surprise. », « Quatre raisons de nous confier votre implémentation. », « L'implémentation IA disponible partout en France. ».
- Questions disparues sans équivalent : « Quelles tâches automatiser en premier dans une PME ? », « Y a-t-il une maintenance mensuelle obligatoire ? », « Et si je ne suis pas satisfait à la livraison ? », « C'est adapté à une entreprise comme la mienne ? ».
- Questions de référence : l'ancienne page portait mot pour mot `ref-automatisation-prix` et `ref-automatiser-premier` (`src/content/questions-reference.ts:114-129`). La 2027 reformule la première (« Combien coûte la mise en place d’une IA ? ») et retire la seconde, sans importer `QUESTIONS_REFERENCE` (aucun import dans `_v2027`). `llms.txt` et `llms-full.txt` rattachent toujours ces deux questions à cette URL (`src/app/_llms/reference.ts:138-139`, et la définition de la ligne 81).
- `HowTo` retiré (ancienne `page.tsx:166`) : retrait fait hors de l'essai D21, à signaler à PC 3. Les 4 étapes restent visibles (« Du constat aux heures rendues »).
- 2 `ImageObject` retirés (ancienne `page.tsx:202`) : logique, les deux photos ne sont plus affichées.
- Liens sortants perdus : 18 régions (`/fr/implantations/...`) et « Voir toutes les régions », « Formations IA » (`/fr/formations`), « Coaching IA 1-to-1 » (`/fr/un-a-un`), « Audit IA » et « Commencer par un audit » (`/fr/audit`), « Sites web & SaaS IA » (`/fr/sites-web-augmentes`), « Découvrir notre approche » (`/fr/a-propos`), « En savoir plus » (`/fr/visibilite-entreprise`).
- 2 liens `/fr/appel?depuis=mise-en-place-hero` et `...-fin` (faute commune, voir fin de fichier).

**Gagné** : bloc « En bref », 8 liens vers les pages par fonction, FAQ identique au JSON-LD, `Service` relié par `@id`, prix de la Journée IA et règle de déduction écrits en clair, ancre générique « En savoir plus » supprimée.

**GEO**

- Réponse directe : « En bref » de 31 mots sous le H1 (cible 30 à 45) : correct, mais il ne dit pas « automatiser ».
- Questions : 7 visibles, réponses de 42 à 56 mots, première phrase autonome. 4 des 9 anciennes perdues (44 %).
- Entités et prix : `Service` → `/#organization` par `@id` ; « 1 490 € HT », « 60 jours », « 5 000 € HT », « CGV, art. 47.7 » cohérents avec les autres pages.
- Date : « 19 décembre 2026 » visible et `dateModified` 2026-12-19 ; auteur relié à `/fr/equipe/williams#person`.
- `llms.txt` : deux questions pointent sur une page qui ne les contient plus (ligne fausse).
- Sans JavaScript : tout le texte est servi.

**Visuel avant le texte** : garder les 7 sections visuelles, et rendre le contenu retiré dans des `<details>` natifs sous les deux grilles : un repliable « Ce qu'on installe, par domaine » (les 16 prestations en une liste de 16 lignes d'une phrase) et un repliable « Sur vos outils actuels, ou de bout en bout ». Les 18 régions tiennent dans un `<details>` « Partout en France », comme le fait déjà le gabarit des briques (`CorpsBrique.tsx`).

**Plan de correction**

1. `src/app/[locale]/implementation/_v2027/contenu-2027.ts:22` · « Mise en place de l’IA dans votre entreprise · Axion-IA.com » · « Automatisation et mise en place de l’IA · Axion-IA.com » (54 caractères) · rend le mot-clé au title : SEO +1. À arbitrer par Will : le retrait venait de la FICHE-SEO ; requêtes réelles non vérifiées (pas d'accès à la Search Console).
2. `contenu-2027.ts:24` · description actuelle (149) · « Mise en place de l’IA : automatisez service client, ventes, administratif, RH. L’IA est reliée à vos outils, vous validez. Sur devis écrit. » (139) · cohérence title et description.
3. `contenu-2027.ts:33` · « En bref » de 31 mots · « La mise en place de l’IA par Axion-IA.com automatise vos tâches répétitives en reliant l’IA à vos outils : service client, ventes, administratif, RH. Vous validez avant tout envoi. Pour les entreprises, associations et collectivités, partout en France, sur devis écrit. » (40 mots) · GEO : réponse citable complète.
4. `contenu-2027.ts:163-195` (`faqHub`) · 1re question réécrite localement · importer `QUESTIONS_REFERENCE["ref-automatisation-prix"]` à la place de la 1re question, et ajouter `QUESTIONS_REFERENCE["ref-automatiser-premier"]` en 8e question (8 = plafond de la norme N13) · `llms.txt` redevient juste : GEO +0,5 ; questions perdues ramenées à 3 sur 9 : GEO +1 ; SEO +0,5.
5. `_v2027/CorpsHub.tsx` (après la grille des briques) et `contenu-2027.ts` · sections absentes · deux `<details>` : « Ce qu'on installe, par domaine » (16 lignes reprises de l'ancien H2 « Tout ce qu'on peut implémenter pour vous. », texte de `messages/fr.json` de l'ancienne page) et « Partout en France » (18 liens de régions + `/fr/implantations`) ; ajouter dans `HUB.liensFin` les liens « Formations IA » `/fr/formations`, « Coaching IA » `/fr/un-a-un`, « Audit IA » `/fr/audit`, « Sites web IA » `/fr/sites-web-augmentes`, « Ce que l’IA fait pour vous » `/fr/ce-que-l-ia-fait` (ce dernier seulement quand la clé `cas-usage-hub` est allumée) · liens perdus sous 50 % : SEO +0,5 ; texte indexable remonté au-dessus de 1 900 mots (perte sous 50 %) : SEO +0,5, GEO +0,75.
6. `_v2027/jsonld-2027.ts:77` (fin de `grapheHub`) · pas de `HowTo` · soit rétablir `buildHowToJsonLd({ locale: "fr", path: CHEMIN_HUB, name: "Mettre l’IA en place dans votre entreprise", steps: HUB.chemin.map(...) })` (les 4 étapes sont visibles), soit faire consigner le retrait par PC 3 (norme § 0 bis, point 6) · SEO +0,5.
7. `_v2027/ui-2027.tsx:102` · ``href={`/fr${RDV.href}?depuis=${encodeURIComponent(depuis)}`}`` · ``href={`/fr${RDV.href}`}`` · corrige d'un coup le hub, les 9 briques, les 2 index et les 8 fonctions : SEO +0,5 partout.

---

#### `/fr/implementation/<brique>` · clé `mise-en-place-brique` (allumée)

URL relevées : `ia-custom`, `chatbot`, `processus`, `structuration`, `crm-erp`, `documents`, `agents`, `integrations`, `no-code`.
**Notes : SEO 7/10 · GEO 7,5/10.** Title et description gardés au caractère près, mais l'image de partage est celle de l'audit, 54 % du texte et 2 questions sur 6 ont disparu.

| Élément                             | Ancienne                                                             | 2027                                                                                               | Verdict                                         |
| ----------------------------------- | -------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- | ----------------------------------------------- |
| title (longueur)                    | inchangé (54 à 60)                                                   | identique                                                                                          | égal                                            |
| description (longueur)              | inchangée (141 à 157)                                                | identique                                                                                          | égal                                            |
| canonical / robots / hreflang       | conformes                                                            | conformes                                                                                          | égal                                            |
| Open Graph et Twitter               | `/api/og/carte/page/implementation/<slug>`, alt = title              | `/api/og/images/audit-ia`, alt « Service Axion-IA.com : Audit IA de votre entreprise... »          | dégradé : image et alt d'une autre offre        |
| H1                                  | ex. « IA sur mesure pour entreprise : conçue pour votre métier »     | ex. « Une IA sur mesure pour votre métier. »                                                       | égal (mot-clé gardé au title)                   |
| plan des titres                     | 10 H2                                                                | 7 H2, aucun saut                                                                                   | dégradé : 2 H2 de contenu retirés               |
| JSON-LD (types)                     | BreadcrumbList, Service, FAQPage (6), WebPage, ImageObject ×2, HowTo | WebPage, Service (`#service` + catalogue), HowTo, ItemList (4 étapes), BreadcrumbList, FAQPage (4) | PERDU : 2 ImageObject ; mieux : ItemList, `@id` |
| fil d'Ariane                        | visible + liste, 3 niveaux                                           | visible + liste, libellés courts (« IA sur mesure »)                                               | égal                                            |
| liens internes de `<main>`          | 33 cibles                                                            | 41 cibles, 0 perdue                                                                                | mieux : 8 briques sœurs liées                   |
| mots de `<main>` (total / visibles) | 1 299 à 1 439 / 1 092 à 1 135                                        | 581 à 627 / 337 à 360                                                                              | PERDU : 52 à 60 % du texte                      |
| FAQ visibles                        | 6                                                                    | 4, identiques au JSON-LD                                                                           | dégradé : 2 à 3 questions perdues par page      |
| images                              | 0                                                                    | 4 décoratives, dimensions                                                                          | égal                                            |
| plans du site                       | `pages.xml`                                                          | `pages.xml`                                                                                        | égal                                            |
| `llms.txt`                          | `integrations` seule                                                 | inchangé                                                                                           | égal                                            |

**Perdu ou dégradé**

- Image de partage : `_v2027/meta-briques-2027.ts:26` pose `...partageCarte("audit-ia", SITE_URL)`. Les 9 briques partagent donc sur les réseaux la carte « Audit IA de votre entreprise ». L'ancienne page servait une carte propre à chaque brique.
- H2 disparus sur les 9 pages : « Repères chiffrés », « Trois niveaux de maturité technique » (3 H3 : Découverte, En cours, Avancée), « On cadre votre projet IA, au bon niveau », « Les mots clés de cette page, expliqués simplement » (les 4 liens de glossaire restent, sous « Pour aller plus loin »).
- Questions disparues, exemples : `ia-custom` « Avez-vous besoin de fine-tuner un modèle ou un RAG suffit-il ? », « Nos données sensibles sortent-elles de notre infrastructure ? », « Combien de temps pour mettre en production une IA sur-mesure ? » ; `integrations` « Comment évitez-vous les dépassements de coûts liés aux appels API ? », « Combien de connecteurs peut-on raccorder, et dans quel ordre ? » ; `chatbot` « Sur quels canaux peut-on déployer l'assistant ? », « Nos conversations et documents restent-ils confidentiels ? » ; `agents` « Mono-agent ou multi-agents, comment choisir ? », « Sur quels cas d'usage un agent est-il pertinent en B2B ? ».
- 2 `ImageObject` retirés (photos non affichées : cohérent).
- `WebPage.name` et `WebPage.description` du JSON-LD viennent de la fiche 2027 (`jsonld-briques-2027.ts:32-38`), pas du title ni de la meta description servis : deux libellés pour la même page (mineur).
- `HowTo` gardé (présent dans l'ancienne version, étapes visibles) : pas une faute.
- 2 liens `?depuis=` par page.

**Gagné** : « En bref » de 37 à 45 mots, 8 briques sœurs en lien, date visible, FAQ identique au JSON-LD, les 18 régions gardées dans un repliable « Partout en France ».

**GEO**

- Réponse directe : « En bref » conforme (qui, quoi, pour qui, sur devis écrit).
- Questions : 4 visibles de 35 à 50 mots ; 33 à 50 % des anciennes perdues.
- Faits citables : l'ancien bloc « Repères chiffrés » (ex. « 8-16 sem ») est retiré, ce qui est sain (chiffres non sourcés), mais rien ne le remplace : seules des définitions restent.
- Entités : `Service` relié à `/#organization`, « sur devis écrit » cohérent.
- Date : 19 décembre 2026 visible et `dateModified`.
- `llms.txt` : la question « Faut-il changer de logiciels pour intégrer l’IA ? » est rattachée à `/fr/implementation/integrations` (`reference.ts:140`) ; ni l'ancienne ni la nouvelle page ne la portent mot pour mot (écart ancien, non créé par la refonte).

**Visuel avant le texte** : remettre les 2 questions retirées dans le repliable « Autres questions » existant (6 au total, dans la limite de 8), et rendre « Trois niveaux de maturité » en un tableau de 3 lignes dans un `<details>` : zéro écran en plus à la lecture.

**Plan de correction**

1. `src/app/[locale]/implementation/_v2027/meta-briques-2027.ts:26` · `...partageCarte("audit-ia", SITE_URL),` · supprimer la ligne (la carte par page `/api/og/carte/page/implementation/<slug>` revient, comme sur l'ancienne page) · aperçu social juste : SEO +0,5.
2. `_v2027/contenu-briques-2027.ts` (tableau `faq` de chaque fiche) · 4 questions · remettre les 2 questions retirées de chaque brique (texte de `src/content/implementation.ts`, champ `fr.faqs`, réponses ramenées à 40-60 mots) · questions perdues à 0 : GEO +1, SEO +0,5.
3. `_v2027/CorpsBrique.tsx` (avant « Pour aller plus loin ») · section absente · `<details>` « Pour quel niveau de maturité ? » avec les 3 niveaux de l'ancienne page (une phrase chacun) · perte de texte sous 50 % : SEO +0,5, GEO +0,75.
4. `_v2027/jsonld-briques-2027.ts:32` et `:36` · `name: nom`, `description: descriptionBrique(f)` · `name: getImplementation(f.slug).fr.metaSeo.title.replace(" · Axion-IA.com", "")`, `description: getImplementation(f.slug).fr.metaSeo.description` · un seul libellé par page.
5. `?depuis=` : corrigé par le point 7 du hub.

---

#### `/fr/implementation/par-fonction` et `/fr/implementation/par-techno` · clé `mise-en-place-index` (allumée)

**Notes : SEO 9/10 · GEO 9/10.** Title et description gardés, un `CollectionPage` et un « En bref » gagnés ; seul `par-techno` perd du texte.

| Élément                             | Ancienne                                                                                                                                 | 2027                                                                              | Verdict                                        |
| ----------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- | ---------------------------------------------- |
| title (longueur)                    | « Automatisation IA : RH, ventes et clients · Axion-IA.com » (56) ; « Implémentation IA par technologie · 9 offres · Axion-IA.com » (59) | identiques                                                                        | égal                                           |
| description (longueur)              | 147 ; 156                                                                                                                                | identiques                                                                        | égal                                           |
| canonical / robots / hreflang       | conformes                                                                                                                                | conformes                                                                         | égal                                           |
| Open Graph et Twitter               | carte propre à la page                                                                                                                   | carte générique `implementation-ia`                                               | dégradé : alt générique, même image que le hub |
| H1                                  | « Automatisation IA par fonction : choisissez la vôtre » ; « Implémentation IA par brique techno »                                       | « L’IA mise en place fonction par fonction. » ; « Neuf façons de brancher l’IA. » | dégradé léger : mot-clé gardé au title seul    |
| plan des titres                     | 1 H2 ; 2 H2                                                                                                                              | 2 H2 ; 3 H2                                                                       | égal                                           |
| JSON-LD (types)                     | ItemList, BreadcrumbList (+ FAQPage sur `par-techno`)                                                                                    | CollectionPage, ItemList, BreadcrumbList (+ FAQPage)                              | mieux : CollectionPage daté, auteur            |
| fil d'Ariane                        | visible + liste                                                                                                                          | visible + liste                                                                   | égal                                           |
| liens internes de `<main>`          | 11 cibles                                                                                                                                | 14 ; 15 cibles, 0 perdue                                                          | mieux                                          |
| mots de `<main>` (total / visibles) | 231 / 231 ; 672 / 491                                                                                                                    | 220 / 220 ; 439 / 268                                                             | égal ; dégradé (−35 % sur `par-techno`)        |
| FAQ visibles                        | 0 ; 4                                                                                                                                    | 0 ; 4 identiques                                                                  | égal                                           |
| images                              | 0                                                                                                                                        | 4 décoratives                                                                     | égal                                           |
| plans du site                       | `pages.xml`                                                                                                                              | `pages.xml`                                                                       | égal                                           |
| `llms.txt`                          | absentes                                                                                                                                 | absentes                                                                          | égal                                           |

**Perdu ou dégradé** : H2 « IA Custom · grands comptes » et « Vous ne savez pas par où commencer ? » ; sur `par-techno`, les descriptions des 9 cartes sont réduites à un mot-image (« PDF → tableau »). La description de `par-techno` garde l'ancien vocabulaire « IA Custom premium » (`contenu-briques-2027.ts:705`) alors que la page dit « IA sur mesure ». 2 liens `?depuis=` par page.
**Gagné** : « En bref » de 32 et 36 mots, date visible (absente avant sur `par-techno`), `CollectionPage`.
**GEO** : réponse directe présente ; `par-fonction` n'a toujours aucune question visible (−1) ; `par-techno` garde ses 4 questions ; entités reliées ; date présente ; perte de texte de 35 % sur `par-techno`.
**Visuel avant le texte** : sous chaque carte de `par-techno`, une légende d'une phrase (celle de l'ancienne carte) suffit à rendre les 230 mots perdus sans changer la grille.
**Corrections conseillées (notes déjà à 9)** : `contenu-briques-2027.ts:705` · « ..., no-code, IA Custom premium. » · « ..., no-code, IA sur mesure. » ; ajouter sur `par-fonction` les 3 questions du hub les plus proches (coût, délai, par quelle fonction commencer) dans `CorpsIndex.tsx` ; `?depuis=` corrigé par le point 7 du hub.

---

#### `/fr/implementation/par-fonction/<slug>` · clé `mise-en-place-fonction` (allumée)

URL relevées : `service-client`, `ventes-prospection`, `marketing-communication`, `administratif`, `ressources-humaines`, `donnees-pilotage`, `metier-production`, `communication-interne`.
**Notes : SEO 9/10 (8,5 pour `service-client`, 9 pour `marketing-communication`) · GEO 9,5/10.** Le gabarit est meilleur que l'ancien ; il reste un title sans « automatisation » et une description trop courte.

| Élément                             | Ancienne                                                       | 2027                                                                                                      | Verdict                                       |
| ----------------------------------- | -------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- | --------------------------------------------- |
| title (longueur)                    | « Automatisations IA service client · Axion-IA.com » (48 à 59) | « Confier votre service client à l’IA · Axion-IA.com » ; autres : « Automatiser ... avec l’IA » (43 à 52) | dégradé sur `service-client` seul             |
| description (longueur)              | 132 à 158, style liste, « forfait fixe », « 24/7 »             | 119 à 152, phrase, « sur devis écrit »                                                                    | mieux ; `marketing-communication` à 119       |
| canonical / robots / hreflang       | conformes                                                      | conformes                                                                                                 | égal                                          |
| Open Graph et Twitter               | carte par page                                                 | carte par page, alt = nouveau title                                                                       | égal                                          |
| H1                                  | « Automatisations service client »                             | « Service client et IA : la même équipe répond plus vite. »                                               | mieux (phrase), mot « automatisation » absent |
| plan des titres                     | 4 H2                                                           | 4 H2, 7 H3 (tâches)                                                                                       | mieux                                         |
| JSON-LD (types)                     | BreadcrumbList, FAQPage (3), Service, ItemList                 | WebPage, Service (`#service`), ItemList, BreadcrumbList, FAQPage (4)                                      | mieux : WebPage daté                          |
| fil d'Ariane                        | visible + liste                                                | visible + liste                                                                                           | égal                                          |
| liens internes de `<main>`          | 4 cibles                                                       | 14 cibles ; 1 perdue (`/fr/audit`)                                                                        | mieux                                         |
| mots de `<main>` (total / visibles) | 422 à 481 / 325 à 384                                          | 572 à 635 / 240 à 257                                                                                     | mieux (+30 % indexable)                       |
| FAQ visibles                        | 3, génériques, identiques sur les 8 pages                      | 4, propres à la fonction                                                                                  | mieux                                         |
| images                              | 0                                                              | 4 décoratives                                                                                             | égal                                          |
| plans du site                       | `sitemap/implementation.xml`                                   | inchangé                                                                                                  | égal                                          |
| `llms.txt`                          | absentes                                                       | absentes                                                                                                  | égal                                          |

**Perdu ou dégradé** : le mot « automatisation(s) » sur `service-client` (title et H1) ; mots secondaires des anciens titles : « prospection » (ventes), « communication » (marketing), « production » (métier), « données » (pilotage) ; les 3 questions de gabarit (« Quel ROI... », « Combien de temps pour implémenter l'IA dans cette fonction ? », « Faut-il des données structurées ou un volume minimum ? ») : remplacées par 4 questions propres, l'intention « délai » est tenue par le hub (pénalité GEO comptée à moitié) ; lien « Audit IA » ; 2 liens `?depuis=` par page.
**Gagné** : « En bref » de 33 à 42 mots, date visible (absente avant), 7 fonctions sœurs en lien, lien vers `/fr/demande-devis`, « forfait fixe » et « 24/7 » retirés.
**GEO** : réponse directe conforme ; 4 questions de 42 à 57 mots ; `Service` relié à l'organisation ; « sur devis écrit » partout ; date et `dateModified` ; texte complet sans JavaScript.
**Visuel avant le texte** : le gabarit le fait déjà bien : 7 tuiles repliables, une phrase par tâche, un exemple fictif en `<figure>` avec légende.

**Plan de correction**

1. `src/app/[locale]/implementation/_v2027/contenu-2027.ts:255` · « Confier votre service client à l’IA · Axion-IA.com » · « Automatisation IA du service client · Axion-IA.com » (50) · mot-clé rendu : SEO +1 sur `service-client`.
2. `contenu-2027.ts:446` (`benefice`, d'où sort la description par `descriptionFonction`, `:1033`) · « Publications, newsletter, visuels : l’IA prépare, vous relisez avant l’envoi. » (description servie : 119) · « Publications, newsletter, visuels, messages : l’IA prépare votre marketing, vous relisez avant l’envoi. » (description servie : 145) · SEO +0,5 sur `marketing-communication`.
3. `?depuis=` : corrigé par le point 7 du hub (SEO +0,5 sur les 8 pages).

---

#### `/fr/sites-web-augmentes` · clé `sites-web` (allumée)

**Notes : SEO 7,5/10 · GEO 7/10.** Title gardé, mais 79 % du texte retiré, un « En bref » de 17 mots et 3 questions perdues.

| Élément                             | Ancienne                                                                                              | 2027                                                                                        | Verdict                                            |
| ----------------------------------- | ----------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- | -------------------------------------------------- |
| title (longueur)                    | « Chatbot IA : votre site répond aux clients · Axion-IA.com » (57)                                    | identique                                                                                   | égal                                               |
| description (longueur)              | « Vos clients posent toujours les mêmes questions ?... » (154)                                        | « Un chatbot IA répond à vos clients sur votre site... » (155)                              | mieux : porte le mot-clé                           |
| canonical / robots / hreflang       | conformes                                                                                             | conformes                                                                                   | égal                                               |
| Open Graph et Twitter               | carte par page                                                                                        | même carte, alt réécrit                                                                     | égal                                               |
| H1                                  | « Un chatbot IA sur votre site web, qui répond avec vos contenus »                                    | « Sites web IA : votre site répond à vos clients, même le soir et le week-end »             | dégradé léger : « chatbot IA » reste au title seul |
| plan des titres                     | 17 H2, 43 H3                                                                                          | 9 H2, 14 H3, aucun saut                                                                     | dégradé : 8 H2 retirés                             |
| JSON-LD (types)                     | Service, CollectionPage, ItemList, ImageObject ×2, BreadcrumbList, WebPageElement, HowTo, FAQPage (8) | CollectionPage, Service, ItemList (13), HowTo, FAQPage (7), BreadcrumbList, tous avec `@id` | PERDU : 2 ImageObject ; mieux : graphe relié       |
| fil d'Ariane                        | visible + liste (« Sites web & SaaS IA »)                                                             | visible + liste (« Sites web IA »)                                                          | égal                                               |
| liens internes de `<main>`          | 41 cibles                                                                                             | 34 cibles ; 18 perdues (44 %)                                                               | dégradé : 18 régions retirées, 10 villes ajoutées  |
| mots de `<main>` (total / visibles) | 3 957 / 3 462                                                                                         | 849 / 462                                                                                   | PERDU : 79 % du texte                              |
| FAQ visibles                        | 8 + 4 questions de couverture                                                                         | 7, identiques au JSON-LD                                                                    | dégradé : 3 questions sans équivalent              |
| images                              | 29, dont 22 sans dimensions                                                                           | 7, 1 avec alt, toutes avec dimensions                                                       | mieux                                              |
| plans du site                       | `pages.xml`                                                                                           | `pages.xml`                                                                                 | égal                                               |
| `llms.txt`                          | 1 ligne                                                                                               | même ligne                                                                                  | égal                                               |

**Perdu ou dégradé**

- H2 disparus : « Du site vitrine à la plateforme SaaS, on couvre toute la chaîne. », « Du pixel au déploiement, un savoir-faire complet. », « L'IA dans votre site, sans boîte noire ni dépendance. », « On s'intègre à votre stack, jamais l'inverse. », « Le bon moment, c'est maintenant », « Couverture géographique France & international », « Des sites et plateformes IA, pensés pour votre métier ».
- Questions disparues sans équivalent : « Nouvelle plateforme ou augmentation de l'existant : comment choisir ? », « Qu'est-ce que ça veut dire concrètement, une plateforme IA-native ? », « Qui est propriétaire du code et des données ? ».
- « En bref » de 17 mots (`_v2027/contenu-2027.ts:37-38`). Le type du fichier fixe « Phrase citable, 20 mots au plus » (`contenu-2027.ts:227`) : règle locale contraire à la norme N10 (30 à 45 mots).
- 18 liens de régions retirés ; 2 `ImageObject` retirés (photos non affichées) ; `@id` de la page changé de `#collectionpage` à `#webpage` (`jsonld-2027.ts:52`) ; 2 liens `?depuis=`.
- `HowTo` gardé (présent avant) : pas une faute.

**Gagné** : 13 sous-pages toutes liées (4 de plus qu'avant : WooCommerce, PrestaShop, Magento, design), 10 pages de villes « sites web », images décrites, FAQ identique au JSON-LD.

**GEO**

- Réponse directe : présente mais trop courte (17 mots), sans « Axion-IA.com », sans public ni lieu.
- Questions : 7 visibles de 45 à 59 mots ; 3 des 8 anciennes perdues (37 %).
- Entités : `Service` → organisation, `audience` déclarée ; « sur devis » cohérent ; aucun prix affiché.
- Date : 16 décembre 2026 visible et `dateModified`.
- `llms.txt` : ligne juste.

**Visuel avant le texte** : ajouter sous « Ou partir d’une page blanche » un `<details>` « Site existant ou nouvelle plateforme : comment choisir ? » (un tableau de 2 colonnes, 4 lignes), et passer les 18 régions dans le repliable « Les villes » déjà présent.

**Plan de correction**

1. `src/app/[locale]/sites-web-augmentes/_v2027/contenu-2027.ts:37-38` · « Un chatbot IA répond à vos visiteurs avec vos contenus, cite sa source et passe la main. » (17 mots) · « Axion-IA.com ajoute à votre site web un chatbot IA qui répond à vos visiteurs avec vos contenus, cite sa source et passe la main à une personne. Pour les entreprises, associations et collectivités, partout en France, sans refaire le site, sur devis écrit. » (43 mots) · GEO +0,5.
2. `contenu-2027.ts` (`faqHub`) · 7 questions · ajouter en 8e « Qui est propriétaire du code et des données ? » (réponse de l'ancienne page, portée à 40 mots) · questions perdues à 25 % : GEO +1.
3. `_v2027/Corps.tsx` (section « Ou partir d’une page blanche », vers `:430`) · pas de comparaison · `<details>` « Site existant ou nouvelle plateforme : comment choisir ? » qui reprend les deux réponses retirées (« Nouvelle plateforme ou augmentation... », « plateforme IA-native ») · SEO +0,5.
4. `_v2027/Corps.tsx` (repliable « Les villes ») · 10 villes + « Toutes les implantations » · y ajouter les 18 liens de régions de l'ancienne page · liens perdus à 0.
5. `?depuis=` : `src/components/pages-2027/socle/BoutonAppel.tsx:23` (voir corrections communes) · SEO +0,5.
6. Texte : avec les points 2 à 4, l'indexable reste loin de l'ancien (3 957 mots). Décision à prendre par Will et PC 3 : accepter la perte, ou reverser en repliables les sections « savoir-faire » et « stack » (non comptées ici).

---

#### `/fr/sites-web-augmentes/<slug>` · clé `sites-web-gabarit` (allumée)

URL relevées : `chatbot-rag`, `recherche-semantique`, `sans-refonte`, `plateforme-native`, `recommandation`, `wordpress`, `creer-saas-ia`, `shopify`, `personnalisation`, `magento`, `prestashop`, `woocommerce`, `ux-ui-product-design`.
**Notes : SEO 7/10 · GEO 7/10** (SEO 5,5 pour les 6 pages qui ne sont pas un assistant ; 6 pour `magento`, `prestashop`, `woocommerce` ; 4,5 pour `ux-ui-product-design`). Un gabarit d'assistant appliqué à 13 pages : le JSON-LD nomme « Assistant IA » des pages de design ou de plateforme, le « En bref » fait 14 à 18 mots, 4 pages sont hors des plans du site.

| Élément                             | Ancienne                                                                       | 2027                                                                    | Verdict                                                 |
| ----------------------------------- | ------------------------------------------------------------------------------ | ----------------------------------------------------------------------- | ------------------------------------------------------- |
| title (longueur)                    | 50 à 60                                                                        | identique                                                               | égal                                                    |
| description (longueur)              | 145 à 157                                                                      | identique                                                               | égal                                                    |
| canonical / robots / hreflang       | conformes                                                                      | conformes                                                               | égal                                                    |
| Open Graph et Twitter               | carte par page                                                                 | identique                                                               | égal                                                    |
| H1                                  | ex. « IA pour votre boutique Shopify : un assistant qui répond à vos clients » | ex. « Votre boutique Shopify répond à vos clients, même le soir »       | égal (nom de plateforme gardé)                          |
| plan des titres                     | 10 H2                                                                          | 7 H2, 8 H3                                                              | dégradé : H2 génériques, mal accordés                   |
| JSON-LD (types)                     | BreadcrumbList, Service, FAQPage, HowTo, ImageObject ×2                        | WebPage, Service (`isRelatedTo` le hub), HowTo, FAQPage, BreadcrumbList | PERDU : 2 ImageObject ; dégradé : noms faux sur 6 pages |
| fil d'Ariane                        | visible + liste                                                                | visible + liste, libellés courts                                        | égal                                                    |
| liens internes de `<main>`          | 30 à 31 cibles                                                                 | 14 à 19 ; 20 perdues (67 %)                                             | PERDU : 18 régions, « Audit IA »                        |
| mots de `<main>` (total / visibles) | 990 à 1 101 / 923 à 986                                                        | 481 à 556 / 327 à 348                                                   | PERDU : 44 à 54 %                                       |
| FAQ visibles                        | 4 (5 sur `chatbot-rag`)                                                        | 5, identiques au JSON-LD                                                | dégradé : questions toutes réécrites                    |
| images                              | 0                                                                              | 4 décoratives                                                           | égal                                                    |
| plans du site                       | 9 pages sur 13 dans `pages.xml`                                                | inchangé                                                                | dégradé (ancien) : 4 pages absentes                     |
| `llms.txt`                          | absentes                                                                       | absentes                                                                | égal                                                    |

**Perdu ou dégradé**

- JSON-LD faux : `_v2027/jsonld-2027.ts:130` écrit ``name: `Assistant IA : ${p.nom}` `` et `:142` ``name: `Ajouter un assistant IA à son site : ${p.nom}, avec Axion-IA.com` ``. Résultat relevé : `Service.name` « Assistant IA : Design UX/UI », « Assistant IA : Plateforme sur mesure », `HowTo.name` « Ajouter un assistant IA à son site : Design UX/UI, avec Axion-IA.com ». Faux sur `ux-ui-product-design`, `plateforme-native`, `creer-saas-ia`, `recherche-semantique`, `recommandation`, `personnalisation` ; redondant sur `chatbot-rag` (« Assistant IA : Assistant IA »). `serviceType` « Ajout d’un assistant IA à un site web » (`:132`) est faux sur les mêmes pages.
- H2 de gabarit mal accordés : « Questions sur Assistant IA », « Questions sur Design UX/UI », « D’autres plateformes » et « Refaire, ou ajouter ? » sur des pages qui ne parlent pas de plateforme.
- H2 disparus : « Ce qu'on observe » / « Comment on travaille », « Un devis écrit, avec un devis écrit » (titre fautif, retrait sain), « ... disponible partout en France. ».
- Questions disparues, exemples : `chatbot-rag` « Où sont hébergées les données ? », « Comment s'intègre-t-il à mon site ? », « Combien de temps pour le mettre en ligne ? » ; `magento` « Magento Open Source ou Adobe Commerce ? » ; `plateforme-native` « Et la conformité ? », « Comment éviter l'effet tunnel ? » ; `ux-ui-product-design` « Le design est-il livré prêt à développer ? », « Vous respectez notre charte graphique ? ».
- « En bref » de 14 à 18 mots sur les 13 pages (`contenu-2027.ts:303` à `:1214`).
- Plans du site : `magento`, `prestashop`, `woocommerce`, `ux-ui-product-design` sont absentes de `pages.xml` dans les deux états. Cause : `pages.xml` est bâti par la boucle sur `routing.pathnames` (`src/app/sitemap.ts:951`, commentaire `:841`), et `src/i18n/routing.ts:194-204` ne déclare que 9 sous-pages (ajout du 2026-06-03). Aucune ligne d'exclusion ne les vise (`sitemap.ts:218-250`) et elles sont en `index, follow` : c'est un oubli, pas un choix. Les 4 pages ne figurent dans aucun autre plan relevé (dossier `sm/`).
- 2 `ImageObject` retirés ; 2 liens `?depuis=` par page.
- Hors refonte, relevé : la description de `ux-ui-product-design` promet « Devis 48 h. » (ancienne, gardée telle quelle).

**Gagné** : `WebPage` daté sur les 13 pages (4 n'avaient aucune date), `Service` relié au hub, pages sœurs en lien, FAQ identique au JSON-LD.

**GEO**

- Réponse directe trop courte, sans « Axion-IA.com », sans public ni lieu.
- Questions : 5 visibles, mais de 20 à 41 mots (sous la cible 40-60) ; plus de 30 % des anciennes perdues.
- Entités : nom de service faux sur 6 pages (voir plus haut) ; « sur devis » cohérent.
- Date : 16 décembre 2026 visible et `dateModified`.
- Glossaire : 3 à 4 liens de définitions gardés (les fiches `hallucination`, `ia-generative`, `prompt`, `llm` n'ont pas été testées par le relevé : statut non vérifié).

**Visuel avant le texte** : le repliable « Toutes les questions » existe : y remettre 2 anciennes questions par page. La comparaison « Refaire, ou ajouter ? » doit devenir, sur les 3 pages « page blanche », un bloc propre (« Coder d'abord, ou dessiner d'abord ? » est déjà le contenu de la page design : seul le H2 est à changer).

**Plan de correction**

1. `src/app/[locale]/sites-web-augmentes/_v2027/jsonld-2027.ts:130` · ``name: `Assistant IA : ${p.nom}` `` · `name: sansMarque(meta.titre)` · nom conforme au visible : SEO +1,5 sur 6 pages.
2. `jsonld-2027.ts:132` · `serviceType: "Ajout d’un assistant IA à un site web"` · `serviceType: p.variante === "page-blanche" ? "Conception de site ou de plateforme avec l’IA" : "Ajout de l’IA à un site web"`.
3. `jsonld-2027.ts:142-143` · nom et description « Ajouter un assistant IA à son site : ... » · ``name: `Comment se passe : ${sansMarque(meta.titre)}` ``, ``description: `Les quatre étapes du projet « ${p.nom} » avec Axion-IA.com.` ``.
4. `src/i18n/routing.ts:204` (après la ligne `personnalisation`) · 4 clés absentes · ajouter `"/sites-web-augmentes/woocommerce": "/sites-web-augmentes/woocommerce",` et les 3 mêmes lignes pour `prestashop`, `magento`, `ux-ui-product-design` · entrée dans `pages.xml` : SEO +1 sur 4 pages. Fichier de plan du site : annonce préalable à PC 3 (norme § 0 bis, point 5).
5. `contenu-2027.ts:227` · « Phrase citable, 20 mots au plus. » · « Phrase citable, 30 à 45 mots (norme N10). » ; puis les 13 champs `bref` (GEO +0,5) :
   - `:303` wordpress · « Axion-IA.com ajoute à votre site WordPress un assistant IA qui répond à vos visiteurs avec vos articles et vos pages, cite sa source et passe la main à une personne. Sans changer de thème ni refaire le site, partout en France, sur devis écrit. » (44)
   - `:385` woocommerce, `:470` shopify, `:551` prestashop · « Axion-IA.com ajoute à votre boutique [WooCommerce | Shopify | PrestaShop] un assistant IA qui répond à vos clients avec vos fiches produit, cite sa source et passe la main à une personne. Votre boutique reste en place, partout en France, sur devis écrit. » (39)
   - `:628` magento · « Axion-IA.com ajoute à votre boutique Magento un assistant IA qui répond à vos clients avec votre catalogue, cite sa source et passe la main à une personne. Sans migration vers une autre plateforme, partout en France, sur devis écrit. » (39)
   - `:699` sans-refonte · « Axion-IA.com ajoute un assistant IA à votre site actuel, quel que soit l’outil qui l’a construit. Il répond à vos visiteurs avec vos contenus, cite sa source et passe la main à une personne. Sans refonte, partout en France, sur devis écrit. » (42)
   - `:767` chatbot-rag · « Axion-IA.com met sur votre site un assistant IA qui répond à vos visiteurs à partir de vos documents, cite sa source et passe la main à une personne quand il ne sait pas. Pour les entreprises, associations et collectivités, sur devis écrit. » (42)
   - `:849` recherche-semantique · « Axion-IA.com installe sur votre site une recherche intelligente : elle comprend la demande du client, même mal formulée, et retrouve la bonne page ou le bon produit. Elle s’ajoute à votre site actuel, partout en France, sur devis écrit. » (38)
   - `:930` recommandation · « Axion-IA.com ajoute à votre site un module de recommandation de produits par l’IA : chaque visiteur voit le produit suivant le plus pertinent pour lui. Il s’ajoute à votre boutique actuelle, partout en France, sur devis écrit. » (36)
   - `:1006` personnalisation · « Axion-IA.com personnalise votre site avec l’IA : le message, les contenus et le parcours s’adaptent à chaque visiteur, selon des règles que vous validez. La personnalisation s’ajoute à votre site actuel, partout en France, sur devis écrit. » (36)
   - `:1081` plateforme-native · « Axion-IA.com construit votre plateforme en ligne sur mesure, avec l’IA pensée dès la conception et appuyée sur vos données métier. Vous testez chaque étape et vous gardez la main sur le résultat. Partout en France, sur devis écrit. » (38)
   - `:1145` creer-saas-ia · « Axion-IA.com transforme votre idée de produit en ligne en plateforme avec l’IA, construite par étapes que vous testez l’une après l’autre. Pour les entreprises, associations et collectivités, partout en France, sur devis écrit. » (33)
   - `:1214` ux-ui-product-design · « Axion-IA.com dessine votre site ou votre application avant de le coder : maquettes des écrans clés et prototype testable par de vrais visiteurs. Vous validez le parcours avant le développement. Partout en France, sur devis écrit. » (35)
6. `_v2027/Corps.tsx` (gabarit, H2 de FAQ et des pages voisines, vers `:600-660`) · « Questions sur {nom} », « D’autres plateformes » · libellés selon `p.variante` : « Vos questions sur l’assistant IA », « Vos questions sur le design UX/UI », et « Les autres pages Sites web IA » hors variante `plateforme` ; « Refaire, ou ajouter ? » remplacé par `p.non.t` / `p.oui.t` sur la variante `page-blanche` (lignes exactes à relire : non vérifiées une à une).
7. `contenu-2027.ts` (tableau `faq` des 13 pages) · 5 questions · remettre 2 anciennes questions par page (source : `src/content/sites-web.ts`), réponses de 40 à 60 mots · GEO +1, SEO +0,5.
8. `_v2027/Corps.tsx` (fin du gabarit) · pas de régions · `<details>` « Partout en France » avec les 18 régions (comme `CorpsBrique.tsx`) · liens perdus à 1 : SEO +0,5.
9. `?depuis=` : `BoutonAppel.tsx:23` (corrections communes).

---

#### `/fr/roi` · clé `simulateur` (allumée)

**Notes : SEO 6/10 · GEO 8/10.** Title, description et outil gardés ; la page perd son `ItemList`, 66 de ses 68 liens sortants et 45 % de son texte.

| Élément                             | Ancienne                                                                                     | 2027                                                               | Verdict                                        |
| ----------------------------------- | -------------------------------------------------------------------------------------------- | ------------------------------------------------------------------ | ---------------------------------------------- |
| title (longueur)                    | « Quelles tâches automatiser d’abord ? Gratuit · Axion-IA.com » (59)                         | identique                                                          | égal                                           |
| description (longueur)              | 147                                                                                          | identique                                                          | égal                                           |
| canonical / robots / hreflang       | conformes                                                                                    | conformes                                                          | égal                                           |
| Open Graph et Twitter               | carte par page                                                                               | identique                                                          | égal                                           |
| H1                                  | « Quelles tâches votre entreprise doit automatiser en premier ? »                            | « Quelles tâches confier à l’IA en premier pour gagner le plus ? » | dégradé léger : « automatiser » reste au title |
| plan des titres                     | 5 H2, 8 H3                                                                                   | 7 H2, 5 H3                                                         | égal                                           |
| JSON-LD (types)                     | WebPage, WebApplication, ItemList (10 secteurs), ImageObject ×2, FAQPage (7), BreadcrumbList | WebPage, WebApplication, FAQPage (7), BreadcrumbList               | PERDU : ItemList, 2 ImageObject                |
| fil d'Ariane                        | Accueil › Simulateur de gains                                                                | Accueil › Ressources › Simulateur de gains (visible = liste)       | égal (un niveau de plus)                       |
| liens internes de `<main>`          | 68 cibles                                                                                    | 9 cibles                                                           | PERDU : 66 cibles sur 68                       |
| mots de `<main>` (total / visibles) | 2 021 / 1 195                                                                                | 1 104 / 590                                                        | dégradé : −45 %                                |
| FAQ visibles                        | 7                                                                                            | 7 ; 5 identiques, 2 « réponse différente »                         | dégradé : lien glissé dans le bloc réponse     |
| images                              | 2, alt et dimensions                                                                         | 3 décoratives                                                      | égal                                           |
| plans du site                       | `pages.xml`                                                                                  | `pages.xml`                                                        | égal                                           |
| `llms.txt`                          | absente                                                                                      | absente                                                            | à ajouter (le Guide IA y est)                  |

**Perdu ou dégradé**

- Maillage : H2 « Les gains ne tombent pas au même endroit » retiré, avec 10 liens de secteurs (`/fr/secteurs/...`), 55 liens `/fr/formations/par-ville/...`, « Audit IA », « Implémentation », et les deux fiches `/fr/faq/roi-mesurer` et `/fr/faq/cout-projet-ia-pme`. L'ancienne page disait pourquoi elle les gardait (`roi/page.tsx:36-39` et `:908-913` : « les ~70 liens qui font vivre cette page dans l'index »). Effet en retour : ces 67 pages perdent un lien entrant.
- `ItemList` des 10 secteurs retiré (ancienne `page.tsx:421`).
- FAQ : les 2 réponses dites différentes (« Les chiffres du simulateur sont-ils des chiffres réels ? », « Mes réponses sont-elles enregistrées ? ») ont le même texte que le JSON-LD ; l'écart vient du lien posé DANS le bloc `data-faq-a` (`_v2027/Corps.tsx:65-73`). Compté −0,5, pas −1,5.
- `WebPage` 2027 sans `breadcrumb` ni `author` ; `FAQPage` sans `author` ni `publisher` (`_v2027/jsonld-2027.ts:15-22` et `:49-52`).
- 1 lien `/fr/appel?depuis=simulateur` (`Corps.tsx:445`).

**Gagné** : « En bref » de 40 mots, H2 « Ce que contient votre rapport », liens vers Journée IA, Guide IA, FAQ, Transparence IA, 7 hypothèses gardées en repliables.

**GEO**

- Réponse directe : « En bref » conforme (qui, quoi, gratuit, sans inscription).
- Questions : 7 gardées, 34 à 59 mots.
- Faits citables : « 218 jours ouvrés », « 1 607 h par an », « 24 tâches », « plafond 60 % » : bons, mais aucune source externe (durée légale : pas de lien Légifrance ou service-public) : −0,5.
- Entités : `WebApplication` gratuite (`price: "0"`) fournie par l'organisation : cohérent avec « gratuit ».
- Date : 16 décembre 2026 visible et `dateModified`.
- `llms.txt` : outil de référence absent.

**Visuel avant le texte** : rendre les 10 secteurs en une rangée de pastilles sous « Et ensuite ? », et les villes dans un `<details>` « Par ville » fermé : une ligne à l'écran, 65 liens dans le HTML.

**Plan de correction**

1. `src/app/[locale]/roi/_v2027/Corps.tsx:65-73` · le `<p>` du lien est dans `<div className="rep" data-faq-a>` · sortir le bloc `{x.lien ? (...) : null}` après la fermeture du `div` · FAQ identique au JSON-LD : SEO +0,5.
2. `_v2027/Corps.tsx` (section « Et ensuite ? », vers `:400-430`) et `_v2027/jsonld-2027.ts:54` · pas de secteurs · pastilles des 10 secteurs (mêmes libellés et slugs que l'ancienne `page.tsx:934`) + `buildItemListJsonLd` des 10 secteurs ajouté au tableau rendu · type rendu : SEO +1 ; H2 rendu : SEO +0,5.
3. `_v2027/contenu-2027.ts:224-232` (`ENSUITE`) · 3 cartes · ajouter « Mise en place de l’IA » `/implementation`, « Audit IA » `/audit`, « Mesurer le retour sur investissement » `/faq/roi-mesurer`, « Coût d’un projet IA en PME » `/faq/cout-projet-ia-pme`.
4. Villes : `<details>` « Par ville » avec les 55 liens `/fr/formations/par-ville/...` de l'ancienne page · liens perdus sous 50 % : SEO +0,5. À valider par PC 3 (pages de villes : son domaine).
5. `_v2027/jsonld-2027.ts:15-22` · `buildWebPageJsonLd({...})` sans fil ni auteur · ajouter ``breadcrumb: { "@id": `${URL_PAGE}#breadcrumb` }`` et `extra: { author: { "@id": FOUNDER_PERSON_ID } }`.
6. `_v2027/contenu-2027.ts:163-164` (hypothèse « Équivalent temps plein ») · pas de source · ajouter sous le repliable un lien externe vers la fiche « Durée légale du travail » de service-public.fr · GEO +0,5.
7. `src/app/_llms/reference.ts` (section « Ressources de référence ») · `/roi` absent · une ligne « [Simulateur de gains IA](https://axion-ia.com/fr/roi): outil gratuit, sans inscription : une dizaine de questions, un rapport avec les premières tâches à confier à l’IA et une fourchette de temps et d’argent récupérables. » · GEO +0,5. Fichier `llms` : annonce à PC 3.
8. `?depuis=` : `BoutonAppel.tsx:23`.

---

#### `/fr/simulateur` · clé `simulateur-tunnel` (éteinte)

**Notes : SEO 10/10 · GEO sans objet.** Page technique identique dans les deux états.

| Élément                       | Ancienne                                                        | 2027                                                  | Verdict |
| ----------------------------- | --------------------------------------------------------------- | ----------------------------------------------------- | ------- |
| title (longueur)              | « Quelles tâches automatiser en premier ? · Axion-IA.com » (54) | identique                                             | égal    |
| description                   | 129                                                             | identique                                             | égal    |
| canonical / robots / hreflang | `noindex, nofollow`, pas de hreflang                            | identique (`simulateur/layout.tsx:14`, `page.tsx:58`) | égal    |
| Open Graph et Twitter         | aucune image                                                    | identique                                             | égal    |
| H1                            | 1                                                               | 1, même texte                                         | égal    |
| JSON-LD                       | aucun                                                           | aucun                                                 | égal    |
| liens internes de `<main>`    | 0                                                               | 0                                                     | égal    |
| mots de `<main>`              | 131                                                             | 129                                                   | égal    |
| plans du site                 | exclue (`src/app/sitemap.ts:250`)                               | exclue                                                | égal    |

**Perdu ou dégradé** : rien. **Gagné** : rien à signaler. Aucun lien entrant relevé dans les deux états (attendu pour un tunnel d'annonce). Allumage sans risque SEO.

---

#### `/fr/diagnostic` · clé `diagnostic` (éteinte)

**Notes : SEO 9,5/10 · GEO 9,5/10.** La version 2027 corrige l'ancienne (qui n'avait ni hreflang ni image de partage) : prête à allumer.

| Élément                             | Ancienne                                                            | 2027                                                           | Verdict                                    |
| ----------------------------------- | ------------------------------------------------------------------- | -------------------------------------------------------------- | ------------------------------------------ |
| title (longueur)                    | « Score IA TPE-PME : test de maturité gratuit · Axion-IA.com » (58) | « Score IA TPE-PME : test de maturité IA · Axion-IA.com » (53) | dégradé léger : « gratuit » sorti du title |
| description (longueur)              | 151                                                                 | 153                                                            | égal                                       |
| canonical / robots / hreflang       | canonical seul, AUCUN hreflang                                      | canonical + `fr` + `x-default`                                 | mieux                                      |
| Open Graph et Twitter               | aucune image                                                        | carte `/api/og/carte/page/diagnostic`                          | mieux                                      |
| H1                                  | « Score IA TPE-PME : où en est votre entreprise avec l'IA ? »       | même phrase                                                    | égal                                       |
| plan des titres                     | 5 H2                                                                | 5 H2, 2 H3                                                     | égal                                       |
| JSON-LD (types)                     | WebApplication, BreadcrumbList                                      | WebApplication (`#app`), WebPage, BreadcrumbList, FAQPage (4)  | mieux                                      |
| fil d'Ariane                        | visible + liste                                                     | visible + liste                                                | égal                                       |
| liens internes de `<main>`          | 1 cible                                                             | 5 cibles                                                       | mieux                                      |
| mots de `<main>` (total / visibles) | 853 / 730                                                           | 893 / 247                                                      | mieux (méthode repliée, rien de perdu)     |
| FAQ visibles                        | 4 repliables hors balisage                                          | 4, identiques au JSON-LD                                       | mieux                                      |
| images                              | 0                                                                   | 3 décoratives                                                  | égal                                       |
| plans du site                       | `pages.xml`                                                         | `pages.xml`                                                    | égal                                       |
| `llms.txt`                          | absente                                                             | absente                                                        | à ajouter (l'Observatoire y est)           |

**Perdu ou dégradé** : le mot « gratuit » du title (autorisé par Will ; il portait l'intention « test gratuit ») ; un seul lien entrant dans l'état N (`/fr/guide-ia`), contre 2 avant.
**Gagné** : hreflang, image de partage, « En bref » de 37 mots, `FAQPage`, date visible, 2 sources externes (Eurostat, Insee), un tableau des niveaux.
**GEO** : définition citable en tête (« questionnaire gratuit de 15 questions... de zéro à cent, selon sept critères ») ; 4 questions de 24 à 36 mots (courtes) ; sources externes présentes ; date du 19 décembre 2026 ; absente de `llms.txt`.
**Visuel avant le texte** : déjà appliqué (méthode et formule dans un `<details>`, niveaux en tableau).
**Corrections conseillées (notes ≥ 9)** : `diagnostic/_v2027/contenu-2027.ts` (`TITRE_META`) · « ...test de maturité IA · Axion-IA.com » · « Score IA TPE-PME : test de maturité gratuit · Axion-IA.com » (58, title de l'ancienne page) ; une ligne dans `src/app/_llms/reference.ts` ; un lien depuis `/fr/roi` (« Et ensuite ? ») et depuis `/fr/ressources`.

---

#### `/fr/demande-devis` · clé `demande-devis` (éteinte)

**Notes : SEO 10/10 · GEO 10/10.** La 2027 double le contenu utile et ajoute une FAQ : prête à allumer.

| Élément                       | Ancienne                                                                     | 2027                                                   | Verdict                                            |
| ----------------------------- | ---------------------------------------------------------------------------- | ------------------------------------------------------ | -------------------------------------------------- |
| title (longueur)              | « Demande de devis · projets IA sur-mesure · Axion-IA.com » (55, deux « · ») | « Demande de devis IA sur mesure · Axion-IA.com » (45) | mieux                                              |
| description (longueur)        | 154, « IA Custom, packs annuels »                                            | 135, « devis écrit »                                   | mieux                                              |
| canonical / robots / hreflang | conformes                                                                    | conformes                                              | égal                                               |
| Open Graph et Twitter         | carte par page                                                               | identique                                              | égal                                               |
| H1                            | « Demande de devis qualifiée pour projets sur-mesure »                       | « Votre projet sur mesure, chiffré pour vous »         | dégradé léger : « demande de devis » au title seul |
| plan des titres               | 0 H2                                                                         | 3 H2                                                   | mieux                                              |
| JSON-LD (types)               | BreadcrumbList, OrderAction                                                  | WebPage, BreadcrumbList, FAQPage (4)                   | mieux (`OrderAction` retiré : type inadapté)       |
| fil d'Ariane                  | visible + liste                                                              | visible + liste                                        | égal                                               |
| liens internes de `<main>`    | 2 cibles                                                                     | 7 cibles                                               | mieux                                              |
| mots de `<main>`              | 259 / 259                                                                    | 509 / 417                                              | mieux                                              |
| FAQ visibles                  | 0                                                                            | 4, identiques                                          | mieux                                              |
| plans du site                 | `pages.xml`                                                                  | `pages.xml`                                            | égal                                               |
| `llms.txt`                    | absente                                                                      | absente                                                | égal (page de conversion)                          |

**Perdu ou dégradé** : rien de mesurable. Hors barème : 5 tirets cadratins dans le formulaire partagé par les deux versions (« TPE — 1 à 19 », « ... du pays — ex. +212… ») ; réponses de FAQ de 26 à 38 mots (cible 40-60).
**Gagné** : « En bref » de 47 mots, date visible, liens vers Journée IA, appel, mise en place, « Mes données ». 8 liens entrants nouveaux (les 8 pages par fonction).
**GEO** : réponse directe, 4 questions, « devis écrit » cohérent, date du 19 décembre 2026.
**Visuel avant le texte** : rien à changer.

---

#### `/fr/demande-devis/confirmation` · clé `demande-devis` (éteinte)

**Notes : SEO 9,5/10 · GEO sans objet.** Page technique correcte ; title de 28 caractères.

| Élément                    | Ancienne                                | 2027                                           | Verdict                                                  |
| -------------------------- | --------------------------------------- | ---------------------------------------------- | -------------------------------------------------------- |
| title (longueur)           | « Demande envoyée · Axion-IA.com » (30) | « Demande reçue · Axion-IA.com » (28)          | dégradé léger : sous 30                                  |
| description                | 68, « Williams vous recontactera »      | 106, « Une personne de l’équipe vous répond »  | mieux                                                    |
| robots                     | `noindex, follow`                       | `noindex, follow` (`confirmation/page.tsx:42`) | égal                                                     |
| H1                         | 1                                       | 1                                              | égal                                                     |
| JSON-LD                    | `Order`                                 | aucun                                          | mieux (pas de JSON-LD de contenu sur une page technique) |
| liens internes de `<main>` | 2                                       | 5                                              | mieux                                                    |
| plans du site              | exclue (`src/app/sitemap.ts:244`)       | exclue                                         | égal                                                     |

**Correction conseillée** : title « Demande de devis reçue · Axion-IA.com » (37) dans le fichier de métadonnées 2027 de la page (ligne non vérifiée).

---

#### `/fr/ce-que-l-ia-fait` · clé `cas-usage-hub` (éteinte)

**Notes : SEO 9,5/10 · GEO 9,5/10.** Page neuve (404 dans l'ancienne version) conforme à la norme ; presque orpheline.

| Élément                    | Ancienne                      | 2027                                                                                                                    | Verdict                |
| -------------------------- | ----------------------------- | ----------------------------------------------------------------------------------------------------------------------- | ---------------------- |
| statut                     | 404, `noindex`                | 200, `index, follow`                                                                                                    | page neuve             |
| title (longueur)           | sans objet                    | « Ce que l’IA fait pour votre entreprise · Axion-IA.com » (53)                                                          | conforme               |
| description (longueur)     | sans objet                    | 153                                                                                                                     | conforme               |
| canonical / hreflang       | sans objet                    | canonical + `fr` + `x-default`                                                                                          | conforme               |
| Open Graph et Twitter      | sans objet                    | image 1200 × 630, alt décrit                                                                                            | conforme               |
| H1 / titres                | sans objet                    | 1 H1, 7 H2 en questions, 7 H3                                                                                           | conforme               |
| JSON-LD (types)            | sans objet                    | CollectionPage, ItemList (3), ImageObject, FAQPage (4), BreadcrumbList                                                  | conforme               |
| fil d'Ariane               | sans objet                    | visible + liste                                                                                                         | conforme               |
| liens internes de `<main>` | sans objet                    | 23 cibles                                                                                                               | conforme               |
| mots de `<main>`           | sans objet                    | 888 / 432                                                                                                               | conforme               |
| FAQ visibles               | sans objet                    | 4, identiques, 42 à 59 mots                                                                                             | conforme               |
| plans du site              | absente (voulu : clé éteinte) | `casUsageEntries()` l'ajoute si la clé vaut « nouvelle » (`src/app/sitemap.ts:925-938`) ; listée par `/fr/plan-du-site` | conforme               |
| `llms.txt`                 | absente                       | absente                                                                                                                 | à ajouter à l'allumage |

**Perdu ou dégradé** : rien (page neuve). Défauts : 2 liens `/fr/appel?depuis=ce-que-l-ia-fait` (`_v2027/Corps.tsx:75` et `:830`) ; liens entrants limités à `/fr/plan-du-site` et aux 3 cas : ni l'accueil, ni `/fr/implementation`, ni l'en-tête, ni le pied ne la lient ; les liens prévus depuis `/fr/pour/<public>` sont vides aujourd'hui (`pour/[public]/_v2027/CorpsPour.tsx:39`).
**Gagné** : une page d'exemples citables, honnête (« sur données fictives », « pas encore d’essai chez un client »).
**GEO** : « En bref » de 35 mots ; 4 questions ; prix cohérents (renvoi à la Journée IA et aux CGV art. 47) ; date du 19 décembre 2026 avec la mention d'exemple type ; `FAQPage` sans `author` (les autres pages en ont un) ; absente de `llms.txt`.
**Visuel avant le texte** : déjà appliqué (schéma décrit par un `alt` de 25 mots, détails en repliables).
**Corrections conseillées avant allumage** : `?depuis=` retiré aux deux lignes citées ; lien « Ce que l’IA fait pour vous » ajouté à `HUB.liensFin` de `/fr/implementation` et au pied de page ; une ligne dans `src/app/_llms/reference.ts`. Rappel : `cas-usage-hub` et `cas-usage` s'allument ensemble (`pages.ts`, commentaire des deux clés).

---

#### `/fr/ce-que-l-ia-fait/<cas>` · clé `cas-usage` (éteinte)

URL relevées : `trier-les-e-mails`, `veille-appels-d-offres`, `tableaux-de-bord-sans-excel`.
**Notes : SEO 9,5/10 · GEO 9,5/10.** Trois pages neuves solides, 1 115 à 1 244 mots, questions en H2 ; mêmes deux défauts que le hub.

| Élément                    | Ancienne         | 2027                                                                                                                                                                                     | Verdict                |
| -------------------------- | ---------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------- |
| statut                     | 404              | 200, `index, follow`                                                                                                                                                                     | pages neuves           |
| title (longueur)           | sans objet       | « Trier vos e-mails avec l’IA · Axion-IA.com » (42) ; « Veille des appels d’offres avec l’IA · Axion-IA.com » (51) ; « Tableau de bord sans Excel, chiffres à jour · Axion-IA.com » (58) | conforme               |
| description (longueur)     | sans objet       | 150 ; 154 ; 150                                                                                                                                                                          | conforme               |
| canonical / hreflang       | sans objet       | conformes                                                                                                                                                                                | conforme               |
| Open Graph et Twitter      | sans objet       | image 1200 × 630 par page                                                                                                                                                                | conforme               |
| H1 / titres                | sans objet       | 1 H1 ; 7 à 9 H2 en questions ; aucun saut                                                                                                                                                | conforme               |
| JSON-LD (types)            | sans objet       | WebPage, ImageObject, Service, FAQPage (4), BreadcrumbList                                                                                                                               | conforme               |
| fil d'Ariane               | sans objet       | visible + liste, 3 niveaux                                                                                                                                                               | conforme               |
| liens internes de `<main>` | sans objet       | 12 à 15 cibles                                                                                                                                                                           | conforme               |
| mots de `<main>`           | sans objet       | 1 165 / 538 ; 1 115 / 402 ; 1 244 / 571                                                                                                                                                  | conforme               |
| FAQ visibles               | sans objet       | 4, identiques, 44 à 62 mots                                                                                                                                                              | conforme               |
| plans du site              | absentes (voulu) | ajoutées par `casUsageEntries()` à l'allumage ; listées par `/fr/plan-du-site`                                                                                                           | conforme               |
| `llms.txt`                 | absentes         | absentes                                                                                                                                                                                 | à ajouter à l'allumage |

**Perdu ou dégradé** : rien (pages neuves). Défauts : `?depuis=` aux lignes `trier-les-e-mails/_v2027/Corps.tsx:72` et `:817`, `veille-appels-d-offres/_v2027/Corps.tsx:73` et `:464`, `tableaux-de-bord-sans-excel/_v2027/Corps.tsx:70` et `:866` ; liens entrants : hub, 2 cas frères et plan du site seulement ; trois `<details>` au même libellé « Détails » sur `trier-les-e-mails` (libellés à préciser).
**Gagné** : trois intentions neuves (« trier ses e-mails avec l’IA », « veille appels d’offres IA », « tableau de bord sans Excel »), chacune reliée à la page de mise en place (`/fr/implementation/par-fonction/administratif`, `/fr/implementation`, `/fr/implementation/structuration`).
**GEO** : « En bref » de 37, 41 et 44 mots ; réponses en tête de section ; limites dites (« Ce qui peut demander une reprise ») ; prix : renvoi à la Journée IA, `Offer` sans prix sur la veille (« sur devis écrit ») ; date et mention « exemple type » ; pas de source externe (aucun chiffre réel avancé : sans pénalité).
**Visuel avant le texte** : déjà appliqué (un schéma décrit, un tableau, détails repliés).
**Corrections conseillées avant allumage** : retirer `?depuis=` aux 6 lignes ; liens retour depuis les pages par fonction (`administratif` → tri des e-mails, `ventes-prospection` → veille, `donnees-pilotage` → tableau de bord) ; renommer les 3 repliables « Détails ».

---

#### Corrections communes à la famille

1. **`?depuis=` sur les liens d'appel** (faute commune, citée une fois) : `src/components/pages-2027/socle/BoutonAppel.tsx:23` · ``const href = `/fr${RDV.href}?depuis=${encodeURIComponent(depuis)}`;`` · ``const href = `/fr${RDV.href}`;`` (sites web, simulateur, et toute page qui utilise ce bouton) ; `src/app/[locale]/implementation/_v2027/ui-2027.tsx:102` (20 pages de mise en place) ; 8 liens écrits en dur dans `ce-que-l-ia-fait` (lignes citées plus haut). Si l'origine du clic doit rester mesurée, la porter par un attribut `data-depuis`, pas par l'URL.
2. **Questions de référence** : les pages 2027 n'importent jamais `QUESTIONS_REFERENCE` (norme N14). À corriger d'abord sur `/fr/implementation` (2 questions citées par `llms.txt`).
3. **`llms.txt` / `llms-full.txt`** (`src/app/_llms/reference.ts`) : ajouter `/fr/roi` et `/fr/diagnostic` (outils), puis `/fr/ce-que-l-ia-fait` à l'allumage ; vérifier après correction que les 3 questions des lignes `:138-140` sont bien sur leurs pages. Fichier suivi par PC 3 : annonce au journal avant de le toucher.
4. **Régions** : le repliable « Partout en France » de `CorpsBrique.tsx` (18 régions + implantations) est à réutiliser sur le hub de mise en place et sur les 14 pages sites web : il rend 18 liens sans prendre d'écran.
5. **`ImageObject` et `HowTo` retirés** : 2 `ImageObject` par page sur 24 pages (photos non affichées : retrait cohérent) et 1 `HowTo` sur `/fr/implementation`. Retraits de JSON-LD faits dans des PR de refonte : à faire consigner par PC 3 (norme § 0 bis, point 6).
6. **Plan du site** : 4 lignes à ajouter dans `src/i18n/routing.ts:204` (voir le gabarit sites web).
7. **Une ligne hors famille** : le title de la page 404 relevé sur les 4 URL de cas d'usage éteintes est « Page introuvable · Page not found · Axion-IA.com · Axion-IA.com » (marque doublée, norme § 0 ter, point 7).

#### Régressions bloquantes de la famille

**Pages DÉJÀ allumées (en ligne aujourd'hui)**

1. `/fr/implementation` : mot-clé « automatiser » sorti du title, du H1 et de la description ; 76 % du texte et 25 liens sur 40 retirés ; 2 questions de référence absentes alors que `llms.txt` les lui attribue ; `HowTo` retiré hors essai D21.
2. Les 9 briques : image et texte alternatif de partage de l'offre « Audit IA » (`meta-briques-2027.ts:26`) ; 52 à 60 % du texte et 2 à 3 questions sur 6 retirés.
3. Les 13 pages sites web : `Service.name` et `HowTo.name` faux sur 6 pages (`jsonld-2027.ts:130` et `:142`) ; « En bref » de 14 à 18 mots ; 18 liens de régions retirés ; 4 pages absentes des plans du site (oubli ancien dans `routing.ts`).
4. `/fr/sites-web-augmentes` : 79 % du texte retiré, « En bref » de 17 mots, 3 questions perdues.
5. `/fr/roi` : `ItemList` des secteurs et 66 liens sortants sur 68 retirés (10 secteurs, 55 villes, 2 fiches de FAQ) ; lien glissé dans le bloc réponse de 2 questions.
6. `/fr/implementation/par-fonction/service-client` : « automatisation » absent du title et du H1 ; `marketing-communication` : description de 119 caractères.
7. Toutes : `?depuis=` sur chaque bouton d'appel.

**Pages éteintes (à corriger avant leur allumage)**

1. `cas-usage-hub` et `cas-usage` : retirer les 8 `?depuis=`, créer des liens entrants (mise en place, pages par fonction, pied de page), ajouter la ligne `llms.txt`. Allumer les deux clés ensemble.
2. `diagnostic`, `demande-devis`, `simulateur-tunnel` : aucune régression ; la 2027 est égale ou meilleure. Allumage possible en l'état.

#### Non vérifié

- Positions et requêtes réelles (Search Console) : pas d'accès ; le poids du mot « automatiser » est jugé sur les anciens title et H1 seulement.
- Vitesse et taille du `<head>` : serveur de dev, mesures non valables.
- Site en ligne : non joignable ; tout vient du relevé local et du code.
- Statut des fiches de glossaire `hallucination`, `ia-generative`, `prompt`, `llm` liées par le gabarit sites web : absentes de l'index des liens testés.
- Lignes exactes des H2 de gabarit dans `sites-web-augmentes/_v2027/Corps.tsx` et du title de la page de confirmation : fichiers lus en partie.

---

### 3.4 Secteurs, publics, implantations, pages de recrutement

Sources : le relevé (états A et N, serveur de dev, base factice, sans JavaScript) et code du dépôt `axion-ia` (commit 16f1d551). Toutes les lignes citées ont été lues. État des clés lu dans `src/lib/refonte/pages.ts` (l. 48-50, 70-73, 83, 113-116, 119, 124, 141-147).

Limites qui jouent ici : (1) base factice : le bloc « collaborateurs » des régions et des départements est vide, la route `/qr/[slug]` n'a pas pu être relevée ; (2) pas de mesure de vitesse ; (3) site en ligne non joint. Les notes suivent le barème du brief. Quand j'ajoute un retrait hors barème, je l'écris.

---

#### `/fr/secteurs` · clé `secteurs` (allumée)

**Notes : SEO 8,5/10 · GEO 9,5/10.** Page plus riche qu'avant, mais dix photos sans texte alternatif, un `ImageObject` retiré et trois liens `?depuis=`.

| Élément                       | Ancienne                                                              | 2027                                                                                                                       | Verdict                                                                  |
| ----------------------------- | --------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| title                         | « L’IA par secteur : ce qu’elle change · Axion-IA.com » (51)          | identique (51)                                                                                                             | égal                                                                     |
| description                   | 147                                                                   | 148 (« change » devient « prépare »)                                                                                       | égal                                                                     |
| canonical / robots / hreflang | canonical juste ; `index, follow` ; fr + x-default                    | canonical juste ; `index, follow, max-video-preview:-1, max-image-preview:large, max-snippet:-1` ; fr + x-default          | égal sur le fond ; robots écrit à la main (N7)                           |
| Open Graph et Twitter         | carte `/api/og/carte/page/secteurs` 1200 × 675, titre avec marque     | `/refonte/secteurs/og/secteurs.jpg` 1200 × 630, titre sans marque                                                          | mieux (format 630)                                                       |
| H1                            | « L’IA par secteur d’activité : ce qu’elle change dans votre métier » | « L’IA par secteur : moins de tâches répétitives, plus de rentabilité dans votre métier » (13 mots)                        | dégradé : « secteur d’activité » sort du H1, H1 trop long (N8 : 10 mots) |
| plan des titres               | H1 seul, 0 H2                                                         | 5 H2, 4 H3, aucun saut                                                                                                     | mieux                                                                    |
| JSON-LD                       | BreadcrumbList, CollectionPage, ImageObject, ItemList (10)            | CollectionPage (`dateModified`), ItemList (10), FAQPage (4), BreadcrumbList                                                | mieux, sauf `ImageObject` PERDU                                          |
| fil d'Ariane                  | visible + BreadcrumbList                                              | visible + BreadcrumbList, mêmes noms                                                                                       | égal                                                                     |
| liens internes de `<main>`    | 12 distincts                                                          | 18 distincts (ajouts : `/fr/journee-ia`, `/fr/faq/secteurs-ia`, `/fr/equipe/williams`, `/fr/contact`)                      | mieux ; 3 liens `/fr/appel?depuis=secteurs-hub…`                         |
| mots de `<main>`              | 277 / 277                                                             | 654 / 413                                                                                                                  | mieux                                                                    |
| FAQ visibles                  | 0                                                                     | 4 (identiques au JSON-LD, 48 à 58 mots)                                                                                    | mieux                                                                    |
| images                        | 11, toutes avec `alt` descriptif                                      | 16, toutes `alt=""`, dimensions présentes                                                                                  | dégradé : 10 photos de secteurs muettes                                  |
| plans du site                 | `/sitemap/secteurs.xml`                                               | idem ; plan d'images : déclare encore `/illustrations/home-bandeau-team.avif` (`page-images.ts:337`), absente du HTML 2027 | dégradé (plan d'images faux)                                             |
| `llms.txt`                    | absente                                                               | absente (`/fr/formations/secteurs` y est)                                                                                  | égal, manque                                                             |

**Perdu ou dégradé** : `ImageObject` (retiré exprès, `jsonld-2027.ts:5`, décision D-A0) ; les 10 `alt` du type « Comptabilité & finance et intelligence artificielle… » (`blocs.tsx:53` vignette `alt=""`, `CorpsHub.tsx:66` et `:91` sans `alt` utile) ; plan d'images qui annonce une image que la page n'affiche plus.
**Gagné** : FAQ, bloc « En bref » de 38 mots, date visible (19 décembre 2026), 377 mots de plus.
**GEO** : réponse directe présente (38 mots, cite « Axion-IA.com », « dix métiers », « partout en France »). 4 questions visibles, identiques au balisage. `CollectionPage` relié à `/#organization`. Date visible et `dateModified` 2026-12-19. Lisible sans JavaScript. Absente de `llms.txt` alors que `/fr/formations/secteurs` y figure.
**Visuel avant le texte** : garder les dix photos, mais leur donner un `alt` court par métier (c'est du contenu, pas du décor). Le détail « Avant / Avec l'IA » reste dans les `<details>` déjà en place.
**Plan de correction** :

1. `src/app/[locale]/secteurs/_v2027/CorpsHub.tsx:66` et `:91` · `<PhotoSecteur>` sans `alt` · passer `alt={\`${label} : ${tâche phare}\`}` (ex. « BTP & immobilier : planning des chantiers ») · +0,5 SEO.
2. `src/components/pages-2027/socle/BoutonAppel.tsx:23` · `` `/fr${RDV.href}?depuis=${encodeURIComponent(depuis)}` `` · `` `/fr${RDV.href}` `` (voir corrections communes) · +0,5 SEO.
3. `src/lib/seo/page-images.ts:337` · image `/illustrations/home-bandeau-team.avif` déclarée pour `/secteurs` · déclarer l'image réellement rendue (`/refonte/secteurs/btp_immobilier-1200.webp`) quand la clé vaut « nouvelle », ou afficher l'ancienne · plan d'images juste.
4. `src/app/[locale]/secteurs/_v2027/contenu-2027.ts:856` · H1 de 13 mots · « L’IA par secteur d’activité : moins de tâches répétitives » (9 mots) · mot-clé rendu au H1.
5. `src/app/_llms/llms-txt-court.ts` (bloc des pages, ligne non relevée) · absent · ajouter « - [L’IA par secteur d’activité](https://axion-ia.com/fr/secteurs): dix métiers, les tâches que l’IA prépare dans chacun, et la Journée IA dans vos locaux. » · +0,5 GEO.
6. `src/app/[locale]/secteurs/_v2027/meta-2027.ts:11-17` et `:29` · `robots` redéclaré · le retirer ici et porter `max-snippet:-1, max-image-preview:large` dans `buildProductMetadata` pour TOUTES les pages (sinon les secteurs sont les seules pages à l'avoir) · cohérence N7.

---

#### `/fr/secteurs/[secteur]` (relevées : `comptabilite_finance`, `btp_immobilier`, `restauration_hotellerie`, `juridique`) · clé `secteur` (allumée)

**Notes : SEO 7,5/10 · GEO 8,5/10.** Bon gabarit, mais il coupe le maillage vers les cinq prestations, retire les objections de l'ancienne page et garde trois `?depuis=`.

| Élément                       | Ancienne                                                                                                                                                             | 2027                                                                                                                                                | Verdict                                                                                                   |
| ----------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| title                         | compta « IA pour experts-comptables : moins de saisie · Axion-IA.com » (59) ; BTP « IA pour le BTP : des devis plus vite » (51) ; juridique (60) ; restauration (60) | compta « IA pour experts-comptables et DAF · Axion-IA.com » (48) ; BTP « IA pour le BTP et l’immobilier » (45) ; juridique (52) ; restauration (44) | égal (bénéfice retiré du title, métier gardé)                                                             |
| description                   | 145 à 154                                                                                                                                                            | 145 à 150, toutes finissent par « Journée IA dans vos locaux, partout en France, pour … »                                                           | égal ; fin de phrase commune aux 10 pages (à surveiller, Jaccard non mesuré)                              |
| canonical / robots / hreflang | justes ; `index, follow`                                                                                                                                             | justes ; robots écrit à la main avec `max-*`                                                                                                        | égal ; N7                                                                                                 |
| Open Graph et Twitter         | carte 1200 × 675                                                                                                                                                     | `/refonte/secteurs/og/<slug>.jpg` 1200 × 630                                                                                                        | mieux                                                                                                     |
| H1                            | BTP : « L’IA pour le BTP et l’immobilier : des devis qui partent plus vite »                                                                                         | BTP : « BTP : moins de papier, plus de chantier avec l’IA » (`contenu-2027.ts:133`)                                                                 | dégradé sur BTP : « immobilier » et « devis » sortent du H1 ; égal sur les 3 autres                       |
| plan des titres               | 5 H2, 5 H3                                                                                                                                                           | 8 H2, 5 H3, aucun saut                                                                                                                              | mieux                                                                                                     |
| JSON-LD                       | BreadcrumbList, Service, ImageObject × 2, ItemList (5 prestations), FAQPage (auteur, éditeur, speakable)                                                             | Service (`@id`, `audience`), WebPage (`dateModified`, speakable), ItemList (5 tâches), FAQPage (`mainEntity` seul), BreadcrumbList                  | `ImageObject` × 2 PERDU ; FAQPage appauvri (plus d'`author`, `publisher`, `dateModified`) ; WebPage gagné |
| fil d'Ariane                  | Accueil / Secteurs / secteur                                                                                                                                         | identique                                                                                                                                           | égal                                                                                                      |
| liens internes de `<main>`    | 8 cibles : `/fr`, `/fr/secteurs`, `/fr/appel`, `/fr/formations`, `/fr/un-a-un`, `/fr/audit`, `/fr/implementation`, `/fr/sites-web-augmentes`                         | 18 cibles, dont les 9 autres secteurs ; les 5 prestations ont disparu                                                                               | PERDU : 5 cibles sur 8                                                                                    |
| mots de `<main>`              | 813 / 881 / 889 / 848                                                                                                                                                | 677 / 677 / 684 / 672 (visibles : 441 à 459)                                                                                                        | dégradé : moins 17 à 23 %                                                                                 |
| FAQ visibles                  | 4 ou 5 objections, 14 à 34 mots                                                                                                                                      | 4 questions, 41 à 58 mots, identiques au JSON-LD                                                                                                    | mieux en forme, PERDU en sujets                                                                           |
| images                        | 2, `alt` descriptifs                                                                                                                                                 | 13 dont 12 `alt=""`, 1 `alt` (photo du héros)                                                                                                       | égal (les 12 sont des vignettes des autres secteurs)                                                      |
| plans du site                 | `/sitemap/secteurs.xml` (10 piliers)                                                                                                                                 | idem ; plan d'images : `/illustrations/secteurs/<slug>.avif` et `home-founder-william.avif` (`page-images.ts:105-108`), absentes du HTML 2027       | dégradé (plan d'images faux sur 10 pages en ligne)                                                        |
| `llms.txt`                    | absentes                                                                                                                                                             | absentes                                                                                                                                            | égal, manque                                                                                              |

**Perdu ou dégradé** :

- Liens perdus (ancres) : « Formations IA » → `/fr/formations`, « Coaching IA 1-to-1 » → `/fr/un-a-un`, « Audit IA » → `/fr/audit`, « Implémentation IA » → `/fr/implementation`, « Sites web & SaaS IA » → `/fr/sites-web-augmentes`. Dix pages cessent de pousser les cinq prestations.
- H2 disparus : « 5 solutions IA pour Comptabilité & finance », « Une équipe qui connaît Comptabilité & finance. », « Par où commencer ? ».
- Questions disparues sans équivalent (compta) : « Je n'ai pas le temps pour du coaching, j'ai déjà trop de travail. », « Un assistant en ligne va donner une image froide… ». BTP : « Sur un chantier, l'IA ça ne marche pas — trop d'imprévu. », « Le coaching c'est pour les start-up parisiennes… », « Un configurateur en ligne va faire fuir mes clients… ». Juridique : « Le droit ne tolère pas les erreurs… », « Je n'ai pas le temps pour du coaching… ».
- `ImageObject` × 2 ; champs `author`/`publisher`/`dateModified` du FAQPage (`jsonld-2027.ts:25-27`, balisage écrit à la main au lieu de `buildFaqJsonLd`) ; `WebPage.author` = organisation (`jsonld-2027.ts:102`) au lieu du fondateur.
- Slugs : aucun lien avec tiret vers un secteur dans le code 2027 des secteurs. Le seul lien cassé vient de `/fr/pour/administrations` (voir plus bas). `/fr/secteurs/btp-immobilier` répond 404 dans les deux états et aucune redirection n'existe dans `next.config.ts`.
  **Gagné** : bloc « En bref » (31 à 34 mots), date visible, maillage entre secteurs, lien « Voir les conditions (CGV, article 47) », prix 1 490 € HT visible.
  **GEO** : réponse directe sous le H1, conforme (qui, quoi, où). Questions visibles identiques au balisage, mais 2 sur 4 des anciennes objections perdues (50 %). `Service` relié à `/#organization`, sans prix (le prix est dans le texte : cohérent, 1 490 € HT). Date visible et `dateModified`. Pas de source externe, la page n'avance ni droit ni statistique. Absentes de `llms.txt`.
  **Visuel avant le texte** : remettre les cinq prestations sous forme d'une ligne de cinq pastilles liées (icône + 2 mots) dans la section « Après la journée, le temps gagné continue » ; ranger les anciennes objections dans la FAQ repliée (6 à 8 questions, la première ouverte).
  **Plan de correction** :

1. `src/app/[locale]/secteurs/_v2027/CorpsSecteur.tsx` (section « Après la journée », ligne à poser par l'auteur) · aucune prestation liée · liste de 5 liens : « Audit IA » `/fr/audit`, « Formations IA » `/fr/formations`, « Mise en place de l’IA » `/fr/implementation`, « Coaching IA » `/fr/un-a-un`, « Sites web IA » `/fr/sites-web-augmentes` (le registre `PRESTATIONS` de `nav-registre.ts` les donne déjà, comme dans `CorpsVille.tsx:133`) · +0,5 SEO.
2. `src/app/[locale]/secteurs/_v2027/contenu-2027.ts` (tableau `faq` de chaque secteur, ex. compta l. 46 et suivantes) · 4 questions · ajouter 2 questions reprises des objections : « L’IA convient-elle quand on manque de temps ? » et « Un assistant en ligne nuit-il à la relation client ? » (réponses de 40 à 60 mots tirées de `sector-pain-matrix`) · +0,5 à +1 SEO, +1 GEO.
3. `src/components/pages-2027/socle/BoutonAppel.tsx:23` · `?depuis=` · lien nu · +0,5 SEO.
4. `src/app/[locale]/secteurs/_v2027/contenu-2027.ts:133` · « BTP : moins de papier, plus de chantier avec l’IA » · « L’IA pour le BTP et l’immobilier : moins de papier, plus de chantier » · mot-clé complet au H1.
5. `src/app/[locale]/secteurs/_v2027/jsonld-2027.ts:25-27` · FAQPage fait main · `buildFaqJsonLd({ items, authorId: FOUNDER_PERSON_ID, dateModified: DATE_MAJ_ISO })` + `@id` (modèle : `pour/[public]/_v2027/jsonld-2027.ts:86-93`) · balisage au niveau de l'ancien.
6. `src/lib/seo/page-images.ts:105-108` · images `/illustrations/secteurs/<slug>.avif` · déclarer `/refonte/secteurs/<slug>-1200.webp` (image réellement servie) · plan d'images juste.
7. `llms-txt-court.ts` · absent · une ligne par secteur, ou au moins le hub (voir bloc précédent) · +0,5 GEO.

---

#### `/fr/secteurs/[secteur]/[activite]` · clé `secteur-activite` (éteinte)

**Notes : SEO 9,5/10 · GEO sans objet.** Les 50 adresses sont en 301 vers le pilier : la version 2027 n'est jamais servie au public.

Exemple d'adresse trouvé dans le code : `/fr/secteurs/btp_immobilier/audit` (secteurs et prestations listés dans `src/lib/redirections/secteurs-prestations-vides.ts:10-29`). Non relevée.

| Élément                                    | Ancienne                                                                                                   | 2027                                                                | Verdict                                                                                      |
| ------------------------------------------ | ---------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| statut                                     | 301 vers `/fr/secteurs/<secteur>` (`secteurs-prestations-vides.ts:32-36`, posée dans `next.config.ts:709`) | identique : la redirection passe avant la route                     | égal                                                                                         |
| robots / canonical (si la 301 était levée) | `index` si la matrice a un contenu, sinon `noindex, follow` (`[activite]/page.tsx:94`)                     | `noindex, follow` + canonical vers le pilier (`meta-2027.ts:74-79`) | dégradé en théorie : `noindex` et canonical vers une autre page sont deux signaux contraires |
| plans du site                              | absentes (`sitemap.ts:1470`)                                                                               | absentes                                                            | égal                                                                                         |
| pré-rendu                                  | aucun (`[activite]/page.tsx:44-46`)                                                                        | aucun                                                               | égal                                                                                         |

**Perdu ou dégradé** : rien pour le public. **Gagné** : rien. **GEO** : sans objet (301).
**Visuel avant le texte** : sans objet tant que la 301 tient.
**Plan de correction** : `src/app/[locale]/secteurs/_v2027/meta-2027.ts:77-78` · `noindex` + canonical du pilier · si la 301 est levée un jour, choisir un seul signal (canonical propre à la page croisée et `noindex, follow`) · évite un signal mixte.

---

#### `/fr/pour/[public]` (relevées : `tpe`, `pme`, `eti`, `grands-groupes`, `associations`, `administrations`, `federations`) · clés `pour-<public>` (allumées)

**Notes : SEO 9/10 (8/10 pour `administrations`) · GEO 9,5/10 (9/10 pour `grands-groupes` et `administrations`).** Pages neuves, propres, mais presque orphelines et absentes de `llms.txt`.

| Élément                       | Ancienne           | 2027                                                                                                                                                                          | Verdict                                                                                   |
| ----------------------------- | ------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| statut                        | 404 (pages neuves) | 200                                                                                                                                                                           | mieux                                                                                     |
| title                         | sans objet         | 50 à 60 caractères, « · Axion-IA.com » une fois (ex. « IA pour les TPE : plus de temps client · Axion-IA.com », 53)                                                           | conforme                                                                                  |
| description                   | sans objet         | 140 à 153 ; 4 sur 7 finissent par « Journée IA dans vos locaux, partout en France »                                                                                           | conforme                                                                                  |
| canonical / robots / hreflang | sans objet         | canonical juste ; `index, follow` ; fr + x-default                                                                                                                            | conforme (gabarit, `seulementFr`)                                                         |
| Open Graph et Twitter         | sans objet         | `/og/pour/<slug>.jpg` 1200 × 630, `alt` propre                                                                                                                                | conforme                                                                                  |
| H1                            | sans objet         | 1, `#hero-heading`, mot-clé présent (ex. « L’IA pour les TPE : plus de temps pour vos clients »)                                                                              | conforme                                                                                  |
| plan des titres               | sans objet         | 9 H2, H3 sous chaque section, aucun saut                                                                                                                                      | conforme ; 6 H2 identiques sur les 7 pages (« Ce que vous y gagnez », « Vos questions »…) |
| JSON-LD                       | sans objet         | BreadcrumbList, WebPage (speakable, `primaryImageOfPage`, `dateModified`), Service (Offer 1 490 € HT lu de `pricing.ts`, `audience`), ItemList, FAQPage (`@id`, auteur, date) | conforme ; `ItemList` sans `@id`                                                          |
| fil d'Ariane                  | sans objet         | visible + BreadcrumbList                                                                                                                                                      | conforme                                                                                  |
| liens internes de `<main>`    | sans objet         | 14 à 15 cibles ; 2 liens `/fr/appel?depuis=pour-<slug>…` ; `administrations` → `/fr/secteurs/collectivites-public` (404)                                                      | lien cassé sur 1 page ; `?depuis=` sur les 7                                              |
| mots de `<main>`              | sans objet         | 997 à 1 051 (visibles 858 à 911)                                                                                                                                              | conforme                                                                                  |
| FAQ visibles                  | sans objet         | 4 par page, 42 à 52 mots, identiques au JSON-LD                                                                                                                               | conforme                                                                                  |
| images                        | sans objet         | 4 (1 `alt`, 3 décoratives `alt=""`), dimensions présentes                                                                                                                     | conforme                                                                                  |
| plans du site                 | sans objet         | `/sitemap/pages.xml`, 7 adresses (`sitemap.ts:905-918`, seulement si la clé vaut « nouvelle »)                                                                                | conforme                                                                                  |
| `llms.txt`                    | sans objet         | absentes (0 occurrence de `/pour/` dans `llms.txt` et `llms-full.txt`)                                                                                                        | manque                                                                                    |

**Perdu ou dégradé** :

- Lien cassé : `src/app/[locale]/pour/[public]/_v2027/CorpsPour.tsx:139` écrit `href: "/secteurs/collectivites-public"`, ancre « Collectivités locales ». La page réelle est `/fr/secteurs/collectivites_public` (200). Le test `__tests__/pour-2027.spec.tsx:205` verrouille la mauvaise adresse : il faut le corriger en même temps.
- Maillage entrant : sur les 211 pages relevées en état N, `/fr/pour/tpe` ne reçoit de liens que de `/fr/plan-du-site` et des six pages sœurs. Aucun lien depuis l'accueil, le menu, `/fr/secteurs`, `/fr/journee-ia`, `/fr/tarifs`. (Retrait de 0,5 hors barème, motivé : une page indexable sans lien entrant de contenu.)
- `grands-groupes` (question « Pouvez-vous aider sur l’AI Act ? ») et `administrations` (« Quelle procédure d’achat pour la Journée IA ? ») parlent de droit sans aucun lien externe.
  **Gagné** : sept pages d'intention « IA pour <public> », avec prix, FAQ, date et balisage complet.
  **GEO** : bloc « En bref » de 35 à 40 mots, cite « Axion-IA.com ». 4 questions visibles par page. `Service` relié à `/#organization`, prix 1 490 € HT cohérent avec `/fr/journee-ia`. Date visible (20 décembre 2026) et `dateModified`. Lisible sans JavaScript. Absentes de `llms.txt`. « partout en France » visible 1 fois ; Grenoble absente du `<main>` et du pied de page (constat commun, voir fin).
  **Visuel avant le texte** : rien à alléger. Ajouter une ligne de source sous la FAQ quand la réponse parle de droit (un lien, pas un paragraphe).
  **Plan de correction** :

1. `CorpsPour.tsx:139` · `"/secteurs/collectivites-public"` · `"/secteurs/collectivites_public"` ; et `__tests__/pour-2027.spec.tsx:205` · `'href="/fr/secteurs/collectivites-public"'` · `'href="/fr/secteurs/collectivites_public"'` · +1 SEO sur `administrations`.
2. `src/components/pages-2027/socle/BoutonAppel.tsx:23` · `?depuis=` · lien nu · +0,5 SEO sur les 7.
3. `src/app/[locale]/secteurs/_v2027/CorpsHub.tsx` (après la grille des secteurs) et `src/components/nav/v2027/nav-registre.ts:184-188` (voisin de l'entrée « secteurs ») · aucun lien vers `/pour/*` · bloc « Selon la taille de votre organisation » avec 7 liens (« TPE », « PME », « ETI », « Grands groupes », « Associations », « Administrations », « Fédérations et chambres ») · sort les pages de l'isolement.
4. `src/app/_llms/llms-txt-court.ts` · absent · 7 lignes du type « - [L’IA pour les TPE](https://axion-ia.com/fr/pour/tpe): devis, relances de factures, avis clients ; Journée IA dans vos locaux, 1 490 € HT. » · +0,5 GEO.
5. `pour/[public]/_v2027/contenu-2027.ts` (FAQ de `grands-groupes` et `administrations`) · aucune source · lien sous la FAQ vers le règlement (UE) 2024/1689 sur EUR-Lex pour l'AI Act, et vers le Code de la commande publique sur Légifrance · +0,5 GEO sur ces 2 pages.
6. `pour/[public]/_v2027/jsonld-2027.ts:75` · `buildItemListJsonLd` sans `@id` · ajouter `"@id": \`${url}#taches\`` · graphe relié.

---

#### `/fr/implantations` · clé `implantations` (éteinte)

**Notes : SEO 9/10 · GEO 8,5/10.** Presque à l'identique, FAQ gagnée, mais les cinq régions d'outre-mer sortent du maillage et « AXION IA SAS » devient visible.

| Élément                       | Ancienne                                                             | 2027                                                           | Verdict                                               |
| ----------------------------- | -------------------------------------------------------------------- | -------------------------------------------------------------- | ----------------------------------------------------- |
| title                         | « La Journée IA partout en France, chez vous · Axion-IA.com » (57)   | identique                                                      | égal                                                  |
| description                   | 129                                                                  | 146 (« audit le matin… rapport chiffré ensuite. 1 490 € HT. ») | mieux                                                 |
| canonical / robots / hreflang | justes ; `index, follow`                                             | identiques                                                     | égal                                                  |
| Open Graph et Twitter         | `/api/og/carte/page/implantations`, 1200 × 675                       | identique                                                      | égal                                                  |
| H1                            | « La Journée IA partout en France, dans vos locaux »                 | identique (`#hero-heading`)                                    | égal                                                  |
| plan des titres               | 4 H2, 18 H3 (régions)                                                | 6 H2, 0 H3                                                     | égal ; les régions ne sont plus des titres            |
| JSON-LD                       | Service (Journée IA), BreadcrumbList, WebPage, ItemList (18 régions) | les mêmes + FAQPage (5) ; ItemList à 13 régions                | FAQPage gagné ; ItemList dégradé (5 régions en moins) |
| fil d'Ariane                  | visible + BreadcrumbList                                             | identique                                                      | égal                                                  |
| liens internes de `<main>`    | 45 cibles                                                            | 42 cibles                                                      | dégradé : 5 régions d'outre-mer et 2 villes perdues   |
| mots de `<main>`              | 514 / 514                                                            | 494 / 393                                                      | égal (moins 4 %)                                      |
| FAQ visibles                  | 0                                                                    | 5, réponses de 13 à 25 mots                                    | mieux, réponses trop courtes (norme 40 à 60)          |
| images                        | 0                                                                    | 4 décoratives `alt=""`                                         | égal                                                  |
| plans du site                 | `/sitemap/implantations.xml` (hub + 18 régions)                      | idem                                                           | égal                                                  |
| `llms.txt`                    | absente                                                              | absente                                                        | égal, manque                                          |

**Perdu ou dégradé** :

- Liens perdus : « Guadeloupe », « Martinique », « Guyane », « La Réunion », « Mayotte » (`CorpsHub.tsx:43` filtre `!estOutreMer`). Ces 5 régions restent indexables et au plan du site. Aussi « La Journée IA à Villeurbanne » et « La Journée IA à Saint-Denis » (remplacées par Tours et Limoges).
- Ancres appauvries : « La Journée IA à Paris » devient « Paris » ; « Île-de-France 8 départements · 12 317 279 hab. » devient « Île-de-France » (la population disparaît).
- Mot interdit visible : « Mentions légales : AXION IA SAS · siège social à Grenoble (38). » (`contenu-2027.ts:34`, rendu par `CorpsHub.tsx:239`). Le brief interdit « AXION IA SAS » hors mentions légales et CGV.
- Bloc « En bref » : 89 mots avant, 27 mots après (`contenu-2027.ts:28-29`). Dans la fourchette du barème, sous la norme (30 à 45).
- Trois liens `?depuis=` remplacent `?rdv=diagnostic&depuis=` : toujours une faute.
  **Gagné** : « Diagnostic IA » (5 fois dans l'ancienne page) disparaît ; FAQ visible et balisée ; carte ; Grenoble nommée comme siège.
  **GEO** : réponse directe présente mais elle ne dit ni « Axion-IA.com » ni le prix. 5 questions visibles. `Service` `…/journee-ia#service` relié à l'organisation, prix 1 490 € HT cohérent. Aucune date visible (ni avant ni après), `dateModified` présent dans le `WebPage`. Absente de `llms.txt` (seule la question « Axion-IA.com intervient-il partout en France ? » figure dans `llms-full.txt`, sans adresse).
  **Visuel avant le texte** : la carte porte le message ; garder les 18 régions en liste repliée sous la carte (13 visibles, 5 d'outre-mer dans un `<details>` « Outre-mer ») plutôt que de les retirer.
  **Plan de correction** :

1. `src/app/[locale]/implantations/_v2027/CorpsHub.tsx:43` · `REGIONS.filter((r) => !estOutreMer(r.slug))` · garder ce filtre pour la carte, et ajouter sous la liste un `<details>` « Outre-mer » avec les 5 liens (sans prix, décision du 17/12) ; remettre 18 éléments dans l'`ItemList` (`jsonld-2027.ts:51`) · +0,5 SEO.
2. `contenu-2027.ts:34` · « Mentions légales : AXION IA SAS · siège social à Grenoble (38). » · « Axion-IA.com a son siège à Grenoble (38) et intervient partout en France. » (et adapter `__tests__/implantations-2027.spec.tsx:107-109`, `:258-260`) · mot interdit retiré, Grenoble gardée.
3. `contenu-2027.ts:28-29` · 27 mots · « Axion-IA.com mène la Journée IA dans vos locaux, partout en France : audit le matin, formation de vos équipes l’après-midi, rapport chiffré ensuite. Un spécialiste vient dans votre entreprise, à la date fixée avec vous. Prix : {{PRIX}}. » (39 mots) · réponse citable complète.
4. `CorpsHub.tsx` (pied de page de la section finale) · aucune date · `<time dateTime="…">` avec la date du `dateModified` · +1 GEO.
5. `BoutonAppel.tsx:23` · `?depuis=` · lien nu · +0,5 SEO.
6. `llms-txt-court.ts` · absent · « - [La Journée IA partout en France](https://axion-ia.com/fr/implantations): dans vos locaux, dans toutes les régions ; siège à Grenoble. » · +0,5 GEO.

---

#### `/fr/implantations/[region]` (relevées : `auvergne-rhone-alpes`, `ile-de-france`, `corse`) · clé `region` (éteinte)

**Notes : SEO 9/10 · GEO 8,5/10.** Métadonnées et balisage identiques ; la version 2027 coupe le seul lien de contenu vers les pages de département.

| Élément                       | Ancienne                                                                             | 2027                         | Verdict                                                   |
| ----------------------------- | ------------------------------------------------------------------------------------ | ---------------------------- | --------------------------------------------------------- |
| title                         | « Formation IA en Auvergne-Rhône-Alpes · Axion-IA.com » (51) ; IdF (55) ; Corse (53) | identiques                   | égal                                                      |
| description                   | 148 / 141 / 147                                                                      | identiques                   | égal                                                      |
| canonical / robots / hreflang | justes ; `index, follow`                                                             | identiques                   | égal                                                      |
| Open Graph et Twitter         | carte 1200 × 675                                                                     | identique                    | égal                                                      |
| H1                            | « Formation IA en entreprise en Auvergne-Rhône-Alpes : une journée dans vos locaux » | identique                    | égal (12 mots, déjà long)                                 |
| plan des titres               | 5 H2 dont 2 fois « La Journée IA en Auvergne-Rhône-Alpes », 1 H3                     | 9 H2 distincts, aucun saut   | mieux                                                     |
| JSON-LD                       | Service, BreadcrumbList, WebPage, FAQPage (3)                                        | identiques                   | égal                                                      |
| fil d'Ariane                  | visible + BreadcrumbList                                                             | identique                    | égal                                                      |
| liens internes de `<main>`    | ARA 300 cibles ; IdF 389 ; Corse 15                                                  | ARA 290 ; IdF 383 ; Corse 15 | PERDU : tous les liens `/departement/<code>` (12, 8 et 2) |
| mots de `<main>`              | 834 / 914 / 427                                                                      | 817 / 908 / 488              | égal                                                      |
| FAQ visibles                  | 3 (24 à 54 mots)                                                                     | 3, identiques au JSON-LD     | égal                                                      |
| images                        | 0                                                                                    | 2 décoratives                | égal                                                      |
| plans du site                 | `/sitemap/implantations.xml`                                                         | idem                         | égal                                                      |
| `llms.txt`                    | absentes                                                                             | absentes                     | égal                                                      |

**Perdu ou dégradé** :

- Liens perdus vers `/fr/implantations/<region>/departement/<code>` : ancres « Ain », « Allier », « Ardèche », « Cantal », « Drôme », « Isère », « Loire », « Haute-Loire », « Puy-de-Dôme », « Rhône », « Savoie », « Haute-Savoie » (ancienne page : `[region]/page.tsx:344-356`, H2 « Les collaborateurs en Auvergne-Rhône-Alpes »). En état N, `/departement/38` ne reçoit plus AUCUN lien dans les 211 pages relevées.
- Bloc `[data-en-bref]` de 70 mots (`CorpsRegion.tsx:79`) : c'est le paragraphe d'introduction entier (`journee-ia-locale.ts:396`), pas une réponse courte.
- Grenoble : 4 mentions avant, 2 après sur la page Auvergne-Rhône-Alpes (elle reste liée, c'est sa seule page source).
  **Gagné** : titres de section distincts, section prix, « Les autres régions », « Diagnostic IA » retiré (5 fois avant).
  **GEO** : réponse directe trop longue (70 mots). 3 questions visibles et balisées. Prix 1 490 € HT cohérent ; régions d'outre-mer sans prix (décision). Aucune date visible, `dateModified` présent. Faits citables : nombre de communes et de départements.
  **Visuel avant le texte** : la liste des communes est déjà en `<details>` par département ; y ajouter, dans chaque résumé, le lien « Collaborateurs dans l’Isère » règle la perte sans rien ajouter à l'écran.
  **Plan de correction** :

1. `src/app/[locale]/implantations/_v2027/CorpsRegion.tsx` (bloc des `<details>` par département) · aucun lien département · lien « Collaborateurs dans <département> » vers `/implantations/<region>/departement/<code>` · +0,5 SEO, pages département non orphelines.
2. `CorpsRegion.tsx:79` · `data-en-bref` sur 70 mots · le poser sur une phrase de tête : « Axion-IA.com mène la Journée IA dans vos locaux en <région>, comme partout en France : audit le matin, formation de vos équipes l’après-midi, rapport chiffré ensuite. <N> communes de plus de 5 000 habitants couvertes. » (35 à 40 mots) · +0,5 GEO.
3. `CorpsRegion.tsx` (fin de page) · pas de date · `<time>` avec la date du `dateModified` · +1 GEO.
4. `BoutonAppel.tsx:23` · `?depuis=` · lien nu · +0,5 SEO.

---

#### `/fr/implantations/[region]/[ville]` (relevées : `grenoble`, `lyon`, `montelimar`, `paris`) · clé `ville` (éteinte)

**Notes : SEO 5,5/10 (Grenoble), 6/10 (Lyon, Paris), 9/10 (Montélimar) · GEO 5,5/10 (Grenoble), 7,5/10 (Lyon, Paris), 8,5/10 (Montélimar).** La version 2027 retire la fiche locale de 48 des 53 villes indexées à cause d'un filtre de mots, tout en les laissant en `index` : contraire à la décision « index seulement si contenu local réel ».

| Élément                       | Ancienne                                                                                                    | 2027                                                                                  | Verdict                                                                                             |
| ----------------------------- | ----------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| title                         | « Formation IA à Grenoble : gains chiffrés · Axion-IA.com » (55) ; Lyon (51) ; Montélimar (57) ; Paris (52) | identiques                                                                            | égal                                                                                                |
| description                   | Grenoble 151                                                                                                | identique                                                                             | égal                                                                                                |
| canonical / robots / hreflang | justes ; `index, follow`                                                                                    | identiques (`meta-2027.ts:61-63` : `noindex` seulement si pas de texte ou hors liste) | robots FAUX au regard de la décision pour 48 villes                                                 |
| Open Graph et Twitter         | `/api/og/ville/<slug>` 1200 × 675                                                                           | identique                                                                             | égal                                                                                                |
| H1                            | « Formation IA en entreprise à Grenoble : une journée dans vos locaux »                                     | identique                                                                             | égal                                                                                                |
| plan des titres               | 9 H2, 4 H3                                                                                                  | Grenoble, Lyon, Paris : 8 H2, 0 H3 ; Montélimar : 14 H2, 1 H3                         | PERDU sur 48 villes : 4 H2 locaux                                                                   |
| JSON-LD                       | Service (`areaServed` City), BreadcrumbList, WebPage, FAQPage (7)                                           | Service, BreadcrumbList, WebPage                                                      | `FAQPage` retiré : admis par décision (non compté)                                                  |
| fil d'Ariane                  | visible + BreadcrumbList                                                                                    | identique                                                                             | égal                                                                                                |
| liens internes de `<main>`    | 8 à 9 cibles                                                                                                | 12 à 13 cibles (ajouts : `/fr/un-a-un`, `/fr/sites-web-augmentes`, CGV, contact)      | mieux ; 2 liens `?depuis=`                                                                          |
| liens externes (sources)      | Lyon : `geo.api.gouv.fr`, données Urssaf                                                                    | Lyon : aucun ; Montélimar : gardés                                                    | PERDU sur 48 villes                                                                                 |
| mots de `<main>`              | Grenoble 1 634 ; Lyon 1 718 ; Paris 1 556 ; Montélimar 1 605                                                | 719 (moins 56 %) ; 872 (moins 49 %) ; 864 (moins 44 %) ; 1 623 (plus 1 %)             | PERDU sur 48 villes                                                                                 |
| FAQ visibles                  | 7 (4 communes + 3 locales)                                                                                  | Grenoble 4 ; Lyon 6 ; Paris 6 ; Montélimar 7. Toutes visibles en `<details>`          | questions gardées visibles (décision respectée) ; 3 locales perdues à Grenoble, 1 à Lyon, 1 à Paris |
| images                        | 1 photo du héros avec `alt` (`/villes-hero/<slug>.avif`)                                                    | 2 décoratives `alt=""`, plus de photo de ville                                        | dégradé                                                                                             |
| plans du site                 | `/sitemap/villes-<region>.xml` (53 villes de `villes-indexees.ts:27-93`)                                    | idem                                                                                  | égal                                                                                                |
| `llms.txt`                    | absentes                                                                                                    | absentes                                                                              | égal                                                                                                |

**La règle du code, expliquée.** `src/app/[locale]/implantations/_v2027/CorpsVille.tsx:43-46` définit `FORMULES_ANCIENNES` = `diagnostic ia | 45 min | de 2 à 250 sal | grenoble`. Ligne 60 : si le texte ENTIER de la fiche locale contient une seule de ces formules, la fiche n'est pas rendue du tout. Lignes 62-64 : chaque question locale qui en contient une est retirée. Ce n'est donc ni « contenu local réel » ni « ville du siège » qui décide, mais la présence d'un mot. J'ai appliqué la même expression aux 53 fiches des villes indexées (`src/content/villes/fiches-locales/*.ts`, commentaires exclus) :

- fiche GARDÉE : 5 villes (Aulnay-sous-Bois, Courbevoie, Cannes, Montélimar, Dunkerque) ;
- fiche ÉCARTÉE : 48 villes. Motifs : « 45 min » + « Diagnostic IA » 25 villes ; « 45 min » seul 19 ; « Diagnostic IA » seul 3 ; « grenoble » 1 (la fiche de Grenoble elle-même, qui cite 25 fois sa ville).
  Conséquence : Paris, Lyon, Marseille, Toulouse, Nice, Nantes, Bordeaux, Lille, Rennes, Strasbourg perdent « Les entreprises de X en chiffres », « L’écosystème économique de X », « Zone desservie et accès », « Sources » et la liste des communes de la métropole, alors que Montélimar les garde. Les 48 pages restent en `index, follow` et au plan du site : c'est l'inverse de la décision de Will.

**Perdu ou dégradé** :

- H2 disparus (48 villes) : « Les entreprises de Grenoble en chiffres », « L’écosystème économique de Grenoble » (et H3 « Les repères de Grenoble »), « Zone desservie et accès », « Sources », « Une journée, trois temps » (remplacé par « La Journée IA à Grenoble »).
- Questions disparues : Grenoble « Pourquoi l’électronique pèse-t-elle autant à Grenoble ? », « Une entreprise de Meylan, d’Échirolles ou de Saint-Martin-d’Hères peut-elle réserver ? », « Travaillez-vous avec Minalogic ou l’Université Grenoble Alpes ? » ; Lyon « La journée se tient-elle à Vénissieux, à Rillieux-la-Pape ou à Givors ? » ; Paris « La Journée IA se tient-elle seulement dans Paris intra-muros ? ».
- Repliable « Les 49 communes de Grenoble-Alpes-Métropole » (et « Les 58 communes de Métropole de Lyon ») ; liens externes de sources ; photo du héros et son `alt`.
- Grenoble, ville du siège : c'est la page la plus touchée (moins 56 %). Le texte dit encore « Nous n’avons pas de bureau à Grenoble » (`journee-ia-locale.ts:345`, présent dans les deux versions) : contraire à « Grenoble (siège) visible ».
- Bloc `[data-en-bref]` de 202 mots (210 à Paris), dans les DEUX versions : ce sont les trois paragraphes de `enBrefVille()` (`journee-ia-locale.ts:329`) : définition de la Journée IA, contexte local (population, secteurs), puis rapport, prix et clause de remboursement. C'est une section entière, pas une réponse courte. `CorpsVille.tsx:106` pose l'attribut sur le conteneur des trois paragraphes.
  **Gagné** : « Diagnostic IA » retiré du visible (4 à 6 fois avant), liens vers les 5 prestations, section prix, source INSEE citée en clair.
  **GEO** : réponse directe trop longue (202 mots). Questions visibles gardées, sans `FAQPage` (admis). Prix 1 490 € HT cohérent, `Service` relié à l'organisation, `areaServed` = `City`. Aucune date visible (ni avant ni après), `dateModified` présent. Sources externes perdues sur 48 villes. « partout en France » visible 4 fois. Lisible sans JavaScript.
  **Visuel avant le texte** : rendre la fiche locale dans trois `<details>` natifs (« Les entreprises de X en chiffres », « L’écosystème de X », « Zone desservie et sources »), avec les deux chiffres clés en repères visibles au-dessus. L'écran reste court, le contenu local reste dans le HTML.
  **Plan de correction** :

1. `src/content/villes/fiches-locales/*.ts` (48 fichiers, ex. `lyon.ts:173` et `:182`) · phrases contenant « Diagnostic IA » ou « 45 min » · réécrire ces phrases à la source (« un appel pour faire le point » au lieu de « Diagnostic IA de 45 minutes ») · la fiche repasse le filtre, sans rien retirer. À faire AVANT tout allumage de `ville`.
2. `CorpsVille.tsx:60` · `brute && !FORMULES_ANCIENNES.test(JSON.stringify(brute)) ? brute : undefined` · ne jamais écarter la fiche entière : filtrer champ par champ, et si la fiche est écartée, servir l'ancienne page pour cette ville (comme `VilleServicePageTemplate.tsx:214-215` le fait pour les villes hors maillage) · +1 à +2 SEO, +1,5 GEO.
3. `CorpsVille.tsx:44` · `"gren" + "oble"` dans le filtre · ne pas appliquer ce motif quand `ville.slug === "grenoble"` · rend à Grenoble sa fiche et ses 3 questions.
4. `src/content/villes/journee-ia-locale.ts:345` · « Nous n’avons pas de bureau à Grenoble : nous venons… » · pour Grenoble : « Grenoble est la ville du siège d’Axion-IA.com : nous venons dans votre entreprise, à la date fixée avec vous, comme partout en France. » (même cas à `:364`) · décision « siège visible ».
5. `CorpsVille.tsx:106` · `data-en-bref` sur 202 mots · le déplacer sur une phrase de tête : « Axion-IA.com mène la Journée IA dans les locaux de votre entreprise à <ville>, comme partout en France : audit le matin, formation de vos équipes l’après-midi, rapport chiffré en heures et en euros. Prix : 1 490 € HT. » (36 mots) ; les trois paragraphes restent dessous sans l'attribut · +0,5 GEO.
6. `meta-2027.ts:61` · condition `!ville.copy || !isVilleIndexable(ville.slug)` · ajouter « ou fiche locale non rendue » tant que le point 2 n'est pas fait · robots conforme à la décision (+1,5 SEO), mais 48 villes sortiraient de l'index : préférer les points 1 et 2.
7. `CorpsVille.tsx:81-93` · plus de photo · remettre la photo `/villes-hero/<slug>.avif` avec son `alt`, ou donner un `alt` à l'image de carte · +0,5 SEO.
8. `CorpsVille.tsx` (fin) · pas de date · `<time>` avec la date du `dateModified` · +1 GEO.
9. `BoutonAppel.tsx:23` · `?depuis=` · lien nu · +0,5 SEO.

---

#### `/fr/implantations/[region]/departement/[code]` (relevée : `/auvergne-rhone-alpes/departement/38`) · pas de clé (aucune version 2027)

**Notes : SEO 8/10 · GEO sans objet (page nourrie par la base, vide dans le relevé).** Vérifié : le fichier `[region]/departement/[code]/page.tsx` n'appelle jamais `pageNouvelle`. La page est identique dans les deux états.

| Élément        | Ancienne = 2027                                                                                  | Verdict                                              |
| -------------- | ------------------------------------------------------------------------------------------------ | ---------------------------------------------------- |
| title          | « Collaborateurs Axion-IA.com dans l'Isère » (40), sans suffixe « · Axion-IA.com »               | marque présente une fois, au milieu : toléré         |
| robots         | `index, follow` forcé (`page.tsx:83`)                                                            | à surveiller : 64 mots dans le relevé (base factice) |
| JSON-LD        | ItemList, BreadcrumbList                                                                         | correct                                              |
| liens entrants | état A : page région (12 liens en Auvergne-Rhône-Alpes) ; état N : 0 dans les 211 pages relevées | PERDU quand `region` sera allumée                    |
| plans du site  | présente (101 adresses de département dans `/sitemap/implantations.xml`, `sitemap.ts:1841`)      | égal                                                 |

**Perdu ou dégradé** : seul le lien entrant depuis la région (voir bloc région, correction 1). **Gagné** : rien. **GEO** : non vérifié (liste des collaborateurs vide avec la base factice). **Visuel avant le texte** : sans objet. **Plan de correction** : celui de la région (point 1) ; retrait de 1 point pour une page indexable qui devient orpheline, et 1 point pour le contenu mince non vérifiable.

---

#### `/fr/<prestation>/par-ville/[ville]` (non relevées en A/N ; lues dans le code) · clé `prestation-ville` (éteinte)

**Notes : SEO 9,5/10 · GEO sans objet.** Pages techniques en `noindex, follow` dans les deux versions.

- `src/lib/seo-noindex-routes.ts:41-50` : les sections `audit`, `interventions`, `implementation`, `formations`, `un-a-un`, `sites-web-augmentes` reçoivent l'en-tête `X-Robots-Tag: noindex, follow`. Le relevé des liens le confirme (`/fr/audit/par-ville/bordeaux` : 200, `noindex, follow`).
- Version 2027 : `src/components/sections/VilleServicePageTemplate.tsx:214-222` ne la sert jamais pour une ville hors maillage (Grenoble). `prestation-ville-2027/meta.ts:32-37` : `index` seulement si l'ancienne page l'était ET si un contenu local réel existe : jamais plus ouvert qu'avant. Bonne règle, à reprendre pour les villes.
- Balisage 2027 : WebPage, Service sans prix, BreadcrumbList, pas de `FAQPage` (`jsonld.ts:2-3`). Bloc `data-en-bref` présent (`CorpsPrestationVille.tsx:210`).
- Faute : `?depuis=` construit à `CorpsPrestationVille.tsx:78`, plus deux `BoutonAppel` (`:114`, `:249`). Retrait de 0,5.
  **Plan de correction** : `CorpsPrestationVille.tsx:78` · `` `/fr${RDV.href}?depuis=…` `` · `` `/fr${RDV.href}` ``.

---

#### `/fr/devenir-commercial-ia` · clé `landing-apporteurs` (allumée)

**Notes : SEO 6,5/10 · GEO 8,5/10.** Page de référence du design, mais en ligne avec un séparateur « | », un H1 sans mot-clé, 39 % de texte en moins et plus aucune image décrite.

| Élément                       | Ancienne                                                                                    | 2027                                                                                      | Verdict                                                                                         |
| ----------------------------- | ------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| title                         | « Rejoindre l'équipe Axion-IA.com » (31)                                                    | « Devenir collaborateur : apporteur d’affaires \| Axion-IA.com » (59)                     | dégradé : séparateur « \| » (`contenu-2027.ts:30`) ; « apporteur d’affaires » gagné             |
| description                   | 153, « Devenez commercial IA indépendant… 500 € HT indicatifs par journée payée. Sans CV. » | 141, « Présentez des entreprises à Axion-IA.com : 500 € HT sur chaque Journée IA payée… » | égal en longueur ; « commercial IA indépendant » et « indicatifs » retirés                      |
| canonical / robots / hreflang | justes ; `index, follow`                                                                    | identiques                                                                                | égal                                                                                            |
| Open Graph et Twitter         | carte 1200 × 675                                                                            | identique, titre avec « \| »                                                              | dégradé (séparateur)                                                                            |
| H1                            | « Vous connaissez des dirigeants ? Présentez-leur la Journée IA. »                          | « Présentez. Soyez payé. » (`contenu-2027.ts:41`, id `lap-h1`)                            | PERDU : « dirigeants », « Journée IA » ; H1 sans sujet                                          |
| plan des titres               | 8 H2, 12 H3                                                                                 | 7 H2, 8 H3, aucun saut ; H2 d'un mot (« Votre espace », « Les primes »)                   | dégradé : titres sans intention lisible                                                         |
| JSON-LD                       | BreadcrumbList, WebPage, FAQPage (8), JobPosting                                            | WebPage, FAQPage (9), JobPosting, BreadcrumbList                                          | égal                                                                                            |
| fil d'Ariane                  | Accueil / « Devenir apporteur d'affaires »                                                  | Accueil / « Devenir collaborateur » ; identique au BreadcrumbList                         | égal (libellé changé, la page fille `/candidature` dit encore « Devenir apporteur d'affaires ») |
| liens internes de `<main>`    | 5 cibles                                                                                    | 4 cibles                                                                                  | PERDU : « Son parcours » → `/fr/equipe/williams`                                                |
| mots de `<main>`              | 1 135 / 907                                                                                 | 694 / 429                                                                                 | PERDU : moins 39 %                                                                              |
| FAQ visibles                  | 8                                                                                           | 9, identiques au JSON-LD (11 à 50 mots)                                                   | mieux en nombre ; 3 formulations remplacées                                                     |
| images                        | 3 avec `alt`                                                                                | 2 décoratives `alt=""`                                                                    | dégradé                                                                                         |
| plans du site                 | `/sitemap-recrutement.xml`                                                                  | idem                                                                                      | égal                                                                                            |
| `llms.txt`                    | présente (« Rejoindre l'équipe Axion-IA.com »)                                              | même ligne : « Mis à jour le 14 décembre 2026 », page datée du 17 décembre                | dégradé (date et intitulé en retard)                                                            |

**Perdu ou dégradé** :

- Séparateur « | » dans le title, repris dans `og:title`, `twitter:title` et `WebPage.name`.
- H2 disparus : « En bref », « Une seule offre, facile à recommander », « Pour qui ? », « Un organisme, un visage », « Avant de vous lancer », « Un échange de 15 minutes, sans CV ».
- Questions reformulées : « Faut-il un statut ? » (devient « Faut-il une entreprise pour devenir collaborateur Axion-IA.com ? »), « Dois-je négocier ou faire un devis ? » (devient « Qui rencontre l’entreprise ? »), « Comment suis-je payé ? » (devient « Quand suis-je payé ? ») : équivalents présents, pas de perte nette.
- Mots visibles disparus : « partout en France » (3 → 0), « dirigeants de PME » (2 → 0), « 15 minutes » (9 → 1), « Williams » (1 → 0), « 1 490 » (4 → 0 : le prix de la Journée IA n'est plus dit).
- `JobPosting` : prudent et conforme à la décision (aucun `baseSalary`, aucun montant, aucun horaire, aucune date de fin ; `src/lib/seo/job-posting-apporteur.ts:21-41`). La description meta dit « 500 € HT » et la page l'affiche : pas de contradiction avec le balisage, qui parle seulement d'« une commission ». Écart : sa description (`job-posting-apporteur.ts:14-19`) reprend des phrases de l'ANCIENNE page (« Vous connaissez des dirigeants de PME : présentez-leur la Journée IA. Axion-IA.com prend le rendez-vous, fait le devis… ») qui ne sont plus visibles mot pour mot (0 occurrence de « dirigeants de PME » et de « prend le rendez-vous » dans le texte 2027), alors que le fichier promet l. 9 « des phrases VISIBLES sur la page ».
- Bloc `[data-en-bref]` de 20 mots (`Corps.tsx:136-139`) : il contient DEUX versions de la même phrase, l'une pour téléphone (`lap-m`), l'autre pour ordinateur (`lap-d`). La version longue (15 mots) est donc masquée sur téléphone (N12 : 6 mots au plus). Il ne dit ni qui ni quoi.
- `speakable` : sélecteurs `h1` et `[data-en-bref]` (`jsonld-2027.ts:17`) : ils existent, mais visent un H1 de trois mots.
- Trois liens `/fr/appel/apporteur?depuis=haut|bas|mobile` (déjà présents avant, 6 fois).
  **Gagné** : « apporteur d’affaires » dans le title, date visible (17 décembre 2026), primes chiffrées, mentions « garanti » retirées (2 → 0).
  **GEO** : pas de vraie réponse directe (bloc de 20 mots, sans sujet). 9 questions visibles. Faits citables : 500 € HT par Journée IA payée, primes de 150 à 2 000 € HT. `WebPage` relié à l'organisation et à `…/journee-ia#service`. Date visible et `dateModified` 2026-12-17. Ligne `llms.txt` en retard de trois jours et sous l'ancien intitulé. Lisible sans JavaScript.
  **Visuel avant le texte** : garder le grand chiffre « 500 € HT » et les quatre étapes en pictogrammes ; mettre « Pour qui ? » et « Ce que ce n’est pas » dans deux `<details>` sous les étapes ; une seule phrase « En bref », la même sur téléphone et ordinateur.
  **Plan de correction** :

1. `src/app/[locale]/devenir-commercial-ia/_v2027/contenu-2027.ts:30` · « Devenir collaborateur : apporteur d’affaires | Axion-IA.com » · « Devenir apporteur d’affaires IA indépendant · Axion-IA.com » (58) · +0,5 SEO.
2. `contenu-2027.ts:41` · `{ avant: "Présentez. ", accent: "Soyez payé." }` · `{ avant: "Apporteur d’affaires : présentez la Journée IA, ", accent: "soyez payé." }` (8 mots) · +1 SEO.
3. `_v2027/Corps.tsx:136-139` · deux `<span>` dans `data-en-bref` · une phrase unique : « Axion-IA.com recherche des apporteurs d’affaires indépendants, partout en France. Vous présentez la Journée IA à une entreprise que vous connaissez ; Axion-IA.com mène le rendez-vous, le devis et la journée. Vous touchez une commission sur chaque Journée IA payée. » (38 mots) · +0,5 GEO, « partout en France » rendu.
4. `_v2027/Corps.tsx` (après « Comment ça marche ») · sections retirées · deux `<details>` : « Pour qui ? » et « Une seule offre à présenter : la Journée IA, 1 490 € HT » avec le texte de l'ancienne page (`src/components/recrutement/landings/SectionsPrincipale.tsx`) · +0,5 à +1 SEO, +0,75 GEO.
5. `_v2027/Corps.tsx` (section finale) · lien perdu · « Williams, fondateur : son parcours » → `/fr/equipe/williams` · maillage et entité personne.
6. `_v2027/visuels.tsx` · 2 images `alt=""` · donner un `alt` au visuel du héros (« Un collaborateur présente la Journée IA à un dirigeant ») · +0,5 SEO.
7. `src/lib/seo/job-posting-apporteur.ts:15` · phrase de l'ancienne page · reprendre une phrase visible de la 2027 : « Vous présentez une entreprise que vous connaissez. Axion-IA.com prend le relais : nous menons le rendez-vous, le devis et la facturation. » · conformité au visible.
8. `src/app/_llms/llms-txt-court.ts:150` · « [Rejoindre l'équipe Axion-IA.com] … Mis à jour le 14 décembre 2026 » · « [Devenir apporteur d’affaires Axion-IA.com] … Mis à jour le 17 décembre 2026 » (date lue de `DATE_MAJ_ISO`) · +0,5 GEO.
9. `src/components/recrutement/landings/SectionsDossier.tsx` et fil d'Ariane de `/candidature` · « Devenir apporteur d'affaires » · même libellé que la page mère, dans un sens ou dans l'autre · cohérence.

---

#### `/fr/devenir-commercial-ia/candidature` · pas de clé (aucune version 2027)

**Notes : SEO 9,5/10 · GEO sans objet (formulaire).** Vérifié : identique dans les deux états (title de 60 caractères, canonical, BreadcrumbList, WebPage, FAQPage, 455 mots). Seul écart : son fil d'Ariane dit « Devenir apporteur d'affaires » alors que la page mère 2027 se nomme « Devenir collaborateur » (retrait de 0,5, correction 9 du bloc précédent). Elle est au plan `/sitemap-recrutement.xml` et citée dans `llms-full.txt`.

---

#### `/fr/memo-isere` · clé `memo-isere` (éteinte)

**Notes : SEO 8/10 · GEO 8,5/10.** Page d'annonce indexable : la version 2027 perd 60 % du texte et ne dit plus le montant que la page mère affiche.

| Élément                       | Ancienne                                                                              | 2027                                                                                       | Verdict                                                                          |
| ----------------------------- | ------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------- |
| title                         | « Apporteur d'affaires Isère · 500 € HT · Axion-IA.com » (52)                         | « Apporteur d’affaires IA en Isère · Journée IA · Axion-IA.com » (60)                      | égal ; montant retiré                                                            |
| description                   | 150, « …500 € HT indicatifs par journée payée. »                                      | 152, « …Une commission sur chaque journée payée. »                                         | égal ; montant retiré                                                            |
| canonical / robots / hreflang | justes ; `index, follow`                                                              | identiques                                                                                 | égal                                                                             |
| H1                            | « Vous connaissez des dirigeants ? Présentez-leur la Journée IA. »                    | « Présentez la Journée IA à vos contacts »                                                 | égal                                                                             |
| plan des titres               | 6 H2                                                                                  | 3 H2                                                                                       | dégradé                                                                          |
| JSON-LD                       | BreadcrumbList, WebPage (`about`, `breadcrumb`, `mentions`, `datePublished`), FAQPage | WebPage (sans `about`, `breadcrumb`, `mentions`, `datePublished`), BreadcrumbList, FAQPage | dégradé : WebPage appauvri                                                       |
| liens internes de `<main>`    | 7 cibles                                                                              | 4 cibles (mentions légales, confidentialité, cookies sortis du `<main>`)                   | égal                                                                             |
| mots de `<main>`              | 864 / 724                                                                             | 342 / 237                                                                                  | PERDU : moins 60 %                                                               |
| FAQ visibles                  | 5                                                                                     | 5, mêmes questions                                                                         | égal                                                                             |
| images                        | 1 avec `alt`                                                                          | 2 décoratives                                                                              | dégradé ; le plan d'images annonce encore 3 photos `/illustrations/memo-isere/…` |
| plans du site                 | `/sitemap-recrutement.xml`                                                            | idem                                                                                       | égal                                                                             |
| `llms.txt`                    | absente                                                                               | absente                                                                                    | égal (page d'annonce)                                                            |

**Perdu ou dégradé** : H2 « Trois gestes, une commission », « Une seule offre, facile à recommander », « Votre commission, noir sur blanc », « Trois minutes, sans CV » ; « 1 490 » (4 → 0) et « partout en France » (4 → 1) ; le montant de 500 € HT (`_v2027/contenu-2027.ts:4` : « Aucun montant »), alors que `/fr/devenir-commercial-ia` 2027 l'affiche : deux pages sœurs se contredisent sur la présence du chiffre.
**Gagné** : bloc « En bref » de 51 mots, date visible (19 décembre 2026), « garanti » retiré.
**GEO** : réponse directe correcte (51 mots, cite Le Mémo de l’Isère et Axion-IA.com). 5 questions. Date visible. Contenu perdu à plus de 50 % (retrait de 1,5). Aucun `JobPosting` : conforme (la page en est exclue).
**Visuel avant le texte** : remettre « Votre commission » et « Une seule offre » en deux `<details>` sous les trois étapes.
**Plan de correction** :

1. `src/app/[locale]/memo-isere/_v2027/Corps.tsx` · sections retirées · deux `<details>` reprenant le texte de `SectionsPub` · +1 à +1,5 SEO, +1,5 GEO.
2. `_v2027/contenu-2027.ts:13-15` · titre et description sans montant · aligner sur la page mère par le même interrupteur (`COMMISSION_VISIBLE`) : « Apporteur d’affaires en Isère : 500 € HT · Axion-IA.com » (55) quand le montant est public · cohérence des deux pages.
3. `_v2027/jsonld-2027.ts` · WebPage sans `about` ni `breadcrumb` · passer `ariane: true` et `about` comme `devenir-commercial-ia/_v2027/jsonld-2027.ts:12-20` · balisage au niveau de l'ancien.
4. `src/lib/seo/page-images.ts:1423` et suivantes · 3 images déclarées · déclarer celles que la page 2027 affiche, ou les afficher · plan d'images juste.

---

#### `/fr/indeed`, `/fr/leboncoin` · clé `landing-annonce` (éteinte)

**Notes : SEO 9/10 · GEO sans objet (noindex).** Pages techniques correctes ; un lien sans `/fr` ajoute une redirection sur le bouton principal.

| Élément            | Ancienne                                                              | 2027                                                                                  | Verdict                             |
| ------------------ | --------------------------------------------------------------------- | ------------------------------------------------------------------------------------- | ----------------------------------- |
| title              | indeed « …sans CV · Axion-IA » (55) ; leboncoin « … · Axion-IA » (60) | « … · Axion-IA.com » (59 et 55)                                                       | mieux (marque complète)             |
| robots / canonical | `noindex, follow`, pas de canonical, pas de hreflang                  | identiques (`indeed/_v2027/meta-2027.ts:13-17`)                                       | égal, voulu                         |
| H1                 | 1                                                                     | 1 (« Présentez la Journée IA à vos contacts » ; « Vous connaissez des dirigeants ? ») | égal                                |
| JSON-LD            | aucun nœud de contenu                                                 | aucun                                                                                 | égal                                |
| liens internes     | bouton → `/fr/devenir-commercial-ia/candidature?depuis=annonce-haut`  | bouton → `/devenir-commercial-ia/candidature?depuis=annonce-haut` (301 vers `/fr/…`)  | dégradé : lien vers une redirection |
| mots de `<main>`   | 669 / 668                                                             | 203 / 220                                                                             | sans objet (noindex)                |
| plans du site      | absentes                                                              | absentes                                                                              | égal                                |

**Perdu ou dégradé** : `src/app/[locale]/indeed/_v2027/Corps.tsx:33` écrit ``href={`${DOSSIER_COMPLET_PATH}?depuis=${depuis}`}`` avec le `Link` de `next/link` (import l. 7). `DOSSIER_COMPLET_PATH` vaut `/devenir-commercial-ia/candidature` (`src/lib/commercial-application/lead-apporteur.ts:105`), sans langue. Le relevé confirme la 301. La barre collante, elle, sort bien `/fr/…`. Lien « La Journée IA en détail » → `/fr/journee-ia` retiré.
**Gagné** : marque complète dans le title, date visible.
**Plan de correction** : `indeed/_v2027/Corps.tsx:33` · `` `${DOSSIER_COMPLET_PATH}?depuis=${depuis}` `` · `` `/fr${DOSSIER_COMPLET_PATH}?depuis=${depuis}` `` · +1 SEO, un saut de moins pour le candidat.

---

#### `/tour-france-ia` · clé `landing-tour` (éteinte)

**Notes : SEO 10/10 · GEO sans objet.** 301 vers `/fr/journee-ia` dans les deux états, et c'est voulu.

Explication par le code : `src/features/tour-de-france/visibilite.ts:20` pose `TOUR_PUBLIC = false` (« le Tour est éteint (la page répond par une 301 vers `/fr/journee-ia`) »). Le proxy applique la règle avant toute page : `src/proxy.ts:254-256` (`NextResponse.redirect(new URL("/fr/journee-ia", req.url), 301)`). L'interrupteur `landing-tour` de la refonte (`src/app/tour-france-ia/page.tsx:126` et `:227`) n'a donc aucun effet public tant que `TOUR_PUBLIC` reste faux. Le plan `sitemap-tour-france-ia.xml` est vide dans ce cas (`sitemap-index.xml/route.ts:384`). À noter : le commentaire d'en-tête de `visibilite.ts` (l. 7-11) dit encore « Le Tour est OUVERT », ce qui contredit la l. 20. Rien à corriger côté SEO.

---

#### `/qr/[slug]` · clé `landing-qr` (éteinte)

**Notes : SEO 10/10 · GEO sans objet.** Non relevée (la route lit la base). Lue dans le code.

`src/app/qr/[slug]/route.ts:32-43` : QR actif = redirection 302 vers la destination, dans les deux versions. QR inconnu ou éteint = statut 404 gardé ; l'ancienne version rend un texte brut, la 2027 une page habillée avec `<meta name="robots" content="noindex, nofollow">` (`_v2027/html-qr.tsx:41`). Aucun JSON-LD, absente des plans. Rien à corriger.

---

#### `/fr/espace-formateur/connexion` · clé `porte-formateur` (éteinte)

**Notes : SEO 10/10 · GEO sans objet.** Mieux qu'avant.

Title : « Espace formateur — Axion-IA · Axion-IA.com » (tiret cadratin, « Axion-IA » seul, marque doublée) devient « Connexion à l’espace formateur · Axion-IA.com » (45). Robots `noindex, nofollow` dans les deux (`page.tsx:17`). 1 H1, aucun JSON-LD de contenu, aucun lien, absente des plans. Seule remarque, commune aux deux versions : la description est celle du site par défaut (138 caractères), sans rapport avec la page ; sans effet puisqu'elle est en `noindex`.

---

#### `/apporteur/dossier/retrouver` · clé `porte-apporteur` (éteinte)

**Notes : SEO 10/10 · GEO sans objet.** Mieux qu'avant.

Title : « Retrouver mon espace d'apporteur — Axion-IA.com » devient « Retrouver mon espace d’apporteur · Axion-IA.com » (47). Robots `noindex, nofollow` (`page.tsx:22` et `:29`) et en-tête `X-Robots-Tag: noindex, nofollow, noarchive` dans les deux états. 1 H1, 0 JSON-LD, 0 lien, absente des plans. Rien à corriger.

---

#### Corrections communes à la famille

1. **`?depuis=` sur la réservation** (faute citée une fois) : `src/components/pages-2027/socle/BoutonAppel.tsx:23` construit `` `/fr${RDV.href}?depuis=${encodeURIComponent(depuis)}` ``. Mettre `` `/fr${RDV.href}` `` et garder `depuis` dans un attribut `data-depuis` pour la mesure. Un seul changement corrige `/fr/secteurs` (3 liens), les 10 secteurs (3 chacun), les 7 pages « pour » (2 chacune), le hub, les régions et les villes (2 chacun). Reste à corriger à la main : `src/components/prestation-ville-2027/CorpsPrestationVille.tsx:78`. Les liens `/fr/appel/apporteur?depuis=…` de la landing apporteurs existaient déjà dans l'ancienne version (`SectionsPrincipale.tsx:39`, `:189`).
2. **`llms.txt`** : aucune page de la famille n'y figure, sauf `/fr/devenir-commercial-ia`. Ajouter dans `src/app/_llms/llms-txt-court.ts` : `/fr/secteurs`, les 7 pages `/fr/pour/*`, `/fr/implantations`. Corriger la ligne 150 (intitulé et date).
3. **Plan d'images** : `src/lib/seo/page-images.ts` (`:105-108`, `:337`, `:1423`) déclare les anciennes images de `/secteurs`, des 10 piliers et de `/memo-isere`. Le HTML 2027 ne les contient plus (vérifié : 0 occurrence de `illustrations/secteurs` dans les pages N). Soit lire la clé de la refonte dans ce fichier, soit rendre ces images.
4. **Textes alternatifs** : les gabarits 2027 de la famille mettent presque toutes les images en `alt=""` (16 sur 16 au hub des secteurs, 2 sur 2 sur la landing apporteurs, les villes, les régions). Règle à poser : une image qui montre un métier, une ville ou une personne porte un `alt` court ; seuls les fonds et les pictogrammes restent muets.
5. **Date visible** : présente sur secteurs, « pour », landings ; absente sur le hub des implantations, les régions et les villes (dans les deux versions). Ajouter `<time dateTime>` dans `implantations/_v2027/commun.tsx` (composant `AppelFinal`, l. 114-128) pour les trois gabarits d'un coup.
6. **Bloc « En bref »** : poser `data-en-bref` sur UNE phrase de 30 à 45 mots. Aujourd'hui : 202 mots (villes), 70 (régions), 27 (hub), 20 en double (landing apporteurs).
7. **Robots écrits à la main** : `secteurs/_v2027/meta-2027.ts:11-17`. Soit tout le site reçoit `max-snippet:-1, max-image-preview:large` par `buildProductMetadata`, soit les secteurs reviennent au gabarit. Aujourd'hui 11 pages sur le site ont une directive que les autres n'ont pas.
8. **Grenoble (siège) et « partout en France »** : « partout en France » est bien visible sur secteurs, « pour », implantations ; il a disparu du `<main>` de la landing apporteurs (3 → 0). Grenoble n'apparaît ni dans le `<main>` ni dans le pied de page des pages secteurs, « pour » et apporteurs, dans les DEUX états (pied de page relevé : 0 occurrence). Ce n'est pas une perte de la refonte, mais la décision « Grenoble (siège) visible » n'est tenue que par le hub 2027 des implantations et la page de Grenoble. À traiter dans le pied de page commun (hors de cette famille).

#### Régressions bloquantes de la famille

**Pages DÉJÀ allumées (en ligne aujourd'hui) :**

1. `/fr/pour/administrations` : lien cassé vers `/fr/secteurs/collectivites-public` (404). `CorpsPour.tsx:139` + test `pour-2027.spec.tsx:205`.
2. `/fr/devenir-commercial-ia` : title avec « | » (`contenu-2027.ts:30`), H1 « Présentez. Soyez payé. » sans mot-clé (`:41`), 39 % de texte en moins, « partout en France » et le prix de la Journée IA retirés, bloc « En bref » en double (téléphone et ordinateur).
3. Les 10 pages `/fr/secteurs/<secteur>` : les 5 liens vers les prestations ont disparu ; objections de l'ancienne FAQ perdues ; plan d'images faux.
4. `/fr/secteurs` : 10 photos sans `alt` ; plan d'images faux.
5. Les 7 pages `/fr/pour/*` : aucun lien entrant hors `/fr/plan-du-site` et pages sœurs ; absentes de `llms.txt`.
6. Toutes : `?depuis=` sur la réservation (`BoutonAppel.tsx:23`).

**Pages éteintes (à corriger AVANT d'allumer) :**

1. `ville` : ne PAS allumer en l'état. Le filtre `FORMULES_ANCIENNES` (`CorpsVille.tsx:43-46`, `:60`) retire la fiche locale de 48 des 53 villes indexées, dont Paris, Lyon, Marseille et Grenoble, en les laissant en `index`. Corriger d'abord les 48 fiches à la source, ou servir l'ancienne page quand la fiche est écartée.
2. `ville` (Grenoble) : la page du siège perd 56 % de son texte et dit « Nous n’avons pas de bureau à Grenoble » (`journee-ia-locale.ts:345`).
3. `region` : rétablir les liens vers les pages de département avant l'allumage, sinon 101 pages indexées et au plan du site n'ont plus de lien entrant.
4. `implantations` : retirer « AXION IA SAS » du texte visible (`contenu-2027.ts:34`) ; remettre les 5 régions d'outre-mer dans la page et dans l'`ItemList`.
5. `memo-isere` : 60 % de texte en moins et désaccord avec la page mère sur l'affichage des 500 € HT.
6. `landing-annonce` : lien sans `/fr` (`indeed/_v2027/Corps.tsx:33`).

**Sans risque à l'allumage** : `secteur-activite` (301), `landing-tour` (301 tant que `TOUR_PUBLIC` est faux), `landing-qr`, `porte-formateur`, `porte-apporteur`, `prestation-ville` (après retrait du `?depuis=`).

**Non vérifié** : le site en ligne (non joignable) ; la similarité des descriptions entre secteurs (Jaccard non calculé) ; le contenu réel des pages de département et du bloc « collaborateurs » des régions (base factice) ; `/qr/[slug]` et les pages prestation × ville en état N (lues dans le code seulement) ; `/fr/audit/tpe-1-jour` et `/fr/faq/secteurs-ia`, cibles de liens 2027 absentes du relevé (les routes existent dans `src/app/[locale]/audit/tpe-1-jour` et `src/app/[locale]/faq/[slug]`) ; l'affichage réel du montant de commission en production (il dépend de l'interrupteur R7).

---

### 3.5 FAQ, centre d’aide, glossaire, guides, ressources, comparatifs, outils IA

Périmètre : 45 URL relevées (états A et N) + 3 gabarits lus par le code seul (`/fr/faq/ai-act-2026`, `/fr/guides/[slug]`, `/fr/connaissances/[slug]`). Dépôt au commit 16f1d551. État des clés lu dans `src/lib/refonte/pages.ts`.

Limites qui jouent ici : base factice (0 guide, 0 fiche de connaissance : `/fr/guides` sort en noindex et `/fr/connaissances` sort vide) ; plans du site rendus une seule fois (`sm/`), l'état des clés au moment de ce rendu n'est pas indiqué ; liens « non testés » = cible absente des index `L/` et `N/`, pas une erreur.

Rappel de lecture : dans le relevé, la FAQ des pages thématiques 2027 sort en `REPONSE_DIFFERENTE`. C'est un faux positif : le `<p>` visible est identique au JSON-LD, le bloc comparé contient en plus le lien « Lire la réponse » (vérifié dans le HTML de `/fr/faq/par-thematique/interventions`, question « Pouvez-vous intervenir à distance ? »).

Faute commune, citée une fois : tous les boutons de rendez-vous des pages 2027 de la famille portent `?depuis=` (`src/components/pages-2027/socle/BoutonAppel.tsx:23`, `src/app/[locale]/faq/_v2027/BarreAppel.tsx:13`). Elle coûte 0,5 point SEO à chaque page qui a un bouton.

---

#### `/fr/faq` · clé `faq` (allumée)

**Notes : SEO 7/10 · GEO 7,5/10.** La page est plus claire, mais elle a perdu ses 50 réponses visibles et son `FAQPage` : c'est la plus grosse perte de contenu de la famille, et elle est en ligne.

| Élément                       | Ancienne                                                                                    | 2027                                                                                                                                        | Verdict                                                       |
| ----------------------------- | ------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------- |
| title                         | « Questions fréquentes sur l’IA en entreprise · Axion-IA.com » (58)                         | identique (58)                                                                                                                              | égal                                                          |
| description                   | 143 car.                                                                                    | « Combien ça coûte, où vont mes données, par où commencer ? 87 réponses courtes d’Axion-IA.com sur l’IA en entreprise, sans jargon. » (129) | égal, chiffre « 87 » ajouté                                   |
| canonical / robots / hreflang | soi / index, follow / fr + x-default                                                        | identique                                                                                                                                   | égal                                                          |
| Open Graph et Twitter         | carte 1200 × 675, `summary_large_image`, flux RSS déclaré                                   | identique (og:title sans la marque)                                                                                                         | égal                                                          |
| H1                            | 1                                                                                           | 1 (`#hero-heading`)                                                                                                                         | égal                                                          |
| plan des titres               | 11 H2, 0 saut                                                                               | 4 H2, 3 H3, 0 saut                                                                                                                          | dégradé : 8 H2 de thème passés en `<summary>`                 |
| JSON-LD                       | `BreadcrumbList`, `FAQPage` (50 questions), `CollectionPage`, `ItemList` (8), `ImageObject` | `CollectionPage` (avec `mainEntity: ItemList` 8 thèmes, `breadcrumb`, `dateModified`), `BreadcrumbList`                                     | PERDU : `FAQPage`, `ImageObject` ; `ItemList` gardé, imbriqué |
| fil d'Ariane                  | visible + JSON-LD (Accueil, FAQ)                                                            | identique                                                                                                                                   | égal                                                          |
| liens internes de `<main>`    | 100 cibles                                                                                  | 105 cibles ; 1 perdue (`/fr/faq/par-thematique`, « Par thématique ») ; 5 gagnées (audit, formations, mise en place, Journée IA, tarifs)     | mieux, sauf `?depuis=` ×2                                     |
| mots de `<main>`              | 2 820 / 2 820                                                                               | 1 045 / 263                                                                                                                                 | PERDU : −63 %                                                 |
| FAQ visibles                  | 50 questions avec réponse                                                                   | 3 questions avec leur première phrase, 87 questions en liens                                                                                | PERDU : 47 réponses                                           |
| images                        | 1, alt et dimensions présents                                                               | 3 décoratives (alt vide), dimensions présentes                                                                                              | égal                                                          |
| plans du site                 | `pages.xml`                                                                                 | `pages.xml` (ligne 55 du rendu)                                                                                                             | égal                                                          |
| `llms.txt`                    | ligne « FAQ »                                                                               | identique (`src/app/_llms/llms-txt-court.ts:130`)                                                                                           | égal                                                          |

**Perdu ou dégradé** : `FAQPage` de 50 questions (la norme, tableau N15, ligne « FAQ », l'attend sur `/fr/faq`) ; les 50 réponses de 44 à 252 mots qui se lisaient sur la page ; H2 « Des réponses pensées pour l'humain et l'IA » et ses 4 H3 ; `ImageObject` de la photo ; lien « Par thématique » vers `/fr/faq/par-thematique`.
**Gagné** : bloc « En bref », date visible, `dateModified`, `speakable` dont les sélecteurs existent, 5 liens vers les offres.
**GEO** : réponse directe présente (30 mots). Questions : seules 3 ont un début de réponse sur la page ; un moteur d'IA qui lit `/fr/faq` n'y trouve plus aucune réponse complète. Entités reliées (`publisher` = `/#organization`). Date visible « 19 décembre 2026 » = `dateModified`. Prix Journée IA 1 490 € HT cité, cohérent. Tout est dans le HTML sans JavaScript.
**Visuel avant le texte** : garder les 8 repliables de thème, et sous chaque question du repliable écrire sa phrase de réponse courte (celle des pages thématiques, `resumeReponse`). L'écran ne change pas, repliable fermé ; le HTML retrouve 87 réponses courtes.

**Plan de correction**

1. `src/app/[locale]/faq/_v2027/CorpsHub.tsx:234` · actuel : la question seule, en lien · proposé : la question en lien + `<p>{resumeReponse(q)}</p>` dessous (fonction déjà importée ligne 22) · contenu indexable remonté, +1 SEO, +1,5 GEO.
2. `src/app/[locale]/faq/_v2027/jsonld-2027.ts:23-44` · actuel : `CollectionPage` seul · proposé : ajouter `buildFaqJsonLd({ items: QUESTIONS.map((q) => ({ question: q.q, answer: resumeReponse(q) })), dateModified: DATE_MAJ_ISO, speakable: false })`, une fois la correction 1 faite (texte identique au visible) · `FAQPage` retrouvé, +1 SEO, +1 GEO.
3. `src/components/pages-2027/socle/BoutonAppel.tsx:23` et `faq/_v2027/BarreAppel.tsx:13` · actuel : `/fr/appel?depuis=…` · proposé : `/fr/appel` nu · +0,5 SEO sur toute la famille.

---

#### `/fr/faq/par-thematique` · clé `faq-thematique` (allumée)

**Notes : SEO 8,5/10 · GEO 8,5/10.** Page de navigation saine, mais amaigrie de moitié.

| Élément                       | Ancienne                                                             | 2027                                                                                                     | Verdict                                |
| ----------------------------- | -------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- | -------------------------------------- |
| title                         | « FAQ IA par thème : formations, audit, tarifs · Axion-IA.com » (59) | « La FAQ par sujet : audit, formations, tarifs · Axion-IA.com » (59)                                     | dégradé : « IA » sorti du title        |
| description                   | 154                                                                  | 150                                                                                                      | égal                                   |
| canonical / robots / hreflang | conformes                                                            | conformes                                                                                                | égal                                   |
| Open Graph et Twitter         | carte 675                                                            | identique                                                                                                | égal                                   |
| H1                            | « FAQ sur l’IA en entreprise, par thème »                            | « La FAQ de l’IA en entreprise, par sujet »                                                              | égal                                   |
| plan des titres               | 3 H2, 11 H3                                                          | 2 H2, 0 H3                                                                                               | dégradé : noms de thème plus en titres |
| JSON-LD                       | `BreadcrumbList`, `ItemList` (8), `CollectionPage`, `ImageObject`    | `CollectionPage` (`mainEntity: ItemList`, `breadcrumb`, `dateModified`), `ImageObject`, `BreadcrumbList` | égal                                   |
| fil d'Ariane                  | Accueil, FAQ, Thématiques                                            | Accueil, FAQ, Par sujet                                                                                  | égal                                   |
| liens internes                | 13 cibles                                                            | 13 cibles, mêmes                                                                                         | égal, sauf `?depuis=`                  |
| mots de `<main>`              | 296 / 296                                                            | 143 / 143                                                                                                | PERDU : −52 %                          |
| FAQ visibles                  | 0                                                                    | 0                                                                                                        | égal                                   |
| images                        | 1                                                                    | 3 décoratives                                                                                            | égal                                   |
| plans du site                 | `faq.xml`                                                            | `faq.xml`                                                                                                | égal                                   |
| `llms.txt`                    | absent                                                               | absent                                                                                                   | égal (page de navigation)              |

**Perdu ou dégradé** : H2 « Vous ne trouvez pas votre réponse ? » et ses H3 « Toutes les questions », « Poser une question », « Flux RSS » ; les 8 noms de thème en H3 ; le mot « IA » du title.
**Gagné** : « En bref » de 35 mots, date visible, `dateModified`.
**GEO** : réponse directe présente ; pas de fait citable propre (page d'aiguillage) ; entités reliées ; date présente.
**Visuel avant le texte** : sous chaque carte de thème, une ligne de légende avec le nombre de questions et deux exemples de questions en texte court ; cela remet 60 à 80 mots utiles sans ajouter de bloc.

**Plan de correction**

1. `src/app/[locale]/faq/_v2027/contenu-2027.ts:233` · actuel : « La FAQ par sujet : audit, formations, tarifs » · proposé : « FAQ IA par sujet : audit, formations, tarifs » (59 avec la marque) · mot-clé « FAQ IA » retrouvé.
2. `src/app/[locale]/faq/_v2027/CorpsThematiques.tsx` (carte de thème) · actuel : nom + nombre · proposé : ajouter la phrase `appui` du thème (champ `appui` de `contenu-faq-2027.ts`) et 2 questions d'exemple · perte ramenée sous 30 %, +1 SEO, +1,5 GEO.

---

#### `/fr/faq/par-thematique/<categorie>` · clé `faq-thematique` (allumée)

URL relevées : `/general`, `/interventions`. Six autres thèmes au plan (`implementation`, `audit`, `pricing`, `process`, `sites-web`, `un-a-un`), non relevés.

**Notes : SEO 7/10 · GEO 8,5/10.** Les réponses complètes ont quitté la page : il ne reste que la première phrase de chacune.

| Élément                       | Ancienne                                                                                      | 2027                                                                                                             | Verdict                                  |
| ----------------------------- | --------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- | ---------------------------------------- |
| title                         | 55 et 52 car.                                                                                 | identiques                                                                                                       | égal                                     |
| description                   | 154 et 153                                                                                    | identiques                                                                                                       | égal                                     |
| canonical / robots / hreflang | conformes                                                                                     | conformes                                                                                                        | égal                                     |
| Open Graph et Twitter         | carte 675                                                                                     | identique                                                                                                        | égal                                     |
| H1                            | 1                                                                                             | 1, même texte                                                                                                    | égal                                     |
| plan des titres               | 4 H2, 7 H3                                                                                    | 4 H2 (dont « Sommaire »), 0 saut                                                                                 | égal                                     |
| JSON-LD                       | `BreadcrumbList`, `ItemList` (26 ou 10 questions), `CollectionPage`, `ImageObject`, `FAQPage` | `CollectionPage`, `FAQPage` (26 ou 10, avec `dateModified`), `BreadcrumbList`                                    | PERDU : `ItemList`, `ImageObject`        |
| FAQ du JSON-LD                | réponses de 111 à 252 mots, visibles                                                          | réponses de 7 à 44 mots, identiques au `<p>` visible                                                             | dégradé : réponses réduites à une phrase |
| fil d'Ariane                  | Accueil, FAQ, Thématiques, thème                                                              | Accueil, FAQ, thème                                                                                              | égal (un niveau de moins, cohérent)      |
| liens internes                | 41 et 24 cibles                                                                               | 39 et 23 ; perdus : `/fr/a-propos`, `/fr/formations`, `/fr/tarifs`, `/fr/methodologie`, `/fr/faq/par-thematique` | dégradé léger                            |
| mots de `<main>`              | 4 634 / 535 et 2 294 / 394                                                                    | 1 102 / 611 et 590 / 349                                                                                         | PERDU : −76 % et −74 %                   |
| FAQ visibles                  | 26 et 10, réponses entières                                                                   | 26 et 10, première phrase seule                                                                                  | dégradé                                  |
| images                        | 1                                                                                             | 3 décoratives                                                                                                    | égal                                     |
| plans du site                 | `faq.xml`                                                                                     | `faq.xml`                                                                                                        | égal                                     |
| `llms.txt`                    | absent                                                                                        | absent                                                                                                           | égal                                     |

**Perdu ou dégradé** : les réponses entières (source : `resumeReponse`, `src/app/[locale]/faq/_v2027/donnees-2027.ts:78-82`) ; `ItemList` des questions ; `ImageObject` ; H2 « Ressources liées » et ses 3 liens (« À propos d'Axion-IA.com », « Nos formations IA », « Tarifs ») ; lien « Toutes les thématiques ».
**Gagné** : « En bref » (44 et 42 mots), sommaire ancré, date visible, `dateModified` sur `FAQPage` et `CollectionPage`.
**GEO** : réponse directe présente. Les réponses du `FAQPage` sont devenues trop courtes pour être citées seules (ex. 7 et 9 mots). Entités : `author` = fondateur par `@id`, `publisher` = organisation. Date présente. Aucune source externe, mais la page n'avance ni chiffre ni droit.
**Visuel avant le texte** : le repliable est déjà là. Y mettre la réponse entière (`texteReponse`) au lieu de la première phrase ne change rien à l'écran fermé et rend à la page ses 3 500 mots.

**Plan de correction**

1. `src/app/[locale]/faq/_v2027/CorpsThematique.tsx:117` · actuel : `<p>{resumeReponse(q)}</p>` · proposé : un `<p>` par paragraphe de `q.reponse`, lien « Lire la réponse » gardé · contenu retrouvé, +1 SEO, +1,5 GEO.
2. `src/app/[locale]/faq/_v2027/jsonld-2027.ts:61` · actuel : `answer: resumeReponse(q)` · proposé : `answer: texteReponse(q)` (même texte que le visible corrigé) · `FAQPage` de nouveau citable.
3. `src/app/[locale]/faq/_v2027/jsonld-2027.ts:51-59` · proposé : ajouter à `buildCollectionPageJsonLd` un `mainEntity` de type `ItemList` (une entrée par question, `url` = `/fr/faq/<id>`), comme le hub lignes 33-41 · `ItemList` retrouvé, +1 SEO.

---

#### `/fr/faq/<slug>` (fiches) · clé `faq-fiche` (allumée)

URL relevées : `geo-france`, `geo-metropoles`, `geo-tpe-rural`, `geo-distance-international`, `definition-axion-ia`, `les-3-modules-axion-ia`. 87 fiches dans le corpus, 87 lignes au plan `faq.xml`.

**Notes : SEO 6/10 · GEO 8/10.** Fiche plus lisible et balisée juste, mais deux tiers du texte et des liens sont partis, et les titles longs ne sont pas traités. Si l'on suit la norme N16 (le fondateur se cite par `@id`, sans nœud recopié), le retrait de `Person` n'est pas une perte : SEO 7/10.

| Élément                       | Ancienne                                                                                                                                             | 2027                                                                                                                                 | Verdict                                                   |
| ----------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------- |
| title                         | 64, 117, 82, 71, 27, 39 car.                                                                                                                         | 50, 63, 69, 50, 27, 45                                                                                                               | mieux, encore hors bornes sur 3 des 6                     |
| title, tout le corpus         | non mesuré                                                                                                                                           | calcul sur `contenu-faq-2027.ts` : 60 fiches sur 87 au-dessus de 60 car., 47 au-dessus de 65 ; champ `metaTitre` rempli 0 fois       | défaut existant, non corrigé                              |
| description                   | 148 à 156                                                                                                                                            | 146 à 157                                                                                                                            | égal                                                      |
| canonical / robots / hreflang | conformes                                                                                                                                            | conformes                                                                                                                            | égal                                                      |
| Open Graph et Twitter         | carte 675, flux RSS                                                                                                                                  | identique                                                                                                                            | égal                                                      |
| H1                            | 1 (la question)                                                                                                                                      | 1 (question raccourcie)                                                                                                              | égal                                                      |
| plan des titres               | 6 H2, 3 H3                                                                                                                                           | 5 ou 6 H2, 2 H3, 0 saut                                                                                                              | égal                                                      |
| JSON-LD                       | `BreadcrumbList`, `WebPage` (`mainEntity: Question`, `datePublished`, `author` = `/fr/equipe/manon#person`), `Person` (Williams Jullin, nœud entier) | `WebPage` (`breadcrumb`, `dateModified`, `author` = fondateur), `FAQPage` (1 question, texte identique au visible), `BreadcrumbList` | `Person` retiré ; `datePublished` PERDU ; `FAQPage` gagné |
| fil d'Ariane                  | Accueil, FAQ, question                                                                                                                               | Accueil, FAQ, thème, question                                                                                                        | mieux                                                     |
| liens internes                | 23 ou 24 cibles                                                                                                                                      | 10 à 12 ; 14 ou 15 perdues                                                                                                           | PERDU : plus de la moitié                                 |
| mots de `<main>`              | 829 à 878                                                                                                                                            | 265 à 365 (visibles 161 à 211)                                                                                                       | PERDU : −56 % à −68 %                                     |
| FAQ visibles                  | 1 réponse + 6 questions liées avec extrait                                                                                                           | 1 réponse + 3 questions liées sans extrait                                                                                           | dégradé                                                   |
| images                        | 1 (photo, alt)                                                                                                                                       | 3 décoratives                                                                                                                        | égal                                                      |
| plans du site                 | `faq.xml`                                                                                                                                            | `faq.xml`                                                                                                                            | égal                                                      |
| `llms.txt`                    | fiches listées dans `llms-full.txt` (`src/app/llms-full.txt/route.ts:150`)                                                                           | identique                                                                                                                            | égal                                                      |

**Perdu ou dégradé** : liens « À propos d'Axion-IA.com », « Nos formations IA », « Tarifs », « Flux RSS », « Par thématique », les 8 liens de thème (« Audit IA 9 questions », « Implémentation 18 questions »…), 3 des 6 questions liées ; H2 « Explorer la FAQ par thématique » et « Ressources liées » ; une des trois « confusions » (ex. `geo-france` : « Ce n'est pas un réseau d'agences ») ; faits chiffrés de `geo-france` : « 13 régions de France métropolitaine », « 5 DROM », « devis sous 48 h ouvrées », pays francophones ; mot « international » sorti du title et du H1 de `geo-france` et `geo-distance-international` (choix éditorial probable : « partout en France ») ; `datePublished`. Le title de `definition-axion-ia` fait 27 caractères dans les deux versions.
**Gagné** : `FAQPage` conforme au visible, fil d'Ariane à 4 niveaux, date visible, navigation question précédente / suivante, mention de transparence IA.
**GEO** : réponse directe en tête, marquée `data-en-bref` (35, 35, 24, 44, 37, 28 mots : `geo-tpe-rural` est sous 25). Une question, une réponse, visibles. Faits citables moins nombreux (chiffres retirés). Entités reliées par `@id`. Date visible = `dateModified` (19 décembre 2026). Sans JavaScript : complet.
**Visuel avant le texte** : remettre dans un repliable fermé « Tous les sujets de la FAQ » les 8 liens de thème, et porter « Pour aller plus loin » à 6 questions avec leur première phrase en légende : l'écran reste court, les liens et 150 mots reviennent.

**Plan de correction**

1. `src/app/[locale]/faq/_v2027/contenu-faq-2027.ts` (champ `metaTitre`, déclaré ligne 27, jamais rempli) · actuel : title = la question · proposé : un `metaTitre` de 45 car. au plus pour les 60 fiches trop longues ; exemples : `geo-metropoles` → « Intervention IA dans les métropoles » (50 avec la marque), `geo-tpe-rural` → « IA pour artisans, TPE et PME en zone rurale » (58), `definition-axion-ia` → « Qu’est-ce qu’Axion-IA.com ? Définition et offres » (48, marque déjà dedans) · +1 SEO.
2. `src/app/[locale]/faq/_v2027/CorpsFiche.tsx:34-37` · actuel : `.slice(0, 3)` questions liées · proposé : `.slice(0, 6)` avec `premierePhrase(q)` en légende · liens et mots retrouvés, +0,5 SEO.
3. `src/app/[locale]/faq/_v2027/CorpsFiche.tsx` (fin de page, avant `AppelFinal`) · proposé : `<details>` « Tous les sujets de la FAQ » avec les 8 liens de thème et le lien `/fr/faq/par-thematique` · +0,5 SEO.
4. `src/app/[locale]/faq/_v2027/contenu-faq-2027.ts:184` (`geo-tpe-rural`, 1er paragraphe) · actuel : « En bref » de 24 mots · proposé : couper la première phrase en deux pour que le bloc en prenne deux : « Oui, sans réserve. Artisans, commerçants, TPE, PME et ETI sont accompagnés partout en France, y compris en zone rurale et dans les petites villes. L’intervention a lieu dans vos locaux, ou à distance quand c’est plus simple. » (37 mots) · +0,5 GEO.
5. `src/app/[locale]/faq/_v2027/jsonld-2027.ts:71-80` · proposé : ajouter `datePublished` (valeur de l'ancienne page : `2026-08-12`) dans `extra` · date de publication retrouvée.
6. Décision à prendre par Will, pas par la page : `Person` recopié (ancienne) ou cité par `@id` (2027, conforme N16). Le graphe 2027 est valide tel quel.

---

#### `/fr/faq/ai-act-2026` · clé `ai-act` (allumée)

URL trouvée dans `src/app/[locale]/faq/[slug]/page.tsx:98-99` (`SLUG_AI_ACT_2027`). Non relevée en A et N ; la version 2027 a été rendue une fois dans l'index des liens (`L/`, statut 200). Ancienne version : non vérifiée (gabarit de fiche FAQ ancien, non rendu pour cette URL).

**Notes : SEO 9/10 · GEO 9,5/10.** Page solide, sourcée, datée ; deux dates différentes dans le même graphe.

| Élément            | Ancienne                                     | 2027 (HTML de `L/`)                                                                                  | Verdict              |
| ------------------ | -------------------------------------------- | ---------------------------------------------------------------------------------------------------- | -------------------- |
| title              | non vérifié                                  | « AI Act : obligations des entreprises, dates · Axion-IA.com » (58)                                  | conforme             |
| description        | non vérifié                                  | 140 car.                                                                                             | conforme             |
| canonical / robots | non vérifié                                  | soi / index, follow                                                                                  | conforme             |
| H1                 | non vérifié                                  | 1 : « AI Act : quelles obligations pour une entreprise ? »                                           | conforme             |
| plan des titres    | non vérifié                                  | 8 H2                                                                                                 | conforme             |
| JSON-LD            | non vérifié                                  | `WebPage` (`about: Legislation`), `FAQPage` (6), `BreadcrumbList`                                    | conforme             |
| dates              | non vérifié                                  | visible « 16 décembre 2026 » ; `FAQPage.dateModified` 2026-12-16 ; `WebPage.dateModified` 2026-12-19 | dégradé : deux dates |
| mots de `<main>`   | non vérifié                                  | 919                                                                                                  | conforme             |
| sources            | non vérifié                                  | lien EUR-Lex `eli/reg/2024/1689/oj`                                                                  | conforme             |
| plans du site      | `faq.xml`                                    | `faq.xml` (ligne 16 du rendu)                                                                        | égal                 |
| `llms.txt`         | ligne « Former vos équipes à l’IA (AI Act) » | identique                                                                                            | égal                 |

**Perdu ou dégradé** : comparaison A/N non vérifiée (URL hors relevé).
**Gagné** : frise de dates, `Legislation` nommée, 6 questions visibles.
**GEO** : « En bref » présent (`data-en-bref`), 6 questions-réponses, source officielle liée, date visible, auteur = organisation.
**Visuel avant le texte** : la frise et les cartes d'articles portent déjà le fond ; garder le détail juridique dans les repliables existants.

**Plan de correction**

1. `src/app/[locale]/faq/_v2027/jsonld-2027.ts:97` · actuel : `dateModified: DATE_MAJ_ISO` (2026-12-19) · proposé : `dateModified: AI_ACT.majIso` (2026-12-16, la date visible) · une seule date, +0,5 SEO.

---

#### `/fr/centre-aide` · clé `aide` (allumée)

**Notes : SEO 10/10 · GEO 8,5/10.** Rien de perdu ; il manque une date visible et une ligne dans `llms.txt`.

| Élément                       | Ancienne                                                         | 2027                                                | Verdict                |
| ----------------------------- | ---------------------------------------------------------------- | --------------------------------------------------- | ---------------------- |
| title                         | « Centre d’aide : audit, formation, projet · Axion-IA.com » (55) | identique                                           | égal                   |
| description                   | 148                                                              | identique                                           | égal                   |
| canonical / robots / hreflang | conformes                                                        | conformes                                           | égal                   |
| Open Graph et Twitter         | carte 675                                                        | identique                                           | égal                   |
| H1                            | 1                                                                | 1                                                   | égal                   |
| plan des titres               | 1 H2, 6 H3, saut H1 → H3                                         | 4 H2, 0 saut                                        | mieux                  |
| JSON-LD                       | `BreadcrumbList`, `ItemList` (6), `WebPage`                      | `CollectionPage`, `ItemList` (6), `BreadcrumbList`  | mieux                  |
| fil d'Ariane                  | visible + JSON-LD                                                | identique                                           | égal                   |
| liens internes                | 14                                                               | 18 (FAQ, Journée IA, CGV, mentions légales en plus) | mieux                  |
| mots de `<main>`              | 343                                                              | 290                                                 | égal (−15 %)           |
| FAQ visibles                  | 6 questions en cartes                                            | 6 questions en cartes                               | égal                   |
| images                        | 1 photo                                                          | 2 décoratives                                       | égal                   |
| plans du site                 | `pages.xml`                                                      | `pages.xml` (ligne 56)                              | égal                   |
| `llms.txt`                    | absent                                                           | absent                                              | dégradé des deux côtés |

**Perdu ou dégradé** : rien de mesurable.
**Gagné** : saut de titre corrigé, `CollectionPage`, « En bref » de 39 mots.
**GEO** : réponse directe présente. Pas de date visible alors que `dateModified` vaut 2026-11-11. Centre d'aide absent de `llms.txt` et de `llms-full.txt` (0 occurrence de « centre-aide »), alors que la FAQ y est.
**Visuel avant le texte** : une ligne « Mis à jour le … » sous le « En bref » suffit ; le reste est déjà en cartes.

**Plan de correction**

1. `src/app/[locale]/centre-aide/_v2027/CorpsAide.tsx` (en-tête du hub) · proposé : `<time dateTime={MAJ_AIDE.iso}>{MAJ_AIDE.lisible}</time>` comme sur l'article (ligne 444) · +1 GEO.
2. `src/app/_llms/llms-txt-court.ts:130` · proposé, ligne suivante : « - [Centre d’aide](${SITE_URL}/fr/centre-aide): préparer une intervention, périmètre d’un audit IA, facturation et TVA, sécurité des données, suite après la mise en service. » · +0,5 GEO.

---

#### `/fr/centre-aide/categorie/<slug>` · clé `aide` (allumée)

URL relevées : les 6 catégories.

**Notes : SEO 8,5/10 · GEO 7/10.** Pages très minces, avec une description de gabarit trop courte : défaut ancien, repris tel quel.

| Élément                       | Ancienne                                                              | 2027                    | Verdict                                                              |
| ----------------------------- | --------------------------------------------------------------------- | ----------------------- | -------------------------------------------------------------------- |
| title                         | « <Catégorie> · Aide Axion-IA.com », 29 à 42 car.                     | identique               | égal ; « Livraison · Aide Axion-IA.com » = 29                        |
| description                   | « Articles d'aide Axion-IA.com dans la catégorie <X>. », 57 à 70 car. | identique               | dégradé des deux côtés : courte, gabarit (ressemblance moyenne 0,57) |
| canonical / robots / hreflang | conformes                                                             | conformes               | égal                                                                 |
| H1                            | « Catégorie <X> »                                                     | « <X> »                 | égal                                                                 |
| plan des titres               | saut H1 → H3                                                          | 3 H2, 0 saut            | mieux                                                                |
| JSON-LD                       | `BreadcrumbList`, `CollectionPage`, `ItemList` (1)                    | identique               | égal                                                                 |
| fil d'Ariane                  | 3 niveaux                                                             | 3 niveaux               | égal                                                                 |
| liens internes                | 4                                                                     | 9 (les 5 autres thèmes) | mieux                                                                |
| mots de `<main>`              | 59 à 81                                                               | 73 à 96                 | égal, mince                                                          |
| images                        | 0                                                                     | 2 décoratives           | égal                                                                 |
| plans du site                 | `help.xml` (6 lignes)                                                 | identique               | égal                                                                 |
| `llms.txt`                    | absent                                                                | absent                  | égal                                                                 |

**Perdu ou dégradé** : rien de perdu. Incohérence de nom en 2027 : title et H1 « Implémentation IA », lien et carte « Mise en place de l’IA » (`structure-2027.ts:166`).
**Gagné** : maillage entre thèmes, saut de titre corrigé.
**GEO** : « En bref » trop court (9 à 16 mots). Aucune date. Un seul article par thème : peu de faits propres à la page.
**Visuel avant le texte** : porter le « En bref » à 30 mots en reprenant l'extrait de l'article du thème ; aucune place de plus à l'écran.

**Plan de correction**

1. `src/app/[locale]/centre-aide/_v2027/meta-2027.ts:27` · actuel : « Articles d'aide Axion-IA.com dans la catégorie ${nom}. » · proposé : une description écrite par thème, dans une table : avant l'intervention → « Avant une intervention d’Axion-IA.com : les tâches à cibler, les personnes à réunir, les documents à rassembler. Les réponses du centre d’aide. » (143) ; audit → « Comprendre un audit IA d’Axion-IA.com : ce qu’il couvre, les gains chiffrés et classés, le plan par priorité. Les réponses du centre d’aide. » (140) ; mise en place → « Mise en place de l’IA avec Axion-IA.com : les quatre phases, du cadrage à la mise en service, et ce qui se passe entre deux. Centre d’aide. » (139) ; facturation → « Facturation et TVA chez Axion-IA.com : devis écrit, acompte, paiement par virement, TVA selon votre pays. Les réponses du centre d’aide. » (136) ; sécurité → « Sécurité et données chez Axion-IA.com : hébergement dans l’Union européenne, RGPD, aucun partage sans votre accord. Les réponses du centre d’aide. » (146) ; livraison → « Après la mise en service : ce que vous recevez (code, documentation) et la maintenance optionnelle, sur devis. Les réponses du centre d’aide. » (141) · +1 SEO.
2. `src/app/[locale]/centre-aide/_v2027/meta-2027.ts:26` · actuel : `${nom} · Aide Axion-IA.com` · proposé : `${nom} : centre d’aide · Axion-IA.com` (ex. 51 car.) · title au-dessus de 30, +0,5 SEO.
3. `src/app/[locale]/centre-aide/categorie/[slug]/page.tsx:42` · passer à `metaCategorieAide` le nom 2027 du thème (« Mise en place de l’IA ») au lieu de `label` · un seul nom par thème.

---

#### `/fr/centre-aide/<slug>` (articles) · clé `aide-article` (allumée)

URL relevées : les 6 articles.

**Notes : SEO 7,5/10 · GEO 9/10.** Contenu mieux structuré et plus long, mais titles et descriptions restent hors bornes, comme avant.

| Élément                       | Ancienne                                                                  | 2027                                                        | Verdict                                                 |
| ----------------------------- | ------------------------------------------------------------------------- | ----------------------------------------------------------- | ------------------------------------------------------- |
| title                         | 57 à 74 car.                                                              | 58, 63, 64, 65, 70, 73                                      | dégradé des deux côtés : 5 sur 6 au-dessus de 60        |
| description                   | 50 à 154                                                                  | 51, 63, 87, 110, 134, 158                                   | dégradé des deux côtés : 3 sous 100                     |
| canonical / robots / hreflang | conformes                                                                 | conformes                                                   | égal                                                    |
| Open Graph                    | `article`, carte 675                                                      | identique                                                   | égal                                                    |
| H1                            | 1                                                                         | 1                                                           | égal                                                    |
| plan des titres               | 1 H2                                                                      | 3 ou 4 H2                                                   | mieux                                                   |
| JSON-LD                       | `BreadcrumbList`, `Article`, `WebPage` (`mainEntity: Question`), `Person` | identique                                                   | égal                                                    |
| dates                         | `dateModified` 2026-06-08, pas de date visible                            | visible « 19 déc. 2026 », `Article.dateModified` 2026-06-08 | dégradé : visible et JSON-LD ne disent pas la même date |
| fil d'Ariane                  | 3 niveaux                                                                 | 4 niveaux (thème ajouté)                                    | mieux                                                   |
| liens internes                | 8                                                                         | 10 (thème, auteur)                                          | mieux                                                   |
| mots de `<main>`              | 186 à 244                                                                 | 279 à 320                                                   | mieux                                                   |
| images                        | 0                                                                         | 2 décoratives                                               | égal                                                    |
| plans du site                 | `help.xml` (6 lignes)                                                     | identique                                                   | égal                                                    |
| `llms.txt`                    | absent                                                                    | absent                                                      | dégradé des deux côtés                                  |

**Perdu ou dégradé** : rien de perdu. `speakable` de l'`Article` : 6 sélecteurs sur 8 absents du HTML (`.faq-answer`, `[data-aeo="answer"]`, `[data-aeo="key-point"]`…).
**Gagné** : blocs titrés, « En bref », date et auteur visibles, mention de transparence IA.
**GEO** : « En bref » présent mais court sur 4 articles (19, 22, 25, 26, 29, 30 mots). Une question, une réponse. Faits citables (TVA 20 %, art. 196 de la directive 2006/112/CE, Hetzner à Francfort). Auteur relié par `@id`.
**Visuel avant le texte** : les cartes à pictogramme portent déjà le contenu ; ne rien ajouter, seulement allonger le « En bref » de 8 à 10 mots.

**Plan de correction**

1. `src/app/[locale]/centre-aide/_v2027/meta-2027.ts:36` · actuel : `${a.titre} · Aide Axion-IA.com` · proposé : un `titreMeta` par article dans `structure-2027.ts` : « Préparer une intervention IA » (43 avec la marque), « Périmètre d’un audit IA : ce qu’il couvre » (56), « Mise en place de l’IA : les 4 phases » (51), « Facturation et TVA : comment ça marche » (53), « Sécurité de vos données : nos protections » (56), « Après la mise en service : la suite » (50) · +1 SEO.
2. `src/app/[locale]/centre-aide/_v2027/meta-2027.ts:37` · actuel : `truncateMetaDescription(a.extrait)` · proposé : un `descriptionMeta` par article (l'extrait visible reste court) : phases → « Mise en place de l’IA en 4 phases avec Axion-IA.com : cadrage, premier essai, tests, mise en service. Ce qui se passe à chaque étape, et votre rôle. » (148) ; facturation → « Facturation chez Axion-IA.com : devis écrit, acompte, paiement par virement. TVA française à 20 %, autoliquidation pour un professionnel de l’UE. » (145) ; sécurité → « Vos données chez Axion-IA.com : hébergement dans l’Union européenne (Hetzner, Francfort), RGPD, aucun partage avec des tiers sans votre accord. » (143) ; livraison → « Après la mise en service, vous recevez le code et la documentation. La maintenance est optionnelle, sur devis : ce que prévoit Axion-IA.com. » (140) ; préparer → « Préparer une intervention IA d’Axion-IA.com : 3 à 5 tâches à cibler, les participants à réunir, les documents à rassembler, la journée à réserver. » (146) · +1 SEO.
3. `src/app/[locale]/centre-aide/_v2027/CorpsAide.tsx:400` · actuel : `updatedAt: SITE_EDITORIAL_DATE` · proposé : `updatedAt: MAJ_AIDE.iso` (la date affichée ligne 444) · une seule date, +0,5 SEO.

---

#### `/fr/glossaire` · clé `glossaire` (allumée)

**Notes : SEO 9,5/10 · GEO 10/10.** La meilleure bascule de la famille : rien de perdu, le texte complet est dans les repliables.

| Élément                       | Ancienne                                                                  | 2027                                                 | Verdict                          |
| ----------------------------- | ------------------------------------------------------------------------- | ---------------------------------------------------- | -------------------------------- |
| title                         | « Glossaire de l’IA en entreprise : 105 termes · Axion-IA.com » (59)      | identique                                            | égal                             |
| description                   | 150                                                                       | identique                                            | égal                             |
| canonical / robots / hreflang | conformes                                                                 | conformes                                            | égal                             |
| H1                            | « Glossaire de l’IA en entreprise : le vocabulaire, expliqué simplement » | « Glossaire de l’IA en entreprise »                  | mieux (plus court)               |
| plan des titres               | 10 H2 (familles)                                                          | 6 H2, 16 H3 ; les 10 familles sont des `<summary>`   | égal                             |
| JSON-LD                       | `BreadcrumbList`, `DefinedTermSet`                                        | `CollectionPage`, `DefinedTermSet`, `BreadcrumbList` | mieux                            |
| fil d'Ariane                  | visible + JSON-LD                                                         | identique                                            | égal                             |
| liens internes                | 108                                                                       | 112, aucune perte                                    | mieux                            |
| mots de `<main>`              | 4 141 / 4 141                                                             | 4 556 / 570                                          | mieux : tout gardé, écran allégé |
| images                        | 0                                                                         | 3 décoratives                                        | égal                             |
| plans du site                 | `glossaire.xml` (106 lignes)                                              | identique                                            | égal                             |
| `llms.txt`                    | ligne « Glossaire », 105 termes                                           | identique                                            | égal                             |

**Perdu ou dégradé** : rien, sauf le `?depuis=`.
**Gagné** : `CollectionPage`, « En bref » de 37 mots, 6 mots d'entrée, liens vers FAQ et formations.
**GEO** : réponse directe, 105 définitions en phrases autonomes dans le HTML, date visible « 18 novembre 2026 » = `dateModified`, ligne juste dans `llms.txt`.
**Visuel avant le texte** : c'est le modèle à suivre pour la FAQ : repliables natifs par famille, texte entier dedans.

---

#### `/fr/glossaire/<slug>` (fiches) · clé `glossaire-fiche` (allumée)

URL relevées : `intelligence-artificielle`, `machine-learning`, `deep-learning`, `rag`.

**Notes : SEO 8,5/10 · GEO 9/10.** Fiche meilleure sur tout, sauf la meta description, devenue un gabarit.

| Élément                                                        | Ancienne                                                    | 2027                                                                                                                                    | Verdict         |
| -------------------------------------------------------------- | ----------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- | --------------- |
| title                                                          | 56 à 60 car.                                                | identique                                                                                                                               | égal            |
| description                                                    | début de la définition, unique, finie par « … » (147 à 151) | « X : définition simple, exemple en entreprise et limites à connaître. Le glossaire de l’IA en entreprise d’Axion-IA.com. » (121 à 143) | PERDU : gabarit |
| ressemblance des descriptions (4 fiches, Jaccard sur les mots) | moyenne 0,14, max 0,26                                      | moyenne 0,83, min 0,79, max 0,89                                                                                                        | dégradé net     |
| canonical / robots / hreflang                                  | conformes                                                   | conformes                                                                                                                               | égal            |
| H1                                                             | « X · définition »                                          | « X : définition simple »                                                                                                               | mieux           |
| plan des titres                                                | 0 H2                                                        | 8 H2                                                                                                                                    | mieux           |
| JSON-LD                                                        | `BreadcrumbList`, `DefinedTerm`                             | `WebPage` (`dateModified`), `DefinedTerm`, `BreadcrumbList`                                                                             | mieux           |
| fil d'Ariane                                                   | 3 niveaux                                                   | identique                                                                                                                               | égal            |
| liens internes                                                 | 8 ou 9                                                      | 11 ou 12, aucune perte                                                                                                                  | mieux           |
| mots de `<main>`                                               | 340 à 406                                                   | 414 à 499                                                                                                                               | mieux           |
| FAQ visibles                                                   | 0                                                           | 0                                                                                                                                       | égal            |
| plans du site                                                  | `glossaire.xml`                                             | identique                                                                                                                               | égal            |
| `llms.txt`                                                     | termes listés dans `llms-full.txt` avec leur définition     | identique                                                                                                                               | égal            |

**Perdu ou dégradé** : la description unique. Mesure sur tout le glossaire, en rejouant la fonction `descriptionFiche2027` hors dépôt (résultat identique aux 4 pages relevées) : 40 fiches sur 105 tombent dans la forme de repli ; entre ces 40, ressemblance moyenne 0,76 et 119 paires sur 780 au-dessus de 0,8 (seuil d'alerte de la norme N3). Les 65 autres gardent un début de définition.
**Gagné** : H2 « Comment ça marche », « Un exemple en entreprise », « Erreur fréquente ou limite », `WebPage` daté.
**GEO** : la définition est le « En bref » (29 à 42 mots), en phrase autonome. Date visible. Pas de question-réponse visible. `WebPage.@id` = l'URL nue, sans `#webpage` (à aligner, sans gravité).
**Visuel avant le texte** : garder les trois temps en cartes ; ajouter une seule question visible en fin de fiche (« Quelle différence avec <terme lié> ? »), en repliable.

**Plan de correction**

1. `src/content/contenu-2027/glossaire-ressources.ts:49` · actuel : `METAS_FICHES_2027 = {}` · proposé : y écrire à la main la description des 40 fiches en repli, sur le gabarit « <Le terme> : <la définition en une proposition>. Définition simple, exemple en entreprise, limites. » ; valeurs pour les 4 relevées : `intelligence-artificielle` → « L’intelligence artificielle (IA) : des techniques qui font lire, prévoir ou rédiger un logiciel. Définition simple, exemple en entreprise, limites. » (147) ; `machine-learning` → « L’apprentissage automatique (machine learning) : un programme apprend à partir d’exemples plutôt que de règles écrites. Exemple en entreprise, limites. » (151) ; `deep-learning` → « L’apprentissage profond (deep learning) : des réseaux de neurones à nombreuses couches qui apprennent sur textes, images ou sons. Exemple et limites. » (149) ; `rag` → « Le RAG retrouve les passages utiles dans vos documents, puis les donne à un modèle de langage pour répondre. Définition, exemple en entreprise, limites. » (152) · +1 SEO.
2. `src/app/[locale]/glossaire/[slug]/_v2027/meta-2027.ts:23-34` · garder `repli` comme dernier secours, et ajouter un test qui échoue si plus de 5 fiches indexables y tombent.
3. `src/app/[locale]/glossaire/[slug]/_v2027/jsonld-2027.ts:14` · actuel : `id: urlTerme` · proposé : `id: \`${urlTerme}#webpage\``(et`subjectOf` ligne 37 de même).

---

#### `/fr/guide-ia` · clé `guide-ia` (allumée)

**Notes : SEO 9,5/10 · GEO 10/10.** Bascule propre ; le H1 double de l'ancienne page est corrigé.

| Élément                       | Ancienne                                                                                                | 2027                                               | Verdict      |
| ----------------------------- | ------------------------------------------------------------------------------------------------------- | -------------------------------------------------- | ------------ |
| title                         | « Guide IA gratuit : décider avant de déployer · Axion-IA.com » (59)                                    | identique                                          | égal         |
| description                   | 153                                                                                                     | identique                                          | égal         |
| canonical / robots / hreflang | conformes                                                                                               | conformes                                          | égal         |
| Open Graph                    | image `/api/og/images/guide-ia`                                                                         | identique                                          | égal         |
| H1                            | « Guide IA entreprise · 40 pagesGuide IA entreprise40 pages » (texte doublé)                            | « Guide IA entreprise : où l’IA vous fait gagner » | mieux        |
| plan des titres               | 9 H2                                                                                                    | 8 H2, 10 H3                                        | égal         |
| JSON-LD                       | `WebPage`, `CreativeWork` (offre gratuite, 40 pages), `FAQPage` (6), `ImageObject` ×5, `BreadcrumbList` | identique, `FAQPage.dateModified` en plus          | égal         |
| FAQ du JSON-LD                | 6, identiques au visible                                                                                | 6, identiques                                      | égal         |
| liens internes                | 4                                                                                                       | 8, aucune perte                                    | mieux        |
| mots de `<main>`              | 1 548 / 1 126                                                                                           | 1 263 / 688                                        | égal (−18 %) |
| images                        | 6                                                                                                       | 8, alt et dimensions présents                      | égal         |
| sources                       | EUR-Lex, INSEE                                                                                          | identiques                                         | égal         |
| plans du site                 | `pages.xml`                                                                                             | `pages.xml` (ligne 61)                             | égal         |
| `llms.txt`                    | ligne « Guide IA entreprise 2026 »                                                                      | identique (`llms-txt-court.ts:132`)                | égal         |

**Perdu ou dégradé** : H2 « Ce qui se passe ensuite » ; rien d'autre.
**Gagné** : H1 propre, « En bref » de 35 mots, date visible (« 16 décembre 2026. Guide : édition de septembre 2026. »), liens vers `/fr/roi`, `/fr/faq/ai-act-2026`, `/fr/a-propos`.
**GEO** : réponse directe, 6 questions-réponses, faits citables (PDF gratuit, 40 pages, 13 outils), sources officielles, date double (page et édition).
**Visuel avant le texte** : déjà fait (sommaire et outils en repliables).

---

#### `/fr/guides` · clé `guides` (allumée, noindex)

**Notes : SEO 9,5/10 · GEO 9/10.** Le noindex est voulu et juste dans le relevé.

Pourquoi noindex : `src/app/[locale]/guides/page.tsx:66-67` et `:83` posent `noindex, follow` tant que `hubGuidesEstIndexable()` ne trouve aucun guide publié ; « se rétablit seul ensuite ». Avec la base factice il y a 0 guide, donc noindex dans les deux états. L'état en production est non vérifié (site non joignable). La page est absente de `pages.xml`, ce qui est cohérent.

| Élément          | Ancienne                                                 | 2027                                                                                              | Verdict      |
| ---------------- | -------------------------------------------------------- | ------------------------------------------------------------------------------------------------- | ------------ |
| title            | « Guides IA opérationnelle · piliers Axion-IA.com » (47) | « Guides IA pour dirigeants : les piliers · Axion-IA.com » (54)                                   | mieux        |
| description      | 125                                                      | 135                                                                                               | égal         |
| robots           | noindex, follow                                          | noindex, follow                                                                                   | égal         |
| H1               | 1                                                        | 1                                                                                                 | égal         |
| JSON-LD          | `CollectionPage`, `BreadcrumbList`                       | `CollectionPage`, `FAQPage` (4, identiques au visible), `BreadcrumbList`                          | mieux        |
| liens internes   | 4                                                        | 6 ; perdus : `/fr/comparaisons` (« Comparaisons IA »), `/fr/formations` (« Voir nos formations ») | égal         |
| mots de `<main>` | 92                                                       | 249 / 166                                                                                         | mieux        |
| plans du site    | absente                                                  | absente                                                                                           | égal (juste) |

**Perdu ou dégradé** : deux liens ; pas de date visible.
**Gagné** : « En bref » (26 mots), 4 questions visibles.
**GEO** : correct pour une liste vide. À revoir quand un guide sera publié (date visible à ajouter).
**Visuel avant le texte** : liste de cartes, une légende d'une ligne par guide.

---

#### `/fr/guides/<slug>` · clé `guide` (allumée) · code seulement

**Notes : non notée (aucun rendu, base factice).** Par le code, la version 2027 garde les mêmes métadonnées et les mêmes fabriques.

Constats de code : `generateMetadata` est commun aux deux versions (`src/app/[locale]/guides/[slug]/page.tsx:83-105` : title `titreGuideAvecLibelle`, description = extrait, robots selon `indexationTier`). JSON-LD : `buildArticleJsonLd` ou `buildHowToJsonLd` dans les deux versions (`page.tsx:151-171`, `_v2027/Corps.tsx:69-89`) : le `HowTo` existant est gardé, aucun ajout. 2027 : `FilAriane`, H1 `#hero-heading`, `data-en-bref` (`Corps.tsx:191-193`), dates publiée et modifiée en `<time>` (`:206`, `:213`). `?depuis=guide` (`Corps.tsx:454`, `:458`). Non vérifié : longueurs réelles, liens, mots.

---

#### `/fr/connaissances` (+ `/<slug>`, code seulement) · clé `connaissances` (éteinte)

**Notes : SEO 9/10 · GEO 9/10.** Prête à allumer, à deux détails près.

| Élément                       | Ancienne                                                                         | 2027                                                            | Verdict       |
| ----------------------------- | -------------------------------------------------------------------------------- | --------------------------------------------------------------- | ------------- |
| title                         | « Base de connaissances IA pour les décideurs · Axion-IA.com » (58)              | « Base de connaissances IA pour décideurs · Axion-IA.com » (54) | égal          |
| description                   | 147                                                                              | 142                                                             | égal          |
| canonical / robots / hreflang | conformes                                                                        | conformes                                                       | égal          |
| H1                            | 1                                                                                | 1                                                               | égal          |
| JSON-LD                       | `CollectionPage`, `ItemList` (0 fiche), `BreadcrumbList`                         | les mêmes + `FAQPage` (4, identiques au visible)                | mieux         |
| liens internes                | 3                                                                                | 4 ; perdu : `/fr/recherche` (« Rechercher dans la base »)       | dégradé léger |
| mots de `<main>`              | 98                                                                               | 280 / 150                                                       | mieux         |
| plans du site                 | `pages.xml` (ligne 53)                                                           | identique                                                       | égal          |
| `llms.txt`                    | ligne « Base de connaissances : fiches sourcées » + plan `sitemap-knowledge.xml` | identique                                                       | égal          |

**Perdu ou dégradé** : lien vers la recherche ; title des pages 2 et suivantes écrit avec un tiret long (`src/app/[locale]/connaissances/_v2027/meta-2027.ts:13`) ; pas de date visible.
**Gagné** : « En bref » (33 mots), 4 questions visibles.
**GEO** : la liste est vide dans le relevé (base factice) : fiches, sources et dates non vérifiées. Fiche (`[slug]`), par le code : mêmes métadonnées (`page.tsx:89-107`), `Article` + `Person` gardés (`_v2027/CorpsFiche.tsx:57-77`), `data-en-bref`, sources extraites et affichées (`:40`, `:150-156`), dates en `<time>` (`:119`, `:127`).
**Visuel avant le texte** : cartes de fiche avec la source en légende ; rien à replier.

**Plan de correction** (avant allumage)

1. `src/app/[locale]/connaissances/_v2027/meta-2027.ts:13` · actuel : « Base de connaissances IA — page N · Axion-IA.com » · proposé : « Base de connaissances IA, page N · Axion-IA.com » (47 pour N = 2).
2. `src/app/[locale]/connaissances/_v2027/CorpsListe.tsx` · remettre le lien « Rechercher dans la base » vers `/fr/recherche`.

---

#### `/fr/ressources` · clé `ressources` (allumée)

**Notes : SEO 9,5/10 · GEO 8,5/10.** Gain net : l'ancienne page avait 2 liens et 101 mots.

| Élément                       | Ancienne                                                        | 2027                                                                                            | Verdict                              |
| ----------------------------- | --------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- | ------------------------------------ |
| title                         | « Ressources IA gratuites pour dirigeants · Axion-IA.com » (54) | « Ressources IA en libre accès pour dirigeants · Axion-IA.com » (59)                            | dégradé léger : « gratuites » retiré |
| description                   | 152                                                             | 148                                                                                             | égal                                 |
| canonical / robots / hreflang | conformes                                                       | conformes                                                                                       | égal                                 |
| H1                            | « Ressources IA gratuites pour les dirigeants »                 | « Ressources IA pour décider plus vite »                                                        | égal (« Ressources IA » gardé)       |
| plan des titres               | 0 H2                                                            | 5 H2                                                                                            | mieux                                |
| JSON-LD                       | `BreadcrumbList` seul                                           | `CollectionPage` (`dateModified` 2026-08-19), `BreadcrumbList`                                  | mieux                                |
| liens internes                | 2                                                               | 17 (blog, FAQ, glossaire, guide, comparatifs, observatoire, presse, simulateur, secteurs, flux) | mieux                                |
| mots de `<main>`              | 101                                                             | 241                                                                                             | mieux                                |
| plans du site                 | `pages.xml` (ligne 65)                                          | identique                                                                                       | égal                                 |
| `llms.txt`                    | absent                                                          | absent                                                                                          | égal                                 |

**Perdu ou dégradé** : le mot « gratuites » du title et du H1 (mot autorisé par Will, et recherché) ; pas de date visible.
**Gagné** : vrai hub, `CollectionPage`, « En bref » de 38 mots.
**GEO** : réponse directe présente ; pas de question visible ; pas de date visible ; page absente de `llms.txt` (sa section « Ressources de référence » liste ses pages filles, pas le hub).
**Visuel avant le texte** : cartes à pictogramme, une phrase par ressource ; ajouter la date sous le « En bref ».

**Plan de correction**

1. `src/app/[locale]/ressources/_v2027/contenu-2027.ts:6` · actuel : « Ressources IA en libre accès pour dirigeants · Axion-IA.com » · proposé : « Ressources IA gratuites pour dirigeants · Axion-IA.com » (54, title de l'ancienne page).
2. `src/app/[locale]/ressources/_v2027/Corps.tsx` (sous le « En bref ») · ajouter « Mis à jour le … » en `<time>` · +1 GEO.

---

#### `/fr/ressources/barometre-ia-tpe-pme-2027` · clé `barometre` (éteinte)

**Notes : SEO 9,5/10 · GEO 8,5/10.** Prête à allumer : tout est gardé, la page gagne un résumé et une date.

| Élément                       | Ancienne                                                               | 2027                                                            | Verdict                |
| ----------------------------- | ---------------------------------------------------------------------- | --------------------------------------------------------------- | ---------------------- |
| title                         | « Baromètre IA TPE et PME : les chiffres de 2026 · Axion-IA.com » (61) | « Baromètre IA TPE et PME : chiffres 2026 · Axion-IA.com » (54) | mieux                  |
| description                   | 155                                                                    | identique                                                       | égal                   |
| canonical / robots / hreflang | conformes                                                              | conformes                                                       | égal                   |
| Open Graph                    | `article`                                                              | identique                                                       | égal                   |
| H1                            | « Baromètre : l’IA dans les TPE et PMEfrançaises » (espace manquant)   | « Baromètre : l’IA dans les TPE et PME françaises »             | mieux                  |
| plan des titres               | 8 H2                                                                   | 9 H2, 7 H3 ; mêmes sujets, titres raccourcis                    | égal                   |
| JSON-LD                       | `Article`, `Dataset`, `BreadcrumbList`                                 | identique                                                       | égal                   |
| liens internes                | 2                                                                      | 8 (glossaire, FAQ, Journée IA)                                  | mieux                  |
| mots de `<main>`              | 2 065                                                                  | 2 356 / 1 762                                                   | mieux                  |
| tableaux                      | 7                                                                      | 7                                                               | égal                   |
| sources                       | Eurostat, France Num (2 liens)                                         | identiques                                                      | égal                   |
| plans du site                 | `pages.xml` (ligne 66)                                                 | identique                                                       | égal                   |
| `llms.txt`                    | absent                                                                 | absent                                                          | dégradé des deux côtés |

**Perdu ou dégradé** : rien. `speakable` de l'`Article` : 4 sélecteurs sur 6 absents du HTML 2027 (`[data-speakable]`, `[data-answer]`, `[data-aeo="answer"]`, `[data-faq-a]`).
**Gagné** : « En bref » chiffré (53 mots : au-dessus de la cible 30-45, dans la tolérance), date visible avec date de consultation des données.
**GEO** : faits citables et sourcés (40 % en 2026 contre 13 % en 2024, 9 655 entreprises, Baromètre France Num 2026). Pas de question-réponse visible. Page de données absente de `llms.txt` et de `llms-full.txt` (0 occurrence de « barometre »), alors que l'Observatoire y est.
**Visuel avant le texte** : chiffres en tuiles, tableaux longs en repliables (déjà fait pour les freins) ; ajouter 3 questions en repliable sous « Sources et limites ».

**Plan de correction** (avant allumage)

1. `src/app/_llms/reference.ts:297` (à côté de la ligne de l'Observatoire) · proposé : « - [Baromètre : l’IA dans les TPE et PME françaises](${siteUrl}/fr/ressources/barometre-ia-tpe-pme-2027): chiffres publics sourcés (Baromètre France Num 2026, Eurostat), par taille et par secteur. » · +0,5 GEO.
2. `src/app/[locale]/ressources/barometre-ia-tpe-pme-2027/_v2027/Corps.tsx` · ajouter 3 questions visibles en `<details>` (ex. « Combien de TPE et PME utilisent l’IA en France ? ») et le `FAQPage` identique · +1 GEO.

---

#### `/fr/questionnaire-barometre-ia-2027` · clé `questionnaire-barometre` (éteinte, noindex)

**Notes : SEO 10/10 · GEO sans objet.** Page technique conforme.

| Élément              | Ancienne                                                                        | 2027                                                       | Verdict      |
| -------------------- | ------------------------------------------------------------------------------- | ---------------------------------------------------------- | ------------ |
| title                | « Questionnaire : l'IA dans les TPE et PME (Baromètre 2027) » (57, sans marque) | « Questionnaire du Baromètre IA 2027 · Axion-IA.com » (49) | mieux        |
| robots               | noindex, nofollow                                                               | noindex, nofollow (`_v2027/meta-2027.ts:10`)               | égal         |
| canonical / hreflang | aucun                                                                           | aucun                                                      | égal         |
| H1                   | 1                                                                               | 1                                                          | égal         |
| JSON-LD de contenu   | aucun                                                                           | aucun                                                      | égal         |
| fil d'Ariane         | absent                                                                          | visible, sans JSON-LD                                      | égal         |
| mots de `<main>`     | 768                                                                             | 818 / 529 (mention RGPD en repliable)                      | égal         |
| plans du site        | absente                                                                         | absente                                                    | égal (juste) |

**Perdu ou dégradé** : rien. **Gagné** : marque dans le title, mention RGPD repliée. **Visuel avant le texte** : sans objet.

---

#### `/fr/observatoire-ia` · clé `observatoire` (éteinte)

**Notes : SEO 7,5/10 · GEO 9,5/10.** Bon contenu, mais description de 88 caractères et deux liens vers une redirection : à corriger avant d'allumer.

| Élément                       | Ancienne                                                                            | 2027                                                                                                                                                        | Verdict                             |
| ----------------------------- | ----------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------- |
| title                         | « L'Observatoire de l'IA dans les entreprises françaises 2026 · Axion-IA.com » (74) | « Observatoire de l’IA en entreprise · Axion-IA.com » (49)                                                                                                  | mieux                               |
| description                   | 154                                                                                 | « 16 questions, résultats par taille, secteur, région, méthode, limites, données ouvertes. » (88)                                                           | PERDU : trop courte, sans sujet     |
| canonical / robots / hreflang | conformes                                                                           | conformes                                                                                                                                                   | égal                                |
| H1                            | 1                                                                                   | 1, même texte                                                                                                                                               | égal                                |
| plan des titres               | 5 H2                                                                                | 6 H2, 1 H3                                                                                                                                                  | égal                                |
| JSON-LD                       | `Dataset`, `WebPage`, `FAQPage` (4), `BreadcrumbList`                               | les mêmes, `FAQPage` (5, identiques au visible, auteur et éditeur reliés)                                                                                   | mieux                               |
| liens internes                | 4 cibles                                                                            | 7 ; perdu : `/fr/diagnostic` (« Participer à l'enquête ») ; ajouté : `/fr/observatoire-ia/participer` ×2, qui répond 301 vers `/fr/diagnostic#observatoire` | dégradé : lien vers une redirection |
| mots de `<main>`              | 416                                                                                 | 707 / 489                                                                                                                                                   | mieux                               |
| FAQ visibles                  | 4                                                                                   | 5                                                                                                                                                           | mieux                               |
| sources                       | licence CC BY 4.0                                                                   | identique + exports CSV et JSON                                                                                                                             | égal                                |
| plans du site                 | `pages.xml` (ligne 50)                                                              | identique                                                                                                                                                   | égal                                |
| `llms.txt`                    | ligne juste (16 questions, CC BY 4.0, exports)                                      | identique                                                                                                                                                   | égal                                |

**Perdu ou dégradé** : description ; lien direct vers `/fr/diagnostic` remplacé par une adresse redirigée (`next.config.ts:322`) ; H2 « Comment citer cette étude » (la consigne de citation reste dans la FAQ).
**Gagné** : constats phares, courbe, méthode et limites, « En bref » de 44 mots, date visible.
**GEO** : réponse directe, 5 questions-réponses, jeu de données balisé et téléchargeable, licence nommée, date. `Dataset.publisher.name` vaut « Axion-IA » en A et « Axion-IA.com » en N (détail, l'`@id` est le même).
**Visuel avant le texte** : garder la courbe et les constats en tête ; le détail par question reste en repliable.

**Plan de correction** (avant allumage)

1. `src/app/[locale]/observatoire-ia/_v2027/contenu-2027.ts:16` · actuel : description de 88 car. · proposé : « Observatoire de l’IA en entreprise : ${NB_QUESTIONS} questions aux dirigeants français, résultats par taille, secteur et région, méthode et données ouvertes CC BY 4.0. » (154 avec 16) · +1 SEO.
2. `src/app/[locale]/observatoire-ia/_v2027/Corps.tsx:133` et `:386` · actuel : `href="/fr/observatoire-ia/participer"` · proposé : `href="/fr/diagnostic#observatoire"` (cible finale de la 301) · +1 SEO.

---

#### `/fr/comparaisons` · clé `comparatifs` (éteinte)

**Notes : SEO 7,5/10 · GEO 9,5/10.** Page plus riche, mais la description est trop courte et le mot-clé d'origine a quitté le title et le H1.

| Élément                       | Ancienne                                                           | 2027                                                                                           | Verdict                                                     |
| ----------------------------- | ------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------- | ----------------------------------------------------------- |
| title                         | « IA : prestataire, logiciel ou en interne ? · Axion-IA.com » (57) | « Comparatifs IA : que choisir ? · Axion-IA.com » (45)                                         | dégradé : « prestataire », « logiciel », « interne » sortis |
| description                   | 150                                                                | « Trois comparatifs avec critères, limites, sources citées et notre intérêt déclaré. » (82)    | PERDU : trop courte                                         |
| canonical / robots / hreflang | conformes                                                          | conformes                                                                                      | égal                                                        |
| H1                            | « Prestataire IA, logiciel ou équipe interne : que choisir ? »     | « Comparatifs IA : que choisir pour votre entreprise ? »                                       | dégradé : mêmes mots sortis                                 |
| plan des titres               | 4 H2, 3 H3                                                         | 5 H2, 6 H3                                                                                     | égal                                                        |
| JSON-LD                       | `CollectionPage`, `BreadcrumbList`                                 | `CollectionPage`, `ItemList` (3), `FAQPage` (5, identiques), `BreadcrumbList`                  | mieux                                                       |
| liens internes                | 6                                                                  | 8 ; perdus : `/fr/audit` (« Demander un audit »), `/fr/formations` (« Voir nos formations → ») | égal                                                        |
| mots de `<main>`              | 330                                                                | 575 / 386                                                                                      | mieux                                                       |
| FAQ visibles                  | 0                                                                  | 5                                                                                              | mieux                                                       |
| plans du site                 | `pages.xml` (ligne 64) ; fiches dans `comparaisons.xml`            | identique                                                                                      | égal                                                        |
| `llms.txt`                    | « Comparaisons : Axion-IA.com face aux autres options. »           | identique                                                                                      | dégradé : la ligne ne décrit pas la page                    |

**Perdu ou dégradé** : H2 « 1. Découverte », « 2. Déploiement », « 3. Industrialisation » ; requête « prestataire IA, logiciel ou équipe interne » sortie du title et du H1 ; description.
**Gagné** : règle du jeu affichée, 5 questions, `ItemList`, date visible.
**GEO** : « En bref » de 41 mots, intérêt déclaré, date. Ligne de `llms.txt` inexacte : les comparatifs opposent des options entre elles, pas « Axion-IA.com face aux autres ».
**Visuel avant le texte** : trois cartes de comparatif avec, en légende, la question tapée par le dirigeant ; FAQ en repliables (déjà fait).

**Plan de correction** (avant allumage)

1. `src/app/[locale]/comparaisons/_v2027/contenu-2027.ts:17` · actuel : « Comparatifs IA : que choisir ? · Axion-IA.com » · proposé : garder le title de l'ancienne page, « IA : prestataire, logiciel ou en interne ? · Axion-IA.com » (57) · +1 SEO.
2. `src/app/[locale]/comparaisons/_v2027/contenu-2027.ts:18-19` · actuel : 82 car. · proposé : « Logiciel IA tout prêt, projet sur mesure, prestataire ou équipe interne ? Trois comparatifs d’Axion-IA.com : critères, limites et sources citées. » (145) · +1 SEO.
3. `src/app/_llms/llms-txt-court.ts:148` · proposé : « - [Comparatifs IA](${SITE_URL}/fr/comparaisons): trois comparatifs sourcés (outil tout prêt ou sur mesure, IA qui lit vos documents ou IA réentraînée, équipe interne ou prestataire). » · +0,5 GEO.

---

#### `/fr/comparaisons/<slug>` (fiches) · clé `comparatif-fiche` (éteinte)

URL relevées : `cabinet-ia-vs-saas-generique`, `fine-tuning-vs-rag`, `internalisation-vs-externalisation`.

**Notes : SEO 7,5/10 · GEO 9/10.** Fiche plus complète et sourcée, mais les mots que les gens tapent (« RAG », « fine-tuning », « SaaS ») ont disparu du texte. Avec la lecture N16 du retrait de `Person` : SEO 8,5/10.

| Élément                                                  | Ancienne                                                                                                            | 2027                                                                                                                         | Verdict                                 |
| -------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- | --------------------------------------- |
| title                                                    | 59, 59, 50                                                                                                          | identiques                                                                                                                   | égal                                    |
| description                                              | 143, 145, 147                                                                                                       | identiques                                                                                                                   | égal                                    |
| canonical / robots / hreflang                            | conformes                                                                                                           | conformes                                                                                                                    | égal                                    |
| H1                                                       | 1                                                                                                                   | 1, même texte                                                                                                                | égal                                    |
| plan des titres                                          | 2 H2                                                                                                                | 7 H2, 3 H3                                                                                                                   | mieux                                   |
| JSON-LD                                                  | `FAQPage` (4, `dateModified`), `Article` (`datePublished` et `dateModified` 2026-06-22), `Person`, `BreadcrumbList` | `Article` (`dateModified` 2026-12-19, sans `datePublished`), `WebPage`, `FAQPage` (4, sans `dateModified`), `BreadcrumbList` | `Person` retiré ; `datePublished` PERDU |
| FAQ                                                      | 4 questions, identiques au visible                                                                                  | 4 questions, identiques au visible, toutes réécrites                                                                         | dégradé : anciennes questions perdues   |
| mots-clés dans `<main>` (`fine-tuning-vs-rag`)           | « RAG » 15 fois, « fine-tuning » 14 fois                                                                            | 0 et 0                                                                                                                       | PERDU                                   |
| mots-clés dans `<main>` (`cabinet-ia-vs-saas-generique`) | « SaaS » 14 fois, « cabinet » 13 fois                                                                               | 0 et 0                                                                                                                       | PERDU                                   |
| liens internes                                           | 3                                                                                                                   | 8 ; perdu : `/fr/audit` (« Voir l'audit IA → »)                                                                              | mieux                                   |
| mots de `<main>`                                         | 543 à 591                                                                                                           | 658 à 758                                                                                                                    | mieux                                   |
| sources externes                                         | 0                                                                                                                   | CNIL, pages d'éditeurs                                                                                                       | mieux                                   |
| tableaux                                                 | 1                                                                                                                   | 1                                                                                                                            | égal                                    |
| plans du site                                            | `comparaisons.xml` (3 lignes)                                                                                       | identique                                                                                                                    | égal                                    |
| `llms.txt`                                               | fiches absentes de `llms-full.txt` (0 occurrence de « fr/comparaisons »)                                            | identique                                                                                                                    | dégradé des deux côtés                  |

**Perdu ou dégradé** : questions « RAG ou fine-tuning : que choisir par défaut ? », « Combien coûte le fine-tuning par rapport au RAG ? », « Quand le fine-tuning est-il réellement justifié ? », « Le fine-tuning se dégrade-t-il dans le temps ? », « Un SaaS IA générique suffit-il pour mon entreprise ? », « Quand passer d'un SaaS générique à un cabinet IA ? », « Combien coûte un projet de cabinet IA opérationnel ? », « Cabinet IA et SaaS générique sont-ils complémentaires ? ». La meta description de `fine-tuning-vs-rag` annonce « le « RAG » », que la page ne nomme plus. `datePublished` retiré avec le motif « date inconnue » (`_v2027/jsonld-2027.ts:10`), alors que l'ancienne page le tirait de `updatedAt` (`comparaisons/[slug]/page.tsx:99`).
**Gagné** : critères côte à côte, « Quand choisir quoi ? », sources et limites, liens entre comparatifs, date visible.
**GEO** : « En bref » de 38 à 41 mots qui tranche ; 4 questions-réponses ; sources citées ; date. Le vocabulaire simple est un choix juste pour le lecteur, mais un moteur d'IA interrogé sur « RAG ou fine-tuning » ne retrouve plus ces termes.
**Visuel avant le texte** : nommer le terme technique une fois, entre parenthèses, dans le « En bref » et dans la première question (« IA qui lit vos documents (RAG) ou IA réentraînée (fine-tuning) ») : deux mots de plus à l'écran, la requête est de nouveau couverte.

**Plan de correction** (avant allumage)

1. `src/app/[locale]/comparaisons/_v2027/contenu-2027.ts` (objet `FICHES_2027`, champs `bref` et questions de `fine-tuning-vs-rag`) · proposé : première question « RAG ou fine-tuning : faut-il réentraîner une IA pour qu’elle connaisse mes documents ? » ; « En bref » : ajouter « (le « RAG ») » après « lit vos documents » et « (le « fine-tuning ») » après « Réentraîner un modèle » · +1 SEO, +1 GEO.
2. Même fichier, fiche `cabinet-ia-vs-saas-generique` · proposé : première question « Un outil IA prêt à l’emploi (SaaS) suffit-il pour mon entreprise ? » · requête retrouvée.
3. `src/app/[locale]/comparaisons/[slug]/_v2027/jsonld-2027.ts:26` · proposé : ajouter `datePublished: c.updatedAt` (2026-06-22, valeur de l'ancienne page) avant `dateModified`.
4. `src/app/[locale]/comparaisons/[slug]/_v2027/Corps.tsx` · remettre un lien « Voir l’audit IA » vers `/fr/audit`.

---

#### `/fr/stack-ia` · clé `stack-ia` (allumée)

**Notes : SEO 8/10 · GEO 8/10.** Page allégée des deux tiers : le classement par usage reste, les « combos » et les descriptions par outil sont partis.

| Élément                       | Ancienne                                                             | 2027                                                                                                              | Verdict                |
| ----------------------------- | -------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- | ---------------------- |
| title                         | « Outils IA en entreprise : lesquels choisir ? · Axion-IA.com » (59) | identique                                                                                                         | égal                   |
| description                   | 154                                                                  | 153                                                                                                               | égal                   |
| canonical / robots / hreflang | conformes                                                            | conformes                                                                                                         | égal                   |
| H1                            | « Quels outils IA choisir pour votre entreprise ? »                  | « Outils IA en entreprise : lesquels vous font gagner du temps ? »                                                | égal                   |
| plan des titres               | 10 H2, 25 H3                                                         | 5 H2, 5 H3                                                                                                        | dégradé                |
| JSON-LD                       | `CollectionPage`, `ItemList` (11), `FAQPage` (5), `BreadcrumbList`   | `CollectionPage` (`@id` `#webpage`, `dateModified`), `ItemList` (11), `FAQPage` (4, identiques), `BreadcrumbList` | égal                   |
| FAQ visibles                  | 5                                                                    | 4 nouvelles + les 5 anciennes gardées en repliable « Notre doctrine, en détail »                                  | égal                   |
| liens internes                | 15                                                                   | 15 ; perdu : `/fr/audit/tpe-1-jour` (« Auditer ma stack actuelle »)                                               | égal                   |
| liens externes                | 6 sites d'éditeurs                                                   | 0                                                                                                                 | dégradé                |
| mots de `<main>`              | 2 310 / 2 310                                                        | 852 / 319                                                                                                         | PERDU : −63 %          |
| images                        | 1 photo                                                              | 4 (1 avec alt)                                                                                                    | égal                   |
| plans du site                 | `pages.xml` (ligne 63) ; fiches dans `stack-ia-tools.xml` (11)       | identique                                                                                                         | égal                   |
| `llms.txt`                    | absent                                                               | absent                                                                                                            | dégradé des deux côtés |

**Perdu ou dégradé** : H2 « Le moteur qui réfléchit pour vous », « Les IA-réflexes que vos équipes ouvrent en premier », « Capturer la matière avant qu'elle s'évapore », « L'atelier des ingénieurs IA-augmentés », « Les liaisons qui font tenir l'ensemble », « Les combos qui font vraiment livrer » (le mot « combo » passe de 13 occurrences à 1), « Quelle stack pour votre entreprise ? » ; mentions d'outils (Granola 11 → 4, n8n 7 → 1, Midjourney 4 → 1) ; liens vers les sites des éditeurs.
**Gagné** : « En bref » de 34 mots, date visible, FAQ balisée conforme.
**GEO** : réponse directe, 4 questions, « sans partenariat commercial » dit en tête. Page absente de `llms.txt` et `llms-full.txt` (0 occurrence de « stack-ia »).
**Visuel avant le texte** : dans chaque carte d'usage, garder une phrase par outil en légende ; remettre les « combos » dans un repliable du bloc « Notre doctrine, en détail » (`_v2027/Corps.tsx:144-165`).

**Plan de correction**

1. `src/app/[locale]/stack-ia/_v2027/Corps.tsx:150-165` · proposé : ajouter un `<details name="stack-plus">` « Les combinaisons qui marchent » avec le texte des combos de l'ancienne page (`src/content/stack-ia.ts`) · perte ramenée sous 50 %, +0,5 SEO, +0,75 GEO.
2. Même fichier, cartes d'outil · proposé : la ligne `tagline` de chaque outil sous son nom, et le lien « Site de l’éditeur » · +0,5 SEO.
3. `src/app/_llms/llms-txt-court.ts:132` · proposé, ligne suivante : « - [Outils IA en entreprise](${SITE_URL}/fr/stack-ia): 11 outils classés par usage, sans partenariat commercial ; une fiche par outil (rôle, limites, verdict). » · +0,5 GEO.

---

#### `/fr/stack-ia/<outil>` · clé `stack-ia-outil` (allumée)

URL relevées : `claude`, `chatgpt`, `copilot-365`, `perplexity`. 11 fiches au plan `stack-ia-tools.xml`.

**Notes : SEO 7,5/10 · GEO 9/10.** H1 et FAQ nettement meilleurs ; la description est devenue un gabarit et la liste des points forts a disparu.

| Élément                                  | Ancienne                                                                     | 2027                                                                                                                                                                                          | Verdict                         |
| ---------------------------------------- | ---------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------- |
| title                                    | « Claude (Anthropic) — fiche outil IA · Axion-IA.com » (48 à 65, tiret long) | « Claude en entreprise : à quoi ça sert · Axion-IA.com » (52, 53, 56) ; `copilot-365` : 67                                                                                                    | mieux, sauf Copilot             |
| description                              | début du résumé de l'outil, unique, coupé net (157 ou 158)                   | « Ce que X fait concrètement en entreprise, ses limites, les outils comparables et le verdict d’Axion-IA.com, pour savoir quand vous en servir. » (146 à 154) ; `copilot-365` finit par « … » | PERDU : gabarit                 |
| ressemblance des descriptions (4 fiches) | moyenne 0,05                                                                 | moyenne 0,83, min 0,76, max 0,91                                                                                                                                                              | dégradé net                     |
| canonical / robots / hreflang            | conformes                                                                    | conformes                                                                                                                                                                                     | égal                            |
| H1                                       | « Claude »                                                                   | « Claude en entreprise : à quoi ça sert »                                                                                                                                                     | mieux                           |
| plan des titres                          | 6 H2, 4 H3                                                                   | 6 H2, 5 H3                                                                                                                                                                                    | égal                            |
| JSON-LD                                  | `WebPage`, `FAQPage` (4), `BreadcrumbList`                                   | `WebPage` (`about`, `breadcrumb`, `datePublished`, `dateModified`), `Thing` (l'outil), `FAQPage` (4), `BreadcrumbList`                                                                        | mieux                           |
| FAQ du JSON-LD face au visible           | 4 questions absentes de la page                                              | 4 questions identiques au visible                                                                                                                                                             | mieux (non-conformité corrigée) |
| liens internes                           | 7 cibles, dont `/stack-ia` sans préfixe de langue                            | 7 ; `/fr/journee-ia` ajouté                                                                                                                                                                   | mieux                           |
| mots de `<main>`                         | 434 à 465                                                                    | 514 à 550                                                                                                                                                                                     | mieux                           |
| sources                                  | site de l'éditeur                                                            | identique                                                                                                                                                                                     | égal                            |
| plans du site                            | `stack-ia-tools.xml`                                                         | identique                                                                                                                                                                                     | égal                            |
| `llms.txt`                               | absent                                                                       | absent                                                                                                                                                                                        | dégradé des deux côtés          |

**Perdu ou dégradé** : H2 « Ce qu'on aime — et pas » et sa liste « Points forts » (ex. Claude : « Contexte 1M tokens — un dossier client entier d'un coup », « Raisonnement nuancé supérieur sur sujets complexes », « Excellente discipline de sécurité ») : il ne reste que « Là où on s’en méfie » ; description unique.
**Gagné** : H1 parlant, FAQ visible et conforme, `Thing`, date visible, title sans tiret long.
**GEO** : « En bref » = résumé de l'outil (40 et 41 mots), 4 questions-réponses, date, lien vers l'éditeur. Les apostrophes du résumé sont droites (« l'IA-pivot ») : à passer en typographiques.
**Visuel avant le texte** : deux colonnes courtes « Ce qu’on aime » et « Là où on s’en méfie », trois puces chacune : même hauteur d'écran qu'aujourd'hui.

**Plan de correction**

1. `src/app/[locale]/stack-ia/[tool]/_v2027/contenu-2027.ts:36` · actuel : gabarit commun · proposé : `${première phrase de detail.fr.summary} Ce qu’il fait en entreprise, là où s’en méfier, les outils proches et notre verdict.`, bornée à 155 ; ex. Claude : « Claude est l’IA-pivot d’Axion-IA.com depuis sa création. Ce qu’il fait en entreprise, là où s’en méfier, les outils proches et notre verdict. » (141) · +1 SEO.
2. `src/app/[locale]/stack-ia/[tool]/_v2027/contenu-2027.ts:32` · actuel : `${tool.name} en entreprise : à quoi ça sert · Axion-IA.com` · proposé : même forme, et forme courte `${tool.name} en entreprise · Axion-IA.com` quand le nom dépasse 14 caractères (« Microsoft Copilot 365 en entreprise · Axion-IA.com », 50) · +0,5 SEO.
3. `src/app/[locale]/stack-ia/[tool]/_v2027/Corps.tsx` (avant « Là où on s’en méfie ») · proposé : bloc H2 « Ce qu’on aime » avec `detail.fr.pros` · +0,5 SEO.

---

#### Corrections communes à la famille

1. **`?depuis=` sur tous les boutons de rendez-vous** : `src/components/pages-2027/socle/BoutonAppel.tsx:23` (`/fr${RDV.href}?depuis=…`) et `src/app/[locale]/faq/_v2027/BarreAppel.tsx:13`. Une seule correction (lien nu `/fr/appel`) rend 0,5 point SEO à 20 blocs de cette famille. Si la mesure de l'emplacement doit rester, la porter par un attribut `data-` lu au clic, pas par l'URL.
2. **Descriptions de gabarit** : trois fabriques produisent des descriptions quasi identiques entre pages sœurs : glossaire (`glossaire/[slug]/_v2027/meta-2027.ts:23-34`, 40 fiches sur 105 selon le calcul), outils IA (`stack-ia/[tool]/_v2027/contenu-2027.ts:36`, 11 fiches), catégories d'aide (`centre-aide/_v2027/meta-2027.ts:27`, 6 pages). Règle à poser : une description reprend toujours un fait propre à la page (le début de la définition, le rôle de l'outil, l'extrait de l'article), et un test refuse une ressemblance au-dessus de 0,8 entre pages sœurs.
3. **Dates : une seule par page**. Trois écarts entre la date visible et le JSON-LD : AI Act (`faq/_v2027/jsonld-2027.ts:97`), articles d'aide (`centre-aide/_v2027/CorpsAide.tsx:400`), et pas de date visible sur `/fr/centre-aide`, ses catégories, `/fr/ressources`, `/fr/connaissances`, `/fr/guides`.
4. **`datePublished` retiré** sur les fiches FAQ et les fiches comparatif alors que l'ancienne page le donnait : le remettre (`faq/_v2027/jsonld-2027.ts:71-80`, `comparaisons/[slug]/_v2027/jsonld-2027.ts:26`).
5. **`llms.txt` et `llms-full.txt`** : aucune ligne pour le centre d'aide, les outils IA, le hub des ressources ni le baromètre ; la ligne « Comparaisons » est inexacte (`src/app/_llms/llms-txt-court.ts:148`) ; les fiches comparatif ne sont pas dans `llms-full.txt`. Les lignes FAQ, glossaire, guide, connaissances et observatoire sont présentes et justes.
6. **Titles de questions** : 60 fiches FAQ sur 87 et 5 articles d'aide sur 6 dépassent 60 caractères. Le champ `metaTitre` existe côté FAQ et n'est jamais rempli.
7. **`Person` du fondateur** : retiré des fiches FAQ et comparatif, gardé sur les articles d'aide et les fiches de connaissance. Choisir une règle (N16 dit : citer par `@id`) et l'appliquer partout.
8. **Plans du site** : rien à corriger. `faq.xml` (87 fiches + 9 pages de thème), `help.xml` (12), `glossaire.xml` (106), `comparaisons.xml` (3), `stack-ia-tools.xml` (11) et `pages.xml` portent toutes les pages indexables de la famille ; `/fr/guides` et le questionnaire, en noindex, en sont absents.

#### Régressions bloquantes de la famille

**Pages déjà allumées (en ligne), à corriger en premier**

1. `/fr/faq` : `FAQPage` de 50 questions retiré et 63 % du texte parti (2 820 → 1 045 mots, 263 visibles). Corrections 1 et 2 du bloc.
2. `/fr/faq/par-thematique/<categorie>` (8 pages) : réponses réduites à leur première phrase, −74 % à −76 % de texte, `ItemList` retiré. Corrections 1 à 3 du bloc.
3. `/fr/faq/<slug>` (87 fiches) : −56 % à −68 % de texte, plus de la moitié des liens internes perdus, chiffres retirés, `datePublished` retiré, 60 titles trop longs.
4. `/fr/glossaire/<slug>` : 40 descriptions sur 105 en gabarit (ressemblance moyenne 0,76 entre elles).
5. `/fr/stack-ia/<outil>` (11 fiches) : description en gabarit (ressemblance 0,83), coupée par « … » sur Copilot ; points forts retirés.
6. `/fr/stack-ia` : −63 % de texte, « combos » et liens d'éditeurs retirés.
7. `/fr/centre-aide/<slug>` et `/categorie/<slug>` : titles et descriptions hors bornes (défaut ancien, repris sans correction) ; date du JSON-LD différente de la date affichée.
8. Toutes : `?depuis=` sur les liens de rendez-vous.

**Pages éteintes, à corriger avant de les allumer**

1. `/fr/observatoire-ia` : description de 88 caractères ; deux liens vers `/fr/observatoire-ia/participer`, qui redirige en 301.
2. `/fr/comparaisons` : description de 82 caractères ; requête « prestataire, logiciel ou interne » sortie du title et du H1.
3. `/fr/comparaisons/<slug>` : « RAG », « fine-tuning », « SaaS », « cabinet » absents du texte (0 occurrence) ; 8 questions d'origine perdues ; `datePublished` retiré.
4. `/fr/connaissances` : title des pages 2 et suivantes avec tiret long ; lien vers la recherche retiré.
5. `/fr/ressources/barometre-ia-tpe-pme-2027` et le questionnaire : rien de bloquant.

**Non vérifié** : ancienne version de `/fr/faq/ai-act-2026` (hors relevé) ; rendu réel de `/fr/guides/<slug>` et `/fr/connaissances/<slug>` (base factice) ; état d'indexation de `/fr/guides` en production ; les six pages de thème FAQ non relevées ; état des clés au moment du rendu des plans du site ; le compte « 40 fiches de glossaire en repli » vient d'un calcul rejoué hors dépôt, pas d'un rendu des 105 pages.

---

### 3.6 Blog, actualités, galerie, avis, podcast, recherche

Audit en lecture seule. Dépôt `axion-ia`, commit 16f1d551. Sources : le relevé (état A = ancienne, état N = 2027) et code (lignes vérifiées).

**Limites qui jouent sur toute la famille.** (1) Base factice : aucun article, aucune brève, aucun avis, aucune image. Les hubs sont rendus vides, les fiches sont absentes. Pour elles, le constat est « vérifié par le code, non rendu ». (2) Serveur de dev : aucune mesure de vitesse. (3) Site en ligne non joignable : l'état réel de la production (drapeau `BLOG_GABARITS_V2`, slugs de la galerie, nombre d'avis) est « non vérifié ».

**Trois faits de structure à connaître avant de lire.**

- `src/content/blog/index.ts:48` : `BLOG_POSTS = []`. Il n'y a plus aucun article « de fichier ». Tous les articles viennent de la base. Donc, clé `blog-article` allumée, TOUS les articles prennent le rendu 2027 (`blog/[slug]/page.tsx:637`).
- `next.config.ts:507-511` : toute URL `/blog/(tag|secteur|service|taille|auteur)/...` est redirigée en 308 vers `/blog`. Les pages de facettes du blog ne sont jamais servies.
- `/fr/avis` sans avis publié : les DEUX états rendent le même composant `CorpsHubVide2027` (`avis/page.tsx:195-198`, avant le test de l'interrupteur). D'où un relevé A et N identique.

---

#### `/fr/blog` · clé `blog` (allumée)

**Notes : SEO 9,5/10 · GEO 9/10.** Version 2027 meilleure que l'ancienne ; deux défauts légers (paramètre `?depuis=`, une question retirée).

| Élément                       | Ancienne                                                                   | 2027                                                               | Verdict                                                    |
| ----------------------------- | -------------------------------------------------------------------------- | ------------------------------------------------------------------ | ---------------------------------------------------------- |
| title (longueur)              | « Blog IA pour dirigeants · Axion-IA.com » (38)                            | « Blog IA en entreprise : guides et analyses · Axion-IA.com » (57) | mieux : dans la cible 50-60, « dirigeants » sorti du title |
| description (longueur)        | 145                                                                        | 142                                                                | égal                                                       |
| canonical / robots / hreflang | `/fr/blog`, index follow, fr + x-default                                   | identique                                                          | égal                                                       |
| Open Graph et Twitter         | titre avec marque, carte `/api/og/carte/page/blog` 1200 × 675              | titre sans marque, même carte                                      | égal (carte 675 : traité ailleurs)                         |
| H1                            | « L’IA expliquée aux dirigeants d’entreprise »                             | « Le blog de l’IA en entreprise » (`id="hero-heading"`)            | mieux : porte « blog » et « IA en entreprise »             |
| plan des titres               | 3 H2, 3 H3, aucun saut                                                     | 6 H2 (7 avec « À la une » quand un article existe), aucun saut     | mieux                                                      |
| JSON-LD                       | CollectionPage, ItemList, BreadcrumbList                                   | les mêmes + FAQPage (4 questions)                                  | mieux                                                      |
| fil d'Ariane                  | visible + BreadcrumbList (Accueil, Blog)                                   | identique (`FilB`, `nv.tsx:120-148`)                               | égal                                                       |
| liens internes de `<main>`    | 11 distincts                                                               | 20 distincts                                                       | mieux, mais 2 cibles perdues                               |
| mots de `<main>`              | 278 / 278                                                                  | 438 / 311                                                          | mieux                                                      |
| FAQ visibles                  | 3 (H3, sans FAQPage)                                                       | 4 en `<details>`, FAQPage identique au visible (41 à 43 mots)      | mieux                                                      |
| images                        | 0                                                                          | 8, alt vide (décor), dimensions présentes                          | égal                                                       |
| plans du site                 | `pages.xml`                                                                | `pages.xml` (lastmod = dernier article, `sitemap.ts:987`)          | égal                                                       |
| `llms.txt`                    | section « ## Blog » seulement s'il existe un article (`_llms/blog.ts:112`) | identique (indépendant de la refonte)                              | égal                                                       |

**Perdu ou dégradé**

- Question retirée : « À quelle fréquence publiez-vous ? » (1 sur 3). Les deux autres sont gardées, deux nouvelles ajoutées.
- Liens perdus : `/fr/guides` (ancre « Les guides complets → ») remplacé par `/fr/guide-ia` ; `/fr/contact` (« Nous écrire ») ; `/fr/blog` (« Tous les articles », sans objet sur le hub).
- `time[datetime]` : PAS perdu. Il est conditionnel (`Corps.tsx:211-215`, `maj ? ... : null`). L'ancienne page avait un repli sur la date de la route quand l'index est vide (`BlogListingView.tsx:128-131`) ; la 2027 n'en a pas. En production (index non vide), la date est rendue. Vérifié par le code, non rendu.
- `?depuis=blog` et `?depuis=blog-barre` sur les deux boutons d'appel (`nv.tsx:239` et `:264`, via `BoutonAppel.tsx:23`). Faute commune à la famille, citée ici une fois.
- Ancre « Immobilier » qui mène à `/fr/secteurs/btp_immobilier` (`Corps.tsx:71`) : libellé plus étroit que la page.

**Gagné** : FAQPage conforme, bloc « En bref » de 38 mots, 5 rubriques liées deux fois avec image, lien RSS visible, liens vers 6 secteurs, `rel="next"`.

**GEO**

- Réponse directe : `[data-en-bref]` 38 mots, `id="axion-direct-answer"`, repris en `abstract` et visé par `speakable`. Conforme.
- Questions : 4 visibles, texte identique au JSON-LD. Auteur du FAQPage = `…/equipe/williams#person`.
- Entités : `publisher` = `/#organization`, `isPartOf` = `/#website`.
- Date : visible quand il existe un article ; `dateModified` toujours présent.
- Sans JavaScript : tout le contenu est dans le HTML servi.

**Visuel avant le texte** : garder la FAQ en `<details>` et les rubriques en cartes illustrées. La question de fréquence peut revenir comme 5e repliable sans allonger l'écran.

**Plan de correction** (aucune note sous 9 ; corrections conseillées)

1. `src/components/pages-2027/socle/BoutonAppel.tsx:23` · `` `/fr${RDV.href}?depuis=${encodeURIComponent(depuis)}` `` · `` `/fr${RDV.href}` `` (garder la prop pour la mesure par attribut `data-depuis` si besoin) · SEO 10 sur toute la famille.
2. `src/content/contenu-2027/blog.ts:192-197` · 4 liens « Aller plus loin » · ajouter `{ href: "/guides", titre: "Les guides complets", appui: "Dossiers de fond" }` (seulement si le hub `/fr/guides` est indexable) · lien entrant rendu.
3. `src/content/contenu-2027/blog.ts:174-191` · 4 questions · ajouter « À quelle fréquence publiez-vous ? » avec la réponse de l'ancienne page · GEO 10.

---

#### `/fr/blog/page/[n]` (relevé : `/fr/blog/page/2`) · clé `blog` (allumée)

**Notes : SEO 8,5/10 · GEO 9/10.** Title trop long ; le reste suit le hub.

| Élément                       | Ancienne                                                 | 2027                                                                        | Verdict                                          |
| ----------------------------- | -------------------------------------------------------- | --------------------------------------------------------------------------- | ------------------------------------------------ |
| title (longueur)              | « Blog IA pour dirigeants · Axion-IA.com · page 2 » (47) | « Blog IA en entreprise : guides et analyses · page 2 · Axion-IA.com » (66) | dégradé : 66 > 65 (marque bien placée, à la fin) |
| description (longueur)        | 145, identique à la page 1                               | 142, identique à la page 1                                                  | égal (doublon hérité)                            |
| canonical / robots / hreflang | auto-référencée `/fr/blog/page/2`, index follow          | identique                                                                   | égal                                             |
| Open Graph et Twitter         | carte `/api/og/carte/page/blog/page/2`                   | identique                                                                   | égal                                             |
| H1                            | « L’IA expliquée aux dirigeants d’entreprise, page 2 »   | « Le blog de l’IA en entreprise · page 2 »                                  | égal                                             |
| plan des titres               | 1 H2                                                     | 2 H2                                                                        | égal                                             |
| JSON-LD                       | CollectionPage, ItemList, BreadcrumbList (3 niveaux)     | identique ; positions de l'ItemList décalées (`CorpsPage.tsx:73`)           | mieux                                            |
| fil d'Ariane                  | visible + JSON-LD                                        | identique                                                                   | égal                                             |
| liens internes de `<main>`    | 7 distincts                                              | 9 distincts                                                                 | égal                                             |
| mots de `<main>`              | 49 / 49                                                  | 133 / 133                                                                   | mieux                                            |
| FAQ visibles                  | 0                                                        | 0                                                                           | égal                                             |
| images                        | 0                                                        | 2 décoratives                                                               | égal                                             |
| plans du site                 | absente (pagination)                                     | absente                                                                     | égal                                             |
| `llms.txt`                    | sans objet                                               | sans objet                                                                  | égal                                             |

**Perdu ou dégradé**

- Title de 66 caractères (`blog/_v2027/meta-2027.ts:10`).
- H2 « Les articles, page 2 sur 1 » dans le relevé : effet de la base vide (page 2 servie alors qu'il n'y a qu'une page, exception du build factice `CorpsPage.tsx:53-54`). En production une page hors bornes répond 404. Vérifié par le code.
- `?depuis=blog` (commun).

**Gagné** : « En bref » visible, positions d'ItemList continues entre les pages, `rel="prev"` / `rel="next"`.

**GEO** : bloc « En bref » repris du hub (38 mots). Pas de question : normal pour une page de liste. Date visible dès qu'il y a des articles (`Heros2027`, prop `maj`).

**Visuel avant le texte** : rien à ajouter ; la page doit rester une grille de cartes.

**Plan de correction**

1. `src/app/[locale]/blog/_v2027/meta-2027.ts:10` · `` `${HUB_BLOG_2027.titre} · page ${page}` `` · `` `Blog IA en entreprise · page ${page}` `` (servi : « Blog IA en entreprise · page 2 · Axion-IA.com », 45 caractères) · SEO 9,5.
2. même ligne · description identique à la page 1 · `` `Page ${page} du blog d’Axion-IA.com : guides, analyses et définitions sur l’IA en entreprise, classés du plus récent au plus ancien.` `` (126 caractères) · fin du doublon.
3. `BoutonAppel.tsx:23` (commun) · SEO 10.

---

#### `/fr/blog/categorie` · clé `blog-rubrique` (éteinte)

**Notes : SEO 7,5/10 · GEO 8/10.** À corriger AVANT allumage : title trop long, trois questions sur cinq retirées, 45 % du texte en moins.

| Élément                       | Ancienne                                               | 2027                                                                         | Verdict                                       |
| ----------------------------- | ------------------------------------------------------ | ---------------------------------------------------------------------------- | --------------------------------------------- |
| title (longueur)              | « Catégories du blog · Axion-IA.com » (33)             | « Rubriques du blog : audit, formations, mise en place · Axion-IA.com » (67) | dégradé : 67 > 65                             |
| description (longueur)        | 149                                                    | 152                                                                          | égal                                          |
| canonical / robots / hreflang | ok ; noindex si aucun article                          | identique (`meta-2027.ts:51-61`)                                             | égal                                          |
| Open Graph et Twitter         | carte de page                                          | identique                                                                    | égal                                          |
| H1                            | « Toutes les thématiques »                             | « Toutes les rubriques du blog »                                             | mieux                                         |
| plan des titres               | 3 H2, 5 H3 (une par rubrique)                          | 3 H2, 0 H3                                                                   | dégradé : noms de rubriques sortis des titres |
| JSON-LD                       | CollectionPage (`hasPart`), ItemList 5, BreadcrumbList | CollectionPage (sans `hasPart`), ItemList 5, BreadcrumbList, FAQPage (2)     | mieux (FAQPage), `hasPart` perdu              |
| fil d'Ariane                  | Accueil, Blog, Catégories                              | Accueil, Blog, Rubriques                                                     | égal                                          |
| liens internes de `<main>`    | 9 distincts                                            | 9 distincts                                                                  | égal                                          |
| mots de `<main>`              | 440 / 251                                              | 243 / 162                                                                    | PERDU : −45 %                                 |
| FAQ visibles                  | 5, sans FAQPage                                        | 2, avec FAQPage                                                              | PERDU : 3 questions                           |
| images                        | 0                                                      | 7 décoratives                                                                | égal                                          |
| plans du site                 | `pages.xml`                                            | `pages.xml`                                                                  | égal                                          |
| `llms.txt`                    | absente                                                | absente                                                                      | égal                                          |

**Perdu ou dégradé**

- Questions retirées : « Comment le blog Axion-IA.com est-il organisé ? », « Par où commencer si je débute avec l'IA ? », « Les articles sont-ils mis à jour ? », « À qui s'adresse le blog Axion-IA.com ? », « Le blog Axion-IA.com est-il gratuit ? ». Deux nouvelles : « Comment choisir une rubrique ? », « Les articles sont-ils classés par date ? ».
- Descriptions longues des 5 rubriques (ancres riches : « Diagnostiquer le potentiel IA… », « Monter en compétence sur l'IA… ») remplacées par une ligne d'appui.
- H3 par rubrique retirés (`CorpsCategories.tsx:91` : `<b>`).
- Maillage : dans la version 2027, plus AUCUNE page de la famille ne lie `/fr/blog/categorie` (l'ancienne rubrique la liait deux fois : « Catégories », « Toutes les catégories »). Page au plan du site mais orpheline côté blog. Vérifié sur les liens relevés de `/fr/blog`, `/fr/blog/page/2`, `/fr/blog/categorie/blog-audits-ia`.
- `?depuis=blog-rubrique`.

**Gagné** : « En bref » de 40 mots, FAQPage conforme, compteur d'articles par rubrique gardé (`CorpsCategories.tsx:94`).

**GEO** : réponse directe conforme (40 mots). 60 % des questions perdues. Entités reliées à `/#organization`. Date visible quand la base a des articles (`CorpsCategories.tsx:36`, `maj`).

**Visuel avant le texte** : remettre les trois questions utiles en `<details>` fermés, et la phrase de description de chaque rubrique en légende sous sa carte (une ligne, `<small>`), sans toucher à la grille.

**Plan de correction**

1. `src/app/[locale]/blog/_v2027/meta-2027.ts:55` · « Rubriques du blog : audit, formations, mise en place » · « Rubriques du blog IA en entreprise » (servi : 49 caractères) · SEO +1.
2. `src/app/[locale]/blog/_v2027/CorpsCategories.tsx:20-28` · 2 questions · ajouter « Par où commencer si je débute avec l’IA ? », « Les articles sont-ils mis à jour ? », « À qui s’adresse le blog d’Axion-IA.com ? » (réponses de l'ancienne page, `categorie/page.tsx:208-222`) · SEO +0,5, GEO +1.
3. `CorpsCategories.tsx:91` · `<b>{r.libelle}</b>` · `<h3>{r.libelle}</h3>` · titres rendus.
4. `src/app/[locale]/blog/_v2027/Corps.tsx:280-282` (section « Choisissez une rubrique » du hub) · aucun lien vers la vue d'ensemble · ajouter un lien « Toutes les rubriques du blog » vers `/fr/blog/categorie` · page plus orpheline.
5. `BoutonAppel.tsx:23` (commun).

---

#### `/fr/blog/categorie/[slug]` (relevé : `blog-audits-ia`, `blog-formations-ia`) · clé `blog-rubrique` (éteinte)

**Notes : SEO 7/10 · GEO 8/10.** À corriger AVANT allumage : les cinq questions métier de chaque rubrique disparaissent, le fil perd un niveau, 38 % du texte en moins.

| Élément                       | Ancienne                                                                  | 2027                                                                | Verdict                                |
| ----------------------------- | ------------------------------------------------------------------------- | ------------------------------------------------------------------- | -------------------------------------- |
| title (longueur)              | « Audits IA · Articles · Axion-IA.com » (35) ; formations 39              | « Audit IA : articles du blog · Axion-IA.com » (42) ; formations 47 | mieux                                  |
| description (longueur)        | 113 ; formations 125                                                      | 131 ; formations 140                                                | mieux                                  |
| canonical / robots / hreflang | ok ; noindex si rubrique vide                                             | identique (`meta-2027.ts:20-31`)                                    | égal                                   |
| Open Graph et Twitter         | carte de page                                                             | identique                                                           | égal                                   |
| H1                            | « Audits IA »                                                             | « Audit IA : les articles »                                         | mieux                                  |
| plan des titres               | 4 H2, 4 H3                                                                | 4 H2, 0 H3                                                          | égal                                   |
| JSON-LD                       | CollectionPage, BreadcrumbList (ItemList seulement s'il y a des articles) | CollectionPage, ItemList (même vide), BreadcrumbList, FAQPage (4)   | mieux, mais ItemList vide possible     |
| fil d'Ariane                  | Accueil, Blog, Catégories, Audits IA (4 niveaux)                          | Accueil, Blog, Audit IA (3 niveaux)                                 | dégradé : niveau « Catégories » retiré |
| liens internes de `<main>`    | 10 distincts                                                              | 9 distincts                                                         | égal en nombre, 2 cibles perdues       |
| mots de `<main>`              | 477 / 266 ; formations 470 / 273                                          | 297 / 160 ; formations 291 / 160                                    | PERDU : −38 %                          |
| FAQ visibles                  | 5, sans FAQPage                                                           | 4, FAQPage identique (29 à 42 mots)                                 | PERDU : les 5 d'origine                |
| images                        | 0                                                                         | 3 (1 avec alt, 2 décoratives)                                       | égal                                   |
| plans du site                 | plan du blog si ≥ 1 article (`sitemap.ts:1230-1248`)                      | identique                                                           | égal                                   |
| `llms.txt`                    | absente                                                                   | absente                                                             | égal                                   |

**Perdu ou dégradé**

- Questions retirées (rubrique audit) : « Qu'est-ce qu'un audit IA Axion-IA.com ? », « Combien de temps dure un audit IA ? », « Que livre concrètement l'audit ? », « À qui s'adresse un audit IA ? », « Combien coûte un audit IA ? ». Remplacées par 1 question propre et 3 questions communes aux cinq rubriques (`contenu-2027/blog.ts:36-50`). Même retrait sur les quatre autres rubriques (vérifié par le code : `hub.faq`, `categorie/[slug]/page.tsx:422-435`).
- Liens perdus : `/fr/blog/categorie` (« Catégories », « Toutes les catégories ») ; `/fr/contact` (« Nous écrire »).
- Ancre : « Demander un audit IA → » devient « Voir la prestation » (`blog.ts:58`), générique et identique sur les 5 rubriques.
- Descriptions des autres rubriques (cartes) remplacées par des pastilles.
- ItemList émis même sans article (`CorpsRubrique.tsx:91`), alors que l'ancienne ne l'émettait pas vide.
- Risque latent : `CorpsRubrique.tsx:76` appelle `facettesLiables()` qui fabrique des liens `/fr/blog/secteur/...` et `/fr/blog/service/...`. Ces URL sont redirigées en 308 (`next.config.ts:507-511`). Sans effet aujourd'hui (`BLOG_POSTS` vide), mais un lien vers une redirection apparaîtrait au premier article de fichier.
- `?depuis=blog-rubrique`.

**Gagné** : title et description dans les bornes, « En bref » 32 à 34 mots, FAQPage, image de rubrique avec alt.

**GEO** : réponse directe conforme. Les questions de prix et de durée de l'audit ne sont plus sur la page (elles vivent sur `/fr/audit` : retrait défendable contre la cannibalisation, mais à écrire comme raison). Trois réponses communes sous 40 mots (29, 30, 36). Date visible s'il y a des articles.

**Visuel avant le texte** : garder 2 questions métier de l'ancienne page en `<details>` fermés sous la question propre, chacune finie par un lien vers la prestation ; la carte de prestation porte l'ancre nommée.

**Plan de correction**

1. `src/content/contenu-2027/blog.ts:58, 77, 96, 127, 146` · `libelle: "Voir la prestation"` · « Voir l’audit IA », « Voir les formations IA », « Voir la mise en place de l’IA », « Voir le Coaching IA », « Voir les sites web IA » · SEO +0,5.
2. `src/app/[locale]/blog/_v2027/CorpsRubrique.tsx:96-100` · fil à 3 niveaux · insérer `{ nom: "Rubriques", href: "/blog/categorie" }` entre Blog et la rubrique · lien entrant et niveau rendus, SEO +0,5.
3. `src/content/contenu-2027/blog.ts:64-70` (et les 4 autres `faq`) · 1 question propre · reprendre 2 questions de l'ancienne rubrique (ex. audit : « Que livre concrètement l’audit ? », « À qui s’adresse un audit IA ? »), sans prix ni durée · SEO +1, GEO +1.
4. `CorpsRubrique.tsx:91` · ItemList toujours émis · `articles.length > 0 ? itemListBlog2027(...) : null` (et `mainEntity` conditionnel) · JSON-LD propre.
5. `CorpsRubrique.tsx:76-77` · `facettesLiables()` · retirer l'appel et le bloc `aDesFacettes` (lignes 144-171) · plus de lien possible vers une redirection.

---

#### `/fr/blog/auteur|secteur|service|tag|taille/[slug]` (relevé : `/fr/blog/auteur/williams-jullin`) · clé `blog-facette` (éteinte)

**Notes : sans objet (URL jamais servie).** La version 2027 de ces facettes est du code mort.

| Élément                                      | Ancienne                                                     | 2027                | Verdict    |
| -------------------------------------------- | ------------------------------------------------------------ | ------------------- | ---------- |
| statut                                       | 308 vers `/fr/blog`                                          | 308 vers `/fr/blog` | égal       |
| title, description, H1, JSON-LD, liens, mots | non servis                                                   | non servis          | sans objet |
| plans du site                                | gabarits déclarés (`sitemap.ts:1276-1309`) mais listes vides | identique           | égal       |
| `llms.txt`                                   | absente                                                      | absente             | égal       |

**Explication.** `next.config.ts:507-511` redirige en permanence `/:locale/blog/(tag|secteur|service|taille|auteur)/:rest*` vers `/:locale/blog` (taxonomies « supprimées », audit du 01/08/2026). Les redirections de configuration passent avant les pages : `blog/auteur/[slug]/page.tsx` et ses sœurs ne sont jamais atteintes. De plus `BLOG_POSTS = []` (`src/content/blog/index.ts:48`) : aucune facette n'a d'article, `getAuthor` ne trouve personne.

**Perdu ou dégradé** : rien (même réponse dans les deux états).
**Gagné** : rien.
**GEO** : sans objet.
**Visuel avant le texte** : sans objet.

**Ce qu'il faut décider (une fois)** : soit retirer `blog/_v2027/CorpsFacette.tsx`, `facettes.ts`, la clé `blog-facette` et les cinq dossiers de routes (plus les cinq entrées de `sitemap.ts:1276-1309`) ; soit rouvrir les facettes en retirant la règle de `next.config.ts`. Dans l'état, allumer `blog-facette` ne change rien en ligne. Point voisin : `/fr/blog/auteur/manon` renvoie en 301 vers `/fr/equipe/williams` (`next.config.ts:336-340`) : c'est la bonne cible pour un auteur ; `/fr/blog/auteur/williams-jullin` devrait suivre la même règle plutôt que d'atterrir sur le hub.

---

#### `/fr/blog/[slug]` · clé `blog-article` (allumée) · vérifié par le code, non rendu

**Notes : SEO 8/10 · GEO 9,5/10.** Métadonnées et JSON-LD d'article strictement gardés ; un défaut réel en ligne : l'image déclarée n'est plus l'image affichée.

Comparaison ligne à ligne de ce que la page émet (code : `blog/[slug]/page.tsx`, `blog/_v2027/CorpsArticle.tsx`).

| Élément                       | Ancienne                                                                                                                                                                         | 2027                                                                                                                         | Verdict                                                            |
| ----------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| title (longueur)              | `metaTitle` ou titre de l'article, ville ajoutée (`page.tsx:173-177`)                                                                                                            | même fonction (`page.tsx:128-133`)                                                                                           | égal ; longueur selon la base, non vérifiée                        |
| description (longueur)        | `ensureArticleMetaDescription` (`page.tsx:166-169`)                                                                                                                              | identique                                                                                                                    | égal                                                               |
| canonical / robots / hreflang | `/fr/blog/<slug>` ; noindex selon le palier (`page.tsx:213-225`)                                                                                                                 | identique                                                                                                                    | égal                                                               |
| Open Graph et Twitter         | `og:type article`, `article:published_time`, `modified_time`, `author`, `section`, `tag` (`page.tsx:179, 200-208`) ; image = surcharge, photo, puis carte                        | identique                                                                                                                    | égal                                                               |
| flux RSS en `alternate`       | `rssFeed` `/fr/blog/feed.xml` (`page.tsx:181`)                                                                                                                                   | identique                                                                                                                    | égal                                                               |
| `alternate` markdown          | `<link type="text/markdown">` si indexable (`page.tsx:811-818`)                                                                                                                  | gardé (`CorpsArticle.tsx:211-218`)                                                                                           | égal                                                               |
| H1                            | titre de l'article, coupé en deux parties de style                                                                                                                               | titre entier, `id="hero-heading"` (`CorpsArticle.tsx:248`)                                                                   | égal                                                               |
| plan des titres               | H2 du corps ; H2 FAQ, sources                                                                                                                                                    | H2 du corps placés dans `<summary>` ; H2 « Point clé », « L’essentiel », « Vos questions sur cet article », « À lire aussi » | égal (H2 dans `summary` : valide)                                  |
| JSON-LD                       | `BlogPosting` (auteur `Person` par `@id`, `datePublished`, `dateModified`, image, `citation`, `isBasedOn`), `FAQPage` unique, `BreadcrumbList`, `ItemList` des articles liés (4) | les mêmes objets (`page.tsx:689`) + `ItemList` « À lire aussi » (3)                                                          | égal sur les types ; image non conforme au visible (voir plus bas) |
| auteur                        | lien « Par … », carte d'auteur en bas (portrait, fonction, LinkedIn)                                                                                                             | portrait, nom lié `rel="author"` vers `/fr/equipe/williams`, rôle, en haut (`CorpsArticle.tsx:256-274`)                      | égal (carte du bas retirée, signature remontée)                    |
| dates                         | « Publié le » + « Mis à jour le » TOUJOURS (`page.tsx:882-912`)                                                                                                                  | « Publié le » ; « Mis à jour le » seulement si postérieure (`CorpsArticle.tsx:147, 281-285`)                                 | égal (plus juste)                                                  |
| fil d'Ariane                  | visible + BreadcrumbList (Accueil, Blog, rubrique, article)                                                                                                                      | identique, libellé de rubrique de la surcouche dans les deux (`CorpsArticle.tsx:168`, `FilB`)                                | égal                                                               |
| sommaire                      | dès 2 titres (`page.tsx:933`)                                                                                                                                                    | dès 3 titres, dans un `<details>` (`CorpsArticle.tsx:152, 337-352`)                                                          | dégradé léger                                                      |
| FAQ                           | corps + `faqJson`, un seul FAQPage                                                                                                                                               | identique (`faqPageUnique`, `page.tsx:628-632`) ; restantes en `<details>`                                                   | égal                                                               |
| sources                       | « Sources & méthodologie » + bloc de transparence (date de vérification, cycle de 90 jours)                                                                                      | « Sources » gardées (`CorpsArticle.tsx:449-459`) ; bloc de transparence retiré                                               | dégradé léger                                                      |
| liens vers les prestations    | `LiensCommerciaux` + bloc « Voir la Journée IA »                                                                                                                                 | `LiensCommerciaux` gardé (`page.tsx:734`, `CorpsArticle.tsx:470`) + « Voir la Journée IA » (`nv.tsx:240`)                    | égal                                                               |
| liens internes                | précédent/suivant, 4 articles liés, ville, auteur, rubrique                                                                                                                      | précédent/suivant, 3 articles liés, ville, auteur, rubrique, `/fr/transparence`, `/fr/blog`                                  | égal (1 article lié en moins)                                      |
| mots de `<main>`              | corps entier visible                                                                                                                                                             | corps entier dans le HTML ; au téléphone, sections 2 et suivantes repliées                                                   | égal en indexable                                                  |
| images                        | photo ou illustration `/api/og/article/<rubrique>` avec alt                                                                                                                      | photo, sinon scène SVG `/refonte/pages/blog/scene-*.svg` 1200 × 675 avec alt (`nv.tsx:96-117`)                               | dégradé : voir plus bas                                            |
| plans du site                 | `sitemap-blog.xml` + `sitemap-images-blog.xml`                                                                                                                                   | identiques (routes hors refonte)                                                                                             | égal, mais le plan d'images ne correspond plus                     |
| `llms.txt`                    | liste des articles dans « ## Blog »                                                                                                                                              | identique                                                                                                                    | égal                                                               |

**Perdu ou dégradé**

- **Image déclarée ≠ image affichée (en ligne).** Pour un article sans photo (« tous les nouveaux », `page.tsx:530`), le `BlogPosting.image` reste l'illustration de rubrique `/api/og/article/<rubrique>` (`page.tsx:531`, `illustration-article.ts`). L'ancienne page AFFICHAIT cette illustration (`page.tsx:838`). La 2027 affiche une scène SVG différente (`CorpsArticle.tsx:326`). Même écart dans `sitemap-images-blog.xml`, qui annonce comme image de la page une image que la page ne montre plus (`sitemap-images-blog.xml/route.ts:15`, commentaire « L'image d'en-tête est-elle sur la page ? »). Barème : JSON-LD non conforme au visible, −1,5.
- `?depuis=blog-article` et `?depuis=blog-article-barre` (`CorpsArticle.tsx:472-473`) : −0,5.
- Corps replié au téléphone : `sectionner()` (`CorpsArticle.tsx:117-141`) met chaque section H2 dans `<details class="a-sec" data-m>`, la première seule ouverte. `public/refonte/pages/blog.css:982` les rouvre à partir de 768 px. Le texte est dans le HTML (indexé), mais sur l'écran indexé par Google la plus grande part de l'article est fermée, FAQ du corps comprise (règle des 6 à 8 questions du générateur, `file-maj-articles.ts:77-78`). Les liens du sommaire visent l'`id` du `<details>` : un clic y défile sans l'ouvrir.
- Blocs retirés : bloc de transparence (`ArticleTransparencyBlock`), carte d'auteur du bas, encart vidéo, inscription à la lettre, badge de contenu (retrait conforme aux mots interdits).
- `HowTo` : derrière le drapeau `BLOG_GABARITS_V2` seulement (`page.tsx:645-654`), comme dans l'ancien rendu à gabarits. Non ajouté par la refonte. Mais dans la 2027 le corps est celui de `sectionner()`, pas celui du gabarit : les `HowToStep.url` en `#etape-n` (`gabarits/guide.tsx:127-137`, `gabarits-articles-jsonld.ts:216`) n'ont pas d'ancre dans la page. État du drapeau en production : non vérifié.

**Gagné** : chapô marqué `data-en-bref`, « L’essentiel » en trois puces avec les sélecteurs `tldr-answer`, mention de rédaction assistée avec lien vers la transparence, portrait de l'auteur, FAQ en `<details>` natifs.

**GEO**

- Réponse directe : chapô `[data-en-bref]` sous le H1, puis « Point clé » et « L’essentiel ». Longueur du chapô : dépend de la base, non vérifiée.
- Questions : FAQ du corps et de `faqJson` gardées, un seul FAQPage, texte tiré du visible.
- Entités : auteur `…/equipe/williams#person`, `worksFor` = `/#organization` (`auteur-article.ts`).
- Date : publication toujours visible ; `dateModified` dans le JSON-LD.
- Sources : liste visible gardée, `citation` et `isBasedOn` gardés. La date de vérification des sources n'est plus affichée hors du bloc « Sources ».
- Sans JavaScript : corps complet dans le HTML.

**Visuel avant le texte** : le repli par section est la bonne technique au téléphone, à deux conditions : ouvrir aussi la section « Questions fréquentes » du corps, et poser l'`id` de l'ancre sur le `<h2>` (pas sur le `<details>`) pour que le navigateur ouvre le repliable visé par le sommaire.

**Plan de correction**

1. `src/app/[locale]/blog/_v2027/CorpsArticle.tsx:324-329` · `<ImgScene scene={scene} …>` quand l'article n'a pas de photo · afficher l'illustration déclarée : `<Image src={urlIllustrationArticle(p.categorySlug)} alt={altIllustrationParCategorie(p.categorySlug)} width={1200} height={675} priority unoptimized />` (comme `page.tsx:837-845`). Autre voie, plus lourde : déclarer la scène dans le JSON-LD et dans `sitemap-images-blog.xml`. · image du JSON-LD et du plan d'images de nouveau sur la page, SEO +1,5.
2. `src/components/pages-2027/socle/BoutonAppel.tsx:23` (commun) · SEO +0,5.
3. `CorpsArticle.tsx:134` · `<details … id="${id}">…<h2>` · `<details …><summary>…<h2 id="${id}">` · le sommaire ouvre la section visée.
4. `CorpsArticle.tsx:134` · seule la 1re section ouverte · ouvrir aussi la section dont le titre commence par « Questions fréquentes » · FAQ du corps visible au téléphone.
5. `CorpsArticle.tsx:152` · `sommaire.length >= 3` · `>= 2` (seuil de l'ancienne page) · sommaire gardé sur les articles courts.
6. `CorpsArticle.tsx:449-459` · sources sans bloc de transparence · remettre `<ArticleTransparencyBlock lastVerified={p.sourcesVerifiees} updateCycleDays={90} locale="fr" />` sous les sources · signal de fraîcheur rendu.
7. `src/app/[locale]/blog/[slug]/page.tsx:648-653` · `HowTo` du gabarit ajouté au graphe 2027 · ne pas l'ajouter tant que les ancres `#etape-n` ne sont pas dans le corps (retirer `guide: "HowTo"` de `gabarit-presentation.ts:17-20` pour le rendu 2027) · pas de `HowTo` aux ancres mortes.

---

#### `/fr/actualites` · clé `actualites` (éteinte)

**Notes : SEO 9,5/10 · GEO 9,5/10.** Équivalente à l'ancienne et plus propre ; prête à allumer une fois `?depuis=` retiré.

| Élément                       | Ancienne                                                                           | 2027                                                                                                  | Verdict |
| ----------------------------- | ---------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- | ------- |
| title (longueur)              | « Actualités IA pour dirigeants : l’essentiel · Axion-IA.com » (58)                | identique (58)                                                                                        | égal    |
| description (longueur)        | 144                                                                                | 128                                                                                                   | égal    |
| canonical / robots / hreflang | ok ; noindex si aucune brève                                                       | identique (`actualites/_v2027/meta-2027.ts:19-22`)                                                    | égal    |
| Open Graph et Twitter         | carte de page                                                                      | identique                                                                                             | égal    |
| H1                            | « Actualités IA pour dirigeants »                                                  | « Actualités IA pour dirigeants : ce qui sert vos résultats »                                         | égal    |
| plan des titres               | 1 H2                                                                               | 3 H2                                                                                                  | mieux   |
| JSON-LD                       | CollectionPage (`hasPart`), ItemList (vide ici), BreadcrumbList, FAQPage si brèves | CollectionPage (`hasPart`), ItemList seulement s'il y a des brèves, BreadcrumbList, FAQPage si brèves | mieux   |
| fil d'Ariane                  | visible + JSON-LD                                                                  | identique                                                                                             | égal    |
| liens internes de `<main>`    | 4 distincts                                                                        | 6 distincts                                                                                           | mieux   |
| mots de `<main>`              | 120 / 120                                                                          | 170 / 170                                                                                             | mieux   |
| FAQ visibles                  | 4 si brèves (liste `dl`)                                                           | 4 si brèves (`<details>`), réécrites                                                                  | égal    |
| images                        | 0                                                                                  | 2 décoratives                                                                                         | égal    |
| plans du site                 | `pages.xml`                                                                        | `pages.xml`                                                                                           | égal    |
| `llms.txt`                    | ligne « Actualités IA » + flux RSS dans `llms-full.txt`                            | identique                                                                                             | égal    |

**`ItemList` retiré ou vide ?** Tranché par le code : il n'est PAS retiré. `actualites/_v2027/Corps.tsx:115` l'émet quand `breves.length > 0`, et `:106` ne pose `mainEntity` que dans ce cas. L'ancienne page émettait un ItemList sans élément quand la base est vide (`actualites/page.tsx:183-194`). En production (brèves publiées) l'ItemList 2027 porte jusqu'à 12 brèves, comme avant. Vérifié par le code, non rendu.

**Perdu ou dégradé**

- `?depuis=actualites` (`actualites/_v2027/Corps.tsx:253`).
- Description : « PME ou ETI » retiré (voulu par le registre).
- Réponses de FAQ : deux sous 40 mots (questions 3 et 4, `contenu-2027.ts:60-67`).

**Gagné** : « En bref » de 38 mots visé par `speakable`, section « Comment nous choisissons », lien « Voir la Journée IA », lien de contact.

**GEO** : réponse directe conforme ; chaque brève listée porte `time[datetime]` (`Corps.tsx:59`) ; date de mise à jour visible s'il y a des brèves (`Corps.tsx:140`) ; `dateModified` conditionnel. Présente dans `llms.txt`.

**Visuel avant le texte** : garder les trois pictos de méthode ; la FAQ reste en repliables.

**Plan de correction** (notes ≥ 9 ; conseillé) : 1. `BoutonAppel.tsx:23` (commun) · SEO 10.

---

#### `/fr/actualites/[slug]` · clé `actualite` (éteinte) · vérifié par le code, non rendu

**Notes : SEO 8,5/10 · GEO 9/10.** Métadonnées et `NewsArticle` gardés ; le maillage commercial et les questions associées disparaissent.

| Élément                       | Ancienne                                                                             | 2027                                                                                                                    | Verdict                    |
| ----------------------------- | ------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------- | -------------------------- |
| title, description            | de la brève (`actualites/[slug]/page.tsx:230-300`)                                   | même fonction (`:221-228`)                                                                                              | égal                       |
| canonical / robots / hreflang | selon le palier (`:291-298`)                                                         | identique                                                                                                               | égal                       |
| Open Graph et Twitter         | `og:type article`, `article:*`, flux RSS (`:261, 282-283`)                           | identique                                                                                                               | égal                       |
| H1                            | titre                                                                                | titre, `id="hero-heading"` (`_v2027/Corps.tsx:264`)                                                                     | égal                       |
| JSON-LD                       | `NewsArticle` (auteur, image, `isBasedOn`), FAQPage unique, BreadcrumbList, ItemList | `NewsArticle`, FAQPage unique, BreadcrumbList (`FilAriane`), ItemList « À lire aussi » sans `@id` (`Corps.tsx:231-250`) | égal                       |
| fil d'Ariane                  | visible + JSON-LD                                                                    | identique                                                                                                               | égal                       |
| auteur, dates                 | « Par … », publié, mis à jour, carte d'auteur                                        | « Par … » lié, publié, mis à jour, temps de lecture (`Corps.tsx:270-293`)                                               | égal                       |
| source d'origine              | lien de la source                                                                    | boîte « Source » + « Sources citées » (`Corps.tsx:365-398`)                                                             | mieux                      |
| liens internes                | articles liés, précédent/suivant, `LiensCommerciaux`, questions associées            | articles liés, précédent/suivant, « Toutes les actualités »                                                             | PERDU : `LiensCommerciaux` |
| mots de `<main>`              | corps + réponse rapide + questions associées                                         | corps + « L’essentiel »                                                                                                 | dégradé                    |
| FAQ visibles                  | `faqJson` restantes                                                                  | identique (`Corps.tsx:158-163, 412-417`)                                                                                | égal                       |
| plans du site                 | `sitemap-news.xml`, `sitemap-news-evergreen.xml`                                     | identiques (hors refonte)                                                                                               | égal                       |
| `llms.txt`                    | version texte `/api/markdown/actualites/{slug}`                                      | `alternate` markdown gardé (`Corps.tsx:226-228`)                                                                        | égal                       |

**Perdu ou dégradé**

- `LiensCommerciaux contexte="article"` (`page.tsx:609, 863`) : absent de `_v2027/Corps.tsx`. Plus aucun lien de la brève vers les pages qui vendent, hors « Voir la Journée IA » du bloc final.
- Bloc « Questions associées » (`ArticlePeopleAlsoAsk`, `page.tsx:834`) : absent.
- Réponse rapide (`tldrText`, `page.tsx:736-746`) : absente ; reste le chapô `data-en-bref` et « L’essentiel » si `keyTakeaway`.
- Carte d'auteur du bas, barre de partage, inscription à la lettre : absentes.
- `?depuis=actualite` (`Corps.tsx:483`).

**Gagné** : source d'origine mise en avant avec sa date, sommaire latéral, mention de rédaction assistée.

**GEO** : chapô sous le H1 ; source nommée et liée (fait citable fort) ; dates publiées et mises à jour avec `time[datetime]` ; auteur relié à l'organisation.

**Visuel avant le texte** : remettre les liens commerciaux sous forme de deux tuiles illustrées avant le bloc final, et les questions associées en trois `<details>` fermés.

**Plan de correction**

1. `src/app/[locale]/actualites/[slug]/page.tsx:344` · `return <CorpsActualite2027 t={t} slug={slug} />;` · rendre ensuite `<LiensCommerciaux contexte="article" slug={slug} depuis="actualite" />` (fragment), comme `page.tsx:609` · SEO +0,5.
2. `src/app/[locale]/actualites/[slug]/_v2027/Corps.tsx:417` (après la FAQ) · rien · `<ArticlePeopleAlsoAsk items={await loadPeopleAlsoAsk(slug, "fr")} locale="fr" />` · SEO +0,5, GEO +0,5.
3. `Corps.tsx:236-238` · ItemList sans `@id` · ajouter `"@id": \`${SITE_URL}/fr/actualites/${slug}#itemlist\`` · graphe relié.
4. `BoutonAppel.tsx:23` (commun) · SEO +0,5.

---

#### `/fr/galerie` · clé `galerie` (allumée)

**Notes : SEO 8/10 · GEO 9/10.** Title enfin dans les bornes ; les titres de rubriques et leurs introductions sont sortis de la page.

| Élément                       | Ancienne                                                                                              | 2027                                                                     | Verdict                                                          |
| ----------------------------- | ----------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------ | ---------------------------------------------------------------- |
| title (longueur)              | « Images sur l'IA : entreprises, associations, collectivités · Axion-IA.com » (73)                    | « Banque d’images sur l’IA : libres de droits · Axion-IA.com » (58)      | mieux : 73 → 58, même sens que le H1                             |
| description (longueur)        | 151                                                                                                   | 136                                                                      | égal                                                             |
| canonical / robots / hreflang | `/fr/galerie`, `index, follow, max-image-preview:large, max-snippet:-1`, hreflang `fr-FR` + x-default | identique (métadonnées de l'ancienne page, `galerie/page.tsx:112-140`)   | égal ; `fr-FR` au lieu de `fr` (hérité)                          |
| Open Graph et Twitter         | `og:url` et `og:site_name` absents, image sans alt, 1200 × 630                                        | identique ; titre sans marque                                            | égal (défaut hérité)                                             |
| H1                            | « Banque d’images sur l’IA : libres de droits, licence CC BY »                                        | « Banque d’images sur l’IA : libres de droits »                          | égal                                                             |
| plan des titres               | 10 H2, 11 H3                                                                                          | 7 H2, 9 H3                                                               | dégradé : 6 H2 de rubrique retirés                               |
| JSON-LD                       | BreadcrumbList, CollectionPage + ImageGallery, FAQPage (3)                                            | les mêmes nœuds (`noeudsSansFilNiFaq`, `page.tsx:856`), FAQPage (4)      | égal ; nom et description du nœud restés ceux de l'ancienne page |
| fil d'Ariane                  | JSON-LD seul (aucun lien « Accueil » dans `<main>`)                                                   | visible + JSON-LD                                                        | mieux                                                            |
| liens internes de `<main>`    | 7 distincts                                                                                           | 24 distincts                                                             | mieux                                                            |
| mots de `<main>`              | 553 / 553                                                                                             | 423 / 315                                                                | dégradé : −23,5 %                                                |
| FAQ visibles                  | 3 (hors `<details>`)                                                                                  | 4 en `<details>`, identiques au JSON-LD                                  | mieux                                                            |
| images                        | 0 (base vide)                                                                                         | 4 : scène avec alt, cadre réservé par `fill` (pas d'attributs de taille) | égal                                                             |
| plans du site                 | `pages.xml`, `sitemaps/images-fr.xml` (vues `?module=`)                                               | identiques                                                               | égal                                                             |
| `llms.txt`                    | ligne « Banque d’images » + rubriques                                                                 | identique                                                                | égal                                                             |

**Perdu ou dégradé**

- H2 retirés : « Formations et ateliers », « Audit IA », « Coaching individuel », « Infographies », « Nos propositions », « Logo et identité ». Ils deviennent des pastilles de filtre. Les 8 H3 de tâches (« E-mails et courrier », « Devis, factures et relances »…) deviennent aussi des pastilles.
- Textes d'introduction de chaque rubrique (`INTROS_SECTIONS_FR`) et introduction du hub (`contenu.intro`, `page.tsx:877`) : non repris. Une seule grille « Les images » remplace les vitrines par thème.
- Questions retirées : « Par où commencer quand on découvre l'IA ? », « Faut-il des connaissances techniques ? » (hors sujet pour une banque d'images). Ajoutées : « Puis-je modifier une image ? », « Où trouver le crédit à citer ? », « Les logos sont-ils libres ? ».
- JSON-LD : `CollectionPage.name` = « …libres de droits, licence CC BY » et `description` = l'ancienne description (`page.tsx:798-799`), alors que le H1 et la meta ont changé.
- `?depuis=galerie` (`galerie/_v2027/Corps.tsx:267`).
- Hérité, non lié à la refonte : `og:url`, `og:site_name` et `og:image:alt` absents (métadonnées écrites à la main, `page.tsx:112-134`) ; `OG_ALT_GALERIE_2027` est défini (`contenu-2027.ts:16`) mais jamais utilisé.

**Gagné** : title à 58, « En bref » de 34 mots, bloc « Licence : ce que vous pouvez faire » (3 faits citables), FAQ centrée sur la licence, 17 liens de filtre avec ancre nommée, date de mise à jour visible quand il y a des images (`Corps.tsx:85-92`).

**GEO** : réponse directe conforme ; licence CC BY 4.0 dite en clair et en phrase autonome ; entités : attribution « Axion IA SAS » dans `llms.txt` ligne 81 (nom du titulaire des droits, à garder cohérent avec les fiches) ; `llms.txt` et rubriques à jour.

**Visuel avant le texte** : garder la grille unique, mais poser un `<h3>` discret et une phrase d'introduction par rubrique au-dessus de chaque groupe d'images (ou en légende de la première image du groupe) ; les introductions longues vont dans un `<details>` « En savoir plus sur cette rubrique ».

**Plan de correction**

1. `src/app/[locale]/galerie/page.tsx:798-799` · `pageName: h1, pageDescription: buildHubDescription({}, 1, locale)` · en 2027 : `pageName: "Banque d’images sur l’IA : libres de droits"`, `pageDescription: DESCRIPTION_GALERIE_2027` · JSON-LD conforme au visible, SEO +0,5.
2. `src/app/[locale]/galerie/_v2027/Corps.tsx:96-134` · une grille sans titres de rubrique · grouper `p.images` par `module` et poser `<h3>` + la phrase `INTROS_SECTIONS_FR[cle]` avant chaque groupe · SEO +0,5.
3. `src/app/[locale]/galerie/page.tsx:104-107` · clés `"fr-FR"` · `fr` (comme `buildProductMetadata`) · hreflang aligné sur le site, SEO +0,5.
4. `src/app/[locale]/galerie/_v2027/meta-2027.ts:14-18` · `openGraph` sans `url`, `siteName`, alt · ajouter `url: "https://axion-ia.com/fr/galerie"`, `siteName: "Axion-IA.com"`, et `alt: OG_ALT_GALERIE_2027` sur l'image.
5. `BoutonAppel.tsx:23` (commun) · SEO +0,5.

---

#### `/fr/galerie/[slug]` (et `/fr/galerie/audits|implementations|interventions-formations` : 308 vers `?module=`) · clé `galerie-fiche` (allumée) · vérifié par le code, non rendu

**Notes : SEO 9/10 · GEO 9,5/10.** Fiche gardée à l'identique sur le fond ; les 404 du relevé viennent de la base factice.

| Élément                       | Ancienne                                                                                                | 2027                                                                              | Verdict                                                |
| ----------------------------- | ------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- | ------------------------------------------------------ |
| title, description            | `metaTitle` ou titre nettoyé, `absolute` (`galerie/[slug]/page.tsx:120`)                                | mêmes métadonnées (`:183-185`)                                                    | égal                                                   |
| canonical / robots / hreflang | canonique FR ; index seulement si contenu enrichi (`isGalleryPageIndexable`, `:176`) ; hreflang `fr-FR` | identique                                                                         | égal                                                   |
| Open Graph et Twitter         | `og:type article`, image 1200 × 630 avec alt, Twitter complet                                           | identique                                                                         | égal                                                   |
| H1                            | titre de l'image                                                                                        | titre, `id="hero-heading"` (`CorpsFiche.tsx:78`)                                  | égal                                                   |
| JSON-LD                       | graphe de l'image (`ImageObject`, page), BreadcrumbList, FAQPage                                        | même graphe sans fil ni FAQ (`page.tsx:491-493`), réémis par `FilAriane` et `Faq` | égal                                                   |
| fil d'Ariane                  | Accueil, Banque d'images, rubrique, image                                                               | Accueil, Ressources, Banque d’images, rubrique, image (`CorpsFiche.tsx:65-73`)    | mieux (un niveau de plus, visible et JSON-LD d'accord) |
| liens internes                | rubrique, offres, images voisines                                                                       | rubrique, « La Journée IA », « Nous contacter », 8 voisines, « Toute la galerie » | égal                                                   |
| contenu                       | description, texte de l'image, licence, attribution, détails                                            | les mêmes champs (`page.tsx:431-493`)                                             | égal                                                   |
| FAQ visibles                  | `<details>`                                                                                             | `<details>` (`CorpsFiche.tsx:242-247`)                                            | égal                                                   |
| images                        | image avec alt, largeur, hauteur                                                                        | identique + `fetchPriority="high"` (`CorpsFiche.tsx:119-128`)                     | égal                                                   |
| plans du site                 | `sitemaps/images-fr.xml`                                                                                | identique                                                                         | égal                                                   |
| `llms.txt`                    | « Images phares de la galerie »                                                                         | identique                                                                         | égal                                                   |

**Les 404 du relevé** (`/fr/galerie/williams-jullin-portrait-a-son-bureau`, etc., liées depuis `/fr/equipe/williams` et `/fr/presse`) : base factice, pas un défaut de la refonte. La fiche lit `prisma.imageAssetTranslation.findFirst` (`page.tsx:62-80` et `:187-210`) ; sans ligne en base, `notFound()` (`page.tsx:213`). Les slugs liés sont des constantes (`src/content/photos-fondateur-pages.ts`, `src/content/galerie/textes-photos-fondateur.ts`) : si une de ces images est dépubliée en base, le lien casse en production. Existence en production : non vérifiée (site non joignable).

**Perdu ou dégradé**

- Mot interdit visible, dans les DEUX versions : « Par Axion IA SAS » (`page.tsx:567` ancienne, `page.tsx:469` puis `CorpsFiche.tsx:93` en 2027).
- `?depuis=galerie-fiche` (`CorpsFiche.tsx:276`).
- hreflang `fr-FR` (hérité).

**Gagné** : `[data-en-bref]` sous le H1 (résumé de l'image), dates « Publié le » et « Mis à jour le » avec `time[datetime]`, texte alternatif montré en clair.

**GEO** : réponse directe = résumé de l'image ; licence, crédit, dimensions, lieu : faits citables en liste `dl` ; auteur relié à la fiche du fondateur quand il est sur la photo.

**Visuel avant le texte** : la fiche est déjà « image d'abord » ; garder la légende et le crédit en `figcaption`, les détails en liste courte.

**Plan de correction** (notes ≥ 9 ; conseillé)

1. `src/app/[locale]/galerie/[slug]/page.tsx:469` · `{ nom: "Axion IA SAS", href: null }` · `{ nom: "Axion-IA.com", href: null }` (et `:567` pour l'ancienne) · mot interdit retiré.
2. `BoutonAppel.tsx:23` (commun).

---

#### `/fr/avis` · clé `avis` (allumée)

**Notes : SEO 9,5/10 · GEO 8,5/10.** Règle `noindex` sans avis respectée ; la phrase sous le H1 est trop courte et masquée au téléphone.

| Élément                       | Ancienne                                                                      | 2027                              | Verdict            |
| ----------------------------- | ----------------------------------------------------------------------------- | --------------------------------- | ------------------ |
| title (longueur)              | « Avis clients Axion-IA.com · Retours d'expérience » (48)                     | identique, apostrophe courbe (48) | égal               |
| description (longueur)        | 156                                                                           | 139                               | égal               |
| canonical / robots / hreflang | `noindex, follow` sans avis publié ou avec filtre (`avis/page.tsx:182-184`)   | identique (`:171`)                | égal : règle tenue |
| Open Graph et Twitter         | carte de page                                                                 | identique                         | égal               |
| H1                            | « Avis clients Axion-IA.com »                                                 | identique                         | égal               |
| plan des titres               | 4 H2                                                                          | 4 H2                              | égal               |
| JSON-LD                       | BreadcrumbList seul (état vide)                                               | identique                         | égal               |
| fil d'Ariane                  | visible + JSON-LD                                                             | identique                         | égal               |
| liens internes de `<main>`    | 5 distincts                                                                   | 5 distincts                       | égal               |
| mots de `<main>`              | 188 / 188                                                                     | 188 / 188                         | égal               |
| FAQ visibles                  | 0 (état vide)                                                                 | 0                                 | égal               |
| images                        | 1 décorative                                                                  | 3 décoratives                     | égal               |
| plans du site                 | absente tant qu'aucun avis (`sitemap.ts:958`)                                 | identique                         | égal               |
| `llms.txt`                    | ligne « Avis clients » seulement si avis publiés (`llms-txt-court.ts:98-101`) | identique                         | égal               |

**Pourquoi A = N** : sans avis, `avis/page.tsx:195-198` rend `CorpsHubVide2027` avant tout test de l'interrupteur. L'état vide est déjà la version 2027 dans les deux cas.

**Avec des avis (vérifié par le code, non rendu)** : `CorpsHub2027` émet CollectionPage, ItemList des avis de la page, et `AggregateRating` seulement à partir de 5 avis (`CorpsHub.tsx:56-77`, `noteGlobaleAffichable`, `config.ts:17-21`). Facettes liées seulement à partir de 3 avis (`page.tsx:220-221`). FAQ : 5 questions (ancienne : 6).

**Perdu ou dégradé**

- Question retirée : « Axion-IA.com a-t-il des avis clients partout en France ? » (raison écrite dans `contenu-2027.ts:3` : rien ne le prouve). Retrait justifié.
- Section retirée : « Une expertise IA certifiée & finançable » (`page.tsx:599-600`). Retrait conforme aux mots interdits.
- « En bref » de 17 mots dans l'état vide (attendu 25 à 60). Dans les deux états du hub, la phrase porte `av-tel-non` (`_v2027/commun.tsx:64`) : `display:none` sous 768 px (`public/refonte/pages/avis.css:20-22`), remplacée par 6 mots (`CorpsHubVide.tsx:21`, `CorpsHub.tsx:85`). Faute commune aux pages d'avis, voir la fin du fichier.
- Avec des avis : la liste de liens « Avis par prestation » est masquée au téléphone (`CorpsHub.tsx:102`, `av-tel-non`). Des liens internes absents de l'écran indexé. Vérifié par le code, non rendu.
- Commentaire périmé : `sitemap.ts:956` dit que `/fr/avis` répond 404 sans avis ; elle répond 200 en `noindex`.

**Gagné** : aucune 404 sur le hub, règles de contrôle affichées en quatre tuiles.

**GEO** : faits citables (« relus à la main », « négatifs publiés », « aucune contrepartie ») ; pas de note tant qu'il y a moins de 5 avis ; pas de date visible sur le hub vide.

**Visuel avant le texte** : garder les quatre tuiles ; la phrase complète sous le H1 doit rester affichée au téléphone (elle fait deux lignes).

**Plan de correction**

1. `src/app/[locale]/avis/_v2027/commun.tsx:64-67` · `className={introTel ? "av-tel-non" : undefined}` + paragraphe `av-tel-seul` · afficher `intro` partout, retirer `introTel` · phrase sous le H1 visible sur l'écran indexé, GEO +0,5.
2. `src/app/[locale]/avis/_v2027/CorpsHubVide.tsx:20` (intro de l'état vide) · 17 mots · « Les premiers avis des clients d’Axion-IA.com arrivent ici. Chaque avis est relu à la main avant publication ; les avis positifs comme négatifs sont publiés, sans tri par note. » (30 mots) · GEO +0,5.
3. `src/app/[locale]/avis/_v2027/CorpsHub.tsx:102` · `<ul className="av-puces av-tel-non" aria-label="Avis par prestation">` · retirer `av-tel-non` (liste en défilement horizontal au téléphone) · liens vers les facettes de prestation présents sur l'écran indexé.
4. `CorpsHub.tsx:158, 163` et `CorpsHubVide.tsx:37` · textes en `av-tel-non` · retirer la classe · règles lisibles au téléphone.
5. `src/app/sitemap.ts:956` · commentaire « répond 404 » · « répond 200 en noindex » · vérité du code.

---

#### `/fr/avis/[slug]` · clé `avis-fiche` (allumée) · vérifié par le code, non rendu

**Notes : SEO 9/10 · GEO 9,5/10.** Fiche fidèle ; `og:type article` perdu, description finie par « … ».

| Élément                       | Ancienne                                                                     | 2027                                                                        | Verdict                                                              |
| ----------------------------- | ---------------------------------------------------------------------------- | --------------------------------------------------------------------------- | -------------------------------------------------------------------- |
| title                         | « <titre> — avis de <auteur> · Axion-IA.com » (`avis/[slug]/page.tsx:87-89`) | « <titre> · avis de <auteur> · Axion-IA.com » (`_v2027/meta-2027.ts:51-53`) | mieux : « — » remplacé par « · » ; longueur non bornée dans les deux |
| description                   | 155 premiers caractères de l'avis                                            | 154 caractères + « … » (`meta-2027.ts:54`)                                  | dégradé : finit par « … »                                            |
| canonical / robots / hreflang | index ; 404 sans avis publié                                                 | index écrit à la main (`INDEXABLE`, `meta-2027.ts:57`) ; même 404           | égal                                                                 |
| Open Graph et Twitter         | `ogType: "article"` (`page.tsx:96`)                                          | `ogType` absent, donc `website`                                             | PERDU : `og:type article`                                            |
| H1                            | titre de l'avis ou « Avis de <auteur> »                                      | identique                                                                   | égal                                                                 |
| JSON-LD                       | `Review` (`reviewToJsonLd`), BreadcrumbList                                  | identique (`CorpsFiche.tsx:52-59`)                                          | égal                                                                 |
| fil d'Ariane                  | visible + JSON-LD                                                            | Accueil, Avis clients, auteur                                               | égal                                                                 |
| liens internes                | prestation, facettes ≥ 3 avis, hub, charte, dépôt                            | les mêmes (`CorpsFiche.tsx:98-160`)                                         | égal                                                                 |
| contenu                       | réponse courte, avis, réponse d'Axion-IA.com, contexte                       | les mêmes blocs                                                             | égal                                                                 |
| plans du site                 | `sitemap-avis.xml`                                                           | identique                                                                   | égal                                                                 |

**Perdu ou dégradé** : `og:type article` ; description finie par « … » (refusée par la norme N6) ; title sans borne de longueur.
**Gagné** : séparateur « · », date de publication avec `time[datetime]`, badge « Expérience vérifiée ».
**GEO** : réponse directe citable (« <auteur> attribue la note de x/5 à Axion-IA.com pour … »), date visible, prestation nommée et liée.
**Visuel avant le texte** : rien à changer.

**Plan de correction** (conseillé)

1. `src/app/[locale]/avis/_v2027/meta-2027.ts:48-56` · sans `ogType` · ajouter `ogType: "article"` · Open Graph rendu.
2. `meta-2027.ts:54` · coupe à 154 + « … » · couper à la dernière phrase ou au dernier mot entier sous 155, sans « … » · description propre.
3. `meta-2027.ts:51-53` · titre libre · si le title dépasse 60, servir `Avis de ${auteur} · Axion-IA.com`.

---

#### `/fr/avis/ville|secteur|service|departement/[…]` · clé `avis-facette` (allumée) · vérifié par le code, non rendu

**Notes : SEO 9,5/10 · GEO 9/10.** Seuil de 3 avis respecté dans les deux versions ; rien de perdu.

| Élément      | Ancienne                                                                   | 2027                                                       | Verdict |
| ------------ | -------------------------------------------------------------------------- | ---------------------------------------------------------- | ------- |
| statut       | 404 sans avis publié ou sous 3 avis (`avis/ville/[ville]/page.tsx:60, 71`) | identique (test avant l'interrupteur)                      | égal    |
| title        | « Avis clients Axion-IA.com à <Ville> »                                    | identique (`:42`)                                          | égal    |
| description  | « … implémentation et accompagnement IA. »                                 | « … mise en place et accompagnement IA. »                  | égal    |
| robots       | index                                                                      | index écrit à la main (`meta-2027.ts:43`)                  | égal    |
| JSON-LD      | CollectionPage                                                             | CollectionPage (`CorpsFacette.tsx:43-52`) + BreadcrumbList | égal    |
| fil d'Ariane | visible + JSON-LD                                                          | Accueil, Avis clients, facette                             | égal    |
| note moyenne | seulement à partir de 5 avis                                               | identique                                                  | égal    |

**Perdu ou dégradé** : phrase sous le H1 masquée au téléphone (`introTel`, `CorpsFacette.tsx:62`).
**Gagné** : compteur d'avis en chiffre, bouton de dépôt.
**GEO** : réponse directe présente (masquée au téléphone) ; entités : ville ou secteur nommé.
**Visuel avant le texte** : la liste d'avis est le contenu ; garder la phrase d'introduction complète.
**Plan de correction** : celui du hub (ligne 1) s'applique.

---

#### `/fr/avis/charte` · clé `avis-charte` (allumée)

**Notes : SEO 9,5/10 · GEO 8/10.** Texte gardé mot pour mot et même enrichi ; manque une date visible, et la phrase sous le H1 est masquée au téléphone.

| Élément                       | Ancienne                                                   | 2027                                                                           | Verdict                                                      |
| ----------------------------- | ---------------------------------------------------------- | ------------------------------------------------------------------------------ | ------------------------------------------------------------ |
| title (longueur)              | « Comment nous contrôlons les avis · Axion-IA.com » (47)   | identique                                                                      | égal                                                         |
| description (longueur)        | 156                                                        | 156                                                                            | égal                                                         |
| canonical / robots / hreflang | `index, follow`                                            | `index, follow, max-video-preview:-1, max-image-preview:large, max-snippet:-1` | égal en effet ; écrit à la main                              |
| Open Graph et Twitter         | carte de page                                              | identique                                                                      | égal                                                         |
| H1                            | « Comment nous contrôlons les avis »                       | identique                                                                      | égal                                                         |
| plan des titres               | 10 H2                                                      | 4 H2, 10 H3 (les dix rubriques)                                                | dégradé léger : rubriques passées en H3                      |
| JSON-LD                       | WebPage, BreadcrumbList (2 niveaux)                        | WebPage, BreadcrumbList (3 niveaux, avec « Avis clients »)                     | égal                                                         |
| fil d'Ariane                  | Accueil, charte                                            | Accueil, Avis clients, charte                                                  | mieux ; mais lie `/fr/avis` même quand elle est en `noindex` |
| liens internes de `<main>`    | 2 distincts                                                | 5 distincts                                                                    | mieux                                                        |
| mots de `<main>`              | 551 / 551                                                  | 687 / 232                                                                      | mieux en indexable (+25 %)                                   |
| FAQ visibles                  | 0                                                          | 0 (10 `<details>` de rubriques)                                                | égal                                                         |
| images                        | 0                                                          | 3 décoratives                                                                  | égal                                                         |
| plans du site                 | `pages.xml`                                                | `pages.xml`                                                                    | égal                                                         |
| `llms.txt`                    | citée dans la ligne « Avis clients » quand il y a des avis | identique                                                                      | égal                                                         |

**Chiffre du relevé expliqué** : 687 mots dont 232 visibles. Les dix rubriques sont dans des `<details>` (texte repris de `src/lib/reviews/charte-rubriques.ts`, source unique avec l'ancienne page). Au téléphone elles sont repliées ; à l'ordinateur la feuille les ouvre toutes. Rien n'est retiré : les dix titres de l'ancienne page sont tous là.

**« Meta robots écrite à la main »** : confirmé. `avis/_v2027/meta-2027.ts:6-12` définit `INDEXABLE` et `:72` le pose sur la charte et le dépôt (`metaStatique2027`). L'effet est neutre (ces directives sont les valeurs par défaut), mais la norme N7 interdit de redéclarer `robots` dans une page, et ces deux pages diffèrent du reste du site.

**Perdu ou dégradé**

- Dix H2 à valeur de recherche (« Qui peut déposer un avis », « Pourquoi un avis peut être refusé », « Modifier ou retirer son avis »…) passés en H3 dans des `<summary>`.
- « En bref » de 23 mots (attendu 25 à 60), masqué au téléphone (`CorpsCharte.tsx:37-38`, `introTel="Nos règles, en clair."`).
- Les descriptions des « quatre règles » sont masquées au téléphone (`CorpsCharte.tsx:53`, `av-tel-non`).
- Aucune date de mise à jour visible (le JSON-LD porte `dateModified` 2026-11-11).

**Gagné** : résumé « L’essentiel en quatre règles », sommaire, trois liens de plus, 136 mots indexables en plus.

**GEO** : règles en phrases autonomes (très citables) ; pas de date visible ; `WebPage` relié à `/#organization` ; aucun `speakable` (comme avant).

**Visuel avant le texte** : la page est le bon exemple de la famille : résumé en tuiles, détail en `<details>`. Il manque seulement la phrase complète sous le H1 et la date.

**Plan de correction**

1. `src/app/[locale]/avis/_v2027/commun.tsx:64-67` (commun aux avis) · phrase masquée sous 768 px · phrase affichée partout · GEO +0,5.
2. `src/app/[locale]/avis/_v2027/CorpsCharte.tsx:37` · intro de 23 mots · « Nos règles, en clair : qui peut déposer un avis sur Axion-IA.com, comment chaque avis est relu, ce qui est publié, dans quel ordre et pendant combien de temps. » (29 mots) · GEO +0,5.
3. `CorpsCharte.tsx:60` (au-dessus des dix rubriques) · aucune date · « Mis à jour le <time datetime="2026-11-11">11 novembre 2026</time> » lu depuis la même source que `dateModified` (`dateRoute("/avis/charte")`) · GEO +1.
4. `CorpsCharte.tsx:53` · `<span className="av-tel-non">{r.d}</span>` · retirer la classe · règles lisibles au téléphone.
5. `src/app/[locale]/avis/_v2027/meta-2027.ts:43, 57, 72` · `robots: INDEXABLE` · retirer (laisser le `robots` du gabarit) · conforme à N7.

---

#### `/fr/avis/deposer` · clé `avis-deposer` (allumée)

**Notes : SEO 9,5/10 · GEO 8/10.** Formulaire gardé ; mêmes deux défauts que la charte (phrase courte et masquée, pas de date).

| Élément                       | Ancienne                                       | 2027                                                                                 | Verdict                                             |
| ----------------------------- | ---------------------------------------------- | ------------------------------------------------------------------------------------ | --------------------------------------------------- |
| title (longueur)              | « Déposer un avis client · Axion-IA.com » (37) | identique                                                                            | égal                                                |
| description (longueur)        | 152                                            | 141                                                                                  | égal                                                |
| canonical / robots / hreflang | `index, follow`                                | `index, follow, max-video-preview:-1, max-image-preview:large, max-snippet:-1`       | égal en effet ; écrit à la main (`meta-2027.ts:72`) |
| Open Graph et Twitter         | carte de page                                  | identique                                                                            | égal                                                |
| H1                            | « Déposer un avis »                            | identique                                                                            | égal                                                |
| plan des titres               | 1 H2                                           | 2 H2                                                                                 | égal                                                |
| JSON-LD                       | WebPage (speakable), BreadcrumbList            | identique ; la description du nœud est maintenant celle de la meta                   | mieux                                               |
| fil d'Ariane                  | Accueil, Déposer un avis                       | identique (+ « Avis clients » seulement si le hub a des avis, `CorpsDeposer.tsx:33`) | mieux                                               |
| liens internes de `<main>`    | 2 distincts                                    | 4 distincts                                                                          | mieux                                               |
| mots de `<main>`              | 420 / 420                                      | 443 / 363                                                                            | égal                                                |
| FAQ visibles                  | 0                                              | 0                                                                                    | égal                                                |
| images                        | 1 (QR) avec alt                                | 3 (QR avec alt, 2 décoratives)                                                       | égal                                                |
| plans du site                 | `pages.xml`                                    | `pages.xml`                                                                          | égal                                                |
| `llms.txt`                    | absente                                        | absente                                                                              | égal                                                |

**Perdu ou dégradé**

- Description : « authenticité contrôlée, conforme RGPD » retiré.
- « En bref » de 18 mots, masqué au téléphone (`CorpsDeposer.tsx:37-38`).
- Texte des trois étapes et paragraphe « Nous publions les avis positifs comme négatifs » masqués au téléphone (`CorpsDeposer.tsx:50, 55`).
- Aucune date visible.

**Gagné** : précisions facultatives repliées, bloc « Voir aussi », fil conditionnel qui évite un lien vers un hub vide.

**GEO** : réponse directe présente mais courte ; `speakable` vise `h1` et `[data-answer]`, tous deux présents dans le HTML relevé ; pas de date visible. Page de formulaire : enjeu GEO faible.

**Visuel avant le texte** : le formulaire d'abord est juste ; la phrase d'introduction complète tient en deux lignes et doit rester affichée.

**Plan de correction**

1. `src/app/[locale]/avis/_v2027/commun.tsx:64-67` (commun) · GEO +0,5.
2. `src/app/[locale]/avis/deposer/_v2027/CorpsDeposer.tsx:37` · intro de 18 mots · « Votre retour compte. Partagez votre expérience avec Axion-IA.com : chaque avis est relu à la main par notre équipe avant publication, qu’il soit positif ou critique. » (26 mots) · GEO +0,5.
3. `CorpsDeposer.tsx:50, 55` · classes `av-tel-non` · retirer · texte lisible au téléphone.
4. `meta-2027.ts:72` · `robots: INDEXABLE` · retirer.

---

#### `/fr/avis/donner/[id]/[jeton]` et `/fr/avis/collaborateur/[id]/[jeton]` · clés `avis-donner`, `avis-collaborateur` (allumées) · vérifié par le code, non rendu

**Notes : SEO 10/10 · GEO sans objet.** Pages à jeton correctement fermées ; la 2027 ajoute une protection.

| Élément                   | Ancienne                                                         | 2027                                            | Verdict                                     |
| ------------------------- | ---------------------------------------------------------------- | ----------------------------------------------- | ------------------------------------------- |
| title                     | « Donner votre avis · Axion-IA.com »                             | identique, en `absolute` (`meta-2027.ts:80-85`) | égal                                        |
| robots                    | `noindex, nofollow, nocache` (`donner/[id]/[jeton]/page.tsx:37`) | identique                                       | égal                                        |
| referrer                  | non posé                                                         | `no-referrer`                                   | mieux : le jeton ne fuit plus par l'en-tête |
| JSON-LD, fil d'Ariane     | aucun                                                            | aucun (`HeroAvis` sans `fil`, `commun.tsx:49`)  | égal                                        |
| plans du site, `llms.txt` | absentes                                                         | absentes                                        | égal                                        |

**Perdu ou dégradé** : rien. **Gagné** : `referrer: no-referrer`. **GEO** : sans objet. **Visuel avant le texte** : sans objet.

---

#### `/fr/podcast` · clé `podcast` (éteinte)

**Notes : SEO 9,5/10 · GEO 9/10.** Nettement meilleure que l'ancienne ; un mot utile (« gratuit ») retiré sans obligation.

| Élément                       | Ancienne                                                                     | 2027                                                                                     | Verdict                                 |
| ----------------------------- | ---------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- | --------------------------------------- |
| title (longueur)              | « Podcast dirigeant · tournage gratuit dans vos locaux · Axion-IA.com » (67) | « Podcast dirigeants : tournage chez vous · Axion-IA.com » (54)                          | mieux : 67 → 54 ; « gratuit » retiré    |
| description (longueur)        | 152, finie par « … »                                                         | 153                                                                                      | mieux                                   |
| canonical / robots / hreflang | index, fr + x-default                                                        | identique                                                                                | égal                                    |
| Open Graph et Twitter         | carte de page                                                                | identique                                                                                | égal                                    |
| H1                            | « Votre podcast d'entreprise, tourné chez vous »                             | « Votre podcast, tourné chez vous »                                                      | dégradé léger : « d'entreprise » retiré |
| plan des titres               | 4 H2                                                                         | 5 H2                                                                                     | égal                                    |
| JSON-LD                       | WebPage (speakable), BreadcrumbList                                          | WebPage (speakable sur `#hero-heading` et `[data-en-bref]`), BreadcrumbList, FAQPage (5) | mieux                                   |
| fil d'Ariane                  | Accueil, Podcast                                                             | Accueil, Podcast dirigeants                                                              | égal                                    |
| liens internes de `<main>`    | 1 distinct                                                                   | 3 distincts                                                                              | mieux, encore maigre                    |
| mots de `<main>`              | 246 / 246                                                                    | 350 / 260                                                                                | mieux                                   |
| FAQ visibles                  | 0                                                                            | 5 en `<details>`, identiques au JSON-LD                                                  | mieux                                   |
| images                        | 0                                                                            | 3 décoratives                                                                            | égal                                    |
| plans du site                 | `pages.xml`                                                                  | `pages.xml`                                                                              | égal                                    |
| `llms.txt`                    | absente                                                                      | absente                                                                                  | égal                                    |

**Perdu ou dégradé**

- Mot « gratuit » retiré du title, de la description (« Gratuit, sans contrepartie ») et du texte, remplacé par « Aucun achat n’est demandé » (`podcast/_v2027/contenu-2027.ts:3`). Le mot est AUTORISÉ par décision de Will : rien n'obligeait à le retirer, et c'est le mot que tape un dirigeant.
- H1 : « d'entreprise » retiré.
- H2 « Ce qui est compris » retiré (la liste reste, en trois pictos sans titre).
- Réponses de FAQ très courtes : 26, 16, 20, 10, 18 mots (attendu 40 à 60).
- Liens : aucun vers la Journée IA ni vers une prestation.
- Pas de lieu : la réponse « Dans quelles villes venez-vous ? » ne dit ni « partout en France » ni une zone (choix écrit dans `contenu-2027.ts:3-4`).

**Gagné** : title et description dans les bornes, « En bref » de 37 mots, FAQPage, date « 19 décembre 2026 » visible avec `time[datetime]` et `dateModified`.

**GEO** : réponse directe conforme ; 5 questions visibles ; date visible ; page d'offre absente de `llms.txt` et de `llms-full.txt` ; faits citables peu chiffrés (ni durée, ni zone).

**Visuel avant le texte** : remettre « gratuit » dans la pastille du héros et dans la question « Faut-il acheter quelque chose ? » ; allonger les réponses dans leurs `<details>` (rien ne s'ajoute à l'écran).

**Plan de correction**

1. `src/app/[locale]/podcast/_v2027/contenu-2027.ts:10` · « Podcast dirigeants : tournage chez vous · Axion-IA.com » · « Podcast d’entreprise : tournage chez vous · Axion-IA.com » (56) · mot-clé de l'ancien H1 rendu.
2. `contenu-2027.ts:12` · description sans « gratuit » · « Axion-IA.com vient tourner un épisode de podcast avec vous, dans vos locaux. Gratuit : vous repartez avec la vidéo et l’audio, libres d’usage. » (≈ 143) · SEO 10.
3. `contenu-2027.ts:15` · `{ avant: "Votre podcast, tourné ", accent: "chez vous" }` · `{ avant: "Votre podcast d’entreprise, tourné ", accent: "chez vous" }` · H1 rendu.
4. `contenu-2027.ts:63-64` · « Non. Aucun achat n’est demandé pour le tournage d’un épisode. » · « Non. Le tournage est gratuit : Axion-IA.com vient dans vos locaux avec le matériel, monte l’épisode et vous remet la vidéo et l’audio, libres d’usage. Aucun achat n’est demandé, ni avant ni après le tournage. » (≈ 40 mots) · GEO +0,5.
5. `contenu-2027.ts:71-74` · 2 liens · ajouter `{ href: "/fr/journee-ia", nom: "La Journée IA" }` · maillage.
6. `src/app/_llms/llms-txt-court.ts:147-151` (bloc des liens) · podcast absent · ajouter « - [Podcast d’entreprise](https://axion-ia.com/fr/podcast): tournage gratuit d’un épisode dans les locaux du dirigeant ; vidéo et audio remis, libres d’usage. » · GEO +0,5.

---

#### `/fr/ils-parlent-de-nous` et `/fr/ils-parlent-de-nous/[slug]` · clé `ils-parlent-de-nous` (éteinte)

**Notes : SEO 10/10 · GEO sans objet.** 404 voulue dans les deux états ; rien n'est exposé.

| Élément                   | Ancienne            | 2027                | Verdict |
| ------------------------- | ------------------- | ------------------- | ------- |
| statut                    | 404                 | 404                 | égal    |
| robots                    | `noindex, nofollow` | `noindex, nofollow` | égal    |
| JSON-LD, H1, liens        | aucun               | aucun               | égal    |
| plans du site, `llms.txt` | absente             | absente             | égal    |

**La condition, en deux temps.**

- État A (clé « ancienne ») : `ils-parlent-de-nous/page.tsx:33` appelle `notFound()` pour tout visiteur hors aperçu admin. Page nouvelle de la refonte : il n'existe pas d'ancienne version.
- État N (clé « nouvelle ») : `page.tsx:34-38` répond encore 404 tant qu'aucun passage réel n'existe (décision D5). Or `src/content/ils-parlent-de-nous.ts:89` : `PASSAGES = []`. La fiche `[slug]` a `dynamicParams = false` (`[slug]/page.tsx:20`) et aucun slug : 404 aussi.
- Indexation : même ouverte, le hub reste `noindex, nofollow` sous 3 passages (`SEUIL_INDEXATION = 3`, `ils-parlent-de-nous.ts:92` ; `_v2027/meta-2027.ts:25`).

**Perdu ou dégradé** : rien.
**Gagné** : rien pour l'instant.
**GEO** : sans objet.
**Visuel avant le texte** : sans objet.

**À corriger avant la première publication (pas avant)**

1. `ils-parlent-de-nous/_v2027/meta-2027.ts:31-33` · suffixe « · Ils parlent de nous · Axion-IA.com » (37 caractères), titre du passage coupé à 23 caractères + « … » · suffixe « · Axion-IA.com » seul, titre coupé au mot entier sous 45 · title lisible.
2. `meta-2027.ts:38` · description finie par « … » · coupe à la phrase.
3. `meta-2027.ts:25` · `{ index: false, follow: false }` sous 3 passages · `{ index: false, follow: true }` (les liens vers la presse et vers le site restent suivis).
4. Ajouter la clé à `routing.pathnames` et au plan du site au moment de l'ouverture (annoncé dans `page.tsx:12`).

---

#### `/fr/visibilite-entreprise` · clé `visibilite-entreprise` (éteinte)

**Notes : SEO 7,5/10 · GEO 9/10.** Plus claire et plus honnête, mais elle perd 41 % de son texte, ses liens vers les secteurs et trois types de données.

| Élément                       | Ancienne                                                                                                | 2027                                                                                        | Verdict                         |
| ----------------------------- | ------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- | ------------------------------- |
| title (longueur)              | « Votre entreprise présentée sur Axion-IA.com · Axion-IA.com » (58, marque doublée)                     | « Votre entreprise présentée sur Axion-IA.com » (43)                                        | mieux : marque une seule fois   |
| description (longueur)        | 130                                                                                                     | 130                                                                                         | égal                            |
| canonical / robots / hreflang | index, fr + x-default                                                                                   | identique                                                                                   | égal                            |
| Open Graph et Twitter         | carte de page                                                                                           | identique                                                                                   | égal                            |
| H1                            | « Votre entreprise présentée sur Axion-IA.com »                                                         | identique                                                                                   | égal                            |
| plan des titres               | 7 H2, 6 H3                                                                                              | 4 H2                                                                                        | dégradé : 3 H2 perdus           |
| JSON-LD                       | CollectionPage (`primaryImageOfPage`), ItemList (1 élément), 3 ImageObject, BreadcrumbList, FAQPage (2) | CollectionPage (sans `primaryImageOfPage`), BreadcrumbList (3 niveaux), FAQPage (3)         | PERDU : ItemList, 3 ImageObject |
| fil d'Ariane                  | Accueil, Visibilité entreprise                                                                          | Accueil, La Journée IA, Visibilité entreprise                                               | mieux : rattachée à l'offre     |
| liens internes de `<main>`    | 65 distincts                                                                                            | 8 distincts                                                                                 | PERDU : 57 cibles               |
| mots de `<main>`              | 427 / 404                                                                                               | 251 / 224                                                                                   | PERDU : −41 %                   |
| FAQ visibles                  | 2                                                                                                       | 3, identiques au JSON-LD                                                                    | mieux                           |
| images                        | 13 avec alt                                                                                             | 3 décoratives                                                                               | dégradé : plus d'image décrite  |
| plans du site                 | `pages.xml`, `sitemap-images-services.xml`                                                              | `pages.xml` ; l'entrée du plan d'images reste alors que les photos ne sont plus sur la page | dégradé                         |
| `llms.txt`                    | absente                                                                                                 | absente                                                                                     | égal                            |

**Chiffres confirmés par le code.**

- `ItemList` : retiré exprès (`visibilite-entreprise/_v2027/jsonld-2027.ts:1`, « d'une seule entrée… aucune valeur »). L'ancien le fabriquait à `page.tsx:121`. Un ItemList d'un élément n'apporte rien : retrait défendable, compté −0,5.
- 3 `ImageObject` : ils venaient de `buildPageImageGraphJsonLd` (`page.tsx:135`) ; deux décrivaient des photos Unsplash (crédits visibles dans l'ancienne page), cas visé par la décision ouverte D-A0 de la norme (licence déclarée sur des photos de banque). Les photos ne sont plus sur la page : le retrait est cohérent. Compté −0,5.
- 65 → 8 liens : 51 des liens perdus visaient `/fr/formations/par-ville/<ville>`, pages toujours en `noindex` (`src/lib/seo-noindex-routes.ts:95`). Leur retrait est un gain. La vraie perte : les 10 liens vers `/fr/secteurs/...` et le lien `/fr/contact` répété.

**Perdu ou dégradé**

- H2 retirés : « Une présentation, avec un lien vers votre site », « Ce que vous obtenez », « Des secteurs pour tous les métiers », « Partout en France, près de chez vous », « Parlons-en, sans engagement ».
- Liens perdus : 10 secteurs (« Comptabilité & finance », « BTP & immobilier », « Santé & médecine »…).
- Mention « Partout en France » absente de la page 2027.
- Réponses de FAQ très courtes : 12, 12 et 15 mots.
- `sitemap-images-services.xml` annonce encore des images pour cette URL (relevé `sm/_sitemap-images-services.xml.txt`) alors que la version 2027 n'en montre plus.

**Gagné** : title sans marque doublée, fil rattaché à la Journée IA, « En bref » de 33 mots, date visible (19 décembre 2026), question « Cela fait-il partie de la Journée IA ? », liens nus `/fr/appel` (sans `?depuis=`).

**GEO** : réponse directe conforme ; entité et offre cohérentes (avantage de la Journée IA, accord écrit, article 37.1 des CGV cité et lié) ; date visible ; aucun prix (correct) ; faits peu nombreux.

**Visuel avant le texte** : remettre les 10 secteurs comme une rangée de pastilles sous « Pour aller plus loin » (une ligne à l'ordinateur, défilement au téléphone) et une phrase « Partout en France » dans le dernier écran ; allonger les trois réponses dans leurs `<details>`.

**Plan de correction**

1. `src/app/[locale]/visibilite-entreprise/_v2027/contenu-2027.ts:56-76` (`TUILES`) · 4 tuiles · ajouter une liste `SECTEURS` de 10 liens `/fr/secteurs/<clé>` (mêmes cibles que `page.tsx:413` et suivantes), rendue en pastilles dans `Corps.tsx` · SEO +0,5.
2. `contenu-2027.ts:80-93` · réponses de 12 à 15 mots · ex. question 1 : « Votre entreprise est présentée sur Axion-IA.com, avec son nom, son activité et un lien vers votre site. La présentation est rédigée après la Journée IA et vous la relisez avant toute mise en ligne. Rien n’est publié sans votre accord écrit. » (≈ 42 mots, à valider par Will sur le fond) · SEO +0,5, GEO +0,5.
3. `contenu-2027.ts:101` · « Un échange, en visio ou par téléphone, gratuit et sans engagement. » · ajouter « Partout en France. » · mention rendue.
4. Plan d'images : retirer `/visibilite-entreprise` du manifeste lu par `sitemap-images-services.xml` au moment de l'allumage (`src/lib/seo/page-images.ts:473`, entrée `path: "/visibilite-entreprise"`) · plan d'images juste.
5. `_v2027/jsonld-2027.ts:6-15` · `type: "CollectionPage"` sans liste · `type: "WebPage"` (la page n'est plus une collection) · type juste.

---

#### `/fr/recherche` · clé `recherche` (allumée)

**Notes : SEO 9,5/10 · GEO sans objet.** Page technique correcte : `noindex, follow`, hors plan du site.

| Élément                       | Ancienne                                                          | 2027                                                              | Verdict                                                  |
| ----------------------------- | ----------------------------------------------------------------- | ----------------------------------------------------------------- | -------------------------------------------------------- |
| title (longueur)              | « Recherche · articles, villes, services IA · Axion-IA.com » (56) | « Recherche : articles, villes, services IA · Axion-IA.com » (56) | égal                                                     |
| description (longueur)        | 88                                                                | 112                                                               | mieux (page non indexée)                                 |
| canonical / robots / hreflang | `noindex, follow`                                                 | `noindex, follow` (`recherche/_v2027/meta-2027.ts:19`)            | égal                                                     |
| H1                            | « Trouver dans la base de connaissances »                         | « Que cherchez-vous ? »                                           | égal                                                     |
| plan des titres               | 0 H2                                                              | 2 H2                                                              | mieux                                                    |
| JSON-LD                       | BreadcrumbList                                                    | WebPage + BreadcrumbList                                          | égal (nœud ajouté sans utilité sur une page non indexée) |
| fil d'Ariane                  | visible + JSON-LD                                                 | identique                                                         | égal                                                     |
| liens internes de `<main>`    | 2 distincts                                                       | 21 distincts                                                      | mieux                                                    |
| mots de `<main>`              | 39 / 39                                                           | 136 / 99                                                          | mieux                                                    |
| plans du site                 | exclue (`sitemap.ts:251`)                                         | exclue                                                            | égal                                                     |
| `llms.txt`                    | absente                                                           | absente                                                           | égal                                                     |

**Perdu ou dégradé**

- 6 liens de suggestion vers `/fr/recherche?q=...` (« Journée IA », « Formation IA », « AI Act », « Tarifs », « Audit », « Lyon ») : liens suivis vers des pages de résultats non indexées. Petit gaspillage d'exploration.
- Rien d'autre.

**Gagné** : 12 entrées vers les pages qui comptent (Journée IA, formations, audit, tarifs, FAQ, secteurs, régions, blog, glossaire, guide), lien nu `/fr/appel`.

**GEO** : sans objet (page non indexée). Le `SearchAction` du `WebSite` pointe toujours ici.

**Visuel avant le texte** : sans objet.

**Plan de correction** (conseillé) : 1. `src/app/[locale]/recherche/_v2027/Corps.tsx:80` · `<Link href={`/fr/recherche?q=…`}>` · ajouter `rel="nofollow"` sur ces six liens · exploration épargnée.

---

#### Flux RSS et plans du site (hors interrupteur, identiques dans les deux états)

- `/fr/blog/feed.xml` et `/fr/actualites/feed.xml` : 200 dans les deux états, vides ici (base factice ; `blog/feed.xml/route.ts:42` rend `[]` sous `stub.invalid`). Ce sont des routes à part : la refonte ne les touche pas. Le flux du blog suit la même règle que le plan (`ARTICLE_PLAN_BLOG_WHERE`, `articleEstAuPlanBlog`), 30 éléments, auteur Williams Jullin en `dc:creator`.
- Défaut hérité à vérifier en base (non vérifié) : `<description>` du flux = `t.excerpt ?? ""` (`blog/feed.xml/route.ts`, bloc `<item>`), sans repli sur la meta description. Or `blog/[slug]/page.tsx:497-499` note que l'extrait était vide sur 126 articles. Si c'est encore vrai, ces éléments de flux ont une description vide. Correction : même repli que la page (`chapoDeRepli(t.excerpt, t.metaDescription)`).
- Autodécouverte du flux : `alternate` RSS présent sur `/fr/blog`, `/fr/blog/page/2`, `/fr/blog/categorie`, les rubriques et `/fr/actualites` dans les deux états ; sur l'article et la brève par le code (`rssFeed`).
- `sitemap-blog.xml` : articles et guides indexables, lastmod à l'heure près, rubriques non vides (`sitemap.ts:1195-1312`). Les cinq gabarits de facettes (`:1276-1309`) n'émettent rien (`BLOG_POSTS` vide) mais annonceraient des URL redirigées en 308 si un article de fichier revenait : à retirer avec le code mort.
- `sitemap-images-blog.xml` : même filtre que le plan du blog. Il déclare, pour un article sans photo, l'illustration de rubrique. La page 2027 ne l'affiche plus : voir le bloc de l'article, correction 1.
- `pages.xml` contient bien `/fr/blog`, `/fr/blog/categorie`, `/fr/actualites`, `/fr/galerie`, `/fr/podcast`, `/fr/visibilite-entreprise`, `/fr/avis/charte`, `/fr/avis/deposer` ; pas `/fr/avis` (aucun avis), pas `/fr/recherche`, pas `/fr/ils-parlent-de-nous`. Conforme aux robots de chaque page.

#### Corrections communes à la famille

1. **`?depuis=` sur les boutons d'appel.** Source unique : `src/components/pages-2027/socle/BoutonAppel.tsx:23`. Touche `/fr/blog`, `/fr/blog/page/N`, rubriques, article, actualités, brève, galerie et fiche. Servir `/fr/appel` nu. Une ligne, effet sur huit gabarits.
2. **Phrase sous le H1 masquée au téléphone sur toutes les pages d'avis.** `src/app/[locale]/avis/_v2027/commun.tsx:64-67` et `public/refonte/pages/avis.css:20-22` (`.av-tel-non { display: none }`). La norme N12 interdit qu'une bascule téléphone/ordinateur masque la phrase sous le H1 ou plus de 6 mots. Afficher `intro` partout, retirer `introTel` et la classe sur les textes de contenu (`CorpsCharte.tsx:53`, `CorpsDeposer.tsx:50, 55`, `CorpsHubVide.tsx:37`, `CorpsHub.tsx:102, 158, 163`).
3. **`robots` écrit à la main.** `avis/_v2027/meta-2027.ts:6-12` (posé lignes 34, 43, 57, 72) et `ils-parlent-de-nous/_v2027/meta-2027.ts:6-12` (ligne 41). Sans effet aujourd'hui, mais contraire à N7 : laisser le `robots` du gabarit et ne redéclarer que les cas `noindex`.
4. **Descriptions finies par « … ».** `avis/_v2027/meta-2027.ts:54`, `ils-parlent-de-nous/_v2027/meta-2027.ts:38`. Couper à la phrase.
5. **Réponses de FAQ trop courtes** (attendu 40 à 60 mots) : podcast, visibilité entreprise, deux réponses des actualités, trois réponses communes des rubriques. Les allonger dans leurs `<details>` ne change pas l'écran.
6. **Code mort des facettes du blog** : `blog/_v2027/CorpsFacette.tsx`, `facettes.ts`, la fonction `facettesLiables` (`blog/_v2027/Corps.tsx:118-129`), les cinq routes et les cinq gabarits du plan (`sitemap.ts:1276-1309`), tant que `next.config.ts:507-511` redirige ces URL.
7. **Mot interdit « Axion IA SAS »** visible sur les fiches de galerie (`galerie/[slug]/page.tsx:469` et `:567`).
8. **Date de mise à jour visible** sur `/fr/avis/charte` et `/fr/avis/deposer`, tirée de la même source que le `dateModified` déjà émis.

#### Régressions bloquantes de la famille

**Pages DÉJÀ allumées (en ligne) : à corriger maintenant**

1. `blog-article` : l'image déclarée dans `BlogPosting.image` et dans `sitemap-images-blog.xml` n'est plus l'image affichée pour les articles sans photo (`blog/_v2027/CorpsArticle.tsx:324-329` face à `blog/[slug]/page.tsx:531`). Tous les articles sont concernés par le rendu 2027 (`BLOG_POSTS` vide). Vérifié par le code, non rendu.
2. `blog-article` : corps replié au téléphone avec des ancres de sommaire posées sur le `<details>` (`CorpsArticle.tsx:134`) ; FAQ du corps fermée sur l'écran indexé. Non bloquant pour l'indexation, à corriger pour la lecture.
3. `blog` : title de la pagination à 66 caractères (`blog/_v2027/meta-2027.ts:10`).
4. `avis`, `avis-charte`, `avis-deposer`, `avis-facette` : phrase sous le H1 en `display:none` au téléphone (`avis/_v2027/commun.tsx:64`, `avis.css:20-22`).
5. `galerie` : six H2 de rubrique et leurs introductions sortis du hub ; `CollectionPage.name` et `description` restés ceux de l'ancienne page (`galerie/page.tsx:798-799`).
6. Toutes les pages allumées du blog et de la galerie : `?depuis=` (`BoutonAppel.tsx:23`).

**Pages éteintes : à corriger AVANT allumage**

1. `blog-rubrique` (`/fr/blog/categorie`) : title de 67 caractères (`meta-2027.ts:55`), 3 questions sur 5 retirées, −45 % de texte, page sans lien entrant depuis le blog.
2. `blog-rubrique` (`/fr/blog/categorie/[slug]`) : les 5 questions métier de chaque rubrique retirées, niveau « Catégories » du fil retiré, ancre « Voir la prestation » identique sur 5 pages, −38 % de texte, ItemList émis vide, lien possible vers une redirection (`CorpsRubrique.tsx:76`).
3. `actualite` : `LiensCommerciaux` et questions associées absents du rendu 2027 (`actualites/[slug]/page.tsx:344`).
4. `visibilite-entreprise` : −41 % de texte, 10 liens vers les secteurs perdus, mention « Partout en France » perdue, entrée du plan d'images à retirer.
5. `podcast` : rien de bloquant ; remettre « gratuit » et « d'entreprise » avant d'allumer (aucune obligation de les avoir retirés).
6. `actualites` : rien de bloquant.
7. `blog-facette` : ne pas allumer en l'état ; l'allumage ne change rien (URL redirigées). Décider le retrait du code ou la réouverture.
8. `ils-parlent-de-nous` : ne pas allumer tant que `PASSAGES` est vide (la page resterait en 404) ; corriger le title des fiches avant la première publication.

**Non vérifié**

- État réel de la production : site non joignable (drapeau `BLOG_GABARITS_V2`, existence des fiches de galerie liées, nombre d'avis publiés, longueur réelle des titles et descriptions des articles).
- Rendu des articles, brèves, fiches de galerie, fiches et facettes d'avis, pages à jeton : base factice, constats tirés du code seul.
- Vitesse et poids : serveur de dev.
- Extrait vide dans les flux RSS : dépend de la base.

---

### 3.7 Pages de confiance, légales et techniques

Sources : le relevé (états A et N, serveur de dev, base factice, sans JavaScript) et code du dépôt `axion-ia` au commit 16f1d551. État des clés lu dans `src/lib/refonte/pages.ts`.
Limites qui jouent ici : pages à jeton ou connectées non rendues (lecture du code seule) ; corps de la page 404 non présent dans le HTML sans JavaScript en dev ; `mots visibles` du relevé compte l'attribut `open` seulement, alors que `public/refonte/pages/legal.css:209-214` déplie les rubriques légales à partir de 768 px sans cet attribut.
Image de partage : toutes les pages de la famille gardent `/api/og/carte/page/<chemin>?v=1` en 1200 × 675 (existant, aligné par une autre session, non compté).

---

#### `/fr/a-propos` · clé `a-propos` (allumée)

**Notes : SEO 8,5/10 · GEO 9/10.** Structure meilleure, mais 6 questions sur 9 ont disparu et les deux boutons d'appel portent `?depuis=`.

| Élément                       | Ancienne                                                            | 2027                                                                             | Verdict                                                 |
| ----------------------------- | ------------------------------------------------------------------- | -------------------------------------------------------------------------------- | ------------------------------------------------------- |
| title                         | « Qui est Axion-IA.com ? Start-up française de l’IA » (49)          | « Start-up française de l’IA en entreprise · Axion-IA.com » (55)                 | égal, la requête « Qui est Axion-IA.com » sort du title |
| description                   | 157                                                                 | 151                                                                              | égal                                                    |
| canonical / robots / hreflang | soi / index, follow / fr + x-default                                | idem                                                                             | égal                                                    |
| Open Graph et Twitter         | website, carte 1200 × 675                                           | idem, `og:image:alt` réécrit                                                     | égal                                                    |
| H1                            | « Axion-IA.com, start-up française de l’IA en entreprise »          | identique                                                                        | égal                                                    |
| plan des titres               | 3 H2, un saut H1 vers H3                                            | 8 H2, 5 H3, aucun saut                                                           | mieux                                                   |
| JSON-LD                       | AboutPage, Person, ProfessionalService, BreadcrumbList, FAQPage (9) | mêmes types, FAQPage (8), `publisher`, `breadcrumb` et `dateModified` 2026-12-16 | égal, FAQ réduite                                       |
| fil d'Ariane                  | visible + BreadcrumbList                                            | idem                                                                             | égal                                                    |
| liens internes de `<main>`    | 6 distincts                                                         | 18 distincts                                                                     | mieux, mais 2 liens `?depuis=`                          |
| mots de `<main>`              | 921 / 497                                                           | 843 / 468                                                                        | égal (−8 %)                                             |
| FAQ visibles                  | 9                                                                   | 8, identiques au JSON-LD                                                         | dégradé, 6 anciennes questions perdues                  |
| images                        | 3, alt et dimensions présents                                       | 5 (3 décoratives à alt vide), dimensions présentes                               | égal                                                    |
| plans du site                 | `pages.xml`, plan d'images des services                             | idem                                                                             | égal                                                    |
| `llms.txt`                    | ligne « À propos »                                                  | idem                                                                             | égal                                                    |

**Perdu ou dégradé** :

- Questions disparues sans équivalent : « Où intervient Axion-IA.com ? », « Axion-IA.com intervient-il à Paris et en Île-de-France ? », « Depuis quand Axion-IA.com existe-t-il ? », « Quel est le périmètre d'intervention d'Axion-IA.com ? », « Combien coûte une formation IA pour une PME ? », « Comment contacter Axion-IA.com ? ».
- Mots sortis du texte : « Paris » (4 fois, 0), « Île-de-France » (3, 0), « fondée » (4, 0). La date de création n'est plus dite en clair.
- `?depuis=a-propos-hero` et `?depuis=a-propos-fin` sur les deux boutons d'appel (faute commune, voir fin de fichier).
- « AXION IA SAS » visible dans la réponse « Axion-IA.com est-elle une société enregistrée ? » (`a-propos/_v2027/contenu-2027.ts:231`, via `BRAND.legalName`) : nom réservé aux mentions légales et aux CGV.
- `ProfessionalService` émis dans les deux versions (ancienne : `a-propos/page.tsx:117` ; 2027 : `a-propos/_v2027/jsonld-2027.ts:33`), pays seul, sans adresse. Décision ouverte D-LB de la norme (N17) : rappelée ici, non tranchée, non comptée.

**Gagné** : plan des titres sans saut, 12 liens internes de plus vers les offres et les pages légales, bloc « En bref », date visible.
**GEO** :

- Réponse directe : « En bref » de 30 mots sous le H1, bonne longueur.
- Questions : 8 visibles et identiques au JSON-LD, mais les intentions « où », « depuis quand », « combien », « comment contacter » ne sont plus servies.
- Entités et prix : `about` et `mainEntity` reliés à `/#organization` ; « 1 490 » présent 2 fois, « sur devis » 2 fois, cohérent.
- Date : `<time>` 16 décembre 2026 et `dateModified` identiques.
- Sans JavaScript : tout le texte est dans le HTML.
- `llms.txt` : présente, ligne juste.

**Visuel avant le texte** : garder la carte et les tuiles d'équipes, et remettre les quatre questions perdues dans la FAQ repliable existante (aucun écran de plus). La date de création tient en une légende sous le portrait du fondateur.

**Plan de correction** :

1. `src/components/pages-2027/socle/BoutonAppel.tsx:23` · actuel `` `/fr${RDV.href}?depuis=${encodeURIComponent(depuis)}` `` · proposé `` `/fr${RDV.href}` `` (l'origine passe par un attribut `data-` ou l'événement Plausible, comme `equipe/page.tsx:191`) · SEO +0,5 ici et sur 4 autres pages.
2. `src/app/[locale]/a-propos/_v2027/contenu-2027.ts:212` (liste `FAQ`) · actuel 8 questions · proposé : ajouter « Où intervient Axion-IA.com ? » (réponse : partout en France, dans vos locaux pour la Journée IA ; Paris et l'Île-de-France compris), « Depuis quand Axion-IA.com existe-t-elle ? » (date de `foundingDate` du nœud Organization, à reprendre de la constante, non vérifiée ici) et « Comment contacter Axion-IA.com ? » (lien nu `/fr/appel` et `contact@axion-ia.com`) · SEO +1, GEO +1.
3. `src/app/[locale]/a-propos/_v2027/contenu-2027.ts:231` · actuel « Axion-IA.com est le nom public d’AXION IA SAS, société française » · proposé « Axion-IA.com est une société française ; sa raison sociale et ses coordonnées légales figurent dans les mentions légales. » · conformité au brief qualité.

---

#### `/fr/equipe` · clé `equipe-hub` (éteinte)

**Notes : SEO 8,5/10 · GEO 8/10.** À ne pas allumer en l'état : deux liens partent en 301, la date visible a disparu et le bloc « En bref » fait 89 mots.

| Élément                       | Ancienne                                                                | 2027                                     | Verdict                                                   |
| ----------------------------- | ----------------------------------------------------------------------- | ---------------------------------------- | --------------------------------------------------------- |
| title                         | « L’équipe d’Axion-IA.com : le fondateur et les collaborateurs » (60)   | identique                                | égal                                                      |
| description                   | 142                                                                     | identique                                | égal                                                      |
| canonical / robots / hreflang | soi / index, follow / fr + x-default                                    | idem                                     | égal                                                      |
| Open Graph et Twitter         | carte 1200 × 675                                                        | idem                                     | égal                                                      |
| H1                            | « L'équipe d'Axion-IA.com »                                             | « L’équipe d’Axion-IA.com »              | égal                                                      |
| plan des titres               | 5 H2, 5 H3                                                              | 5 H2, aucun H3                           | dégradé, H2 « Ce que fait Axion-IA.com » perdu            |
| JSON-LD                       | CollectionPage, ItemList, BreadcrumbList, FAQPage (avec `dateModified`) | mêmes types, FAQPage sans `dateModified` | égal, un champ en moins                                   |
| fil d'Ariane                  | visible + BreadcrumbList                                                | idem                                     | égal                                                      |
| liens internes de `<main>`    | 9 distincts                                                             | 5 distincts dont 2 sans `/fr`            | PERDU, 4 cibles d'offres et 2 redirections 301            |
| mots de `<main>`              | 699 / 537                                                               | 574 / 398                                | égal (−18 %)                                              |
| FAQ visibles                  | 6                                                                       | 6, identiques au JSON-LD                 | égal                                                      |
| images                        | 1                                                                       | 3 (2 décoratives)                        | égal                                                      |
| plans du site                 | `pages.xml`                                                             | idem                                     | égal                                                      |
| `llms.txt`                    | absente                                                                 | absente                                  | dégradé dans les deux états (la fiche du fondateur y est) |

**Perdu ou dégradé** :

- Liens vers une redirection : `/devenir-commercial-ia` « Devenir collaborateur Axion-IA.com » et `/carrieres` « Voir les offres de la page Carrières » (301 vers `/fr/...`, relevé des liens). Source : `equipe/_v2027/contenu-2027.ts:11-12`.
- H2 « Ce que fait Axion-IA.com » et ses 4 H3 (« Journée IA », « Formations IA », « Intégration IA », « Coaching IA ») retirés, avec les liens `/fr/journee-ia`, `/fr/formations`, `/fr/implementation`, `/fr/un-a-un`.
- `time[datetime]` : « 5 décembre 2026 » dans l'ancienne, plus aucun dans la 2027.
- Liens externes LinkedIn (page entreprise et profil du fondateur) retirés.
- « En bref » : `equipe/_v2027/Corps.tsx:144-146` pose `data-en-bref` sur un paragraphe qui contient DEUX textes (court pour téléphone, long pour ordinateur) : 89 mots lus par un robot, avec la même idée dite deux fois.
- « Grenoble » : 1 fois dans l'ancienne, 0 dans la 2027 (base factice : à revérifier avec les vraies fiches).

**Gagné** : grille des personnes en tête, FAQ construite depuis la même liste que le texte.
**GEO** :

- Réponse directe : présente mais 89 mots, hors de la plage 25 à 60.
- Questions : 6 gardées, textes légèrement raccourcis, identiques au JSON-LD.
- Entités : CollectionPage relié à l'organisation ; plus aucun lien vers les offres, donc plus de rappel du prix ni des prestations.
- Date : aucune date visible ; `dateModified` reste sur CollectionPage.
- `llms.txt` : `/fr/equipe` absente alors que `/fr/equipe/williams` y figure.

**Visuel avant le texte** : la grille de portraits porte l'écran ; remettre les quatre offres en une ligne de pastilles cliquables sous « Comment l’équipe travaille avec vous », et la date en micro-ligne sous le H1.

**Plan de correction** :

1. `src/app/[locale]/equipe/_v2027/contenu-2027.ts:11` · actuel `"/devenir-commercial-ia"` · proposé `"/fr/devenir-commercial-ia"` · SEO +1 (avec la ligne 2).
2. `src/app/[locale]/equipe/_v2027/contenu-2027.ts:12` · actuel `"/carrieres"` · proposé `"/fr/carrieres"`.
3. `src/app/[locale]/equipe/_v2027/Corps.tsx:144-146` · actuel `data-en-bref` sur le `<p>` qui enveloppe `LEAD_COURT` et `HUB_REPONSE` · proposé : un seul texte balisé `data-en-bref`, 33 mots : « Axion-IA.com est une start-up française fondée par Williams Jullin. Un interlocuteur unique répond à votre premier échange et suit votre dossier jusqu’à la mise en place, avec l’appui de l’équipe, partout en France. » (le texte long reste dans `HUB_REPONSE`, hors balise) · GEO +0,5.
4. `src/app/[locale]/equipe/_v2027/Corps.tsx:147` (après le paragraphe d'accroche) · actuel : aucune date · proposé « Mis à jour le `<time dateTime={dateMaj}>` » avec la date déjà passée à `buildEquipeHubJsonLd` (`Corps.tsx:129`) · GEO +1.
5. `src/app/[locale]/equipe/_v2027/Corps.tsx` section « Comment l’équipe travaille avec vous » · proposé : quatre liens « Journée IA » `/fr/journee-ia`, « Formations IA » `/fr/formations`, « Mise en place de l’IA » `/fr/implementation`, « Coaching IA » `/fr/un-a-un` · SEO +0,5.
6. `src/app/_llms/llms-txt-court.ts:140` (bloc « Qui sommes-nous, contact ») · proposé : ligne « [L’équipe](https://axion-ia.com/fr/equipe): le fondateur et les collaborateurs, un interlocuteur unique. » · GEO +0,5 (fichier tenu par PC 3 : à demander).

---

#### `/fr/equipe/williams` · clé `equipe-williams` (éteinte)

**Notes : SEO 10/10 · GEO 9,5/10.** La version 2027 existe, mais elle ne change que le cadre : aucun risque, aucun gain de contenu.

| Élément                       | Ancienne                                                  | 2027                                            | Verdict |
| ----------------------------- | --------------------------------------------------------- | ----------------------------------------------- | ------- |
| title                         | « Williams Jullin, fondateur et CEO d’Axion-IA.com » (48) | identique                                       | égal    |
| description                   | 155                                                       | identique                                       | égal    |
| canonical / robots / hreflang | soi / index, follow / fr + x-default                      | idem                                            | égal    |
| Open Graph et Twitter         | `profile`, `/api/og/equipe-williams` 1200 × 630           | idem                                            | égal    |
| H1                            | « Williams Jullin »                                       | identique                                       | égal    |
| plan des titres               | même liste de H2 et H3, aucun saut                        | identique                                       | égal    |
| JSON-LD                       | Person, ProfilePage, BreadcrumbList, FAQPage (10)         | identique                                       | égal    |
| fil d'Ariane                  | visible + BreadcrumbList du graphe                        | fil redessiné par le socle, même BreadcrumbList | égal    |
| liens internes de `<main>`    | 51 (40 distincts)                                         | 51 (40 distincts)                               | égal    |
| mots de `<main>`              | 3 095 / 2 751                                             | 3 093 / 2 749                                   | égal    |
| FAQ visibles                  | 10, hors repliables                                       | 10, idem                                        | égal    |
| images                        | 15                                                        | 17 (2 décoratives du socle)                     | égal    |
| plans du site                 | `pages.xml`, `sitemaps/equipe.xml`, plans d'images        | idem                                            | égal    |
| `llms.txt`                    | ligne du fondateur                                        | idem                                            | égal    |

**Perdu ou dégradé** : rien. Vérifié dans le code : `equipe/[slug]/page.tsx:400-403` charge `CadreWilliams2027` (`equipe/[slug]/_v2027/CadreWilliams.tsx:18-41`), qui n'ajoute que le cadre `.p27`, la feuille de style et un fil d'Ariane sans JSON-LD ; le contenu, le H1 et le graphe arrivent tels quels en `children`. Les métadonnées sont les mêmes (`page.tsx:221-222`).
**Gagné** : cohérence visuelle avec le reste du site refait.
**GEO** : réponse directe portée par le H2 « Qui est Williams Jullin, en bref ? » (pas de `[data-en-bref]`, d'où −0,5) ; 10 questions visibles ; Person relié à l'organisation ; date visible « 28 novembre 2026 » ; présent dans `llms.txt`.
**Visuel avant le texte** : page longue (3 093 mots) : à l'allumage, rien à replier d'office ; si l'écran doit s'alléger, replier les 11 cartes « Votre entreprise ressemble-t-elle… » en `<details>` natifs, jamais la FAQ.

---

#### `/fr/methodologie` · clé `methodologie` (allumée)

**Notes : SEO 8/10 · GEO 8,5/10.** En ligne avec quatre questions perdues, deux liens d'offres perdus et `?depuis=`.

| Élément                       | Ancienne                                                                 | 2027                                                             | Verdict                                                |
| ----------------------------- | ------------------------------------------------------------------------ | ---------------------------------------------------------------- | ------------------------------------------------------ |
| title                         | « Passer à l’IA avec un vrai plan, en 4 étapes · Axion-IA.com » (59)     | « Méthodologie : notre démarche en 4 temps · Axion-IA.com » (55) | égal, « 4 étapes » devient « 4 temps »                 |
| description                   | 150                                                                      | 136                                                              | égal                                                   |
| canonical / robots / hreflang | soi / index, follow / fr + x-default                                     | idem                                                             | égal                                                   |
| Open Graph et Twitter         | `article`, carte 1200 × 675                                              | idem                                                             | égal                                                   |
| H1                            | « Passer à l’IA avec un vrai plan : notre méthode en 4 étapes »          | « Notre méthode : de l’audit aux gains mesurés »                 | égal, « méthode » gardé                                |
| plan des titres               | 4 H2, 7 H3                                                               | 6 H2, 7 H3, aucun saut                                           | mieux                                                  |
| JSON-LD                       | WebPage, Article, HowTo (avec `totalTime`), BreadcrumbList, FAQPage (10) | mêmes types, HowTo sans `totalTime`, FAQPage (7)                 | égal, `HowTo` ancien gardé (admis)                     |
| fil d'Ariane                  | visible + BreadcrumbList                                                 | idem                                                             | égal                                                   |
| liens internes de `<main>`    | 3 distincts                                                              | 7 distincts                                                      | dégradé : 2 des 3 anciennes cibles perdues, `?depuis=` |
| mots de `<main>`              | 1 010 / 587                                                              | 796 / 465                                                        | égal (−21 %)                                           |
| FAQ visibles                  | 10                                                                       | 7, identiques au JSON-LD                                         | PERDU, 4 questions                                     |
| images                        | 2 photos Unsplash avec alt                                               | 2 décoratives à alt vide                                         | égal (photos de banque retirées)                       |
| plans du site                 | `pages.xml`, plan d'images des services                                  | idem                                                             | égal                                                   |
| `llms.txt`                    | absente                                                                  | absente                                                          | dégradé dans les deux états                            |

**Perdu ou dégradé** :

- Questions disparues : « Combien de temps dure un audit IA Axion-IA.com ? », « Quel ROI attendre d'une mission Axion-IA.com ? », « Quelles sont les étapes de la méthodologie Axion-IA.com ? », « Que se passe-t-il si le ROI n'est pas au rendez-vous ? ».
- Mots : « ROI » 15 fois puis 3, « audit » 15 puis 5, « 4 étapes » 4 puis 0, « Identifier » 5 puis 0.
- Liens perdus : `/fr/audit` « Voir les 4 niveaux d'audit », `/fr/formations` « Voir nos formations ».
- `?depuis=methodologie` sur deux boutons (`methodologie/_v2027/Corps.tsx:56` et `:168`).
- `HowTo` : gardé (`methodologie/_v2027/jsonld-2027.ts:33`), `totalTime: "P12W"` de l'ancienne (`methodologie/page.tsx:153`) retiré : conforme au visible, qui ne donne plus de durée. Le commentaire `jsonld-2027.ts:5` dit « accord de PC 3 demandé à la bascule » : la page est allumée, accord non vérifié.

**Gagné** : « En bref » de 37 mots, date visible, lien vers la règle exacte (`/fr/conditions-generales#article-47`), plus de crédits Unsplash.
**GEO** :

- Réponse directe : bonne (37 mots, les quatre temps nommés).
- Questions : 40 % des anciennes perdues ; la question « quelles sont les étapes » était la plus citable.
- Entités et prix : « 10 000 » et « sur devis » présents ; le prix « 1 490 € HT » n'apparaît pas (0 fois) alors que le premier temps est la Journée IA.
- Date : visible et `dateModified` 2026-12-16.
- Le lien `#article-47` arrive sur une rubrique repliée au téléphone (voir le gabarit légal).
- `llms.txt` : absente.

**Visuel avant le texte** : le schéma des 4 temps reste l'écran principal ; les questions perdues reviennent dans la FAQ repliable, et le prix de la Journée IA tient en légende sous le temps 01.

**Plan de correction** :

1. `BoutonAppel.tsx:23` (commune) · SEO +0,5.
2. `src/app/[locale]/methodologie/_v2027/contenu-2027.ts:143` (liste `FAQ`) · proposé : ajouter « Quelles sont les étapes de la méthode d’Axion-IA.com ? » (réponse : les quatre temps de `TEMPS`, dans l'ordre), « Combien de temps dure l’audit ? » (réponse : une matinée, pendant la Journée IA, dans vos locaux) et « Que se passe-t-il si les gains ne sont pas au rendez-vous ? » (réponse : la règle de l'article 47.10 des CGV, avec le lien) · SEO +1, GEO +1.
3. `src/app/[locale]/methodologie/_v2027/Corps.tsx` bloc du temps 01 · proposé : légende « La Journée IA : 1 490 € HT » tirée de `formatTierPrice(JOURNEE_IA_TIER, "fr")` (même source que `presse/_v2027/contenu-2027.ts:22`) · GEO, cohérence du prix.
4. `src/app/[locale]/methodologie/_v2027/Corps.tsx` section « Notre façon de travailler » · proposé : deux liens « Voir les audits IA » `/fr/audit` et « Voir les formations IA » `/fr/formations` · SEO +0,5.
5. `src/app/_llms/llms-txt-court.ts:140` · proposé : ligne « [Méthodologie](https://axion-ia.com/fr/methodologie): la méthode en quatre temps, de la Journée IA aux gains mesurés. » · GEO +0,5.

---

#### `/fr/transparence` · clé `transparence` (allumée)

**Notes : SEO 8,5/10 · GEO 9/10.** Page plus claire, mais « AI Act » et « RGPD » ont disparu du texte et aucun texte officiel n'est lié.

| Élément                       | Ancienne                                                 | 2027                                                             | Verdict                          |
| ----------------------------- | -------------------------------------------------------- | ---------------------------------------------------------------- | -------------------------------- |
| title                         | « Transparence sur l’usage de l’IA · Axion-IA.com » (47) | « Transparence IA : où nous utilisons l’IA · Axion-IA.com » (55) | égal                             |
| description                   | 128, cite « AI Act EU 2024/1689 »                        | 147, cite « Article 50 »                                         | égal                             |
| canonical / robots / hreflang | soi / index, follow / fr + x-default                     | idem                                                             | égal                             |
| Open Graph et Twitter         | carte 1200 × 675                                         | idem                                                             | égal                             |
| H1                            | « Transparence IA générative »                           | « Transparence IA : où nous utilisons l’IA »                     | égal                             |
| plan des titres               | 7 H2                                                     | 6 H2, 2 H3, aucun saut                                           | dégradé, 3 H2 thématiques perdus |
| JSON-LD                       | WebPage, BreadcrumbList, FAQPage (4)                     | idem, `breadcrumb` relié                                         | égal                             |
| fil d'Ariane                  | visible + BreadcrumbList                                 | idem                                                             | égal                             |
| liens internes de `<main>`    | 7 distincts                                              | 9 distincts                                                      | mieux, mais `?depuis=`           |
| mots de `<main>`              | 669 / 485                                                | 482 / 283                                                        | égal (−28 %)                     |
| FAQ visibles                  | 4                                                        | 4 reformulées, identiques au JSON-LD                             | égal                             |
| images                        | 0                                                        | 2 décoratives                                                    | égal                             |
| plans du site                 | `pages.xml`                                              | idem                                                             | égal                             |
| `llms.txt`                    | absente                                                  | absente                                                          | dégradé dans les deux états      |

**Perdu ou dégradé** :

- H2 disparus : « Sous-processeurs IA », « Classification AI Act », « Auteur signataire — détail éditorial ».
- Mots : « AI Act » 6 fois puis 0, « 2024/1689 » 1 puis 0, « RGPD » 3 puis 0, « OpenAI » 2 puis 0, « Anthropic » 1 puis 0. La page ne nomme plus les prestataires d'IA et ne porte plus le nom courant du règlement.
- Questions reformulées : « Mes données vont-elles dans un LLM ? » devient « … dans un modèle d’IA ? » ; « Êtes-vous concernés par l'AI Act ? » devient « Le règlement européen sur l’IA vous concerne-t-il ? ».
- `?depuis=transparence` (`transparence/_v2027/Corps.tsx:164`).

**Gagné** : « En bref » de 31 mots, date visible, navigation « Confiance » entre charte, transparence et corrections, le mot « garanti » (2 fois dans l'ancienne) a disparu.
**GEO** :

- Réponse directe : bonne.
- Questions : 4 sur 4 gardées, mais sans le mot que les gens tapent (« AI Act »).
- Entités : `about` est un `Thing` en texte libre (`transparence/_v2027/jsonld-2027.ts:22`) ; `publisher` relié à l'organisation.
- Sources : aucun lien externe dans les deux versions alors que la page cite l'article 50 : −0,5.
- Date : visible et `dateModified`.
- `llms.txt` : absente.

**Visuel avant le texte** : l'étiquette de transparence et le tableau « l’IA / l’équipe » suffisent à l'écran ; ajouter sous l'étiquette une légende d'une ligne « Règlement (UE) 2024/1689, dit AI Act, article 50 » avec le lien EUR-Lex.

**Plan de correction** :

1. `BoutonAppel.tsx:23` (commune) · SEO +0,5.
2. `src/app/[locale]/transparence/_v2027/contenu-2027.ts:118` · actuel « Le règlement européen sur l’IA vous concerne-t-il ? » · proposé « Le règlement européen sur l’IA (AI Act) vous concerne-t-il ? » · SEO +0,5.
3. `src/app/[locale]/transparence/_v2027/Corps.tsx` sous l'étiquette de transparence · proposé : « Règlement (UE) 2024/1689, dit AI Act, article 50 » lié à `https://eur-lex.europa.eu/eli/reg/2024/1689/oj` · SEO +0,5, GEO +0,5.
4. `src/app/[locale]/transparence/_v2027/contenu-2027.ts:99` (lien « Nos prestataires d’IA ») · proposé : une phrase visible qui nomme les prestataires de génération listés sur `/fr/sous-processeurs` (OpenAI, Anthropic, Perplexity AI, Voyage AI), tirée de la même source que cette page · entités citables.

---

#### `/fr/presse` · clé `presse` (allumée)

**Notes : SEO 7/10 · GEO 9/10.** Régression nette de données structurées : `FAQPage` et `Person` retirés alors que les cinq questions et le porte-parole restent visibles ; title de 63 caractères.

| Élément                       | Ancienne                                                                     | 2027                                                                     | Verdict                                               |
| ----------------------------- | ---------------------------------------------------------------------------- | ------------------------------------------------------------------------ | ----------------------------------------------------- |
| title                         | « Espace presse Axion-IA.com : faits clés, kit média » (50)                  | « Salle de presse Axion-IA.com : faits, communiqués, porte-parole » (63) | dégradé, hors plage 30 à 60                           |
| description                   | 152                                                                          | 129, annonce « Axion-IA.com en 55 mots »                                 | dégradé, le texte de 55 mots n'est pas sur la page    |
| canonical / robots / hreflang | soi / index, follow / fr + x-default                                         | idem                                                                     | égal                                                  |
| Open Graph et Twitter         | carte 1200 × 675                                                             | idem                                                                     | égal                                                  |
| H1                            | « Espace presse Axion-IA.com : présentation, faits clés, visuels »           | « Salle de presse Axion-IA.com. »                                        | égal                                                  |
| plan des titres               | 11 H2, H3 et H4                                                              | 11 H2, 2 H3, aucun saut                                                  | égal                                                  |
| JSON-LD                       | `WebPage`/`NewsroomPage`, FAQPage (5), Person, 2 ImageObject, BreadcrumbList | CollectionPage (`mentions`, `hasPart`), 2 ImageObject, BreadcrumbList    | PERDU : FAQPage et Person                             |
| fil d'Ariane                  | visible + BreadcrumbList                                                     | idem                                                                     | égal                                                  |
| liens internes de `<main>`    | 28 distincts                                                                 | 30 distincts                                                             | égal                                                  |
| mots de `<main>`              | 1 867 / 1 709                                                                | 1 219 / 1 056                                                            | égal : −35 % ici, 934 mots déplacés vers le kit média |
| FAQ visibles                  | 5                                                                            | 5 (première ouverte), sans JSON-LD                                       | dégradé, 2 questions remplacées                       |
| images                        | 25, dont 10 sans dimensions                                                  | 19, toutes avec dimensions                                               | mieux                                                 |
| plans du site                 | `pages.xml`, plan d'images                                                   | idem                                                                     | égal                                                  |
| `llms.txt`                    | « Presse : dossier de presse »                                               | idem                                                                     | égal                                                  |

**Perdu ou dégradé** :

- `FAQPage` (5 questions) retiré par choix écrit (`presse/_v2027/jsonld-2027.ts:4` : « aucun FAQPage »), alors que la FAQ est visible (`presse/_v2027/Corps.tsx:351-354`). La norme N13 l'autorise quand la FAQ visible est identique.
- `Person` du fondateur retiré ; remplacé par `mentions: { "@id": FOUNDER_PERSON_ID }` (`jsonld-2027.ts:45`), un renvoi vers un nœud qui n'est pas défini sur cette page.
- `WebPage`/`NewsroomPage` remplacé par `CollectionPage` (`jsonld-2027.ts:38`) : remplacement, pas une perte.
- Questions disparues : « Qui sont vos clients types ? », « Comment Axion-IA.com traite-t-elle les données clients ? ». « Quelle est la structure juridique d'Axion-IA.com ? » devient « Qui est derrière Axion-IA.com ? ».
- H2 disparus de cette URL : « Axion-IA.com en soixante mots. », « Que se passe-t-il vraiment chez Axion-IA.com ? », « Logos, charte couleur, portrait. » (ce dernier est parti au kit média).
- « AXION IA SAS » visible 3 fois (`presse/_v2027/contenu-2027.ts:78`, `:127`, et le libellé « Raison sociale ») : hors mentions légales et CGV.

**Gagné** : toutes les images ont leurs dimensions, 2 parutions externes sourcées (formaverse.fr), le prix « 1 490 € HT » dans le bloc de tête, `hasPart` prêt pour les communiqués.
**GEO** :

- Réponse directe : « En bref » de 49 mots, avec le prix et le lieu.
- Questions : 5 visibles ; 2 des 5 anciennes perdues (40 %) : −1.
- Entités et prix : organisation reliée par `about` ; Journée IA 1 490 € HT, le reste « sur devis », cohérent.
- Date : « Mis à jour le 16 décembre 2026 » et `dateModified`.
- Sources : 2 liens externes de parutions, licence CC BY 4.0 liée.
- `llms.txt` : présente.

**Visuel avant le texte** : le bandeau de preuves (portrait, logo, communiqué, parutions) fait l'écran ; le texte de 55 mots promis par la description doit revenir en bloc repliable « Axion-IA.com en 55 mots », ouvert, avec un bouton copier.

**Plan de correction** :

1. `src/app/[locale]/presse/_v2027/contenu-2027.ts:37` · actuel « Salle de presse Axion-IA.com : faits, communiqués, porte-parole » (63) · proposé « Salle de presse Axion-IA.com : faits, communiqués, contact » (58) · SEO +0,5.
2. `src/app/[locale]/presse/_v2027/Corps.tsx:351-354` · actuel : `<details>` écrits à la main, sans JSON-LD · proposé : émettre `buildFaqJsonLd` depuis la même liste `FAQ` (réponses aplaties en texte, liens retirés), ajouté au `graphe` de `Corps.tsx:136` · SEO +1.
3. `src/app/[locale]/presse/_v2027/Corps.tsx:136` · actuel `[jsonLdPresse2027(tous), buildPageImageGraphJsonLd(...)]` · proposé : ajouter `buildPersonJsonLd({ locale: "fr" })`, comme `a-propos/_v2027/jsonld-2027.ts:32`, pour que `mentions` pointe un nœud présent · SEO +1.
4. `src/app/[locale]/presse/_v2027/contenu-2027.ts:38` · actuel « Journalistes : Axion-IA.com en 55 mots, faits à citer… » · proposé, si le texte de 55 mots ne revient pas sur la page : « Journalistes : faits à citer sur Axion-IA.com, communiqués datés, porte-parole en français et en anglais, kit média et contact presse. » (134) · conformité au visible.
5. `src/app/[locale]/presse/_v2027/contenu-2027.ts:123` (liste `FAQ`) · proposé : ajouter « Qui sont les clients d’Axion-IA.com ? » (entreprises, associations, collectivités et organisations, partout en France) · SEO +0,5, GEO +1.
6. `src/app/[locale]/presse/_v2027/contenu-2027.ts:78` et `:127` · actuel « AXION IA SAS » · proposé : valeur « Société par actions simplifiée française » et renvoi « raison sociale, numéro et siège : mentions légales » · brief qualité.

---

#### `/fr/presse/kit-media` · clé `presse` (allumée, page neuve)

**Notes : SEO 9/10 · GEO 8,5/10.** Bonne page neuve, mais elle n'est dans aucun plan de pages et ne porte aucune date visible.

| Élément                       | Ancienne        | 2027                                                                       | Verdict                             |
| ----------------------------- | --------------- | -------------------------------------------------------------------------- | ----------------------------------- |
| title                         | 404             | « Kit média Axion-IA.com : logos, couleurs, portrait, contact » (59)       | mieux                               |
| description                   | 404             | 149                                                                        | mieux                               |
| canonical / robots / hreflang | aucun / noindex | soi / index, follow / fr + x-default                                       | mieux                               |
| Open Graph et Twitter         | aucun           | carte 1200 × 675                                                           | mieux                               |
| H1                            | aucun           | « Kit média et contact presse. »                                           | mieux                               |
| plan des titres               | aucun           | 10 H2, 7 H3, aucun saut                                                    | mieux                               |
| JSON-LD                       | aucun           | ContactPage, ImageObject du logo, BreadcrumbList                           | mieux                               |
| fil d'Ariane                  | aucun           | visible + BreadcrumbList                                                   | mieux                               |
| liens internes de `<main>`    | 0               | 28 distincts                                                               | mieux                               |
| mots de `<main>`              | 0               | 934 / 914                                                                  | mieux                               |
| FAQ visibles                  | 0               | 0                                                                          | sans objet (page de téléchargement) |
| images                        | 0               | 20, alt et dimensions présents                                             | mieux                               |
| plans du site                 | absente         | absente de `pages.xml` ; citée seulement dans `sitemaps/images-equipe.xml` | dégradé, page indexable hors plan   |
| `llms.txt`                    | absente         | absente                                                                    | dégradé                             |

**Perdu ou dégradé** : la route n'a pas de clé dans `src/i18n/routing.ts` (seules `/plan-du-site` et `/retrouvez` y ont été ajoutées, lignes 175 et 177), donc `pages.xml` ne l'émet pas ; le commentaire `presse/kit-media/page.tsx:4` le dit (« Elle n'est dans aucun sitemap »). Un seul lien entrant dans `<main>` (`/fr/presse`), aucun dans le pied. `time[datetime]` : aucun.
**Gagné** : une URL dédiée pour « kit média Axion-IA.com », le texte de 55 mots à copier, logos avec dimensions.
**GEO** : « En bref » de 31 mots ; textes citables (une phrase, présentation, biographies, citations) ; `about` relié à l'organisation ; `dateModified` présent mais aucune date visible (−1) ; absente de `llms.txt` (−0,5).
**Visuel avant le texte** : les logos et le portrait sont l'écran ; les textes à copier restent en `<details>` « Lire le texte » (déjà le cas) ; ajouter la date en micro-ligne sous le H1.

**Plan de correction** (GEO sous 9) :

1. `src/i18n/routing.ts:175` (à la suite de `/plan-du-site`) · actuel : pas de clé · proposé `"/presse/kit-media": "/presse/kit-media",` et, dans `src/lib/seo/indexabilite-plan.ts:61-64` (table `INDEXABILITE_PAGES_STATIQUES`), `"/presse/kit-media": () => (REFONTE.pages.presse as ChoixRefonte) === "nouvelle",` · SEO +1. À valider avec PC 3 (plans du site).
2. `src/app/[locale]/presse/_v2027/CorpsKit.tsx` sous le H1 · proposé « Mis à jour le `<time dateTime={DATE_MAJ_ISO}>{DATE_MAJ_LISIBLE}</time>` » (constantes `presse/_v2027/contenu-2027.ts:17-18`) · GEO +1.
3. `src/app/[locale]/plan-du-site/_v2027/contenu-2027.ts:93` · actuel : seule la ligne « Presse » · proposé : ajouter `{ href: "/fr/presse/kit-media", nom: "Kit média" }` · maillage.

---

#### `/fr/presse/[slug]` · clé `presse-communique` (éteinte ; code seulement)

**Notes : SEO 9/10 · GEO 9/10 (lecture du code, rendu non vérifié : base factice, aucun communiqué).** Rien de perdu dans le code ; la clé reste éteinte par décision (communiqués retirés).

| Élément                         | Ancienne                                                                             | 2027                                                                                         | Verdict |
| ------------------------------- | ------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------- | ------- |
| title                           | `<titre> · Communiqué · Axion-IA.com`, longueur libre (`presse/[slug]/page.tsx:142`) | `titreMeta()` borné à 60, coupe au mot avec « … » (`presse/_v2027/communique-2027.ts:60-67`) | mieux   |
| description                     | chapô coupé à 155                                                                    | même règle (`communique-2027.ts:70`)                                                         | égal    |
| canonical / robots / hreflang   | soi ; noindex, follow si communiqué trop court                                       | idem, plus noindex pour un communiqué retiré (`meta-communique-2027.ts:24-28`)               | égal    |
| JSON-LD                         | NewsArticle + WebPage                                                                | NewsArticle + WebPage (`CorpsCommunique.tsx:48-59`)                                          | égal    |
| fil d'Ariane, date, « En bref » | fil + date                                                                           | `FilAriane`, `<time>`, `data-en-bref` (`CorpsCommunique.tsx:87`, `:99`, `:109`)              | mieux   |
| plans du site                   | `sitemap-presse.xml` si non vide                                                     | idem                                                                                         | égal    |

**Perdu ou dégradé** : rien de lisible dans le code. Les slugs retirés partent en 301 vers `/fr/presse` avant tout rendu (`src/proxy.ts:177-185`, `src/lib/presse/communiques-retires.ts:37-48`), dans les deux états.
**Gagné** : title borné, bloc « En bref ».
**GEO** : `NewsArticle` gardé, date visible ; rendu non vérifié.
**Visuel avant le texte** : le corps du communiqué reste du texte ; garder le chapô en « En bref » et le PDF en bouton.

---

#### `/fr/charte-editoriale` · clé `charte-editoriale` (allumée)

**Notes : SEO 8,5/10 · GEO 8/10.** Presque la moitié du texte a disparu (976 mots, puis 505) et trois questions sont devenues des bouts de phrase.

| Élément                       | Ancienne                                                                         | 2027                                                              | Verdict                                               |
| ----------------------------- | -------------------------------------------------------------------------------- | ----------------------------------------------------------------- | ----------------------------------------------------- |
| title                         | « Charte éditoriale & transparence IA — Axion-IA.com » (50, avec « — » et « & ») | « Charte éditoriale : comment nous écrivons · Axion-IA.com » (56) | mieux                                                 |
| description                   | 151                                                                              | 152                                                               | égal                                                  |
| canonical / robots / hreflang | soi / index, follow / fr + x-default                                             | idem                                                              | égal                                                  |
| Open Graph et Twitter         | carte 1200 × 675                                                                 | idem                                                              | égal                                                  |
| H1                            | « Charte éditoriale Axion-IA.com »                                               | « Charte éditoriale : comment nous écrivons »                     | égal                                                  |
| plan des titres               | 10 H2                                                                            | 8 H2, 12 H3, aucun saut                                           | dégradé, 4 H2 perdus                                  |
| JSON-LD                       | WebPage, Article, FAQPage (4), BreadcrumbList                                    | idem, `about` et `breadcrumb` ajoutés                             | égal                                                  |
| fil d'Ariane                  | visible + BreadcrumbList                                                         | idem                                                              | égal                                                  |
| liens internes de `<main>`    | 6 distincts                                                                      | 6 distincts                                                       | égal, `/fr/sous-processeurs` perdu, `?depuis=` ajouté |
| mots de `<main>`              | 976 / 809                                                                        | 505 / 370                                                         | dégradé (−48 %)                                       |
| FAQ visibles                  | 4                                                                                | 4, identiques au JSON-LD                                          | dégradé, questions tronquées                          |
| images                        | 0                                                                                | 3 (2 décoratives)                                                 | égal                                                  |
| plans du site                 | `pages.xml`                                                                      | idem                                                              | égal                                                  |
| `llms.txt`                    | absente                                                                          | absente                                                           | dégradé dans les deux états                           |

**Perdu ou dégradé** :

- H2 disparus : « Contenus rédigés avec assistance IA — contrôles automatiques », « Vérification factuelle », « Signaler une erreur », « Mise à jour & refresh ».
- Questions raccourcies au point de ne plus être des requêtes : « Signaler une erreur ? » (avant : « Comment signaler une erreur dans un contenu ? »), « Contenus sponsorisés ? » (avant : « Êtes-vous indépendants éditorialement ? »), « Qui écrit vos contenus ? » (avant : « Vos contenus sont-ils écrits par une IA ? »). Source : `charte-editoriale/_v2027/contenu-2027.ts:121`, `:125`, `:129`.
- Mots : « AI Act » 4 fois puis 0.
- Lien perdu : `/fr/sous-processeurs` « Liste des sous-processeurs IA ». `?depuis=charte-editoriale` (`charte-editoriale/_v2027/Corps.tsx:222`).
- Les sources sont nommées (INSEE, Eurostat) sans aucun lien externe, dans les deux versions.

**Gagné** : title sans « — » ni « & », « En bref » de 40 mots, date visible, navigation « Confiance ».
**GEO** : réponse directe bonne ; questions peu citables telles quelles ; perte de texte de 48 % (−0,75) ; aucune source externe liée sur une page qui parle de sources (−0,5) ; absente de `llms.txt` (−0,5) ; `Article` avec auteur et dates gardé.
**Visuel avant le texte** : le schéma « de l’idée à la page publiée » porte l'écran ; chaque étape reçoit un `<details>` « Le détail » (modèle de `/fr/methodologie`) pour reloger les contrôles automatiques et la vérification des chiffres.

**Plan de correction** :

1. `BoutonAppel.tsx:23` (commune) · SEO +0,5.
2. `src/app/[locale]/charte-editoriale/_v2027/contenu-2027.ts:121` · actuel « Qui écrit vos contenus ? » · proposé « Vos contenus sont-ils écrits par une IA ? » · GEO.
3. `…/contenu-2027.ts:125` · actuel « Signaler une erreur ? » · proposé « Comment signaler une erreur dans un contenu ? ».
4. `…/contenu-2027.ts:129` · actuel « Contenus sponsorisés ? » · proposé « Publiez-vous des contenus sponsorisés ? » · SEO +0,5 avec les lignes 2 et 3.
5. `src/app/[locale]/charte-editoriale/_v2027/Corps.tsx` section « De l’idée à la page publiée » · proposé : un `<details>` par étape qui reprend les paragraphes de l'ancienne page (« contrôles automatiques », « vérification factuelle », « mise à jour ») depuis `charte-editoriale/page.tsx` · SEO +0,5, GEO +0,75.
6. `…/Corps.tsx` section « Les sources que nous citons » · proposé : un lien par famille (`https://www.insee.fr`, `https://ec.europa.eu/eurostat`, `https://eur-lex.europa.eu`) · GEO +0,5.

---

#### `/fr/corrections` · clé `corrections` (allumée)

**Notes : SEO 10/10 · GEO 9,5/10.** Page meilleure que l'ancienne sur tous les points mesurés.

| Élément                       | Ancienne                                                    | 2027                                                      | Verdict         |
| ----------------------------- | ----------------------------------------------------------- | --------------------------------------------------------- | --------------- |
| title                         | « Corrections et signalement d’erreur · Axion-IA.com » (50) | « Corrections : signaler une erreur · Axion-IA.com » (48) | égal            |
| description                   | 145                                                         | 152                                                       | égal            |
| canonical / robots / hreflang | soi / index, follow / fr + x-default                        | idem                                                      | égal            |
| Open Graph et Twitter         | carte 1200 × 675                                            | idem                                                      | égal            |
| H1                            | « Corrections & signalement d'erreur »                      | « Corrections : signalez-nous une erreur »                | égal            |
| plan des titres               | 4 H2                                                        | 5 H2, 6 H3, aucun saut                                    | mieux           |
| JSON-LD                       | WebPage, BreadcrumbList                                     | WebPage, BreadcrumbList, FAQPage (4)                      | mieux           |
| fil d'Ariane                  | visible + BreadcrumbList                                    | idem                                                      | égal            |
| liens internes de `<main>`    | 5 distincts                                                 | 7 distincts                                               | mieux           |
| mots de `<main>`              | 298 / 298                                                   | 493 / 343                                                 | mieux           |
| FAQ visibles                  | 0                                                           | 4, identiques au JSON-LD                                  | mieux           |
| images                        | 0                                                           | 2 décoratives                                             | égal            |
| plans du site                 | `pages.xml`                                                 | idem                                                      | égal            |
| `llms.txt`                    | absente                                                     | absente                                                   | égal (−0,5 GEO) |

**Perdu ou dégradé** : le délai « 48 » (4 occurrences dans l'ancienne) n'est plus annoncé : voulu (aucune promesse de délai), à confirmer par Will.
**Gagné** : `FAQPage`, 4 étapes visibles, « En bref » de 37 mots, date 16 décembre 2026, objet et corps du courriel préremplis.
**GEO** : réponse directe, 4 questions, adresse `corrections@axion-ia.com` citable, date et `dateModified` ; absente de `llms.txt`.
**Visuel avant le texte** : les 4 étapes en frise suffisent ; rien à ajouter.

---

#### `/fr/accessibilite` · clé `accessibilite` (allumée)

**Notes : SEO 10/10 · GEO 9,5/10.** Aucun mot perdu, mais au téléphone il reste 62 mots visibles sur 730 et le bloc « En bref » fait 8 mots.

| Élément                       | Ancienne                                                      | 2027                                      | Verdict              |
| ----------------------------- | ------------------------------------------------------------- | ----------------------------------------- | -------------------- |
| title                         | « Déclaration d'accessibilité · Axion-IA.com » (42)           | identique                                 | égal                 |
| description                   | 144                                                           | identique                                 | égal                 |
| canonical / robots / hreflang | soi / index, follow / fr + x-default                          | idem                                      | égal                 |
| Open Graph et Twitter         | carte 1200 × 675                                              | idem                                      | égal                 |
| H1                            | « Déclaration d'accessibilité »                               | identique                                 | égal                 |
| plan des titres               | 7 H2, 3 H3                                                    | identique, H2 placés dans les `<summary>` | égal                 |
| JSON-LD                       | WebPage (`dateModified`), BreadcrumbList                      | identique                                 | égal                 |
| fil d'Ariane                  | visible + BreadcrumbList                                      | idem                                      | égal                 |
| liens internes de `<main>`    | 3 distincts + 5 liens externes (Agefiph, Cap emploi, FIPHFP…) | identique                                 | égal                 |
| mots de `<main>`              | 720 / 720                                                     | 730 / 62 (attribut `open` absent)         | dégradé au téléphone |
| FAQ visibles                  | 0                                                             | 0                                         | égal                 |
| images                        | 0                                                             | 2 décoratives                             | égal                 |
| plans du site                 | `pages.xml`                                                   | idem                                      | égal                 |
| `llms.txt`                    | « objectif WCAG 2.2 AA, pas encore audité »                   | idem                                      | égal                 |

**Perdu ou dégradé** : les 7 rubriques sont des `<details>` fermés (`accessibilite/_v2027/CadreTexte.tsx:130-131`), dépliés par CSS seulement à partir de 768 px. Le bloc « En bref » est l'ancienne ligne d'accroche (`accessibilite/page.tsx:147` : « WCAG 2.2 AA, RGAA 4.1, European Accessibility Act. », 8 mots, sans verbe).
**Gagné** : sommaire numéroté, même texte au mot près.
**GEO** : pas de vraie réponse directe (−0,5) ; faits citables présents mais repliés ; date visible « 6 mai 2026 » et `dateModified` ; 5 sources externes ; `llms.txt` juste.
**Visuel avant le texte** : laisser ouvertes « État de conformité » et « Voies de recours » (ce sont les deux rubriques qu'un lecteur ou un contrôle cherche), replier le reste.

**Correction conseillée** (notes au-dessus de 9, mais écart au brief) :

1. `src/app/[locale]/accessibilite/page.tsx:147` · actuel « WCAG 2.2 AA, RGAA 4.1, European Accessibility Act. » · proposé (41 mots) « Axion-IA.com vise la conformité WCAG 2.2 niveau AA et RGAA 4.1 pour son site. L’audit de conformité n’a pas encore eu lieu. Cette page liste les contenus non accessibles connus et les voies de recours, dont le contact du référent handicap. » · GEO +0,5.
2. `src/app/[locale]/accessibilite/_v2027/CadreTexte.tsx:131` · actuel `<details>` · proposé `<details open={ouverte}>` avec `ouverte` vrai pour les rangs 2 et 4.

---

#### `/fr/sous-processeurs` · clé `sous-processeurs` (allumée)

**Notes : SEO 10/10 · GEO 9,5/10.** Version 2027 quasi identique : rien de perdu.

| Élément                       | Ancienne                                                                             | 2027          | Verdict         |
| ----------------------------- | ------------------------------------------------------------------------------------ | ------------- | --------------- |
| title                         | « Sous-traitants et sous-processeurs RGPD · Axion-IA.com » (54)                      | identique     | égal            |
| description                   | 147                                                                                  | identique     | égal            |
| canonical / robots / hreflang | soi / index, follow / fr + x-default                                                 | idem          | égal            |
| Open Graph et Twitter         | carte 1200 × 675                                                                     | idem          | égal            |
| H1                            | « Sous-traitants & sous-processeurs RGPD »                                           | identique     | égal            |
| plan des titres               | même liste (H2 par famille, H3 par prestataire), aucun saut                          | identique     | égal            |
| JSON-LD                       | CollectionPage (`lastReviewed`, `reviewedBy`), ItemList, FAQPage (6), BreadcrumbList | identique     | égal            |
| fil d'Ariane                  | visible + BreadcrumbList                                                             | idem          | égal            |
| liens internes de `<main>`    | 6 distincts, 21 liens externes vers les accords de traitement                        | identique     | égal            |
| mots de `<main>`              | 4 064 / 4 064                                                                        | 4 084 / 4 084 | égal            |
| FAQ visibles                  | 6, hors repliables                                                                   | 6, idem       | égal            |
| images                        | 0                                                                                    | 2 décoratives | égal            |
| plans du site                 | `pages.xml`                                                                          | idem          | égal            |
| `llms.txt`                    | absente                                                                              | absente       | égal (−0,5 GEO) |

**Perdu ou dégradé** : rien. Le texte garde 43 tirets cadratins et « & » dans le H1 (inchangés, à traiter avec la charte, hors audit SEO).
**Gagné** : attribut `data-en-bref` posé sur le résumé de 29 mots.
**GEO** : réponse directe, 6 questions visibles, liste datée « 19 novembre 2026 », `lastReviewed`, sources liées ; absente de `llms.txt` alors que la FAQ d'`/fr/a-propos` y renvoie.
**Visuel avant le texte** : 4 084 mots à plat : un `<details>` par prestataire (H3 dans le `<summary>`), familles et « En bref » ouverts, allégerait l'écran sans rien retirer.

---

#### `/fr/contact` · clé `contact` (allumée)

**Notes : SEO 9/10 · GEO 9,5/10.** FAQ conforme, mais 6 liens d'offres sur 11 ont disparu et le mot « devis » est sorti de la page.

| Élément                       | Ancienne                                                         | 2027                                                       | Verdict                                                       |
| ----------------------------- | ---------------------------------------------------------------- | ---------------------------------------------------------- | ------------------------------------------------------------- |
| title                         | « Nous contacter : devis, projet, question · Axion-IA.com » (55) | « Nous contacter : écrire à l’équipe · Axion-IA.com » (49) | dégradé, « devis » sort du title                              |
| description                   | 153                                                              | 148                                                        | égal                                                          |
| canonical / robots / hreflang | soi / index, follow / fr + x-default                             | idem                                                       | égal                                                          |
| Open Graph et Twitter         | carte 1200 × 675                                                 | idem                                                       | égal                                                          |
| H1                            | « Parlons de votre projet IA »                                   | « Écrivez à l’équipe Axion-IA.com »                        | égal                                                          |
| plan des titres               | 1 H2                                                             | 3 H2, aucun saut                                           | mieux                                                         |
| JSON-LD                       | ContactPage, FAQPage (5), BreadcrumbList                         | idem, `dateModified` ajouté                                | mieux                                                         |
| fil d'Ariane                  | visible + BreadcrumbList                                         | idem                                                       | égal                                                          |
| liens internes de `<main>`    | 11 distincts                                                     | 6 distincts                                                | dégradé, plus de la moitié des cibles perdues                 |
| mots de `<main>`              | 474 / 474                                                        | 365 / 150                                                  | égal (−23 %)                                                  |
| FAQ visibles                  | 5, hors repliables                                               | 5 en repliables, identiques au JSON-LD                     | égal, textes réécrits                                         |
| images                        | 0                                                                | 2 décoratives                                              | égal                                                          |
| plans du site                 | `pages.xml`                                                      | idem                                                       | égal                                                          |
| `llms.txt`                    | 2 lignes (contact, question « partout en France »)               | idem                                                       | dégradé : la réponse de `llms.txt` n'est pas celle de la page |

**Perdu ou dégradé** :

- Identité des textes de la FAQ, vérifiée : dans la 2027 le JSON-LD est identique au visible (5 sur 5). Mais les textes ne sont PAS ceux de l'ancienne page : les 5 réponses sont réécrites et allongées (18, 23, 27, 27 et 11 mots, puis 35, 26, 35, 36 et 37), et « Le premier échange engage-t-il à quelque chose ? » devient « Le premier échange est-il gratuit ? » (`contact/_v2027/contenu-2027.ts:54`).
- Trois des cinq questions sont rangées dans un second repliable « Plus de questions » (`contact/_v2027/Corps.tsx:94`, `autresApres={2}` ; `socle/Faq.tsx:49-52`) : deux gestes au téléphone pour les lire, alors que le `FAQPage` les déclare.
- Liens perdus : `/fr/tarifs` « Tarifs », `/fr/formations` « Formations IA », `/fr/audit` « Audit IA », `/fr/implementation` « Automatisation de vos tâches », `/fr/faq` « Questions fréquentes », `/fr/mentions-legales` « Mentions légales ».
- Mots : « devis » 4 fois puis 0, « audit » 3 puis 0.
- `llms.txt` (ligne 54 du rendu) attribue à `/fr/contact` la question de référence « Axion-IA.com intervient-il partout en France ? » (`src/content/questions-reference.ts:171-176`, reliée par `src/app/_llms/reference.ts:144`). La page écrit sa propre version (`contenu-2027.ts:66-67`, « les formations et le coaching peuvent aussi se faire à distance ») : la norme N14 demande l'import, pas la reformulation. L'ancienne page avait le même défaut.

**Gagné** : « En bref » de 38 mots, date visible « 17 décembre 2026 », `dateModified`, liens nus `/fr/appel`.
**GEO** : réponse directe bonne ; 5 questions ; `ContactPoint` avec e-mail ; date ; ligne de `llms.txt` non conforme au texte de la page (−0,5).
**Visuel avant le texte** : le formulaire reste l'écran ; les liens d'offres reviennent en une rangée de pastilles « Vous cherchez plutôt… » sous « Ou autrement ».

**Correction conseillée** :

1. `src/app/[locale]/contact/_v2027/contenu-2027.ts:66-67` · actuel : question et réponse écrites à la main · proposé : `QUESTIONS_REFERENCE["ref-partout-france"]` (question et réponse importées) · GEO +0,5.
2. `src/app/[locale]/contact/_v2027/contenu-2027.ts:72` (liste `LIENS_FAQ`) · proposé : ajouter « Tarifs » `/fr/tarifs`, « Formations IA » `/fr/formations`, « Audit IA » `/fr/audit`, « Mise en place de l’IA » `/fr/implementation`, « Questions fréquentes » `/fr/faq` · SEO +0,5.
3. `src/app/[locale]/contact/_v2027/contenu-2027.ts:13` · actuel « Nous contacter : écrire à l’équipe · Axion-IA.com » · proposé « Nous contacter : devis, projet, question · Axion-IA.com » (55, title d'origine) · SEO +0,5.

---

#### `/fr/plan-du-site` · clé `plan-du-site` (allumée, page neuve)

**Notes : SEO 9,5/10 · GEO 10/10.** Page neuve propre ; la liste oublie quelques pages indexables.

| Élément                       | Ancienne | 2027                                                         | Verdict           |
| ----------------------------- | -------- | ------------------------------------------------------------ | ----------------- |
| title                         | 404      | « Plan du site : les pages principales · Axion-IA.com » (51) | mieux             |
| description                   | 404      | 149                                                          | mieux             |
| canonical / robots / hreflang | aucun    | soi / index, follow / fr + x-default                         | mieux             |
| Open Graph et Twitter         | aucun    | carte 1200 × 675                                             | mieux             |
| H1                            | aucun    | « Plan du site : les pages principales, rangées »            | mieux             |
| plan des titres               | aucun    | 4 H2, 7 H3, aucun saut                                       | mieux             |
| JSON-LD                       | aucun    | `WebPage`+`CollectionPage`, ItemList, BreadcrumbList         | mieux             |
| fil d'Ariane                  | aucun    | visible + BreadcrumbList                                     | mieux             |
| liens internes de `<main>`    | 0        | 55 distincts                                                 | mieux             |
| mots de `<main>`              | 0        | 367 / 367 (7 repliables ouverts)                             | mieux             |
| FAQ visibles                  | 0        | 0                                                            | sans objet        |
| images                        | 0        | 2 décoratives                                                | égal              |
| plans du site                 | absente  | présente dans `pages.xml` (règle `indexabilite-plan.ts:64`)  | mieux             |
| `llms.txt`                    | absente  | absente                                                      | égal (sans objet) |

**Perdu ou dégradé** : la liste n'a pas `/fr/equipe`, `/fr/presse/kit-media`, `/fr/rgpd`, `/fr/politique-deplacement` (famille 07), ni `/fr/avis`, `/fr/galerie`, `/fr/guides`, `/fr/stack-ia`, `/fr/cartographie` (autres familles, clés allumées). Les liens des pages éteintes sont bien filtrés (`plan-du-site/_v2027/contenu-2027.ts:55-66`) : aucun lien vers un 404.
**Gagné** : lien dans le pied de 185 pages, entrée vers 55 pages, `ItemList` des seules pages indexables (`jsonld-2027.ts:12-14`).
**GEO** : « En bref » de 37 mots, date « 19 décembre 2026 », `about` relié à l'organisation, section « Pour les moteurs et les assistants d’IA » avec le lien `/sitemap-index.xml`.
**Visuel avant le texte** : déjà bon (rubriques repliables ouvertes).
**Correction conseillée** : `src/app/[locale]/plan-du-site/_v2027/contenu-2027.ts:90` · ajouter `{ href: "/fr/equipe", nom: "L’équipe" }` quand la clé `equipe-hub` s'allume (la page actuelle existe déjà : le lien peut entrer tout de suite), et `:93` le kit média.

---

#### Pages légales : `/fr/mentions-legales`, `/fr/conditions-generales`, `/fr/politique-confidentialite`, `/fr/cookies`, `/fr/rgpd`, `/fr/politique-deplacement`, `/fr/reclamations`, `/fr/reglement-interieur` · clé `legal` (allumée)

**Notes du gabarit : SEO 9,5/10 · GEO 9/10. `/fr/rgpd` : SEO 9 · GEO 7,5. `/fr/politique-deplacement` : SEO 8,5 · GEO 7,5.** Aucun mot juridique perdu ; le repli est sûr pour l'indexation, moins pour la citation et pour les liens profonds.

| Élément                             | Ancienne                                                                                                                                                                                           | 2027                                                                                                   | Verdict                                                                                |
| ----------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------- |
| title                               | « … · Axion-IA » sur les 8 pages (31 à 52)                                                                                                                                                         | identique                                                                                              | égal, marque sans « .com » dans les deux états                                         |
| description                         | 137 à 155 ; `/fr/politique-deplacement` 107                                                                                                                                                        | identique                                                                                              | égal                                                                                   |
| canonical / robots / hreflang       | soi / index, follow / fr + x-default                                                                                                                                                               | idem                                                                                                   | égal                                                                                   |
| Open Graph et Twitter               | carte 1200 × 675                                                                                                                                                                                   | idem                                                                                                   | égal                                                                                   |
| H1                                  | un seul, titre du texte                                                                                                                                                                            | identique                                                                                              | égal                                                                                   |
| plan des titres                     | un H2 par rubrique (12, 61, 25, 8, 7, 3, 8, 14)                                                                                                                                                    | mêmes H2, dans les `<summary>`, plus « Une question sur ce texte ? »                                   | égal                                                                                   |
| JSON-LD                             | WebPage (`dateModified`) + BreadcrumbList ; `/fr/rgpd` et `/fr/politique-deplacement` : BreadcrumbList seul                                                                                        | identique                                                                                              | égal                                                                                   |
| fil d'Ariane                        | visible + BreadcrumbList                                                                                                                                                                           | idem                                                                                                   | égal                                                                                   |
| liens internes de `<main>`          | 2 à 5 distincts                                                                                                                                                                                    | mêmes cibles, « Nous contacter » devient « Nous écrire »                                               | égal                                                                                   |
| mots de `<main>` (total / visibles) | mentions 1 001 / 958 ; CGV 24 057 / 23 552 ; confidentialité 7 735 / 7 602 ; cookies 1 659 / 1 617 ; rgpd 372 / 331 ; déplacement 117 / 117 ; réclamations 1 211 / 1 165 ; règlement 2 255 / 2 144 | 924 / 157 ; 23 420 / 613 ; 7 542 / 193 ; 1 591 / 102 ; 308 / 95 ; 110 / 63 ; 1 139 / 134 ; 2 106 / 174 | égal en total (l'écart vient du compteur du sommaire), dégradé en visible au téléphone |
| FAQ visibles                        | 0                                                                                                                                                                                                  | 0                                                                                                      | sans objet                                                                             |
| images                              | 0                                                                                                                                                                                                  | 2 décoratives                                                                                          | égal                                                                                   |
| plans du site                       | les 8 dans `pages.xml`                                                                                                                                                                             | idem                                                                                                   | égal                                                                                   |
| `llms.txt`                          | mentions légales et CGV citées (article 47.10)                                                                                                                                                     | idem                                                                                                   | égal                                                                                   |

**Le repli est-il sûr ?**

- Indexation : oui. Tout le texte est dans le HTML initial, dans des `<details>` natifs, sans JavaScript (`mentions-legales/_v2027/CorpsLegal.tsx:257-277`). Google indexe le contenu des repliables ; les robots d'IA lisent le HTML brut. Aucun texte caché trompeur.
- Lecture réelle : à partir de 768 px les rubriques sont dépliées par CSS sans attribut `open` (`public/refonte/pages/legal.css:209-214`, pseudo-élément `::details-content`). Le chiffre « 613 visibles » décrit donc le téléphone, les navigateurs sans `::details-content` et le rendu de Googlebot pour mobile.
- Citation : risque moyen. Sur les CGV, 97 % du texte est replié au téléphone, dont l'article 47 (règle de remboursement de la Journée IA) que `llms.txt`, `/fr/methodologie` et `/fr/presse` citent.
- Liens profonds : défaut réel. L'ancre est posée sur la `<section>` qui ENVELOPPE le `<details>` (`CorpsLegal.tsx:257-258` ; relevé : `<section class="l-sec" id="article-47">`). Un lien `#article-47` fait défiler jusqu'au titre mais n'ouvre pas la rubrique au téléphone : l'ouverture automatique ne joue que si la cible est DANS le contenu replié.

**Ce qu'il faut laisser ouvert** :

- Le sommaire : aujourd'hui fermé (`CorpsLegal.tsx:238`). À ouvrir (`<details open>`) : c'est la table des liens internes de la page et le premier repère d'un lecteur.
- La première rubrique de chaque texte (identité de l'éditeur, article 1, responsable du traitement) : `open` quand `i === 0`.
- Sur les CGV, l'article 47 en plus, puisqu'il est la cible de trois liens.
- Le reste peut rester replié au téléphone.

**Perdu ou dégradé** :

- « En bref » = l'ancienne introduction, hors plage sur 6 pages : mentions 68 mots, CGV 65, confidentialité 14, cookies 14, RGPD 19, déplacement 19, règlement 19 ; réclamations 43 (bon).
- `/fr/rgpd` et `/fr/politique-deplacement` : ni nœud WebPage, ni date visible, ni `dateModified`, 2 liens internes seulement (deux états).
- Aucun lien externe vers les textes de loi cités (LCEN, RGPD, Code du travail, CNIL) sur les 8 pages (deux états).
- Incohérences de fond, identiques dans les deux versions, à trancher par Will (aucun mot juridique n'est touché par la refonte) : l'introduction de `/fr/cookies` dit « aucun cookie publicitaire ni cookie de profilage » alors que la page a une rubrique « Pixel publicitaire Meta (Facebook / Instagram) » ; `/fr/politique-deplacement` annonce « Périmètre France/BE/LU/CH » et parle de « Module 1 » et « Module 2 », vocabulaire absent du reste du site.
- Le nom « Axion-IA » seul dans les 8 titles et descriptions (`src/content/legal.ts:162`, `:569`, `:787`, `:1003`, `:1099`, `:1169`, `:1316`, `:1482`).

**Gagné** : sommaire, numéros de rubrique, bouton « Tout replier » sans JavaScript, impression qui ouvre tout (`legal.css`, bloc `@media print`), ancres inchangées.
**GEO** : réponse directe présente mais de longueur irrégulière ; dates visibles sur 6 pages sur 8 ; entités : WebPage relié à l'organisation par `publisher` ; aucune source externe (−0,5) ; `llms.txt` cite la bonne URL pour l'article 47.10.
**Visuel avant le texte** : garder le repli au téléphone, avec sommaire et première rubrique ouverts ; sur les CGV, un encadré de trois lignes « L'essentiel » (prix au devis, règle de l'article 47, droit applicable) au-dessus du sommaire, fait de liens vers les articles, sans réécrire le texte.

**Plan de correction** (pour `/fr/rgpd` et `/fr/politique-deplacement` sous 9, et le gabarit) :

1. `src/app/[locale]/mentions-legales/_v2027/CorpsLegal.tsx:238` · actuel `<details>` (sommaire) · proposé `<details open>` · lisibilité, maillage interne.
2. `…/CorpsLegal.tsx:258` · actuel `<details>` · proposé `<details open={i === 0 || ids[i] === "article-47"}>` · citation.
3. `…/CorpsLegal.tsx:257` et `:266` · actuel `id={ids[i]}` sur `<section className="l-sec">` · proposé : `id={ids[i]}` sur `<div className="l-txt">` (dans le `<details>`), avec `scroll-margin-top` porté sur `.l-txt` dans `legal.css:165` · un lien `#article-47` ouvre alors la rubrique (comportement de la norme HTML ; à tester sur Safari et Firefox, non vérifié ici).
4. `src/content/legal.ts:162`, `:569`, `:787`, `:1003`, `:1099`, `:1169`, `:1316`, `:1482` · actuel « … · Axion-IA » · proposé « Mentions légales : éditeur et hébergeur · Axion-IA.com » (54), « Conditions générales de vente · Axion-IA.com » (44), « Politique de confidentialité · Axion-IA.com » (43), « Politique de cookies · Axion-IA.com » (35), « Exercer vos droits sur vos données (RGPD) · Axion-IA.com » (56), « Politique de déplacement · Axion-IA.com » (39), « Difficultés, réclamations et aléas · Axion-IA.com » (49), « Règlement intérieur des stagiaires · Axion-IA.com » (49) · SEO +0,5 sur chaque page. Vérifier au rendu que `buildProductMetadata` ne double pas la marque.
5. `src/content/legal.ts:1170` (description de la politique de déplacement, 107 caractères) · proposé « Politique de déplacement d’Axion-IA.com : périmètre des interventions sur site, validation préalable des frais et annulation en cas de force majeure. » (149) · SEO +0,5.
6. `src/app/[locale]/rgpd/page.tsx` et `src/app/[locale]/politique-deplacement/page.tsx` · actuel : pas de `canonicalPath` ni de date passés au gabarit (aucun nœud WebPage, aucun `<time>` au relevé) · proposé : passer `canonicalPath`, `lastUpdated` et `lastUpdatedIso` comme `mentions-legales/page.tsx:95` et `:100-101` (constante `LAST_UPDATED_ISO`, ligne 38) · GEO +1,5 sur ces deux pages. Lignes exactes non vérifiées dans ces deux fichiers.
7. `/fr/rgpd` : ajouter aux liens liés `/fr/mes-donnees` « Exercer mes droits », `/fr/politique-confidentialite`, `/fr/sous-processeurs` · SEO +0,5.

---

#### Pages techniques (GEO sans objet)

#### `/fr/preferences-cookies` · clé `preferences-cookies` (allumée)

**Notes : SEO 8,5/10 · GEO sans objet.** Page de réglage servie en `index, follow` dans les deux états, alors qu'elle est exclue du plan.

| Élément                      | Ancienne                                                 | 2027                                        | Verdict                     |
| ---------------------------- | -------------------------------------------------------- | ------------------------------------------- | --------------------------- |
| title                        | « Préférences cookies · Axion-IA » (30)                  | « Préférences cookies · Axion-IA.com » (34) | mieux                       |
| description                  | 42                                                       | 136                                         | mieux                       |
| robots                       | index, follow                                            | index, follow                               | dégradé dans les deux états |
| canonical / hreflang         | soi / fr + x-default                                     | idem                                        | égal                        |
| H1                           | 1                                                        | 1, plus 3 H2                                | mieux                       |
| JSON-LD                      | BreadcrumbList                                           | WebPage + BreadcrumbList                    | égal                        |
| plans du site / `robots.txt` | hors `pages.xml` (`src/app/sitemap.ts:252`), non bloquée | idem                                        | égal                        |
| liens internes               | 2                                                        | 5                                           | mieux                       |

**Décision proposée** : `noindex, follow`. Raisons : la page est un outil (le contrôle de consentement est un composant client), son sujet est déjà couvert par `/fr/cookies` (indexable), elle est exclue de `pages.xml` et marquée `indexable: false` dans le plan du site (`plan-du-site/_v2027/contenu-2027.ts:158`). Trois signaux disent « hors index », la balise seule dit l'inverse. `follow` garde le passage vers `/fr/cookies`, `/fr/politique-confidentialite`, `/fr/sous-processeurs`.
**Plan de correction** :

1. `src/app/[locale]/preferences-cookies/_v2027/meta-2027.ts:19` · actuel `return { ...meta, title: { absolute: TITRE_META } };` · proposé `return { ...meta, title: { absolute: TITRE_META }, robots: { index: false, follow: true } };` · SEO +1,5.
2. `src/app/[locale]/preferences-cookies/page.tsx:26-35` (ancienne version) · même ajout sur le retour de `buildProductMetadata`, pour que les deux états concordent.
3. Ne pas ajouter la page à `robots.txt` : un blocage empêcherait de lire le `noindex`.

#### `/fr/confirmation` · clé `confirmation` (allumée)

**Notes : SEO 9,5/10 · GEO sans objet.** Mieux que l'ancienne.

- Robots : `noindex, nofollow` puis `noindex, follow` (`confirmation/_v2027/meta-2027.ts:19`), conforme à N28. Hors `pages.xml` (`sitemap.ts:237`).
- Title : « Confirmation · Axion-IA.com » puis « Message reçu · Axion-IA.com » (27 caractères, sous 30 : −0,5, sans enjeu).
- H1 unique ; l'ancienne sautait de H1 à H3, corrigé.
- JSON-LD : l'ancienne émettait un `Order` (`confirmation/page.tsx:142`), donnée de contenu sur une page technique ; la 2027 n'émet plus rien. Gain.
- Liens : `/fr/appel` nu, `/fr/journee-ia`, `/fr/faq`, `/fr/blog`, `/fr`.
- `/fr/demande-devis/confirmation` (même gabarit 2027, hors famille) : même constat, `Order` retiré, `noindex, follow`.

#### `/fr/confirmation/newsletter` · clé `confirmation-newsletter` (éteinte)

**Notes : SEO 10/10 (version 2027) · GEO sans objet.** La version EN LIGNE (ancienne) a deux défauts que la 2027 corrige.

- Ancienne, en ligne : aucun H1 (un H3 « Lien invalide. » seul) et un lien « Retour à l'accueil » vers `/fr/fr` (`confirmation/newsletter/page.tsx:213` : `href={isFr ? "/fr" : "/en"}` passé à un composant qui préfixe déjà la langue). Cible non testée par le relevé, 404 probable.
- 2027 : H1 « Cette inscription n’a pas pu être confirmée. », lien « Retour à l’accueil » vers `/fr`, `noindex, nofollow` et `referrer: no-referrer` gardés (`confirmation/newsletter/_v2027/meta-2027.ts:18`). Aucun JSON-LD de contenu. Hors plan.
- Correction sans attendre l'allumage : `confirmation/newsletter/page.tsx:213` · actuel `href={isFr ? "/fr" : "/en"}` · proposé `href="/"`.

#### `/fr/desabonnement` · clé `desabonnement` (allumée)

**Notes : SEO 9,5/10 · GEO sans objet.** `noindex, nofollow` dans les deux états (`desabonnement/page.tsx:46`), hors plan (`sitemap.ts:227`), H1 unique, BreadcrumbList seul, title « Désabonnement · Axion-IA.com » (28, sous 30). La 2027 ajoute 3 liens utiles (`/fr/mes-donnees`, `/fr/politique-confidentialite`, `/fr/contact`). Rien de perdu.

#### `/fr/mes-donnees` et `/fr/mes-donnees/export` · clé `mes-donnees` (allumée)

**Notes : SEO 10/10 · GEO sans objet.** `noindex, nofollow` (`mes-donnees/page.tsx:30`, `mes-donnees/export/page.tsx:39`), hors plan (`sitemap.ts:228` et `:233`), `robots.txt` bloque `/fr/mes-donnees/` (donc `/export`, `src/app/robots.ts:33`). Title « Mes données RGPD · Axion-IA.com » (31). H1 unique ; les 6 H2 de droits deviennent 6 repliables sous « Vos six droits ». BreadcrumbList seul. `/export` non rendu par le relevé (jeton) : code seulement.

#### `/fr/vivier-opposition` · clé `vivier-opposition` (allumée)

**Notes : SEO 10/10 · GEO sans objet.** `noindex, nofollow` (`vivier-opposition/page.tsx:42`), hors plan (`sitemap.ts:288`), title 48, H1 unique. La 2027 ajoute le fil d'Ariane et 3 liens. Rien de perdu.

#### `/fr/espace-ressources`, `/fr/espace-ressources/connexion`, `/fr/mes-ressources` · clé `espace-ressources` (allumée)

**Notes : SEO 9,5/10 · GEO sans objet.** Title doublé dans les deux états.

- `/fr/espace-ressources` et `/fr/mes-ressources` : 307 vers `/fr/espace-ressources/connexion` (deux états). Correct pour un espace privé.
- Connexion : `noindex, nofollow`, pas de canonical, H1 unique, aucun JSON-LD, hors plan.
- Title servi : « Espace ressources — Axion-IA.com · Axion-IA.com » (47) : marque doublée et tiret cadratin. Source : `espace-ressources/layout.tsx:29` (`"Espace ressources — Axion-IA.com"`) plus le gabarit `layout.tsx:213`.
- Correction : `espace-ressources/layout.tsx:29` · proposé `title: "Espace ressources"` (servi : « Espace ressources · Axion-IA.com », 32). Même faute probable sur `mes-ressources/page.tsx:27` (`"Mes ressources · Axion-IA.com"`, non rendu) · proposé `title: "Mes ressources"`.

#### `/fr/verifier-attestation/[token]` · clé `verifier-attestation` (allumée ; code seulement)

**Notes : SEO 9/10 (code) · GEO sans objet.** `noindex, nofollow` (`verifier-attestation/[token]/page.tsx:39-41`), route dynamique à jeton, hors plan, aucune ligne dans `robots.txt` (bien : le `noindex` reste lisible). Aucun `title` dans les métadonnées : la page hérite du titre par défaut du layout (« Axion-IA.com — L’IA chez vous, partout en France », `layout.tsx:210`). Rendu non vérifié (jeton).

- Correction : `verifier-attestation/[token]/page.tsx:39` · proposé `title: "Vérifier une attestation",` (servi : « Vérifier une attestation · Axion-IA.com », 39).

#### `/questionnaire/[id]/[jeton]` · clé `questionnaire-client` (allumée ; code seulement)

**Notes : SEO 9/10 (code) · GEO sans objet.** `noindex, nofollow, nocache` (`src/app/questionnaire/layout.tsx:41`, `[id]/[jeton]/page.tsx:33`), hors `[locale]`, hors plan. Title « Questionnaire — Axion-IA » (`questionnaire/layout.tsx:40` et `[id]/[jeton]/page.tsx:32`) : tiret cadratin et marque sans « .com », dans les deux états. Proposé : « Questionnaire · Axion-IA.com » (28).

#### `/fr/portail/*` · clé `portail` (éteinte)

**Notes : SEO 9,5/10 (version 2027) · GEO sans objet.** `noindex, nofollow` par le layout (`portail/layout.tsx:43`), hors plan, aucun JSON-LD.

- `/fr/portail/demander-acces` : title « Accéder à mon espace stagiaire » (30), sans marque, deux états.
- `/fr/portail/acces-invalide` : title « Lien invalide » (13) ; l'ancienne n'a AUCUN H1, la 2027 en pose un (« Ce lien ne fonctionne plus ») et ajoute 4 liens. Gain à l'allumage.
- Proposé : `portail/acces-invalide/page.tsx:17` · « Lien invalide · Axion-IA.com » ; `portail/demander-acces/page.tsx:17` · « Accéder à mon espace stagiaire · Axion-IA.com » (46). Les autres écrans (`mon-espace`, `signer`, `emarger`, `presence`, `enquete`) ne sont pas rendus : non vérifiés.

#### `/fr/espace-formateur/*` · clé `espace-formateur` (éteinte)

**Notes : SEO 10/10 (version 2027) · GEO sans objet.** `noindex, nofollow` (`espace-formateur/layout.tsx:24`). `/fr/espace-formateur` : 307 vers la connexion.

- Ancienne, en ligne : title « Espace formateur — Axion-IA · Axion-IA.com » (42) : tiret cadratin, « Axion-IA » seul et marque répétée (`espace-formateur/layout.tsx:23`).
- 2027 : « Connexion à l’espace formateur · Axion-IA.com » (45). Gain.
- Correction sans attendre : `espace-formateur/layout.tsx:23` · proposé `title: "Espace formateur"`. Écrans connectés non rendus : non vérifiés.

#### Page 404 · clé `erreur` (éteinte, et sans effet) : `src/app/[locale]/not-found.tsx`, `[...catchall]`

**Notes : SEO 8,5/10 · GEO sans objet.** Le title doublé est en ligne, et la version 2027 de la 404 est écrite mais branchée nulle part.

| Élément                                                                                                                                  | Ancienne                                                                 | 2027      | Verdict                                  |
| ---------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------ | --------- | ---------------------------------------- |
| statut                                                                                                                                   | 404                                                                      | 404       | égal                                     |
| title, `notFound()` d'une page existante (`/fr/retrouvez`, `/fr/plan-du-site` et `/fr/presse/kit-media` en état A, `/fr/appel/annuler`…) | « Page introuvable · Page not found · Axion-IA.com · Axion-IA.com » (63) | identique | dégradé, contraire à la décision de Will |
| title, URL inconnue à un segment (`/fr/page-qui-n-existe-pas`, `/fr/cgv`)                                                                | « Page introuvable · Axion-IA.com » (31)                                 | identique | égal                                     |
| robots                                                                                                                                   | `noindex` + `noindex, nofollow` (deux balises)                           | idem      | égal                                     |
| canonical / hreflang                                                                                                                     | aucun                                                                    | aucun     | égal (voulu)                             |
| JSON-LD de contenu                                                                                                                       | aucun                                                                    | aucun     | égal                                     |

**Source exacte du doublon** :

- `src/app/[locale]/not-found.tsx:26` : `title: "Page introuvable · Page not found · Axion-IA.com"`. La marque est écrite à la main.
- `src/app/[locale]/layout.tsx:213` : `template: "%s · Axion-IA.com"`. Le gabarit l'ajoute une seconde fois.
- Le title « propre » de 31 caractères ne vient PAS du catchall. Une URL inconnue à un seul segment est prise par la route `(admin)/[adminPrefix]` : son layout rend `title.default = "Page introuvable"` hors session (`src/lib/titre-console.ts:10` et `:14`, appelé par `(admin)/[adminPrefix]/layout.tsx:207-215`), puis `notFound()` (`layout.tsx:281-282`), et le gabarit ajoute la marque une fois. Le catchall (`[...catchall]/page.tsx:44`) ne sert que les URL à plusieurs segments, qui tombent alors sur `not-found.tsx:26`, donc sur le title doublé (non rendu par le relevé : déduit du code).
- La version 2027 existe (`src/app/maintenance/_v2027/Corps404.tsx:24`, `meta-2027.ts:10-16` avec `title: TITRE_404` en chaîne simple) mais aucun fichier ne l'importe : `not-found.tsx` n'appelle jamais `pageNouvelle("erreur")`. La clé `erreur` de `pages.ts` ne commande rien ; les états A et N sont identiques.

**Plan de correction** :

1. `src/app/[locale]/not-found.tsx:26` · actuel `title: "Page introuvable · Page not found · Axion-IA.com",` · proposé `title: "Page introuvable",` (servi : « Page introuvable · Axion-IA.com », 31) · SEO +0,5, décision de Will tenue dans les deux états, tout de suite.
2. `src/app/[locale]/not-found.tsx:33` (composant `LocaleNotFound`) · proposé, pour que la clé `erreur` serve : rendre `Corps404_2027` quand `pageNouvelle("erreur", "fr")` est vrai. Le titre reste celui de la ligne 1 (une `metadata` statique ne lit pas la clé).
3. `src/app/maintenance/_v2027/contenu-2027.ts:34` · actuel `` href: `/fr${RDV.href}?depuis=erreur-404` `` · proposé `` href: `/fr${RDV.href}` `` · à corriger AVANT de brancher la 404 de 2027.
4. Le corps de la 404 n'apparaît pas dans le HTML du relevé sans JavaScript (flux de dev) : H1 et liens non vérifiés ; à contrôler en production (`curl` sur une URL inconnue).

#### `/fr/retrouvez` · clé absente de `pages.ts`

**Sans note (page non servie).** 404 dans les deux états, avec le title doublé ci-dessus. Le code est prêt (`retrouvez/page.tsx:16`, `:25`, `:36` : clé lue par transtypage, `notFound()` tant qu'elle n'existe pas). La page est hors plan tant que la clé ne vaut pas « nouvelle » (`src/lib/seo/indexabilite-plan.ts:66-67`), aucune page ne la lie (0 lien entrant au relevé), et la route est déclarée (`src/i18n/routing.ts:177`). Rien à corriger avant la création de la clé ; à auditer en entier le jour où elle entre dans `pages.ts`.

---

#### Corrections communes à la famille

1. **`?depuis=` sur le bouton d'appel** : `src/components/pages-2027/socle/BoutonAppel.tsx:23`. Une ligne corrige `/fr/a-propos` (2 liens), `/fr/methodologie` (2), `/fr/transparence` (1), `/fr/charte-editoriale` (1), et toutes les autres familles qui utilisent ce composant. Reste à part : `src/app/maintenance/_v2027/contenu-2027.ts:34`.
2. **Title 404 doublé** : `src/app/[locale]/not-found.tsx:26`, une ligne.
3. **Titles des espaces privés** écrits avec la marque ou « — » dans le layout : `espace-ressources/layout.tsx:29`, `portail/layout.tsx:42`, `espace-formateur/layout.tsx:23`, `mes-ressources/page.tsx:27`, `src/app/questionnaire/layout.tsx:40`. Règle : chaîne simple sans marque, le gabarit l'ajoute.
4. **Marque « Axion-IA » sans « .com »** dans les 8 titles et descriptions légales : `src/content/legal.ts` (lignes citées plus haut). Les deux versions sont touchées.
5. **Gabarit légal** (`mentions-legales/_v2027/CorpsLegal.tsx:238`, `:257-258`) : sommaire ouvert, première rubrique ouverte, ancre placée dans le `<details>`. Vaut pour les 8 pages légales ; le même principe s'applique à `accessibilite/_v2027/CadreTexte.tsx:130-131`.
6. **« En bref » = ancienne introduction** sur les pages de texte : longueur à ramener entre 30 et 45 mots sur mentions légales (68), CGV (65), confidentialité (14), cookies (14), RGPD (19), déplacement (19), règlement intérieur (19), accessibilité (8). Le texte d'introduction juridique ne doit pas être réécrit : poser `data-en-bref` sur une phrase de résumé distincte, validée par Will.
7. **`llms.txt`** (`src/app/_llms/llms-txt-court.ts:140`, bloc « Qui sommes-nous, contact ») : pages de confiance absentes alors que leurs voisines y sont : `/fr/equipe`, `/fr/methodologie`, `/fr/transparence`, `/fr/charte-editoriale`, `/fr/corrections`, `/fr/sous-processeurs`, `/fr/presse/kit-media`. Une ligne chacune ; fichier tenu par PC 3.
8. **« AXION IA SAS » dans le texte visible** hors mentions légales et CGV : `a-propos/_v2027/contenu-2027.ts:231`, `presse/_v2027/contenu-2027.ts:78` et `:127`.
9. **Sources externes** : aucune sur `/fr/transparence`, `/fr/charte-editoriale` et les 8 pages légales, qui citent pourtant des textes officiels. Un lien EUR-Lex ou Légifrance par texte cité.
10. **Plan du site HTML** : ajouter `/fr/equipe` et `/fr/presse/kit-media` (`plan-du-site/_v2027/contenu-2027.ts:90-96`).

#### Régressions bloquantes de la famille

**Pages DÉJÀ allumées (en ligne)** : à corriger en premier.

1. `/fr/presse` : `FAQPage` et `Person` retirés alors que le contenu correspondant est visible ; title de 63 caractères ; description qui annonce un texte de 55 mots absent de la page ; « AXION IA SAS » visible 3 fois.
2. `/fr/presse/kit-media` : page indexable absente de `pages.xml` (pas de clé dans `routing.ts`), sans date visible.
3. `/fr/methodologie` : 4 questions sur 10 perdues, liens vers `/fr/audit` et `/fr/formations` perdus, `?depuis=`.
4. `/fr/a-propos` : 6 questions sur 9 perdues (où, depuis quand, combien, comment contacter), `?depuis=` deux fois.
5. `/fr/charte-editoriale` : −48 % de texte, 4 H2 perdus, 3 questions tronquées, `?depuis=`.
6. `/fr/transparence` : « AI Act » et « RGPD » sortis du texte, `?depuis=`.
7. `/fr/contact` : 6 liens d'offres sur 11 perdus, « devis » sorti du title et du texte, question de référence reformulée au lieu d'être importée.
8. Pages légales : lien `#article-47` (cité par `llms.txt`, `/fr/methodologie`, `/fr/presse`) qui arrive sur une rubrique fermée au téléphone ; sommaire fermé.
9. `/fr/preferences-cookies` : `index, follow` à passer en `noindex, follow` (défaut présent aussi dans l'ancienne version).
10. Title 404 doublé (`not-found.tsx:26`) : en ligne aujourd'hui, quel que soit l'état des clés.

**Défauts en ligne dans les ANCIENNES versions de pages éteintes** (à corriger sans attendre l'allumage) :

- `/fr/confirmation/newsletter` : pas de H1 et lien vers `/fr/fr`.
- `/fr/espace-formateur/connexion` : title « Espace formateur — Axion-IA · Axion-IA.com ».
- `/fr/portail/acces-invalide` : pas de H1.

**Pages éteintes** : à corriger avant l'allumage.

- `equipe-hub` : liens `/devenir-commercial-ia` et `/carrieres` sans `/fr` (301), aucune date visible, « En bref » de 89 mots, H2 « Ce que fait Axion-IA.com » et 4 liens d'offres perdus.
- `erreur` : la 404 de 2027 n'est branchée nulle part et porte un `?depuis=erreur-404` ; allumer la clé ne changerait rien.
- `equipe-williams`, `confirmation-newsletter`, `portail`, `espace-formateur`, `presse-communique` : aucun blocage relevé ; les trois du milieu améliorent l'existant.

---

## 4. Cohérence d'ensemble du site

Les comptes de cette partie portent sur les 211 adresses relevées. Ils comparent l'état A (tout à « ancienne ») et l'état N (tout à « nouvelle »).

### 4.1 Maillage interne

**En-tête et pied.** 43 liens dans l'ancien socle, 44 dans le nouveau. Perdus : `/fr/espace-formateur` (devenu `/fr/espace-formateur/connexion`, mieux : plus de redirection 307) et `/sitemap-index.xml` (remplacé par `/fr/plan-du-site`). Ajoutés : `/fr/plan-du-site`, `/fr/ressources`. Le socle est identique d'une page à l'autre. Rien n'est perdu ici.

**Dans le contenu des pages**, la refonte déplace le poids des liens :

| Cible                                      | Pages qui la lient depuis leur contenu, A → N | Lecture                                                                         |
| ------------------------------------------ | --------------------------------------------- | ------------------------------------------------------------------------------- |
| `/fr/journee-ia`                           | 33 → 104                                      | l'offre phare est poussée partout : voulu                                       |
| `/fr/equipe/williams`                      | 7 → 78                                        | lien « qui est derrière » sur chaque page : bon pour E-E-A-T                    |
| `/fr/conditions-generales`                 | 4 → 36                                        | renvoi à l'article 47.10                                                        |
| `/fr/secteurs`                             | 6 → 17                                        | mieux                                                                           |
| `/fr/audit`                                | 64 → 35                                       | **perte** : la page d'offre la plus liée perd près de la moitié de ses entrants |
| `/fr/formations`                           | 44 → 34                                       | perte                                                                           |
| `/fr/implantations`                        | 44 → 30                                       | perte                                                                           |
| chaque région `/fr/implantations/<region>` | 35 → 14 à 16                                  | **perte** : les listes de régions ont été retirées des pages d'offre            |
| `/fr/formations/par-ville/<ville>`         | 7 → 0                                         | **perte totale** dans le relevé : les fiches formation ne les lient plus        |
| `/fr/faq/par-thematique`                   | 9 → 0                                         | **orpheline** dans la version 2027                                              |
| `/fr/a-propos`                             | 9 → 2 (plus le socle)                         | perte dans le contenu                                                           |
| `/fr/visibilite-entreprise`                | 4 → 1                                         | perte                                                                           |

Correction commune : un bloc « maillage » de fin de page, court et replié au téléphone, qui rend aux pages d'offre leurs liens vers les régions et vers `/fr/audit` (dossier `src/components/pages-2027/maillage/`, déjà présent). C'est le point où « visuel avant le texte » coûte le plus : ces listes de liens ne se voyaient presque pas, elles se retirent sans que personne le remarque, et les pages de région et de ville n'ont pas d'autre source de liens que le hub.

### 4.2 Pages orphelines ou presque (version 2027, pages indexables)

Moins de 2 liens entrants depuis le contenu d'une autre page relevée, et absentes de l'en-tête et du pied :

| Page                                          | Entrants A        | Entrants N | Remarque                                                                                 |
| --------------------------------------------- | ----------------- | ---------- | ---------------------------------------------------------------------------------------- |
| `/fr/faq/par-thematique`                      | 9                 | 0          | à relier depuis `/fr/faq` (le hub 2027 lie les thèmes un par un, pas l'index)            |
| `/fr/blog/categorie`                          | 2                 | 0          | à relier depuis `/fr/blog`                                                               |
| `/fr/actualites`                              | 0                 | 0          | au plan `pages.xml`, citée dans `llms.txt`, liée par aucune page relevée ; défaut ancien |
| `/fr/podcast`                                 | 0                 | 0          | défaut ancien                                                                            |
| `/fr/memo-isere`                              | 0                 | 0          | page d'annonce : normal, mais elle est indexable et au plan                              |
| `/fr/politique-deplacement`                   | 0                 | 0          | à lier depuis les CGV et le pied                                                         |
| `/fr/implantations/<region>/departement/<nn>` | lié par la région | 0          | les régions 2027 ne lient plus les départements, qui n'ont pas de version 2027           |
| `/fr/cartographie`                            | 1                 | 1          | seule la Journée IA la lie                                                               |
| `/fr/connaissances`                           | 0                 | 1          |                                                                                          |
| `/fr/diagnostic`                              | 2                 | 1          |                                                                                          |
| `/fr/visibilite-entreprise`                   | 4                 | 1          |                                                                                          |
| `/fr/presse/kit-media`                        | (404)             | 1          | page neuve, absente de tous les plans                                                    |
| `/fr/ressources/barometre-ia-tpe-pme-2027`    | 1                 | 1          |                                                                                          |
| `/fr/plan-du-site`                            | (404)             | 0 + pied   | normal                                                                                   |

Pages neuves bien reliées entre elles mais peu par le reste du site : les 7 `/fr/pour/<public>` (7 entrants chacune, venus des sœurs et du plan du site) et les 4 `/fr/ce-que-l-ia-fait` (4). Elles méritent un lien depuis l'accueil, `/fr/secteurs` et les pages d'offre.

### 4.3 Plans du site

- **Pages indexables de la version 2027 absentes de tout plan** : `/fr/presse/kit-media` (en ligne) ; `/fr/sites-web-augmentes/magento`, `/prestashop`, `/woocommerce`, `/ux-ui-product-design` (en ligne, oubli ancien : elles ne sont pas déclarées dans `src/i18n/routing.ts:194-204`, donc jamais lues par la boucle de `pages.xml`) ; `/fr/preferences-cookies` (indexable mais exclue du plan : à passer en `noindex, follow`, c'est une page technique).
- `/fr/ce-que-l-ia-fait` et ses 3 cas : absentes tant que les clés sont éteintes, ajoutées par `src/app/sitemap.ts:921-940` à l'allumage. Conforme.
- `/fr/plan-du-site` et les 7 `/fr/pour/<public>` : au plan parce que leurs clés sont allumées (`src/lib/seo/indexabilite-plan.ts:64`, `sitemap.ts:901-915`). Conforme. Retour arrière : repasser une clé à « ancienne » retire la page du plan dans la même mise en ligne.
- Doublon ancien, toujours là : `/fr/formations`, `/fr/formations/metiers`, `/fr/formations/secteurs` figurent dans `pages.xml` ET dans `formations.xml` (constat Q de seo-outil, suivi par PC 3).
- Aucune page `noindex` relevée ne figure dans un plan.

### 4.4 Redirections et 404

- Tenu : `/en` → 301 `/fr` ; `/en/about` → 301 `/fr/a-propos` ; `/formations` → 301 `/fr/formations` ; barre finale → 308 ; `/fr/catalogue` → 307 `/fr/formations` ; `/fr/cas-concrets` → 301 `/fr/methodologie`. Identiques dans les deux versions.
- Non fait (point 4 de `A-REPORTER-DANS-LE-CODE.md`) : les secteurs gardent leurs adresses à underscore (`/fr/secteurs/btp_immobilier`) ; `/fr/secteurs/btp-immobilier` répond 404. Aucun lien à tiret n'a été trouvé dans les pages 2027, sauf `/fr/secteurs/collectivites-public` (§ 3.4), qui est à la fois à tiret et cassé.
- `/fr/cgv` répond 404 et aucune page relevée ne le lie.
- Liens des pages 2027 qui passent par une redirection : `/carrieres` et `/devenir-commercial-ia` depuis `/fr/equipe` (301, il manque `/fr`) ; `/devenir-commercial-ia/candidature?depuis=annonce-haut` depuis `/fr/indeed` et `/fr/leboncoin` (301) ; `/fr/observatoire-ia/participer` depuis `/fr/observatoire-ia` (301 vers `/fr/diagnostic#observatoire`).

### 4.5 Titles et descriptions : doublons et gabarits

- **Aucun title en double** parmi les pages indexables 2027.
- **Une description en double** : `/fr/blog` et `/fr/blog/page/2` (attendu pour une pagination ; ajouter « Page 2. » en tête suffit).
- **Titles hors 30-60 caractères** (13) : `/fr/presse` 63 ; `/fr/blog/categorie` 67 ; `/fr/blog/page/2` 66 ; `/fr/stack-ia/copilot-365` 67 ; `/fr/faq/geo-tpe-rural` 69 ; `/fr/faq/geo-metropoles` 63 ; `/fr/faq/definition-axion-ia` 27 ; 5 articles du centre d'aide de 63 à 73 ; `/fr/centre-aide/categorie/livraison` 29.
- **Descriptions hors 120-158** (14) : `/fr/observatoire-ia` 88 et `/fr/comparaisons` 82 (créées par la version 2027) ; `/fr/politique-deplacement` 107 ; 4 articles et 6 catégories du centre d'aide de 51 à 110 (défaut ancien) ; une page par fonction à 119.
- **Descriptions coupées par « … »** (12) : 5 fiches de FAQ, 3 pages `interventions`, `/fr/implementation/par-techno`, `/fr/conditions-generales`, `/fr/reglement-interieur`, `/fr/stack-ia/copilot-365`. La coupe est faite par `truncateMetaDescription` (`src/lib/seo.ts`) : la description source dépasse 158 caractères. À réécrire à la source, pas à couper.
- **Descriptions en gabarit**, mesure de ressemblance de Jaccard sur les mots : fiches d'outils IA 0,92 ; fiches du glossaire 0,85 à 0,90 ; villes 0,84 à 0,88. Seuil de la norme : 0,8 (N3 c). Pour le glossaire et les outils, c'est une **régression** : l'ancienne version donnait la définition ou la phrase propre à la fiche. Pour les villes, c'est l'état ancien, inchangé.
- **Gabarit de title** : séparateur « · » partout, sauf `/fr/devenir-commercial-ia` (« | »). Titles sans la marque en suffixe mais avec la marque dans le texte : `/fr/presse`, `/fr/presse/kit-media`, `/fr/visibilite-entreprise`, `/fr/avis`, `/fr/faq/definition-axion-ia` (correct : la fabrique évite le doublon).

### 4.6 Cannibalisation

Lecture des title, H1 et premiers H2 des pages 2027, sans donnée de la Search Console.

| Requête visée                                         | Pages qui la portent dans le title ou le H1                                                                   | Risque                                                                                                 | Conseil                                                                                                                                         |
| ----------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| « formation IA en entreprise »                        | `/fr/formations` (title et H1) ; chaque région et chaque ville (« Formation IA en entreprise à Lyon »)        | moyen, ancien                                                                                          | garder le hub comme page mère ; les villes gardent le nom du lieu en 2e mot-clé ; lier villes → hub avec l'ancre « formation IA en entreprise » |
| « audit IA » et « prix audit IA »                     | `/fr/audit`, `/fr/prix-audit-ia`, `/fr/audit/cible`, `/fr/journee-ia` (« audit et formation IA chez vous »)   | moyen, **aggravé** : le title 2027 de la Journée IA commence par « audit » et `/fr/audit` perd « PME » | rendre « PME » à `/fr/audit` ; laisser le prix à `/fr/prix-audit-ia` ; la Journée IA garde « Journée IA » en tête                               |
| « coaching IA »                                       | `/fr/un-a-un` et 4 pages `interventions`                                                                      | faible : 3 des 4 ont leur canonical vers `/fr/un-a-un`                                                 | conforme ; `/fr/interventions/coaching-decouverte` garde un title distinct                                                                      |
| « mise en place de l'IA » / « automatiser avec l'IA » | `/fr/implementation` (2027 : « Mise en place ») ; 8 pages par fonction (2027 : « Automatiser … avec l'IA »)   | moyen, **créé par la refonte** : le hub quitte « automatiser » au moment où ses 8 filles le prennent   | acceptable si le hub garde « automatiser » dans sa description et un H2 ; sinon rendre le mot au title                                          |
| « sites web IA » / « chatbot IA »                     | `/fr/sites-web-augmentes`, `/fr/implementation/chatbot`, `/fr/sites-web-augmentes/chatbot-rag`                | moyen, ancien                                                                                          | H1 distincts déjà ; croiser les liens avec des ancres différentes                                                                               |
| « IA pour les PME / TPE / ETI »                       | `/fr/pour/pme`, `/tpe`, `/eti` (neuves) ; `/fr/audit/strategique-pme` ; ancien `/fr/audit` (« Audit IA PME ») | faible si `/fr/audit` garde « audit » comme sujet                                                      | lier `/fr/pour/pme` → `/fr/audit` avec l'ancre « audit IA pour PME »                                                                            |
| « apporteur d'affaires IA »                           | `/fr/devenir-commercial-ia`, `/fr/memo-isere` (indexables), `/fr/indeed`, `/fr/leboncoin` (noindex)           | faible                                                                                                 | `/fr/memo-isere` garde « Isère » en tête ; envisager `noindex` : c'est une page d'annonce                                                       |
| « questions fréquentes IA »                           | `/fr/faq`, `/fr/faq/par-thematique`, `/fr/centre-aide`                                                        | faible                                                                                                 | titles déjà distincts                                                                                                                           |

### 4.7 Harmonie des gabarits de métadonnées

- La règle N7 (tout passe par `buildProductMetadata`, textes dans un `contenu.ts`) est suivie par la grande majorité des pages 2027. Écarts : robots à la main sur 8 pages (S7) ; `hreflang="fr-FR"` au lieu de `fr` sur `/fr/galerie` (ancien) ; title écrit avec la marque et « | » sur la page des apporteurs.
- `id="hero-heading"` sur le H1 : 130 pages 2027 indexables sur 166. Les 36 autres sont surtout celles qui gardent l'ancien corps (villes, départements, `/fr/carrieres`, `/fr/equipe/williams`) et quelques pages 2027 (centre d'aide, FAQ) : à poser pour que le `speakable` ait partout la même cible.
- Bloc « En bref » : présent sur 162 pages, mais de longueur très inégale. Hors de la fourchette 25-60 mots : 45 pages. Trop court : les 14 pages « sites web » (14 à 18 mots, limite écrite dans leur contenu), les catégories du centre d'aide (9 à 16), `/fr/accessibilite` (8), plusieurs pages légales (14 à 19). Trop long : villes (202 à 210 mots : ce sont trois paragraphes entiers marqués `data-en-bref`), régions (70), `/fr/equipe` (89), mentions légales (68), CGV (65). Un bloc « En bref » doit pouvoir être cité seul par une IA : 30 à 45 mots, qui dit qui, quoi, pour qui, où.
- `FAQPage` : 122 nœuds dans la version 2027. `author` et `publisher` sur 111, `dateModified` sur 43 seulement, `@id` sur 34. La norme (N13) demande `dateModified` égal à la date visible et un `@id` `…#faq`. Correction dans le composant commun `src/components/pages-2027/socle/Faq.tsx:55-61` : lui passer l'adresse de la page et la date, et les transmettre à `buildFaqJsonLd`.
- `WebPage.breadcrumb` relié par `@id` : 81 nœuds sur 117. À généraliser (`src/lib/seo/breadcrumb-node.ts`).

### 4.8 Core Web Vitals

Cibles : LCP mobile ≤ 1 800 ms, CLS 0, INP ≤ 100 ms.

- **Aucun temps n'a pu être mesuré** (pas d'accès au site en ligne ; un serveur de développement ne donne pas de temps valable). Le seul juge reste le `lhci` d'après mise en ligne et les données de terrain à 28 jours. Je ne donne donc ni LCP ni INP.
- **CLS** : 0 sur les 42 pages rendues en local au téléphone, au chargement puis en défilant jusqu'en bas. Toutes les images des pages 2027 ont `width` et `height`, sauf 2 (S10).
- **Élément LCP** : relevé au § 2, S10. Deux points à vérifier en production : le bandeau de consentement comme plus grand élément sur `/fr/journee-ia` et `/fr/contact` ; l'image de héros sans priorité sur 5 gabarits.
- **INP** : la version 2027 remplace des accordéons en JavaScript par des `<details>` natifs (41 sur l'accueil, 0 script ajouté) : cela va dans le bon sens. Non mesuré.
- **Poids** : non mesuré. Les pages 2027 chargent beaucoup de SVG en ligne (109 balises `<svg>` sur l'accueil) : à surveiller dans le poids du HTML et du `<head>` (plafond de 300 Ko pour l'aperçu WhatsApp, décision du 16/12 ; l'alignement du 16/12 relevait déjà 304 Ko sur `/fr` en production).

---

## 5. Conclusion

### 5.1 Régressions bloquantes, à corriger avant tout nouvel allumage

**A. Sur des pages déjà en ligne (clé à « nouvelle »).** Ordre conseillé : d'abord ce qui touche le plus de pages.

| #   | Régression                                                                                                                                                                                       | Pages                                                                                         | Où corriger                                                                                                                         | Détail                                                 |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------ |
| A1  | Liens `/fr/appel?depuis=…` (205 liens, 113 pages)                                                                                                                                                | toutes les pages 2027 qui ont un bouton d'appel                                               | `src/components/pages-2027/socle/BoutonAppel.tsx:23`, plus les liens en dur listés par famille                                      | § 2 S1                                                 |
| A2  | 13 nœuds `Course` retirés                                                                                                                                                                        | `/fr/formations` (4), `/fr/formations/metiers` (9)                                            | `formations/_v2027/jsonld-2027.ts`, `formations/metiers/_v2027/jsonld-liste.ts`, avec `buildCourseJsonLd`                           | § 3.2                                                  |
| A3  | Fiches formation (22 pages) : `Service` retiré, 8 questions sur 11, 71 à 75 % du texte, 64 cibles de liens sur 71                                                                                | `/fr/formations/<slug>`                                                                       | `formations/_v2027/fiche-donnees.ts:126-135` (filtre et `.slice(0, 4)`) et le corps de la fiche                                     | § 3.2                                                  |
| A4  | `/fr/faq` : `FAQPage` de 50 questions retiré, 63 % du texte ; pages de thème réduites à la première phrase de chaque réponse ; fiches amputées des deux tiers                                    | `/fr/faq`, `/fr/faq/par-thematique/<theme>`, `/fr/faq/<slug>`                                 | `faq/_v2027/`                                                                                                                       | § 3.5                                                  |
| A5  | Mot-clé sorti du title et du H1, avec perte de plus de 60 % du texte                                                                                                                             | `/fr/audit` (« PME »), `/fr/implementation` (« automatiser »), `/fr/un-a-un` (« individuel ») | fichiers `contenu-2027.ts` et `meta` de chaque page                                                                                 | § 3.1, 3.2, 3.3                                        |
| A6  | Plan d'images qui déclare 76 images absentes des pages 2027 ; `ImageObject` de `/fr/audit` qui décrit des images absentes ; image d'article de blog déclarée différente de l'image affichée      | pages d'offre, `/fr/blog/<slug>`                                                              | `src/lib/seo/page-images.ts:282`, `audit/_v2027/jsonld-2027.ts:77`, `blog/_v2027/CorpsArticle.tsx:324-329`                          | § 2 S2, § 3.1, § 3.6                                   |
| A7  | Lien cassé (404)                                                                                                                                                                                 | `/fr/pour/administrations` → `/fr/secteurs/collectivites-public`                              | `pour/[public]/_v2027/CorpsPour.tsx:139` : écrire `/secteurs/collectivites_public` ; corriger l'attendu de `pour-2027.spec.tsx:205` | § 3.4                                                  |
| A8  | Descriptions devenues un gabarit (ressemblance 0,83 à 0,92)                                                                                                                                      | fiches `/fr/glossaire/<slug>`, `/fr/stack-ia/<outil>`                                         | fabriques de métadonnées des deux gabarits : reprendre la définition, ou la phrase propre à l'outil                                 | § 3.5                                                  |
| A9  | `/fr/presse` : `FAQPage` et `Person` retirés alors que le contenu reste visible ; title de 63 caractères ; `/fr/presse/kit-media` dans aucun plan                                                | `/fr/presse`, `/fr/presse/kit-media`                                                          | `presse/_v2027/jsonld-2027.ts`, `src/i18n/routing.ts`                                                                               | § 3.7                                                  |
| A10 | Gabarit « sites web » : le JSON-LD nomme « Assistant IA : … » des pages qui ne sont pas un assistant ; « En bref » de 14 à 18 mots ; briques de mise en place avec l'image de partage de l'audit | 13 pages `/fr/sites-web-augmentes/<slug>`, 9 briques                                          | `sites-web-augmentes/_v2027/jsonld-2027.ts:130` et `:142`, `contenu-2027.ts:227` ; `implementation/_v2027/meta-briques-2027.ts:26`  | § 3.3                                                  |
| A11 | `/fr/devenir-commercial-ia` : title avec « \| », H1 sans mot-clé, « partout en France » retiré                                                                                                   | page de référence du design                                                                   | `devenir-commercial-ia/_v2027/contenu-2027.ts:30`                                                                                   | § 3.4                                                  |
| A12 | Journée IA : 8 questions sur 15 retirées ; le nœud `Service` `…/journee-ia#service` a deux descriptions selon la page                                                                            | `/fr/journee-ia`, `/fr`, `/fr/prix-audit-ia`                                                  | `journee-ia/_v2027/jsonld-2027.ts:33`, `src/lib/seo/journee-ia-service.ts:35`                                                       | § 3.1                                                  |
| A13 | Pages d'avis : la phrase sous le H1 est en `display:none` sous 768 px                                                                                                                            | `/fr/avis`, `/fr/avis/charte`, `/fr/avis/deposer`                                             | `avis/_v2027/commun.tsx:64`, `public/refonte/pages/avis.css:20-22`                                                                  | § 3.6 (norme N12 : Google indexe la version téléphone) |
| A14 | `HowTo` retirés hors de l'essai D21                                                                                                                                                              | `/fr/formations`, fiches formation, `/fr/un-a-un`, `/fr/implementation`                       | à déclarer à PC 3 ; ne pas en retirer d'autres                                                                                      | § 2 S3                                                 |
| A15 | `llms.txt` : accroche de l'ancien accueil, durées que les pages ne donnent plus, pages neuves absentes                                                                                           | `/llms.txt`, `/llms-full.txt`                                                                 | `src/app/_llms/faits-communs.ts:50`, `reference.ts`, `llms-txt-court.ts`                                                            | § 2 S4                                                 |

**B. Sur des pages encore éteintes : ne pas allumer la clé avant correction.**

| Clé                                                                 | Pourquoi                                                                                                                                                                                                                                                                                                                                                                                         | Détail     |
| ------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------- |
| `ville`                                                             | la fiche locale est écartée dès qu'elle contient « Diagnostic IA », « 45 min » ou le mot « grenoble » (`implantations/_v2027/CorpsVille.tsx:43-46` et `:60`) : 48 villes indexées sur 53 perdent leur contenu local, dont Grenoble, ville du siège, tout en restant en `index`. Contraire à « index seulement si contenu local réel ». Corriger les fiches à la source plutôt que de les masquer | § 3.4      |
| `region`                                                            | les régions 2027 ne lient plus les pages de département, qui n'ont pas de version 2027 et deviennent orphelines                                                                                                                                                                                                                                                                                  | § 3.4      |
| `formations-secteurs`                                               | 8 `Course` retirés (même gabarit que `/fr/formations/metiers`, déjà allumée)                                                                                                                                                                                                                                                                                                                     | § 3.2      |
| `blog-rubrique`                                                     | title de 67 caractères, questions métier retirées, fil d'Ariane amputé d'un niveau, `/fr/blog/categorie` sans lien entrant                                                                                                                                                                                                                                                                       | § 3.6      |
| `equipe-hub`                                                        | deux liens sans `/fr` (301), date visible disparue, « En bref » de 89 mots                                                                                                                                                                                                                                                                                                                       | § 3.7      |
| `observatoire`                                                      | description de 88 caractères, deux liens vers une 301                                                                                                                                                                                                                                                                                                                                            | § 3.5      |
| `comparatifs`, `comparatif-fiche`                                   | description de 82 caractères ; « RAG », « fine-tuning », « SaaS » sortis du texte des fiches ; `datePublished` retiré                                                                                                                                                                                                                                                                            | § 3.5      |
| `interventions`                                                     | 43 à 60 % de texte en moins, questions remplacées, « Diagnostic IA » dans une description                                                                                                                                                                                                                                                                                                        | § 3.2      |
| `visibilite-entreprise`, `memo-isere`, `actualite`, `implantations` | pertes de texte et de liens décrites par page                                                                                                                                                                                                                                                                                                                                                    | § 3.4, 3.6 |
| `landing-annonce`                                                   | lien sans `/fr` sur le bouton principal                                                                                                                                                                                                                                                                                                                                                          | § 3.4      |
| `blog-facette`, `erreur`                                            | code jamais servi : allumer la clé ne change rien ; à brancher ou à retirer                                                                                                                                                                                                                                                                                                                      | § 3.6, 3.7 |

**Prêtes à allumer** d'après le relevé, une fois S1 corrigé : `diagnostic`, `demande-devis`, `simulateur-tunnel`, `cas-usage-hub` et `cas-usage` (ensemble), `barometre`, `questionnaire-barometre`, `connaissances`, `actualites`, `podcast`, `confirmation-newsletter`, `portail`, `espace-formateur`, `porte-formateur`, `porte-apporteur`, `equipe-williams`.

### 5.2 Corrections communes, à faire une seule fois dans le socle

1. **Bouton d'appel** : lien nu + événement Plausible (`BoutonAppel.tsx:23`), et test H10 étendu aux dossiers `_v2027` (S1).
2. **Garde de non-régression du JSON-LD** étendue aux gabarits 2027 (`scripts/seo/garde-jsonld.ts`, `scripts/seo/temoins-gabarits.json`) : c'est elle qui aurait arrêté A2, A4, A9 (S3).
3. **Manifeste d'images** réaccordé aux visuels 2027, avec PC 3 (`src/lib/seo/page-images.ts`), et test `images-declarees-vs-rendues` étendu (S2).
4. **Composant `Faq`** (`src/components/pages-2027/socle/Faq.tsx:55-61`) : `@id` `…#faq` et `dateModified` passés à `buildFaqJsonLd` (§ 4.7).
5. **Une règle écrite pour le texte retiré** : chaque H2, question et paragraphe de l'ancienne page est gardé, déplacé ou retiré avec une raison (norme N4). Un test par gabarit qui compare le nombre de questions et de mots avant et après suffirait à l'imposer.
6. **Bloc « En bref »** : 30 à 45 mots partout ; lever la limite « 20 mots au plus » du gabarit sites web ; ne plus poser `data-en-bref` sur trois paragraphes (villes) ni sur l'introduction juridique (§ 4.7).
7. **Bloc de maillage de fin de page** pour rendre aux pages d'offre leurs liens vers `/fr/audit`, les régions et les secteurs (§ 4.1).
8. **Dates** : une seule source pour la date visible et `dateModified` (`src/lib/seo/fraicheur.ts:52-60`) (S5).
9. **Title de la 404** (`src/app/[locale]/not-found.tsx:26`) (S6).
10. **Métadonnées** : robots jamais écrit à la main ; `og:title` sans la marque partout ; `id="hero-heading"` sur tous les H1 ; sélecteurs `speakable` morts retirés (S7, S8, S9).
11. **`llms.txt`** : accroche, durées, pages neuves, pages de confiance (S4).
12. **Plans** : déclarer `/fr/presse/kit-media` et les 4 pages « sites web » oubliées dans `src/i18n/routing.ts` ; `/fr/preferences-cookies` en `noindex, follow` (§ 4.3).

### 5.3 Garder le contenu sans alourdir l'écran : la règle commune

Le design « visuel avant le texte » est compatible avec tout ce qui précède, à quatre conditions. Elles sont déjà tenues par les meilleures pages de la refonte (`/fr/glossaire`, `/fr/guide-ia`, `/fr/audit/demande`, les pages `/fr/pour/<public>`).

1. **Sous le H1** : une phrase « En bref » de 30 à 45 mots, visible au téléphone, qui dit qui, quoi, pour qui, où, et le prix seulement pour la Journée IA.
2. **Sous chaque visuel** : une légende d'une ligne en texte réel, qui dit le fait que le visuel montre (chiffre, étape, résultat). Un fait dessiné qui n'existe pas en texte n'existe pas pour un moteur.
3. **Le détail en repliables natifs `<details>`**, dans le HTML dès le chargement : questions-réponses complètes (40 à 60 mots, la première phrase répond seule), listes longues, conditions. Le premier repliable ouvert. Jamais de `display:none` sur une phrase utile, jamais une réponse coupée à sa première phrase avec un lien « lire la suite ».
4. **En fin de page** : un bloc de liens court (offres voisines, régions, secteurs), replié au téléphone.

Ce qui ne doit pas arriver, et qui est arrivé : retirer une question parce qu'elle « fait du texte », alors qu'elle tenait dans un repliable fermé que personne ne voyait.

### 5.4 Classement des pages

Du plus urgent au plus sain. Tri par moyenne des deux notes, puis par note SEO. Les notes viennent du barème du § 0.5 ; pour un gabarit, la note est celle du cas général (les écarts par adresse sont dans le bloc de la page). 116 pages ou gabarits notés.

| Rang | Page ou gabarit                                                                                                                                        | État            | SEO                                            | GEO              | Détail  |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------- | ---------------------------------------------- | ---------------- | ------- |
| 1    | `/fr/implantations/[region]/[ville]`                                                                                                                   | éteinte         | 5,5                                            | 5,5              | § 3.4   |
| 2    | `/fr/implementation`                                                                                                                                   | allumée         | 5,5                                            | 7                | § 3.3   |
| 3    | `/fr/formations/<slug>`                                                                                                                                | allumée         | 6                                              | 6,5              | § 3.2   |
| 4    | `/fr/audit`                                                                                                                                            | allumée         | 5,5                                            | 7,5              | § 3.1   |
| 5    | `/fr/formations`                                                                                                                                       | allumée         | 6                                              | 8                | § 3.2   |
| 6    | `/fr/un-a-un`                                                                                                                                          | allumée         | 6                                              | 8                | § 3.2   |
| 7    | `/fr/roi`                                                                                                                                              | allumée         | 6                                              | 8                | § 3.3   |
| 8    | `/fr/faq/<slug>` (fiches)                                                                                                                              | allumée         | 6                                              | 8                | § 3.5   |
| 9    | `/fr/sites-web-augmentes/<slug>`                                                                                                                       | allumée         | 7                                              | 7                | § 3.3   |
| 10   | `/fr/implementation/<brique>`                                                                                                                          | allumée         | 7                                              | 7,5              | § 3.3   |
| 11   | `/fr/faq`                                                                                                                                              | allumée         | 7                                              | 7,5              | § 3.5   |
| 12   | `/fr/sites-web-augmentes`                                                                                                                              | allumée         | 7,5                                            | 7                | § 3.3   |
| 13   | `/fr/formations/metiers`                                                                                                                               | allumée         | 6,5                                            | 8,5              | § 3.2   |
| 14   | `/fr/formations/secteurs`                                                                                                                              | éteinte         | 6,5                                            | 8,5              | § 3.2   |
| 15   | `/fr/devenir-commercial-ia`                                                                                                                            | allumée         | 6,5                                            | 8,5              | § 3.4   |
| 16   | `/fr/blog/categorie/[slug]`                                                                                                                            | éteinte         | 7                                              | 8                | § 3.6   |
| 17   | `/fr/interventions/dirigeants`, `/fr/interventions/individuel`, `/fr/interventions/dirigeant-vision-strategique`                                       | éteinte         | 7,5                                            | 7,5              | § 3.2   |
| 18   | `/fr/journee-ia`                                                                                                                                       | allumée         | 8                                              | 7                | § 3.1   |
| 19   | `/fr/interventions/coaching-decouverte`                                                                                                                | éteinte         | 8                                              | 7                | § 3.2   |
| 20   | `/fr/faq/par-thematique/<categorie>`                                                                                                                   | allumée         | 7                                              | 8,5              | § 3.5   |
| 21   | `/fr/blog/categorie`                                                                                                                                   | éteinte         | 7,5                                            | 8                | § 3.6   |
| 22   | `/fr/centre-aide/categorie/<slug>`                                                                                                                     | allumée         | 8,5                                            | 7                | § 3.5   |
| 23   | `/fr/presse`                                                                                                                                           | allumée         | 7                                              | 9                | § 3.7   |
| 24   | `/fr/secteurs/[secteur]`                                                                                                                               | allumée         | 7,5                                            | 8,5              | § 3.4   |
| 25   | `/fr/audit/cible`, `/fr/audit/strategique-pme`, `/fr/audit/strategique-eti`                                                                            | allumée         | 8                                              | 8                | § 3.1   |
| 26   | `/fr/implantations/[region]/departement/[code]` · pas de clé (aucune version 2027)                                                                     | sans clé        | 8                                              | sans objet       | § 3.4   |
| 27   | `/fr/stack-ia`                                                                                                                                         | allumée         | 8                                              | 8                | § 3.5   |
| 28   | `/fr/centre-aide/<slug>` (articles)                                                                                                                    | allumée         | 7,5                                            | 9                | § 3.5   |
| 29   | `/fr/comparaisons/<slug>` (fiches)                                                                                                                     | éteinte         | 7,5                                            | 9                | § 3.5   |
| 30   | `/fr/stack-ia/<outil>`                                                                                                                                 | allumée         | 7,5                                            | 9                | § 3.5   |
| 31   | `/fr/visibilite-entreprise`                                                                                                                            | éteinte         | 7,5                                            | 9                | § 3.6   |
| 32   | `/fr/appel`                                                                                                                                            | allumée         | 8                                              | 8,5              | § 3.1   |
| 33   | `/fr/memo-isere`                                                                                                                                       | éteinte         | 8                                              | 8,5              | § 3.4   |
| 34   | `/fr/methodologie`                                                                                                                                     | allumée         | 8                                              | 8,5              | § 3.7   |
| 35   | `/fr/prix-audit-ia`                                                                                                                                    | allumée         | 8,5                                            | 8                | § 3.1   |
| 36   | `/fr/equipe`                                                                                                                                           | éteinte         | 8,5                                            | 8                | § 3.7   |
| 37   | `/fr/charte-editoriale`                                                                                                                                | allumée         | 8,5                                            | 8                | § 3.7   |
| 38   | `/fr/observatoire-ia`                                                                                                                                  | éteinte         | 7,5                                            | 9,5              | § 3.5   |
| 39   | `/fr/comparaisons`                                                                                                                                     | éteinte         | 7,5                                            | 9,5              | § 3.5   |
| 40   | `/fr/galerie`                                                                                                                                          | allumée         | 8                                              | 9                | § 3.6   |
| 41   | `/fr/faq/par-thematique`                                                                                                                               | allumée         | 8,5                                            | 8,5              | § 3.5   |
| 42   | `/fr/preferences-cookies`                                                                                                                              | allumée         | 8,5                                            | sans objet       | § 3.7   |
| 43   | Page 404                                                                                                                                               | éteinte         | 8,5                                            | sans objet       | § 3.7   |
| 44   | `/fr`                                                                                                                                                  | allumée         | 9                                              | 8                | § 3.1   |
| 45   | `/fr/blog/[slug]`                                                                                                                                      | allumée         | 8                                              | 9,5              | § 3.6   |
| 46   | `/fr/glossaire/<slug>` (fiches)                                                                                                                        | allumée         | 8,5                                            | 9                | § 3.5   |
| 47   | `/fr/blog/page/[n]`                                                                                                                                    | allumée         | 8,5                                            | 9                | § 3.6   |
| 48   | `/fr/actualites/[slug]`                                                                                                                                | éteinte         | 8,5                                            | 9                | § 3.6   |
| 49   | `/fr/a-propos`                                                                                                                                         | allumée         | 8,5                                            | 9                | § 3.7   |
| 50   | `/fr/transparence`                                                                                                                                     | allumée         | 8,5                                            | 9                | § 3.7   |
| 51   | `/fr/implantations`                                                                                                                                    | éteinte         | 9                                              | 8,5              | § 3.4   |
| 52   | `/fr/implantations/[region]`                                                                                                                           | éteinte         | 9                                              | 8,5              | § 3.4   |
| 53   | `/fr/presse/kit-media`                                                                                                                                 | allumée         | 9                                              | 8,5              | § 3.7   |
| 54   | `/fr/avis/charte`                                                                                                                                      | allumée         | 9,5                                            | 8                | § 3.6   |
| 55   | `/fr/avis/deposer`                                                                                                                                     | allumée         | 9,5                                            | 8                | § 3.6   |
| 56   | `/fr/secteurs`                                                                                                                                         | allumée         | 8,5                                            | 9,5              | § 3.4   |
| 57   | `/fr/tarifs`                                                                                                                                           | allumée         | 9                                              | 9                | § 3.1   |
| 58   | `/fr/cartographie`                                                                                                                                     | allumée         | 9                                              | 9                | § 3.1   |
| 59   | `/fr/implementation/par-fonction` et `/fr/implementation/par-techno`                                                                                   | allumée         | 9                                              | 9                | § 3.3   |
| 60   | `/fr/indeed`, `/fr/leboncoin`                                                                                                                          | éteinte         | 9                                              | sans objet       | § 3.4   |
| 61   | `/fr/connaissances` (+ `/<slug>`, code seulement)                                                                                                      | éteinte         | 9                                              | 9                | § 3.5   |
| 62   | `/fr/presse/[slug]`                                                                                                                                    | éteinte         | 9                                              | 9                | § 3.7   |
| 63   | `/fr/verifier-attestation/[token]`                                                                                                                     | allumée         | 9                                              | sans objet       | § 3.7   |
| 64   | `/questionnaire/[id]/[jeton]`                                                                                                                          | allumée         | 9                                              | sans objet       | § 3.7   |
| 65   | `/fr/ressources`                                                                                                                                       | allumée         | 9,5                                            | 8,5              | § 3.5   |
| 66   | `/fr/ressources/barometre-ia-tpe-pme-2027`                                                                                                             | éteinte         | 9,5                                            | 8,5              | § 3.5   |
| 67   | `/fr/avis`                                                                                                                                             | allumée         | 9,5                                            | 8,5              | § 3.6   |
| 68   | `/fr/interventions/demande`                                                                                                                            | allumée         | 9                                              | 9,5              | § 3.2   |
| 69   | `/fr/implementation/par-fonction/<slug>`                                                                                                               | allumée         | 9                                              | 9,5              | § 3.3   |
| 70   | `/fr/pour/[public]`                                                                                                                                    | allumée         | 9                                              | 9,5              | § 3.4   |
| 71   | `/fr/faq/ai-act-2026`                                                                                                                                  | allumée         | 9                                              | 9,5              | § 3.5   |
| 72   | `/fr/galerie/[slug]` (et `/fr/galerie/audits                                                                                                           | implementations | interventions-formations`: 308 vers`?module=`) | allumée          | 9       | 9,5 | § 3.6 |
| 73   | `/fr/avis/[slug]`                                                                                                                                      | allumée         | 9                                              | 9,5              | § 3.6   |
| 74   | `/fr/contact`                                                                                                                                          | allumée         | 9                                              | 9,5              | § 3.7   |
| 75   | `/fr/guides`                                                                                                                                           | allumée         | 9,5                                            | 9                | § 3.5   |
| 76   | `/fr/blog`                                                                                                                                             | allumée         | 9,5                                            | 9                | § 3.6   |
| 77   | `/fr/avis/ville                                                                                                                                        | secteur         | service                                        | departement/[…]` | allumée | 9,5 | 9     | § 3.6 |
| 78   | `/fr/podcast`                                                                                                                                          | éteinte         | 9,5                                            | 9                | § 3.6   |
| 79   | Pages légales : `/fr/mentions-legales`, `/fr/conditions-generales`, `/fr/politique-confidentialite`, `/fr/cookies`, `/fr/rgpd`, `/fr/politique-deplace | allumée         | 9,5                                            | 9                | § 3.7   |
| 80   | `/fr/centre-aide`                                                                                                                                      | allumée         | 10                                             | 8,5              | § 3.5   |
| 81   | `/fr/appel/apporteur`, `/fr/appel/demande-diagnostic`, `/fr/appel/reserver`, `/fr/appel/confirme`, `/fr/appel/annuler`, `/fr/appel/reporter`           | allumée         | 9,5                                            | sans objet       | § 3.1   |
| 82   | Redirections `/fr/interventions`, `/fr/catalogue`, `/fr/formations/entreprise`, `/fr/formations/tarifs` · sans clé                                     | sans clé        | 9,5                                            | sans objet       | § 3.2   |
| 83   | `/fr/diagnostic`                                                                                                                                       | éteinte         | 9,5                                            | 9,5              | § 3.3   |
| 84   | `/fr/demande-devis/confirmation`                                                                                                                       | éteinte         | 9,5                                            | sans objet       | § 3.3   |
| 85   | `/fr/ce-que-l-ia-fait`                                                                                                                                 | éteinte         | 9,5                                            | 9,5              | § 3.3   |
| 86   | `/fr/ce-que-l-ia-fait/<cas>`                                                                                                                           | éteinte         | 9,5                                            | 9,5              | § 3.3   |
| 87   | `/fr/secteurs/[secteur]/[activite]`                                                                                                                    | éteinte         | 9,5                                            | sans objet       | § 3.4   |
| 88   | `/fr/<prestation>/par-ville/[ville]`                                                                                                                   | éteinte         | 9,5                                            | sans objet       | § 3.4   |
| 89   | `/fr/devenir-commercial-ia/candidature` · pas de clé (aucune version 2027)                                                                             | sans clé        | 9,5                                            | sans objet       | § 3.4   |
| 90   | `/fr/actualites`                                                                                                                                       | éteinte         | 9,5                                            | 9,5              | § 3.6   |
| 91   | `/fr/recherche`                                                                                                                                        | allumée         | 9,5                                            | sans objet       | § 3.6   |
| 92   | `/fr/confirmation`                                                                                                                                     | allumée         | 9,5                                            | sans objet       | § 3.7   |
| 93   | `/fr/desabonnement`                                                                                                                                    | allumée         | 9,5                                            | sans objet       | § 3.7   |
| 94   | `/fr/espace-ressources`, `/fr/espace-ressources/connexion`, `/fr/mes-ressources`                                                                       | allumée         | 9,5                                            | sans objet       | § 3.7   |
| 95   | `/fr/portail/*`                                                                                                                                        | éteinte         | 9,5                                            | sans objet       | § 3.7   |
| 96   | `/fr/audit/demande`                                                                                                                                    | allumée         | 9,5                                            | 10               | § 3.1   |
| 97   | `/fr/glossaire`                                                                                                                                        | allumée         | 9,5                                            | 10               | § 3.5   |
| 98   | `/fr/guide-ia`                                                                                                                                         | allumée         | 9,5                                            | 10               | § 3.5   |
| 99   | `/fr/plan-du-site`                                                                                                                                     | allumée         | 9,5                                            | 10               | § 3.7   |
| 100  | `/fr/equipe/williams`                                                                                                                                  | éteinte         | 10                                             | 9,5              | § 3.7   |
| 101  | `/fr/corrections`                                                                                                                                      | allumée         | 10                                             | 9,5              | § 3.7   |
| 102  | `/fr/accessibilite`                                                                                                                                    | allumée         | 10                                             | 9,5              | § 3.7   |
| 103  | `/fr/sous-processeurs`                                                                                                                                 | allumée         | 10                                             | 9,5              | § 3.7   |
| 104  | `/fr/simulateur`                                                                                                                                       | éteinte         | 10                                             | sans objet       | § 3.3   |
| 105  | `/fr/demande-devis`                                                                                                                                    | éteinte         | 10                                             | 10               | § 3.3   |
| 106  | `/tour-france-ia`                                                                                                                                      | éteinte         | 10                                             | sans objet       | § 3.4   |
| 107  | `/qr/[slug]`                                                                                                                                           | éteinte         | 10                                             | sans objet       | § 3.4   |
| 108  | `/fr/espace-formateur/connexion`                                                                                                                       | éteinte         | 10                                             | sans objet       | § 3.4   |
| 109  | `/apporteur/dossier/retrouver`                                                                                                                         | éteinte         | 10                                             | sans objet       | § 3.4   |
| 110  | `/fr/questionnaire-barometre-ia-2027`                                                                                                                  | éteinte         | 10                                             | sans objet       | § 3.5   |
| 111  | `/fr/avis/donner/[id]/[jeton]` et `/fr/avis/collaborateur/[id]/[jeton]`                                                                                | allumée         | 10                                             | sans objet       | § 3.6   |
| 112  | `/fr/ils-parlent-de-nous` et `/fr/ils-parlent-de-nous/[slug]`                                                                                          | éteinte         | 10                                             | sans objet       | § 3.6   |
| 113  | `/fr/confirmation/newsletter`                                                                                                                          | éteinte         | 10                                             | sans objet       | § 3.7   |
| 114  | `/fr/mes-donnees` et `/fr/mes-donnees/export`                                                                                                          | allumée         | 10                                             | sans objet       | § 3.7   |
| 115  | `/fr/vivier-opposition`                                                                                                                                | allumée         | 10                                             | sans objet       | § 3.7   |
| 116  | `/fr/espace-formateur/*`                                                                                                                               | éteinte         | 10                                             | sans objet       | § 3.7   |

Pages non notées : `/fr/guides/<slug>` (aucun rendu possible), `/fr/blog/auteur|secteur|service|tag|taille/<slug>` (jamais servies), `/fr/retrouvez` (clé absente).

### 5.5 Ce qui reste à vérifier en ligne, depuis un poste qui joint le site

- Les title, description et JSON-LD réellement servis par les pages allumées (`refonte-2027/12-seo-geo/outils/verifier-en-ligne.mjs`).
- LCP, INP et CLS de terrain des pages allumées, à 28 jours ; l'élément LCP de `/fr/journee-ia` et de `/fr/contact` au téléphone (S10).
- La taille du `<head>` des pages 2027 (plafond de 300 Ko).
- Les fiches de galerie liées depuis `/fr/equipe/williams` et `/fr/presse` (404 dans le relevé, à cause de la base factice).
- Les pages nourries par la base : articles, actualités, avis, collaborateurs.
- Dans la Search Console : les requêtes des pages qui ont changé de title (`/fr/audit`, `/fr/implementation`, `/fr/un-a-un`, `/fr/appel`, `/fr/tarifs`, accueil), avant et après la date d'allumage.
