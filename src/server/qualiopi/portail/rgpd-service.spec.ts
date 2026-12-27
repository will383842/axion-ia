/**
 * Tests — rgpd-service.ts (T14 — AGENT A).
 *
 * Strategie : mock @/lib/prisma + @/lib/pii-crypto.
 */

import { describe, it, expect, vi, beforeEach } from "vitest";

// ─────────────────────────────────────────────────────────────────────────────
// Mocks
// ─────────────────────────────────────────────────────────────────────────────

// La trace durable est jugée sur Postgres (`tests/integration/emails-manuels/trace-durable.spec.ts`).
vi.mock("@/server/email-manuel/trace-effacement", () => ({
  preparerTrace: async () => [],
  preparerTraces: async () => [],
  ecrireTrace: async () => {},
  operationsTrace: () => [],
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    trainee: {
      findUnique: vi.fn(),
      update: vi.fn(),
    },
    portailAcces: {
      updateMany: vi.fn(),
    },
    coachingSession: {
      updateMany: vi.fn(),
    },
    compteRenduSeance: {
      updateMany: vi.fn(),
    },
    rgpdDemande: {
      create: vi.fn(),
      findFirst: vi.fn(() => Promise.resolve(null)),
    },
    $executeRaw: vi.fn(() => Promise.resolve(1)),
    emargementToken: {
      updateMany: vi.fn(),
    },
    emargementSignature: {
      updateMany: vi.fn(),
      findMany: vi.fn(),
      update: vi.fn(),
    },
    // Forme tableau : exécute les opérations passées (update + updateMany).
    // Forme fonction : la rappelle avec le même simulacre.
    $transaction: vi.fn(async (ops: unknown[] | ((tx: unknown) => Promise<unknown>)) => {
      if (typeof ops !== "function") return Promise.all(ops);
      return ops((await import("@/lib/prisma")).prisma);
    }),
  },
}));

vi.mock("@/server/queue/queues", () => ({
  enqueueEmail: vi.fn(() => Promise.resolve({ enqueued: true })),
}));

vi.mock("@/server/notifications", () => ({
  notify: vi.fn(() => Promise.resolve()),
}));

vi.mock("@/lib/pii-crypto", () => ({
  decryptPii: vi.fn((v: string | null) => (v === null ? null : `decrypted:${v}`)),
}));

vi.mock("@/server/qualiopi/emargement/storage", () => ({
  supprimerImageSignature: vi.fn(),
}));

vi.mock("@sentry/nextjs", () => ({ captureException: vi.fn() }));

import { prisma } from "@/lib/prisma";
import { exporterDonneesStagiaire, supprimerStagiaire, creerDemandeRgpd } from "./rgpd-service";
import { enqueueEmail } from "@/server/queue/queues";
import { notify } from "@/server/notifications";
import { supprimerImageSignature } from "@/server/qualiopi/emargement/storage";
import { COLONNES_SCELLEES } from "@/server/qualiopi/emargement/reconstruction";

const mockPrisma = prisma as unknown as {
  trainee: {
    findUnique: ReturnType<typeof vi.fn>;
    update: ReturnType<typeof vi.fn>;
  };
  portailAcces: {
    updateMany: ReturnType<typeof vi.fn>;
  };
  coachingSession: {
    updateMany: ReturnType<typeof vi.fn>;
  };
  compteRenduSeance: {
    updateMany: ReturnType<typeof vi.fn>;
  };
  rgpdDemande: {
    create: ReturnType<typeof vi.fn>;
    findFirst: ReturnType<typeof vi.fn>;
  };
  $executeRaw: ReturnType<typeof vi.fn>;
  emargementToken: { updateMany: ReturnType<typeof vi.fn> };
  emargementSignature: {
    updateMany: ReturnType<typeof vi.fn>;
    findMany: ReturnType<typeof vi.fn>;
    update: ReturnType<typeof vi.fn>;
  };
};

// ─────────────────────────────────────────────────────────────────────────────
// exporterDonneesStagiaire
// ─────────────────────────────────────────────────────────────────────────────

