# Revue d'intégration — PR 3764 (`fix/marque-point-com`)

Date : 2026-12-16 · Relecture automatique (routine AX-REL-3764) · Base : `origin/main` (cf2c2a9d)

## Verdict : BONNE (après corrections poussées sur la branche)

Les vrais bloquants trouvés ont été corrigés dans le commit `cd5a78ec` sur `fix/marque-point-com`.
Rien d'autre ne bloque. Si ce commit est retiré, le verdict redevient **À CORRIGER**.

## Périmètre réel

- **2 491 fichiers** (et non ~300) : 2 169 fiches villes `src/content/villes/**`, 121 pages
  `src/app/[locale]/**`, le reste en contenus, composants et `src/lib/**`.
- Tri par script de toutes les paires -/+ : en dehors de la substitution pure
  « Axion-IA » → « Axion-IA.com », il reste **117 blocs**. Je les ai relus un par un.

## Contrôles par script

| Contrôle                                                                                    | Résultat                                                                                                                                       |
| ------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| `.com.com` (insensible à la casse)                                                          | 0 dans les sources publiques. Seule occurrence : le test de garde                                                                              |
| Domaines, e-mails, slugs, `@id`, clés (`@x`, `/x`, `x-`, `slug:`, `id:`)                    | Aucun touché                                                                                                                                   |
| `BRAND.name`, `legalName`, `alternateName`                                                  | Inchangés (`Axion-IA` / `AXION IA` SAS)                                                                                                        |
| Versions de consentement (`*_CONSENT_VERSION`), `CGV_VERSION`, empreintes de pièces signées | Inchangées. `src/server/**` (Qualiopi, devis, conventions, e-mails) n'est pas touché                                                           |
| Textes juridiques (CGV, mentions, confidentialité)                                          | Pas touchés. Seuls des résumés publics changent (`conditions-tarifaires.ts`, page `/formations/tarifs`) : le nom seul, sans changement de sens |
| Titres statiques « … · Axion-IA.com »                                                       | Tous ≤ 60 signes (FR et EN)                                                                                                                    |
| Seuil des titres d'article (`titre-article-affiche`)                                        | Passé de 49 à 45 : correct, le suffixe gagne 4 signes                                                                                          |
| Meta descriptions                                                                           | `meta-description-longueur.spec` vert                                                                                                          |
| Attribution CC BY « Observatoire Axion-IA 2026 »                                            | Gardée telle quelle, alignée sur `STUDY_ATTRIBUTION` : correct                                                                                 |

## Bloquants trouvés, corrigés dans `cd5a78ec`

1. **JSON-LD : un même `@id` portait deux noms.** La PR renommait en « Axion-IA.com » 12 nœuds
   `"@id": ".../#organization"` (presse, presse/[slug], observatoire ×3, participer, contact,
   baromètre ×2…). Le nœud canonique (`buildOrganizationJsonLd`, `BRAND.name`) reste « Axion-IA ».
   Google fusionne les nœuds par `@id` : deux `name` différents pour la même entité brouillent le
   Knowledge Graph. Ces 12 nœuds sont revenus à « Axion-IA », comme sur `main` (« axion-ia.com » est
   déjà dans `alternateName`). Le test du baromètre est réaligné.
   👉 Passer l'entité à « Axion-IA.com » est possible, mais d'un seul coup, dans `BRAND.name`.
   C'est une décision de Will : le nom touche aussi OG, `manifest` et `Header`.
2. **Commentaires et un message de règle rendus absurdes** par la substitution :
   « « Axion-IA.com » sans « .com » », « jamais « Axion-IA.com » seul », exemples
   `Axion-IA.com.fr` et `Axion-IA.com/x` dans `corriger-marque.ts`. Le message
   `raison` de `src/lib/images/regles.ts` était affiché aux personnes :
   « « Axion-IA.com » seul : toujours « Axion-IA.com » ». 15 lignes restaurées dans 11 fichiers.
3. **Titres raccourcis maladroits ou tronqués** (réécrits, toujours ≤ 60 signes) :

| Page                         | PR                                     | Corrigé                                    |
| ---------------------------- | -------------------------------------- | ------------------------------------------ |
| /sites-web-augmentes (×3)    | Chatbot IA pour site web : il répond   | Chatbot IA : votre site répond aux clients |
| Formation RH                 | … : moins de répétitif                 | … : moins de tâches répétitives            |
| Formation relation client    | … : plus vite                          | … : répondre vite                          |
| Formation BTP                | … : comptes rendus chantier            | … : comptes rendus de chantier             |
| Formation hôtellerie         | … hôtellerie-restauration 1 j          | Formation IA hôtels et restaurants, 1 jour |
| /implementation/par-fonction | … : RH, ventes, client                 | … : RH, ventes et clients                  |
| /comparaisons                | … logiciel ou interne ?                | … logiciel ou en interne ?                 |
| /recherche-semantique        | Recherche intelligente pour e-commerce | … pour site e-commerce                     |

