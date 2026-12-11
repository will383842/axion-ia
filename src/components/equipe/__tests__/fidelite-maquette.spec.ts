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
  // Base typographique : 17 px sous 768 px, 18 px au-delà, interligne 1,6.
  [".fv4{font-size:1.0625rem;line-height:1.6}", "corps de la page"],
  ["@media(min-width:768px){.fv4{font-size:1.125rem}}", "corps dès 768 px"],
  // Héros.
  [
    ".fv4 .hero h1{font-size:clamp(3.5rem,2rem + 7vw,8rem);font-weight:800;line-height:.9;letter-spacing:-.045em",
    "h1",
  ],
  [
    ".fv4 .acc{margin-top:20px;max-width:26ch;font-size:clamp(1.25rem,1rem + .9vw,1.75rem);font-weight:700;line-height:1.25;color:var(--s);text-wrap:balance}",
    "accroche",
  ],
  [
    ".fv4 .arche{position:relative;z-index:1;height:208px;background:var(--s);border-radius:999px 999px 32px 32px;box-shadow:var(--sh)}",
    "arche",
  ],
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
    "@media(max-width:599px){.fv4 .hero .actions{position:fixed;left:0;right:0;bottom:0;z-index:50;display:grid;grid-template-columns:auto minmax(0,1fr);gap:8px;",
    "barre fixe du téléphone",
  ],
  [".fv4 .arche{height:146px}", "arche du téléphone"],
  // Boutons, pilules, cartes.
  [
    "min-height:56px;padding:10px 22px;border-radius:999px;font-weight:700;font-size:1rem",
    "boutons",
  ],
  [".fv4 .nums dt{font-size:.9375rem;font-weight:700;line-height:1.3;max-width:26ch}", "repères"],
  [".fv4 .nums li{padding:36px 28px;min-height:280px}", "repères : hauteur des cartes"],
  [".fv4 .k dt{font-size:.8125rem;font-weight:700}", "tuiles « en bref »"],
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

  it("aucune taille de texte repliée sur 1 rem : chaque taille est celle de la maquette", () => {
    expect(CSS).not.toContain("--fs-small");
  });

  it("la section « services » garde ses deux classes (vif + v2) : jamais « vifv2 »", () => {
    expect(CSS).toContain(".fv4 .vif.v2");
  });
});

describe("palettes : couleur d'appoint des maquettes", () => {
  it("elle : prune et or ; lui : vert et anis, sur le socle mocha / ivoire / sable", () => {
    expect(PALETTES_FICHE.collaboratrice.accent).toBe("#8c1d5e");
    expect(PALETTES_FICHE.collaboratrice["anneau-sur-fort"]).toBe("#f2c867");
    expect(PALETTES_FICHE.collaborateur.accent).toBe("#1c5b38");
    expect(PALETTES_FICHE.collaborateur["anneau-sur-fort"]).toBe("#d6df7a");
    for (const p of Object.values(PALETTES_FICHE)) {
      expect(p["fond-fort"]).toBe("#2a2520");
      expect(p["fond-clair"]).toBe("#faf8f3");
      expect(p["fond-alterne"]).toBe("#f0e9da");
    }
  });
});
