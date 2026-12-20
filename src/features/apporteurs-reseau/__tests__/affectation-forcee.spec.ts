// [E10a] Affectation forcée : Will attribue une entreprise à un collaborateur, motif obligatoire.
// Une attribution en cours d'un AUTRE collaborateur prime toujours : refus, aucune écriture.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const h = vi.hoisted(() => {
  const tx = {
    $executeRaw: vi.fn(async () => 1),
    apporteurReseau: { findUnique: vi.fn() },
    apporteurReseauRetrait: { findUnique: vi.fn() },
    apporteurResiliation: { findUnique: vi.fn() },
    apporteurAvenant: { findMany: vi.fn() },
    presentationEntreprise: { findMany: vi.fn(), create: vi.fn(), findFirst: vi.fn() },
    presentationReservation: { create: vi.fn(), findMany: vi.fn(async () => [] as unknown[]) },
    apporteurAffectationForcee: { create: vi.fn(), findFirst: vi.fn() },
    teamMemberDemande: { findFirst: vi.fn(), updateMany: vi.fn(), findMany: vi.fn() },
    submission: { findUnique: vi.fn() },
    declarationEnAttente: { findMany: vi.fn() },
    activityLog: { create: vi.fn() },
  };
  return {
    tx,
    ordre: [] as string[],
    transaction: vi.fn(),
    prismaApporteur: vi.fn(),
    prismaResiliation: vi.fn(),
    /** SIREN de la fiche du collaborateur ; vide par défaut. */
    sirenApporteur: { valeur: null as string | null },
    activityLogCreate: vi.fn(),
    reservationsFindMany: vi.fn(async (..._a: unknown[]) => [] as unknown[]),
    lireAutresOccupants: vi.fn(),
    enregistrerEtablissement: vi.fn(),
    lireEtablissements: vi.fn(),
    lireEtablissementParSiret: vi.fn(),
    annoncerAttribution: vi.fn(),
    retraitDe: vi.fn(),
    interrupteur: vi.fn(),
    regleDe: vi.fn(),
    lireAvenantEnregistre: vi.fn(),
  };
});

vi.mock("@/lib/prisma", () => ({
  prisma: {
    $transaction: (...a: unknown[]) => h.transaction(...a),
    // Lecture d'orientation seulement (quels SIREN verrouiller) : rien ne se décide dessus.
    apporteurReseau: { findUnique: async () => ({ siren: h.sirenApporteur.valeur }) },
    presentationReservation: { findMany: (...a: unknown[]) => h.reservationsFindMany(...a) },
  },
}));
vi.mock("@/lib/pii-crypto", () => ({
  encryptPii: (v: string) => `chiffre(${v})`,
  decryptPii: (v: string) => v.replace(/^chiffre\((.*)\)$/, "$1"),
}));
vi.mock("@/lib/security/email-hash", () => ({
  hashEmailForLookup: (v: string) => `hash(${v})`,
}));
vi.mock("../occupation", () => ({
  lireAutresOccupants: (...a: unknown[]) => h.lireAutresOccupants(...a),
}));
vi.mock("../etablissement-presentation", async (orig) => {
  const vrai = await orig<typeof import("../etablissement-presentation")>();
  return {
    ...vrai,
    enregistrerEtablissement: (...a: unknown[]) => h.enregistrerEtablissement(...a),
    lireEtablissements: (...a: unknown[]) => h.lireEtablissements(...a),
  };
});
vi.mock("../annuaire", () => ({
  lireEtablissementParSiret: (...a: unknown[]) => h.lireEtablissementParSiret(...a),
}));
vi.mock("../attribution-annonce", () => ({
  annoncerAttribution: (...a: unknown[]) => h.annoncerAttribution(...a),
}));
vi.mock("../retrait", () => ({ retraitDe: (...a: unknown[]) => h.retraitDe(...a) }));
vi.mock("../avenant/depot", () => ({
  lireAvenantEnregistre: (...a: unknown[]) => h.lireAvenantEnregistre(...a),
}));
vi.mock("../interrupteur-rendez-vous", () => ({ validationParRendezVousActive: () => true }));
vi.mock("../regle-attribution", async (orig) => {
  const vrai = await orig<typeof import("../regle-attribution")>();
  return { ...vrai, regleDe: (...a: unknown[]) => h.regleDe(...a) };
});
vi.mock("@/server/equipe/interrupteurs", async (orig) => {
  const vrai = await orig<typeof import("@/server/equipe/interrupteurs")>();
  return { ...vrai, interrupteurEquipeActif: (...a: unknown[]) => h.interrupteur(...a) };
});

import { affecterDeForce, MESSAGE_PREMIER_RANG_EN_ATTENTE } from "../affectation-forcee";
import { attributaireDeLaCommande, AVANT_2_6 } from "../etablissement-presentation";
import { finDeProtectionRendezVous, finReservation } from "../regle-attribution";
import { lireReservations } from "../reservation-presentation";

const APPORTEUR = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
const AUTRE = "11111111-2222-4333-8444-555555555555";
const DEMANDE = "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee";
const EVENEMENT = "cm0evenement000000000000";
const SIRET = "73282932000074";
const SIREN = "732829320";
const MAINT = new Date("2026-12-07T10:00:00Z");
const MOTIF = "Entreprise connue avant la page, décision de Williams.";
const BASE = {
  apporteurId: APPORTEUR,
  siret: SIRET,
  motif: MOTIF,
  parId: "admin-1",
  maintenant: MAINT,
  personneNom: "Claire Durand",
  personneEmail: "claire@exemple.fr",
};

