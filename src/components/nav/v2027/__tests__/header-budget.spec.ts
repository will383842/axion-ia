/**
 * Header public — cliquet sur la liste d'onglets et sur le seuil de bascule barre / menu téléphone.
 *
 * ## Le défaut que ce fichier existe pour empêcher
 *
 * Mesuré en production le 2026-08-04 : le header débordait horizontalement de 1280 px à ~1658 px — barre de
 * défilement horizontale sur CHAQUE page. Le budget d'espace avait été calculé, à la main, pour 6 onglets ; un
 * 7ᵉ a été ajouté avec, dans son commentaire, « à surveiller ». La surveillance reposait sur la vigilance
 * humaine : elle n'a pas eu lieu.
 *
 * ## Refonte v5 du 2026-12-09
 *
 * La maquette validée par Williams montre une barre à **5 entrées** — La Journée IA · Prestations ▾ ·
 * Ressources ▾ · Tarifs · À propos — puis loupe, « Nous écrire » et « Réserver un appel ». Elle apparaît à
 * 1280 px (`--breakpoint-nav`) ; en dessous, « Réserver un appel » + « Menu » (menu téléphone). Plus
 * d'accroche sous le logo : le seuil `navair` (1366 px) n'est plus utilisé par la barre.
 *
 * ## Pourquoi un cliquet plutôt qu'un test de rendu
 *
 * jsdom ne mesure aucune largeur. Ce que l'on PEUT verrouiller, c'est l'entrée du calcul : la liste d'onglets
 * pour laquelle la barre a été mesurée, et le seuil unique. Si quelqu'un en ajoute un, ce test rougit et exige
 * de refaire la mesure. La mesure VIVANTE est `tests/e2e/qualiopi/header-tient-dans-sa-boite.spec.ts`.
 */
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";

/** Les entrées de la barre, dans l'ordre, pour lesquelles la maquette a été mesurée. */
const ONGLETS_MESURES = [
  "La Journée IA",
  "Prestations",
  "Ressources",
  "Tarifs",
  "À propos",
] as const;

/**
 * Largeur MESURÉE de la rangée v5 à 1280 px (logo → bord droit de « Réserver un appel », marges latérales
 * exclues), en px : largeur intérieure − réserve vivante (1232 − 24 = 1208, Chromium, 09/12/2026). Elle
 * inclut l'écart de rangée de 24 px de la bande 1280. Refaire la mesure si une entrée ou un écart change.
 */
const ROW_NAV = 1208;

/** Réserve exigée par la mesure vivante (`header-tient-dans-sa-boite.spec.ts`). */
const RESERVE = 16;

function sansCommentaires(chemin: string): string {
  // 🔴 Sans ce décapage, le test se trouverait LUI-MÊME : les fichiers documentent longuement leurs seuils.
  return readFileSync(chemin, "utf8")
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/\{\/\*[\s\S]*?\*\/\}/g, "")
    .replace(/^\s*\/\/.*$/gm, "");
}

const lireSeuil = (css: string, nom: string): number =>
  Number(new RegExp(`--breakpoint-${nom}:\\s*(\\d+)px`).exec(css)?.[1] ?? 0);

