/**
 * Fidélité aux maquettes validées de la page d'un collaborateur (05/12/2026, « elle » : prune et or ;
 * « lui » : vert et anis). Les maquettes ne sont pas dans le dépôt : chaque ligne ci-dessous reprend une valeur
 * relevée dans leur feuille (même sélecteur, même déclaration). Si une retouche de la feuille s'éloigne d'une
 * maquette, ce test le dit ; une décision de Will sur les maquettes se reporte ici et dans la feuille.
 */
import { describe, expect, it } from "vitest";
import { CSS_FICHE_V4 } from "../fiche-v4-css";
import { CSS_FICHE_V4_AJOUTS } from "../fiche-v4-ajouts-css";
import { PALETTES_FICHE } from "@/lib/equipe/palette";

const CSS = CSS_FICHE_V4 + CSS_FICHE_V4_AJOUTS;

/** Déclarations relevées dans la feuille des maquettes (sélecteur préfixé `.fv4`). */
const VALEURS: ReadonlyArray<[string, string]> = [
  // Base typographique (décision de Will du 08/12/2026 : texte courant 18 à 20 px) : 18 px, 20 px dès 768 px, interligne 1,6.
  [".fv4{font-size:1.125rem;line-height:1.6}", "corps de la page"],
  ["@media(min-width:768px){.fv4{font-size:1.25rem}}", "corps dès 768 px"],
  // Héros.
  [
    ".fv4 .hero h1{font-size:clamp(3.5rem,2rem + 7vw,8rem);font-weight:800;line-height:.9;letter-spacing:-.045em",
    "h1",
  ],
  [
    ".fv4 .acc{margin-top:20px;max-width:26ch;font-size:clamp(1.25rem,1rem + .9vw,1.75rem);font-weight:700;line-height:1.25;color:var(--s);text-wrap:balance}",
    "accroche",
  ],
  [".fv4 .arche{position:relative;z-index:1;height:208px;background:var(--s);", "arche"],
  ["@media(min-width:600px){.fv4 .arche{height:auto;aspect-ratio:9/10}", "arche dès 600 px"],
  [".fv4 .stamp{position:absolute;z-index:4;right:2px;top:96px;width:78px;height:auto}", "tampon"],
  [
    "@media(min-width:1180px){.fv4 .stamp{left:-34px;right:auto;top:26px;bottom:auto;width:104px}",
    "tampon dès 1180 px",
  ],
  [
    ".fv4 .t2 b{font-size:clamp(3.5rem,6vw,5.5rem);font-weight:800;line-height:.85;letter-spacing:-.05em}",
    "chiffre « ans de métier »",
  ],
  [".fv4 .t1 svg{flex:1 1 0;min-height:0;width:100%;height:0}", "carte du département"],
  [".fv4 .ras{display:flex;gap:10px;margin-top:20px;font-size:.9375rem}", "note sous les boutons"],
  [
    "@media(max-width:599px){.fv4 .hero .actions{position:fixed;left:0;right:0;bottom:0;z-index:50;display:grid;grid-template-columns:minmax(0,1fr);gap:8px;",
    "barre fixe du téléphone",
  ],
  [
    ".fv4 .arche.plein{height:auto;aspect-ratio:4/5;width:min(100%,240px)",
    "arche du téléphone (4:5)",
  ],
  // Boutons, pilules, cartes.
  ["min-height:56px;padding:10px 22px;", "boutons"],
  [".fv4 .nums dt,.fv4 .nums .nl", "repères : libellés (15 px au moins)"],
  [".fv4 .nums>div{padding:36px 28px;min-height:280px}", "repères : hauteur des cartes"],
  [
    ".fv4 .nums2 .n1{grid-column:auto}",
    "repères : deux cartes, la première ne prend plus toute la ligne",
  ],
  [".fv4 .k dt{font-size:.9375rem;font-weight:700}", "tuiles « en bref »"],
  [".fv4 .cz .mp2{position:relative;width:84%;margin:13% auto 0}", "carte de la zone"],
  [
    ".fv4 .pm .d{width:11px;height:11px;padding:0;translate:-50% -50%;background:var(--t)",
    "points de la zone",
  ],
  [".fv4 .fil-h,.fv4 .fil-v{display:none}", "fil pointillé de la mise en relation"],
  [".fv4 .enc{--bgc:var(--n);padding:30px 26px;color:var(--i)", "encart citation de l'appel final"],
  [
    ".fv4 .pf ul{display:flex;flex-wrap:wrap;gap:4px 28px;margin-top:34px;padding-top:18px;border-top:2px dashed var(--s)",
    "liens du bandeau de fin",
  ],
];