function ecritures(): number {
  return (
    h.tx.presentationEntreprise.create.mock.calls.length +
    h.tx.presentationReservation.create.mock.calls.length +
    h.tx.apporteurAffectationForcee.create.mock.calls.length +
    h.tx.teamMemberDemande.updateMany.mock.calls.length +
    h.enregistrerEtablissement.mock.calls.length +
    h.activityLogCreate.mock.calls.length +
    h.annoncerAttribution.mock.calls.length
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  h.ordre.length = 0;
  h.interrupteur.mockResolvedValue(true);
  h.sirenApporteur.valeur = null;
  h.prismaApporteur.mockResolvedValue({ statut: "signe", signatureApporteur: null });
  h.prismaResiliation.mockResolvedValue(null);
  h.retraitDe.mockResolvedValue(null);
  h.tx.apporteurReseauRetrait.findUnique.mockImplementation(async () => {
    const d = (await h.retraitDe()) as Date | null;
    return d ? { retireAt: d, remisLe: null } : null;
  });
  h.tx.apporteurResiliation.findUnique.mockImplementation((...a: unknown[]) =>
    h.prismaResiliation(...a),
  );
  h.tx.apporteurAffectationForcee.findFirst.mockResolvedValue(null);
  h.lireAvenantEnregistre.mockResolvedValue(null);
  h.regleDe.mockReturnValue(null);
  h.lireEtablissementParSiret.mockResolvedValue({
    ok: true,
    entreprise: { denomination: "Boulangerie Martin" },
  });
  h.transaction.mockImplementation(async (fn: (tx: typeof h.tx) => unknown, options: unknown) => {
    h.ordre.push(`transaction:${JSON.stringify(options)}`);
    return fn(h.tx);
  });
  h.tx.$executeRaw.mockImplementation(async () => {
    h.ordre.push("verrou");
    return 1;
  });
  h.tx.presentationEntreprise.findMany.mockResolvedValue([]);
  h.tx.presentationEntreprise.create.mockResolvedValue({ id: "p-nouvelle" });
  h.tx.presentationEntreprise.findFirst.mockResolvedValue({ id: "p-deja" });
  h.tx.presentationReservation.create.mockResolvedValue({});
  h.tx.apporteurAffectationForcee.create.mockResolvedValue({});
  h.tx.teamMemberDemande.findFirst.mockResolvedValue(null);
  h.tx.teamMemberDemande.findMany.mockResolvedValue([]);
  h.tx.teamMemberDemande.updateMany.mockResolvedValue({ count: 1 });
  // Une seule lecture « fiche » : le contrôle du collaborateur (select.statut) ou le prénom d'un occupant.
  h.tx.apporteurReseau.findUnique.mockImplementation(async (a: { select?: { statut?: true } }) => {
    if (a?.select?.statut) {
      const f = (await h.prismaApporteur()) as Record<string, unknown> | null;
      return f ? { siren: h.sirenApporteur.valeur, prenom: "chiffre(Mélanie)", ...f } : null;
    }
    return { prenom: "chiffre(Éloïse)", nom: "chiffre(Lefèvre)" };
  });
  h.tx.submission.findUnique.mockResolvedValue(null);
  h.tx.declarationEnAttente.findMany.mockResolvedValue([]);
  h.lireAutresOccupants.mockResolvedValue({ autres: [], reservations: new Map() });
  h.lireEtablissements.mockResolvedValue(new Map());
  h.enregistrerEtablissement.mockImplementation(async () => {
    h.ordre.push("etablissement");
  });
  h.annoncerAttribution.mockImplementation(async () => {
    h.ordre.push("annonce");
    return true;
  });
  h.tx.activityLog.create.mockImplementation((...a: unknown[]) => h.activityLogCreate(...a));
  h.activityLogCreate.mockImplementation(async () => {
    h.ordre.push("journal");
    return {};
  });
});

