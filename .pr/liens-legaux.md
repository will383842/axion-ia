# fix(espace-collaborateur) : liens légaux dans l'espace privé, sans fuite du lien personnel

Branche : `fix/espace-apporteur-liens-legaux` (commit `7b1239f02`, base `origin/main` @ `feeb5eb28`).

## Ce que la PR change

L'espace privé d'une collaboratrice ou d'un collaborateur (`/apporteur/dossier/<id>/<jeton>/…`, adresse à
jeton) n'affichait aucun lien vers les pages légales d'Axion-IA.com. Il les porte désormais, sur toutes ses
pages personnelles, pour tous les profils (un seul gabarit, aucune donnée du dossier) :

- **Mentions légales** → `/fr/mentions-legales`
- **CGV** → `/fr/conditions-generales`
- **Confidentialité** → `/fr/politique-confidentialite`

| Fichier                                                                              | Changement                                                                                                                                                                                                                                                                              |
| ------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `_communs/LiensLegaux.tsx` (nouveau)                                                 | Composant serveur, zéro JS client. Adresses fixes, `target="_blank"`, `rel="noreferrer noopener"`, `referrerPolicy="no-referrer"`. Un simple bloc de liens (ni `<nav>` ni liste : les gardes du menu comptent les `<nav>` et les `<li>`).                                               |
| `EspaceCadre.tsx` (dessin actuel)                                                    | Bloc en fin de `<main>`, hors console d'administration.                                                                                                                                                                                                                                 |
| `_v10/CadreV10.tsx` (nouveau dessin)                                                 | Bloc en fin de `<main>`, toutes largeurs, hors console.                                                                                                                                                                                                                                 |
| `Coquille.tsx`                                                                       | Bloc sur les pages personnelles (avec titre), comme « Besoin d'aide ? » ; jamais sur un écran neutre (lien invalide, retrouver mon espace : garde « identique à main » respectée).                                                                                                      |
| `ma-page/page.tsx`, `ma-page/MaPageV2.tsx`                                           | **Correctif trouvé par l'audit** : les liens « Voir ma page » vers la fiche publique partaient avec le `Referer` complet (jeton compris). Ajout de `noreferrer noopener` + `referrerPolicy="no-referrer"` + nouvel onglet.                                                              |
| `EspaceCadre-eteint-identique.spec.tsx`, `le-rendu-apporteur-est-identique.spec.tsx` | Le bloc légal est retiré du rendu **avant** la comparaison à l'instantané (exigé une fois hors console, zéro en console) ; les références (`espace-cadre-avant-ds2.html`, `rendus-apporteur-reference.json`) ne sont **pas** régénérées : tout le reste reste comparé octet pour octet. |
| `_communs/__tests__/liens-legaux-sans-fuite.spec.tsx` (nouveau)                      | Les preuves, voir plus bas.                                                                                                                                                                                                                                                             |

Rien n'est touché dans `src/content/legal.ts`, `LIBELLES_DURS_EXAMEN`, `next.config.ts` ni les pages légales.
Aucun prix, aucun client, aucune photo. `pnpm-lock.yaml` : inchangé (aucune réinstallation).

## Analyse de sécurité

### Le risque

Le jeton du lien personnel est dans le **chemin** de l'adresse. Quiconque l'obtient ouvre l'espace (identité,
pièces, coordonnées bancaires partielles, commissions). Vecteur classique : l'en-tête `Referer` et
`document.referrer` lors d'une navigation sortante.

### Les protections, couche par couche

1. **En-tête de l'espace** — `next.config.ts` pose déjà `Referrer-Policy: same-origin` sur
   `/apporteur/dossier/:path*`, et le layout `src/app/apporteur/layout.tsx` la balise `<meta name="referrer"
content="same-origin">`. Effet : aucun autre site ne reçoit le `Referer`. `no-referrer` n'est **pas**
   utilisable (le navigateur enverrait `Origin: null` et Next refuserait les actions serveur, mesuré le
   2026-10-01).
2. **Limite de `same-origin`** — elle **envoie** l'adresse complète aux pages du **même** site. Or les pages
   publiques (`/fr/…`) chargent la mesure d'audience, qui lit `document.referrer` et l'expédie à son hôte.
   Une page publique ouverte depuis l'espace sans précaution aurait donc transmis le jeton à l'outil de
   mesure (et à ses journaux).
3. **Sur chaque lien sortant** — `rel="noreferrer"` supprime le `Referer` **et** vide `document.referrer`
   quelle que soit la politique de la page ; `referrerPolicy="no-referrer"` le redit sur l'élément (ceinture
   et bretelles) ; `noopener` coupe `window.opener` (l'onglet légal ne peut pas lire ni rediriger l'espace).
   Une politique de lien `no-referrer` ne touche pas les actions serveur de l'espace (elle ne s'applique
   qu'à cette navigation).
4. **Adresses fixes** — les trois liens sont des constantes `/fr/<page>` : ni identifiant, ni jeton, ni
   paramètre. Ils ne sont pas construits à partir de `base`.
5. **Console d'administration** (« voir l'espace ») : pas de bloc légal (ses liens restent dans la console,
   garde existante `vues-console-*`).

### Audit de la page : le jeton dans un lien externe ?

Tous les `<a>` du code de l'espace (`src/app/apporteur/dossier/[id]/[jeton]/**/*.tsx`, hors tests) ont été
relus. Classement :

