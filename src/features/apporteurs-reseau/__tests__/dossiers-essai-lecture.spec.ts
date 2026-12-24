// Les dossiers illisibles sont signalés à part, pour ne pas les confondre avec des essais.
import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/pii-crypto", () => ({
  PII_DECRYPT_PLACEHOLDER: "[illisible]",
  decryptPii: (v: string) => v,
}));
vi.mock("../dossier-essai", () => ({
  estDossierEssaiParIdentite: (d: { noteInterne: string | null }) => d.noteInterne === "essai",
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    apporteurReseau: {
      findMany: vi.fn(async () =>
        [
          { id: "a", nom: "x", noteInterne: null },
          { id: "b", nom: "x", noteInterne: "essai" },
          { id: "c", nom: "[illisible]", noteInterne: null },
        ].map((d) => ({ siren: null, email: "x", ...d })),
      ),
    },
  },
}));

import { idsApporteursHorsEssai } from "../dossiers-essai-lecture";

describe("idsApporteursHorsEssai", () => {
  it("omet essais et illisibles, et ne signale que les illisibles", async () => {
    const illisibles = new Set<string>();
    expect([...(await idsApporteursHorsEssai(["a", "b", "c", "d"], illisibles))]).toEqual(["a"]);
    expect([...illisibles]).toEqual(["c"]);
  });

  it("sans second paramètre : inchangé", async () => {
    expect([...(await idsApporteursHorsEssai(["a", "b", "c"]))]).toEqual(["a"]);
  });
});
