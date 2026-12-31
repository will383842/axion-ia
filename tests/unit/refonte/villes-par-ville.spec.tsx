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

import {
  calculerVoisines,
  villesIndexables,
  villesVoisines,
} from "@/components/pages-2027/maillage/villes-par-ville";

vi.mock("@/lib/equipe/carte-source", () => ({
  lireCarteCollaborateurs: async () => ({ fiches: [] }),
}));

const ALLUME = { VILLES_PORTE_QUALITE_ACTIVE: "true" };
const FAMILLES_TOUTES = Object.keys(FAMILLES) as FamillePrestation[];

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

describe("pages offre et ville : villes voisines", () => {
  for (const famille of FAMILLES_TOUTES) {
    it(`${famille} : 4 à 6 villes, jamais elle-même, chaque ville (hors siège) reçoit un lien`, () => {
      const liste = villesIndexables();
      expect(liste.map((v) => v.slug).sort()).toEqual(attendues(famille));
      const recues = new Set<string>();
      for (const ville of liste) {
        const slugs = villesVoisines(ville).map((v) => v.slug);
        expect(slugs.length, ville.slug).toBeGreaterThanOrEqual(4);
        expect(slugs.length, ville.slug).toBeLessThanOrEqual(6);
        expect(new Set(slugs).size, ville.slug).toBe(slugs.length);
        expect(slugs, ville.slug).not.toContain(ville.slug);
        expect(slugs, ville.slug).not.toContain(VILLE_DU_SIEGE);
        for (const s of slugs) expect(attendues(famille), s).toContain(s);
        slugs.forEach((s) => recues.add(s));
      }
      expect([...recues].sort()).toEqual(attendues(famille).filter((s) => s !== VILLE_DU_SIEGE));
    });
  }

  it("résultat stable, quel que soit l'ordre d'entrée", () => {
    const liste = villesIndexables();
    const lire = (l: typeof liste) =>
      [...calculerVoisines(l)].map(([k, v]) => `${k}:${v.map((x) => x.slug).join(",")}`).sort();
    expect(lire([...liste].reverse())).toEqual(lire(liste));
  });

  it("une ville hors liste reçoit aussi des voisines indexables", () => {
    const autre = VILLES.find(
      (v) => v.region === "bretagne" && !villeIndexableParPorte(v.slug, ALLUME),
    )!;
    expect(villesVoisines(autre).length).toBeGreaterThanOrEqual(4);
  });

  it("la page rendue porte ces liens", async () => {
    const { CorpsPrestationVille2027 } =
      await import("@/components/prestation-ville-2027/CorpsPrestationVille");
    for (const famille of FAMILLES_TOUTES) {
      const lyon = getVille("lyon")!;
      const html = renderToStaticMarkup(
        <CorpsPrestationVille2027 ville={lyon} famille={famille} />,
      );
      const chemin = FAMILLES[famille].cheminVille;
      const hrefs = new Set(liensVilles(html, chemin).map((l) => l.href));
      for (const v of villesVoisines(lyon))
        expect(hrefs, v.slug).toContain(`/fr${chemin}/${v.slug}`);
      expect(hrefs, famille).not.toContain(`/fr${chemin}/lyon`);
    }
  });
});

describe("/fr/diagnostic et /fr/prix-audit-ia : liens depuis des pages fortes", () => {
  it("audit, niveaux d'audit, tarifs et plan du site", async () => {
    const { CorpsAuditHub2027 } = await import("@/app/[locale]/audit/_v2027/Corps");
    const { CorpsAuditNiveau2027 } = await import("@/app/[locale]/audit/_v2027/CorpsNiveau");
    const { CorpsTarifs2027 } = await import("@/app/[locale]/tarifs/_v2027/Corps");
    const { CorpsPlan2027 } = await import("@/app/[locale]/plan-du-site/_v2027/Corps");
    const hub = renderToStaticMarkup(await CorpsAuditHub2027());
    const plan = renderToStaticMarkup(<CorpsPlan2027 />);
    const tarifs = renderToStaticMarkup(await CorpsTarifs2027());
    const lie = (html: string, href: string) => expect(html).toContain(`href="${href}"`);
    for (const page of [hub, plan]) {
      lie(page, "/fr/diagnostic");
      lie(page, "/fr/prix-audit-ia");
    }
    lie(tarifs, "/fr/prix-audit-ia");
    for (const cle of ["cible", "strategique-pme"] as const)
      lie(renderToStaticMarkup(<CorpsAuditNiveau2027 cle={cle} />), "/fr/diagnostic");
  }, 60_000);
});