describe("affecterDeForce : le geste", () => {
  it("entreprise sans autre occupant : affectée, confirmée sur-le-champ, protection à compter du geste", async () => {
    const r = await affecterDeForce(BASE);
    expect(r).toMatchObject({ ok: true, presentationId: "p-nouvelle" });
    const data = h.tx.presentationEntreprise.create.mock.calls[0]![0].data;
    expect(data).toMatchObject({
      apporteurId: APPORTEUR,
      siren: SIREN,
      statut: "confirmee",
      confirmeeAt: MAINT,
      protegeeJusquAt: finDeProtectionRendezVous(MAINT),
      recueAt: MAINT,
      note: "Affectation par l'administrateur",
      denomination: "Boulangerie Martin",
      personneNom: "chiffre(Claire Durand)",
      personneEmail: "chiffre(claire@exemple.fr)",
      personneEmailHash: "hash(claire@exemple.fr)",
    });
    expect(h.enregistrerEtablissement).toHaveBeenCalledWith("p-nouvelle", SIRET, false, h.tx);
  });

  it("même verrou par SIREN, pris en PREMIÈRE requête, transaction Serializable", async () => {
    await affecterDeForce(BASE);
    expect(h.ordre[0]).toBe('transaction:{"isolationLevel":"Serializable"}');
    expect(h.ordre[1]).toBe("verrou");
    const appel = h.tx.$executeRaw.mock.calls[0] as unknown as [TemplateStringsArray, string];
    expect(appel[0].join("?")).toContain("pg_advisory_xact_lock(hashtext(");
    expect(appel[1]).toBe(`apporteurs-siren:${SIREN}`);
    // Les autres occupants se lisent par la même transaction, sans compter ce collaborateur.
    expect(h.lireAutresOccupants).toHaveBeenCalledWith(
      h.tx,
      expect.objectContaining({ siren: SIREN, saufApporteurId: APPORTEUR }),
    );
  });

  it("une prise en charge de la Société ne bloque pas (l'objet du geste) : le module ne la lit pas", async () => {
    const source = readFileSync(join(__dirname, "..", "affectation-forcee.ts"), "utf8");
    expect(source).not.toMatch(/priseEnChargeSocieteOccupe|lirePrisesEnChargeVivantes/);
    expect(source).not.toMatch(/from "\.\/presentations"/);
    expect((await affecterDeForce(BASE)).ok).toBe(true);
  });

  it("trace double : table des affectations (motif en entier) et journal d'activité sans motif ni nom", async () => {
    await affecterDeForce({ ...BASE, evenementId: EVENEMENT });
    expect(h.tx.apporteurAffectationForcee.create.mock.calls[0]![0].data).toMatchObject({
      apporteurId: APPORTEUR,
      siren: SIREN,
      siret: SIRET,
      presentationId: "p-nouvelle",
      motif: MOTIF,
      parId: "admin-1",
      autreOccupant: false,
    });
    const journal = h.activityLogCreate.mock.calls[0]![0].data;
    expect(journal).toMatchObject({
      adminUserId: "admin-1",
      action: "presentation.affectation_forcee",
      targetType: "presentation_entreprise",
      targetId: "p-nouvelle",
      changes: { apporteurId: APPORTEUR, siren: SIREN, evenementId: EVENEMENT },
    });
    const brut = JSON.stringify(journal);
    expect(brut).not.toContain("Williams");
    expect(brut).not.toContain("Claire");
    expect(brut).not.toContain("claire@");
  });

  it("aucun e-mail avant l'annonce : l'annonce part APRÈS la transaction, une seule fois", async () => {
    await affecterDeForce({ ...BASE, evenementId: EVENEMENT });
    expect(h.annoncerAttribution).toHaveBeenCalledTimes(1);
    expect(h.annoncerAttribution).toHaveBeenCalledWith("p-nouvelle", "confirmee");
    expect(h.ordre.indexOf("annonce")).toBeGreaterThan(h.ordre.indexOf("etablissement"));
    expect(h.ordre.indexOf("annonce")).toBeGreaterThan(h.ordre.indexOf("verrou"));
  });

  it("l'annonce en échec ne défait pas l'affectation (fail-soft)", async () => {
    h.annoncerAttribution.mockRejectedValue(new Error("panne"));
    expect(await affecterDeForce(BASE)).toMatchObject({ ok: true, presentationId: "p-nouvelle" });
  });

  it("le journal d'activité est écrit DANS la transaction : son échec défait l'affectation, aucune annonce", async () => {
    h.activityLogCreate.mockRejectedValue(new Error("panne"));
    await expect(affecterDeForce(BASE)).rejects.toThrow("panne");
    expect(h.annoncerAttribution).not.toHaveBeenCalled();
  });

  it("le journal passe par le client de la transaction, avant l'annonce", async () => {
    await affecterDeForce(BASE);
    expect(h.tx.activityLog.create).toHaveBeenCalledTimes(1);
    expect(h.ordre.indexOf("journal")).toBeLessThan(h.ordre.indexOf("annonce"));
  });
});

describe("affecterDeForce : un autre collaborateur suit déjà l'entreprise (Q1 tranchée)", () => {
  const AUTRE_EN_COURS = {
    id: "p-ancienne",
    apporteurId: AUTRE,
    statut: "confirmee",
    contactEnvoyeAt: null,
    recueAt: new Date("2026-10-01T10:00:00Z"),
    protegeeJusquAt: new Date("2027-03-01T10:00:00Z"),
  };

  it("attribution en cours d'un autre : refus avec le prénom, AUCUNE écriture", async () => {
    h.lireAutresOccupants.mockResolvedValue({ autres: [AUTRE_EN_COURS], reservations: new Map() });
    const r = await affecterDeForce(BASE);
    expect(r).toEqual({
      ok: false,
      message: "Entreprise déjà suivie par Éloïse : la commande lui revient",
    });
    expect(ecritures()).toBe(0);
  });

  it("réservation en cours d'un autre : même refus, aucune écriture", async () => {
    h.lireAutresOccupants.mockResolvedValue({
      autres: [
        {
          ...AUTRE_EN_COURS,
          statut: "reservee",
          protegeeJusquAt: null,
          recueAt: new Date("2026-12-01T10:00:00Z"),
        },
      ],
      reservations: new Map([
        [
          "p-ancienne",
          {
            presentationId: "p-ancienne",
            reserveeJusquAt: new Date("2027-01-30T22:59:59Z"),
            echueAt: null,
            rendezVousPrisAt: null,
            valideeAt: null,
          } as never,
        ],
      ]),
    });
    const r = await affecterDeForce(BASE);
    expect(r.ok).toBe(false);
    expect((r as { message: string }).message).toBe(
      "Entreprise déjà suivie par Éloïse : la commande lui revient",
    );
    expect(ecritures()).toBe(0);
  });

  it("attribution d'un autre ÉCHUE : plus d'occupant, l'affectation passe", async () => {
    h.lireAutresOccupants.mockResolvedValue({
      autres: [{ ...AUTRE_EN_COURS, protegeeJusquAt: new Date("2026-11-01T10:00:00Z") }],
      reservations: new Map(),
    });
    expect((await affecterDeForce(BASE)).ok).toBe(true);
  });

  it("le prénom n'est jamais écrit dans un journal ni dans la table des affectations", async () => {
    h.lireAutresOccupants.mockResolvedValue({ autres: [AUTRE_EN_COURS], reservations: new Map() });
    await affecterDeForce(BASE);
    expect(JSON.stringify(h.activityLogCreate.mock.calls)).not.toContain("Éloïse");
    expect(h.tx.apporteurAffectationForcee.create).not.toHaveBeenCalled();
  });

  it("la signature ne porte ni besoinConfirmation ni confirmeAutreOccupant", () => {
    const source = readFileSync(join(__dirname, "..", "affectation-forcee.ts"), "utf8");
    expect(source).not.toContain("besoinConfirmation");
    expect(source).not.toContain("confirmeAutreOccupant");
  });
});