## Titres raccourcis relus et jugés justes (non modifiés)

Diagnostic IA gratuit : par où commencer · Apporteur d'affaires · la Journée IA · Audit IA d'un service :
plan chiffré en main · Demander un audit IA : 6 questions · Audit IA PME : où gagner du temps avec l'IA ·
Audit stratégique IA : décidez sur chiffres · Centre d'aide : audit, formation, projet · Nous contacter :
devis, projet, question · Formation IA par métier, sur vos tâches · Formation IA en entreprise, sur vos
outils · Formations IA · générales, métiers, secteurs · Formation IA par secteur : santé, BTP… ·
Implémentation IA par technologie · 9 offres · Vision IA stratégique · 1 jour 1-to-1 · Journée IA :
gains chiffrés, dans vos locaux · Combien coûte un audit IA pour une PME ? · Quelles tâches automatiser
d'abord ? Gratuit · L'IA par secteur : ce qu'elle change · IA pour Magento / PrestaShop / WooCommerce /
WordPress · Ajouter l'IA à son site sans refonte · Outils IA en entreprise : lesquels choisir ? · Coaching
IA individuel · dirigeants, cadres · Automatisations IA : tâches administratives · IA toute prête ou sur
mesure : que choisir ? · Internaliser ou externaliser l'IA ? · FAQ : qui nous sommes, comment ça marche ·
FAQ tarifs : devis, TVA, paiement · Formations marketing, finance, juridique, achats, santé, immobilier,
commerce, industrie · IA pour BTP, hôtels-restaurants, avocats-notaires, commerce, recruter · Formation IA
à Poitiers et Grand Poitiers · Formation IA à <ville> : gains chiffrés · La Journée IA partout en France,
chez vous · Score IA TPE-PME : test de maturité gratuit · Espace presse Axion-IA.com : faits clés, kit média.

À noter, sans bloquer : « Formation IA par secteur : santé, BTP… » (points de suspension dans un titre)
et « Audit IA PME : où gagner du temps avec l'IA » (« IA » deux fois) restent un peu faibles.

## Changements de fond hors renommage (acceptables, à connaître)

- `/interventions/demande` : « Sans engagement. » retiré de la meta et d'un sous-texte, pour tenir la longueur.
- Meta EN de `/audit/demande` : « depending on complexity » → « depending on scope ».
- Meta de Williams : « aide les dirigeants » → « aide les PME ».
- Cases de consentement du vivier (`JobApplicationForm`, `FormulaireFormateurFreelance`) : seul le nom
  change, la version de consentement reste la même. Le sens ne change pas : acceptable.
- Version anglaise : titres et meta EN suivent le même renommage, sans dépassement. `/en/*` redirige
  toujours en 301 vers le FR (EN désactivé).

## « Axion-IA.com » insécable sur téléphone (390 px)

Nouvel utilitaire `src/components/ui/marque-insecable.tsx` (`marqueInsecable`). Il pose chaque occurrence
dans un `<span class="whitespace-nowrap">`. Le texte indexé reste identique au caractère près : pas de
U+2011, que les moteurs liraient comme un autre caractère. Test :
`src/components/ui/__tests__/marque-insecable.spec.tsx`. Il est branché sur :

- les titres partagés `Section` (title, titleEm, titleTail : couvre le héros de /presse et les sections),
  `CtaBlock` et `ServiceHero` (h1 des pages de service) ;
- `BlocAvis`, `RelatedReviews` et `ListesVideos` ;
- le h1 de /a-propos, le h2 « Qui est Axion-IA.com ? » de /carrieres/[slug], « Les collaborateurs
  d'Axion-IA.com » et les h3 des fiches équipe.

Les fiches collaborateurs (`avecMarque`, classe `nw` sous `.fv4`) l'avaient déjà.

## Vérifications

- Vitest ciblé (tests du diff et tests titres, meta, marque, SEO, JSON-LD, villes, formations,
  sections) : **535 fichiers verts** (427 puis 108), 0 échec après correction.
- Prettier et ESLint sur les fichiers modifiés : propres.
- `tsc --noEmit` sur tout le projet : 0 erreur.
- La suite Vitest complète a été arrêtée par la limite de 10 min de la session : la CI fait foi.
