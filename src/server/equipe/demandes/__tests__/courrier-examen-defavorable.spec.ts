/**
 * @vitest-environment node
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  envoyer: vi.fn(),
  dejaEnvoye: vi.fn(),
  alerte: vi.fn(),
  demande: vi.fn(),
  apporteur: vi.fn(),
  submission: vi.fn(),
}));

vi.mock("@/features/apporteurs-reseau/envois", () => ({ envoyer: m.envoyer }));
vi.mock("@/features/apporteurs-reseau/commissions", () => ({ dejaEnvoye: m.dejaEnvoye }));
vi.mock("@/features/apporteurs-reseau/alerte-interne", () => ({ alerteInterne: m.alerte }));
vi.mock("@/lib/pii-crypto", () => ({ decryptPii: (v: string) => v }));
vi.mock("@/lib/chiffrer-parole", () => ({
  dechiffrerParole: (v: string) => v.replace(/^chiffre:/, ""),
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    teamMemberDemande: { findUnique: m.demande },
    apporteurReseau: { findUnique: m.apporteur },
    submission: { findUnique: m.submission },
  },
}));

import {
  envoyerCourrierExamen,
  jobIdCourrierExamen,
  rejouerCourriersExamen,
} from "../courrier-examen-defavorable";

const FAITS = "L'appel déclaré ne correspond à aucun échange avec le client.";

beforeEach(() => {
  for (const f of Object.values(m)) f.mockReset();
  m.dejaEnvoye.mockResolvedValue(false);
  m.demande.mockResolvedValue({ apporteurId: "a1", submissionId: "s1" });
  m.apporteur.mockResolvedValue({ prenom: "Claire", nom: "Durand", email: "claire@exemple.test" });
  m.submission.mockResolvedValue({ companyName: "Atelier Test" });
});

describe("envoyerCourrierExamen", () => {
  it("écrit à l'apporteur seul, avec les faits, une clé d'envoi par ligne", async () => {
    m.envoyer.mockResolvedValue("envoye");
    expect(await envoyerCourrierExamen({ demandeId: "d1", ligneId: "l1", faits: FAITS })).toBe(
      "envoye",
    );
    const e = m.envoyer.mock.calls[0]![0];
    expect(e.gabarit).toBe("apporteur-examen-appel-non-retenu");
    expect(e).not.toHaveProperty("gabaritRepli");
    expect(e.payload).not.toHaveProperty("gabaritRepli");
    expect(e.destinataire).toBe("claire@exemple.test");
    expect(e.entityType).toBe("ApporteurReseau");
    expect(e.jobId).toBe(jobIdCourrierExamen("l1"));
    expect(e.payload).toMatchObject({ motif: "appel-non-retenu", faits: FAITS });
    expect(JSON.stringify(e.payload)).not.toMatch(/contactEmail|contactPhone/);
  });

  it("déjà parti → rien ; opposition → retenu, sans panne ; file en panne → echec", async () => {
    m.dejaEnvoye.mockResolvedValueOnce(true);
    expect(await envoyerCourrierExamen({ demandeId: "d1", ligneId: "l1", faits: FAITS })).toBe(
      "deja",
    );
    expect(m.envoyer).not.toHaveBeenCalled();
    m.envoyer.mockResolvedValueOnce("retenu");
    expect(await envoyerCourrierExamen({ demandeId: "d1", ligneId: "l1", faits: FAITS })).toBe(
      "retenu",
    );
    m.envoyer.mockResolvedValueOnce("indisponible");
    expect(await envoyerCourrierExamen({ demandeId: "d1", ligneId: "l1", faits: FAITS })).toBe(
      "echec",
    );
  });
});

describe("rejouerCourriersExamen", () => {
  const maintenant = new Date("2026-12-10T12:00:00Z");
  const db = (traces: unknown[]) =>
    ({ teamMemberEvent: { findMany: vi.fn(async () => traces) } }) as never;
  const trace = {
    details: { demandeId: "d1", ligneId: "l1", faits: `chiffre:${FAITS}` },
  };

  it("un courrier jamais parti est rejoué avec ses faits déchiffrés ; un seul envoi", async () => {
    const envoi = vi.fn(async () => "envoye" as const);
    const r = await rejouerCourriersExamen(maintenant, db([trace]), { envoyer: envoi });
    expect(r.envoyes).toBe(1);
    expect(envoi).toHaveBeenCalledWith({ demandeId: "d1", ligneId: "l1", faits: FAITS });
  });

  it("déjà parti → aucun envoi ; échec → une alerte, comptée", async () => {
    const envoi = vi.fn(async () => "echec" as const);
    const signaler = vi.fn(async () => true);
    m.dejaEnvoye.mockResolvedValueOnce(true);
    const r1 = await rejouerCourriersExamen(maintenant, db([trace]), { envoyer: envoi, signaler });
    expect(r1.envoyes + r1.signales).toBe(0);
    expect(envoi).not.toHaveBeenCalled();
    const r2 = await rejouerCourriersExamen(maintenant, db([trace]), { envoyer: envoi, signaler });
    expect(r2.signales).toBe(1);
    expect(signaler).toHaveBeenCalledWith("d1", "l1");
  });

  it("une trace sans faits est ignorée", async () => {
    const envoi = vi.fn();
    await rejouerCourriersExamen(
      maintenant,
      db([{ details: { demandeId: "d1", ligneId: "l1" } }]),
      {
        envoyer: envoi as never,
      },
    );
    expect(envoi).not.toHaveBeenCalled();
  });
});