describe("affecterDeForce : file d'attente d'un AUTRE collaborateur (art. 3.5, relecture Opus)", () => {
  const LIGNE = {
    id: "l1",
    apporteurId: AUTRE,
    siren: SIREN,
    siret: SIRET,
    recueAt: new Date("2026-09-01T10:00:00Z"),
  };

  it("premier rang informé dont les quinze jours courent : refus, aucune écriture", async () => {
    h.tx.declarationEnAttente.findMany.mockImplementation(
      async (a: { where: { statut: unknown } }) =>
        a.where.statut === "informee"
          ? [{ ...LIGNE, statut: "informee", fenetreFinAt: new Date("2026-12-15T22:59:59Z") }]
          : [],
    );
    const r = await affecterDeForce(BASE);
    expect(r).toEqual({ ok: false, message: MESSAGE_PREMIER_RANG_EN_ATTENTE });
    expect(ecritures()).toBe(0);
  });

  it("premier rang en attente (l'occupation a pris fin, il sera informé) : refus, aucune écriture", async () => {
    h.tx.declarationEnAttente.findMany.mockImplementation(
      async (a: { where: { statut: unknown } }) =>
        a.where.statut === "en_attente" ? [{ ...LIGNE, statut: "en_attente" }] : [],
    );
    const r = await affecterDeForce(BASE);
    expect(r).toEqual({ ok: false, message: MESSAGE_PREMIER_RANG_EN_ATTENTE });
    expect(ecritures()).toBe(0);
  });

  it("ce collaborateur est lui-même premier rang : l'affectation passe", async () => {
    h.tx.declarationEnAttente.findMany.mockImplementation(
      async (a: { where: { statut: unknown } }) =>
        a.where.statut === "en_attente"
          ? [
              {
                ...LIGNE,
                id: "l0",
                apporteurId: APPORTEUR,
                recueAt: new Date("2026-08-01T10:00:00Z"),
              },
              { ...LIGNE, statut: "en_attente" },
            ]
          : [],
    );
    expect(await affecterDeForce(BASE)).toMatchObject({ ok: true, presentationId: "p-nouvelle" });
  });

  it("ligne d'un autre établissement de la même entreprise : ne bloque pas", async () => {
    h.tx.declarationEnAttente.findMany.mockImplementation(
      async (a: { where: { statut: unknown } }) =>
        a.where.statut === "en_attente"
          ? [{ ...LIGNE, siret: "73282932000082", statut: "en_attente" }]
          : [],
    );
    expect(await affecterDeForce(BASE)).toMatchObject({ ok: true, presentationId: "p-nouvelle" });
  });
});

