// @vitest-environment node
// @req REQ-INT-008
/**
 * `PARTNERS_SYNC_ENABLED` éteint : aucune commission ne part. Ni lecture, ni ligne dans la file,
 * ni appel réseau, même quand l'adresse et le secret du canal sont posés et qu'une ligne attend.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { Prisma } from "../../../../prisma/generated/client";
import { emettreDevisSigne } from "../producteurs/devis";
import { envoyerLigne, relayer, type DependancesRelais } from "../relais";

const ENV = { ...process.env };
beforeEach(() => {
  process.env.DATABASE_URL = "postgresql://t@localhost:5432/t";
  process.env.PARTNERS_SYNC_URL = "https://partners.invalid/evenements";
  process.env.PARTNERS_SYNC_SECRET = "s".repeat(40);
});
afterEach(() => {
  process.env = { ...ENV };
});

/** Un client dont le moindre accès est noté : canal éteint, il ne doit pas être touché. */
function clientEspion() {
  const acces: string[] = [];
  const client = new Proxy(
    {},
    {
      get(_cible, cle) {
        acces.push(String(cle));
        throw new Error(`accès interdit, canal éteint : ${String(cle)}`);
      },
    },
  );
  return { client, acces };
}

describe("PARTNERS_SYNC_ENABLED éteint : rien ne part", () => {
  for (const valeur of [undefined, "", "false", "1", "TRUE"]) {
    it(`valeur ${JSON.stringify(valeur) ?? "absente"} : ni lecture, ni file, ni réseau`, async () => {
      if (valeur === undefined) delete process.env.PARTNERS_SYNC_ENABLED;
      else process.env.PARTNERS_SYNC_ENABLED = valeur;
      const { client, acces } = clientEspion();
      const reseau = vi.fn();
      const dependances = { prisma: client, fetch: reseau } as unknown as DependancesRelais;

      expect(
        await emettreDevisSigne(client as Prisma.TransactionClient, "devis-fictif"),
      ).toBeNull();
      expect(await envoyerLigne("ligne-fictive", dependances)).toBe("ignore");
      await relayer(dependances);

      expect(acces).toEqual([]);
      expect(reseau).not.toHaveBeenCalled();
    });
  }

  it("contre-témoin : canal allumé, l'espion voit bien la première lecture", async () => {
    process.env.PARTNERS_SYNC_ENABLED = "true";
    const { client, acces } = clientEspion();
    await expect(
      emettreDevisSigne(client as Prisma.TransactionClient, "devis-fictif"),
    ).rejects.toThrow(/accès interdit/);
    expect(acces).toEqual(["devis"]);
  });
});
