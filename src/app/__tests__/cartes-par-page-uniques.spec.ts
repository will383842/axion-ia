// @vitest-environment node
/**
 * Une page, une carte de partage : aucune page du plan de site statique (`pages.xml`) ne retombe sur
 * la carte « marque » de l'accueil (repli), et deux pages de premier niveau ne portent jamais le même
 * titre de carte (charte § 10 : « même page, même image ; pages voisines, images différentes »).
 *
 * Constat du 22/12/2026 : `/fr/a-propos`, `/fr/devenir-commercial-ia` et `/fr/contact` servaient la
 * carte de l'accueil, faute d'entrée dans `carte-par-chemin.ts`.
 */
import { describe, expect, it } from "vitest";

import { EXCLUDED_FROM_INDEX } from "@/app/sitemap";
import { routing } from "@/i18n/routing";
import { SCHEMAS } from "@/lib/images/regles";
import { carteDuChemin, REGLES_PAR_CHEMIN, titreDeCarte } from "@/lib/seo/carte-par-chemin";

const segments = (chemin: string): string[] => chemin.split("/").filter(Boolean);

/** Chemins français du plan de site statique : clés de `routing.pathnames` hors exclusions et gabarits. */
function cheminsDuPlanStatique(): string[] {
  const exclus = new Set<string>(EXCLUDED_FROM_INDEX as readonly string[]);
  const chemins: string[] = [];
  for (const [cle, def] of Object.entries(routing.pathnames)) {
    if (exclus.has(cle) || /\[[^\]]+\]/.test(cle)) continue;
    const fr = typeof def === "string" ? def : ((def as Record<string, string>).fr ?? cle);
    if (!/\[[^\]]+\]/.test(fr)) chemins.push(fr);
  }
  return chemins;
}

const PLAN = cheminsDuPlanStatique();
const PREMIER_NIVEAU = PLAN.filter((c) => segments(c).length === 1);

describe("cartes de partage : une carte propre par page du plan de site statique", () => {
  it("le plan statique contient bien des pages (le test ne tourne pas à vide)", () => {
    expect(PLAN.length).toBeGreaterThan(40);
    expect(PREMIER_NIVEAU.length).toBeGreaterThan(30);
  });

  it("aucune page du plan ne tombe sur le repli « marque » neutre", () => {
    const sansCarte = PLAN.filter((c) => c !== "/" && !carteDuChemin(segments(c)).reconnu);
    expect(sansCarte).toEqual([]);
  });

  it("aucune page autre que l'accueil ne reprend la carte de l'accueil", () => {
    const accueil = titreDeCarte(carteDuChemin([]));
    expect(accueil).toBe("Transformer votre entreprise par l'IA");
    const doublons = PLAN.filter(
      (c) => c !== "/" && titreDeCarte(carteDuChemin(segments(c))) === accueil,
    );
    expect(doublons).toEqual([]);
  });

  it("deux pages de premier niveau n'ont jamais le même titre de carte", () => {
    const parTitre = new Map<string, string[]>();
    for (const chemin of PREMIER_NIVEAU) {
      const titre = titreDeCarte(carteDuChemin(segments(chemin)));
      expect(titre, `${chemin} : titre de carte vide`).not.toBe("");
      parTitre.set(titre, [...(parTitre.get(titre) ?? []), chemin]);
    }
    const partages = [...parTitre.entries()].filter(([, chemins]) => chemins.length > 1);
    expect(partages).toEqual([]);
  });

  it("deux pages de premier niveau n'ont jamais les mêmes rôle, rubrique et motif", () => {
    const parSignature = new Map<string, string[]>();
    for (const chemin of PREMIER_NIVEAU) {
      const c = carteDuChemin(segments(chemin));
      const d = c.donnees as { rubrique?: string; visuel?: { motif?: string } };
      if (!d.visuel?.motif) continue; // carte « ville » : pas de motif choisi à la main
      const signature = `${c.role}|${d.rubrique}|${d.visuel.motif}`;
      parSignature.set(signature, [...(parSignature.get(signature) ?? []), chemin]);
    }
    const partages = [...parSignature.entries()].filter(([, chemins]) => chemins.length > 1);
    expect(partages).toEqual([]);
  });

  it("toute carte de la table passe les règles de contenu de la charte (8 mots, mots interdits)", () => {
    for (const regle of REGLES_PAR_CHEMIN) {
      const c = carteDuChemin(segments(regle.prefixes[0]!));
      const lu = SCHEMAS[c.role].safeParse(c.donnees);
      expect(lu.success, `${regle.prefixes[0]} : ${JSON.stringify(c.donnees)}`).toBe(true);
    }
  });

  it("aucun titre de la table ne dit « Axion-IA » sans « .com »", () => {
    const titres = REGLES_PAR_CHEMIN.map((r) => r.titre ?? "").join("\n");
    expect(titres).not.toMatch(/Axion-IA(?!\.com)/);
  });

  it("les trois pages constatées le 22/12 ont chacune leur carte", () => {
    for (const chemin of ["/a-propos", "/devenir-commercial-ia", "/contact", "/automatisation"]) {
      const c = carteDuChemin(segments(chemin));
      expect(c.reconnu, chemin).toBe(true);
      expect(titreDeCarte(c), chemin).not.toBe("Transformer votre entreprise par l'IA");
    }
  });
});