describe("budget d'espace du header", () => {
  it("🔴 la barre porte exactement les entrées mesurées, dans l'ordre", () => {
    const src = sansCommentaires("src/components/nav/v2027/HeaderV2027.tsx");
    const nav = src.slice(src.indexOf("<nav aria-label"), src.indexOf("</nav>"));
    // Une entrée de la barre est soit un `NavLink`, soit un menu déroulant. Leur ordre d'apparition.
    const ordre = [
      ...nav.matchAll(/<NavLink href=\{(\w+)\.href\}|<PrestationsMenu[\s\S]*?label=\{(\w+)\}/g),
    ].map((m) => m[1] ?? m[2]);
    expect(ordre).toEqual([
      "JOURNEE_IA",
      "groupePrestations",
      "groupeRessources",
      "TARIFS",
      "A_PROPOS",
    ]);
    expect(ONGLETS_MESURES).toHaveLength(ordre.length);
  });

  it("le seuil `nav` existe à 1280 px, `navcta` a disparu", () => {
    const css = sansCommentaires("src/app/globals.css");
    expect(lireSeuil(css, "nav")).toBe(1280);
    expect(css).not.toContain("--breakpoint-navcta:");
  });

  it("🔴 la feuille de l'en-tête bascule barre / menu téléphone à CE seuil, et à lui seul", () => {
    // Feuille compactée : la mise en forme de Prettier ne doit pas faire rougir la garde.
    const css = sansCommentaires("public/refonte/nav-2027.css")
      .replace(/\s+/g, " ")
      .replace(/\s*([{};,])\s*/g, "$1")
      .replace(/:\s+/g, ":")
      .replace(/;\}/g, "}");
    // La barre apparaît à 1024 px (décision du 16/12/2026) : `.nv-nav,.nv-right` en flex, `.nv-mright` masqué.
    expect(css).toMatch(
      /@media \(min-width:1024px\)\{\.nv-nav,\.nv-right\{display:flex\}\.nv-mright\{display:none\}/,
    );
    // Par défaut (téléphone, tablette) : la barre est masquée.
    expect(css).toMatch(/\.nv-nav\{display:none;/);
    expect(css).toMatch(/\.nv-right\{display:none;/);
    // Aucune autre bascule de la barre : hors du seuil 1280 px, aucune requête ne règle l'affichage de
    // `.nv-nav` / `.nv-right` (ni 1366, ni 1440…). Les marges et écarts à 1440 px n'en sont pas.
    const bascules = css
      .split("@media ")
      .slice(1)
      .filter((bloc) => /^\(min-width:1[345]\d\dpx\)/.test(bloc))
      .filter((bloc) => /\.nv-(?:nav|right)\{[^}]*display:/.test(bloc));
    expect(bascules).toEqual([]);
  });

  it("🔴 le seuil `nav` est au-dessus de la rangée mesurée, marges latérales et réserve comprises", () => {
    // 1280 ≥ ROW + 2×hg + RESERVE, avec `hg` lu dans la feuille (bande 1280–1439 px de `.nv-hd`).
    const css = sansCommentaires("public/refonte/nav-2027.css")
      .replace(/\s+/g, " ")
      .replace(/\s*([{};,])\s*/g, "$1")
      .replace(/:\s+/g, ":");
    const hg = Number(
      /@media \(min-width:1280px\)\{\.nv-hd\{--hg:(\d+)px/.exec(css)?.[1] ?? Number.NaN,
    );
    expect(Number.isNaN(hg)).toBe(false);
    const nav = lireSeuil(sansCommentaires("src/app/globals.css"), "nav");
    expect(nav).toBeGreaterThanOrEqual(ROW_NAV + 2 * hg + RESERVE);
  });

  it("🔴 de 1024 à 1279 px la rangée est compacte (séparateur et « Nous écrire » masqués, entrées resserrées)", () => {
    const css = sansCommentaires("public/refonte/nav-2027.css")
      .replace(/\s+/g, " ")
      .replace(/\s*([{};,])\s*/g, "$1")
      .replace(/:\s+/g, ":");
    const bande = css.slice(
      css.indexOf("@media (min-width:1024px)"),
      css.indexOf("@media (min-width:1280px){.nv-hd-row"),
    );
    expect(bande).toMatch(/\.nv-sep,\.nv-txtlink\{display:none;?\}/);
    expect(bande).toMatch(/\.nv-ni\{padding:0 8px/);
    // Le panneau « Ressources » (680 px) est CENTRÉ sous son entrée dans la bande. Calé à droite (`right:-24px`,
    // règle d'origine), il sortait de l'écran par la gauche à 1024 px : 151 px coupés, mesuré le 22/12/2026.
    expect(css).toMatch(
      /@media \(min-width:1024px\) and \(max-width:1279px\)\{\.nv-panel\.nv-small\{left:50%;transform:translateX\(-50%\)/,
    );
    // Retour au plein format dès 1280 px.
    expect(css).toMatch(/\.nv-hd-row\{gap:24px;?\}\.nv-ni\{padding:0 16px/);
  });

  it("🔴 la bascule ne repasse pas sur des variantes Tailwind `xl`/`2xl`/`navcta`", () => {
    const src = sansCommentaires("src/components/nav/v2027/HeaderV2027.tsx");
    for (const interdit of ["xl:flex", "xl:hidden", "xl:block", "2xl:gap", "navcta:"]) {
      expect(src).not.toContain(interdit);
    }
  });
});

describe("bouton « Menu »", () => {
  it("🔴 n'a aucune visibilité propre : le seuil de la feuille décide seul", () => {
    // Le 2026-10-16 : le bouton portait `xl:hidden` (1280) alors que la nav horizontale attendait `nav` (1440).
    // Entre les deux, l'en-tête n'affichait plus que le logo.
    const src = sansCommentaires("src/components/nav/v2027/MobileNav.tsx");
    expect(src).not.toMatch(/\b(?:sm|md|lg|xl|2xl|nav|navair|min-\[[^\]]+\]):hidden\b/);
  });
});
