// @vitest-environment node
/** Ce que le site sert d'après la base : base factice. */
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  lignes: [] as Array<{ key: string; value: unknown }>,
  panne: false,
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    setting: {
      findMany: async () => {
        if (h.panne) throw new Error("base en panne");
        return h.lignes;
      },
    },
  },
}));
// Une page de droit redevient « non relue » : la règle reste éprouvée quand toutes le sont pour de vrai.
vi.mock("../../interrupteurs", async (original) => {
  const m = await original<typeof import("../../interrupteurs")>();
  return {
    ...m,
    DROIT_VERIFIE: m.DROIT_VERIFIE.filter((r) => r.slug !== "vdi-ou-apporteur-d-affaires"),
  };
});
// Aucune page n'est interdite aujourd'hui : on en interdit une ici pour que la règle reste éprouvée.
vi.mock("../config", async (original) => {
  const m = await original<typeof import("../config")>();
  const interdite = "primes-et-challenges-apporteur-d-affaires";
  return {
    ...m,
    JAMAIS_OUVERTES: [interdite],
    VAGUES_PAGES: m.VAGUES_PAGES.map((v) => ({
      ...v,
      slugs: v.slugs.filter((s) => s !== interdite),
    })),
  };
});

// Le plan du site est un des deux consommateurs de l'état : on l'éprouve ici.
// eslint-disable-next-line no-restricted-imports
import { GET as planDuSite } from "@/app/sitemap-recrutement.xml/route";
import { PAGES_OUVERTES } from "../../interrupteurs";
import { entreesPlan } from "../../plan-et-llms";
import { pageOuverteParSlug, pagesOuvertes } from "../../publication";
import { etatEffectifPages, oublierPages, pagesOuvrables } from "../etat-effectif";

const PRIMES = "primes-et-challenges-apporteur-d-affaires";
const GUIDE = "devenir-apporteur-d-affaires-dans-l-ia";
const DROIT_NON_RELUE = "vdi-ou-apporteur-d-affaires";

const ligne = (slug: string, date = "2027-02-01") => ({
  key: `apporteurs_pages.page.${slug}`,
  value: { date, ouverteLe: `${date}T09:00:00.000Z`, vague: "vague-2" },
});
const sujets = async () =>
  (await pagesOuvertes(await etatEffectifPages())).map((p) => p.entree.slug).sort();

beforeEach(() => {
  h.lignes = [];
  h.panne = false;
  oublierPages();
});

describe("état effectif", () => {
  it("base vide : les quatorze pages du code", async () => {
    expect(await sujets()).toEqual([...PAGES_OUVERTES].sort());
  });

  it("page ouverte en base : publiée, et datée de l'ouverture au plan du site", async () => {
    h.lignes = [ligne(GUIDE)];
    const etat = await etatEffectifPages();
    expect((await pageOuverteParSlug(GUIDE, etat))!.page.publieLe).toBe("2027-02-01");
    const plan = await entreesPlan(etat);
    expect(plan).toHaveLength(15);
    expect(plan.find((e) => e.loc.endsWith(`/${GUIDE}`))!.lastmod).toBe("2027-02-01");
    expect(await (await planDuSite()).text()).toContain(`/guide/${GUIDE}</loc>`);
  });

  it("une page interdite ne s'ouvre JAMAIS, même écrite en base et relue", async () => {
    h.lignes = [ligne(PRIMES)];
    expect(await sujets()).not.toContain(PRIMES);
    expect(await pageOuverteParSlug(PRIMES, await etatEffectifPages())).toBeNull();
    expect(await (await planDuSite()).text()).not.toContain(PRIMES);
    expect(await pagesOuvrables([PRIMES])).toEqual(new Set());
  });

  it("page invalide en base : ignorée seule, les autres et le plan du site tiennent", async () => {
    h.lignes = [ligne(DROIT_NON_RELUE), ligne(GUIDE)];
    expect(await sujets()).toEqual([...PAGES_OUVERTES, GUIDE].sort());
    const xml = await (await planDuSite()).text();
    expect(xml).toContain(`/guide/${GUIDE}</loc>`);
    expect(xml).not.toContain(DROIT_NON_RELUE);
  });

  it("page de droit non relue : pas ouvrable", async () => {
    expect(await pagesOuvrables([GUIDE, DROIT_NON_RELUE])).toEqual(new Set([GUIDE]));
  });

  it("base en panne : la dernière lecture est gardée ; sans lecture, on lève", async () => {
    h.lignes = [ligne(GUIDE)];
    await sujets();
    h.panne = true;
    expect(await sujets()).toContain(GUIDE);
    oublierPages();
    await expect(etatEffectifPages()).rejects.toThrow("base en panne");
    await expect(planDuSite()).rejects.toThrow("base en panne");
  });
});
