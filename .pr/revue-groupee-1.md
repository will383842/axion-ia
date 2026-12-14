# Relecture groupée n° 1 : #3715, #3722, #3721, #3728 (14/12/2026)

Relecteur Opus. Aucune ligne de code modifiée, aucune PR ouverte. Lecture faite avec `gh pr diff` et sur les têtes de branche (`git show origin/<branche>:<fichier>`). Tests non rejoués localement : la CI fait foi.

| PR    | Verdict        | Bloquants |
| ----- | -------------- | --------- |
| #3728 | **BONNE**      | 0         |
| #3721 | **BONNE**      | 0         |
| #3715 | **À CORRIGER** | 2         |
| #3722 | **À CORRIGER** | 1         |

⚠️ **Ordre de fusion** : #3715 et #3721 sont **en conflit** sur `src/content/equipe/hub-type.ts` (constatation `git merge-tree`). La seconde fusionnée garde les deux changements : `HUB_TYPE_REJOINDRE_LIEN = "Rejoindre l'équipe Axion-IA.com"` (#3715) **et** `HUB_TYPE_REJOINDRE_HREF = "/devenir-commercial-ia"` (#3721). Le test `src/app/[locale]/equipe/[slug]/__tests__/hubs-par-type.spec.tsx` fusionne sans conflit mais doit garder les deux attentes : `href="/devenir-commercial-ia"` et « Rejoindre l'équipe Axion-IA.com » sans « réseau ». #3722 et #3728 n'entrent en conflit avec aucune autre PR.

---

## #3728 : chore(ci), plafonds de bundle : **BONNE**

- Seules les deux valeurs changent dans `package.json` : public `298 KB` → `299 KB`, console admin `651 KB` → `652 KB`. Chaque `name` porte sa ligne datée du 14/12/2026 (#3724 : +80 o ; #3723 : +11 o). Aucun motif `path` n'est touché (le `[(]admin[)]` reste intact) et ni `.github` ni `pnpm-lock.yaml` ne changent.
- Bloquants : aucun.
- Mineurs :
  - Le corps `.pr/chore-bundle-plafonds-14-12.md` indique `pnpm bundle:check` NON joué : attendre que « Poids du bundle » soit vert en CI (les jobs étaient encore `pending` au moment de la relecture).

## #3721 : fix(equipe), lien du hub vers la fiche : **BONNE**

- Le lien `/fr/fr` est corrigé. `CartePersonne` reçoit toujours une adresse déjà préfixée (`/${locale}/equipe/${slug}`, `SectionsHub.tsx` ~l. 401) : elle passe désormais par une balise `<a>`, sans second préfixe. `LienHub` aiguille les adresses déjà préfixées vers `<a>` et les autres vers le `Link` de next-intl. `HUB_TYPE_REJOINDRE_HREF` devient `/devenir-commercial-ia`, et son seul appelant (`PageHubType.tsx:124`) passe par `LienHub`. Une garde de non-récidive est ajoutée (`aucun-lien-prefixe-langue.spec.ts`).
- Vocabulaire : « Axion-IA.com a été fondée par … » est conforme ; le lien de `/a-propos` vers `/equipe` est en français uniquement.
- Bloquants : aucun.
- Mineurs :
  - `src/components/equipe/hub-maquette/SectionsHub.tsx:40` : `href.startsWith("/fr")` attraperait aussi une route `/fr…` sans barre (ex. `/fraude`). `startsWith("/fr/") || href === "/fr"` serait plus sûr.
  - CI : « Gate D · Prisma migrate deploy » est rouge, mais le run 49366328729 est `cancelled` après 15 min : c'est un incident d'infrastructure, la PR ne touche pas `prisma/`. Relancer la CI avant fusion.

## #3715 : Équipe, gardes de vocabulaire : **À CORRIGER**

Points conformes à la consigne :

- La liste dédiée à l'intitulé ne s'applique qu'à la catégorie apporteur : `INTITULE_INTERDIT_APPORTEUR` et `intituleApporteurAdmis` sont branchés sur `schemaCommunApporteurV2` et sur `champsFicheSchema` quand `category === "apporteur"`.
- `LIBELLES_DURS_EXAMEN` (`src/lib/equipe/garde-independance.ts:58`) est inchangé, et « réseau » et « freelance » deviennent donc automatiquement non bloquants à l'examen.
- `src/content/legal.ts` n'est pas touché.
- Le contrôle du rendu est limité à `<main>` (`principal()`, `src/server/equipe/examen/controle-rendu.ts` ~l. 102).
- Plus aucun « réseau » côté clients ; « réseaux sociaux » reste toléré.

Bloquants :

1. **llms contient encore « apporteur » et « indépendant ».**
   - `src/content/recrutement/en-bref-apporteurs.ts:6` : « Les apporteurs d'affaires d'Axion-IA.com sont des indépendants… ».
   - `:9-10` : « L'apporteur perçoit une commission… contrat d'apport d'affaires… statut indépendant ».
   - `:15-31` : `APPORTEURS_QUESTIONS_LLMS` (« être apporteur d'affaires », « L'apporteur… », « Un statut d'indépendant… », « Comment devient-on apporteur d'affaires ? »).

   Ces textes sont injectés tels quels dans `llms.txt` (`src/app/_llms/llms-txt-court.ts:134`) et dans `llms-full.txt` (`src/app/llms-full.txt/route.ts:231-233`). La PR n'a renommé que les titres (« Rejoindre l'équipe Axion-IA.com ») et n'a corrigé que « Axion-IA » → « Axion-IA.com ». À réécrire en « collaboratrice ou collaborateur ». Les tests `route.apporteurs.spec.ts` (llms et llms-full) doivent aussi vérifier l'absence de `/apporteu|ind[ée]pendan/i` dans la section.

