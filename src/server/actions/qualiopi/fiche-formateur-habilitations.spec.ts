/**
 * Gardes — « habilitation DÉCLARABLE » : ce qu'une pièce imprimée a le droit
 * d'annoncer au titre de l'indicateur 21.
 *
 * 🔴 Vérification du plan Qualiopi (2026-08-19, défaut A). Le 2026-08-17, la
 * dé-habilitation est passée d'un `deleteMany` à un horodatage
 * (`TrainerHabilitation.retireAt`) : la ligne SUBSISTE en base. Le lot A5 avait
 * par ailleurs ajouté un filtre `formation.statut != archive` — mais sur UN SEUL
 * des générateurs de la fiche formateur.
 *
 * Résultat mesuré avant ce spec :
 *   - `verserFicheFormateurAction` (documents.ts, pièce VERSÉE au registre) :
 *     filtre `archive`, PAS `retireAt` → déclare des habilitations RETIRÉES ;
 *   - `genererCvFormateurAction` (exports-pdf.ts, export direct) : AUCUN filtre
 *     → c'est le défaut initial d'A5, resté ouvert sur l'autre bouton du même écran ;
 *   - `genererListeFormateursAction` (documents.ts, liste des intervenants) :
 *     compte `retireAt: null` mais résout les intitulés SANS filtre `archive`.
 *
 * Deux pièces du même dossier pouvaient donc se contredire, dans les deux sens —
 * littéralement le défaut F11 que le commentaire de `documents.ts` dit avoir soldé.
 *
 * Ces tests assertent le `where` EXACT : une simple recopie du filtre dans trois
 * fichiers reproduirait le défaut à la première divergence, c'est la duplication
 * qui est la cause. Le `where` doit venir d'UNE définition partagée.
 */

import { describe, it, expect, vi, beforeEach } from "vitest";

// ADR 0060 — le verrou du dossier de session a sa propre suite
// (`src/server/qualiopi/sessions/__tests__/`) ; ici, le dossier est ouvert.
vi.mock("@/server/qualiopi/sessions/verrou-dossier-garde", () => ({
  assertDossierOuvert: async () => ({ ok: true, sessionId: null }),
  assertDossierOuvertSiRegeneration: async () => ({ ok: true, sessionId: null }),
}));

// ─────────────────────────────────────────────────────────────────────────────
// Mocks (hoistés par Vitest — déclarés avant les imports sous test)
// ─────────────────────────────────────────────────────────────────────────────

const mockTrainerFindUnique = vi.fn();
const mockTrainerFindMany = vi.fn();
const mockTrainerUpdate = vi.fn();
const mockHabilitationFindMany = vi.fn();
const mockDevelopmentActionFindMany = vi.fn();
const mockTrainerDocumentCount = vi.fn();
const mockTrainerDocumentGroupBy = vi.fn();
const mockTrainerDocumentFindMany = vi.fn();
const mockFormationFindMany = vi.fn();
// Remplacement de la fiche (2026-10-13) : fiches précédentes, journal des
// versements, auteur nommé, et la transaction qui écrit le tout d'un bloc.
const mockDocumentGenereFindMany = vi.fn();
const mockDocumentGenereUpdateMany = vi.fn();
const mockActivityLogFindMany = vi.fn();
const mockAdminUserFindUnique = vi.fn();
const mockTransaction = vi.fn();

