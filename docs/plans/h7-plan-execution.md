# H7 — Plan d'exécution : alléger le HTML (ADR 0081)

- **Décision** : `docs/adr/0081-h7-allegement-html.md` (mesures avant, causes, risques, retour arrière).
- **Condition de Will** : aucun seuil Web Vitals dégradé (LCP ≤ 1 800 ms, INP ≤ 100 ms, CLS = 0, TBT ≤ 150 ms, First Load JS ≤ 75 KB gz ; `/appel` 110 KB). Tout dépassement = STOP & ASK Will.
- **Mesures avant** : `docs/mesures/2026-12-07-h7-poids-html-avant.jsonl` (commit `d39de871`, rendu local validé contre la prod à < 1 % sur l'accueil).
- **Règles communes à toutes les PR** :
  - une PR par lot, **ouverte en brouillon**, passée « prête » une seule fois en fin de lot (AGENTS.md, CI-LOT1) ;
  - aucune PR ne touche la base, le worker, un contrat app↔worker, `stub.invalid`, ni un bucket `size-limit` ;
  - la description de PR porte le tableau **avant/après en octets** produit par le script de L0 sur les URL de référence (ci-dessous) ; une passe suffit (octets déterministes) ;
  - le cliquet de la garde « Poids du HTML » est **abaissé dans la PR qui fait le gain** ;
  - L0 d'abord ; L2, L3, L4 et L5 sont indépendants entre eux et peuvent partir en parallèle ; L1 en dernier, seul dans son créneau.

## URL de référence (mesure avant/après de chaque PR)

Pages stratégiques **qui ne redirigent pas** : `/fr`, `/fr/formations`, `/fr/audit`, `/fr/journee-ia`, `/fr/implementation`, `/fr/methodologie`, `/fr/comparaisons`, `/fr/stack-ia`, `/fr/implantations`, `/fr/implantations/ile-de-france`, `/fr/implantations/ile-de-france/paris`, `/fr/contact`, `/fr/appel`.
Échantillon : `/fr/implantations/auvergne-rhone-alpes/lyon`, `/fr/implantations/ile-de-france/acheres`, `/fr/faq`, `/fr/faq/agent-ia-definition`, `/fr/blog`, `/fr/secteurs/btp_immobilier`, et (prod seulement, base réelle) deux articles `/fr/blog/<slug>` et une fiche `/fr/connaissances/<slug>`.

Mesures avant de référence (Ko décompressés) : accueil 968 ; formations 1 107 ; audit 1 174 ; implementation 1 168 ; région IDF 1 027 ; ville Paris 820 ; hub FAQ 1 032 ; fiche FAQ 845 ; `/fr/appel` 745.

---

## L0 — Garde « Poids du HTML » + mesure prod (aucun changement de page)

**But** : rendre le poids HTML mesurable et bloquant avant de le réduire ; combler les trous de mesure de l'ADR (articles, `?_rsc=`).

**Fichiers**

- `scripts/ci/poids-html.mjs` (nouveau) : pour chaque URL d'une liste, `fetch` sur un serveur donné (`--base`), puis découpe : total, gzip, `<style>`, balises `self.__next_f.push`, lignes `T` CSS / JSON-LD du flux, JSON-LD HTML, DOM, texte, nombre de liens. Sortie tableau Markdown + JSON. Option `--verifier` : compare à `scripts/ci/poids-html.cliquets.json` et sort en erreur avec le poste qui a grossi.
- `scripts/ci/poids-html.cliquets.json` (nouveau) : `{ url: plafond_octets }` = mesure sur le build de Gate B + 2 %, et plafond absolu global **1 500 000 octets** (seuil d'alerte du rapport H ; limite Google 2 Mo).
- `.github/workflows/ci.yml` : étape « Poids du HTML » dans Gate B, **après la suite E2E**, `if: ${{ !cancelled() }}`, sur le serveur déjà lancé par Gate B (même logique que « Poids du bundle »). Bloquante.
- `package.json` : script `html:check`.
- `_AUDIT/AUDIT-WEB-VITALS-2026-BUDGETS.md` : liste des 15 pages rafraîchie (5 entrées redirigent : `/interventions`, `/interventions/essentielle`, `/audit/flash`, `/cas-concrets`, `/reserver`) — remplacées par leurs cibles et `/fr/appel`, sans toucher aux seuils.
- `docs/mesures/2026-12-XX-h7-poids-html-prod.md` : mesure **prod** par `curl` (depuis un poste autorisé ou un `workflow_dispatch` en lecture seule) des articles, fiches `connaissances` et du payload de navigation `?_rsc=` (avec en-tête `RSC: 1`) des 13 pages de référence.

**Tests de garde**

- `tests/unit/ci/poids-html-garde-vraiment.spec.ts` : l'étape existe dans Gate B, sans `continue-on-error`, avec `!cancelled()` ou `always()` ; chaque URL du fichier de cliquets répond ≥ 1 fois dans la liste mesurée ; aucun cliquet sous la dernière mesure versionnée (refus d'un rouge permanent) ; plafond global ≤ 1 500 000.
- `tests/unit/ci/poids-html-analyse.spec.ts` : le découpage du script sur un HTML d'exemple figé (fixture) rend les bons postes (CSS dans `<style>`, ligne `T` CSS, JSON-LD).

**Mesure avant/après** : identique par construction (aucune page touchée). Le tableau de la PR sert de ligne de base de Gate B (les chiffres de Gate B diffèrent de la prod par la base E2E : on compare toujours Gate B à Gate B).

**Web Vitals** : nul. **Retour arrière** : revert.

---

## L2 — Feuille CSS publique sans les écrans authentifiés

**But** : −60 Ko de CSS minifié (291 → ~231 Ko), soit **−120 Ko de HTML par page** tant qu'`inlineCss` est actif.

**Fichiers**

- `src/app/globals.css` : ajouter après `@import "tailwindcss";`
  `@source not "./*/(admin)/**";`, `@source not "./apporteur/**";`, `@source not "./formateur/**";`, `@source not "./questionnaire/**";`, `@source not "../features/admin-*/**";`, `@source not "../components/admin/**";`, `@source not "../components/espace-formateur/**";`
  ⚠️ Les insérer **hors du commentaire** qui suit la ligne 1. ⚠️ Vérifier la syntaxe du groupe `(admin)` dans un `@source` Tailwind (le piège des parenthèses est connu pour `size-limit`, ADR 0049) : la PR prouve l'exclusion par la taille.
- `src/app/espaces.css` (nouveau) : `@import "tailwindcss";` + `@import "./globals-theme.css"` (jetons) + `@source` limités aux dossiers exclus ci-dessus. Importé par `src/app/[locale]/(admin)/[adminPrefix]/layout.tsx` (à côté d'`admin.css`), `src/app/apporteur/layout.tsx`, `src/app/formateur/layout.tsx`, `src/app/questionnaire/layout.tsx`.
- Si les jetons `@theme` de `globals.css` doivent être partagés : les extraire dans `src/app/globals-theme.css` importé par les deux feuilles (aucune valeur changée ; charte inchangée).
- Avant d'exclure : lister les imports croisés `src/app/[locale]/**` public → `src/components/admin/**` ou `src/features/admin-*/**` (`rg`), et les retirer de l'exclusion s'il y en a.

**Tests de garde**

- `tests/unit/ci/feuille-publique-sans-espaces.spec.ts` : `globals.css` porte les exclusions ; chaque layout d'espace authentifié importe `espaces.css`.
- E2E existants + captures Playwright des 13 pages de référence et de 3 écrans console / apporteur / formateur : comparaison visuelle avant/après (aucune différence attendue).
- Script de diff des classes : extraire les classes de `.next/static/css/*` avant/après et vérifier que chaque classe retirée n'apparaît dans **aucun** HTML des URL de référence.

**Preuve exigée dans la PR L2** : la taille de la feuille globale (`.next/static/css`) avant/après, mesurée sur le build — pas seulement un test qui lit le source (la syntaxe `@source not "./*/(admin)/**"` est à prouver : mêmes parenthèses nues que le piège `size-limit` de l'ADR 0049, où un motif faux exclut zéro fichier sans bruit).

**Mesure** : taille de la feuille globale (`.next/static/css`) avant/après ; poids HTML des URL de référence (attendu −120 Ko chacune) ; cliquets L0 abaissés.

**Web Vitals** : favorable ou nul (moins de CSS à analyser). Lecture `lhci` post-déploiement sur 2 déploiements par prudence. **Retour arrière** : revert.

---

## L3 — Longues listes de liens en `<a>` serveur

**But** : retirer du flux RSC les props sérialisées des `Link` next-intl (318-407 octets par lien) sur les listes longues, et les préchargements `?_rsc=` qu'elles provoquent.

**Fichiers**

- `src/components/nav/LienSimple.tsx` (nouveau, composant **serveur**) : `<a href={cheminLocalise(...)}>` construit avec `getPathname` de `@/i18n/navigation` (le chemin localisé reste juste quand EN sera réactivé), `className` et attributs `data-*` passés tels quels ; aucun `prefetch`.
- `src/app/[locale]/implantations/[region]/page.tsx` : la liste des villes de la région (l. ~250-315) passe en `LienSimple`. Les appels à l'action (`/journee-ia`, `/appel`) restent en `Link`.
- `src/app/[locale]/implantations/page.tsx` : liste des régions/villes (l. ~182).
- `src/components/ville/VilleCommunesProches.tsx` : liste des communes proches.
- `src/app/[locale]/faq/page.tsx` : liste des questions et des thématiques (l. ~357).
- Pied de page (`src/components/nav/Footer.tsx`) : **hors lot** (déjà `prefetch={false}` ; à mesurer, éventuel lot séparé).

**Tests de garde**

- `tests/unit/seo/listes-longues-sans-link-client.spec.ts` : les fichiers ci-dessus n'importent plus `Link` pour ces listes (lecture du source) et le rendu serveur de `LienSimple` produit un `<a href="/fr/...">` sans attribut de préchargement.
- E2E : un clic sur une ville depuis la page région arrive sur la page ville (200).
- L'E2E de traçage des CTA (`data-cta-tracking`) passe toujours.

**Mesure** : région IDF (attendu −60 à −90 Ko), hub implantations, hub FAQ, ville Paris ; nombre de lignes `$L` du flux avant/après.

**Web Vitals** : nul (liens sous le pli ; moins de flux à hydrater). First Load JS inchangé (le module `Link` reste chargé par l'en-tête). **Retour arrière** : revert.

---

## L4 — Données structurées ramenées à l'utile

**But** : réduire les JSON-LD (servis deux fois : HTML + flux) sans retirer de type utile. **Revue obligatoire de R3 (données structurées)** avant passage en « prête ».

**Fichiers**

- `src/app/[locale]/layout.tsx` : le graphe du layout émet, hors accueil et `/a-propos`, une forme **compacte** (`Organization` avec `@id`, `name`, `url`, `logo` ; `WebSite` avec `@id`, `url`, `name`, `publisher: {"@id": …}`) ; la forme complète (adresse, `vatID`, `hasCredential`, `sameAs`, `SiteNavigationElement`…) est émise par `src/app/[locale]/page.tsx` et `src/app/[locale]/a-propos/page.tsx`. Le layout ne connaît pas la route : la forme complète part **des pages**, le layout ne garde que la forme compacte.
- `src/lib/seo` : `buildOrganizationJsonLd({ forme: "complete" | "reference" })`.
- `src/app/[locale]/page.tsx` (ou `_accueil/*`) : le graphe `ImageObject` (15 Ko) réduit aux images effectivement visibles au-dessus du pli et à l'image principale.
- `src/app/[locale]/faq/page.tsx` : la `FAQPage` du hub (60 Ko) réduite aux questions mises en avant ; les autres restent portées par leur fiche `/faq/<slug>` (qui garde sa propre `FAQPage`) et par l'`ItemList` du hub. **Décision R3 / Will** si un doute GEO.

**Tests de garde**

- `src/lib/seo/__tests__/organisation-forme-reference.spec.ts` : forme `reference` = `@id` identique à la forme complète (`https://axion-ia.com/#organization`), et ne contient ni adresse ni identifiants.
- `tests/unit/seo/jsonld-dans-le-html-servi.spec.ts` inchangé et vert.
- `src/lib/seo/__tests__/collaborateur-jsonld.spec.ts` vert (`affiliation` → `#organization`, ADR 0080).
- Contrôle manuel : test des résultats enrichis Google sur 5 URL (accueil, ville, fiche FAQ, hub FAQ, formations), avant/après, joint à la PR.

**Mesure** : JSON-LD HTML + ligne `T` JSON-LD du flux par page ; attendu −7 Ko par page, −20 à −30 Ko accueil, jusqu'à −100 Ko hub FAQ.

**Web Vitals** : nul. **Retour arrière** : revert.

---

## L5 — Messages i18n : `podcast` et `chatbot` hors du fournisseur global

**But** : −3,7 Ko de flux sur toutes les pages.

**Fichiers**

- `src/app/[locale]/layout.tsx` : retirer `"podcast"` et `"chatbot"` de `NAMESPACES_CLIENT`.
- `src/app/[locale]/podcast/page.tsx` : envelopper `PodcastRequestForm` d'un `NextIntlClientProvider` local recevant `{ podcast }` (lu par `getMessages`, filtré).
- `src/components/chatbot/ChatWidgetMount.tsx` : fournir `{ chatbot }` au widget (`ChatWidget`, `LeadForm`) par un fournisseur local, monté seulement quand `NEXT_PUBLIC_CHATBOT_ENABLED` est vrai.

**Tests de garde**

- `src/app/[locale]/__tests__/messages-client-portee.spec.ts` : `NAMESPACES_CLIENT` ne contient ni `podcast` ni `chatbot` ; chaque composant client qui appelle `useTranslations("podcast"|"chatbot")` est rendu sous un fournisseur qui porte cet espace de noms (lecture du source + rendu de `PodcastRequestForm`).
- E2E existant du formulaire podcast.

**Mesure** : ligne `messages` du flux (6,2 → ~2,5 Ko) sur les URL de référence.

**Web Vitals** : nul. **Retour arrière** : revert.

---

## L1 — `inlineCss` désactivé (dernier, seul, mesuré sur plusieurs déploiements)

**But** : −578 à −592 Ko par page (la feuille globale n'est plus recopiée dans `<style>` ni dans le flux RSC ; elle est servie une fois en `<link>`, mise en cache par le navigateur, Cloudflare et le cache de rendu de Google).

**Préalables** : L0 et L2 fusionnés **et** en ligne depuis au moins deux déploiements (lignes de base `lhci` lues) ; validation explicite de Will au vu de ces lignes de base (STOP & ASK : lot à risque de temps).

**Fichiers**

- `next.config.ts` : `inlineCss: false` ; commentaire réécrit avec la mesure de l'ADR 0081 (le « ~5-10 KB » était faux d'un facteur 50) et la condition de retour.
- `scripts/ci/poids-html.cliquets.json` : cliquets abaissés à la nouvelle mesure + 2 %.
- `tests/unit/ci/inline-css-decision.spec.ts` (nouveau) : `inlineCss` vaut `false` et le commentaire cite l'ADR 0081 ; si quelqu'un le remet à `true`, le test échoue en renvoyant à l'ADR (remettre `true` = PR de retour arrière qui relève aussi les cliquets).

**Mesure avant merge (indicative, pas une preuve)** : sur un même poste, build A (`main`) et build B (PR), 10 passes Lighthouse mobile **entrelacées** A/B/A/B sur `/fr`, `/fr/implantations/ile-de-france/paris`, `/fr/appel` ; médianes LCP, FCP, TBT jointes à la PR. AGENTS.md : un temps ne se lit qu'en médiane sur plusieurs runs ; ce chiffre local ne remplace pas le post-déploiement.

**Mesure après mise en ligne (la preuve)**

- `lhci` post-déploiement desktop (2 passes) et mobile (3 passes, médiane) sur les **deux déploiements avant** et les **deux après** : LCP, FCP, TBT, CLS par URL, tableau dans `docs/mesures/`.
- RUM `/api/vitals` p75 : 7 jours avant / 7 jours après (LCP, INP, CLS ; `/fr/appel` à part).
- Statistiques d'exploration GSC (taille moyenne de réponse, temps de réponse) : 28 jours avant / après (H12).

**Critères de retour arrière immédiat** (PR de revert le jour même) : une assertion `error` nouvelle du `lhci` post-déploiement sur deux déploiements consécutifs ; LCP RUM p75 > 1 800 ms ou en hausse > 10 % ; CLS RUM p75 > 0 ; INP RUM p75 > 100 ms (150 ms sur `/appel`) alors qu'il ne l'était pas ; **TBT** : médiane mobile post-déploiement (`lighthouserc.postdeploy.mobile.json`, 3 runs) au-dessus du cliquet actuel de 950 ms, ou en hausse de plus de 10 % sur la ligne de base de deux déploiements avant L1.

**Web Vitals** : à mesurer (voir ADR § 2.1). First Load JS inchangé. CLS : feuille `<link>` dans le `<head>`, bloquante, donc pas de flash non stylé. **Retour arrière** : `inlineCss: true` + cliquets relevés, une PR.

---

## Récapitulatif

| Ordre | Lot                        | Taille       | Dépend de                    | Gain HTML attendu           | Risque temps  |
| ----- | -------------------------- | ------------ | ---------------------------- | --------------------------- | ------------- |
| 1     | L0 garde + mesure prod     | S            | —                            | 0                           | nul           |
| 2     | L2 CSS public sans espaces | M            | L0                           | −120 Ko/page                | nul           |
| 2     | L3 listes en `<a>`         | S            | L0                           | −60 à −90 Ko (régions)      | nul           |
| 2     | L4 JSON-LD                 | M (revue R3) | L0                           | −7 Ko/page, jusqu'à −100 Ko | nul           |
| 2     | L5 messages i18n           | S            | L0                           | −3,7 Ko/page                | nul           |
| 3     | L1 `inlineCss: false`      | S (mesure L) | L0, L2 en ligne, accord Will | −578 à −592 Ko/page         | **à mesurer** |

Projection avec les six lots : accueil 968 → ~340 Ko ; ville 820 → ~230 Ko ; région 1 027 → ~360 Ko ; hub FAQ 1 032 → ~350 Ko ; `/fr/appel` 745 → ~155 Ko. Sans L1 : accueil ~815, ville ~690, région ~820.
