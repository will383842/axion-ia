import { beforeEach, describe, expect, it, vi } from "vitest";

// PR H (#2464) : la prime d'un challenge est une `CommissionApporteur` (`activite = prime_challenge`,
// `factureId` = identifiant de la prime). Elle se facture sur une LIGNE DISTINCTE de l'autofacture,
// au montant HT exact, avec la TVA du régime du jour d'émission, figée sur la pièce.

const captures = vi.hoisted(() => ({ donnees: [] as Array<Record<string, unknown>> }));
const CHALLENGE = "5b0c7e0e-6f0e-4d57-9a64-0d9d6b1f4a10";
const promesse = vi.hoisted(() => ({ payeeLe: null as string | null }));
const PRIME = "9c1d0f3a-2b4e-4c8a-8f55-3a7e6d5c4b21";

// Ces tests simulent la base : les tables de l'examen d'appel n'y existent pas. « Aucun examen » = comportement d'avant.
vi.mock("../examen-commission", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  examenDisponible: async () => false,
}));
vi.mock("@/lib/prisma", async () => {
  const h = await import("./simulateur-tva");
  return {
    prisma: {
      ...h.prisma,
      challengePrime: {
        findFirst: async () => null,
        findUnique: async () =>
          promesse.payeeLe && {
            challengeId: CHALLENGE,
            preuves: [{ journees: 1, payeeIntegralementLe: promesse.payeeLe }],
          },
      },
      challengePrimeVersement: { findFirst: async () => null, findUnique: async () => null },
      challengeApporteur: {
        findUnique: async () => ({
          reglement: "Au plus tard 30 jours après le paiement intégral de la première Journée.",
          seuil: 1,
        }),
        findMany: async (a: { where: { id: { in: string[] } } }) =>
          a.where.id.in.includes(CHALLENGE)
            ? [{ id: CHALLENGE, titre: "Challenge de décembre" }]
            : [],
      },
    },
  };
});
// Ces primes sont celles d'un contrat qui les prévoit : sans lui ni accord, rien n'est facturé.
vi.mock("../primes-contrat-en-vigueur", () => ({
  apporteursCouvertsParLesPrimes: async (a: ReadonlyArray<{ id: string }>) =>
    new Set(a.map((x) => x.id)),
}));
vi.mock("../annuaire", () => ({
  lireEntrepriseParSiren: vi.fn(async (siren: string) => ({
    ok: true,
    entreprise: { siren, active: true },
  })),
}));
vi.mock("@/server/queue/lib/sentry-worker", () => ({ captureWorkerError: vi.fn() }));
vi.mock("@sentry/nextjs", () => ({ captureException: vi.fn(), captureMessage: vi.fn() }));
vi.mock("@/lib/pii-crypto", () => ({ decryptPii: (v: unknown) => v }));
vi.mock("@/lib/destinataires-internes", () => ({
  destinataireAlertesInternes: () => "will@interne",
}));
vi.mock("../jeton", () => ({ urlDossier: () => null }));
vi.mock("../envois", () => ({
  envoyer: vi.fn(async () => "envoye"),
  envoyerConfirmationVirement: vi.fn(async () => "envoye"),
}));
vi.mock("@/server/queue/queues", () => ({
  enqueueEmail: vi.fn(async () => ({ enqueued: true })),
}));
vi.mock("@/server/qualiopi/documents/organisme", () => ({
  getOrganismeIdentite: async () => ({ raisonSociale: "Axion IA" }),
}));
vi.mock("@/server/qualiopi/documents/render", () => ({
  renderPdfToBuffer: async (el: { props: { data: Record<string, unknown> } }) => {
    captures.donnees.push(el.props.data);
    return { buffer: Buffer.from("pdf") };
  },
  storeAndSignPdf: vi.fn(async () => "https://signe"),
}));
vi.mock("@/server/qualiopi/documents/templates/autofacture-honoraires", () => ({
  AutofactureHonorairesPdf: () => null,
}));

