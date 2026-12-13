import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({
  prisma: {
    bannedPhrase: {
      findMany: vi.fn().mockRejectedValue(Object.assign(new Error("down"), { code: "P2021" })),
    },
  },
}));

import { checkDoctrine } from "../doctrine-check";

describe("doctrine-check — garde-fous en code (base en panne)", () => {
  it.each([
    "Un article généré par IA.",
    "Un texte rédigé par l'IA.",
    "Nous sommes là depuis 2023.",
    "SIREN 912 345 678",
    "Chez Axion-IA, on forme.",
  ])("bloque : %s", async (t) => {
    expect((await checkDoctrine(t)).passed).toBe(false);
  });

  it("ne bloque pas « Axion-IA.com » pour le motif de marque", async () => {
    const r = await checkDoctrine("Axion-IA.com forme les équipes, audit et intervention.");
    expect(r.blockingViolations.some((v) => v.pattern === "axion-ia-sans-com")).toBe(false);
  });

  it("message de nommage : « Axion-IA.com »", async () => {
    const r = await checkDoctrine("AxionIA forme.");
    expect(r.blockingViolations.find((v) => v.pattern === "AxionIA / Axion IA")?.reason).toContain(
      "Axion-IA.com",
    );
  });
});