describe("affecterDeForce : double clic et contrôles", () => {
  it("ce collaborateur suit déjà l'entreprise (réservée ou confirmée) : refus, aucune écriture", async () => {
    h.tx.presentationEntreprise.findMany.mockResolvedValue([{ id: "p-sienne" }]);
    h.lireEtablissements.mockResolvedValue(new Map([["p-sienne", AVANT_2_6]]));
    const r = await affecterDeForce(BASE);
    expect(r).toEqual({ ok: false, message: "Ce collaborateur suit déjà cette entreprise." });
    expect(ecritures()).toBe(0);
  });

  it("même collaborateur, mais sur un AUTRE établissement : l'affectation passe", async () => {
    h.tx.presentationEntreprise.findMany.mockResolvedValue([{ id: "p-sienne" }]);
    h.lireEtablissements.mockResolvedValue(
      new Map([["p-sienne", { siret: "73282932000082", entreprise: false, exclus: [] }]]),
    );
    expect((await affecterDeForce(BASE)).ok).toBe(true);
  });

  it.each([
    ["vide", ""],
    ["espaces", "               "],
    ["14 caractères", "x".repeat(14)],
  ])("motif %s : refus, rien d'écrit", async (_n, motif) => {
    const r = await affecterDeForce({ ...BASE, motif });
    expect(r.ok).toBe(false);
    expect(h.transaction).not.toHaveBeenCalled();
    expect(ecritures()).toBe(0);
  });

  it("motif de 14 caractères : refus, aucune écriture", async () => {
    const r = await affecterDeForce({ ...BASE, motif: "x".repeat(14) });
    expect(r.ok).toBe(false);
    expect(h.transaction).not.toHaveBeenCalled();
    expect(ecritures()).toBe(0);
  });

  it("motif de 15 caractères : accepté", async () => {
    expect((await affecterDeForce({ ...BASE, motif: "x".repeat(15) })).ok).toBe(true);
  });

  it("interrupteur éteint : refus, rien d'écrit", async () => {
    h.interrupteur.mockResolvedValue(false);
    const r = await affecterDeForce(BASE);
    expect(r.ok).toBe(false);
    expect(h.transaction).not.toHaveBeenCalled();
    expect(ecritures()).toBe(0);
  });

  it("interrupteur illisible : refus (jamais d'affectation dans le doute)", async () => {
    h.interrupteur.mockRejectedValue(new Error("base"));
    expect((await affecterDeForce(BASE)).ok).toBe(false);
  });

  it("collaborateur non signé ou inconnu : refus", async () => {
    h.prismaApporteur.mockResolvedValue({ statut: "a_signer", signatureApporteur: null });
    expect((await affecterDeForce(BASE)).ok).toBe(false);
    h.prismaApporteur.mockResolvedValue(null);
    expect((await affecterDeForce(BASE)).ok).toBe(false);
    expect(ecritures()).toBe(0);
  });

  it("collaborateur retiré du réseau : refus", async () => {
    h.retraitDe.mockResolvedValue(new Date("2026-11-01T00:00:00Z"));
    expect((await affecterDeForce(BASE)).ok).toBe(false);
    expect(ecritures()).toBe(0);
  });

  it("résiliation dont l'effet est passé : refus ; résiliation notifiée (préavis) : permis", async () => {
    h.prismaResiliation.mockResolvedValue({
      effetLe: new Date("2026-12-01T00:00:00Z"),
      executeeAt: null,
    });
    expect((await affecterDeForce(BASE)).ok).toBe(false);
    h.prismaResiliation.mockResolvedValue({
      effetLe: new Date("2026-12-01T00:00:00Z"),
      executeeAt: new Date("2026-12-01T00:00:00Z"),
    });
    expect((await affecterDeForce(BASE)).ok).toBe(false);
    h.prismaResiliation.mockResolvedValue({
      effetLe: new Date("2027-02-01T00:00:00Z"),
      executeeAt: null,
    });
    expect((await affecterDeForce(BASE)).ok).toBe(true);
  });

  it("SIRET invalide : refus ; registre muet et pas de demande : « Indiquez le SIRET d'un établissement connu du registre. »", async () => {
    expect((await affecterDeForce({ ...BASE, siret: "123" })).ok).toBe(false);
    h.lireEtablissementParSiret.mockResolvedValue({ ok: false, raison: "indisponible" });
    expect(await affecterDeForce(BASE)).toEqual({
      ok: false,
      message: "Indiquez le SIRET d'un établissement connu du registre.",
    });
    expect(ecritures()).toBe(0);
  });

  it("sans demande liée : personne jointe et e-mail obligatoires", async () => {
    const attendu = { ok: false, message: "Indiquez la personne et l'entreprise" };
    expect(await affecterDeForce({ ...BASE, personneNom: "" })).toEqual(attendu);
    expect(await affecterDeForce({ ...BASE, personneEmail: "" })).toEqual(attendu);
    expect(await affecterDeForce({ ...BASE, personneEmail: "pas-un-courriel" })).toEqual(attendu);
    expect(ecritures()).toBe(0);
  });
});

describe("affecterDeForce : depuis une demande ou une visio réservée", () => {
  const SUBMISSION = {
    companyName: "Café du Port",
    contactName: "chiffre(Jean Petit)",
    contactEmail: "chiffre(jean@exemple.fr)",
    contactPhone: "chiffre(0600000000)",
  };

  it("la personne et l'entreprise viennent de la demande ; lien posé pour la page du collaborateur", async () => {
    h.tx.teamMemberDemande.findFirst.mockResolvedValue({
      id: DEMANDE,
      apporteurId: APPORTEUR,
      submissionId: "s1",
      presentationId: null,
    });
    h.tx.submission.findUnique.mockResolvedValue(SUBMISSION);
    const r = await affecterDeForce({
      apporteurId: APPORTEUR,
      siret: SIRET,
      motif: MOTIF,
      parId: "admin-1",
      maintenant: MAINT,
      demandeId: DEMANDE,
    });
    expect(r.ok).toBe(true);
    const data = h.tx.presentationEntreprise.create.mock.calls[0]![0].data;
    expect(data).toMatchObject({
      denomination: "Café du Port",
      personneNom: "chiffre(Jean Petit)",
      personneEmail: "chiffre(jean@exemple.fr)",
      personneTelephone: "chiffre(0600000000)",
      personneEmailHash: "hash(jean@exemple.fr)",
    });
    expect(h.lireEtablissementParSiret).not.toHaveBeenCalled();
    expect(h.tx.apporteurAffectationForcee.create.mock.calls[0]![0].data.demandeId).toBe(DEMANDE);
    expect(h.tx.teamMemberDemande.updateMany).toHaveBeenCalledWith({
      where: { id: DEMANDE, apporteurId: APPORTEUR, presentationId: null },
      data: { presentationId: "p-nouvelle" },
    });
  });

  it("demande de la page d'un AUTRE collaborateur : l'affectation passe, mais la demande n'est pas liée à ce collaborateur", async () => {
    h.tx.teamMemberDemande.findFirst.mockResolvedValue({
      id: DEMANDE,
      apporteurId: AUTRE,
      submissionId: "s1",
      presentationId: null,
    });
    h.tx.submission.findUnique.mockResolvedValue(SUBMISSION);
    const r = await affecterDeForce({
      apporteurId: APPORTEUR,
      siret: SIRET,
      motif: MOTIF,
      parId: "admin-1",
      maintenant: MAINT,
      demandeId: DEMANDE,
    });
    expect(r.ok).toBe(true);
    expect(h.tx.teamMemberDemande.updateMany).not.toHaveBeenCalled();
    expect(h.tx.apporteurAffectationForcee.create.mock.calls[0]![0].data.demandeId).toBe(DEMANDE);
  });

  it("demande introuvable : refus, aucune écriture", async () => {
    h.tx.teamMemberDemande.findFirst.mockResolvedValue(null);
    const r = await affecterDeForce({ ...BASE, demandeId: DEMANDE });
    expect(r.ok).toBe(false);
    expect(ecritures()).toBe(0);
  });

  it("visio réservée directement (evenementId, sans demande) : une présentation, trace dans le journal, aucun e-mail avant l'annonce", async () => {
    const r = await affecterDeForce({ ...BASE, evenementId: EVENEMENT });
    expect(r.ok).toBe(true);
    expect(h.tx.presentationEntreprise.create).toHaveBeenCalledTimes(1);
    expect(h.activityLogCreate.mock.calls[0]![0].data.changes.evenementId).toBe(EVENEMENT);
    expect(h.tx.teamMemberDemande.findFirst).not.toHaveBeenCalled();
    // La règle de la fenêtre de 10 jours ne s'applique pas : aucune lecture de fenêtre.
    const source = readFileSync(join(__dirname, "..", "affectation-forcee.ts"), "utf8");
    expect(source).not.toMatch(/lireFenetre|fenetrePage/);
  });
});

