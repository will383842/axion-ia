/**
 * Le bouton principal `.btn-p` se définit dans `public/refonte/socle-2027.css` (REFONTE-386), pas feuille par feuille.
 * Les feuilles de page gardent la disposition (largeur, alignement, hauteur en téléphone) ; une règle qui redonne au
 * bouton son habillage (fond, couleur, forme, police, ombre, transition) rougit ici.
 */
import { readdirSync, readFileSync } from "node:fs";
import { join, posix, relative, sep } from "node:path";
import { describe, expect, it } from "vitest";

const RACINE = join(__dirname, "../../..");
const PAGES = join(RACINE, "public/refonte/pages");
const APP = join(RACINE, "src/app");

/** Chemins relatifs en `/` (le test passe aussi sous Windows). */
const fichiers = (dossier: string, suffixe: string): string[] =>
  readdirSync(dossier, { recursive: true, encoding: "utf8" })
    .filter((f) => f.endsWith(suffixe))
    .map((f) => f.split(sep).join(posix.sep))
    .sort();

const HABILLAGE =
  /^(display|background(-color|-image)?|color|padding|border-radius|font|font-size|font-weight|font-family|line-height|box-shadow|gap|text-decoration|transition|transform)$/;

/** Sélecteurs de `css` qui visent `.btn-p` (ou son svg) et en redéfinissent l'habillage. */
function redefinitions(css: string): string[] {
  const trouvees: string[] = [];
  // Seuls les blocs les plus intérieurs portent des déclarations : les `@media` sont traversés d'eux-mêmes.
  for (const [, tete = "", corps = ""] of css
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .matchAll(/([^{};]+)\{([^{}]*)\}/g)) {
    const habille = corps
      .split(";")
      .some((d) => HABILLAGE.test((d.split(":")[0] ?? "").trim().toLowerCase()));
    if (!habille) continue;
    for (const selecteur of tete.split(/,(?![^()]*\))/).map((s) => s.replace(/\s+/g, " ").trim())) {
      if (/\.btn-p(?![\w-])[^ >+~]*( ?>? ?svg[^ ]*)?$/.test(selecteur)) trouvees.push(selecteur);
    }
  }
  return trouvees;
}

/**
 * Ce qui existait hors du socle le 28/12/2026 : nombre de sélecteurs par feuille. Cliquet : ne monte jamais.
 * `guide-ia` et `simulateur` : une règle chacune, l'ombre noire de `.clair` (le socle porte l'ombre encre).
 * Les autres feuilles n'ont pas été reprises par REFONTE-386.
 */
const RESTES: Record<string, number> = {
  "appel.css": 10,
  "cas-usage-hub.css": 6,
  "coaching.css": 9,
  "formations.css": 6,
  "guide-ia.css": 1,
  "implantations.css": 5,
  "journee-ia.css": 7,
  "mise-en-place.css": 7,
  "simulateur.css": 1,
  "sites-web.css": 11,
  "tarifs.css": 4,
};

describe("bouton principal au socle", () => {
  it("le détecteur voit une redéfinition, sous `.p27`, sous un conteneur et dans un `@media`", () => {
    expect(redefinitions(".p27 .btn-p{background:red}")).toEqual([".p27 .btn-p"]);
    expect(
      redefinitions("@media(max-width:1px){.p27 .x .btn-p.clair:hover,.p27 a{color:red}}"),
    ).toEqual([".p27 .x .btn-p.clair:hover"]);
    expect(redefinitions(".p27 .y .btn-p svg{transition:none}")).toEqual([".p27 .y .btn-p svg"]);
    expect(redefinitions(".p27 .nuit .btn-p{width:100%;justify-content:center}")).toEqual([]);
    expect(redefinitions(".p27 .sc-btn-p,.p27 .btn-p-rev{color:red}")).toEqual([]);
  });

  it("aucune feuille de page ne redéfinit le bouton (au-delà des restes connus)", () => {
    const vues: Record<string, number> = {};
    for (const f of fichiers(PAGES, ".css")) {
      // Feuilles des pages apporteurs : autre chantier, hors de ce socle.
      if (f.startsWith("pages-apporteurs")) continue;
      const n = redefinitions(readFileSync(join(PAGES, f), "utf8")).length;
      if (n > 0) vues[f] = n;
    }
    expect(vues).toEqual(RESTES);
  });

  it("le socle porte la base, le svg, le survol, `.clair` et le mouvement réduit", () => {
    const socle = readFileSync(join(RACINE, "public/refonte/socle-2027.css"), "utf8");
    const vus = redefinitions(socle);
    for (const fin of [
      ".btn-p",
      ".btn-p svg",
      ".btn-p:hover",
      ".btn-p:hover svg",
      ".btn-p.clair",
    ]) {
      expect(vus, fin).toContain(`.p27 .sc-pg ${fin}`);
      expect(vus, fin).toContain(`.p27:where([data-page="accueil"]) ${fin}`);
    }
    expect(socle).toMatch(
      /prefers-reduced-motion: reduce\)\s*\{[^{}]*\.btn-p svg\s*\{\s*transition: none;/,
    );
  });

  // Le socle n'habille le bouton que sur les `data-page` qu'il nomme : une page de plus qui chargeait une de ces
  // trois feuilles pour son bouton doit s'ajouter aux sélecteurs `:where([data-page=…])` du socle, puis ici.
  it("les pages qui chargent accueil.css, audit.css ou guide-ia.css sont toutes nommées dans le socle", () => {
    const chargeuses = fichiers(APP, ".tsx").filter((f) => {
      const source = readFileSync(join(APP, f), "utf8");
      return (
        /<FeuillePage2027 cle="(accueil|audit|guide-ia)"/.test(source) ||
        /const FEUILLE = "audit";/.test(source) ||
        (f.startsWith("[locale]/guide-ia/") && source.includes("<FeuillePage2027"))
      );
    });
    expect(chargeuses.map((f) => relative("[locale]", f).split(sep).join("/"))).toEqual([
      "_v2027/Corps.tsx",
      "audit/_v2027/Corps.tsx",
      "audit/_v2027/CorpsNiveau.tsx",
      "audit/demande/_v2027/Corps.tsx",
      "guide-ia/_v2027/Corps.tsx",
      "prix-audit-ia/_v2027/Corps.tsx",
    ]);
    const socle = readFileSync(join(RACINE, "public/refonte/socle-2027.css"), "utf8");
    for (const selecteur of [
      '[data-page="accueil"]',
      '[data-page="guide-ia"]',
      '[data-page^="audit"]',
      '[data-page="prix-audit-ia"]',
    ]) {
      expect(socle).toContain(`.p27:where(${selecteur}) .btn-p {`.slice(0, -2));
    }
  });
});