import * as h from "./simulateur-tva";
import { MOTIF_FACTURE_APPORTEUR } from "../contrat-primes-reglement";
import { facturerApporteur, facturerCommissionsDues, marquerVerse } from "../facturation";
import { oublierPiecesFigeesDisponible } from "../tva-pieces";
import { leverSuspension, oublierLitigeDisponible, suspendreCommission } from "../litige";
import { envoyer, envoyerConfirmationVirement } from "../envois";
import { enqueueEmail } from "@/server/queue/queues";

const { etat, ligne } = h;
const MARDI = new Date("2026-10-06T09:00:00Z");
const prime = (id: string, montant: number) =>
  ligne(id, "due", montant, {
    activite: "prime_challenge",
    palier: `challenge:${CHALLENGE}`,
    factureId: PRIME,
    factureHtCents: 0,
  });

beforeEach(() => {
  h.remettreAZero();
  promesse.payeeLe = null;
  vi.mocked(enqueueEmail).mockClear();
  captures.donnees.length = 0;
  oublierPiecesFigeesDisponible();
  oublierLitigeDisponible();
});

describe("la prime d'un challenge sur l'autofacture", () => {
  it("ligne distincte, libellée avec le titre, montant HT exact (franchise 293 B : aucune TVA)", async () => {
    etat.apporteurs["APP1"] = { regimeTva: "franchise_293b", numeroTva: null };
    etat.lignes = [ligne("c1", "due", 12_000), prime("p1", 50_000)];
    const r = await facturerApporteur("APP1", MARDI);
    expect(r).toMatchObject({ ok: true, totalCents: 62_000, commissions: 2 });
    const lignes = captures.donnees[0]!["lignes"] as Array<{
      designation: string;
      montantHtCents: number;
    }>;
    expect(lignes).toHaveLength(2);
    const l = lignes.find((x) => x.designation.startsWith("Prime exceptionnelle"))!;
    expect(l.designation).toBe(
      "Prime exceptionnelle — Challenge de décembre (complément de commission)",
    );
    expect(l.montantHtCents).toBe(50_000);
    expect(captures.donnees[0]!["regimeHonoraires"]).toBe("franchise_293b");
    expect(etat.pieces[0]).toMatchObject({
      genre: "facture",
      regimeTva: "franchise_293b",
      numeroTva: null,
      totalHtCents: 62_000,
      totalTvaCents: 0,
      totalTtcCents: 62_000,
    });
  });

  it("assujetti : TVA 20 % sur la prime, pièce figée au régime du jour d'émission", async () => {
    etat.apporteurs["APP1"] = { regimeTva: "assujetti", numeroTva: "FR00123456782" };
    etat.lignes = [prime("p1", 50_000)];
    const r = await facturerApporteur("APP1", MARDI);
    expect(r).toMatchObject({ ok: true, totalCents: 60_000 });
    expect(etat.pieces[0]).toMatchObject({
      regimeTva: "assujetti",
      numeroTva: "FR00123456782",
      totalHtCents: 50_000,
      totalTvaCents: 10_000,
      totalTtcCents: 60_000,
      origine: "emission",
      emiseAt: MARDI,
    });
    // Le régime change APRÈS l'émission : la pièce reste figée.
    etat.apporteurs["APP1"] = { regimeTva: "franchise_293b", numeroTva: null };
    expect(etat.pieces[0]!.regimeTva).toBe("assujetti");
  });

  it("titre introuvable : repli « Prime exceptionnelle »", async () => {
    etat.apporteurs["APP1"] = { regimeTva: "franchise_293b", numeroTva: null };
    etat.lignes = [
      ligne("p2", "due", 10_000, {
        activite: "prime_challenge",
        palier: "challenge:00000000-0000-4000-8000-000000000000",
        factureId: PRIME,
        factureHtCents: 0,
      }),
    ];
    await facturerApporteur("APP1", MARDI);
    const lignes = captures.donnees[0]!["lignes"] as Array<{ designation: string }>;
    expect(lignes[0]!.designation).toBe("Prime exceptionnelle");
  });

  it("sans date promise lisible, l'échéance d'une prime part de l'émission", async () => {
    etat.apporteurs["APP1"] = { regimeTva: "franchise_293b", numeroTva: null };
    etat.lignes = [prime("p1", 50_000)];
    await facturerApporteur("APP1", MARDI);
    expect(captures.donnees[0]!["dateEcheance"]).toBe("5 novembre 2026");
    // Et la maison est prévenue : la date du règlement n'a pas pu être lue.
    expect(vi.mocked(enqueueEmail).mock.calls.map((c) => c[3])).toContainEqual(
      expect.objectContaining({ code: "apporteur_prime_echeance" }),
    );
  });

  it.each([
    ["à venir", "2026-09-10", "10 octobre 2026", false],
    ["déjà passée", "2026-09-01", "6 octobre 2026", true],
  ])("date promise %s : la même sur la pièce et l'alerte « à virer »", async (...cas) => {
    const [, payeeLe, attendue, alerte] = cas;
    promesse.payeeLe = payeeLe;
    etat.apporteurs["APP1"] = { regimeTva: "franchise_293b", numeroTva: null };
    etat.lignes = [prime("p1", 50_000)];
    await facturerApporteur("APP1", MARDI);
    expect(captures.donnees[0]!["dateEcheance"]).toBe(attendue);
    const charges = vi
      .mocked(enqueueEmail)
      .mock.calls.map((c) => c[3] as { code?: string; message?: string });
    const aVirer = charges.find((c) => c.code === "apporteur_autofacture_a_virer")!;
    expect(aVirer.message).toContain(`Échéance de paiement : ${attendue}.`);
    const passee = charges.find((c) => c.code === "apporteur_prime_echeance");
    expect(passee?.message?.includes("est passée") ?? false).toBe(alerte);
  });

  it("date figée (facture retardée) : aucune alerte « à virer tout de suite »", async () => {
    vi.stubEnv("APPORTEUR_VERSEMENT_MENSUEL_ENABLED", "true");
    try {
      promesse.payeeLe = "2026-09-01";
      etat.apporteurs["APP1"] = { regimeTva: "franchise_293b", numeroTva: null };
      etat.lignes = [{ ...prime("p1", 50_000), autofactureAttenteMotif: "adresse" }];
      expect(await facturerApporteur("APP1", MARDI)).toMatchObject({ ok: true });
      // La date de la pièce est figée à partir de la régularisation, pas au jour d'émission.
      expect(captures.donnees[0]!["dateEcheance"]).toBe("5 novembre 2026");
      const codes = vi.mocked(enqueueEmail).mock.calls.map((c) => (c[3] as { code?: string }).code);
      expect(codes).not.toContain("apporteur_prime_echeance");
    } finally {
      vi.unstubAllEnvs();
    }
  });
});