describe("affecterDeForce : la ligne de réservation (règle par rendez-vous)", () => {
  it("règle par rendez-vous : une ligne validée, source « affectation », motif tronqué à 200", async () => {
    h.regleDe.mockReturnValue("rendez_vous");
    const long = "m".repeat(300);
    await affecterDeForce({ ...BASE, motif: long });
    const d = h.tx.presentationReservation.create.mock.calls[0]![0].data;
    expect(d).toMatchObject({
      presentationId: "p-nouvelle",
      regle: "rendez_vous",
      reserveeJusquAt: finReservation(MAINT),
      valideeAt: MAINT,
      validationSource: "affectation",
      valideeParId: "admin-1",
    });
    expect(d.validationMotif).toHaveLength(200);
    // La table des affectations garde le motif en entier.
    expect(h.tx.apporteurAffectationForcee.create.mock.calls[0]![0].data.motif).toBe(long);
  });

  it("contrat 2.6 et antérieur (aucune règle) : aucune ligne, la présentation confirmée suffit", async () => {
    h.regleDe.mockReturnValue(null);
    await affecterDeForce(BASE);
    expect(h.tx.presentationReservation.create).not.toHaveBeenCalled();
  });
});

describe("contrat app/worker : la valeur « affectation » de validationSource", () => {
  const passage = readFileSync(join(__dirname, "..", "passage-quotidien.ts"), "utf8");

  it("le passage quotidien ne compare validationSource qu'à « commande »", () => {
    const comparaisons = [...passage.matchAll(/validationSource\s*(===|!==|==|!=)\s*"([^"]+)"/g)];
    expect(comparaisons.length).toBeGreaterThan(0);
    for (const c of comparaisons) expect(c[2]).toBe("commande");
    expect(passage).not.toMatch(/validationSource:\s*\{\s*(in|notIn)/);
  });

  it("une ligne validée par affectation (valideeAt posé) n'est pas revalidée par une commande", () => {
    // `updateMany where valideeAt: null` rend 0 : la validation par commande ne la touche pas.
    expect(passage).toMatch(
      /presentationReservation\.updateMany\(\{\s*where:\s*\{\s*presentationId,\s*valideeAt:\s*null\s*\}/,
    );
  });

  it("la lecture des réservations accepte la source « affectation » sans lever", async () => {
    {
      h.reservationsFindMany.mockResolvedValue([
        {
          presentationId: "p1",
          regle: "rendez_vous",
          reserveeJusquAt: new Date("2027-01-01T00:00:00Z"),
          echueAt: null,
          rendezVousPrisAt: null,
          rendezVousAt: null,
          rendezVousCle: null,
          validationSource: "affectation",
          valideeAt: MAINT,
        },
      ]);
    }
    const m = await lireReservations(["p1"]);
    expect(m.get("p1")?.validationSource).toBe("affectation");
  });
});

describe("commande signée après une affectation : jamais deux commissions", () => {
  const etab = { siret: SIRET, entreprise: false, etendue: false, exclus: [] as string[] };
  const ancienne = {
    id: "ancienne",
    recueAt: new Date("2026-10-01T10:00:00Z"),
    etablissement: etab,
  };
  const affectation = { id: "affectation", recueAt: MAINT, etablissement: etab };

  it("deux présentations confirmées sur le même établissement et UNE commande : une seule attributaire (la plus ancienne)", () => {
    const r = attributaireDeLaCommande([affectation, ancienne] as never, SIRET);
    expect(r).toMatchObject({ presentation: { id: "ancienne" } });
    expect("aAttribuer" in (r ?? {})).toBe(false);
  });
});

describe("affecterDeForce : propre entreprise du collaborateur (refus net)", () => {
  it("même SIREN : refus neutre sans code, aucune présentation, aucune commission, aucune écriture", async () => {
    h.sirenApporteur.valeur = SIREN;
    const r = await affecterDeForce(BASE);
    expect(r).toEqual({
      ok: false,
      message: "Cette entreprise ne peut pas être attribuée à ce collaborateur.",
    });
    expect(ecritures()).toBe(0);
    expect(h.tx.presentationEntreprise.create).not.toHaveBeenCalled();
    expect(h.activityLogCreate).not.toHaveBeenCalled();
  });

  it("même SIREN, MÊME avec la case de confirmation : refus identique, aucune écriture", async () => {
    h.sirenApporteur.valeur = SIREN;
    const r = await affecterDeForce({ ...BASE, confirmeMemeEntreprise: true });
    expect(r).toEqual({
      ok: false,
      message: "Cette entreprise ne peut pas être attribuée à ce collaborateur.",
    });
    expect(ecritures()).toBe(0);
    expect(h.tx.presentationEntreprise.create).not.toHaveBeenCalled();
  });

  it("SIREN de la fiche écrit comme un SIRET : même entreprise quand même", async () => {
    h.sirenApporteur.valeur = "73282932000099";
    expect(await affecterDeForce(BASE)).toMatchObject({ ok: false });
    expect(ecritures()).toBe(0);
  });

  it("deux SIREN vides ne sont JAMAIS égaux : le geste passe", async () => {
    h.sirenApporteur.valeur = "";
    expect((await affecterDeForce(BASE)).ok).toBe(true);
  });

  it("autre SIREN : passe sans case", async () => {
    h.sirenApporteur.valeur = "123456782";
    expect((await affecterDeForce(BASE)).ok).toBe(true);
  });

  it("suivie par un autre : refusée MÊME avec la case", async () => {
    h.sirenApporteur.valeur = SIREN;
    h.lireAutresOccupants.mockResolvedValue({
      autres: [
        {
          id: "p-ancienne",
          apporteurId: AUTRE,
          statut: "confirmee",
          contactEnvoyeAt: null,
          recueAt: new Date("2026-10-01T10:00:00Z"),
          protegeeJusquAt: new Date("2027-03-01T10:00:00Z"),
        },
      ],
      reservations: new Map(),
    });
    const r = await affecterDeForce({ ...BASE, confirmeMemeEntreprise: true });
    expect(r).toEqual({
      ok: false,
      message: "Entreprise déjà suivie par Éloïse : la commande lui revient",
    });
    expect(ecritures()).toBe(0);
  });
  it("suivie par un autre : même refus sans la case, aucune écriture", async () => {
    h.sirenApporteur.valeur = SIREN;
    h.lireAutresOccupants.mockResolvedValue({
      autres: [
        {
          id: "p-ancienne",
          apporteurId: AUTRE,
          statut: "confirmee",
          contactEnvoyeAt: null,
          recueAt: new Date("2026-10-01T10:00:00Z"),
          protegeeJusquAt: new Date("2027-03-01T10:00:00Z"),
        },
      ],
      reservations: new Map(),
    });
    const r = await affecterDeForce(BASE);
    expect(r).toEqual({
      ok: false,
      message: "Entreprise déjà suivie par Éloïse : la commande lui revient",
    });
    expect(ecritures()).toBe(0);
  });
});

describe("affecterDeForce : le collaborateur est relu dans la transaction", () => {
  it("suspendu entre l'ouverture et l'envoi : refus, aucune écriture", async () => {
    h.prismaApporteur.mockResolvedValue({ statut: "suspendu", signatureApporteur: null });
    const r = await affecterDeForce(BASE);
    expect(r).toEqual({
      ok: false,
      message: "Choisissez un collaborateur dont le contrat est signé.",
    });
    expect(h.transaction).toHaveBeenCalledTimes(1);
    expect(ecritures()).toBe(0);
  });

  it("le contrôle se fait sous le verrou, jamais avant", async () => {
    h.tx.apporteurReseau.findUnique.mockImplementation(
      async (a: { select?: { statut?: true } }) => {
        if (a?.select?.statut) h.ordre.push("controle");
        return {
          statut: "signe",
          signatureApporteur: null,
          siren: null,
          prenom: "chiffre(Mélanie)",
        };
      },
    );
    await affecterDeForce(BASE);
    expect(h.ordre.indexOf("controle")).toBeGreaterThan(h.ordre.indexOf("verrou"));
  });

  it("verrous par SIREN dans l'ordre trié, sans doublon", async () => {
    h.sirenApporteur.valeur = "123456782";
    await affecterDeForce(BASE);
    const verrous = h.tx.$executeRaw.mock.calls.map((c) => (c as unknown as [unknown, string])[1]);
    expect(verrous).toEqual(["apporteurs-siren:123456782", `apporteurs-siren:${SIREN}`]);
    h.tx.$executeRaw.mockClear();
    h.sirenApporteur.valeur = SIREN;
    await affecterDeForce(BASE);
    expect(h.tx.$executeRaw).toHaveBeenCalledTimes(1);
  });
});

describe("affecterDeForce : SIRET différent de celui de la demande", () => {
  const ligne = (siret: string | null, siren: string | null) => ({
    id: DEMANDE,
    apporteurId: APPORTEUR,
    submissionId: "s1",
    presentationId: null,
    siret,
    siren,
  });
  beforeEach(() => {
    h.tx.submission.findUnique.mockResolvedValue({
      companyName: "Boulangerie Martin",
      contactName: "chiffre(Claire Durand)",
      contactEmail: "chiffre(claire@exemple.fr)",
      contactPhone: null,
    });
  });

  it("même SIREN, autre établissement : permis, avec avertissement", async () => {
    h.tx.teamMemberDemande.findFirst.mockResolvedValue(ligne("73282932000099", SIREN));
    const r = await affecterDeForce({ ...BASE, demandeId: DEMANDE });
    expect(r).toMatchObject({ ok: true });
    expect((r as { avertissement?: string }).avertissement).toBeTruthy();
  });

  it("autre SIREN : refus siret_different, aucune écriture", async () => {
    h.tx.teamMemberDemande.findFirst.mockResolvedValue(ligne("12345678200010", "123456782"));
    const r = await affecterDeForce({ ...BASE, demandeId: DEMANDE });
    expect(r).toMatchObject({ ok: false, code: "siret_different" });
    expect(ecritures()).toBe(0);
  });

  it("même SIRET : aucun avertissement", async () => {
    h.tx.teamMemberDemande.findFirst.mockResolvedValue(ligne(SIRET, SIREN));
    const r = await affecterDeForce({ ...BASE, demandeId: DEMANDE });
    expect(r).toMatchObject({ ok: true });
    expect(r).not.toHaveProperty("avertissement");
  });
});

describe("affecterDeForce : double envoi pour la même demande", () => {
  it("l'attribution existe déjà : succès « déjà fait », aucune écriture ni annonce", async () => {
    h.tx.apporteurAffectationForcee.findFirst.mockResolvedValue({ presentationId: "p-deja" });
    const r = await affecterDeForce({ ...BASE, demandeId: DEMANDE });
    expect(r).toMatchObject({ ok: true, presentationId: "p-deja", dejaFait: true });
    expect(ecritures()).toBe(0);
  });

  it("plusieurs attributions pour la même demande : la plus récente est lue", async () => {
    h.tx.apporteurAffectationForcee.findFirst.mockResolvedValue({ presentationId: "p-deja" });
    await affecterDeForce({ ...BASE, demandeId: DEMANDE });
    expect(h.tx.apporteurAffectationForcee.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({ orderBy: { creeAt: "desc" } }),
    );
  });
});

describe("affecterDeForce : la fiche relue sous verrou", () => {
  it("SIREN de la fiche changé entre la lecture d'orientation et le verrou : refus, aucune écriture", async () => {
    h.sirenApporteur.valeur = null;
    h.prismaApporteur.mockResolvedValue({
      statut: "signe",
      signatureApporteur: null,
      siren: "123456782",
    });
    const r = await affecterDeForce(BASE);
    expect(r).toEqual({
      ok: false,
      message: "La fiche de ce collaborateur vient de changer : réessayez.",
    });
    expect(h.tx.presentationEntreprise.create).not.toHaveBeenCalled();
    expect(ecritures()).toBe(0);
  });
});

describe("affecterDeForce : aucune lecture « table absente » dans la transaction", () => {
  it("une erreur P2021 d'une lecture de la transaction remonte (elle casserait la transaction)", async () => {
    h.retraitDe.mockRejectedValue(Object.assign(new Error("absente"), { code: "P2021" }));
    await expect(affecterDeForce(BASE)).rejects.toThrow("absente");
    expect(ecritures()).toBe(0);
  });
  it("la file d'attente absente remonte aussi", async () => {
    h.tx.declarationEnAttente.findMany.mockRejectedValue(
      Object.assign(new Error("absente"), { code: "P2021" }),
    );
    await expect(affecterDeForce(BASE)).rejects.toThrow("absente");
  });
  it("les réservations des autres se lisent avec le client de la transaction", async () => {
    h.lireAutresOccupants.mockResolvedValue({
      autres: [
        {
          id: "p-autre",
          apporteurId: AUTRE,
          statut: "reservee",
          protegeeJusquAt: null,
          recueAt: new Date("2026-12-01T10:00:00Z"),
        },
      ],
      reservations: new Map(),
    });
    await affecterDeForce(BASE);
    expect(h.tx.presentationReservation.findMany).toHaveBeenCalledTimes(1);
    expect(h.reservationsFindMany).not.toHaveBeenCalled();
  });
});

describe("affecterDeForce : « déjà fait » seulement si la présentation vit encore", () => {
  beforeEach(() => {
    h.tx.apporteurAffectationForcee.findFirst.mockResolvedValue({ presentationId: "p-deja" });
  });
  it("présentation terminée : pas de « déjà fait », une nouvelle attribution est créée", async () => {
    h.tx.presentationEntreprise.findFirst.mockResolvedValue(null);
    const r = await affecterDeForce({ ...BASE, demandeId: DEMANDE });
    expect(r).not.toHaveProperty("dejaFait");
    expect(h.tx.presentationEntreprise.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          id: "p-deja",
          statut: { in: ["reservee", "confirmee"] },
        }),
      }),
    );
  });
  it("présentation réservée ou confirmée : « déjà fait »", async () => {
    h.tx.presentationEntreprise.findFirst.mockResolvedValue({ id: "p-deja" });
    const r = await affecterDeForce({ ...BASE, demandeId: DEMANDE });
    expect(r).toMatchObject({ ok: true, presentationId: "p-deja", dejaFait: true });
    expect(ecritures()).toBe(0);
  });
});

