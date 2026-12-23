/**
 * Décision de Will (21/12) : les pages de Roanne et de Montrouge ne sont pas gardées. 301 vers la
 * ville la plus proche (Lyon, Paris), en UN saut, et plus aucun lien interne ni entrée de plan.
 */
import { getPathMatch } from "next/dist/shared/lib/router/utils/path-match";
import { describe, expect, it } from "vitest";

import { getVillesCitablesMaillage, getVilleCore, VILLES_CORE } from "@/content/villes/core";
import { getVille, VILLES } from "@/content/villes";
import { VILLES_RETIREES } from "@/content/villes/villes-retirees";
import { mapEnToFr } from "../../../src/lib/i18n/en-to-fr-redirect";
import nextConfig from "../../../next.config";

type Regle = {
  source: string;
  destination: string;
  statusCode?: number;
  permanent?: boolean;
  has?: unknown[];
};
const regles = async (): Promise<Regle[]> => (await nextConfig.redirects!()) as Regle[];

/** Comme Next : la première règle qui correspond, paramètres reportés dans la destination. */
function suivre(r: Regle[], chemin: string): { vers: string; regle: Regle } | null {
  for (const x of r) {
    if (x.has) continue;
    const m = getPathMatch(x.source, { removeUnnamedParams: true, strict: true })(chemin);
    if (m === false) continue;
    const vers = x.destination.replace(/:(\w+)/g, (_t, n) =>
      String((m as Record<string, string>)[n]),
    );
    return { vers, regle: x };
  }
  return null;
}

const CAS = [
  ["auvergne-rhone-alpes", "roanne", "lyon"],
  ["ile-de-france", "montrouge", "paris"],
] as const;

function adresses(region: string, v: string, c: string): Array<[string, string]> {
  const hub = `/implantations/${region}/${v}`;
  const fr: Array<[string, string]> = [
    [hub, `/fr/implantations/${region}/${c}`],
    [`/audit/par-ville/${v}`, `/fr/audit/par-ville/${c}`],
    [`/implementation/par-ville/${v}`, `/fr/implementation/par-ville/${c}`],
    [`/un-a-un/par-ville/${v}`, `/fr/un-a-un/par-ville/${c}`],
    [`/sites-web-augmentes/par-ville/${v}`, `/fr/sites-web-augmentes/par-ville/${c}`],
    [`/formations/par-ville/${v}`, `/fr/formations/par-ville/${c}`],
    [`/interventions/par-ville/${v}`, `/fr/formations/par-ville/${c}`],
    [`${hub}/audits`, `/fr/audit/par-ville/${c}`],
    [`${hub}/interventions`, `/fr/formations/par-ville/${c}`],
    [`${hub}/implementations`, `/fr/implementation/par-ville/${c}`],
    [`${hub}/un-a-un`, `/fr/un-a-un/par-ville/${c}`],
    [`${hub}/sites-web-ia`, `/fr/sites-web-augmentes/par-ville/${c}`],
  ];
  const tous: Array<[string, string]> = [];
  for (const [source, cible] of fr) {
    tous.push([`/fr${source}`, cible], [`/en${source}`, cible], [source, cible]);
  }
  const locations = `/en/locations/${region}/${v}`;
  tous.push(
    [locations, `/fr/implantations/${region}/${c}`],
    [`${locations}/audits`, `/fr/audit/par-ville/${c}`],
    [`${locations}/interventions`, `/fr/formations/par-ville/${c}`],
    [`${locations}/implementations`, `/fr/implementation/par-ville/${c}`],
    [`${locations}/un-a-un`, `/fr/un-a-un/par-ville/${c}`],
    [`${locations}/sites-web-ia`, `/fr/sites-web-augmentes/par-ville/${c}`],
    [`/en/audit/by-city/${v}`, `/fr/audit/par-ville/${c}`],
    [`/en/one-to-one/by-city/${v}`, `/fr/un-a-un/par-ville/${c}`],
    [`/en/formations/by-city/${v}`, `/fr/formations/par-ville/${c}`],
    [`/en/implementation/by-city/${v}`, `/fr/implementation/par-ville/${c}`],
    [`/en/interventions/by-city/${v}`, `/fr/formations/par-ville/${c}`],
  );
  // Segment anglais `locations` sous `/fr` ou sans langue : mêmes adresses, même saut unique.
  for (const [source, cible] of [...tous]) {
    if (!source.startsWith("/en/locations/")) continue;
    tous.push([source.replace(/^\/en/, "/fr"), cible], [source.replace(/^\/en/, ""), cible]);
  }
  return tous;
}

describe("Roanne et Montrouge retirées", () => {
  it.each(CAS)(
    "%s/%s : chaque adresse va en 301 et en un seul saut vers %s",
    async (region, v, c) => {
      const r = await regles();
      const fautes: string[] = [];
      for (const [source, cible] of adresses(region, v, c)) {
        const s = suivre(r, source);
        if (s?.vers !== cible || s.regle.statusCode !== 301) {
          fautes.push(`${source} → ${s?.vers ?? "rien"} (${s?.regle.statusCode ?? "?"})`);
          continue;
        }
        // Un seul saut, aucune boucle : la cible n'est plus redirigée.
        const encore = suivre(r, mapEnToFr(cible));
        if (encore) fautes.push(`${source} → ${cible} → ${encore.vers}`);
      }
      expect(fautes).toEqual([]);
    },
  );

  it("les règles de ces villes précèdent les règles génériques :ville", async () => {
    const r = await regles();
    const derniere = r.reduce(
      (n, x, i) => (/\/(roanne|montrouge)(\/|$)/.test(x.source) ? i : n),
      -1,
    );
    // Les règles d'images de partage (`…/:ville/opengraph-image`) ne recouvrent aucune de ces adresses.
    const generique = r.findIndex(
      (x) => x.source.includes(":ville") && !x.source.includes("-image"),
    );
    expect(derniere).toBeGreaterThan(-1);
    expect(derniere).toBeLessThan(generique);
  });

  it("une autre ville garde ses règles", async () => {
    const r = await regles();
    expect(suivre(r, "/fr/interventions/par-ville/annecy")?.vers).toBe(
      "/fr/formations/par-ville/annecy",
    );
    expect(suivre(r, "/fr/audit/par-ville/lyon")).toBeNull();
  });

  it("plus aucune liste de villes ne les contient : ni plan du site, ni lien interne", () => {
    expect([...VILLES_RETIREES.keys()].sort()).toEqual(["montrouge", "roanne"]);
    for (const [slug, { region, cible }] of VILLES_RETIREES) {
      expect(getVilleCore(slug)).toBeUndefined();
      expect(getVille(slug)).toBeUndefined();
      expect(VILLES_CORE.some((v) => v.slug === slug)).toBe(false);
      expect(VILLES.some((v) => v.slug === slug)).toBe(false);
      expect(getVillesCitablesMaillage().some((v) => v.slug === slug)).toBe(false);
      expect(getVilleCore(cible)?.region).toBe(region);
    }
  });
});
