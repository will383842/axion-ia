# SEO : licence des images du fondateur et des logos, date de fin des offres, commission de l'apporteur

Trois corrections de données structurées demandées par le propriétaire du site. Aucune migration, aucune écriture en base.

## Ce qui change

### 1. Licence des portraits du fondateur et des logos (« tous droits réservés »)

`license` = `urlLicenceDesImages()` (section « Licence des images » des mentions légales, qui dit « tous droits réservés »).
`acquireLicensePage` = `urlContactLicenceImages()` (nouvelle constante partagée de `src/lib/licence-images.ts`, `${SITE_URL}/fr/contact`).
Aucune licence Creative Commons. `copyrightNotice`, `creator`, textes visibles, badge et téléchargement ne changent pas.

Endroits modifiés :

- `src/server/image-bank/services/image-seo.service.ts` (`proprietesLicence`) : logos et images réservées (dont les photos du fondateur de la banque).
- `src/lib/seo/fondateur-jsonld.ts` : `ImageObject` du portrait (page fondateur v8).
- `src/lib/seo.ts` (`buildImageGraphJsonLd`) : `ImageObject` des photos du fondateur dans les pages (cas `reservee`, portée par « © … Tous droits réservés » sans `license`).
- `src/lib/seo/collaborateur-jsonld.ts` : déjà conforme ; le littéral `/fr/contact` utilise désormais la constante partagée (même valeur).

Autres `ImageObject` portant « © » examinés, laissés tels quels :

- `src/lib/seo/illustration-article.ts` (illustrations d'articles) : a déjà `license` et `acquireLicensePage`.
- `src/lib/seo/epingle-image.ts` : « all-rights-reserved » a déjà `license`/`acquireLicensePage` ; Unsplash et CC BY non touchés.
- images faites par IA, Unsplash, photo de collaboratrice (photographe inconnu), images CC BY : inchangées.
- `src/server/seo-pilotage/images/analyse.ts` : cohérent sans modification (il signalait `licence_absente` pour ces images ; il ne le fera plus).

### 2. Date de fin des offres d'emploi (`validThrough`)

Remplace la décision du 03/07/2026.

- Nouvelle fonction pure `src/lib/seo/fin-annonce-affichee.ts` (horloge en paramètre) : sans date saisie, 31 décembre de l'année SUIVANTE, 23:59:59 heure de Paris (`…T23:59:59+01:00`) ; l'année est lue à Paris. Une date saisie en console garde la priorité et sa règle de clôture.
- `src/lib/seo/job-posting.ts` et `src/lib/seo/job-posting-apporteur.ts` l'émettent.
- `src/app/[locale]/carrieres/[slug]/page.tsx` affiche « candidatures jusqu'au … » avec la même date que la balise (même fonction, même horloge) pour toute offre non fermée. Offre fermée : rien ne change.
- Date calculée = affichage seul : jamais en base, jamais lue par `isOfferClosed`, le plan du site, l'indexation ou la console (seule la date saisie clôt, garde inchangée).
- Offres « vivier » et mission de formateur indépendant : même date (essais ajoutés), la mission reste `CONTRACTOR` sans `baseSalary`.

### 3. Rémunération de l'apporteur d'affaires (`job-posting-apporteur.ts` seulement)

- `incentiveCompensation` = « 500 € HT sur chaque Journée IA payée, à titre indicatif », montant lu à `COMMISSION_JOURNEE_IA_EUR` (`pricing.ts`, même source que la page, même mise en forme), et seulement si `COMMISSIONS_PUBLIQUES_AFFICHEES` est vrai (sinon rien, comme la page).
- Même information dans le paragraphe de `description` consacré à la commission ; « aucun revenu n'est promis » est gardé.
- Pas de `baseSalary`, pas de période. En-tête du fichier et essais mis à jour.
- Aucune garde n'interdisait ce point : `jur-copy-indicative` ne lit que les surfaces apporteur, ce fichier est hors surfaces (vert). Seule l'assertion locale de l'essai `plus-d-offre-d-emploi-google-pour-les-apporteurs` (qui bannissait `incentiveCompensation` et `validThrough`) a été remplacée ; `baseSalary`, `MonetaryAmount`, `QuantitativeValue`, `unitText`, avantages et horaires restent interdits.

## Essais

Mis à jour pour exiger les deux adresses exactes ET l'absence de « creativecommons » (portraits et logos) ; essais des images faites par IA inchangés. Ajoutés : `tests/unit/epingles/licence-images-reservees-urls.spec.ts`, `tests/unit/seo/fin-annonce-affichee.spec.ts`, cas vivier, freelance, page et apporteur. Aucun essai supprimé ni désactivé.

## Contrôles (résultats réels)

- Prettier et ESLint sur les fichiers touchés : 0 erreur (les avertissements restants sont des `no-restricted-imports` déjà présents dans des essais qui importent des pages).
- Vitest : suites seo, galerie, image-bank, seo-pilotage, carrieres, job-offers, recrutement, devenir-commercial-ia, remuneration-indicative, sitemap (`src/app/__tests__`) vertes (dernier passage : 551 fichiers, 7288 essais).
- Deux échecs d'environnement, sans lien avec le lot : `tests/unit/ci/galerie-archive-webp.spec.ts` (Docker / node:22-alpine absent) et `affiche-journee-ia.spec.tsx` (pdftotext absent, `CI` posé).
- `pnpm jur:remuneration-indicative` : vert.
- `pnpm typecheck` avec `NODE_OPTIONS=--max-old-space-size=12288` : vert (sans ce réglage le hook pre-commit tombe en OOM).

## Non fait / à noter

- Pas de PR ouverte (poussée de branche seulement). `pnpm-lock.yaml` inchangé, aucune réinstallation.
- Pas de passage Lighthouse ni de build complet.
- Dépôt public : aucun chiffre de trafic dans ce texte.
