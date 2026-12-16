import { beforeEach, describe, expect, it, vi } from "vitest";

const d = vi.hoisted(() => ({
  resultat: "envoye" as string,
  envois: [] as Array<Record<string, unknown>>,
  alertes: [] as Array<Record<string, unknown>>,
  journal: [] as Array<{ action: string; targetId: string; changes: Record<string, unknown> }>,
  dejaParti: new Set<string>(),
  console: [] as Array<Record<string, unknown>>,
  alerteRend: true,
}));
vi.mock("@/server/qualiopi/alertes/alertes-service", () => ({
  creerOuDedup: vi.fn(async (a: Record<string, unknown>) => void d.console.push(a)),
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
  alerteInterne: vi.fn(async (a: Record<string, unknown>) => {
    d.alertes.push(a);
    return d.alerteRend;
  }),
}));
vi.mock("../commissions", () => ({ dejaEnvoye: vi.fn(async (j: string) => d.dejaParti.has(j)) }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    apporteurReseau: {
      findUnique: vi.fn(async () => ({ prenom: "Alice", nom: "Martin", email: "a@b.fr" })),
    },
    activityLog: {
      create: vi.fn(async (a: { data: (typeof d.journal)[number] }) => void d.journal.push(a.data)),
      findMany: vi.fn(
        async (a: {
          where: { action: string; createdAt?: { gte?: Date; lt?: Date } };
          skip?: number;
          take?: number;
        }) => {
          const c = a.where.createdAt;
          const lignes = d.journal.filter((j) => {
            const t = (j as { createdAt?: Date }).createdAt;
            return (
              j.action === a.where.action &&
              (!c || !t || ((!c.gte || t >= c.gte) && (!c.lt || t < c.lt)))
            );
          });
          const debut = a.skip ?? 0;
          return lignes.slice(debut, a.take ? debut + a.take : undefined);
        },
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
  d.console.length = 0;
  d.alerteRend = true;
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

describe("l'alerte ne dépend pas de la file d'e-mails (défaut 1)", () => {
  it("file en panne : l'alerte est tout de même enregistrée dans la console (Postgres)", async () => {
    d.resultat = "indisponible";
    d.alerteRend = false; // l'alerte par e-mail échoue de la même façon
    await envoyerEmailArgent(envoi, { libelle: "Autofacture", maintenant: MAINT });
    expect(d.console).toHaveLength(1);
    expect(d.console[0]).toMatchObject({
      code: "apporteur_email_argent_non_parti",
      metadata: { cleEnvoi: "alerte-envoi-non-parti-apporteur-releve-2026-0042" },
    });
    // `cible_id` est un UUID : « APP1 » n'en est pas un, donc pas de cibleId.
    expect(d.console[0]).not.toHaveProperty("cibleId");
  });
});

describe("l'alerte désigne l'apporteur (défaut 5)", () => {
  it("entité « présentation » : la cible est l'apporteur donné, avec le lien de sa fiche", async () => {
    d.resultat = "indisponible";
    await envoyerEmailArgent(
      { ...envoi, entityType: "PresentationEntreprise", entityId: "PRES1" },
      { libelle: "Manquement", maintenant: MAINT, apporteurId: "APP9" },
    );
    expect(d.alertes[0]).toMatchObject({ cibleId: "APP9", chemin: "apporteurs/APP9" });
  });
});

describe("renvoi abandonné et famine (défauts 6 et 7)", () => {
  const garde = (jobId: string, createdAt: Date) => ({
    action: "apporteur.email_argent_a_renvoyer",
    targetId: "APP1",
    createdAt,
    changes: { gabarit: "apporteur-releve", jobId, payload: {}, attachments: [] },
  });

  it("au-delà de 30 jours sans être parti : une alerte finale « à faire à la main »", async () => {
    d.journal.push(garde("vieux", new Date("2026-10-20T08:00:00Z")) as never);
    await renvoyerEmailsArgentManques(MAINT);
    expect(d.envois).toHaveLength(0);
    expect(d.alertes).toHaveLength(1);
    expect(d.alertes[0]).toMatchObject({
      jobId: "alerte-renvoi-abandonne-vieux",
      titre: expect.stringMatching(/abandonn/i),
    });
  });

  it("les gardes closes ne prennent pas la place des suivantes", async () => {
    for (let i = 0; i < 100; i++) {
      d.journal.push(garde(`clos-${i}`, new Date("2026-11-20T08:00:00Z")) as never);
      d.journal.push({
        action: "apporteur.email_argent_renvoye",
        targetId: "APP1",
        changes: { jobId: `clos-${i}` },
      } as never);
    }
    d.journal.push(garde("recent", new Date("2026-12-03T08:00:00Z")) as never);
    expect(await renvoyerEmailsArgentManques(MAINT)).toBe(1);
    expect(d.envois[0]).toMatchObject({ jobId: "recent" });
  });
});
