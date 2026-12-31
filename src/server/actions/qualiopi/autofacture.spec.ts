/**
 * Tests — émission, transmission et contestation d'une autofacture.
 *
 * 🔑 CE QUI SE TESTE ICI N'EST PAS « ÇA MARCHE », C'EST LE REFUS ET LA FRONTIÈRE.
 *
 * Une facture d'autofacturation à laquelle il manque une seule des quatre
 * conditions réglementaires est irrégulière, et sa TVA non déductible. On ne
 * l'apprend qu'au contrôle. Les tests qui comptent sont donc :
 *   · l'émission REFUSE quand une condition manque, et dit lesquelles ;
 *   · la fenêtre de contestation ne s'ouvre QUE si l'envoi est réellement parti ;
 *   · une pièce contestée ne se paie pas.
 */

import { describe, it, expect, vi, beforeEach } from "vitest";

// ADR 0060 — le verrou du dossier de session a sa propre suite
// (`src/server/qualiopi/sessions/__tests__/`) ; ici, le dossier est ouvert.
vi.mock("@/server/qualiopi/sessions/verrou-dossier-garde", () => ({
  assertDossierOuvert: async () => ({ ok: true, sessionId: null }),
  assertDossierOuvertSiRegeneration: async () => ({ ok: true, sessionId: null }),
}));

const mockLog = vi.fn();
const mockStatementFindUnique = vi.fn();
const mockStatementUpdate = vi.fn();
const mockStatementFindMany = vi.fn();
const mockDocFindFirst = vi.fn();
// 🔴 La transmission va chercher le PDF PAR IDENTIFIANT depuis le 2026-09-12.
// L'ancien `findFirst` trié par date renvoyait « la dernière autofacture de ce
// formateur » : sur un rattrapage d'août, c'était celle de septembre.
const mockDocFindUnique = vi.fn();
const mockGenerateDocument = vi.fn();
const mockEnqueueEmail = vi.fn();
const mockIdentite = vi.fn();

vi.mock("@/lib/prisma", () => ({
  prisma: {
    trainerStatement: {
      findUnique: (...a: unknown[]) => mockStatementFindUnique(...a),
      update: (...a: unknown[]) => mockStatementUpdate(...a),
      // ASSEMBLAGE S3 — émission et contestation écrivent conditionnellement
      // (`updateMany`) : même journal d'écritures, une ligne touchée.
      updateMany: async (...a: unknown[]) => {
        const r = (await mockStatementUpdate(...a)) as { count?: number } | undefined;
        return { count: r?.count ?? 1 };
      },
      findMany: (...a: unknown[]) => mockStatementFindMany(...a),
    },
    documentGenere: {
      findFirst: (...a: unknown[]) => mockDocFindFirst(...a),
      findUnique: (...a: unknown[]) => mockDocFindUnique(...a),
    },
    // 2026-09-15 — l'émission passe sous le verrou consultatif de la série
    // AXI-AUTOF (`verrou-emission-autofacture.ts`). Toujours obtenu ici.
    $transaction: async (travail: (tx: unknown) => Promise<unknown>) =>
      travail({ $queryRaw: async () => [{ acquis: true }] }),
  },
}));

vi.mock("@/server/actions/qualiopi/_guards", () => ({
  requireHabilitation: vi.fn().mockResolvedValue({ userId: "admin-uuid", role: "super_admin" }),
  logQualiopiActivity: (...a: unknown[]) => mockLog(...a),
}));

vi.mock("@/server/queue/queues", () => ({
  enqueueEmail: (...a: unknown[]) => mockEnqueueEmail(...a),
}));

vi.mock("@/server/qualiopi/documents/documents-service", () => ({
  generateDocument: (...a: unknown[]) => mockGenerateDocument(...a),
}));

vi.mock("@/server/qualiopi/documents/organisme", () => ({
  getOrganismeIdentite: () => mockIdentite(),
}));

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

