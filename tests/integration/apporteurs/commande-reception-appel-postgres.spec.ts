/**
 * COMMANDE SIGNÉE ENTRE LA RÉCEPTION D'UNE DEMANDE `appel_v4` ET LA DÉCLARATION, contre un VRAI Postgres.
 *
 *     DATABASE_URL=postgresql://…/axion_test pnpm exec vitest run --config vitest.integration.config.ts tests/integration/apporteurs/commande-reception-appel-postgres.spec.ts
 *
 * Le passage quotidien réel (`passerReseauApporteurs`, puis `passerFacturationApporteurs`) sur des lignes semées :
 * présentation née d'un contact déclaré à temps, devis signé, facture payée. Aucune donnée réelle (SIREN fictifs,
 * adresses en `.test`) ; e-mails et alertes internes simulés. Sans `DATABASE_URL` d'une base jetable, il se SAUTE.
 */
// @vitest-environment node

import { randomUUID } from "node:crypto";

import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/features/apporteurs-reseau/signaler", () => ({ signalerErreurReseau: () => undefined }));
vi.mock("@/features/apporteurs-reseau/alerte-interne", () => ({
  alerteInterne: async () => undefined,
}));
vi.mock("@/features/apporteurs-reseau/envois", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  envoyer: async () => "envoye",
}));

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

