import { describe, expect, it, vi } from "vitest";
import {
  CLE_REGISTRE_DISPARUES,
  majRegistreDisparues,
  type RegistreDisparues,
} from "../registre-disparues";

const J1 = new Date("2026-12-10T00:00:00.000Z");
const J2 = new Date("2026-12-11T00:00:00.000Z");
const J3 = new Date("2026-12-12T00:00:00.000Z");
const B = "https://axion-ia.com";
const u = (n: number) => `${B}/fr/p${n}`;
const plan = (n: number) => Array.from({ length: n }, (_, i) => u(i));

/** Faux Prisma : `vus` = adresses déjà vues au plan un jour précédent ; `config` = valeur stockée. */
function faux(opts: { vus: string[]; config?: unknown }) {
  let config: unknown = opts.config;
  const ecritures: unknown[] = [];
  const prisma = {
    seoUrlConnue: {
      findMany: vi.fn(async () => opts.vus.map((adresse) => ({ adresse, vuPlanLe: J1 }))),
      deleteMany: vi.fn(),
    },
    contentGenConfig: {
      findUnique: vi.fn(async () => (config === undefined ? null : { value: config })),
      upsert: vi.fn(async (a: { update: { value: unknown } }) => {
        config = a.update.value;
        ecritures.push(a.update.value);
        return {};
      }),
      delete: vi.fn(),
    },
  };
  return {
    prisma: prisma as never,
    brut: prisma,
    lire: () => config as RegistreDisparues,
    ecritures,
  };
}

describe("registre des URL disparues du plan", () => {
  it("note une URL vue hier et absente aujourd'hui, avec sa date", async () => {
    const f = faux({ vus: plan(10) });
    const r = await majRegistreDisparues(f.prisma, { adressesPlan: plan(9), jour: J2 });
    expect(r).toMatchObject({ issue: "fait", nouvelles: 1, revenues: 0 });
    expect(f.lire().disparues[u(9)]).toEqual({ le: "2026-12-11", vuLe: "2026-12-10" });
    expect(CLE_REGISTRE_DISPARUES).toBe("seo_registre_urls_disparues");
  });

  it("garde la première date de disparition aux passages suivants (idempotent)", async () => {
    const f = faux({ vus: plan(10) });
    await majRegistreDisparues(f.prisma, { adressesPlan: plan(9), jour: J2 });
    const r = await majRegistreDisparues(f.prisma, { adressesPlan: plan(9), jour: J3 });
    expect(r).toMatchObject({ issue: "fait", nouvelles: 0 });
    expect(f.lire().disparues[u(9)]?.le).toBe("2026-12-11");
  });

  it("retire du registre une URL qui revient au plan", async () => {
    const f = faux({ vus: plan(10) });
    await majRegistreDisparues(f.prisma, { adressesPlan: plan(9), jour: J2 });
    const r = await majRegistreDisparues(f.prisma, { adressesPlan: plan(10), jour: J3 });
    expect(r).toMatchObject({ issue: "fait", revenues: 1 });
    expect(f.lire().disparues[u(9)]).toBeUndefined();
  });

  it("plan illisible (null) : saute, n'écrit rien", async () => {
    const f = faux({ vus: plan(10) });
    const r = await majRegistreDisparues(f.prisma, { adressesPlan: null, jour: J2 });
    expect(r).toEqual({ issue: "saute", motif: "plan_illisible" });
    expect(f.ecritures).toHaveLength(0);
  });

  it("plan vide : ne déclare jamais tout disparu", async () => {
    const f = faux({ vus: plan(10) });
    const r = await majRegistreDisparues(f.prisma, { adressesPlan: [], jour: J2 });
    expect(r).toEqual({ issue: "saute", motif: "plan_vide" });
    expect(f.ecritures).toHaveLength(0);
  });

  it("plan tronqué (chute > 50 % du dernier plan sain) : refusé", async () => {
    const f = faux({ vus: plan(100) });
    await majRegistreDisparues(f.prisma, { adressesPlan: plan(100), jour: J1 });
    const r = await majRegistreDisparues(f.prisma, { adressesPlan: plan(30), jour: J2 });
    expect(r).toEqual({ issue: "saute", motif: "plan_tronque" });
    expect(Object.keys(f.lire().disparues)).toHaveLength(0);
  });

  it("une baisse réelle et stable (même taille le lendemain) est acceptée", async () => {
    const f = faux({ vus: plan(100) });
    await majRegistreDisparues(f.prisma, { adressesPlan: plan(100), jour: J1 });
    await majRegistreDisparues(f.prisma, { adressesPlan: plan(30), jour: J2 });
    const r = await majRegistreDisparues(f.prisma, { adressesPlan: plan(30), jour: J3 });
    expect(r).toMatchObject({ issue: "fait", nouvelles: 70 });
  });

  it("aucune suppression de données", async () => {
    const f = faux({ vus: plan(10) });
    await majRegistreDisparues(f.prisma, { adressesPlan: plan(9), jour: J2 });
    expect(f.brut.seoUrlConnue.deleteMany).not.toHaveBeenCalled();
    expect(f.brut.contentGenConfig.delete).not.toHaveBeenCalled();
  });
});
