/** Les huit étapes d'ouverture, toutes pages de droit relues : aucun lien mort, aucune page orpheline. */
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { PageApporteurs } from "../../gabarits/Page";
import { PAGES_OUVERTES } from "../../interrupteurs";
import { liensCommission, liensComprendre } from "../../liens-entree";
import { etatReel, lireContenu, pagesOuvertes } from "../../publication";
import { entreeParSlug } from "../../registre";
import { VAGUES_PAGES } from "../config";

const LIEN = /href="\/fr\/devenir-commercial-ia\/guide\/([a-z0-9-]+)"/g;

describe("simulation des ouvertures", () => {
  it.each(Array.from({ length: VAGUES_PAGES.length + 1 }, (_, i) => i))(
    "étape %i : aucun lien vers une page fermée, aucune page sans lien entrant",
    async (etape) => {
      const ajoutees = VAGUES_PAGES.slice(0, etape).flatMap((v) => v.slugs);
      const slugs = [...PAGES_OUVERTES, ...ajoutees];
      const etat = {
        ...etatReel(),
        ouvertes: slugs,
        droitVerifie: slugs
          .filter((s) => entreeParSlug(s)!.droit)
          .map((slug) => ({ slug, date: "2027-01-01", relecteurs: ["a", "b"] as const })),
        lire: async (s: string) => ({ ...(await lireContenu(s))!, publieLe: "2027-01-01" }),
      };
      const ouvertes = await pagesOuvertes(etat);
      expect(ouvertes).toHaveLength(slugs.length);
      const cibles = ouvertes.map((p) => ({ slug: p.entree.slug, nom: p.page.fil }));
      const entrants = new Set(
        [...liensCommission(), ...liensComprendre()].map((l) => l.href.split("/").pop()!),
      );
      for (const { entree, page } of ouvertes) {
        const html = renderToStaticMarkup(await PageApporteurs({ page, entree, ouvertes: cibles }));
        for (const [, cible] of html.matchAll(LIEN)) {
          expect(slugs, `${entree.slug} lie ${cible}`).toContain(cible);
          if (cible !== entree.slug) entrants.add(cible!);
        }
      }
      expect(slugs.filter((s) => !entrants.has(s))).toEqual([]);
    },
    60_000,
  );
});
