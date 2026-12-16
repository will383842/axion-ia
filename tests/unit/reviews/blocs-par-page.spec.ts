// Lot L3 — où les blocs sont posés (et où ils ne le sont JAMAIS). Lecture du code source.
import { execSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const P = "src/app/[locale]";
const AVEC_BLOC = [
  `${P}/page.tsx`,
  `${P}/journee-ia/page.tsx`,
  `${P}/un-a-un/page.tsx`,
  `${P}/implementation/page.tsx`,
  `${P}/formations/page.tsx`,
  "src/components/formations/FormationDetailPage.tsx",
  `${P}/formations/entreprise/page.tsx`,
  `${P}/audit/page.tsx`,
  `${P}/prix-audit-ia/page.tsx`,
  `${P}/sites-web-augmentes/page.tsx`,
  `${P}/secteurs/[secteur]/page.tsx`,
  `${P}/implantations/[region]/[ville]/page.tsx`,
  `${P}/appel/page.tsx`,
  `${P}/a-propos/page.tsx`,
  `${P}/tarifs/page.tsx`,
  `${P}/cas-concrets/page.tsx`,
];
const SANS_BLOC = [
  `${P}/mentions-legales`,
  `${P}/conditions-generales`,
  `${P}/politique-confidentialite`,
  `${P}/cookies`,
  `${P}/blog`,
  `${P}/portail`,
  `${P}/apporteur-affaires`,
  `${P}/devenir-commercial-ia`,
  `${P}/carrieres`,
];

describe("blocs d'avis par page", () => {
  it.each(AVEC_BLOC)("%s porte un BlocAvis", (f) => {
    expect(readFileSync(f, "utf8")).toMatch(/<BlocAvis\b/);
  });
  it.each(SANS_BLOC)("%s n'en porte aucun", (d) => {
    if (!existsSync(d)) return;
    // `\bBlocAvis\b` : le bloc d'avis CLIENTS seulement. `BlocAvisCollaborateurs` (L7) est voulu sur
    // les pages apporteurs et carrières ; il a son propre test (avis-collaborateurs-bloc.spec.tsx).
    const trouve = execSync(`grep -rlE "\\bBlocAvis\\b" "${d}" || true`, {
      encoding: "utf8",
    }).trim();
    expect(trouve).toBe("");
  });
  it("le bloc est un composant serveur : aucun JS client", () => {
    const src = readFileSync("src/components/reviews/BlocAvis.tsx", "utf8");
    expect(src).not.toMatch(/["']use client["']/);
    expect(src).not.toMatch(/JsonLd|application\/ld\+json/);
  });
  it("l'ancienne section n'est plus qu'un réexport vers le bloc", () => {
    const src = readFileSync("src/components/reviews/ServiceReviewsSection.tsx", "utf8");
    expect(src).toContain("BlocAvis");
    expect(src).not.toContain("StarRating");
  });
});