vi.mock("@/lib/prisma", () => ({
  prisma: {
    documentGenere: {
      findMany: (...a: unknown[]) => mockDocumentGenereFindMany(...a),
      updateMany: (...a: unknown[]) => mockDocumentGenereUpdateMany(...a),
    },
    activityLog: {
      findMany: (...a: unknown[]) => mockActivityLogFindMany(...a),
    },
    adminUser: {
      findUnique: (...a: unknown[]) => mockAdminUserFindUnique(...a),
    },
    $transaction: (...a: unknown[]) => mockTransaction(...a),
    trainer: {
      findUnique: (...a: unknown[]) => mockTrainerFindUnique(...a),
      findMany: (...a: unknown[]) => mockTrainerFindMany(...a),
      update: (...a: unknown[]) => mockTrainerUpdate(...a),
    },
    trainerHabilitation: {
      findMany: (...a: unknown[]) => mockHabilitationFindMany(...a),
    },
    trainerDevelopmentAction: {
      findMany: (...a: unknown[]) => mockDevelopmentActionFindMany(...a),
    },
    trainerDocument: {
      count: (...a: unknown[]) => mockTrainerDocumentCount(...a),
      groupBy: (...a: unknown[]) => mockTrainerDocumentGroupBy(...a),
      findMany: (...a: unknown[]) => mockTrainerDocumentFindMany(...a),
    },
    formation: {
      findMany: (...a: unknown[]) => mockFormationFindMany(...a),
    },
  },
}));

vi.mock("@/server/actions/qualiopi/_guards", () => ({
  requireAdminWrite: vi.fn().mockResolvedValue({ userId: "admin-uuid", role: "super_admin" }),
  // La fiche versée est un acte ENGAGEANT : elle passe par `requireHabilitation`,
  // pas par `requireAdminWrite`. Mocker les deux évite un spec qui rougirait sur
  // l'authentification au lieu de rougir sur le `where`.
  requireHabilitation: vi.fn().mockResolvedValue({ userId: "admin-uuid", role: "super_admin" }),
  requireAdminDelete: vi.fn().mockResolvedValue({ userId: "admin-uuid", role: "super_admin" }),
  logQualiopiActivity: vi.fn().mockResolvedValue(undefined),
}));

const mockGenerateDocument = vi.fn();
vi.mock("@/server/qualiopi/documents/documents-service", () => ({
  generateDocument: (...a: unknown[]) => mockGenerateDocument(...a),
}));

const mockRenderPdfToBuffer = vi.fn();
vi.mock("@/server/qualiopi/documents/render", () => ({
  renderPdfToBuffer: (...a: unknown[]) => mockRenderPdfToBuffer(...a),
}));

const mockGetOrganismeIdentite = vi.fn();
vi.mock("@/server/qualiopi/documents/organisme", () => ({
  getOrganismeIdentite: () => mockGetOrganismeIdentite(),
}));

vi.mock("@/server/qualiopi/config/site-settings", () => ({
  getQualiopiConfig: vi.fn().mockResolvedValue(""),
}));

// ─────────────────────────────────────────────────────────────────────────────
// Modules sous test
// ─────────────────────────────────────────────────────────────────────────────

import { verserFicheFormateurAction, genererListeFormateursAction } from "./documents";
import { logQualiopiActivity } from "@/server/actions/qualiopi/_guards";
import { genererCvFormateurAction } from "./exports-pdf";

// ─────────────────────────────────────────────────────────────────────────────
// Fixtures
// ─────────────────────────────────────────────────────────────────────────────

const TRAINER_ID = "d1234567-89ab-cdef-0123-456789abcdef";

const IDENTITE = {
  raisonSociale: "Axion-IA SAS",
  nda: "84381100438",
  qualiopi: null,
  siret: "12345678900011",
  adresseSiege: "1 rue de la Paix, 75001 Paris",
  adresseExercice: "1 rue de la Paix, 75001 Paris",
  email: "contact@axion-ia.com",
  telephone: "+33 1 23 45 67 89",
  site: "https://axion-ia.com",
};

function makeTrainer(overrides: Record<string, unknown> = {}) {
  return {
    id: TRAINER_ID,
    actif: true,
    nom: "Durand",
    prenom: "Claire",
    email: "claire@axion-ia.com",
    telephone: "+33 6 00 00 00 00",
    statut: "salarie",
    cvUrl: null,
    domainesCompetences: ["IA générative"],
    formationsHabilitees: [],
    dateEmbauche: new Date("2024-01-01T00:00:00Z"),
    sousTraitantNda: null,
    adresseProfessionnelle: null,
    sousTraitantVerifieAt: null,
    ...overrides,
  };
}