- **Internes à l'espace** (`base`, `lienOnglet`, `lienDocument`, `#ancre`, `?param`, `mailto:`, `tel:`) : le
  jeton y est **par construction** (c'est l'adresse de l'espace), la navigation reste dans l'espace. Les PDF
  (`/contrat`, `/factures/<n>`, `/releves/<n>`, charte, affiches) sont des routes de l'espace.
- **Sortants** :
  - `DossierEnLigne.tsx` → `https://formalites.entreprises.gouv.fr` : déjà `noopener noreferrer`. ✅
  - `ma-page/FormulaireMaPageV2.tsx` → page d'exemple publique : déjà `noopener noreferrer`. ✅
  - `ma-page/page.tsx` → `/fr/equipe/<slug>` : **sans `noreferrer` → corrigé ici.** 🔧
  - `ma-page/MaPageV2.tsx` → adresse publique de la fiche : **sans `noreferrer` → corrigé ici.** 🔧
  - les trois liens légaux : nouveaux, protégés. ✅
- **Aperçu de « Ma page web »** (`ma-page/apercu`, `ma-page/apercu/cadre`) : la fiche est rendue sous
  `inert`, aucun lien n'est actionnable. ✅
- Aucun lien sortant ne contient `jeton`, `base`, l'identifiant, `lienOnglet` ni `lienDocument`. ✅

### Les tests qui le prouvent (`liens-legaux-sans-fuite.spec.tsx`, 61 cas)

- **Composant** : exactement les trois adresses, dans l'ordre ; chaque lien porte `noreferrer` + `noopener`,
  `referrerPolicy="no-referrer"`, `target="_blank"` ; adresses fixes `^/fr/[a-z-]+$` ; les pages visées
  existent sous `src/app/[locale]/`.
- **Rendu des cadres** (`EspaceCadre`, `CadreV10`, `EspaceCadre` aiguillé en V10 par pilote, `Coquille`) ×
  **cinq profils** (féminin « Camille », masculin « Jean-Baptiste », neutre « Alex », hors France
  « Søren Ødegård », prénom très long « Marie-Bérénice-Éléonore de La Tour-Saint-Exupéry ») : un bloc
  légal et un seul ; **tout** lien qui sort de l'espace ne contient ni le jeton ni l'identifiant et porte
  `noreferrer` ; le bloc légal est **identique** d'un profil à l'autre et ne contient pas le prénom.
- **Absences voulues** : aucun bloc en console d'administration (deux cadres), aucun sur un écran neutre.
- **En-têtes** : la règle `/apporteur/dossier/:path*` pose `same-origin` ; **aucune** règle `/apporteur/…`
  placée après ne redéfinit `Referrer-Policy` (la dernière gagne) ; le layout porte la balise meta.
- **Audit statique** de tout le code de l'espace : les liens sortants sont repérés (autre site, `/fr/…`,
  adresse publique) ; le scan doit retrouver les cinq connus (sinon il ne prouverait rien) ; chacun porte
  `rel="…noreferrer…"` et son adresse n'utilise ni `jeton`, ni `base`, ni `id`, ni `lienOnglet`/`lienDocument`.
  Un futur lien vers une page publique sans `noreferrer` rougit ce test.

### Ce qui n'est pas couvert (dit franchement)

- Le jeton reste dans l'**historique du navigateur** et dans les **journaux d'accès du site** (même
  origine) : hors périmètre, inhérent à un lien à jeton.
- L'audit statique repère les liens sortants par motif (`https://`, `"/fr/`, `` `/fr/ ``, `.adresse`,
  `SITE_URL`, `sansSirenUrl`, `lienExemple`). Un lien public construit par une variable au nom neutre
  échapperait au motif : le test de rendu des cadres, lui, vérifie le HTML réel, mais pas celui de chaque vue.
- Les e-mails et PDF générés par l'espace ne sont pas concernés (aucune navigation avec `Referer`).

## Vérifications locales (indicatives, la CI fait foi)

- `pnpm vitest run src/app/apporteur src/features/apporteurs-reseau src/components/dossier-en-ligne` :
  tout vert **sauf 3 cas** de `supports/__tests__/affiche-journee-ia.spec.tsx` (« zone de sécurité de la
  page imprimeur ») qui échouent par **environnement** : `pdftotext (poppler-utils) absent` sur la machine
  de travail. Fichier sans lien avec cette PR.
- `liens-legaux-sans-fuite.spec.tsx` : **61 tests**, verts.
- `tests/unit/apporteurs`, `tests/unit/ci/textes-collaborateurs-independance.spec.ts`,
  `src/components/admin/collaborateurs`, console « apporteurs » : 50 fichiers, 379 tests, verts.
- Deux gardes « rendu identique » ajustées sans régénérer leurs références :
  `EspaceCadre-eteint-identique.spec.tsx` et `components/dossier-en-ligne/__tests__/le-rendu-apporteur-est-identique.spec.tsx`
  retirent le seul bloc légal avant comparaison (et exigent sa présence là où il est attendu, son absence
  ailleurs). Les fichiers de référence (`espace-cadre-avant-ds2.html`, `rendus-apporteur-reference.json`)
  sont intacts.
- `tsc --noEmit` : 0 erreur (lancé avec 12 Go de tas ; `pnpm typecheck` à la mémoire par défaut tombe en OOM sur cette machine).
- Prettier 3.9.6 et ESLint sur les fichiers touchés : propres.
- Aucun build `next build` lancé : pas de nouvelle route, ~1 KB de HTML serveur, zéro JS client ajouté.

🤖 Generated with [Claude Code](https://claude.com/claude-code)
