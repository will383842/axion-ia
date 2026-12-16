import { describe, expect, it, vi } from "vitest";
import {
  CLE_INCIDENTS_GOOGLE,
  estPerturbe,
  lireIncidents,
  tacheVeilleGoogle,
  veilleGoogleActive,
  type IncidentGoogle,
} from "../index";

const FIXTURE = [
  {
    id: "inc-test-1",
    begin: "2026-03-10T08:00:00+00:00",
    end: "2026-03-10T14:30:00+00:00",
    external_desc: "Incident inventé : retards d'indexation",
    service_name: "Search",
  },
];

const ENV = { SEO_VEILLE_GOOGLE_ENABLED: "true" };
const reponse = (corps: string, ok = true) =>
  vi.fn(async () => new Response(corps, { status: ok ? 200 : 500 })) as unknown as typeof fetch;

function prismaFactice() {
  const upsert = vi.fn(async () => ({}));
  return { prisma: { contentGenConfig: { upsert } } as never, upsert };
}

describe("G2-1 veille des incidents Google", () => {
  it("éteinte par défaut : valeur exacte « true » seulement, aucun appel réseau", async () => {
    expect(veilleGoogleActive({})).toBe(false);
    expect(veilleGoogleActive({ SEO_VEILLE_GOOGLE_ENABLED: "1" })).toBe(false);
    const f = reponse("[]");
    const { prisma, upsert } = prismaFactice();
    expect(await tacheVeilleGoogle({ prisma, env: {}, fetcher: f })).toEqual({
      issue: "saute",
      motif: "eteint",
    });
    expect(f).not.toHaveBeenCalled();
    expect(upsert).not.toHaveBeenCalled();
  });

  it("la fixture donne 1 incident stocké (début, fin, libellé)", async () => {
    const { prisma, upsert } = prismaFactice();
    const r = await tacheVeilleGoogle({
      prisma,
      env: ENV,
      fetcher: reponse(JSON.stringify(FIXTURE)),
      maintenant: () => new Date("2026-03-11T00:00:00Z"),
    });
    expect(r).toEqual({ issue: "fait", incidents: 1 });
    expect(upsert).toHaveBeenCalledTimes(1);
    const arg = (
      upsert.mock.calls[0] as unknown as [{ where: { key: string }; create: { value: unknown } }]
    )[0];
    expect(arg.where.key).toBe(CLE_INCIDENTS_GOOGLE);
    expect(arg.create.value).toEqual({
      releveLe: "2026-03-11T00:00:00.000Z",
      incidents: [
        {
          debut: "2026-03-10T08:00:00.000Z",
          fin: "2026-03-10T14:30:00.000Z",
          libelle: "Incident inventé : retards d'indexation",
        },
      ],
    });
  });

  it("JSON illisible, format inconnu, réponse en erreur ou réseau mort : saut sans exception", async () => {
    const { prisma, upsert } = prismaFactice();
    const motif = async (fetcher: typeof fetch) =>
      (await tacheVeilleGoogle({ prisma, env: ENV, fetcher })) as { motif: string };
    expect((await motif(reponse("<html>pas du json"))).motif).toBe("json_illisible");
    expect((await motif(reponse('{"a":1}'))).motif).toBe("format_inconnu");
    expect((await motif(reponse('[{"foo":"bar"}]'))).motif).toBe("format_inconnu");
    expect((await motif(reponse("[]", false))).motif).toBe("reponse_non_ok");
    expect(
      (
        await motif(
          vi.fn(async () => Promise.reject(new Error("coupé"))) as unknown as typeof fetch,
        )
      ).motif,
    ).toBe("reseau_reseau");
    expect(upsert).not.toHaveBeenCalled();
  });

  it("une écriture en panne saute avec un motif, sans exception", async () => {
    const prisma = {
      contentGenConfig: { upsert: vi.fn(async () => Promise.reject(new Error("base"))) },
    } as never;
    expect(
      await tacheVeilleGoogle({ prisma, env: ENV, fetcher: reponse(JSON.stringify(FIXTURE)) }),
    ).toEqual({ issue: "saute", motif: "ecriture_impossible" });
  });

  it("lireIncidents écarte l'entrée sans date, borne le libellé, garde un incident ouvert", () => {
    const r = lireIncidents([
      { begin: "n'importe quoi" },
      { begin: "2026-03-10T08:00:00Z", external_desc: "x".repeat(500) },
    ]);
    expect(r).toHaveLength(1);
    expect(r![0]!.fin).toBeNull();
    expect(r![0]!.libelle.length).toBeLessThanOrEqual(160);
    expect(lireIncidents([])).toEqual([]);
  });
});

describe("G2-1 estPerturbe", () => {
  const incidents: IncidentGoogle[] = [
    { debut: "2026-03-10T08:00:00.000Z", fin: "2026-03-10T14:30:00.000Z", libelle: "test" },
  ];
  it("une fenêtre qui chevauche l'incident est perturbée", () => {
    expect(estPerturbe("2026-03-10T12:00:00Z", "2026-03-12T00:00:00Z", incidents)).toBe(true);
    expect(estPerturbe("2026-03-09T00:00:00Z", "2026-03-10T09:00:00Z", incidents)).toBe(true);
    expect(
      estPerturbe(new Date("2026-03-10T09:00:00Z"), new Date("2026-03-10T10:00:00Z"), incidents),
    ).toBe(true);
  });
  it("une fenêtre disjointe, une liste vide ou une date illisible ne l'est pas", () => {
    expect(estPerturbe("2026-03-11T00:00:00Z", "2026-03-12T00:00:00Z", incidents)).toBe(false);
    expect(estPerturbe("2026-03-01T00:00:00Z", "2026-03-02T00:00:00Z", incidents)).toBe(false);
    expect(estPerturbe("2026-03-10T09:00:00Z", "2026-03-10T10:00:00Z")).toBe(false);
    expect(estPerturbe("pas une date", "2026-03-10T10:00:00Z", incidents)).toBe(false);
  });
  it("un incident encore ouvert court jusqu'à maintenant", () => {
    const ouvert: IncidentGoogle[] = [
      { debut: "2026-03-10T08:00:00.000Z", fin: null, libelle: "t" },
    ];
    expect(
      estPerturbe(
        "2026-03-20T00:00:00Z",
        "2026-03-21T00:00:00Z",
        ouvert,
        new Date("2026-03-25T00:00:00Z"),
      ),
    ).toBe(true);
    expect(
      estPerturbe(
        "2026-03-26T00:00:00Z",
        "2026-03-27T00:00:00Z",
        ouvert,
        new Date("2026-03-25T00:00:00Z"),
      ),
    ).toBe(false);
  });
});