2. **Le filtre de l'intitulé s'étend aux autres catégories (hors consigne, risque de régression).**
   - `src/lib/equipe/donnees/questionnaires.ts:802` : `schemaCommunV1.intitule` passe désormais par `.refine(intituleAdmis)`.
   - `src/lib/equipe/console/schemas.ts:123-126` : `champsFicheSchema.jobTitle` passe par `intituleAdmis` pour direction, développeur, spécialiste IA, partenaire et autres.

   `intituleAdmis` applique toute la liste publique, sauf commercial, couvre et réseau. Des intitulés légitimes de ces catégories deviennent refusés : « Développeur freelance », « Manager de projet », « Responsable de la formation », « Chargée de recrutement », « Mandataire immobilier » (partenaire), « Représentant de la CCI ». Ce schéma revalide toute la fiche à chaque enregistrement console (`a-valider.ts:144`, `collaborateurs.ts:360/462`). Une fiche existante qui porte un tel intitulé ne pourrait donc plus être enregistrée, même pour corriger un autre champ. La consigne demande la liste dédiée **pour la catégorie apporteur seulement** : retirer le refine sur `schemaCommunV1` et dans la branche non-apporteur de `champsFicheSchema`, ou en faire une décision explicite de Will.

Mineurs :

- `src/server/equipe/examen/controle-rendu.ts:43-53` : le contrôle du rendu signale « commercial » et « réseau », que la garde tolère dans le texte de la personne (`LIBELLES_TOLERES_PERSONNE`). Une présentation « Ancienne commerciale » ou « mon réseau local » produira donc un `mot_interdit_visible` au journal. C'est sans effet bloquant (constats informatifs, `examiner.ts:666`), mais c'est du bruit.
- `src/components/equipe/BandeauDevenirCollaborateur.tsx` : la prop `fondateur` est conservée mais inutilisée. À retirer avec ses appelants dans une PR suivante.
- `src/app/[locale]/equipe/[slug]/__tests__/hubs-par-type.spec.tsx:134` : double espace dans le libellé du test (« réseau », apporteur).
- CI : aucun contrôle n'apparaît sur la PR (`gh pr checks` vide). Pousser un commit ou relancer pour obtenir les verdicts.

## #3722 : kit réseaux épuré : **À CORRIGER**

Points conformes à la consigne :

- Les lieux longs restent dans la zone sûre : l'étiquette passe sur une, deux ou trois lignes, puis se replie sur le lieu court, puis sans lieu (`rendu/briques.tsx`).
- Les zones sûres sont définies par réseau (`zones.ts`) et testées pour six personnes, dont « dans les Alpes-de-Haute-Provence » et « à Saint-Germain-en-Laye » (`epure-kit.spec.tsx`).
- Le plancher de 56 px est testé pour le prénom et l'étiquette.
- « réseau » est remplacé par « réseau social » ou supprimé (`kit-reseaux-textes.ts`, `MENTION_SANS_PAGE = "Avec Axion-IA.com"`, cachet « Axion-IA.com · Lyon · »).
- Les couleurs sont lues dans `couleursAffiche` (charte § 5.1).
- `VERSION_GABARITS` passe de 2 à 3, ce qui invalide le cache.

Bloquant :

1. **Les anciens identifiants rendent toujours un 404.** L'alias `ANCIENS_IDENTIFIANTS` (`src/features/apporteurs-reseau/supports/reseaux/zones.ts:422-433`) n'est lu que par `specVisuel`. Or les deux routes refusent l'identifiant demandé **avant** cet alias, contre la liste blanche `kitDe(...)`, qui ne contient plus que `couverture` et `banniere` :
   - `src/app/apporteur/dossier/[id]/[jeton]/supports/kit-reseaux/[reseau]/[visuel]/png/route.ts:79` : `if (!catalogue?.visuels.some((v) => v.id === visuel)) return introuvable();`
   - `src/app/[locale]/(admin)/[adminPrefix]/apporteurs/[id]/kit-apercu/[reseau]/[visuel]/route.ts:74` : même test, `refus(404, …)`.

   Exemple : `…/kit-reseaux/facebook/banniere-telephone/png?dl=1` (favori ou ancien lien) renvoie 404. Correction : exporter une résolution (ex. `idVisuelActuel(reseau, id)`), l'appliquer au paramètre `visuel` dans les deux routes avant la liste blanche, puis passer l'identifiant résolu au rendu. Le nom de fichier sera alors le nouveau. Ajouter un cas `banniere-telephone` → 200 dans `route.spec.ts`, puisque le test d'alias actuel ne couvre que `specVisuel`.

Mineurs :

- `rendu/briques.tsx` (étiquette) : en dernier recours, `ajuster(taille, largeurMax, …)` peut encore descendre sous 56 px. Le plancher n'est garanti que par les six personnes du test. Envisager un `Math.max(56, …)`, ou un test sur le pire lieu de la base (département le plus long avec le prénom le plus long).
- `zones-sures.spec.tsx` est supprimé (44 lignes). Sa couverture est reprise par `epure-kit.spec.tsx`, ce qui est cohérent, mais le corps de la PR devrait le dire.
- CI : aucun contrôle n'apparaît sur la PR (`gh pr checks` vide). Relancer pour obtenir les verdicts, en particulier les tests de rendu `sharp` (60 s par cas).

---

Vocabulaire public vérifié sur les quatre diffs : « collaboratrice ou collaborateur », jamais « apporteur d'affaires », « indépendant », « commercial » ni « freelance » dans un texte d'Axion-IA.com, et « Axion-IA.com » toujours entier. **Seule exception : `en-bref-apporteurs.ts` (#3715, bloquant 1).**

`pnpm-lock.yaml` est identique à `main` sur cette branche.
