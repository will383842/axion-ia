/**
 * PANNE DE LECTURE DE L'EXAMEN PENDANT L'ÉTAPE DES COMMISSIONS, contre un VRAI Postgres.
 *
 *     DATABASE_URL=postgresql://…/axion_test pnpm exec vitest run --config vitest.integration.config.ts tests/integration/apporteurs/examen-panne-commissions-postgres.spec.ts
 *
 * Le passage quotidien réel (`passerReseauApporteurs`) : une panne de lecture de l'examen n'arrête pas toute l'étape.
 * Seule la commission de la présentation née d'un appel attend (rien n'est créé par défaut, une alerte part) ; la
 * commission d'une présentation ordinaire naît comme d'habitude. Aucune donnée réelle (SIREN fictifs). Sans
 * `DATABASE_URL` d'une base jetable, il se SAUTE.
 */
// @vitest-environment node

import { randomUUID } from "node:crypto";

import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const h = vi.hoisted(() => ({
  panneSonde: false,
  panneSousVerrou: null as null | Set<string>,
  alertes: [] as string[],
}));
vi.mock("@/features/apporteurs-reseau/signaler", () => ({ signalerErreurReseau: () => undefined }));
vi.mock("@/features/apporteurs-reseau/alerte-interne", () => ({
  alerteInterne: async (a: { code: string }) => {
    h.alertes.push(a.code);
    return true;
  },
}));
vi.mock("@/features/apporteurs-reseau/envois", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  envoyer: async () => "envoye",
}));
vi.mock("@/features/apporteurs-reseau/examen-commission", async (importOriginal) => {
  const reel =
    await importOriginal<typeof import("@/features/apporteurs-reseau/examen-commission")>();
  return {
    ...reel,
    examenDisponible: async () => {
      if (h.panneSonde) throw new Error("panne de lecture simulée");
      return reel.examenDisponible();
    },
    etatExamenDansTransaction: async (...a: Parameters<typeof reel.etatExamenDansTransaction>) => {
      if (h.panneSousVerrou && (a[1] ?? []).some((id) => h.panneSousVerrou?.has(id)))
        throw new Error("panne de lecture simulée");
      return reel.etatExamenDansTransaction(...a);
    },
  };
});

