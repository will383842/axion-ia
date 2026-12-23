import { beforeEach, describe, expect, it, vi } from "vitest";

// TVA FIGÉE PAR PIÈCE (décisions de Will, 26/11) : le régime est figé sur chaque autofacture et chaque
// avoir ; une commission facturée sans TVA en mars reste sans TVA au virement même si l'apporteur
// passe à la TVA en avril, et réciproquement. Le virement suit le PDF.

// Ces tests simulent la base : les tables de l'examen d'appel n'y existent pas. « Aucun examen » = comportement d'avant.
vi.mock("../examen-commission", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  examenDisponible: async () => false,
}));
vi.mock("@/lib/prisma", async () => ({ prisma: (await import("./simulateur-tva")).prisma }));
vi.mock("../annuaire", () => ({
  lireEntrepriseParSiren: vi.fn(async (siren: string) => ({
    ok: true,
    entreprise: { siren, active: true },
  })),
}));
vi.mock("@/server/queue/lib/sentry-worker", async () => ({
  captureWorkerError: vi.fn((_a: string, _b: string, _c: unknown, err: Error) => {
    await_etat().sentry.push(err.message);
  }),
}));
vi.mock("@sentry/nextjs", () => ({ captureException: vi.fn() }));
vi.mock("@/lib/pii-crypto", () => ({ decryptPii: (v: unknown) => v }));
vi.mock("@/lib/destinataires-internes", () => ({
  destinataireAlertesInternes: () => "will@interne",
}));
vi.mock("../jeton", () => ({ urlDossier: () => null }));
vi.mock("../envois", async () => {
  const h = await import("./simulateur-tva");
  return {
    envoyer: vi.fn(async (e: Record<string, unknown>) => {
      h.etat.envoyes.push(e);
      if (typeof e["jobId"] === "string") h.etat.jobIds.add(e["jobId"]);
      return "envoye";
    }),
    jobIdVirementFait: (numeros: readonly string[]) => `virement-${[...numeros].join("-")}`,
    envoyerConfirmationVirement: vi.fn(async (e: Record<string, unknown>) => {
      h.etat.confirmations.push(e);
      return "envoye";
    }),
  };
});
vi.mock("@/server/queue/queues", async () => {
  const h = await import("./simulateur-tva");
  return {
    enqueueEmail: vi.fn(
      async (
        _g: string,
        _d: string,
        _l: string,
        payload: Record<string, unknown>,
        opts: { jobId: string },
      ) => {
        h.etat.alertes.push({ jobId: opts.jobId, payload });
        h.etat.jobIds.add(opts.jobId);
        return { enqueued: true };
      },
    ),
  };
});
vi.mock("@/server/qualiopi/documents/organisme", () => ({
  getOrganismeIdentite: async () => ({ raisonSociale: "Axion IA" }),
}));
vi.mock("@/server/qualiopi/documents/render", () => ({
  renderPdfToBuffer: async () => ({ buffer: Buffer.from("pdf") }),
  storeAndSignPdf: vi.fn(async () => "https://signe"),
}));
vi.mock("@/server/qualiopi/documents/templates/autofacture-honoraires", () => ({
  AutofactureHonorairesPdf: () => null,
}));

import * as h from "./simulateur-tva";
import { exportDas2, lignesDas2Apporteurs, cumulVigilanceCents } from "../commissions";
import { facturerApporteur, lireVirementsAFaire, marquerVerse } from "../facturation";
import {
  dateEmissionDeLaPiece,
  oublierPiecesFigeesDisponible,
  figerPiecesManquantes,
} from "../tva-pieces";
import { oublierLitigeDisponible } from "../litige";
import { SEUIL_VIGILANCE_CENTS } from "@/lib/vigilance";

// Petit détour : le mock Sentry est hoisté avant l'import du simulateur.
function await_etat() {
  return (globalThis as unknown as { __etatTva: typeof h.etat }).__etatTva;
}
(globalThis as unknown as { __etatTva: typeof h.etat }).__etatTva = h.etat;

const { etat, ligne } = h;
const MARDI = new Date("2026-10-06T09:00:00Z");
const ASSUJETTI = { regimeTva: "assujetti", numeroTva: "FR00123456782" };
const FRANCHISE = { regimeTva: "franchise_293b", numeroTva: null };

