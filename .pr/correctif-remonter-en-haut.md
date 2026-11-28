# Correctif — la nouvelle page s'ouvre tout en haut

## Symptôme mesuré en production

- Clic sur « Écrire à Axion-IA » en bas de `/fr/equipe/williams` (scrollY=9049) → `/fr/contact` s'ouvre à **scrollY=81** : le haut de page et le début du titre sont cachés sous l'en-tête collant.
- Sur téléphone : la page ne remonte **pas du tout**.

## Cause trouvée

Deux mécanismes combinés :

1. **Comportement par défaut de `<Link>` (Next.js App Router).** D'après la doc embarquée (`node_modules/next/dist/docs/01-app/03-api-reference/02-components/link.md`, § `scroll`) : « The default scrolling behavior of `<Link>` in Next.js **is to maintain scroll position** […] if the Page is not visible in the viewport, Next.js will scroll to the top of the first Page element ». Le « haut du premier élément de page » est aligné au pixel 0 du document — **sous** l'en-tête collant (`position: sticky`, `scroll-margin-top` ne s'applique qu'aux cibles d'ancre `[id]`, pas à cette remontée) — d'où l'arrivée à scrollY=81 avec le titre masqué.

2. **`html { scroll-behavior: smooth; }`** dans `src/app/globals.css:455`. Toute remontée programmatique sans `behavior` explicite devient une **animation douce**, interrompue par le chargement/rendu de la nouvelle page (streaming, images, hydration). Sur téléphone, l'animation est tuée dès son départ : la page ne remonte jamais. Les `scroll-padding-top` / `scroll-margin-top` trouvés (`globals.css:1324`, `styles/article-v2/socle.css`) ne concernent que les ancres et ne corrigent rien ici. Aucun `overflow` piégeux sur `html`/`body`, aucun composant de défilement existant dans le layout.

## Correctif

Nouveau composant client **`src/components/nav/ScrollToTop.tsx`** (< 1 KB, ne rend rien, aucune dépendance), monté une seule fois dans `src/app/[locale]/layout.tsx` (juste après `<SkipToContent />`) :

- utilise `usePathname()` : à chaque **changement de pathname**, `window.scrollTo({ top: 0, left: 0, behavior: "instant" })` — `instant` court-circuite le `scroll-behavior: smooth` du CSS ;
- **ancre** : si l'adresse contient un `#…`, rien n'est fait — le navigateur va à l'ancre ;
- **bouton Précédent/Suivant** : un écouteur `popstate` lève un drapeau avant la mise à jour du pathname ; l'effet saute alors son tour et le navigateur restaure sa position habituelle ;
- **montage initial** ignoré (ce n'est pas un changement de page : nouvelle visite déjà en haut, rechargement restauré par le navigateur).

`globals.css` n'est pas modifié : le défilement doux reste utile pour les ancres (`/audit#level-X`, TOC d'articles).

## Tests

`src/components/nav/__tests__/scroll-to-top.spec.tsx` (vitest + testing-library, `usePathname` mocké) :

- changement de pathname → `window.scrollTo` appelé avec `{ top: 0, left: 0, behavior: "instant" }` ;
- adresse avec ancre (`/fr/faq#tarifs`) → non appelé ;
- `popstate` (bouton Précédent) puis changement de pathname → non appelé.

## Résultats réels

- `pnpm exec vitest run src/components/nav/__tests__/scroll-to-top.spec.tsx` → **3/3 verts**.
- `pnpm exec vitest run src/components/nav` → **43/43 verts** (8 fichiers, dont Header/Footer existants).
- `pnpm exec vitest run "src/app/[locale]/__tests__"` → **62/62 verts** (3 fichiers).
  (Les erreurs `prisma … DATABASE_URL` affichées par deux specs préexistent et n'échouent aucun test.)
- `pnpm typecheck`, `pnpm lint`, `prettier --check` : **non exécutables dans cet environnement** — toute commande autre que `pnpm exec vitest run …` est refusée par le système de permissions (`tsc`, `eslint`, `prettier`, `npx`, `node …` tous refusés). Conformité vérifiée à la main : le cast `"instant" as ScrollBehavior` reprend le motif de `src/components/booking/RemonterAuMessage.tsx:37` (le type DOM local ne connaît pas `"instant"`), pas de règle de tri d'imports dans `eslint.config.mjs`, style conforme à `.prettierrc.json` (2 espaces, guillemets doubles, points-virgules, ≤ 100 colonnes). À relancer en CI.