import {
  contesterAutofactureAction,
  emettreAutofactureAction,
  transmettreAutofactureAction,
} from "./autofacture";

const ID = "11111111-1111-4111-8111-111111111111";

/** Un relevé validé, un formateur complet, un mandat en vigueur. */
function releve(over: Record<string, unknown> = {}): Record<string, unknown> {
  // ⚠️ `trainer` est extrait du spread : sans ça, passer `{ trainer: { siret:
  // null } }` REMPLACE tout le formateur au lieu de le surcharger, et les
  // tests mesurent un formateur vide au lieu du cas décrit.
  const { trainer: trainerOver, ...reste } = over;
  return {
    id: ID,
    statut: "valide",
    tvaRegime: "assujetti_20",
    totalTtcCents: 144_000,
    numeroFacture: null,
    autofactureAt: null,
    autofactureDocumentId: null,
    autofactureTransmiseAt: null,
    contestationAvantAt: null,
    contesteeAt: null,
    dateFacture: null,
    periodeYear: 2026,
    periodeMonth: 8,
    trainerId: "22222222-2222-4222-8222-222222222222",
    trainer: {
      nom: "Roux",
      prenom: "Camille",
      email: "camille@example.test",
      siret: "93812345600017",
      numeroTvaIntracom: "FR55938123456",
      adresseProfessionnelle: "12 rue des Alpes, 38000 Grenoble",
      mandatAutofacturationSigneAt: new Date("2026-08-01T00:00:00.000Z"),
      mandatAutofacturationRevoqueAt: null,
      ...((trainerOver as Record<string, unknown>) ?? {}),
    },
    feeLines: [
      {
        prestationType: "formation_collective",
        heures: { toNumber: () => 14 },
        montantHtCents: 120_000,
      },
    ],
    ...reste,
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  mockLog.mockResolvedValue(undefined);
  mockStatementUpdate.mockResolvedValue({});
  mockStatementFindMany.mockResolvedValue([]);
  mockDocFindFirst.mockResolvedValue({
    type: "autofacture_honoraires",
    numero: "AXI-DOC-2026-007",
    createdAt: new Date("2026-09-10T00:00:00.000Z"),
  });
  mockDocFindUnique.mockResolvedValue({
    type: "autofacture_honoraires",
    numero: "AXI-DOC-2026-007",
    createdAt: new Date("2026-09-10T00:00:00.000Z"),
  });
  mockGenerateDocument.mockResolvedValue({
    id: "doc-1",
    numero: "AXI-DOC-2026-007",
    pdfUrl: null,
    hashSha256: "a".repeat(64),
  });
  mockEnqueueEmail.mockResolvedValue({ enqueued: true });
  mockIdentite.mockResolvedValue({
    raisonSociale: "Axion-IA SAS",
    nda: "84380000000",
    qualiopi: "Q-1",
    siret: "93800000000011",
    adresseSiege: "1 place Victor Hugo, 38000 Grenoble",
    adresseExercice: "1 place Victor Hugo",
    email: "contact@axion-ia.test",
    telephone: "0400000000",
    site: "https://axion-ia.test",
    tvaIntracom: "FR11938000000",
  });
});