beforeEach(() => {
  h.remettreAZero();
  oublierPiecesFigeesDisponible();
  oublierLitigeDisponible();
});

describe("le virement suit le PDF, pas la fiche", () => {
  it("6. assujetti → franchise après l'autofacture : 600 € partout (virement, e-mail, DAS2, cumul)", async () => {
    etat.apporteurs["APP1"] = ASSUJETTI;
    etat.lignes = [ligne("c1", "due", 50_000)];
    const f = await facturerApporteur("APP1", MARDI);
    expect(f).toMatchObject({ ok: true, numero: "AXI-APP-2026-0001", totalCents: 60_000 });
    // Pièce figée : assujetti, HT 50 000, TVA 10 000, TTC 60 000.
    expect(etat.pieces).toHaveLength(1);
    expect(etat.pieces[0]).toMatchObject({
      numero: "AXI-APP-2026-0001",
      genre: "facture",
      regimeTva: "assujetti",
      numeroTva: "FR00123456782",
      totalHtCents: 50_000,
      totalTvaCents: 10_000,
      totalTtcCents: 60_000,
      origine: "emission",
    });
    expect(etat.envoyes[0]!["payload"]).toMatchObject({ regimeTva: "assujetti" });

    // L'apporteur passe en franchise APRÈS l'émission.
    etat.apporteurs["APP1"] = FRANCHISE;

    const virements = await lireVirementsAFaire();
    expect(virements.map((v) => v.totalCents)).toEqual([60_000]);
    // Le cumul de vigilance : la ligne facturée garde son TTC (600 €), une nouvelle commission due
    // de 500 € compte 500 € au nouveau régime.
    expect(await cumulVigilanceCents("APP1")).toBe(60_000);
    etat.lignes.push(ligne("c2", "due", 50_000));
    expect(await cumulVigilanceCents("APP1")).toBe(110_000);
    etat.lignes.pop();

    const v = await marquerVerse("APP1", MARDI, "AXI-APP-2026-0001");
    expect(v).toMatchObject({ ok: true, totalCents: 60_000 });
    expect(etat.confirmations[0]!["montant"]).toContain("600");
    // DAS2 : la ligne versée dans l'année vaut le TTC de son PDF.
    const das2 = await lignesDas2Apporteurs(2026);
    expect(das2.map((l) => l.totalCents)).toEqual([60_000]);
    expect(await exportDas2(2026)).toContain("600");
  });

  it("7. symétrique : franchise → assujetti après l'autofacture : 500 €, jamais 600", async () => {
    etat.apporteurs["APP1"] = FRANCHISE;
    etat.lignes = [ligne("c1", "due", 50_000)];
    const f = await facturerApporteur("APP1", MARDI);
    expect(f).toMatchObject({ ok: true, totalCents: 50_000 });
    expect(etat.pieces[0]).toMatchObject({
      regimeTva: "franchise_293b",
      numeroTva: null,
      totalTtcCents: 50_000,
    });
    etat.apporteurs["APP1"] = ASSUJETTI;
    expect((await lireVirementsAFaire()).map((v) => v.totalCents)).toEqual([50_000]);
    const v = await marquerVerse("APP1", MARDI, "AXI-APP-2026-0001");
    expect(v).toMatchObject({ ok: true, totalCents: 50_000 });
    expect((await lignesDas2Apporteurs(2026)).map((l) => l.totalCents)).toEqual([50_000]);
  });

  it("8. avoir après changement : nouvelle autofacture SANS TVA (1 000 €), avoir AVEC TVA (600 €), virement 400 €", async () => {
    etat.apporteurs["APP1"] = ASSUJETTI;
    etat.lignes = [ligne("c1", "due", 50_000)];
    await facturerApporteur("APP1", MARDI);
    await marquerVerse("APP1", MARDI, "AXI-APP-2026-0001");
    etat.apporteurs["APP1"] = FRANCHISE;
    etat.lignes.push(
      ligne("r1", "reprise", -50_000, { palier: "reprise-de:c1", activite: "reprise" }),
      ligne("c2", "due", 100_000),
    );
    const f = await facturerApporteur("APP1", MARDI);
    expect(f).toMatchObject({ ok: true, totalCents: 40_000 });
    const parNumero = Object.fromEntries(etat.pieces.map((p) => [p.numero, p]));
    expect(parNumero["AXI-APP-2026-0002"]).toMatchObject({
      genre: "facture",
      regimeTva: "franchise_293b",
      totalTtcCents: 100_000,
    });
    expect(parNumero["AXI-APP-2026-0003"]).toMatchObject({
      genre: "avoir",
      regimeTva: "assujetti",
      numeroTva: "FR00123456782",
      totalHtCents: 50_000,
      totalTtcCents: 60_000,
      factureRectifiee: "AXI-APP-2026-0001",
    });
    // Le virement de cette autofacture : 1 000 − 600 = 400 €.
    expect((await lireVirementsAFaire()).map((v) => v.totalCents)).toEqual([40_000]);
  });

  it("9. le net négatif ne revient pas : 500 € en franchise contre 450 € HT d'une pièce assujettie → compensation", async () => {
    etat.apporteurs["APP1"] = FRANCHISE;
    etat.pieces.push({
      numero: "AXI-APP-2026-0001",
      apporteurId: "APP1",
      genre: "facture",
      regimeTva: "assujetti",
      numeroTva: "FR00123456782",
      totalHtCents: 45_000,
      totalTvaCents: 9_000,
      totalTtcCents: 54_000,
      factureRectifiee: null,
      emiseAt: new Date("2026-09-01T09:00:00Z"),
      origine: "emission",
    });
    etat.lignes = [
      ligne("c0", "versee", 45_000, {
        autofactureNumero: "AXI-APP-2026-0001",
        releveMois: "2026-09",
        verseeAt: new Date("2026-09-03T09:00:00Z"),
      }),
      ligne("r1", "reprise", -45_000, { palier: "reprise-de:c0" }),
      ligne("c1", "due", 50_000),
    ];
    const f = await facturerApporteur("APP1", MARDI);
    expect(f.ok).toBe(true);
    expect(etat.sentry.filter((m) => m.includes("net négatif"))).toEqual([]);
    // L'avoir (assujetti) tient sous l'autofacture (franchise) : 41 667 HT = 50 000 TTC, net 0.
    const avoir = etat.pieces.find((p) => p.genre === "avoir")!;
    expect(avoir).toMatchObject({ regimeTva: "assujetti", totalTtcCents: 50_000 });
    expect(f.ok && f.totalCents).toBe(0);
  });

  it("11. garde « le virement suit le PDF » : un recalcul différent du PDF est refusé et signalé", async () => {
    etat.apporteurs["APP1"] = ASSUJETTI;
    etat.lignes = [ligne("c1", "due", 50_000)];
    await facturerApporteur("APP1", MARDI);
    // Une ligne modifiée à la main après l'émission : le recalcul donne 59 999, le PDF dit 60 000.
    etat.lignes[0]!.montantCents = 49_999;
    const v = await marquerVerse("APP1", MARDI, "AXI-APP-2026-0001");
    expect(v.ok).toBe(false);
    expect(etat.lignes[0]!.statut).toBe("due");
    expect(etat.confirmations).toEqual([]);
    expect(etat.sentry.some((m) => m.includes("AXI-APP-2026-0001"))).toBe(true);
  });

  it("11 bis. versement partiel puis complément : la garde ne bloque pas la ligne suspendue levée", async () => {
    etat.apporteurs["APP1"] = ASSUJETTI;
    etat.lignes = [ligne("c1", "due", 40_000), ligne("c2", "due", 10_000)];
    await facturerApporteur("APP1", MARDI);
    etat.lignes[1]!.litigeDepuis = new Date("2026-10-07T09:00:00Z");
    expect(await marquerVerse("APP1", MARDI, "AXI-APP-2026-0001")).toMatchObject({
      ok: true,
      totalCents: 48_000,
    });
    etat.lignes[1]!.litigeDepuis = null;
    const suite = await marquerVerse("APP1", MARDI, "AXI-APP-2026-0001");
    expect(suite).toMatchObject({ ok: true, totalCents: 12_000 });
    expect(etat.sentry).toEqual([]);
  });

  it("12. table absente ou illisible (#2464, point 15) : l'émission est REFUSÉE, rien n'est émis ni écrit", async () => {
    etat.tables = false;
    etat.apporteurs["APP1"] = ASSUJETTI;
    etat.lignes = [ligne("c1", "due", 50_000)];
    const f = await facturerApporteur("APP1", MARDI);
    expect(f).toMatchObject({ ok: false });
    expect(etat.pieces).toEqual([]);
    expect(etat.lignes[0]).toMatchObject({ autofactureNumero: null });
    expect(await figerPiecesManquantes()).toBe(0);
  });
});