const url = process.env["DATABASE_URL"];
const jetable = (() => {
  if (!url) return false;
  try {
    const u = new URL(url);
    const base = decodeURIComponent(u.pathname.replace(/^\//, ""));
    return (
      ["localhost", "127.0.0.1", "postgres"].includes(u.hostname) &&
      (/test/i.test(base) || base === "axion_ia_ci") &&
      process.env["NODE_ENV"] !== "production"
    );
  } catch {
    return false;
  }
})();

describe.skipIf(!jetable)("panne de lecture de l'examen : l'étape des commissions continue", () => {
  let pq: typeof import("@/features/apporteurs-reseau/passage-quotidien");
  let pii: typeof import("@/lib/pii-crypto");
  let prisma: typeof import("@/lib/prisma").prisma;
  const JOUR = 86_400_000;
  const MAINTENANT = new Date();
  const il_y_a = (j: number) => new Date(MAINTENANT.getTime() - j * JOUR);
  const RECEPTION = il_y_a(20);
  const SIGNEE = il_y_a(19.8);
  const DECLARATION = il_y_a(19.6);
  const TAG = "test-examen-panne";
  const crees = {
    apporteurs: [] as string[],
    presentations: [] as string[],
    demandes: [] as string[],
    clients: [] as string[],
    devis: [] as string[],
    factures: [] as string[],
  };
  let compteur = 0;
  const luhn = (v: string) => {
    let somme = 0;
    for (let i = 0; i < v.length; i++) {
      let x = Number(v[v.length - 1 - i]);
      if (i % 2 === 1) {
        x *= 2;
        if (x > 9) x -= 9;
      }
      somme += x;
    }
    return somme % 10 === 0;
  };
  const avecCle = (base: string) => {
    for (let d = 0; d < 10; d++) if (luhn(`${base}${d}`)) return `${base}${d}`;
    throw new Error("clé introuvable");
  };
  const sirenFrais = () =>
    avecCle(
      `6${String(Date.now() % 10000).padStart(4, "0")}${String(++compteur).padStart(3, "0")}`,
    );

  async function apporteur(): Promise<string> {
    const court = randomUUID().slice(0, 8);
    const email = `${TAG}-${court}@example.test`;
    const a = await prisma.apporteurReseau.create({
      data: {
        prenom: pii.encryptPii("Test")!,
        nom: pii.encryptPii(court)!,
        email: pii.encryptPii(email)!,
        emailHash: randomUUID().replace(/-/g, "") + randomUUID().replace(/-/g, ""),
        statut: "signe",
        telephone: pii.encryptPii("0102030405")!,
        siren: "552100554",
        denomination: `${TAG}-${court}`,
        adresse: "1 rue de l'Essai, 75001 Paris",
        statutJuridique: "micro_entrepreneur",
        regimeTva: "franchise_293b",
        iban: pii.encryptPii("FR7630006000011234567890189")!,
        signeParApporteurAt: il_y_a(200),
        signeParSocieteAt: il_y_a(200),
        signatureApporteur: { version: "2.11", nom: `Test ${court}` },
      },
      select: { id: true },
    });
    crees.apporteurs.push(a.id);
    return a.id;
  }

  /** Présentation réservée (règle à rendez-vous), avec sa ligne de réservation non validée. */
  async function presentation(
    apporteurId: string,
    siren: string,
    recueAt: Date,
    regle: "rendez_vous" | "reservation",
  ) {
    const p = await prisma.presentationEntreprise.create({
      data: {
        apporteurId,
        siren,
        statut: "reservee",
        denomination: TAG,
        personneNom: pii.encryptPii("Personne")!,
        personneEmail: pii.encryptPii("p@example.test")!,
        recueAt,
      },
      select: { id: true },
    });
    crees.presentations.push(p.id);
    await prisma.presentationReservation.create({
      data: {
        presentationId: p.id,
        regle,
        reserveeJusquAt: new Date(recueAt.getTime() + 60 * JOUR),
      },
    });
    return p.id;
  }

  /** Demande `appel_v4` reçue à RECEPTION, née de la présentation par un contact (à temps ou tardif). */
  async function demande(
    apporteurId: string,
    siren: string,
    presentationId: string,
    aTemps = true,
  ) {
    const id = randomUUID();
    crees.demandes.push(id);
    await prisma.teamMemberDemande.create({
      data: {
        id,
        submissionId: randomUUID(),
        memberId: randomUUID(),
        apporteurId,
        siren,
        siret: avecCle(`${siren}0001`),
        informe: TAG,
        regime: "appel_v4",
        presentationId,
        creeAt: RECEPTION,
      },
    });
    const ligne = await prisma.teamMemberDemandeAppel.create({
      data: {
        demandeId: id,
        apporteurId,
        auteur: "apporteur",
        nature: "contact",
        faitAt: new Date(RECEPTION.getTime() + 3_600_000),
        declareAt: DECLARATION,
        moyen: "telephone",
        controle: aTemps ? "a_controler" : "non_retenue",
        cleEnvoi: randomUUID(),
      },
      select: { id: true },
    });
    await prisma.teamMemberDemande.update({ where: { id }, data: { appelContactId: ligne.id } });
  }

  /** Client, devis signé à `signeeAt` (émis à `emisAt`), facture payée hier. */
  async function commande(siren: string, signeeAt: Date, emisAt: Date) {
    const court = randomUUID().slice(0, 8);
    const client = await prisma.client.create({
      data: { numero: `CR-${court}`, raisonSociale: `Client ${court}`, siren },
      select: { id: true },
    });
    crees.clients.push(client.id);
    const devis = await prisma.devis.create({
      data: {
        numero: `CR-DEV-${court}`,
        clientId: client.id,
        lignes: [],
        montantTotalHtCents: 400_000,
        mentionTva: "TVA 20 %",
        statut: "accepte",
        sentAt: emisAt,
        acceptedAt: signeeAt,
        dateValidite: il_y_a(-20),
      },
      select: { id: true },
    });
    crees.devis.push(devis.id);
    const facture = await prisma.factureFormation.create({
      data: {
        numero: `CR-FAC-${court}`,
        clientId: client.id,
        devisId: devis.id,
        activite: "implementation",
        destinataire: "entreprise",
        destinataireNom: `Client ${court}`,
        montantHtCents: 400_000,
        statut: "payee",
        emiseAt: il_y_a(10),
        paidAt: il_y_a(1),
      },
      select: { id: true },
    });
    crees.factures.push(facture.id);
    return facture.id;
  }

  const commissions = (factureId: string, apporteurId?: string) =>
    prisma.commissionApporteur.count({
      where: { factureId, parrainage: false, ...(apporteurId ? { apporteurId } : {}) },
    });

  async function passer() {
    await pq.passerReseauApporteurs(MAINTENANT);
  }

  beforeAll(async () => {
    // Registre public « indisponible » : le passage n'écrit alors rien. Le vrai registre dit fermé le SIREN
    // d'exemple, et le passage suivant retient (à raison) la commission de cet apporteur.
    vi.stubGlobal("fetch", async () => {
      throw new TypeError("registre public coupé pendant l'essai");
    });
    process.env["PII_ENCRYPTION_KEY"] ??= "a".repeat(64);
    process.env["APPORTEURS_VALIDATION_RDV"] = "true";
    ({ prisma } = await import("@/lib/prisma"));
    pq = await import("@/features/apporteurs-reseau/passage-quotidien");
    pii = await import("@/lib/pii-crypto");
  });

  afterEach(() => {
    h.panneSonde = false;
    h.panneSousVerrou = null;
    h.alertes = [];
  });

  afterAll(async () => {
    vi.unstubAllGlobals();
    delete process.env["APPORTEURS_VALIDATION_RDV"];
    if (!prisma) return;
    const f = { factureId: { in: crees.factures } };
    await prisma.commissionApporteur.deleteMany({ where: f }).catch(() => undefined);
    await prisma.commandeAAttribuer.deleteMany({ where: f }).catch(() => undefined);
    await prisma.factureFormation
      .deleteMany({ where: { id: { in: crees.factures } } })
      .catch(() => undefined);
    await prisma.devis.deleteMany({ where: { id: { in: crees.devis } } }).catch(() => undefined);
    await prisma.client.deleteMany({ where: { id: { in: crees.clients } } }).catch(() => undefined);
    await prisma.teamMemberDemandeAppel.deleteMany({
      where: { demandeId: { in: crees.demandes } },
    });
    await prisma.teamMemberDemande.deleteMany({ where: { id: { in: crees.demandes } } });
    const pid = { presentationId: { in: crees.presentations } };
    await prisma.presentationReservation.deleteMany({ where: pid });
    await prisma.presentationEtablissement.deleteMany({ where: pid });
    await prisma.presentationEntreprise
      .deleteMany({ where: { id: { in: crees.presentations } } })
      .catch(() => undefined);
    await prisma.apporteurReseau
      .deleteMany({ where: { id: { in: crees.apporteurs } } })
      .catch(() => undefined);
    await prisma.$disconnect();
  });

  /** Une présentation née d'un appel (commande signée après la réception) et une présentation ordinaire. */
  async function deuxCommandes() {
    const a = await apporteur();
    const sirenAppel = sirenFrais();
    const pAppel = await presentation(a, sirenAppel, DECLARATION, "rendez_vous");
    await demande(a, sirenAppel, pAppel);
    const fAppel = await commande(sirenAppel, SIGNEE, new Date(RECEPTION.getTime() + 60_000));
    const b = await apporteur();
    const sirenOrdinaire = sirenFrais();
    await presentation(b, sirenOrdinaire, il_y_a(25), "rendez_vous");
    const fOrdinaire = await commande(sirenOrdinaire, il_y_a(15), il_y_a(16));
    return { a, b, fAppel, fOrdinaire, pAppel };
  }

  it("sans panne : les deux commissions naissent (point de comparaison)", async () => {
    const { fAppel, fOrdinaire } = await deuxCommandes();
    await passer();
    expect(await commissions(fAppel)).toBe(1);
    expect(await commissions(fOrdinaire)).toBe(1);
    expect(h.alertes).not.toContain("apporteur_commissions_examen_illisible");
  });

  it("panne de la sonde : la présentation née d'un appel attend, l'ordinaire suit son cours, une alerte part", async () => {
    const { fAppel, fOrdinaire } = await deuxCommandes();
    h.panneSonde = true;
    await passer();
    expect(await commissions(fAppel)).toBe(0);
    expect(await commissions(fOrdinaire)).toBe(1);
    expect(h.alertes).toContain("apporteur_commissions_examen_illisible");
    // Le passage suivant, sans panne, crée la commission en attente.
    h.panneSonde = false;
    await passer();
    expect(await commissions(fAppel)).toBe(1);
  });

  it("panne sous verrou : rien n'est créé pour la présentation née d'un appel, l'étape continue, une alerte part", async () => {
    const { fAppel, fOrdinaire, pAppel } = await deuxCommandes();
    h.panneSousVerrou = new Set([pAppel]);
    await passer();
    expect(await commissions(fAppel)).toBe(0);
    expect(await commissions(fOrdinaire)).toBe(1);
    expect(h.alertes).toContain("apporteur_commissions_examen_illisible");
  });
});