describe("emettreAutofactureAction — les quatre conditions", () => {
  it("émet, numérote dans la série AXI-AUTOF, et transmet", async () => {
    mockStatementFindUnique.mockResolvedValue(releve());
    const res = await emettreAutofactureAction({ statementId: ID });

    expect("data" in res).toBe(true);
    if (!("data" in res)) return;
    // 🔴 Série PROPRE : intercaler une pièce d'ACHAT dans `AXI-FACT`, la série
    // des ventes, ferait mentir la continuité que cette série doit garantir.
    expect(res.data.numero).toMatch(/^AXI-AUTOF-\d{4}-\d{3,}$/);
    expect(res.data.transmise).toBe(true);
  });

  it("🔴 REFUSE sans mandat, et le refus NOMME le geste qui le lève", async () => {
    mockStatementFindUnique.mockResolvedValue(
      releve({ trainer: { mandatAutofacturationSigneAt: null } }),
    );
    const res = await emettreAutofactureAction({ statementId: ID });
    expect("error" in res).toBe(true);
    if (!("error" in res)) return;
    expect(res.error).toMatch(/mandat/i);
    // Rien n'a été produit ni écrit : un refus qui laisse un PDF derrière lui
    // est un refus qui a émis.
    expect(mockGenerateDocument).not.toHaveBeenCalled();
    expect(mockStatementUpdate).not.toHaveBeenCalled();
  });

  it("🔴 rend TOUS les motifs à la fois, pas le premier", async () => {
    mockStatementFindUnique.mockResolvedValue(
      releve({
        statut: "brouillon",
        trainer: { mandatAutofacturationSigneAt: null, siret: null },
      }),
    );
    const res = await emettreAutofactureAction({ statementId: ID });
    expect("error" in res).toBe(true);
    if (!("error" in res)) return;
    expect(res.error).toMatch(/validé/i);
    expect(res.error).toMatch(/mandat/i);
    expect(res.error).toMatch(/SIRET/i);
  });

  it("🔴 refuse si la pièce ne dirait pas la même chose que la dette", async () => {
    // Le point de rencontre des DEUX calculs de TVA du dépôt. Émettre une pièce
    // qui réclame autre chose que ce qu'on doit fabriquerait le désaccord au
    // lieu de le constater.
    mockStatementFindUnique.mockResolvedValue(releve({ totalTtcCents: 999_999 }));
    const res = await emettreAutofactureAction({ statementId: ID });
    expect("error" in res).toBe(true);
    if (!("error" in res)) return;
    expect(res.error).toMatch(/Incohérence de montant/);
    expect(mockGenerateDocument).not.toHaveBeenCalled();
  });

  it("refuse un relevé sans ligne d'honoraires", async () => {
    mockStatementFindUnique.mockResolvedValue(releve({ feeLines: [] }));
    const res = await emettreAutofactureAction({ statementId: ID });
    expect("error" in res && res.error).toMatch(/vide/i);
  });
});