describe("13. figerPiecesManquantes : rattrapage idempotent", () => {
  it("une autofacture émise sans pièce → une ligne « rattrapage » ; un second appel → 0", async () => {
    etat.apporteurs["APP1"] = FRANCHISE;
    etat.lignes = [
      ligne("c1", "due", 50_000, {
        autofactureNumero: "AXI-APP-2026-0007",
        autofactureEmiseAt: new Date("2026-10-01T09:00:00Z"),
      }),
    ];
    expect(await figerPiecesManquantes()).toBe(1);
    expect(etat.pieces[0]).toMatchObject({
      numero: "AXI-APP-2026-0007",
      regimeTva: "franchise_293b",
      origine: "rattrapage",
      totalTtcCents: null,
    });
    expect(await figerPiecesManquantes()).toBe(0);
    expect(etat.pieces).toHaveLength(1);
  });

  it("une pièce émise avant un changement de régime est figée au régime d'AVANT (jour d'émission)", async () => {
    etat.apporteurs["APP1"] = FRANCHISE;
    etat.changements.push({
      id: "chg-1",
      apporteurId: "APP1",
      regimeAvant: "assujetti",
      numeroTvaAvant: "FR00123456782",
      regimeTva: "franchise_293b",
      numeroTva: null,
      effetAu: new Date(Date.UTC(2026, 10, 1, 12)),
      saisiAt: new Date("2026-10-20T09:00:00Z"),
      saisiPar: null,
      annuleAt: null,
    });
    etat.lignes = [
      ligne("c1", "due", 50_000, {
        autofactureNumero: "AXI-APP-2026-0007",
        autofactureEmiseAt: new Date("2026-10-01T09:00:00Z"),
      }),
    ];
    // Émise le 1er octobre, avant l'effet du 1er novembre : le régime applicable ce jour-là est celui
    // de la fiche d'ALORS. Ici la fiche (déjà basculée) dit franchise : le rattrapage suit `regimeApplicableAu`,
    // qui lit le changement ≤ jour (aucun) puis la fiche. C'est `changerRegimeTva` qui fige AVANT de basculer.
    expect(await figerPiecesManquantes("APP1")).toBe(1);
    expect(etat.pieces[0]!.numero).toBe("AXI-APP-2026-0007");
    // Émise AVANT l'effet du 1er novembre : le régime d'alors est celui d'avant le changement.
    expect(etat.pieces[0]).toMatchObject({ regimeTva: "assujetti", numeroTva: "FR00123456782" });
  });
});