describe("affecterDeForce : SIREN de la demande", () => {
  it("la demande porte un SIREN vide et un SIRET d'une autre entreprise : refus siret_different", async () => {
    h.tx.teamMemberDemande.findFirst.mockResolvedValue({
      id: DEMANDE,
      apporteurId: APPORTEUR,
      submissionId: "s-1",
      presentationId: null,
      siret: "55203253400646",
      siren: "",
    });
    h.tx.submission.findUnique.mockResolvedValue({
      companyName: "Boulangerie Martin",
      contactName: "chiffre(Claire Durand)",
      contactEmail: "chiffre(claire@exemple.fr)",
      contactPhone: null,
    });
    const r = await affecterDeForce({ ...BASE, demandeId: DEMANDE });
    expect(r).toMatchObject({ ok: false, code: "siret_different" });
    expect(ecritures()).toBe(0);
  });
});

describe("textes à l'écran : « collaborateur », aucun numéro d'article", () => {
  it("les messages affichés ne disent ni « apporteur » ni « art. »", async () => {
    const m = await import("../affectation-forcee");
    for (const t of [m.MESSAGE_MEME_ENTREPRISE, m.MESSAGE_PREMIER_RANG_EN_ATTENTE]) {
      expect(t).not.toMatch(/apporteur|art\./i);
    }
  });
});
