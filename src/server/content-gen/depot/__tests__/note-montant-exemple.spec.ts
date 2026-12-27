import { describe, expect, it } from "vitest";
import { deposerArticle } from "../depot";
import type { DoctrineCheckResult, DoctrineViolation } from "../../quality/doctrine-check";
import { doctrinePasseePourLaNote } from "../../quality/note-doctrine";
import { findNonSsotPrices } from "../../quality/price-gate";
import { SUJET, markdownValide, portsFactices } from "./outils";

const violation = (pattern: string): DoctrineViolation => ({
  pattern,
  severity: "block",
  reason: "test",
  occurrences: 1,
});

/** Même règle que `checkDoctrine` pour les montants, sans la base (phrases interdites). */
function doctrineDe(texte: string, autres: DoctrineViolation[] = []): DoctrineCheckResult {
  const blockingViolations = [
    ...findNonSsotPrices(texte).map(({ amount }) => violation(`prix-non-SSOT:${amount}`)),
    ...autres,
  ];
  return {
    passed: blockingViolations.length === 0,
    blockingViolations,
    warnings: [],
    infos: [],
    axionIaCentricRatio: 1,
  };
}

const section = (phrase: string) => `## Un exemple chiffré\n\n${phrase}\n`;

async function deposer(corps: string, autres: DoctrineViolation[] = [], neutre = false) {
  const { ports, creer } = portsFactices({
    doctrine: async (t: string) => (neutre ? doctrineDe("") : doctrineDe(t, autres)),
  });
  const r = await deposerArticle(ports, [SUJET], {
    id: "E01",
    markdown: markdownValide({ corps: section(corps) }),
    ecrire: true,
  });
  expect(r.issue).toBe("ecrit");
  const d = (creer.mock.calls[0] as unknown[])[0] as {
    sortie: { indexationTier: string };
    scores: { quality: number };
  };
  return { note: d.scores.quality, tier: d.sortie.indexationTier };
}

const EXEMPLE =
  "Un restaurant vend un plat à 9,80 € et paie 300 € de matières premières chaque semaine.";
const PRIX_MAISON = "Notre audit coûte 3 500 € et dure deux jours dans vos locaux.";

describe("dépôt : un montant d'exemple ne coûte pas 30 points", () => {
  it("garde la note et le classement d'un article sans faute", async () => {
    expect(doctrineDe(EXEMPLE).passed).toBe(false);
    expect(await deposer(EXEMPLE)).toEqual(await deposer(EXEMPLE, [], true));
  });

  it("retire toujours 30 points pour un prix maison hors grille, même entouré d'exemples", async () => {
    for (const corps of [PRIX_MAISON, `${EXEMPLE}\n\n${PRIX_MAISON}`]) {
      const sansFaute = await deposer(corps, [], true);
      expect((await deposer(corps)).note).toBe(sansFaute.note - 30);
    }
  });

  it("retire toujours 30 points pour une autre faute, même à côté d'un simple exemple", async () => {
    const sansFaute = await deposer(EXEMPLE, [], true);
    const avec = await deposer(EXEMPLE, [violation("autre-faute")]);
    expect(avec.note).toBe(sansFaute.note - 30);
  });
});

describe("doctrinePasseePourLaNote", () => {
  const prix = { passed: false, blockingViolations: [violation("prix-non-SSOT:300 €")] };

  it("refuse quand le corps est illisible ou la cause inconnue", () => {
    expect(doctrinePasseePourLaNote("blog_from_title", null, prix)).toBe(false);
    expect(
      doctrinePasseePourLaNote("blog_from_title", {}, { passed: false, blockingViolations: [] }),
    ).toBe(false);
  });
});
