// SEO 2026-12-02 — les 50 pages croisées /secteurs/<secteur>/<prestation> étaient quasi vides
// (~1 400 caractères) : 301 vers le pilier /secteurs/<secteur>, hors sitemap, hors maillage.
import { describe, expect, it } from "vitest";
import { getPathMatch } from "next/dist/shared/lib/router/utils/path-match";
import nextConfig from "../../../next.config";
import sitemap from "../../../src/app/sitemap";
import { SERVICE_DEFS } from "../../../src/content/knowledge/services";
import { CLIENT_SECTORS } from "../../../src/content/sectors";

type Regle = {
  source: string;
  destination: string;
  permanent?: boolean;
  statusCode?: number;
  has?: unknown[];
};
const PRESTATIONS = SERVICE_DEFS.map((s) => s.slug);
const SECTEURS_TESTES = ["sante_medecine", "industrie_logistique"];

const gagnante = async (chemin: string) => {
  const r = (await nextConfig.redirects!()) as Regle[];
  for (const x of r) {
    if (x.has) continue;
    const m = getPathMatch(x.source, { strict: true })(chemin);
    if (m === false) continue;
    // Substitue les paramètres comme le fait Next à la requête.
    const destination = x.destination.replace(/:(\w+)/g, (_t, n: string) =>
      String(m[n] ?? `:${n}`),
    );
    return { ...x, destination };
  }
  return undefined;
};

describe("croisées secteur × prestation → 301 vers le pilier", () => {
  for (const secteur of SECTEURS_TESTES) {
    for (const prestation of PRESTATIONS) {
      it(`/fr/secteurs/${secteur}/${prestation} → 301 /fr/secteurs/${secteur}`, async () => {
        const g = await gagnante(`/fr/secteurs/${secteur}/${prestation}`);
        expect(g?.statusCode).toBe(301);
        expect(g?.permanent).toBeUndefined();
        expect(g?.destination).toBe(`/fr/secteurs/${secteur}`);
      });
    }
  }

  it("/en/ et sans langue vont droit au pilier FR (un seul saut)", async () => {
    const en = await gagnante("/en/secteurs/sante_medecine/audit");
    expect(en?.destination).toBe("/fr/secteurs/sante_medecine");
    const nu = await gagnante("/secteurs/sante_medecine/audit");
    expect(nu?.destination).toBe("/fr/secteurs/sante_medecine");
  });

  it("les 10 secteurs × 5 prestations sont tous redirigés", async () => {
    for (const s of CLIENT_SECTORS)
      for (const p of PRESTATIONS)
        expect((await gagnante(`/fr/secteurs/${s.slug}/${p}`))?.destination).toBe(
          `/fr/secteurs/${s.slug}`,
        );
  });

  it("le pilier, l'index et les autres pages ne sont pas redirigés", async () => {
    expect(await gagnante("/fr/secteurs")).toBeUndefined();
    expect(await gagnante("/fr/secteurs/sante_medecine")).toBeUndefined();
    expect(await gagnante("/fr/secteurs/inconnu/audit")).toBeUndefined();
    expect(await gagnante("/fr/secteurs/sante_medecine/xyz")).toBeUndefined();
    expect(await gagnante("/fr/implementation/par-fonction/ressources-humaines")).toBeUndefined();
  });
});

describe("sitemap secteurs", () => {
  it("garde l'index et les 10 piliers, sans aucune croisée", async () => {
    const urls = (await sitemap({ id: Promise.resolve("secteurs") })).map((e) => e.url);
    expect(urls.some((u) => u.endsWith("/fr/secteurs"))).toBe(true);
    for (const s of CLIENT_SECTORS)
      expect(urls.some((u) => u.endsWith(`/fr/secteurs/${s.slug}`))).toBe(true);
    expect(urls.filter((u) => /\/secteurs\/[^/]+\/[^/]+$/.test(u))).toEqual([]);
  });
});
