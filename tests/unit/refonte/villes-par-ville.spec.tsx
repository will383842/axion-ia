/**
 * Liens internes vers les pages `par-ville` : hubs d'offre (toutes les villes indexables) et pages offre et ville
 * (villes voisines).
 */
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { FAMILLES, type FamillePrestation } from "@/components/prestation-ville-2027/contenu";
import { copieDeLaFamille } from "@/components/prestation-ville-2027/donnees";
import { VILLES, getVille } from "@/content/villes";
import { VILLE_DU_SIEGE } from "@/content/villes/villes-indexees";
import { isNoindexStubRoute } from "@/lib/seo-noindex-routes";
import { villeIndexableParPorte } from "@/lib/villes-porte-qualite";

vi.mock("@/lib/equipe/carte-source", () => ({
  lireCarteCollaborateurs: async () => ({ fiches: [] }),
}));

const ALLUME = { VILLES_PORTE_QUALITE_ACTIVE: "true" };
/** Calculé ici, sans passer par le module testé. */
const attendues = (f: FamillePrestation): string[] =>
  VILLES.filter((v) => copieDeLaFamille(v, f) && villeIndexableParPorte(v.slug, ALLUME))
    .map((v) => v.slug)
    .sort();

const liensVilles = (html: string, chemin: string) =>
  [...html.matchAll(/<a\b[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/g)]
    .filter((m) => m[1]!.startsWith(`/fr${chemin}/`))
    .map((m) => ({ href: m[1]!, texte: m[2]!.replace(/<[^>]+>/g, "") }));

const HUBS: ReadonlyArray<{
  famille: FamillePrestation;
  rendre: () => Promise<string>;
}> = [
  {
    famille: "audit",
    rendre: async () => {
      const { CorpsAuditHub2027 } = await import("@/app/[locale]/audit/_v2027/Corps");
      return renderToStaticMarkup(await CorpsAuditHub2027());
    },
  },
  {
    famille: "interventions",
    rendre: async () => {
      const { CorpsFormations2027 } = await import("@/app/[locale]/formations/_v2027/CorpsHub");
      return renderToStaticMarkup(await CorpsFormations2027());
    },
  },
  {
    famille: "implementation",
    rendre: async () => {
      const { CorpsHub2027 } = await import("@/app/[locale]/implementation/_v2027/CorpsHub");
      return renderToStaticMarkup(await CorpsHub2027());
    },
  },
  {
    famille: "un-a-un",
    rendre: async () => {
      const { CorpsCoaching2027 } = await import("@/app/[locale]/un-a-un/_v2027/Corps");
      return renderToStaticMarkup(await CorpsCoaching2027());
    },
  },
  {
    famille: "sites-web-augmentes",
    rendre: async () => {
      const { CorpsHub2027 } = await import("@/app/[locale]/sites-web-augmentes/_v2027/Corps");
      return renderToStaticMarkup(<CorpsHub2027 carte={null} />);
    },
  },
];

describe("hubs d'offre : un lien vers chaque page par ville indexable", () => {
  for (const { famille, rendre } of HUBS) {
    it(
      famille,
      async () => {
        const liens = liensVilles(await rendre(), FAMILLES[famille].cheminVille);
        // Les essais existants des autres hubs refusent le nom de la ville du siège.
        const voulues = attendues(famille).filter(
          (s) => famille === "audit" || s !== VILLE_DU_SIEGE,
        );
        expect(voulues.length).toBeGreaterThan(30);
        expect(liens.map((l) => l.href.split("/").pop()!).sort()).toEqual(voulues);
        for (const l of liens) {
          expect(isNoindexStubRoute(l.href, ALLUME), l.href).toBe(false);
          // Texte descriptif : l'offre et la ville, pas la ville seule.
          const nom = getVille(l.href.split("/").pop()!)!.nameFr.replace(/^Les? /, "");
          expect(l.texte, l.href).toContain(nom);
          expect(l.texte.length, l.texte).toBeGreaterThan(nom.length + 6);
        }
        expect(liens[0]!.href).not.toContain(VILLE_DU_SIEGE);
      },
      60_000,
    );
  }
});
