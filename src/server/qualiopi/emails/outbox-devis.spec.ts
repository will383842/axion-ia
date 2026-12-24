/**
 * I2-3 — tout gabarit « devis » doit être classé : gardé (accès aux échanges) ou écarté avec sa
 * raison. N'importe quel gabarit peut arriver dans la file « à valider » (règle d'envoi réglée
 * sur « validation ») : un nouveau nom non classé fait rougir ce test.
 */
import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { GABARITS_DEVIS_SANS_GARDE, GABARITS_EMAIL_DEVIS, echangesExigesPar } from "./outbox-devis";

// Seule la clé du marqueur est lue ; le vrai module charge la session et la base.
vi.mock("@/server/qualiopi/documents/signature/lien-a-l-envoi", () => ({
  CLE_MARQUEUR: "lienSignatureALEnvoi",
}));

const source = readFileSync("src/server/queue/types.ts", "utf8");
const union = source.slice(source.indexOf("export type EmailJobName"));
const NOMS_DEVIS = [...union.slice(0, union.indexOf(";\n")).matchAll(/^\s*\| "([^"]+)"/gm)]
  .map((m) => m[1] ?? "")
  .filter((n) => n.includes("devis"));

describe("classement des gabarits « devis »", () => {
  it("la liste lue dans EmailJobName n'est pas vide", () => {
    expect(NOMS_DEVIS).toEqual(
      expect.arrayContaining([
        "devis-envoi",
        "relance-devis-client",
        "devis-commande-confirmation",
        "devis-code-signature",
        "devis-signe-a-contresigner",
      ]),
    );
  });

  it("chaque nom est classé une fois et une seule, sans nom mort", () => {
    const classes = [...GABARITS_EMAIL_DEVIS, ...Object.keys(GABARITS_DEVIS_SANS_GARDE)];
    expect([...classes].sort()).toEqual([...NOMS_DEVIS].sort());
  });

  it("le classement commande la garde", () => {
    for (const n of GABARITS_EMAIL_DEVIS) expect(echangesExigesPar(n, {})).toBe("devis");
    for (const n of Object.keys(GABARITS_DEVIS_SANS_GARDE)) {
      expect(echangesExigesPar(n, {})).toBeNull();
    }
    expect(echangesExigesPar("visio-email-suivi", {})).toBe("suivi-rendez-vous");
    expect(echangesExigesPar("piece-exemplaire-signe", {})).toBe("exemplaire-signe");
    expect(echangesExigesPar("contact-confirmed", {})).toBeNull();
    // Un lien de signature posé à l'envoi suffit : le nom du gabarit ne compte plus.
    expect(echangesExigesPar("contact-confirmed", { lienSignatureALEnvoi: {} })).toBe("devis");
  });
});