describe("feuille de la fiche : valeurs des maquettes", () => {
  it.each(VALEURS)("%s (%s)", (extrait) => {
    expect(CSS).toContain(extrait);
  });

  it("petits textes de la page des collaborateurs : jamais moins de 15 px (décision de Will, 08/12/2026)", () => {
    for (const m of CSS_FICHE_V4_AJOUTS.matchAll(/font-size:([\d.]+)(rem|px)/g)) {
      const px = Number(m[1]) * (m[2] === "rem" ? 16 : 1);
      // Le tampon rond (SVG) est un dessin, pas un texte courant.
      if (m[0] === "font-size:9.6px") continue;
      expect(px, m[0]).toBeGreaterThanOrEqual(15);
    }
  });

  it("feuille partagée avec la page de Williams : identique à main (photo du héros en 4/5)", () => {
    expect(CSS_FICHE_V4).toContain(".fv4 .arche.plein{aspect-ratio:4/5;height:auto}");
    expect(CSS_FICHE_V4).not.toContain(".fv4{font-size:1.0625rem");
  });

  it("fiche mobile : arche 4:5, un seul bouton dans la barre, espace réservé", () => {
    const A = CSS_FICHE_V4_AJOUTS;
    expect(A).not.toMatch(/\.arche(\.plein)?\{[^}]*height:146px/);
    // Découpe par blocs @media : la taille 15 px est hors du bloc < 600 px, la surcharge 1 rem est dedans.
    const blocs: { cond: string; corps: string }[] = [];
    let hors = "";
    for (let i = 0; i < A.length;) {
      if (A.startsWith("@media", i)) {
        const ouv = A.indexOf("{", i);
        let prof = 1;
        let j = ouv + 1;
        while (prof > 0 && j < A.length) {
          if (A[j] === "{") prof++;
          else if (A[j] === "}") prof--;
          j++;
        }
        blocs.push({ cond: A.slice(i + 6, ouv).trim(), corps: A.slice(ouv + 1, j - 1) });
        i = j;
      } else {
        hors += A[i++];
      }
    }
    const tel = blocs.filter((b) => b.cond === "(max-width:599px)");
    expect(hors).toMatch(/\.fv4 \.nav a,[^{]*\.fv4 \.pos footer\{font-size:\.9375rem\}/);
    expect(
      blocs.some(
        (b) =>
          b.corps.includes(".fv4 .pos footer{font-size:.9375rem}") &&
          b.cond === "(max-width:599px)",
      ),
    ).toBe(false);
    expect(
      tel.some((b) => /\.fv4 \.nav a,[^{]*\.fv4 \.pos footer\{font-size:1rem\}/.test(b.corps)),
    ).toBe(true);
    // Réponse du héros : texte entier sur téléphone (pas de coupe à 4 lignes).
    expect(A).not.toContain("-webkit-line-clamp");
    expect(A).not.toContain("-webkit-box");
    expect(A).toContain(".fv4 .rep{margin-top:6px;font-size:1rem;line-height:1.45}");
    // Téléphone couché : la barre est statique, plus de réserve en bas.
    expect(A).toContain(
      "@media(max-width:599px) and (max-height:500px){.fv4 .hero .actions{position:static;margin-top:20px}.fv4{padding-bottom:0}}",
    );
    expect(A).toContain(
      "@media(min-width:600px){.fv4 .arche.plein{height:auto;aspect-ratio:9/10}.fv4 .arche.plein img{object-position:50% 0}}",
    );
    expect(A).toContain("@media(max-width:599px){.fv4 .arche.plein{height:auto;aspect-ratio:4/5;");
    expect(A).toContain("grid-template-columns:minmax(0,1fr);gap:8px;");
    expect(A).toContain(".fv4 .hero .b2{display:none}");
    expect(A).toContain("padding-bottom:calc(88px + env(safe-area-inset-bottom))");
    expect(CSS_FICHE_V4).toContain(".fv4 .arche.plein img{object-position:50% 12%}");
    expect(CSS_FICHE_V4).not.toContain("--py");
  });

  it("repères à deux cartes : la règle vise la carte (dl > div), plus aucun li", () => {
    expect(CSS_FICHE_V4_AJOUTS).not.toContain(".nums2 li");
    // Sous 1024 px la base pose `.n1{grid-column:1/-1}` : la règle à deux cartes doit la défaire.
    expect(CSS_FICHE_V4).toContain(".fv4 .n1{grid-column:1/-1;");
    expect(CSS_FICHE_V4_AJOUTS).toContain(".fv4 .nums2 .n1{grid-column:auto}");
  });

  it("la section « services » garde ses deux classes (vif + v2) : jamais « vifv2 »", () => {
    expect(CSS).toContain(".fv4 .vif.v2");
  });
});

describe("palettes : couleur d'appoint des maquettes", () => {
  it("deux palettes distinctes sur le même socle mocha / ivoire / sable", () => {
    const elle = PALETTES_FICHE.collaboratrice;
    const lui = PALETTES_FICHE.collaborateur;
    expect(elle.accent).not.toBe(lui.accent);
    expect(elle["anneau-sur-fort"]).not.toBe(lui["anneau-sur-fort"]);
    for (const jeton of ["fond-fort", "fond-clair", "fond-alterne", "texte"] as const) {
      expect(elle[jeton]).toBe(lui[jeton]);
    }
  });
});