describe("🔴 la fenêtre de contestation ne s'ouvre QUE si l'envoi part", () => {
  /** Les champs écrits par le dernier `update` du relevé. */
  function dernierUpdate(): Record<string, unknown> {
    const calls = mockStatementUpdate.mock.calls;
    return (calls.at(-1)?.[0]?.data ?? {}) as Record<string, unknown>;
  }

  it("envoi parti → transmission et terme des 8 jours écrits", async () => {
    mockStatementFindUnique.mockResolvedValue(releve());
    await emettreAutofactureAction({ statementId: ID });

    const data = dernierUpdate();
    expect(data["autofactureTransmiseAt"]).toBeInstanceOf(Date);
    const terme = data["contestationAvantAt"] as Date;
    const transmise = data["autofactureTransmiseAt"] as Date;
    // Huit jours pleins, puis le reste du huitième (terme en fin de journée à Paris).
    const jours = (terme.getTime() - transmise.getTime()) / 86_400_000;
    expect(jours).toBeGreaterThanOrEqual(8);
    expect(jours).toBeLessThan(9.1);
  });

  it("🔴 e-mail GARÉ pour validation → aucune fenêtre ouverte", async () => {
    // `enqueued: true` ET `garePourValidation: true` : les deux drapeaux se
    // lisent ENSEMBLE. Un envoi garé n'est pas un envoi — poser la date
    // donnerait au formateur moins de huit jours, parfois zéro, sur un délai
    // que le contrat lui garantit.
    mockEnqueueEmail.mockResolvedValue({ enqueued: true, garePourValidation: true });
    mockStatementFindUnique.mockResolvedValue(releve());
    const res = await emettreAutofactureAction({ statementId: ID });

    expect("data" in res && res.data.transmise).toBe(false);
    for (const call of mockStatementUpdate.mock.calls) {
      const data = (call?.[0]?.data ?? {}) as Record<string, unknown>;
      expect(
        data["contestationAvantAt"],
        "une fenêtre a été ouverte sur un envoi garé",
      ).toBeUndefined();
    }
  });

  it("🔴 file d'envoi indisponible → la pièce existe, la fenêtre reste fermée", async () => {
    mockEnqueueEmail.mockResolvedValue({ enqueued: false });
    mockStatementFindUnique.mockResolvedValue(releve());
    const res = await emettreAutofactureAction({ statementId: ID });

    // L'émission RÉUSSIT — une transmission ratée n'annule pas une pièce
    // valide, elle se réessaie.
    expect("data" in res).toBe(true);
    if (!("data" in res)) return;
    expect(res.data.transmise).toBe(false);
    expect(mockStatementUpdate).toHaveBeenCalled();
  });

  it("🔑 CONTRE-TÉMOIN : l'e-mail porte bien la date limite, calculée", async () => {
    // Sans lui, les tests ci-dessus resteraient verts avec un e-mail qui dirait
    // « sous huitaine » sans jamais donner de date — le formateur devrait
    // convertir lui-même un délai qu'il est le seul à subir.
    mockStatementFindUnique.mockResolvedValue(releve());
    await emettreAutofactureAction({ statementId: ID });

    const payload = mockEnqueueEmail.mock.calls[0]?.[3] as Record<string, unknown>;
    expect(payload["contestationAvantLabel"]).toMatch(/^\d{2}\/\d{2}\/\d{4}$/);
    expect(payload["numero"]).toMatch(/^AXI-AUTOF-/);
  });

  it("le PDF est joint à l'envoi", async () => {
    mockStatementFindUnique.mockResolvedValue(releve());
    await emettreAutofactureAction({ statementId: ID });
    const opts = mockEnqueueEmail.mock.calls[0]?.[4] as Record<string, unknown>;
    const pj = opts["attachments"] as Array<{ filename: string }>;
    expect(pj?.[0]?.filename).toMatch(/^AXI-AUTOF-.*\.pdf$/);
  });
});

describe("transmettreAutofactureAction — la reprise", () => {
  it("refuse s'il n'y a rien à transmettre", async () => {
    mockStatementFindUnique.mockResolvedValue(releve());
    const res = await transmettreAutofactureAction({ statementId: ID });
    expect("error" in res && res.error).toMatch(/rien à transmettre/i);
  });

  it("refuse une seconde transmission", async () => {
    mockStatementFindUnique.mockResolvedValue(
      releve({ autofactureAt: new Date(), autofactureTransmiseAt: new Date() }),
    );
    const res = await transmettreAutofactureAction({ statementId: ID });
    expect("error" in res && res.error).toMatch(/déjà été transmise/i);
  });

  it("refuse sans adresse e-mail, en le DISANT", async () => {
    mockStatementFindUnique.mockResolvedValue(
      releve({ autofactureAt: new Date(), trainer: { email: "" } }),
    );
    const res = await transmettreAutofactureAction({ statementId: ID });
    expect("error" in res && res.error).toMatch(/adresse e-mail/i);
  });
});

