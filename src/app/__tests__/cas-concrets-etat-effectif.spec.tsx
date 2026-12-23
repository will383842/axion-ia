/**
 * État effectif (plancher du code + base) et routes des cas concrets : une panne de base ne referme rien et ne
 * devient jamais un 404 ; une vague fermée reste en 404.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  lignes: [] as { key: string; value: unknown }[],
  panne: false,
  lectures: 0,
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    setting: {
      findMany: async () => {
        h.lectures++;
        if (h.panne) throw new Error("base en panne");
        return h.lignes;
      },
    },
  },
}));
vi.mock("@/i18n/navigation", () => ({
  Link: () => null,
  usePathname: () => "/",
  useRouter: () => ({}),
  redirect: () => {},
  getPathname: () => "/",
}));
// Plancher figé : deux vagues ouvertes. Le test reste vrai quand le code les ouvre toutes.
vi.mock("@/lib/cas-concrets/vagues-config", async (original) => {
  const reel = await original<typeof import("@/lib/cas-concrets/vagues-config")>();
  return { ...reel, VAGUES: reel.VAGUES.map((v, i) => ({ ...v, publiee: i < 2 })) };
});
vi.mock("next-intl/server", () => ({ setRequestLocale: () => {} }));
vi.mock("next/navigation", async (original) => ({
  ...(await original<object>()),
  notFound: () => {
    throw new Error("404");
  },
}));

import Situation from "@/app/[locale]/cas-concrets/situations/[slug]/page";
import Route, { generateMetadata } from "@/app/[locale]/cas-concrets/[slug]/page";
import { GET as plan } from "@/app/sitemap-cas-concrets.xml/route";
import { casParId } from "@/lib/cas-concrets/chargeur";
import {
  etatEffectif,
  etatEffectifOuPlancher,
  oublierOuvertures,
} from "@/lib/cas-concrets/etat-effectif";
import { cleVague } from "@/lib/cas-concrets/ouverture-etat";
import { casPublies } from "@/lib/cas-concrets/publication";
import { urlCas } from "@/lib/cas-concrets/seo";
import { toutesLesSituations } from "@/lib/cas-concrets/situations-chargeur";
import { VAGUES } from "@/lib/cas-concrets/vagues-config";

const FERMEE = VAGUES.find((v) => !v.publiee)!;
const SUIVANTE = VAGUES[VAGUES.indexOf(FERMEE) + 1]!;
const ouvrir = (nom: string) => ({
  key: cleVague(nom),
  value: { date: "2027-01-02", ouverteLe: "2027-01-02T07:00:00.000Z" },
});
const slug = (id: string) => casParId(id)!.slug;
const page = (s: string) => ({ params: Promise.resolve({ locale: "fr", slug: s }) });

beforeEach(() => {
  h.lignes = [];
  h.panne = false;
  h.lectures = 0;
  oublierOuvertures();
});

describe("état effectif", () => {
  it("sans ligne en base : identique au plancher", async () => {
    expect((await etatEffectif()).vagues).toEqual(VAGUES);
  });

  it("panne après une lecture réussie : même liste", async () => {
    h.lignes = [ouvrir(FERMEE.nom)];
    const avant = casPublies(await etatEffectif()).map((c) => c.id);
    h.panne = true;
    expect(casPublies(await etatEffectif()).map((c) => c.id)).toEqual(avant);
  });

  it("base restaurée (ligne disparue) : la vague reste ouverte", async () => {
    h.lignes = [ouvrir(FERMEE.nom)];
    await etatEffectif();
    h.lignes = [];
    expect((await etatEffectif()).vagues.find((v) => v.nom === FERMEE.nom)!.publiee).toBe(true);
  });

  it("panne sans aucune lecture réussie : erreur, sauf pour les fichiers qui retombent sur le plancher", async () => {
    h.panne = true;
    await expect(etatEffectif()).rejects.toThrow("base en panne");
    expect((await etatEffectifOuPlancher()).vagues).toEqual(VAGUES);
  });
});

describe("construction du site", () => {
  it("rend le plancher sans lire la base", async () => {
    vi.stubEnv("NEXT_PHASE", "phase-production-build");
    h.panne = true;
    expect((await etatEffectif()).vagues).toEqual(VAGUES);
    expect(h.lectures).toBe(0);
    vi.unstubAllEnvs();
  });
});

describe("page de cas", () => {
  it("vague fermée : 404 ; ouverte en base : servie", async () => {
    await expect(Route(page(slug(FERMEE.cas[0]!)))).rejects.toThrow("404");
    h.lignes = [ouvrir(FERMEE.nom)];
    await expect(Route(page(slug(FERMEE.cas[0]!)))).resolves.toBeTruthy();
    await expect(Route(page(slug(SUIVANTE.cas[0]!)))).rejects.toThrow("404");
  });

  it("panne de base : l'erreur remonte, jamais un 404", async () => {
    h.panne = true;
    await expect(Route(page(slug(FERMEE.cas[0]!)))).rejects.toThrow("base en panne");
    await expect(generateMetadata(page(slug(VAGUES[0]!.cas[0]!)))).rejects.toThrow("base en panne");
  });

  it("adresse inconnue : 404 sans lire la base", async () => {
    await expect(Route(page("adresse-inconnue"))).rejects.toThrow("404");
    await expect(Situation(page("adresse-inconnue"))).rejects.toThrow("404");
    expect(h.lectures).toBe(0);
  });

  it("panne de base sur une situation : l'erreur remonte, jamais un 404", async () => {
    h.panne = true;
    await expect(Situation(page(toutesLesSituations()[0]!.slug))).rejects.toThrow("base en panne");
  });
});

describe("plan des cas concrets", () => {
  it("base illisible sans mémoire : 503 sans cache", async () => {
    h.panne = true;
    const r = await plan();
    expect(r.status).toBe(503);
    expect(r.headers.get("Cache-Control")).toBe("no-store");
  });

  it("liste les vagues ouvertes, jamais les fermées", async () => {
    h.lignes = [ouvrir(FERMEE.nom)];
    const xml = await (await plan()).text();
    expect(xml).toContain(`<loc>${urlCas(slug(FERMEE.cas[0]!))}</loc>`);
    expect(xml).not.toContain(`<loc>${urlCas(slug(SUIVANTE.cas[0]!))}</loc>`);
  });
});
