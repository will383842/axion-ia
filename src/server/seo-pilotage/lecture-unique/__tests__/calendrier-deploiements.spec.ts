// P-mesure-1 : repères « Mise en ligne <sha court> (n PR) » et encadrement des baisses.
import { describe, expect, it, vi } from "vitest";
import {
  baissePossiblementProvisoire,
  encadrerBaisse,
  phraseEncadrement,
} from "../baisse-expliquee";
import { evenementsDeploiements, lireCalendrierGoogle } from "../calendrier-google";
import { releverShaEnLigne } from "../../../deploiements/journal";

const maintenant = new Date("2026-12-08T10:00:00Z");
function base(over: Record<string, unknown> = {}) {
  return {
    gscPageJour: { groupBy: async () => [] },
    seoModification: { findMany: async () => [] },
    generationLog: { findMany: async () => [] },
    ...over,
  } as never;
}
const ligne = (sha: string, iso: string, prs: unknown) => ({
  sha,
  creeLe: new Date(iso),
  prs,
});

describe("repère de mise en ligne", () => {
  it("« Mise en ligne <sha court> (n PR) » est présent dans le calendrier", async () => {
    const c = await lireCalendrierGoogle(
      base({
        seoDeploiement: {
          findMany: async () => [ligne("abcdef1234567890", "2026-12-05T10:00:00Z", [12, 13])],
        },
      }),
      maintenant,
    );
    expect(
      c.evenements.some(
        (e) => e.debut === "2026-12-05" && e.libelle === "Mise en ligne abcdef1 (2 PR)",
      ),
    ).toBe(true);
  });

  it("deux SHA le même jour donnent deux repères", () => {
    const e = evenementsDeploiements([
      { sha: "bbbbbbb1111", jour: "2026-12-05", prs: [2] },
      { sha: "aaaaaaa2222", jour: "2026-12-05", prs: [] },
    ]);
    expect(e.map((x) => x.libelle)).toEqual([
      "Mise en ligne aaaaaaa (0 PR)",
      "Mise en ligne bbbbbbb (1 PR)",
    ]);
  });

  it("table absente (P2021), delegate absent : liste vide, sans erreur ni « incomplet »", async () => {
    const absente = await lireCalendrierGoogle(
      base({
        seoDeploiement: {
          findMany: async () => {
            throw Object.assign(new Error("table"), { code: "P2021" });
          },
        },
      }),
      maintenant,
    );
    expect(absente.incomplet).toBe(false);
    expect(absente.evenements.filter((e) => e.libelle.startsWith("Mise en ligne a"))).toEqual([]);
    const sansDelegate = await lireCalendrierGoogle(base(), maintenant);
    expect(sansDelegate.incomplet).toBe(false);
  });

  it("une autre panne : courbe gardée, incomplet signalé", async () => {
    const c = await lireCalendrierGoogle(
      base({
        seoDeploiement: {
          findMany: async () => {
            throw new Error("panne");
          },
        },
      }),
      maintenant,
    );
    expect(c.incomplet).toBe(true);
  });
});

describe("baisse expliquée : mises en ligne voisines", () => {
  const jour = [
    { sha: "1111111aaaa", jour: "2026-12-01", prs: [10] },
    { sha: "2222222bbbb", jour: "2026-12-04", prs: [11, 12] },
    { sha: "3333333cccc", jour: "2026-12-07", prs: [13] },
  ];
  it("encadre le début de la baisse et liste les PR des deux bornes", () => {
    const e = encadrerBaisse(jour, "2026-12-05")!;
    expect(e).toEqual({ precedent: "2222222", suivant: "3333333", prs: [11, 12, 13] });
    expect(phraseEncadrement(e)).toContain("#11, #12, #13");
    expect(phraseEncadrement(e)).toContain("2 jours de retard");
  });
  it("une mise en ligne du jour même est « suivante » ; sans journal, rien", () => {
    expect(encadrerBaisse(jour, "2026-12-04")!.suivant).toBe("2222222");
    expect(encadrerBaisse([], "2026-12-04")).toBeUndefined();
  });
  it("une baisse qui finit dans le retard de la Search Console est provisoire", () => {
    expect(baissePossiblementProvisoire("2026-12-07", maintenant)).toBe(true);
    expect(baissePossiblementProvisoire("2026-12-01", maintenant)).toBe(false);
  });
});

describe("relevé de x-axion-build-sha (filet)", () => {
  const on = { SEO_JOURNAL_DEPLOIEMENTS_ENABLED: "true" };
  const reponse = (sha?: string) =>
    ({ headers: new Headers(sha ? { "x-axion-build-sha": sha } : {}) }) as Response;
  const faux = () => ({ seoDeploiement: { upsert: vi.fn().mockResolvedValue({}) } });

  it("éteint : rien n'est appelé", async () => {
    const chercher = vi.fn();
    expect(
      (await releverShaEnLigne(faux() as never, "https://x.test/fr", {}, chercher)).issue,
    ).toBe("saute");
    expect(chercher).not.toHaveBeenCalled();
  });
  it("idempotent : deux passages = la même clé", async () => {
    const p = faux();
    const chercher = async () => reponse("ABCDEF1234");
    await releverShaEnLigne(p as never, "https://x.test/fr", on, chercher);
    await releverShaEnLigne(p as never, "https://x.test/fr", on, chercher);
    const [a, b] = p.seoDeploiement.upsert.mock.calls.map((c) => c[0].where.cle);
    expect(a).toBe(b);
    expect(p.seoDeploiement.upsert.mock.calls[0]![0].create.sha).toBe("abcdef1234");
  });
  it("en-tête absent ou panne réseau : aucune écriture, aucune exception", async () => {
    const p = faux();
    expect((await releverShaEnLigne(p as never, "u", on, async () => reponse())).issue).toBe(
      "saute",
    );
    expect(
      (
        await releverShaEnLigne(p as never, "u", on, async () => {
          throw new Error("x");
        })
      ).issue,
    ).toBe("erreur");
    expect(p.seoDeploiement.upsert).not.toHaveBeenCalled();
  });
});