/**
 * Le `where` que TOUTE pièce imprimée doit poser : ni habilitation retirée
 * (`retireAt`), ni formation retirée du catalogue (`archive`).
 * Écrit ici en dur, VOLONTAIREMENT : un test qui importerait la constante du
 * code sous test ne vérifierait plus que le code est d'accord avec lui-même.
 */
const WHERE_DECLARABLE_ATTENDU = {
  trainerId: TRAINER_ID,
  retireAt: null,
  formation: { statut: { not: "archive" } },
};

/** Un CV source validé, tel qu'il est rangé en base. */
function cvSource(over: Record<string, unknown> = {}) {
  return {
    trainerId: TRAINER_ID,
    type: "cv",
    statutValidation: "valide",
    fichierUrl: "https://drive.example/cv.pdf",
    dateExpiration: null,
    ...over,
  };
}

/**
 * Pose l'ÉTAT de la base — les CV validés du formateur — sous les trois formes
 * de lecture qu'un producteur peut employer (`count`, `groupBy`, `findMany`).
 * Le mock n'évalue aucun `where` : chaque ligne posée ici est un CV validé en
 * base, et c'est au code sous test de juger s'il PROUVE quelque chose. On
 * asserte donc ce que la pièce IMPRIME, pas la forme de la requête.
 */
function poserCvValides(rows: Array<Record<string, unknown>>): void {
  mockTrainerDocumentFindMany.mockResolvedValue(rows);
  mockTrainerDocumentCount.mockResolvedValue(rows.length);
  mockTrainerDocumentGroupBy.mockResolvedValue(
    rows.length > 0 ? [{ trainerId: TRAINER_ID, _count: { _all: rows.length } }] : [],
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  mockGetOrganismeIdentite.mockResolvedValue(IDENTITE);
  mockGenerateDocument.mockResolvedValue({ id: "doc-uuid", numero: "AXI-FORM-2026-001" });
  mockRenderPdfToBuffer.mockResolvedValue({ buffer: Buffer.from("pdf") });
  mockTrainerFindUnique.mockResolvedValue(makeTrainer());
  mockHabilitationFindMany.mockResolvedValue([{ formation: { titre: "IA opérationnelle" } }]);
  mockDevelopmentActionFindMany.mockResolvedValue([]);
  poserCvValides([cvSource()]);
  mockTrainerUpdate.mockResolvedValue({});
  mockFormationFindMany.mockResolvedValue([]);
  mockTrainerFindMany.mockResolvedValue([]);
  // Par défaut : un PREMIER versement — aucune fiche précédente, journal vide.
  mockDocumentGenereFindMany.mockResolvedValue([]);
  mockDocumentGenereUpdateMany.mockResolvedValue({ count: 0 });
  mockActivityLogFindMany.mockResolvedValue([]);
  mockAdminUserFindUnique.mockResolvedValue({ name: "Williams Jullin" });
  mockTransaction.mockImplementation((ops: Array<Promise<unknown>>) => Promise.all(ops));
});

// ─────────────────────────────────────────────────────────────────────────────
// Producteur 1 — la fiche VERSÉE au registre (documents.ts)
// ─────────────────────────────────────────────────────────────────────────────