describe.skipIf(!jetable)(
  "commande signée entre la réception d'une demande appel_v4 et la déclaration",
  () => {
    let prisma: typeof import("@/lib/prisma").prisma;
    let pq: typeof import("@/features/apporteurs-reseau/passage-quotidien");
    let ra: typeof import("@/features/apporteurs-reseau/regle-attribution");
    let avoir: typeof import("@/server/qualiopi/financements/avoir-commission-apporteur");
    let pii: typeof import("@/lib/pii-crypto");

    const JOUR = 86_400_000;
    const MAINTENANT = new Date();
    const il_y_a = (j: number) => new Date(MAINTENANT.getTime() - j * JOUR);
    const RECEPTION = il_y_a(20);
    const SIGNEE = il_y_a(19.8);
    const DECLARATION = il_y_a(19.6);
    const TAG = "test-commande-reception";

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

    const lireP = (id: string) =>
      prisma.presentationEntreprise.findUniqueOrThrow({
        where: { id },
        select: { statut: true, confirmeeAt: true, protegeeJusquAt: true },
      });
    const commissions = (factureId: string, apporteurId?: string) =>
      prisma.commissionApporteur.count({
        where: { factureId, parrainage: false, ...(apporteurId ? { apporteurId } : {}) },
      });
    async function passer() {
      await pq.passerReseauApporteurs(MAINTENANT);
      await pq.passerFacturationApporteurs(MAINTENANT);
    }

    beforeAll(async () => {
      process.env["PII_ENCRYPTION_KEY"] ??= "a".repeat(64);
      ({ prisma } = await import("@/lib/prisma"));
      pq = await import("@/features/apporteurs-reseau/passage-quotidien");
      ra = await import("@/features/apporteurs-reseau/regle-attribution");
      avoir = await import("@/server/qualiopi/financements/avoir-commission-apporteur");
      pii = await import("@/lib/pii-crypto");
    });

    afterEach(() => {
      delete process.env["APPORTEURS_RESERVATION_SUFFIT"];
      delete process.env["APPORTEURS_VALIDATION_RDV"];
    });

    afterAll(async () => {
      if (!prisma) return;
      const f = { factureId: { in: crees.factures } };
      await prisma.commissionApporteur.deleteMany({ where: f }).catch(() => undefined);
      await prisma.commandeAAttribuer.deleteMany({ where: f }).catch(() => undefined);
      await prisma.factureFormation
        .deleteMany({ where: { id: { in: crees.factures } } })
        .catch(() => undefined);
      await prisma.devis.deleteMany({ where: { id: { in: crees.devis } } }).catch(() => undefined);
      await prisma.client
        .deleteMany({ where: { id: { in: crees.clients } } })
        .catch(() => undefined);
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

    for (const mode of ["rendez_vous", "reservation"] as const) {
      it(`mode ${mode === "rendez_vous" ? "rendez-vous tenu" : "rendez-vous réservé"} : signée entre la demande et la déclaration → validée, une commission, six mois depuis la signature ; second passage : aucune seconde commission`, async () => {
        process.env["APPORTEURS_VALIDATION_RDV"] = "true";
        if (mode === "reservation") process.env["APPORTEURS_RESERVATION_SUFFIT"] = "true";
        const a = await apporteur();
        const siren = sirenFrais();
        const p = await presentation(a, siren, DECLARATION, mode);
        await demande(a, siren, p);
        const factureId = await commande(siren, SIGNEE, new Date(RECEPTION.getTime() + 60_000));
        // L'avoir voit la commission à venir avant même sa création.
        expect(await avoir.factureCommissionneeParApporteur(factureId)).toBe(true);
        await passer();
        const l = await lireP(p);
        expect(l.statut).toBe("confirmee");
        expect(l.confirmeeAt?.toISOString()).toBe(SIGNEE.toISOString());
        expect(l.protegeeJusquAt?.toISOString()).toBe(
          ra.finDeProtectionRendezVous(SIGNEE).toISOString(),
        );
        const r = await prisma.presentationReservation.findUniqueOrThrow({
          where: { presentationId: p },
        });
        expect(r.validationSource).toBe("commande");
        expect(await commissions(factureId, a)).toBe(1);
        await passer();
        expect(await commissions(factureId)).toBe(1);
        expect(await avoir.factureCommissionneeParApporteur(factureId)).toBe(true);
      });
    }

    it("signature avant la réception de la demande : rien", async () => {
      const a = await apporteur();
      const siren = sirenFrais();
      const p = await presentation(a, siren, DECLARATION, "rendez_vous");
      await demande(a, siren, p);
      const avant = new Date(RECEPTION.getTime() - 60_000);
      const factureId = await commande(siren, avant, new Date(avant.getTime() - 60_000));
      expect(await avoir.factureCommissionneeParApporteur(factureId)).toBe(false);
      await passer();
      expect((await lireP(p)).statut).toBe("reservee");
      expect(await commissions(factureId)).toBe(0);
    });

    it("déclaration tardive (contact non retenu) : rien", async () => {
      const a = await apporteur();
      const siren = sirenFrais();
      const p = await presentation(a, siren, DECLARATION, "rendez_vous");
      await demande(a, siren, p, false);
      const factureId = await commande(siren, SIGNEE, new Date(RECEPTION.getTime() + 60_000));
      await passer();
      expect((await lireP(p)).statut).toBe("reservee");
      expect(await commissions(factureId)).toBe(0);
    });

    it("devis émis avant la réception : règle ordinaire (rien)", async () => {
      const a = await apporteur();
      const siren = sirenFrais();
      const p = await presentation(a, siren, DECLARATION, "rendez_vous");
      await demande(a, siren, p);
      const factureId = await commande(siren, SIGNEE, new Date(RECEPTION.getTime() - 60_000));
      await passer();
      expect((await lireP(p)).statut).toBe("reservee");
      expect(await commissions(factureId, a)).toBe(0);
    });

    it("un autre apporteur réservataire avant la signature : rien pour le titulaire (rang = date de déclaration)", async () => {
      const a = await apporteur();
      const b = await apporteur();
      const siren = sirenFrais();
      const p = await presentation(a, siren, DECLARATION, "rendez_vous");
      await demande(a, siren, p);
      const q = await presentation(b, siren, new Date(RECEPTION.getTime() + 60_000), "rendez_vous");
      const factureId = await commande(siren, SIGNEE, new Date(RECEPTION.getTime() + 120_000));
      await passer();
      expect((await lireP(p)).statut).toBe("reservee");
      expect(await commissions(factureId, a)).toBe(0);
      // L'autre, déclaré avant la signature, est celui que la commande couvre.
      expect((await lireP(q)).statut).toBe("confirmee");
    });
  },
);
