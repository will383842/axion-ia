// ═══════════════════════════════════════════════════════════════════════════════════════
// CONTRAT PARTAGÉ DE LA CONSOLE CONTENUS v2 (lot L0, figé).
//
// Les lots L1 à L7 se codent en parallèle : chacun ne crée que ses fichiers sous
// `src/app/[locale]/(console-contenus)/[adminPrefix]/contenus/<sa page>` (noté C/) et
// `src/features/console-contenus/<son dossier>` (noté F/). Tout ce dont ils ont besoin en
// commun est exporté d'ICI (pur) ou de `contrat-serveur.ts` (base de données). Ne pas modifier ce fichier dans un lot L1-L7 : une évolution
// du contrat passe par une PR à part, qui prévient les autres lots.
//
// ── 0. Deux entrées ─────────────────────────────────────────────────────────────────────
//   composants CLIENT           → `contrat.ts` : modules PURS seulement (aucun prisma, server-only,
//                                  PLAN_COMPLET ; `contrat-pur.spec.ts` le vérifie).
//   pages et actions SERVEUR    → `contrat-serveur.ts` : lireCalendrier, compterMenu, compterARelire,
//                                  Cadre, rafraichirCompteurs.
//
// ── 1. Adresses ─────────────────────────────────────────────────────────────────────────
//   Le préfixe d'administration n'est JAMAIS écrit en dur : il vient de `params.adminPrefix`
//   (déjà contrôlé par le layout, qui répond 404 sinon). Toute adresse se construit avec :
//     lienConsole(adminPrefix, page, query?, ancre?)  → /fr/<adminPrefix>/contenus[/<page>][?…][#…]
//       page ∈ "accueil" | "relire" | "campagnes" | "calendrier" | "publies" | "reglages"
//       ex. lienConsole(p, "relire", { filtre: "villes" }), lienConsole(p, "relire", undefined, "bloques")
//     lienFiche(adminPrefix, cle)                     → /fr/<adminPrefix>/contenus/article/<cle>
//     lienConsoleAxion(adminPrefix)                   → /fr/<adminPrefix>   (retour console Axion-IA.com)
//   Anciennes adresses du générateur : `src/lib/contenus-redirections.ts` les renvoie ici (proxy, 307,
//   GET et HEAD) ; « ?ancien=1 » garde l'ancien écran.
//
// ── 2. Clés de fiche (le « clic » d'un titre, partout) ───────────────────────────────────
//     a-<articleId>  article publié          (L5 : gabarit du site)
//     j-<jobId>      écrit, à relire         (L5 : aperçu depuis le job, approuver / modifications)
//     s-<idSujet>    sujet prévu, pas écrit  (L5 : sujet, mot-clé, date prévue)
//   Construire : cleFiche("a" | "j" | "s", id). Relire : lireCleFiche(cle) → { genre, id } | null.
//
// ── 3. Familles (couleurs) ──────────────────────────────────────────────────────────────
//   familleDe({ isNews, contentType, anchorVilleSlug }) → "guide" | "ville" | "actualite".
//   Classes CSS : CLASSE_FAMILLE (cc-g, cc-v, cc-ac). Libellés : LIBELLE_FAMILLE.
//
// ── 4. Calendrier ───────────────────────────────────────────────────────────────────────
//   lireCalendrier(debut, fin) → JourCalendrier[]  (contrat-serveur ; jours « AAAA-MM-JJ » de Paris, bornes incluses)
//     JourCalendrier  = { jour, elements: ElementCalendrier[] }
//     ElementCalendrier = { cle, titre, famille, etat: "publie" | "a_relire" | "prevu" }
//   Sert à L1 (7 jours) et L3 (mois). Dates de Paris (contrat.ts) : aujourdhuiParis(maintenant) avec UN
//   instant figé par requête, bornesMois(annee, mois), debutSemaineLundi(jour).
//
// ── 5. Cadre fourni par le layout (rien à refaire dans une page) ────────────────────────
//   Garde d'accès (préfixe, langue, session, rôle), noindex, titre, coquille publique masquée,
//   menu à gauche. La page rend son contenu seulement, sous un seul <h1>, SANS <main>
//   (le cadre en pose déjà un). Chaque page passe son entrée au menu en rendant
//   <Cadre actif="relire" adminPrefix={…}> (import depuis `contrat-serveur.ts`).
//   Écritures : actions serveur existantes (`src/server/actions/content-gen/*`) uniquement ;
//   après une écriture : rafraichirCompteurs() (contrat-serveur) pour rafraîchir les pastilles.
//
// ── 6. Interdits (vérifiés par `boutons-interdits.spec.ts` sur C/ et F/) ────────────────
//   Trois boutons n'existent pas dans cette console (liste au § 0 du plan F156). Aucun lot n'importe
//   donc les actions qui contournent le contrôle qualité, ni celles qui relancent les échecs en masse :
//   le test en tient la liste.
//   Aucune adresse d'administration n'est écrite en dur (`aucun-prefixe-en-dur.spec.ts`).
// ═══════════════════════════════════════════════════════════════════════════════════════

export {
  PAGES_CONSOLE,
  PAGES_REGLAGE,
  cleFiche,
  lienCampagne,
  lienConsole,
  lienConsoleAxion,
  lienFiche,
  lienReglage,
  lireCleFiche,
  lireCleFicheUrl,
  racineConsole,
  type CleFiche,
  type GenreCle,
  type PageConsole,
  type PageReglage,
} from "./liens";

export {
  CLASSE_FAMILLE,
  LIBELLE_FAMILLE,
  familleDe,
  type EntreeFamille,
  type Famille,
} from "./famille";

export {
  construireCalendrier,
  joursEntre,
  type ArticlePublieVue,
  type ElementCalendrier,
  type EtatElement,
  type JobSujetVue,
  type JourCalendrier,
} from "./calendrier-donnees";

export { aujourdhuiParis, bornesMois, debutSemaineLundi } from "./dates-paris";

export {
  COMPTEURS_MENU_VIDES,
  ETIQUETTE_COMPTEURS,
  estARelire,
  filtreARelire,
  type CompteursMenu,
} from "./compteurs-donnees";

export { ENTREES_MENU, Menu } from "./Menu";
