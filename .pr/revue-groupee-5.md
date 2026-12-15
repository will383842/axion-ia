# Revue groupée 5 : PR 3724, 3742, 3743, 3751, 3732, 3749

Relecture en lecture seule, le 2026-12-15, sur `origin/main` = `2c4ee4954` (#3750). Aucun code modifié.

Méthode : diff de chaque branche contre sa base, essai de fusion avec `main` (`git merge-tree`), puis tests
ciblés sur **main + branche** (ou sur la tête de branche quand la fusion est en conflit), `tsc --noEmit`,
ESLint et Prettier sur les fichiers touchés.

| PR   | Branche                               | Verdict        | Fusion avec main |
| ---- | ------------------------------------- | -------------- | ---------------- |
| 3724 | `fix/pied-global-masque-par-attribut` | **BONNE**      | propre           |
| 3742 | `fix/equipe-liens-hub-fondateur-v2`   | **À CORRIGER** | **conflit**      |
| 3743 | `feat/equipe-section-williams-v2`     | **À CORRIGER** | propre           |
| 3751 | `feat/equipe-sitemap-equipe-xml-ci`   | **À CORRIGER** | propre           |
| 3732 | `feat/equipe-seo-besoin-ville-v2`     | **À CORRIGER** | propre           |
| 3749 | `feat/og-fondateur-charte-v3`         | **BONNE**      | propre           |

Vérifications passées :

- `tsc --noEmit` vert sur main + 3724 + 3743 + 3732 + 3749 fusionnées ensemble, sur main + 3751, et sur la
  tête de 3742 (avec `--max-old-space-size=12288` : `pnpm typecheck` nu sort en mémoire pleine sur ce runner).
- ESLint : 0 erreur (4 avertissements `no-restricted-imports` dans des tests, comme ailleurs). Prettier : vert.
- Aucune branche ne touche `package.json` ni `pnpm-lock.yaml`.

---

## 3724 : `fix/pied-global-masque-par-attribut` : BONNE

- Les quatre sélecteurs de couleur (`footer.bg-mocha-rich`, `header.bg-terracotta`) passent sur
  `data-chrome="pied-public"` / `data-chrome="entete-public"`, attributs bien présents dans
  `src/components/nav/Footer.tsx:134` et `Header.tsx:107`. Le pied de `main` est passé en `bg-sand` : sans ce
  correctif, `/contact`, le tunnel, le widget carrières et le tunnel Facebook affichent deux pieds.
- Plus aucun sélecteur de couleur dans `src/` ; la nouvelle garde
  (`tests/unit/console/pied-public-masque-par-attribut.spec.ts`) parcourt tout `src/`.
- `PIED.ligne` passe à « Axion-IA.com » en entier.
- Tests : 14 fichiers, 124 tests verts (main + branche).

Remarque non bloquante : `aside.bg-sage-soft` (`TunnelFacebookShell.tsx:31` et `:39`) reste un sélecteur de
couleur, hors du périmètre de cette PR.

## 3742 : `fix/equipe-liens-hub-fondateur-v2` : À CORRIGER

Le contenu est bon : `src/content/equipe/hub-type.ts:20` garde
`HUB_TYPE_REJOINDRE_LIEN = "Rejoindre l'équipe Axion-IA.com"`, et `:21` passe
`HUB_TYPE_REJOINDRE_HREF` à `"/devenir-commercial-ia"` (sans `/fr`, plus de `/fr/fr/…`). `LienHub`, la carte en
`<a>` et la garde `aucun-lien-prefixe-langue.spec.ts` sont justes. Tête de branche : 59 fichiers, 578 tests
verts ; types, lint et Prettier verts.

**Bloquants**

1. **Conflit avec `main` dans `src/app/[locale]/a-propos/page.tsx`** (branche l. 573-579, `main` l. 576-587).
   #3748 a déjà posé sous la carte de l'équipe un lien `/equipe` « Voir toute l'équipe d'Axion-IA.com ». La PR
   en ajoute un second au même endroit. À la résolution : **un seul lien**, celui de `main` (dans son
   `<Container className="max-w-5xl">`), avec le texte de la PR :
   « Toute l'équipe d'Axion-IA.com, fondée par {FOUNDER.fullName} ». Garder aussi l'`alt` du portrait ajouté par
   #3748.
2. **Après résolution, vérifier `lien-equipe.spec.tsx:32`** : l'expression prend le **premier**
   `<a href="/equipe">`. Si deux liens restent, elle lit celui de `main` et échoue. Relancer ce test et
   `lien-apporteurs.spec.tsx` (#3748) sur le résultat fusionné.

Remarque non bloquante : `src/content/equipe/hub.ts:67` garde « Axion-IA.com est dirigée par son fondateur ».
La PR passe ailleurs à « fondée par … qui la dirige ». À harmoniser plus tard si on veut une seule formule.

## 3743 : `feat/equipe-section-williams-v2` : À CORRIGER

Le filtre est bon : `src/lib/equipe/section-williams.ts:41-49` passe par `membresIndexablesEquipe`, puis par
`fichePublique`. Le prénom vient de `publique.nom` et non de la ligne brute : aucun nom de famille ne sort
(le test `Karim_Benzema` le prouve). Pas de photo, ville en 16 px (`text-base`), lien par
`@/i18n/navigation`, JSON-LD `ItemList` sans `worksFor` ni `employee`. Tests multi-profils : féminin, outre-mer,
prénom et ville longs, ville masquée, doublon, slug technique. Main + branche : 130 fichiers, 1 330 tests verts.

**Bloquant**

1. **Le retrait d'un accord ne met pas à jour la page de Williams.** La revalidation de `/fr/equipe/williams`
   est un appel à part dans `revaliderFicheEquipe` (`src/lib/equipe/revalider.ts:54`). Or le retrait passe
   par le **worker** : `src/features/apporteurs-reseau/page-equipe-retrait.ts:113` appelle
   `revaliderFicheDepuisLeWorker`, qui ne poste que `cheminsPublicsFiche(...)`
   (`src/lib/equipe/revalider-distant.ts:25`). Résultat : quand une personne retire son accord, ou quand son
   contrat prend fin, son prénom et le lien vers sa fiche restent sur la page de Williams jusqu'à 24 h
   (`revalidate = 86400`, en plus du cache Cloudflare). La fiche, elle, disparaît tout de suite.
   **Correction** : mettre `/fr/equipe/williams` dans la liste **unique**
   `cheminsPublicsFiche` (`src/lib/equipe/chemins-publics.ts`, dont le commentaire dit « aucune autre
   liste »), placé assez haut pour ne pas tomber sous le plafond de purge, et retirer l'appel séparé de
   `revalider.ts:54`. Ajouter un test sur le chemin du worker (`revalider-distant.spec.ts`).

**Ordre de fusion** : 3743 et 3751 se **contredisent dans `src/lib/equipe/revalider.ts`** (conflit
`merge-tree`). Avec la correction ci-dessus, les deux toucheront aussi `chemins-publics.ts`. La seconde à
fusionner devra être rebasée sur la première.

Remarque non bloquante : la page de Williams porte désormais deux `<script>` JSON-LD (le `@graph` et l'`ItemList`),
alors que le commentaire de `page.tsx` annonce « Un seul `@graph` ». C'est valide pour les moteurs ; mettre le
commentaire à jour, ou verser l'`ItemList` dans le graphe.

## 3751 : `feat/equipe-sitemap-equipe-xml-ci` : À CORRIGER

Le plan `/sitemaps/equipe.xml` est sain : même filtre `membresIndexablesEquipe`, Williams toujours présent, vrai
`lastmod`, `force-dynamic`, 200 sans base. Il est annoncé dans l'index et revalidé à la mise en ligne.
Tests multi-profils présents.

**Bloquants**

1. **Régression : la purge de l'image de partage est retirée.** `src/lib/equipe/chemins-publics.ts` : la
   branche supprime `` `/api/og/equipe/${slug}` `` (l. 35 de `main`), posé par #3744 deux commits plus tôt.
   Le commit de la branche (« sans import image-bank ») n'a aucun rapport avec ce retrait ; on dirait une
   résolution de conflit ratée. Résultat : un changement de photo, de prénom ou de ville ne se voit plus dans
   les aperçus avant l'expiration du `s-maxage`. **Remettre la ligne**, ajouter `/sitemaps/equipe.xml` sans
   rien retirer, et rendre leur forme d'origine aux tests `revalider.spec.ts` et `revalider-distant.spec.ts`
   (« huit chemins », image de partage en 3ᵉ position).
2. **Test rouge sur main + branche** : `src/lib/equipe/__tests__/zone.spec.ts:207` attend toujours
   `"/api/og/equipe/alice"` en 3ᵉ position. Mesuré : `zone.spec.ts > cheminsZoneCollaborateur (purge) > avec
les chemins d'une fiche` échoue. Le bloquant 1 le corrige.
3. **Conflit avec 3743** dans `src/lib/equipe/revalider.ts` (voir plus haut). Rebaser la seconde fusionnée.

Remarques non bloquantes :

- `images-equipe.xml` et `outils-communication.ts` passent par `roleCollaborateur` : bon vocabulaire
  (« collaboratrice d'Axion-IA.com »), mais hors du périmètre annoncé. À signaler dans le corps de la PR.
- Chaque fiche figure désormais dans trois plans (`/sitemap/pages.xml`, `/sitemaps/equipe.xml`,
  `/sitemaps/images-equipe.xml`). Le protocole l'admet, mais #3708 visait « des URL uniques au plan ».
  Décider si `pages.xml` garde les fiches.
- Échec hors PR : `affiche-journee-ia.spec.tsx` (3 tests) est rouge aussi sur `main` dans cet environnement
  (`pdftotext` absent).

## 3732 : `feat/equipe-seo-besoin-ville-v2` : À CORRIGER

Le titre et la méta « besoin + ville » sont propres (`titre-meta-v3.ts:316-386` : ≤ 60 caractères, méta de 140 à
155, `contientInterditV3`). Le JSON-LD `knowsAbout` est sans doublon et sans `worksFor`. Les textes de la FAQ
sont contrôlés par l'examen (`dossier.ts:314`). `llms` est regroupé par lieu, sans nom de famille et sans prix.
Le conflit avec #3708 est bien résolu : #3708 est dans la base, et `fil-ariane-hub`, `hubDuMembre` et le
`pages.xml` sans doublon sont intacts. Main + branche : 247 fichiers, 2 544 tests verts.

**Bloquant : FAQ en double avec `main`** (critère de la consigne). Le test
`seo-besoin-ville.spec.ts:318` ne compare que les **libellés exacts**, et seulement avec `{ ville }` (sans
région). Sur une fiche v2 qui a une ville et une région, la FAQ visible et le `FAQPage` portent 11
questions, et :

1. **Même question, deux fois.** `src/lib/equipe/faq-client.ts:48` (« Qui contacter à Lyon pour former mon
   équipe à l'IA ? ») répète `src/lib/equipe/faq-locale.ts:69` (« Qui peut m'aider à mettre l'IA dans mon
   entreprise à Lyon ? »).
2. **Même réponse, deux fois.** `faq-client.ts:54` reprend presque mot pour mot la réponse de
   `faq-locale.ts:75` (« Tout commence par la Journée IA d'Axion-IA.com, qui analyse votre entreprise… des
   solutions concrètes »).
3. **Contradiction sur la même page.** `faq-client.ts:60` dit « {Prénom} ne réalise pas la mission »,
   alors que `faq-locale.ts:88` (déjà sur `main`) dit « {Prénom} vous accompagne, puis forme votre équipe ».

**Correction attendue** : dans `depuis-membre.ts:616`, ne pas ajouter `faq-client-contact` ni
`faq-client-automatiser` quand `faqLocalisee` a produit `faq-local-ville`. Mieux : fondre les deux en une seule
question par intention. Corriger aussi la phrase de `faq-locale.ts:88` pour qu'elle dise la même chose que
`faq-client-role` (Axion-IA.com forme l'équipe). Étendre le test `:318` aux fiches qui ont une région, et le
faire porter sur les intentions (id `faq-local-ville` ↔ `faq-client-contact`), pas seulement sur le texte.

Remarque non bloquante : `faq-v2.spec.ts` filtre désormais `origine !== "client"` partout, y compris dans le
test « les ancres ne doublent aucun id de section ». Les id `faq-client-*` ne sont donc plus vérifiés contre
les id de section. Retirer le filtre dans ce test-là.

## 3749 : `feat/og-fondateur-charte-v3` : BONNE

- `page.tsx` ne change que l'`alt` (l. 179) : « Portrait de Williams Jullin, fondateur d'Axion-IA.com ».
  Le fil d'Ariane du hub (#3708) est intact. Les deux `fil-ariane-hub.spec.tsx` (page et composant) sont
  verts, comme les tests de l'image de partage et des métadonnées (main + branche : 6 fichiers, 35 tests ;
  15 fichiers et 113 tests sur `src/app/api/og` et `src/app/[locale]/equipe`).
- Version encre (`ENCRE #14100e`), Manrope locale (`public/fonts/Manrope-{Bold,ExtraBold}.ttf` présentes), logo
  vectoriel présent, nom complet « Williams Jullin », « Axion-IA.com » en entier. Seul le portrait du
  fondateur, déjà public, est utilisé : aucune photo de collaborateur, aucun prix.

Remarque non bloquante (charte) : `gabarit.tsx:17` `AMBRE #ff8a1f` et `:18` `CREME #fff2c8` ne figurent pas
dans `docs/charte/CHARTE-AXION-IA-COM.md`, alors que le commentaire de `:11` dit « valeurs de la charte ». La
maquette est validée par Will (14/12). Verser ces deux teintes dans la charte (§ 17), ou les remplacer par
`MIEL` et `SAFRAN`.

---

## Ordre de fusion conseillé

3724 et 3749 tout de suite. Puis 3742 (après résolution du conflit `/a-propos`), 3732, et enfin 3743 et 3751,
l'une après l'autre avec un rebase entre les deux.

🤖 Generated with [Claude Code](https://claude.com/claude-code)