describe("contesterAutofactureAction", () => {
  it("enregistre la contestation et son motif", async () => {
    mockStatementFindUnique.mockResolvedValue(
      releve({
        autofactureAt: new Date("2026-09-01T00:00:00.000Z"),
        contestationAvantAt: new Date("2100-01-01T00:00:00.000Z"),
      }),
    );
    const res = await contesterAutofactureAction({ statementId: ID, motif: "2 jours, pas 3" });
    expect("data" in res && res.data.horsDelai).toBe(false);
    const data = mockStatementUpdate.mock.calls.at(-1)?.[0]?.data as Record<string, unknown>;
    expect(data["contesteeAt"]).toBeInstanceOf(Date);
    expect(data["contestationMotif"]).toBe("2 jours, pas 3");
  });

  it("🔴 enregistre AUSSI une contestation hors délai, et le signale", async () => {
    // Passé huit jours la facture est « réputée acceptée » — cela ne fait pas
    // disparaître le désaccord. Refuser de le consigner effacerait un fait et
    // laisserait partir un virement sur une pièce contestée.
    mockStatementFindUnique.mockResolvedValue(
      releve({
        autofactureAt: new Date("2026-01-01T00:00:00.000Z"),
        contestationAvantAt: new Date("2026-01-09T00:00:00.000Z"),
      }),
    );
    const res = await contesterAutofactureAction({ statementId: ID, motif: "erreur de taux" });
    expect("data" in res && res.data.horsDelai).toBe(true);
    expect(mockStatementUpdate).toHaveBeenCalled();
  });

  it("refuse une seconde contestation", async () => {
    mockStatementFindUnique.mockResolvedValue(
      releve({ autofactureAt: new Date(), contesteeAt: new Date() }),
    );
    const res = await contesterAutofactureAction({ statementId: ID, motif: "x" });
    expect("error" in res && res.error).toMatch(/déjà enregistrée/i);
  });

  it("ASSEMBLAGE S3 — écrit seulement si aucune contestation n'est déjà posée", async () => {
    mockStatementFindUnique.mockResolvedValue(
      releve({ autofactureAt: new Date("2026-09-01T00:00:00.000Z") }),
    );
    await contesterAutofactureAction({ statementId: ID, motif: "écart d'heures" });
    const where = mockStatementUpdate.mock.calls.at(-1)?.[0]?.where as Record<string, unknown>;
    expect(where).toMatchObject({ id: ID, contesteeAt: null });
  });

  it("ASSEMBLAGE S3 — deux contestations simultanées : la seconde n'écrase pas la première", async () => {
    // Les deux ont lu `contesteeAt: null` ; la première a écrit entre-temps.
    mockStatementFindUnique.mockResolvedValue(
      releve({ autofactureAt: new Date("2026-09-01T00:00:00.000Z") }),
    );
    mockStatementUpdate.mockResolvedValueOnce({ count: 0 });
    const res = await contesterAutofactureAction({ statementId: ID, motif: "second motif" });
    expect("error" in res && res.error).toMatch(/a changé/i);
    expect(mockLog).not.toHaveBeenCalled();
  });

  it("exige un motif", async () => {
    mockStatementFindUnique.mockResolvedValue(releve({ autofactureAt: new Date() }));
    const res = await contesterAutofactureAction({ statementId: ID, motif: "" });
    expect("error" in res && res.error).toMatch(/motif/i);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// L'émission AUTOMATIQUE — ce qui se passe quand plus personne ne clique
// ─────────────────────────────────────────────────────────────────────────────

describe("🔴 l'émission automatique ne doit JAMAIS casser la validation", () => {
  it("un relevé validé sort une facture sans second clic", async () => {
    // Le contrôle humain, c'est la VALIDATION : c'est là qu'un opérateur
    // regarde l'argent, et c'est le fait générateur de la clause 4. Un second
    // clic ferait confirmer ce qui vient d'être confirmé.
    mockStatementFindUnique.mockResolvedValue(releve());
    const res = await emettreAutofactureAction({ statementId: ID });
    expect("data" in res).toBe(true);
  });

  it("🔑 un refus rend une ERREUR, jamais une exception", async () => {
    // La propriété dont dépend tout le fail-soft en amont : `transitionStatementAction`
    // appelle cette action après avoir validé, et une exception qui remonterait
    // ferait perdre une validation acquise. Un relevé validé est un fait ; le
    // perdre parce qu'un SIRET manque remplacerait un petit problème par un gros.
    mockStatementFindUnique.mockResolvedValue(releve({ trainer: { siret: null } }));
    const res = await emettreAutofactureAction({ statementId: ID });
    expect("error" in res).toBe(true);
  });

  it("🔑 une panne de PDF rend une ERREUR, jamais une exception", async () => {
    mockGenerateDocument.mockRejectedValue(new Error("rendu indisponible (test)"));
    mockStatementFindUnique.mockResolvedValue(releve());
    const res = await emettreAutofactureAction({ statementId: ID });
    expect("error" in res).toBe(true);
    if (!("error" in res)) return;
    expect(res.error).toMatch(/PDF/i);
  });

  it("🔴 un relevé DÉJÀ facturé n'en produit pas une seconde", async () => {
    // L'idempotence du cron de rattrapage repose là-dessus : il repasse toutes
    // les heures sur les relevés validés, et deux passages ne doivent jamais
    // produire deux pièces pour le même mois.
    mockStatementFindUnique.mockResolvedValue(releve({ autofactureAt: new Date() }));
    const res = await emettreAutofactureAction({ statementId: ID });
    expect("error" in res && res.error).toMatch(/déjà/i);
    expect(mockGenerateDocument).not.toHaveBeenCalled();
  });
});

describe("🔴 la pièce jointe est CELLE du relevé, jamais « la dernière »", () => {
  it("l'émission enregistre le PDF qu'elle vient de produire", async () => {
    // Sans ce lien, la transmission retrouvait le PDF par heuristique. Le cas
    // que le cron de rattrapage PRODUIT : un formateur avec deux factures, août
    // et septembre, dont l'envoi d'août a échoué. Cliquer « Transmettre » sur
    // août lui envoyait le PDF de SEPTEMBRE, avec le numéro d'août dans le
    // corps de l'e-mail — une pièce comptable fausse, partie chez un tiers.
    mockStatementFindUnique.mockResolvedValue(releve());
    await emettreAutofactureAction({ statementId: ID });

    const data = mockStatementUpdate.mock.calls
      .map((c: unknown[]) => (c[0] as { data?: Record<string, unknown> })?.data)
      .find((d) => d !== undefined && "autofactureAt" in d) as Record<string, unknown>;
    expect(data["autofactureDocumentId"]).toBe("doc-1");
  });

  it("🔴 la transmission lit le PDF PAR IDENTIFIANT, pas par date", async () => {
    mockStatementFindUnique.mockResolvedValue(releve());
    await emettreAutofactureAction({ statementId: ID });

    // C'est l'assertion qui tient le correctif : `findFirst` trié par date ne
    // doit plus servir à retrouver la pièce.
    expect(mockDocFindUnique).toHaveBeenCalled();
    const where = mockDocFindUnique.mock.calls[0]?.[0]?.where as Record<string, unknown>;
    expect(where["id"]).toBe("doc-1");
    expect(mockDocFindFirst).not.toHaveBeenCalled();
  });

  it("🔑 une reprise SANS lien enregistré part sans pièce jointe, jamais avec la mauvaise", async () => {
    // Les autofactures émises avant le 2026-09-12 n'ont pas de lien. Un e-mail
    // sans PDF se rattrape ; un e-mail portant la facture d'un autre mois, non.
    mockDocFindUnique.mockResolvedValue(null);
    mockStatementFindUnique.mockResolvedValue(
      releve({
        autofactureAt: new Date("2026-08-01T00:00:00.000Z"),
        autofactureDocumentId: null,
        numeroFacture: "AXI-AUTOF-2026-001",
      }),
    );
    await transmettreAutofactureAction({ statementId: ID });

    const opts = mockEnqueueEmail.mock.calls[0]?.[4] as Record<string, unknown>;
    expect(opts?.["attachments"]).toBeUndefined();
  });
});