describe("verserFicheFormateurAction — habilitations déclarables", () => {
  it("n'interroge QUE les habilitations actives sur une formation au catalogue", async () => {
    await verserFicheFormateurAction({ trainerId: TRAINER_ID });

    expect(mockHabilitationFindMany).toHaveBeenCalledTimes(1);
    expect(mockHabilitationFindMany.mock.calls[0]?.[0]).toMatchObject({
      where: WHERE_DECLARABLE_ATTENDU,
    });
  });

  it("ne franchit pas la garde « fiche vide » si TOUTES les habilitations sont retirées et qu'il n'y a ni compétence ni CV source", async () => {
    // Une habilitation retirée n'est plus déclarable : la requête filtrée ne
    // remonte rien. La fiche ne documenterait alors AUCUNE maîtrise.
    mockHabilitationFindMany.mockResolvedValue([]);
    mockTrainerFindUnique.mockResolvedValue(makeTrainer({ domainesCompetences: [] }));
    poserCvValides([]);

    const r = await verserFicheFormateurAction({ trainerId: TRAINER_ID });

    expect(r).toHaveProperty("error");
    expect(mockGenerateDocument).not.toHaveBeenCalled();
  });

  it("dégrade proprement : habilitations toutes retirées mais compétences saisies → la fiche sort", async () => {
    mockHabilitationFindMany.mockResolvedValue([]);
    poserCvValides([]);

    const r = await verserFicheFormateurAction({ trainerId: TRAINER_ID });

    expect(r).toHaveProperty("data");
    expect(mockGenerateDocument).toHaveBeenCalledTimes(1);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// 🔴 2026-10-13 — « Remplacer la fiche au dossier » ne remplaçait rien.
//
// Le bouton versait une nouvelle pièce `cv_formateur` (AXI-DOC-2026-047) et
// laissait l'ancienne (AXI-DOC-2026-022) en vigueur : les deux s'affichaient à
// l'indicateur 21 du mode auditeur et partaient ensemble dans le dossier ZIP,
// en se contredisant.
//
// ⚠️ Une fiche `cv_formateur` ne porte AUCUNE colonne qui la relie à son
// formateur. Les seuls liens écrits sont : `Trainer.cvUrl` (l'id de la dernière
// fiche), le journal `qualiopi.formateur.fiche.versee` (formateur + id de la
// pièce) et, depuis ce correctif, `metadata.trainerId`. On n'annule QUE ce que
// l'un de ces trois liens désigne — jamais « toutes les fiches du registre ».
// ─────────────────────────────────────────────────────────────────────────────

describe("🔴 verserFicheFormateurAction — la nouvelle fiche REMPLACE les précédentes", () => {
  const DOC_022 = "0a000000-0000-4000-8000-000000000022";
  const DOC_047 = "0a000000-0000-4000-8000-000000000047";
  const NOUVELLE = { id: "0a000000-0000-4000-8000-000000000048", numero: "AXI-DOC-2026-048" };
  const CV_URL_047 = `https://axion-ia.com/api/qualiopi/documents/${DOC_047}`;

  beforeEach(() => {
    mockGenerateDocument.mockResolvedValue(NOUVELLE);
    mockTrainerFindUnique.mockResolvedValue(makeTrainer({ cvUrl: CV_URL_047 }));
    // Le journal des versements de CE formateur : 022 puis 047.
    mockActivityLogFindMany.mockResolvedValue([
      { changes: { documentId: DOC_022, numero: "AXI-DOC-2026-022" } },
      { changes: { documentId: DOC_047, numero: "AXI-DOC-2026-047" } },
    ]);
    mockDocumentGenereFindMany.mockResolvedValue([
      { id: DOC_022, numero: "AXI-DOC-2026-022" },
      { id: DOC_047, numero: "AXI-DOC-2026-047" },
    ]);
  });

  it("annule les fiches précédentes : date, auteur NOMMÉ, motif qui cite la remplaçante", async () => {
    const r = await verserFicheFormateurAction({ trainerId: TRAINER_ID });
    expect(r).toEqual({ data: { documentId: NOUVELLE.id, numero: NOUVELLE.numero } });

    expect(mockDocumentGenereUpdateMany).toHaveBeenCalledTimes(1);
    const appel = mockDocumentGenereUpdateMany.mock.calls[0]![0] as {
      where: { id: { in: string[] }; annuleeAt: null };
      data: {
        annuleeAt: Date;
        annuleeMotif: string;
        annuleePar: string;
        remplaceeParNumero: string;
      };
    };
    expect([...appel.where.id.in].sort()).toEqual([DOC_022, DOC_047]);
    // Une pièce déjà annulée garde sa date et son motif d'origine.
    expect(appel.where.annuleeAt).toBeNull();
    expect(appel.data.annuleeAt).toBeInstanceOf(Date);
    expect(appel.data.annuleePar).toBe("Williams Jullin");
    expect(appel.data.annuleeMotif).toBe(
      `Remplacée par la fiche AXI-DOC-2026-048 versée le ${appel.data.annuleeAt.toLocaleDateString("fr-FR", { timeZone: "Europe/Paris" })}`,
    );
    expect(appel.data.remplaceeParNumero).toBe("AXI-DOC-2026-048");
  });

  it("ne cherche QUE des fiches `cv_formateur` en vigueur reliées à CE formateur", async () => {
    // Une ligne de journal illisible ne doit ni planter ni élargir la recherche.
    mockActivityLogFindMany.mockResolvedValue([
      { changes: { documentId: DOC_022 } },
      { changes: { documentId: "pas-un-uuid" } },
      { changes: null },
    ]);
    await verserFicheFormateurAction({ trainerId: TRAINER_ID });

    expect(mockActivityLogFindMany.mock.calls[0]?.[0]).toMatchObject({
      where: {
        action: "qualiopi.formateur.fiche.versee",
        targetType: "Trainer",
        targetId: TRAINER_ID,
      },
    });
    const where = (
      mockDocumentGenereFindMany.mock.calls[0]![0] as {
        where: {
          type: string;
          annuleeAt: null;
          OR: [{ id: { in: string[] } }, { metadata: { path: string[]; equals: string } }];
        };
      }
    ).where;
    expect(where.type).toBe("cv_formateur");
    expect(where.annuleeAt).toBeNull();
    // `cvUrl` (047) + journal (022) — et rien d'autre.
    expect([...where.OR[0].id.in].sort()).toEqual([DOC_022, DOC_047]);
    expect(where.OR[1]).toEqual({ metadata: { path: ["trainerId"], equals: TRAINER_ID } });
  });

  it("écrit le formateur et les annulations dans la MÊME transaction", async () => {
    await verserFicheFormateurAction({ trainerId: TRAINER_ID });

    expect(mockTransaction).toHaveBeenCalledTimes(1);
    expect(mockTransaction.mock.calls[0]![0]).toHaveLength(2);
    expect(mockTrainerUpdate).toHaveBeenCalledTimes(1);
    expect(mockDocumentGenereUpdateMany).toHaveBeenCalledTimes(1);
  });

  it("🔴 si la transaction échoue, rien n'est annoncé comme fait", async () => {
    mockTransaction.mockRejectedValue(new Error("base injoignable"));
    const r = await verserFicheFormateurAction({ trainerId: TRAINER_ID });

    expect(r).toMatchObject({ error: expect.stringContaining("AXI-DOC-2026-048") });
    expect(logQualiopiActivity).not.toHaveBeenCalled();
  });

  it("trace CHAQUE annulation au journal, comme une annulation faite à la main", async () => {
    await verserFicheFormateurAction({ trainerId: TRAINER_ID });

    for (const [id, numero] of [
      [DOC_022, "AXI-DOC-2026-022"],
      [DOC_047, "AXI-DOC-2026-047"],
    ]) {
      expect(logQualiopiActivity).toHaveBeenCalledWith(
        expect.objectContaining({
          action: "qualiopi.document.annulee",
          targetType: "DocumentGenere",
          targetId: id,
          changes: expect.objectContaining({ numero, annuleePar: "Williams Jullin" }),
        }),
      );
    }
  });

  it("la nouvelle fiche porte son formateur — le prochain remplacement la retrouvera", async () => {
    await verserFicheFormateurAction({ trainerId: TRAINER_ID });
    expect(mockGenerateDocument.mock.calls[0]?.[0]).toMatchObject({
      type: "cv_formateur",
      metadata: { trainerId: TRAINER_ID },
    });
  });

  it("un PREMIER versement n'annule rien et ne journalise aucune annulation", async () => {
    mockTrainerFindUnique.mockResolvedValue(makeTrainer({ cvUrl: null }));
    mockActivityLogFindMany.mockResolvedValue([]);
    mockDocumentGenereFindMany.mockResolvedValue([]);

    const r = await verserFicheFormateurAction({ trainerId: TRAINER_ID });

    expect(r).toHaveProperty("data");
    expect(mockDocumentGenereUpdateMany).not.toHaveBeenCalled();
    expect(logQualiopiActivity).not.toHaveBeenCalledWith(
      expect.objectContaining({ action: "qualiopi.document.annulee" }),
    );
  });

  it("un CV téléversé dans `cvUrl` n'est pas pris pour une fiche", async () => {
    mockTrainerFindUnique.mockResolvedValue(
      makeTrainer({ cvUrl: "https://drive.example/cv-claire.pdf" }),
    );
    mockActivityLogFindMany.mockResolvedValue([]);
    await verserFicheFormateurAction({ trainerId: TRAINER_ID });

    const where = (
      mockDocumentGenereFindMany.mock.calls[0]![0] as { where: { OR: [{ id: { in: string[] } }] } }
    ).where;
    expect(where.OR[0].id.in).toEqual([]);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// 🔴 Audit initial 2026-09-14 (constat I21-02) — ce que les pièces IMPRIMENT
// d'un CV source. Un CV validé SANS fichier, ou EXPIRÉ, faisait imprimer « CV
// joint » sur la fiche versée et « CV au dossier » sur la liste officielle :
// deux affirmations que la pièce elle-même ne tient pas.
// ─────────────────────────────────────────────────────────────────────────────

/** Les données imprimées par la fiche versée (`CvFormateurPdf`). */
function dataFicheVersee(): { cvJoint: boolean; pieceCompetences: string } {
  const build = mockGenerateDocument.mock.calls[0]?.[0]?.buildElement as () => {
    props: { data: { cvJoint: boolean; pieceCompetences: string } };
  };
  return build().props.data;
}

/** La mention « CV au dossier » de la liste officielle, pour le seul formateur. */
async function cvAuDossierListe(): Promise<boolean | undefined> {
  mockTrainerFindMany.mockResolvedValue([
    {
      id: TRAINER_ID,
      nom: "Durand",
      prenom: "Claire",
      statut: "salarie",
      domainesCompetences: ["IA générative"],
      dateEmbauche: null,
      sousTraitantNda: null,
      habilitations: [],
    },
  ]);
  await genererListeFormateursAction();
  const buildElement = mockGenerateDocument.mock.calls[0]?.[0]?.buildElement as (
    numero: string,
  ) => { props: { data: { formateurs: Array<{ cvAuDossier: boolean }> } } };
  return buildElement("AXI-FORM-2026-001").props.data.formateurs[0]?.cvAuDossier;
}

const CAS_NON_PROBANTS: Array<[string, Record<string, unknown>]> = [
  ["sans fichier", { fichierUrl: null }],
  ["à l'adresse faite d'espaces", { fichierUrl: "   " }],
  ["expiré", { dateExpiration: new Date("2020-01-01T00:00:00Z") }],
];

describe("verserFicheFormateurAction — « CV joint » (I21-02)", () => {
  it.each(CAS_NON_PROBANTS)("un CV validé %s n'imprime PAS « CV joint »", async (_l, over) => {
    poserCvValides([cvSource(over)]);
    const r = await verserFicheFormateurAction({ trainerId: TRAINER_ID });
    expect(r).toHaveProperty("data");
    expect(dataFicheVersee().cvJoint).toBe(false);
    expect(dataFicheVersee().pieceCompetences).toBe("fiche_organisme");
  });

  it("un CV validé portant son fichier imprime « CV joint »", async () => {
    poserCvValides([cvSource()]);
    await verserFicheFormateurAction({ trainerId: TRAINER_ID });
    expect(dataFicheVersee().cvJoint).toBe(true);
    expect(dataFicheVersee().pieceCompetences).toBe("cv_televerse");
  });
});

describe("genererListeFormateursAction — « CV au dossier » (I21-02)", () => {
  it.each(CAS_NON_PROBANTS)("un CV validé %s n'imprime PAS « CV au dossier »", async (_l, over) => {
    poserCvValides([cvSource(over)]);
    expect(await cvAuDossierListe()).toBe(false);
  });

  it("un CV validé portant son fichier imprime « CV au dossier »", async () => {
    poserCvValides([cvSource()]);
    expect(await cvAuDossierListe()).toBe(true);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// Producteur 2 — l'export DIRECT (exports-pdf.ts)
// ─────────────────────────────────────────────────────────────────────────────

describe("genererCvFormateurAction — habilitations déclarables", () => {
  it("porte EXACTEMENT le même filtre que la fiche versée", async () => {
    await genererCvFormateurAction({ trainerId: TRAINER_ID });

    expect(mockHabilitationFindMany).toHaveBeenCalledTimes(1);
    expect(mockHabilitationFindMany.mock.calls[0]?.[0]).toMatchObject({
      where: WHERE_DECLARABLE_ATTENDU,
    });
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// Producteur 3 — la LISTE des intervenants (documents.ts)
// ─────────────────────────────────────────────────────────────────────────────

describe("genererListeFormateursAction — habilitations déclarables", () => {
  it("ne résout QUE les intitulés de formations au catalogue en vigueur", async () => {
    mockTrainerFindMany.mockResolvedValue([
      {
        id: TRAINER_ID,
        nom: "Durand",
        prenom: "Claire",
        statut: "salarie",
        domainesCompetences: ["IA générative"],
        dateEmbauche: new Date("2024-01-01T00:00:00Z"),
        sousTraitantNda: null,
        habilitations: [{ formationId: "f-active" }, { formationId: "f-archivee" }],
      },
    ]);
    // Le catalogue ne rend que la formation encore à l'offre.
    mockFormationFindMany.mockResolvedValue([{ id: "f-active", titre: "IA opérationnelle" }]);

    await genererListeFormateursAction();

    expect(mockFormationFindMany).toHaveBeenCalledTimes(1);
    expect(mockFormationFindMany.mock.calls[0]?.[0]).toMatchObject({
      where: { id: { in: ["f-active", "f-archivee"] }, statut: { not: "archive" } },
    });
  });

  it("le NOMBRE imprimé ne compte que les habilitations déclarables", async () => {
    // 🔴 C'est l'incohérence F11 : la liste annonçait « 2 habilitations » et
    // n'en citait qu'une, parce que le compte venait de `listTrainers` (filtré
    // `retireAt` seul) et les intitulés d'une autre requête. L'auditrice
    // confronte les deux.
    mockTrainerFindMany.mockResolvedValue([
      {
        id: TRAINER_ID,
        nom: "Durand",
        prenom: "Claire",
        statut: "salarie",
        domainesCompetences: [],
        dateEmbauche: null,
        sousTraitantNda: null,
        habilitations: [{ formationId: "f-active" }, { formationId: "f-archivee" }],
      },
    ]);
    mockFormationFindMany.mockResolvedValue([{ id: "f-active", titre: "IA opérationnelle" }]);

    await genererListeFormateursAction();

    const buildElement = mockGenerateDocument.mock.calls[0]?.[0]?.buildElement as (
      numero: string,
    ) => { props: { data: { formateurs: Array<{ nbHabilitations: number }> } } };
    const element = buildElement("AXI-FORM-2026-001");
    expect(element.props.data.formateurs[0]?.nbHabilitations).toBe(1);
  });
});