describe("exporterDonneesStagiaire", () => {
  beforeEach(() => vi.clearAllMocks());

  const fakeTrainee = {
    id: "t-1",
    nom: "Martin",
    prenom: "Jean",
    email: "jean@example.com",
    telephone: "0600000000",
    entreprise: "ACME",
    fonction: "DRH",
    situationHandicap: true,
    handicapDetailsChiffre: "enc:v1:aa:bb:cc",
    consentementFormation: true,
    consentementEmail: false,
    consentementVersion: "1.0",
    consentementAt: new Date("2026-01-01"),
    createdAt: new Date("2026-01-01"),
    enrollments: [],
    documents: [],
    appreciations: [],
    rgpdDemandes: [],
  };

  it("retourne un objet exporteAt + stagiaire + donnees", async () => {
    mockPrisma.trainee.findUnique.mockResolvedValue(fakeTrainee);

    const result = (await exporterDonneesStagiaire("t-1")) as Record<string, unknown>;

    expect(result["exporteAt"]).toBeDefined();
    const stagiaire = result["stagiaire"] as Record<string, unknown>;
    expect(stagiaire["nom"]).toBe("Martin");
    expect(stagiaire["email"]).toBe("jean@example.com");
  });

  it("dechiffre handicapDetailsChiffre via decryptPii", async () => {
    mockPrisma.trainee.findUnique.mockResolvedValue(fakeTrainee);

    const result = (await exporterDonneesStagiaire("t-1")) as Record<string, unknown>;

    const stagiaire = result["stagiaire"] as Record<string, unknown>;
    expect(stagiaire["handicapDetails"]).toBe("decrypted:enc:v1:aa:bb:cc");
  });

  it("retourne handicapDetails=null si champ null", async () => {
    mockPrisma.trainee.findUnique.mockResolvedValue({
      ...fakeTrainee,
      handicapDetailsChiffre: null,
    });

    const result = (await exporterDonneesStagiaire("t-1")) as Record<string, unknown>;

    const stagiaire = result["stagiaire"] as Record<string, unknown>;
    expect(stagiaire["handicapDetails"]).toBeNull();
  });

  it("retourne {} si stagiaire introuvable", async () => {
    mockPrisma.trainee.findUnique.mockResolvedValue(null);

    const result = await exporterDonneesStagiaire("t-inconnu");

    expect(result).toEqual({});
  });

  it("retourne {} en mode stub.invalid", async () => {
    const original = process.env["DATABASE_URL"];
    process.env["DATABASE_URL"] = "postgresql://stub:stub@stub.invalid:5432/stub";
    try {
      const result = await exporterDonneesStagiaire("any");
      expect(result).toEqual({});
      expect(mockPrisma.trainee.findUnique).not.toHaveBeenCalled();
    } finally {
      process.env["DATABASE_URL"] = original;
    }
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// supprimerStagiaire
// ─────────────────────────────────────────────────────────────────────────────

describe("supprimerStagiaire", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    // ⚠️ `clearAllMocks` efface les appels, pas les valeurs de retour : sans ce
    // repositionnement, la purge des images d'émargement reçoit `undefined` au
    // lieu d'un tableau et fait échouer des tests sans rapport.
    mockPrisma.emargementSignature.findMany.mockResolvedValue([]);
  });

  it("appelle prisma.trainee.update avec les champs anonymises et deletedAt", async () => {
    mockPrisma.trainee.update.mockResolvedValue({});

    await supprimerStagiaire("t-del-1");

    const call = mockPrisma.trainee.update.mock.calls[0]![0] as {
      where: { id: string };
      data: Record<string, unknown>;
    };
    expect(call.where.id).toBe("t-del-1");
    expect(call.data["nom"]).toBe("[supprime]");
    expect(call.data["prenom"]).toBe("[supprime]");
    expect(call.data["email"]).toContain("anonymise.invalid");
    expect(call.data["telephone"]).toBeNull();
    expect(call.data["handicapDetailsChiffre"]).toBeNull();
    expect(call.data["deletedAt"]).toBeInstanceOf(Date);
  });

  it("email anonymise contient le traineeId pour garantir l'unicite", async () => {
    mockPrisma.trainee.update.mockResolvedValue({});

    await supprimerStagiaire("t-del-unique-id");

    const call = mockPrisma.trainee.update.mock.calls[0]![0] as {
      data: { email: string };
    };
    expect(call.data.email).toContain("t-del-unique-id");
  });

  it("ne fait PAS de DELETE physique (utilise update)", async () => {
    mockPrisma.trainee.update.mockResolvedValue({});

    await supprimerStagiaire("t-del-2");

    expect(mockPrisma.trainee.update).toHaveBeenCalledOnce();
  });

  it("revoque les acces portail actifs du stagiaire anonymise (RGPD)", async () => {
    mockPrisma.trainee.update.mockResolvedValue({});
    mockPrisma.portailAcces.updateMany.mockResolvedValue({ count: 2 });

    await supprimerStagiaire("t-del-rgpd");

    expect(mockPrisma.portailAcces.updateMany).toHaveBeenCalledOnce();
    const call = mockPrisma.portailAcces.updateMany.mock.calls[0]![0] as {
      where: { traineeId: string; revoked: boolean };
      data: { revoked: boolean };
    };
    expect(call.where.traineeId).toBe("t-del-rgpd");
    expect(call.where.revoked).toBe(false);
    expect(call.data.revoked).toBe(true);
  });

  it("anonymise les PII coaching (CoachingSession + notes confidentielles) — RGPD art.17", async () => {
    mockPrisma.trainee.update.mockResolvedValue({});

    await supprimerStagiaire("t-del-coach");

    // CoachingSession : bénéficiaire + tuteur PII → null.
    const csCall = mockPrisma.coachingSession.updateMany.mock.calls[0]![0] as {
      where: { traineeId: string };
      data: Record<string, unknown>;
    };
    expect(csCall.where.traineeId).toBe("t-del-coach");
    expect(csCall.data["beneficiaireNom"]).toBeNull();
    expect(csCall.data["beneficiaireEmail"]).toBeNull();
    expect(csCall.data["tuteurEntrepriseNom"]).toBeNull();
    expect(csCall.data["tuteurEntrepriseEmail"]).toBeNull();
    // CompteRenduSeance : notes confidentielles du coach → null.
    const crCall = mockPrisma.compteRenduSeance.updateMany.mock.calls[0]![0] as {
      data: Record<string, unknown>;
    };
    expect(crCall.data["notesConfidentielles"]).toBeNull();
  });

  it("leve si stub.invalid", async () => {
    const original = process.env["DATABASE_URL"];
    process.env["DATABASE_URL"] = "postgresql://stub:stub@stub.invalid:5432/stub";
    try {
      await expect(supprimerStagiaire("any")).rejects.toThrow("stub DB");
    } finally {
      process.env["DATABASE_URL"] = original;
    }
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// creerDemandeRgpd
// ─────────────────────────────────────────────────────────────────────────────

describe("creerDemandeRgpd", () => {
  beforeEach(() => vi.clearAllMocks());

  it("cree une demande RGPD export avec statut demandee", async () => {
    const fakeDate = new Date("2026-06-06");
    mockPrisma.rgpdDemande.create.mockResolvedValue({
      id: "rgpd-1",
      type: "export",
      demandeAt: fakeDate,
    });

    const result = await creerDemandeRgpd("t-rgpd-1", "export");

    expect(result).toEqual({ id: "rgpd-1", type: "export", demandeAt: fakeDate });
    const call = mockPrisma.rgpdDemande.create.mock.calls[0]![0] as {
      data: Record<string, unknown>;
    };
    expect(call.data["statut"]).toBe("demandee");
    expect(call.data["traineeId"]).toBe("t-rgpd-1");
    expect(call.data["type"]).toBe("export");
  });

  it("cree une demande RGPD suppression", async () => {
    const fakeDate = new Date("2026-06-06");
    mockPrisma.rgpdDemande.create.mockResolvedValue({
      id: "rgpd-2",
      type: "suppression",
      demandeAt: fakeDate,
    });

    const result = await creerDemandeRgpd("t-rgpd-2", "suppression");

    expect(result.type).toBe("suppression");
  });

  it("demandeAt est une date recente", async () => {
    const before = Date.now();
    mockPrisma.rgpdDemande.create.mockImplementation(
      async (args: { data: { demandeAt: Date } }) => ({
        id: "rgpd-3",
        type: "export",
        demandeAt: args.data.demandeAt,
      }),
    );

    const result = await creerDemandeRgpd("t-rgpd-3", "export");
    const after = Date.now();

    expect(result.demandeAt.getTime()).toBeGreaterThanOrEqual(before);
    expect(result.demandeAt.getTime()).toBeLessThanOrEqual(after + 100);
  });

  it("🔴 une demande OUVERTE du même type existe : elle est rendue, rien n'est créé ni notifié", async () => {
    const ouverte = { id: "rgpd-ouverte", type: "export", demandeAt: new Date("2026-12-01") };
    mockPrisma.rgpdDemande.findFirst.mockResolvedValueOnce(ouverte);

    const result = await creerDemandeRgpd("t-rgpd-4", "export");

    expect(result).toEqual(ouverte);
    expect(mockPrisma.rgpdDemande.create).not.toHaveBeenCalled();
    expect(enqueueEmail).not.toHaveBeenCalled();
    expect(notify).not.toHaveBeenCalled();
    // Même personne, même type, encore ouverte : une demande traitée ou refusée
    // n'empêche jamais d'en déposer une nouvelle.
    const lecture = mockPrisma.rgpdDemande.findFirst.mock.calls[0]![0] as { where: unknown };
    expect(lecture.where).toEqual({ traineeId: "t-rgpd-4", type: "export", statut: "demandee" });
    // Lecture et création sous le même verrou : le double clic est couvert aussi.
    const ordre = mockPrisma.$executeRaw.mock.invocationCallOrder[0]!;
    expect(ordre).toBeLessThan(mockPrisma.rgpdDemande.findFirst.mock.invocationCallOrder[0]!);
  });

  it("leve si stub.invalid", async () => {
    const original = process.env["DATABASE_URL"];
    process.env["DATABASE_URL"] = "postgresql://stub:stub@stub.invalid:5432/stub";
    try {
      await expect(creerDemandeRgpd("any", "export")).rejects.toThrow("stub DB");
    } finally {
      process.env["DATABASE_URL"] = original;
    }
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// Émargement — oublis O1 (export) et O2 (effacement + purge R2)
// ─────────────────────────────────────────────────────────────────────────────

const mockSupprimerImage = supprimerImageSignature as unknown as ReturnType<typeof vi.fn>;

describe("RGPD — signatures d'émargement", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    // ⚠️ `clearAllMocks` efface les appels, pas les valeurs de retour.
    mockPrisma.emargementSignature.findMany.mockResolvedValue([]);
    mockPrisma.emargementSignature.updateMany.mockResolvedValue({ count: 0 });
    mockPrisma.emargementSignature.update.mockResolvedValue({});
    mockPrisma.emargementToken.updateMany.mockResolvedValue({ count: 0 });
    mockPrisma.trainee.update.mockResolvedValue({});
    mockPrisma.portailAcces.updateMany.mockResolvedValue({ count: 0 });
    mockPrisma.coachingSession.updateMany.mockResolvedValue({ count: 0 });
    mockPrisma.compteRenduSeance.updateMany.mockResolvedValue({ count: 0 });
    mockSupprimerImage.mockResolvedValue(undefined);
  });

  it("🔴 l'export REMONTE les signatures — l'`include` est une liste blanche", async () => {
    mockPrisma.trainee.findUnique.mockResolvedValue({
      id: "t1",
      nom: "Dupont",
      prenom: "Alice",
      email: "a@b.test",
      handicapDetailsChiffre: null,
      enrollments: [],
      documents: [],
      appreciations: [],
      rgpdDemandes: [],
      coachingSessions: [],
    });

    await exporterDonneesStagiaire("t1");

    const arg = mockPrisma.trainee.findUnique.mock.calls[0]![0] as {
      include: { enrollments: { include: Record<string, unknown> } };
    };
    expect(arg.include.enrollments.include["emargementSignatures"]).toBe(true);
    expect(arg.include.enrollments.include["emargementTokens"]).toBeDefined();
  });

  it("l'export ne remonte JAMAIS l'empreinte du jeton", async () => {
    mockPrisma.trainee.findUnique.mockResolvedValue({
      id: "t1",
      nom: "D",
      prenom: "A",
      email: "a@b.test",
      handicapDetailsChiffre: null,
      enrollments: [],
      documents: [],
      appreciations: [],
      rgpdDemandes: [],
      coachingSessions: [],
    });
    await exporterDonneesStagiaire("t1");

    const arg = mockPrisma.trainee.findUnique.mock.calls[0]![0] as {
      include: {
        enrollments: { include: { emargementTokens: { select: Record<string, unknown> } } };
      };
    };
    const select = arg.include.enrollments.include.emargementTokens.select;
    expect(select["tokenHash"]).toBeUndefined();
    expect(select["expiresAt"]).toBe(true);
  });

  it("🔴 l'effacement NE TOUCHE À AUCUNE colonne scellée — sinon la chaîne devient « falsifiée »", async () => {
    // ⚠️ Ce test assertait exactement le bug : il EXIGEAIT que `signataireEmail`,
    // `ipHash` et `userAgentSha256` soient mis à `null`. Les trois sont dans le
    // tuple haché. Après toute demande d'article 17, `verifierChaine` rendait
    // donc `empreinte_invalide` sur chaque signature du stagiaire — le verdict
    // « ces feuilles ont été modifiées après coup », dans un dossier de contrôle,
    // sur des pièces intactes.
    //
    // L'assertion porte sur la LISTE des colonnes scellées plutôt que sur trois
    // noms : le jour où le tuple en gagne une, ce test la protège sans qu'on ait
    // à y penser.
    await supprimerStagiaire("t1");

    const ecritures = [
      ...mockPrisma.emargementSignature.updateMany.mock.calls,
      // La purge des images écrit elle aussi sur la table : `signatureKey` et
      // `imagePurgeeAt` sont hors tuple, et doivent le rester.
      ...mockPrisma.emargementSignature.update.mock.calls,
    ].map((c) => (c[0] as { data: Record<string, unknown> }).data);
    const colonnesEcrites = ecritures.flatMap((d) => Object.keys(d));
    expect(colonnesEcrites.filter((c) => COLONNES_SCELLEES.includes(c as never))).toEqual([]);
  });

  it("l'effacement RÉVOQUE les jetons encore vivants", async () => {
    // Un lien valide survivant permettrait de signer au nom d'une personne
    // pourtant « supprimée ».
    await supprimerStagiaire("t1");
    const arg = mockPrisma.emargementToken.updateMany.mock.calls[0]![0] as {
      where: Record<string, unknown>;
    };
    expect(arg.where["revokedAt"]).toBeNull();
  });

  it("🔴 l'effacement SUPPRIME les images sur R2 — l'oubli O2", async () => {
    mockPrisma.emargementSignature.findMany.mockResolvedValue([
      { id: "s1", signatureKey: "emargement/2026/signatures/a.png" },
      { id: "s2", signatureKey: "emargement/2026/signatures/b.png" },
    ]);

    await supprimerStagiaire("t1");

    expect(mockSupprimerImage).toHaveBeenCalledTimes(2);
    expect(mockPrisma.emargementSignature.update).toHaveBeenCalledTimes(2);
  });

  it("ne pose `imagePurgeeAt` que si la suppression a RÉUSSI", async () => {
    // Le poser d'office ferait croire à un effacement qui n'a pas eu lieu —
    // pire que pas d'effacement, puisque plus personne n'irait vérifier.
    mockPrisma.emargementSignature.findMany.mockResolvedValue([
      { id: "s1", signatureKey: "emargement/2026/signatures/a.png" },
    ]);
    mockSupprimerImage.mockRejectedValue(new Error("R2 500"));

    await expect(supprimerStagiaire("t1")).rejects.toThrow(/incomplet/);

    expect(mockPrisma.emargementSignature.update).not.toHaveBeenCalled();
  });

  it("🔴 LÈVE si une purge échoue — sinon la demande passe en « traitée » et le rejeu devient impossible", async () => {
    // Avaler l'échec faisait retourner normalement, donc marquer la demande RGPD
    // « traitée » — et le garde qui exige « demandée » rendait tout rejeu
    // impossible. L'image restait 5 ans, et rien ne balaie `imagePurgeeAt`.
    mockPrisma.emargementSignature.findMany.mockResolvedValue([
      { id: "s1", signatureKey: "emargement/2026/signatures/a.png" },
    ]);
    mockSupprimerImage.mockRejectedValue(new Error("R2 500"));

    await expect(supprimerStagiaire("t1")).rejects.toThrow();
  });

  it("un échec sur une image n'empêche pas de tenter les suivantes", async () => {
    mockPrisma.emargementSignature.findMany.mockResolvedValue([
      { id: "s1", signatureKey: "emargement/2026/signatures/a.png" },
      { id: "s2", signatureKey: "emargement/2026/signatures/b.png" },
    ]);
    mockSupprimerImage.mockRejectedValueOnce(new Error("R2 500")).mockResolvedValue(undefined);

    await expect(supprimerStagiaire("t1")).rejects.toThrow();

    // Les deux ont été tentées, la seconde a réussi : le rejeu ne reprendra que
    // ce qui reste, grâce au filtre `imagePurgeeAt: null`.
    expect(mockSupprimerImage).toHaveBeenCalledTimes(2);
    expect(mockPrisma.emargementSignature.update).toHaveBeenCalledTimes(1);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// creerDemandeRgpd — notification des deux parties (2026-08-13)
// ─────────────────────────────────────────────────────────────────────────────
//
// Ce que ces tests protègent : avant cette date, déposer une demande RGPD
// depuis le portail ne déclenchait RIEN. Ni accusé à la personne, ni alerte à
// l'équipe. La demande pouvait dormir jusqu'à ce que la personne saisisse la
// CNIL — le délai de réponse étant d'un mois à compter du dépôt.

describe("creerDemandeRgpd — prévient les deux parties", () => {
  const DEPOT = new Date("2026-08-13T09:00:00.000Z");

  beforeEach(() => {
    vi.clearAllMocks();
    mockPrisma.rgpdDemande.create.mockResolvedValue({
      id: "rgpd-notif-1",
      type: "suppression",
      demandeAt: DEPOT,
    });
    mockPrisma.trainee.findUnique.mockResolvedValue({
      email: "jean@exemple.fr",
      nom: "Dupont",
      prenom: "Jean",
    });
  });

  it("envoie un accusé de réception à la personne", async () => {
    await creerDemandeRgpd("t-1", "suppression");

    expect(enqueueEmail).toHaveBeenCalledTimes(1);
    const [gabarit, destinataire, , charge] = vi.mocked(enqueueEmail).mock.calls[0]!;
    expect(gabarit).toBe("rgpd-demande-recue");
    expect(destinataire).toBe("jean@exemple.fr");
    expect(charge).toMatchObject({ type: "suppression", reference: "rgpd-notif-1" });
  });

  it("ALERTE l'équipe avec l'échéance légale calculée", async () => {
    // Sans cette alerte, personne n'apprend l'existence de la demande : c'est
    // le défaut d'origine, et le plus coûteux des deux.
    await creerDemandeRgpd("t-1", "suppression");

    expect(notify).toHaveBeenCalledTimes(1);
    const evenement = vi.mocked(notify).mock.calls[0]![0] as {
      category: string;
      payload: Record<string, unknown>;
    };
    expect(evenement.category).toBe("RGPD_REQUEST_SUBMITTED");
    // Dépôt le 13 août + 30 jours = 12 septembre.
    expect(String(evenement.payload.echeance)).toContain("septembre");
    // La référence est ce qui rend la demande TRAITABLE sans identité.
    expect(evenement.payload.demandeId).toBe("rgpd-notif-1");
  });

  it("🔴 l'identité part MASQUÉE — cette alerte sort de l'UE", async () => {
    // 🔴 Constat `D5-5-06`. Ce test exigeait auparavant
    // `traineeEmail === "jean@exemple.fr"` et `traineeNom === "Jean Dupont"` :
    // il **entérinait le défaut**. Corriger le service l'aurait fait rougir,
    // c'est-à-dire que la garde rendait le correctif douloureux et poussait à
    // « ajuster » plutôt qu'à relire. Réécrit, pas contourné.
    //
    // Ce que le défaut valait : la catégorie est routée vers Telegram, hors UE.
    // Exercer un droit RGPD expédiait donc l'identité du demandeur hors de
    // l'Union **à l'occasion même de la demande**.
    await creerDemandeRgpd("t-1", "suppression");

    const payload = vi.mocked(notify).mock.calls[0]![0]!.payload as Record<string, unknown>;
    expect(payload["traineeNomMasque"]).toBe("J. D.");
    expect(payload["traineeEmailMasque"]).toBe("j****@exemple.fr");
  });

  it("🔴 AUCUNE valeur brute ne subsiste ailleurs dans le payload", async () => {
    // Témoin de la RÉDACTION, pas des deux champs : masquer `traineeNomMasque`
    // pendant qu'un autre champ recopierait l'adresse ne protégerait rien, et
    // les deux assertions ci-dessus passeraient quand même. On regarde donc le
    // payload ENTIER, sérialisé.
    await creerDemandeRgpd("t-1", "suppression");

    const brut = JSON.stringify(vi.mocked(notify).mock.calls[0]![0]!.payload);
    expect(brut, "l'adresse en clair est encore quelque part").not.toContain("jean@exemple.fr");
    expect(brut, "le nom en clair est encore quelque part").not.toContain("Jean Dupont");
  });

  it("rend quand même la demande si une notification échoue", async () => {
    // La demande est DÉJÀ enregistrée quand on notifie. Faire échouer l'action
    // remplacerait un défaut silencieux par une perte franche : la personne
    // croirait sa demande refusée alors qu'elle est en base.
    vi.mocked(notify).mockRejectedValueOnce(new Error("telegram muet"));

    const resultat = await creerDemandeRgpd("t-1", "suppression");
    expect(resultat.id).toBe("rgpd-notif-1");
  });

  it("ne tente rien si le stagiaire n'a pas d'adresse connue", async () => {
    mockPrisma.trainee.findUnique.mockResolvedValue(null);

    const resultat = await creerDemandeRgpd("t-1", "export");
    expect(resultat.id).toBe("rgpd-notif-1");
    expect(enqueueEmail).not.toHaveBeenCalled();
    expect(notify).not.toHaveBeenCalled();
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// Export art. 15 — la précision de santé rangée dans une réponse
// ─────────────────────────────────────────────────────────────────────────────

describe("exporterDonneesStagiaire — précision chiffrée dans un positionnement", () => {
  beforeEach(() => vi.clearAllMocks());

  const traineeAvecPositionnement = (reponses: Record<string, unknown>) => ({
    id: "t-9",
    nom: "N",
    prenom: "P",
    email: "p@example.com",
    telephone: null,
    entreprise: null,
    fonction: null,
    situationHandicap: false,
    handicapDetailsChiffre: null,
    consentementFormation: true,
    consentementEmail: false,
    consentementVersion: null,
    consentementAt: null,
    createdAt: new Date("2026-07-01"),
    enrollments: [
      {
        id: "e-9",
        questionnaires: [
          { id: "q-9", type: "positionnement", reponses },
          { id: "q-10", type: "satisfaction_chaud", reponses: { commentaire: "Bien" } },
        ],
      },
    ],
    documents: [],
    appreciations: [],
    rgpdDemandes: [],
    coachingSessions: [],
  });

  it("🔴 T6 — restitue `detailAdaptation` DÉCHIFFRÉ, et aucun `enc:v1:` issu d'un questionnaire", async () => {
    const { decryptPii } = await import("@/lib/pii-crypto");
    vi.mocked(decryptPii).mockImplementation(((v: string | null) =>
      v === "enc:v1:11:22:33" ? "Texte de la personne" : v) as never);
    mockPrisma.trainee.findUnique.mockResolvedValue(
      traineeAvecPositionnement({
        besoinAdaptation: true,
        detailAdaptationChiffre: "enc:v1:11:22:33",
      }),
    );

    const resultat = (await exporterDonneesStagiaire("t-9")) as {
      inscriptions: Array<{
        questionnaires: Array<{ id: string; reponses: Record<string, unknown> }>;
      }>;
    };

    const inscriptions = JSON.stringify(resultat.inscriptions);
    expect(inscriptions).not.toContain("enc:v1:");
    expect(inscriptions).not.toContain("detailAdaptationChiffre");
    const positionnement = resultat.inscriptions[0]!.questionnaires[0]!;
    expect(positionnement.reponses).toEqual({
      besoinAdaptation: true,
      detailAdaptation: "Texte de la personne",
    });
    // Les autres questionnaires sont restitués tels quels.
    expect(resultat.inscriptions[0]!.questionnaires[1]!.reponses).toEqual({ commentaire: "Bien" });
  });

  it("un ancien positionnement encore EN CLAIR est restitué tel quel", async () => {
    mockPrisma.trainee.findUnique.mockResolvedValue(
      traineeAvecPositionnement({ besoinAdaptation: true, detailAdaptation: "Rampe" }),
    );

    const resultat = (await exporterDonneesStagiaire("t-9")) as {
      inscriptions: Array<{ questionnaires: Array<{ reponses: Record<string, unknown> }> }>;
    };

    expect(resultat.inscriptions[0]!.questionnaires[0]!.reponses).toEqual({
      besoinAdaptation: true,
      detailAdaptation: "Rampe",
    });
  });
});