describe("14. régime lu sur la pièce, jamais sur la fiche d'aujourd'hui", () => {
  const PASSAGE_TVA = {
    id: "chg-1",
    apporteurId: "APP1",
    regimeAvant: "franchise_293b",
    numeroTvaAvant: null,
    regimeTva: "assujetti" as const,
    numeroTva: "FR00123456782",
    effetAu: new Date(Date.UTC(2026, 10, 1, 12)),
    saisiAt: new Date("2026-10-20T09:00:00Z"),
    saisiPar: null,
    annuleAt: null,
  };
  const SANS_LIGNE_FIGEE = (numero = "AXI-APP-2026-0007") =>
    ligne("c1", "due", 50_000, {
      autofactureNumero: numero,
      autofactureEmiseAt: new Date("2026-10-01T09:00:00Z"),
    });
  const APRES_PASSAGE = new Date("2026-11-10T09:00:00Z");

  it("client payé le 28 en franchise, passage à la TVA le 1er, émission le 2 : une seule pièce, à 20 %", async () => {
    etat.apporteurs["APP1"] = FRANCHISE; // la fiche n'a pas encore basculé
    etat.changements.push({ ...PASSAGE_TVA, saisiAt: new Date("2026-10-20T09:00:00Z") });
    etat.lignes = [ligne("c1", "due", 50_000, { majAt: new Date("2026-10-28T10:00:00Z") })];
    const f = await facturerApporteur("APP1", new Date("2026-11-02T10:00:00Z"));
    expect(f).toMatchObject({ ok: true, totalCents: 60_000 });
    expect(etat.pieces).toHaveLength(1);
    expect(etat.pieces[0]).toMatchObject({
      regimeTva: "assujetti",
      totalHtCents: 50_000,
      totalTvaCents: 10_000,
      totalTtcCents: 60_000,
    });
  });

  it("seuil de vigilance à l'émission : le cumul suit le régime au jour de `maintenant`, pas celui de l'horloge", async () => {
    // Émission AVANT le passage à la TVA, cumul juste sous le seuil, aucune pièce de vigilance.
    // L'horloge de la machine est après le passage : lue ici, elle compterait la TVA et bloquerait.
    const pieces = vi.spyOn(h.prisma.pieceApporteur, "findMany").mockResolvedValue([]);
    try {
      const horsTva = SEUIL_VIGILANCE_CENTS - 1;
      etat.apporteurs["APP1"] = FRANCHISE;
      etat.changements.push(PASSAGE_TVA);
      etat.lignes = [ligne("c1", "due", horsTva)];
      expect(await facturerApporteur("APP1", MARDI)).toMatchObject({
        ok: true,
        totalCents: horsTva,
      });
      expect(etat.pieces[0]).toMatchObject({ regimeTva: "franchise_293b" });

      // Même cumul, émission APRÈS le passage : la TVA compte, le seuil est franchi, rien ne part.
      etat.pieces = [];
      etat.lignes = [ligne("c2", "due", horsTva)];
      expect(await facturerApporteur("APP1", APRES_PASSAGE)).toMatchObject({ ok: false });
      expect(etat.lignes[0]).toMatchObject({
        statut: "en_attente_vigilance",
        autofactureNumero: null,
      });
      expect(etat.pieces).toHaveLength(0);
    } finally {
      pieces.mockRestore();
    }
  });

  it("pièce de 500 € émise en franchise sans ligne figée, puis passage à la TVA : virement de 500 €, pas 600 €", async () => {
    etat.apporteurs["APP1"] = ASSUJETTI;
    etat.changements.push(PASSAGE_TVA);
    etat.lignes = [SANS_LIGNE_FIGEE()];
    const v = await marquerVerse("APP1", APRES_PASSAGE, "AXI-APP-2026-0007");
    expect(v).toMatchObject({ ok: true, totalCents: 50_000 });
    expect(etat.pieces).toHaveLength(1);
    expect(etat.pieces[0]).toMatchObject({ regimeTva: "franchise_293b", origine: "rattrapage" });
  });

  it("liste à virer : sans ligne figée, le régime est celui du jour d'émission, et rien n'est écrit", async () => {
    etat.apporteurs["APP1"] = ASSUJETTI;
    etat.changements.push(PASSAGE_TVA);
    etat.lignes = [SANS_LIGNE_FIGEE()];
    expect((await lireVirementsAFaire()).map((v) => v.totalCents)).toEqual([50_000]);
    expect(etat.pieces).toHaveLength(0);
  });

  it("même cas, régime illisible : virement refusé, statut inchangé", async () => {
    etat.apporteurs["APP1"] = { regimeTva: null, numeroTva: null };
    etat.lignes = [SANS_LIGNE_FIGEE()];
    const v = await marquerVerse("APP1", APRES_PASSAGE, "AXI-APP-2026-0007");
    expect(v.ok).toBe(false);
    expect(v).toMatchObject({ message: expect.stringContaining("illisible") });
    expect(etat.lignes[0]).toMatchObject({ statut: "due", verseeAt: null });
    expect(etat.pieces).toHaveLength(0);
    // La voie décrite par le message débloque bien : régime complété, on recommence.
    expect(v).toMatchObject({
      message: expect.stringContaining(
        "Complétez le régime de TVA de l'apporteur, puis recommencez.",
      ),
    });
    etat.apporteurs["APP1"] = ASSUJETTI;
    const apres = await marquerVerse("APP1", APRES_PASSAGE, "AXI-APP-2026-0007");
    expect(apres).toMatchObject({ ok: true, totalCents: 60_000 });
  });

  it("mise en attente d'une fiche incomplète : le régime lu est celui du jour, jamais `fiche.regimeTva`", async () => {
    // Changement de régime daté d'aujourd'hui, fiche pas encore basculée (régime vide) : l'émission
    // sait établir la pièce (`regimeApplicableAu`), les commissions ne passent donc pas « en attente ».
    etat.apporteurs["APP1"] = { regimeTva: null, numeroTva: null };
    etat.changements.push({
      ...PASSAGE_TVA,
      regimeAvant: null,
      effetAu: new Date(Date.UTC(2026, 10, 10, 12)),
    });
    etat.lignes = [ligne("c1", "due", 50_000)];
    const f = await facturerApporteur("APP1", APRES_PASSAGE);
    expect(f).toMatchObject({ ok: true, totalCents: 60_000 });
    expect(etat.lignes[0]!.autofactureAttenteMotif).toBeNull();
    // Sans changement daté, la fiche vide met bien en attente (le contrôle garde son sens).
    h.remettreAZero();
    etat.apporteurs["APP1"] = { regimeTva: null, numeroTva: null };
    etat.lignes = [ligne("c1", "due", 50_000)];
    const g = await facturerApporteur("APP1", APRES_PASSAGE);
    expect(g.ok).toBe(false);
    expect(etat.lignes[0]!.autofactureAttenteMotif).toContain("régime");
  });

  describe("un seul jour d'émission par pièce", () => {
    const L = (emise: string | null, maj: string) => ({
      autofactureEmiseAt: emise ? new Date(emise) : null,
      majAt: new Date(maj),
    });
    it("minimum des dates connues ; repli sur majAt seulement si aucune n'est connue", () => {
      const a = L("2026-10-03T09:00:00Z", "2026-11-05T09:00:00Z");
      const b = L("2026-10-01T09:00:00Z", "2026-11-06T09:00:00Z");
      const sans = L(null, "2026-09-01T09:00:00Z"); // majAt plus ancien : ne doit PAS gagner
      expect(dateEmissionDeLaPiece([a, b, sans]).toISOString()).toBe("2026-10-01T09:00:00.000Z");
      expect(dateEmissionDeLaPiece([sans, b, a]).toISOString()).toBe("2026-10-01T09:00:00.000Z");
      expect(
        dateEmissionDeLaPiece([L(null, "2026-11-05T09:00:00Z"), L(null, "2026-11-04T09:00:00Z")]),
      ).toEqual(new Date("2026-11-04T09:00:00Z"));
    });
    // Une ligne sans date d'émission (majAt APRÈS le passage à la TVA) et une ligne émise en octobre.
    const deuxLignes = (ordre: "sansDateD'abord" | "dateeD'abord") => {
      const sansDate = ligne("c1", "due", 25_000, {
        autofactureNumero: "AXI-APP-2026-0007",
        autofactureEmiseAt: null,
        majAt: new Date("2026-11-05T09:00:00Z"),
      });
      const datee = ligne("c2", "due", 25_000, {
        autofactureNumero: "AXI-APP-2026-0007",
        autofactureEmiseAt: new Date("2026-10-01T09:00:00Z"),
      });
      return ordre === "sansDateD'abord" ? [sansDate, datee] : [datee, sansDate];
    };
    for (const ordre of ["sansDateD'abord", "dateeD'abord"] as const) {
      it(`liste à virer et virement disent la même chose, quel que soit l'ordre des lignes (${ordre})`, async () => {
        etat.apporteurs["APP1"] = ASSUJETTI;
        etat.changements.push(PASSAGE_TVA);
        etat.lignes = deuxLignes(ordre);
        // Liste : régime du jour d'émission le plus ancien connu (1er octobre) = franchise, 500 €.
        expect((await lireVirementsAFaire()).map((v) => v.totalCents)).toEqual([50_000]);
        // Virement : même jour, même régime, même pièce figée.
        const v = await marquerVerse("APP1", APRES_PASSAGE, "AXI-APP-2026-0007");
        expect(v).toMatchObject({ ok: true, totalCents: 50_000 });
        expect(etat.pieces).toHaveLength(1);
        expect(etat.pieces[0]).toMatchObject({
          regimeTva: "franchise_293b",
          origine: "rattrapage",
        });
      });
    }
    it("une pièce déjà figée n'est jamais réécrite par le rattrapage", async () => {
      etat.apporteurs["APP1"] = ASSUJETTI;
      etat.changements.push(PASSAGE_TVA);
      etat.lignes = deuxLignes("sansDateD'abord");
      await figerPiecesManquantes("APP1");
      const avant = JSON.stringify(etat.pieces);
      expect(await figerPiecesManquantes("APP1")).toBe(0);
      expect(JSON.stringify(etat.pieces)).toBe(avant);
    });
  });

  it("panne de la table pendant le rattrapage : refus clair, erreur signalée, aucun versement confirmé", async () => {
    etat.apporteurs["APP1"] = ASSUJETTI;
    etat.changements.push(PASSAGE_TVA);
    etat.lignes = [SANS_LIGNE_FIGEE()];
    const original = h.prisma.commissionApporteur.findMany;
    // Seule la lecture du rattrapage (numéros de facture OU d'avoir, sans filtre de montant) tombe en panne.
    const espion = vi
      .spyOn(h.prisma.commissionApporteur, "findMany")
      .mockImplementation(((a: { where: { OR?: unknown[]; montantCents?: unknown } }) =>
        a.where.OR && !("montantCents" in a.where) && a.where.OR.length === 2
          ? Promise.reject(new Error("table indisponible"))
          : original(a as never)) as never);
    try {
      const v = await marquerVerse("APP1", APRES_PASSAGE, "AXI-APP-2026-0007");
      expect(v).toEqual({
        ok: false,
        message: "Aucun versement n'a été confirmé. Réessayez dans un instant.",
      });
    } finally {
      espion.mockRestore();
    }
    expect(etat.sentry).toHaveLength(1);
    expect(etat.lignes[0]).toMatchObject({ statut: "due", verseeAt: null });
    expect(etat.confirmations).toHaveLength(0);
    // La panne passée, on recommence : le virement se confirme normalement.
    expect(await marquerVerse("APP1", APRES_PASSAGE, "AXI-APP-2026-0007")).toMatchObject({
      ok: true,
      totalCents: 50_000,
    });
  });

  it("liste à virer : le jour d'émission vient de TOUTES les lignes de la pièce, dont une suspendue plus ancienne", async () => {
    etat.apporteurs["APP1"] = ASSUJETTI;
    etat.changements.push(PASSAGE_TVA);
    const numero = "AXI-APP-2026-0008";
    etat.lignes = [
      // Suspendue, émise AVANT le passage à la TVA (franchise).
      ligne("c1", "due", 10_000, {
        autofactureNumero: numero,
        autofactureEmiseAt: new Date("2026-10-01T09:00:00Z"),
        litigeDepuis: new Date("2026-10-05T09:00:00Z"),
      }),
      // À virer, datée APRÈS le passage (assujetti si l'on ne lisait que cette ligne).
      ligne("c2", "due", 50_000, {
        autofactureNumero: numero,
        autofactureEmiseAt: new Date("2026-11-02T09:00:00Z"),
      }),
    ];
    const liste = await lireVirementsAFaire();
    expect(liste).toHaveLength(1);
    // Même jour que le rattrapage : le plus ancien (1er octobre), donc la franchise : 500 €, pas 600.
    expect(liste[0]!.emissionAt.toISOString()).toBe("2026-10-01T09:00:00.000Z");
    expect(liste[0]!.totalCents).toBe(50_000);
    await figerPiecesManquantes("APP1");
    expect(etat.pieces[0]).toMatchObject({ numero, regimeTva: "franchise_293b" });
  });

  it("liste à virer : le jour d'émission lit aussi les lignes portant le numéro comme numéro d'AVOIR, dont une suspendue plus ancienne", async () => {
    etat.apporteurs["APP1"] = ASSUJETTI;
    etat.changements.push(PASSAGE_TVA);
    const numero = "AXI-APP-2026-0009";
    etat.lignes = [
      // Suspendue, émise AVANT le passage à la TVA ; elle ne porte le numéro que comme numéro d'avoir.
      ligne("c1", "due", 10_000, {
        autofactureNumero: "AXI-APP-2026-0001",
        avoirNumero: numero,
        autofactureEmiseAt: new Date("2026-10-01T09:00:00Z"),
        litigeDepuis: new Date("2026-10-05T09:00:00Z"),
      }),
      // À virer, datée APRÈS le passage.
      ligne("c2", "due", 50_000, {
        autofactureNumero: numero,
        autofactureEmiseAt: new Date("2026-11-02T09:00:00Z"),
      }),
    ];
    const liste = await lireVirementsAFaire();
    expect(liste).toHaveLength(1);
    // Même définition que le rattrapage : la plus ancienne des lignes portant le numéro, de facture ou d'avoir.
    expect(liste[0]!.emissionAt.toISOString()).toBe("2026-10-01T09:00:00.000Z");
    expect(liste[0]!.totalCents).toBe(50_000);
    await figerPiecesManquantes("APP1");
    expect(etat.pieces.find((x) => x.numero === numero)).toMatchObject({
      regimeTva: "franchise_293b",
    });
  });

  it("panne dès la lecture de présence de la table : comportement d'avant (la fiche), sans refus ni écriture", async () => {
    // Décrit l'état voulu aujourd'hui : la panne de la lecture de présence est indiscernable d'une table
    // absente (`piecesFigeesDisponible` avale l'erreur) ; seul le rattrapage en cours de route refuse.
    etat.apporteurs["APP1"] = ASSUJETTI;
    etat.changements.push(PASSAGE_TVA);
    etat.lignes = [SANS_LIGNE_FIGEE()];
    const espion = vi
      .spyOn(h.prisma.pieceAutofactureApporteur, "findFirst")
      .mockRejectedValue(new Error("base indisponible"));
    try {
      const v = await marquerVerse("APP1", APRES_PASSAGE, "AXI-APP-2026-0007");
      expect(v).toMatchObject({ ok: true, totalCents: 60_000 });
    } finally {
      espion.mockRestore();
    }
    expect(etat.pieces).toHaveLength(0);
    expect(etat.sentry).toHaveLength(0);
  });

  it("deux confirmations simultanées : une seule ligne figée, un seul virement confirmé", async () => {
    etat.apporteurs["APP1"] = ASSUJETTI;
    etat.changements.push(PASSAGE_TVA);
    etat.lignes = [SANS_LIGNE_FIGEE()];
    const r = await Promise.allSettled([
      marquerVerse("APP1", APRES_PASSAGE, "AXI-APP-2026-0007"),
      marquerVerse("APP1", APRES_PASSAGE, "AXI-APP-2026-0007"),
    ]);
    const confirmes = r.filter((x) => x.status === "fulfilled" && x.value.ok);
    expect(confirmes).toHaveLength(1);
    expect(etat.pieces).toHaveLength(1);
    expect(etat.confirmations).toHaveLength(1);
    expect(etat.lignes[0]).toMatchObject({ statut: "versee" });
  });

  it("table des pièces figées absente : comportement d'avant (la fiche), rien d'écrit", async () => {
    etat.tables = false;
    etat.apporteurs["APP1"] = ASSUJETTI;
    etat.lignes = [SANS_LIGNE_FIGEE()];
    expect((await lireVirementsAFaire()).map((v) => v.totalCents)).toEqual([60_000]);
    const v = await marquerVerse("APP1", APRES_PASSAGE, "AXI-APP-2026-0007");
    expect(v).toMatchObject({ ok: true, totalCents: 60_000 });
    expect(etat.pieces).toHaveLength(0);
  });
});