describe("pièce mixte : une prime retardée, l'autre jamais", () => {
  it("la prime déjà promise fixe la date au jour d'émission : l'alerte part", async () => {
    vi.stubEnv("APPORTEUR_VERSEMENT_MENSUEL_ENABLED", "true");
    try {
      promesse.payeeLe = "2026-09-01";
      etat.apporteurs["APP1"] = { regimeTva: "franchise_293b", numeroTva: null };
      etat.lignes = [
        { ...prime("p1", 50_000), autofactureAttenteMotif: "adresse" },
        prime("p2", 20_000),
      ];
      expect(await facturerApporteur("APP1", MARDI)).toMatchObject({ ok: true, commissions: 2 });
      expect(captures.donnees[0]!["dateEcheance"]).toBe("6 octobre 2026");
      const codes = vi.mocked(enqueueEmail).mock.calls.map((c) => (c[3] as { code?: string }).code);
      expect(codes).toContain("apporteur_prime_echeance");
    } finally {
      vi.unstubAllEnvs();
    }
  });
});

describe("prime due sans mandat : aucune autofacture ne la prend", () => {
  const sansMandat = () => ({
    ...prime("P0", 12_300),
    autofactureAttenteMotif: MOTIF_FACTURE_APPORTEUR,
  });

  it("seule : rien n'est facturé, ni au passage horaire ni au clic « Virement fait »", async () => {
    etat.lignes = [sansMandat()];
    expect((await facturerApporteur("APP1", MARDI)).ok).toBe(false);
    expect((await facturerCommissionsDues(MARDI)).autofactures).toBe(0);
    expect((await marquerVerse("APP1", MARDI)).ok).toBe(false);
    expect(etat.lignes[0]).toMatchObject({ statut: "due", autofactureNumero: null });
    expect(etat.pieces).toHaveLength(0);
  });

  it("à côté d'une commission : la commission se facture et se verse, la prime attend", async () => {
    etat.lignes = [ligne("C1", "due", 45_600), sansMandat()];
    expect(await facturerApporteur("APP1", MARDI)).toMatchObject({
      ok: true,
      commissions: 1,
    });
    expect(etat.pieces[0]).toMatchObject({ totalHtCents: 45_600 });
    // La prime sans pièce ne bloque pas la confirmation du virement des autres.
    expect((await marquerVerse("APP1", MARDI)).ok).toBe(true);
    expect(etat.lignes.find((l) => l.id === "C1")).toMatchObject({ statut: "versee" });
    expect(etat.lignes.find((l) => l.id === "P0")).toMatchObject({
      statut: "due",
      autofactureNumero: null,
      autofactureAttenteMotif: MOTIF_FACTURE_APPORTEUR,
    });
  });
});

