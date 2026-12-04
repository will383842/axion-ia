import { beforeEach, describe, expect, it, vi } from "vitest";

const d = vi.hoisted(() => ({
  resultat: "envoye" as string,
  envois: [] as Array<Record<string, unknown>>,
  alertes: [] as Array<Record<string, unknown>>,
  journal: [] as Array<{ action: string; targetId: string; changes: Record<string, unknown> }>,
  dejaParti: new Set<string>(),
}));

vi.mock("@/lib/pii-crypto", () => ({ decryptPii: (v: unknown) => v }));
vi.mock("../signaler", () => ({ signalerErreurReseau: vi.fn() }));
vi.mock("../envois", () => ({
  envoyer: vi.fn(async (e: Record<string, unknown>) => {
    d.envois.push(e);
    return d.resultat;
  }),
}));
vi.mock("../alerte-interne", () => ({
  alerteInterne: vi.fn(async (a: Record<string, unknown>) => void d.alertes.push(a)),
}));
vi.mock("../commissions", () => ({ dejaEnvoye: vi.fn(async (j: string) => d.dejaParti.has(j)) }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    apporteurReseau: {
      findUnique: vi.fn(async () => ({ prenom: "Alice", nom: "Martin", email: "a@b.fr" })),
    },
    activityLog: {
      create: vi.fn(async (a: { data: (typeof d.journal)[number] }) => void d.journal.push(a.data)),
      findMany: vi.fn(async (a: { where: { action: string } }) =>
        d.journal.filter((j) => j.action === a.where.action),
      ),
    },
  },
}));

import { envoyerEmailArgent, renvoyerEmailsArgentManques } from "../envoi-argent";

const MAINT = new Date("2026-12-04T08:00:00Z");
const envoi = {
  gabarit: "apporteur-releve" as const,
  destinataire: "a@b.fr",
  entityType: "ApporteurReseau" as const,
  entityId: "APP1",
  jobId: "apporteur-releve-2026-0042",
  payload: { contactName: "Alice Martin", montant: "100,00 €", numeroAutofacture: "2026-0042" },
  attachments: [{ filename: "f.pdf", r2Key: "k/f.pdf", contentType: "application/pdf" }],
};

beforeEach(() => {
  d.resultat = "envoye";
  d.envois.length = 0;
  d.alertes.length = 0;
  d.journal.length = 0;
  d.dejaParti.clear();
});

describe("envoyerEmailArgent", () => {
  it("parti : rien d'autre, aucune alerte", async () => {
    expect(await envoyerEmailArgent(envoi, { libelle: "x", maintenant: MAINT })).toBe("envoye");
    expect(d.alertes).toHaveLength(0);
    expect(d.journal).toHaveLength(0);
  });

  it("en validation : pas une panne, aucune alerte", async () => {
    d.resultat = "en-validation";
    await envoyerEmailArgent(envoi, { libelle: "x", maintenant: MAINT });
    expect(d.alertes).toHaveLength(0);
  });

  it("mise en file impossible : alerte équipe « à prévenir à la main », résultat inchangé", async () => {
    d.resultat = "indisponible";
    const r = await envoyerEmailArgent(envoi, { libelle: "Manquement", maintenant: MAINT });
    expect(r).toBe("indisponible");
    expect(d.alertes).toHaveLength(1);
    expect(d.alertes[0]).toMatchObject({
      titre: expect.stringMatching(/à prévenir à la main/),
      cibleId: "APP1",
      jobId: "alerte-envoi-non-parti-apporteur-releve-2026-0042",
    });
    expect(String(d.alertes[0]!.message)).toMatch(/Manquement/);
    expect(d.journal).toHaveLength(0);
  });

  it("adresse bloquée : alerte, jamais de renvoi gardé", async () => {
    d.resultat = "retenu";
    await envoyerEmailArgent(envoi, {
      libelle: "Facture",
      maintenant: MAINT,
      rejouable: { contactName: "prenom-nom" },
    });
    expect(d.alertes).toHaveLength(1);
    expect(d.journal).toHaveLength(0);
  });

  it("facture : message gardé SANS nom ni adresse, pour le renvoi quotidien", async () => {
    d.resultat = "indisponible";
    await envoyerEmailArgent(envoi, {
      libelle: "Autofacture 2026-0042",
      maintenant: MAINT,
      rejouable: { contactName: "prenom-nom" },
    });
    expect(d.alertes).toHaveLength(1);
    expect(String(d.alertes[0]!.message)).toMatch(/renvoyé automatiquement/);
    expect(d.journal).toHaveLength(1);
    const garde = JSON.stringify(d.journal[0]!.changes);
    expect(garde).not.toMatch(/Alice|a@b\.fr/);
    expect(garde).toContain("apporteur-releve-2026-0042");
  });
});

describe("renvoyerEmailsArgentManques", () => {
  async function panne() {
    d.resultat = "indisponible";
    await envoyerEmailArgent(envoi, {
      libelle: "Autofacture",
      maintenant: MAINT,
      rejouable: { contactName: "prenom-nom" },
    });
    d.envois.length = 0;
  }

  it("renvoie la MÊME clé de journal et les MÊMES pièces, relit le nom sur la fiche, puis referme", async () => {
    await panne();
    d.resultat = "envoye";
    expect(await renvoyerEmailsArgentManques(MAINT)).toBe(1);
    expect(d.envois).toHaveLength(1);
    expect(d.envois[0]).toMatchObject({
      gabarit: "apporteur-releve",
      destinataire: "a@b.fr",
      jobId: "apporteur-releve-2026-0042",
      attachments: envoi.attachments,
      payload: { contactName: "Alice Martin", numeroAutofacture: "2026-0042", montant: "100,00 €" },
    });
    // Le lendemain : refermé, plus rien.
    d.envois.length = 0;
    expect(await renvoyerEmailsArgentManques(MAINT)).toBe(0);
    expect(d.envois).toHaveLength(0);
  });

  it("file encore en panne : rien n'est refermé, repris le lendemain", async () => {
    await panne();
    expect(await renvoyerEmailsArgentManques(MAINT)).toBe(0);
    d.envois.length = 0;
    d.resultat = "envoye";
    expect(await renvoyerEmailsArgentManques(MAINT)).toBe(1);
  });

  it("déjà parti entre-temps (renvoi à la main) : refermé sans renvoyer", async () => {
    await panne();
    d.dejaParti.add("apporteur-releve-2026-0042");
    d.resultat = "envoye";
    expect(await renvoyerEmailsArgentManques(MAINT)).toBe(0);
    expect(d.envois).toHaveLength(0);
    expect(d.journal.some((j) => j.action === "apporteur.email_argent_renvoye")).toBe(true);
  });
});
