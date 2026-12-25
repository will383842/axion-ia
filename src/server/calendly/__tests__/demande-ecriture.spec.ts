// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { decryptPii } from "@/lib/pii-crypto";
import { enregistrerDemande } from "../demande-ecriture";

const fauxPrisma = () => ({ rendezVousDemande: { upsert: vi.fn().mockResolvedValue({}) } });
const CLE = "a".repeat(64);

describe("enregistrerDemande (entreprise, un mot, porte)", () => {
  const avant = process.env["PII_ENCRYPTION_KEY"];
  beforeEach(() => {
    process.env["PII_ENCRYPTION_KEY"] = CLE;
  });
  afterEach(() => {
    if (avant === undefined) delete process.env["PII_ENCRYPTION_KEY"];
    else process.env["PII_ENCRYPTION_KEY"] = avant;
  });

  it("écrit une fois, chiffre l'entreprise et le mot, garde la porte en clair, n'écrase jamais", async () => {
    const p = fauxPrisma();
    const issue = await enregistrerDemande(
      {
        eventUri: "u",
        entreprise: "Atelier Dupont",
        unMot: "Former six personnes",
        porte: "demande-diagnostic",
      },
      p,
    );
    expect(issue).toBe("enregistree");
    const arg = p.rendezVousDemande.upsert.mock.calls[0]![0];
    expect(arg.where).toEqual({ eventUri: "u" });
    expect(arg.update).toEqual({});
    expect(arg.create.porte).toBe("demande-diagnostic");
    // jamais de clair en base
    expect(arg.create.entrepriseChiffree).toMatch(/^enc:v1:/);
    expect(arg.create.unMotChiffre).toMatch(/^enc:v1:/);
    expect(JSON.stringify(arg)).not.toContain("Atelier Dupont");
    expect(JSON.stringify(arg)).not.toContain("six personnes");
    expect(decryptPii(arg.create.entrepriseChiffree)).toBe("Atelier Dupont");
    expect(decryptPii(arg.create.unMotChiffre)).toBe("Former six personnes");
  });
  it("un mot absent : colonne nulle, les autres champs sont écrits", async () => {
    const p = fauxPrisma();
    await enregistrerDemande({ eventUri: "u", entreprise: "ACME", porte: "rendez-vous" }, p);
    const c = p.rendezVousDemande.upsert.mock.calls[0]![0].create;
    expect(c.unMotChiffre).toBeNull();
    expect(c.entrepriseChiffree).toMatch(/^enc:v1:/);
  });
  it("ancien formulaire (aucun des trois champs) : rien n'est écrit", async () => {
    const p = fauxPrisma();
    expect(await enregistrerDemande({ eventUri: "u" }, p)).toBe("sans_champ");
    expect(p.rendezVousDemande.upsert).not.toHaveBeenCalled();
  });
  it("sans eventUri : rien n'est écrit", async () => {
    const p = fauxPrisma();
    expect(await enregistrerDemande({ eventUri: "", entreprise: "ACME" }, p)).toBe("sans_champ");
  });
  it("une panne de base ou une table absente ne fait jamais échouer la réservation", async () => {
    const p = { rendezVousDemande: { upsert: vi.fn().mockRejectedValue(new Error("P2021")) } };
    expect(await enregistrerDemande({ eventUri: "u", entreprise: "ACME" }, p)).toBe("echec");
  });
  it("une exception synchrone (modèle absent du client) est avalée aussi", async () => {
    const p = {
      rendezVousDemande: {
        upsert: () => {
          throw new TypeError("undefined");
        },
      },
    };
    expect(await enregistrerDemande({ eventUri: "u", entreprise: "ACME" }, p)).toBe("echec");
  });
});