describe("les e-mails d'argent disent « prime » seulement quand il n'y a que des primes", () => {
  const factures = () =>
    vi
      .mocked(envoyer)
      .mock.calls.filter(([e]) => e.gabarit === "apporteur-releve")
      .map(([e]) => e.payload["prime"] ?? false);
  const virements = () =>
    vi.mocked(envoyerConfirmationVirement).mock.calls.map(([e]) => e.prime ?? false);

  beforeEach(() => {
    vi.mocked(envoyer).mockClear();
    vi.mocked(envoyerConfirmationVirement).mockClear();
  });

  it.each([
    ["une prime seule", () => [prime("p1", 30_000)], true],
    ["une prime et une commission", () => [prime("p1", 30_000), ligne("c1", "due", 40_000)], false],
    ["une commission seule", () => [ligne("c1", "due", 40_000)], false],
  ])("facture puis virement : %s", async (_nom, lignes, attendu) => {
    etat.lignes = lignes();
    const r = await facturerApporteur("APP1", MARDI);
    if (!r.ok) throw new Error(r.message);
    expect(factures()).toEqual([attendu]);
    expect(await marquerVerse("APP1", MARDI, r.numero)).toMatchObject({ ok: true });
    expect(virements()).toEqual([attendu]);
  });

  it("suspension : la prime est dite « prime », la commission reste une commission", async () => {
    etat.lignes = [prime("p1", 30_000), ligne("c1", "due", 40_000)];
    await suspendreCommission("p1", "contestation écrite", MARDI, "admin-1");
    await suspendreCommission("c1", "contestation écrite", MARDI, "admin-1");
    await leverSuspension("c1", "admin-1", MARDI);
    expect(
      vi.mocked(envoyer).mock.calls.map(([e]) => [e.payload["etat"], e.payload["prime"] ?? false]),
    ).toEqual([
      ["suspendue", true],
      ["suspendue", false],
      ["levee", false],
    ]);
  });
});
