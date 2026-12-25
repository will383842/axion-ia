/**
 * INTERVALLE OUVERT À LA RÉCEPTION D'UNE DEMANDE `appel_v4`, contre un VRAI Postgres.
 *
 *     DATABASE_URL=postgresql://…/axion_test pnpm exec vitest run --config vitest.integration.config.ts tests/integration/apporteurs/reception-appel-postgres.spec.ts
 *
 * Preuves que les tests à base simulée ne donnent pas : `lireReceptionsAppel` lit les vraies tables (demande, ligne de
 * contact, présentation, affectation forcée), et `rendezVousRecevable` / `lireSignalements` en tirent la règle :
 *   1. contact déclaré à temps, rendez-vous pris après la réception : compte ;
 *   2. pris avant la réception : refusé ;
 *   3. déclaration tardive ou absente : refusé ;
 *   4. toute autre présentation : inchangé.
 * Sème ses propres lignes (SIREN fictifs, adresses en `.test`) et les supprime. Sans `DATABASE_URL` d'une base jetable,
 * il se SAUTE.
 */
// @vitest-environment node

import { randomUUID } from "node:crypto";

import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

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

describe.skipIf(!jetable)("réception d'une demande appel_v4 sur Postgres réel", () => {
  let prisma: typeof import("@/lib/prisma").prisma;
  let ra: typeof import("@/features/apporteurs-reseau/reception-appel");
  let regle: typeof import("@/features/apporteurs-reseau/regle-attribution");
  let sig: typeof import("@/features/apporteurs-reseau/signalements-presentation");

  const TAG = "test-reception-appel";
  const RECEPTION = new Date("2026-12-10T09:00:00.000Z");
  const DECLARATION = new Date("2026-12-10T14:00:00.000Z");
  const FIN = new Date("2027-02-08T22:59:59.999Z");
  const MAINTENANT = new Date("2027-01-10T10:00:00.000Z");
  const h = (base: Date, heures: number) => new Date(base.getTime() + heures * 3_600_000);

  const cree = {
    apporteurs: [] as string[],
    presentations: [] as string[],
    demandes: [] as string[],
    clients: [] as string[],
  };
  let compteur = 0;
  const sirenFrais = () =>
    `83${String(Date.now() % 100000).padStart(5, "0")}${String(++compteur).padStart(2, "0")}`;

  async function apporteur(): Promise<string> {
    const id = randomUUID();
    cree.apporteurs.push(id);
    await prisma.apporteurReseau.create({
      data: {
        id,
        statut: "signe",
        prenom: "x",
        nom: "x",
        email: "x",
        emailHash: randomUUID().replace(/-/g, "") + randomUUID().replace(/-/g, ""),
      },
    });
    return id;
  }

  async function presentation(apporteurId: string, siren: string, recueAt: Date) {
    const p = await prisma.presentationEntreprise.create({
      data: {
        apporteurId,
        siren,
        statut: "reservee",
        denomination: TAG,
        personneNom: "x",
        personneEmail: "x",
        recueAt,
      },
      select: { id: true },
    });
    cree.presentations.push(p.id);
    return p.id;
  }

  /** Demande `appel_v4` reçue à RECEPTION, liée à la présentation, avec ou sans ligne de contact. */
  async function demande(o: {
    apporteurId: string;
    siren: string;
    presentationId: string;
    contact: "a_temps" | "tardif" | "aucun";
    regime?: string;
  }) {
    const id = randomUUID();
    cree.demandes.push(id);
    await prisma.teamMemberDemande.create({
      data: {
        id,
        submissionId: randomUUID(),
        memberId: randomUUID(),
        apporteurId: o.apporteurId,
        siren: o.siren,
        siret: `${o.siren}00011`,
        informe: TAG,
        regime: o.regime ?? "appel_v4",
        presentationId: o.presentationId,
        creeAt: RECEPTION,
      },
    });
    if (o.contact === "aucun") return id;
    const ligne = await prisma.teamMemberDemandeAppel.create({
      data: {
        demandeId: id,
        apporteurId: o.apporteurId,
        auteur: "apporteur",
        nature: "contact",
        faitAt: h(RECEPTION, 1),
        declareAt: DECLARATION,
        moyen: "telephone",
        controle: o.contact === "a_temps" ? "a_controler" : "non_retenue",
        cleEnvoi: randomUUID(),
      },
      select: { id: true },
    });
    // Un contact tardif n'est jamais rattaché à la demande (`appelContactId` reste vide) : on le pose quand même
    // pour prouver que la ligne `non_retenue` ne suffit pas.
    await prisma.teamMemberDemande.update({ where: { id }, data: { appelContactId: ligne.id } });
    return id;
  }

  /** Juge un rendez-vous pris à `prisAt`, tenu deux jours après la déclaration, pour cette présentation. */
  async function juger(presentationId: string, prisAt: Date) {
    const p = await prisma.presentationEntreprise.findUniqueOrThrow({
      where: { id: presentationId },
      select: { recueAt: true },
    });
    return regle.rendezVousRecevable({
      recueAt: p.recueAt,
      reserveeJusquAt: FIN,
      prisAt,
      tenuAt: h(DECLARATION, 48),
      receptionDemandeAppel: await ra.lireReceptionAppel(presentationId),
      maintenant: MAINTENANT,
    });
  }

  beforeAll(async () => {
    ({ prisma } = await import("@/lib/prisma"));
    ra = await import("@/features/apporteurs-reseau/reception-appel");
    regle = await import("@/features/apporteurs-reseau/regle-attribution");
    sig = await import("@/features/apporteurs-reseau/signalements-presentation");
  });

  afterAll(async () => {
    if (!prisma) return;
    await prisma.teamMemberDemandeAppel.deleteMany({ where: { demandeId: { in: cree.demandes } } });
    await prisma.teamMemberDemande.deleteMany({ where: { id: { in: cree.demandes } } });
    await prisma.apporteurAffectationForcee.deleteMany({
      where: { presentationId: { in: cree.presentations } },
    });
    await prisma.presentationEntreprise.deleteMany({ where: { id: { in: cree.presentations } } });
    await prisma.devis.deleteMany({ where: { clientId: { in: cree.clients } } });
    await prisma.client.deleteMany({ where: { id: { in: cree.clients } } });
    await prisma.apporteurReseau.deleteMany({ where: { id: { in: cree.apporteurs } } });
    await prisma.$disconnect();
  });

  describe("rendez-vous", () => {
    it("1. contact déclaré à temps, pris après la réception (avant la déclaration) : compte pour l'apporteur", async () => {
      const a = await apporteur();
      const siren = sirenFrais();
      const p = await presentation(a, siren, DECLARATION);
      await demande({ apporteurId: a, siren, presentationId: p, contact: "a_temps" });
      expect(await ra.lireReceptionAppel(p)).toEqual(RECEPTION);
      expect(await juger(p, RECEPTION)).toEqual({ ok: true });
      expect(await juger(p, h(RECEPTION, 3))).toEqual({ ok: true });
    });

    it("2. pris avant la réception de la demande : refusé", async () => {
      const a = await apporteur();
      const siren = sirenFrais();
      const p = await presentation(a, siren, DECLARATION);
      await demande({ apporteurId: a, siren, presentationId: p, contact: "a_temps" });
      expect(await juger(p, new Date(RECEPTION.getTime() - 60_000))).toEqual({
        ok: false,
        motif: "pris_avant_saisie",
      });
    });

    it("3. déclaration tardive (`non_retenue`) ou absente : refusé, comme avant", async () => {
      for (const contact of ["tardif", "aucun"] as const) {
        const a = await apporteur();
        const siren = sirenFrais();
        const p = await presentation(a, siren, DECLARATION);
        await demande({ apporteurId: a, siren, presentationId: p, contact });
        expect(await ra.lireReceptionAppel(p)).toBeNull();
        expect(await juger(p, h(RECEPTION, 3))).toEqual({ ok: false, motif: "pris_avant_saisie" });
      }
    });

    it("4. toute autre présentation : strictement inchangée", async () => {
      // Sans demande du tout.
      const a = await apporteur();
      const siren = sirenFrais();
      const seule = await presentation(a, siren, DECLARATION);
      expect(await ra.lireReceptionAppel(seule)).toBeNull();
      expect(await juger(seule, h(RECEPTION, 3))).toEqual({
        ok: false,
        motif: "pris_avant_saisie",
      });
      expect(await juger(seule, h(DECLARATION, 1))).toEqual({ ok: true });
      // Demande d'un autre régime.
      const b = await apporteur();
      const sirenB = sirenFrais();
      const garde = await presentation(b, sirenB, DECLARATION);
      await demande({
        apporteurId: b,
        siren: sirenB,
        presentationId: garde,
        contact: "a_temps",
        regime: "garde_v3",
      });
      expect(await ra.lireReceptionAppel(garde)).toBeNull();
      // Présentation reçue à une autre date que la déclaration (non née du contact), ou affectée de force.
      const c = await apporteur();
      const sirenC = sirenFrais();
      const autreDate = await presentation(c, sirenC, h(DECLARATION, 2));
      await demande({
        apporteurId: c,
        siren: sirenC,
        presentationId: autreDate,
        contact: "a_temps",
      });
      expect(await ra.lireReceptionAppel(autreDate)).toBeNull();
      const d = await apporteur();
      const sirenD = sirenFrais();
      const forcee = await presentation(d, sirenD, DECLARATION);
      await demande({ apporteurId: d, siren: sirenD, presentationId: forcee, contact: "a_temps" });
      await prisma.apporteurAffectationForcee.create({
        data: {
          apporteurId: d,
          siren: sirenD,
          presentationId: forcee,
          motif: "motif de test assez long",
          parId: "test",
        },
      });
      expect(await ra.lireReceptionAppel(forcee)).toBeNull();
      // Lecture groupée : seule la présentation née du contact à temps a une date.
      const e = await apporteur();
      const sirenE = sirenFrais();
      const nee = await presentation(e, sirenE, DECLARATION);
      await demande({ apporteurId: e, siren: sirenE, presentationId: nee, contact: "a_temps" });
      const carte = await ra.lireReceptionsAppel([seule, garde, autreDate, forcee, nee]);
      expect([...carte.keys()]).toEqual([nee]);
    });
  });

  describe("devis et commandes signées", () => {
    async function clientAvecDevis(siren: string, d: { sentAt: Date; acceptedAt: Date | null }) {
      const c = await prisma.client.create({
        data: { numero: `TRA-${randomUUID().slice(0, 18)}`, raisonSociale: TAG, siren },
        select: { id: true },
      });
      cree.clients.push(c.id);
      await prisma.devis.create({
        data: {
          numero: `TRA-${randomUUID().slice(0, 18)}`,
          clientId: c.id,
          lignes: [],
          montantTotalHtCents: 100000,
          mentionTva: "TVA 20 %",
          statut: d.acceptedAt ? "accepte" : "envoye",
          dateValidite: h(d.sentAt, 24 * 30),
          sentAt: d.sentAt,
          createdAt: d.sentAt,
          acceptedAt: d.acceptedAt,
        },
      });
    }
    const maintenant = h(DECLARATION, 24 * 3);

    it("seul élément postérieur à la réception : jamais « déjà connue », daté pour l'équipe", async () => {
      const siren = sirenFrais();
      await clientAvecDevis(siren, { sentAt: h(RECEPTION, 2), acceptedAt: h(RECEPTION, 4) });
      const s = await sig.lireSignalements(siren, maintenant, undefined, undefined, undefined, {
        recueAt: RECEPTION,
      });
      expect(s.length).toBeGreaterThan(0);
      expect(s.some(sig.signalementDejaConnue)).toBe(false);
      for (const x of s) expect((x as { demandeRecueLe?: Date }).demandeRecueLe).toEqual(RECEPTION);
    });

    it("élément antérieur à la réception : inchangé (« déjà connue »)", async () => {
      const siren = sirenFrais();
      await clientAvecDevis(siren, { sentAt: h(RECEPTION, -48), acceptedAt: h(RECEPTION, -24) });
      const s = await sig.lireSignalements(siren, maintenant, undefined, undefined, undefined, {
        recueAt: RECEPTION,
      });
      expect(s.some(sig.signalementDejaConnue)).toBe(true);
      expect(s.every((x) => (x as { demandeRecueLe?: Date }).demandeRecueLe === undefined)).toBe(
        true,
      );
    });

    it("sans demande d'appel : le même devis postérieur reste « déjà connue » (comportement d'avant)", async () => {
      const siren = sirenFrais();
      await clientAvecDevis(siren, { sentAt: h(RECEPTION, 2), acceptedAt: h(RECEPTION, 4) });
      const s = await sig.lireSignalements(siren, maintenant);
      expect(s.some(sig.signalementDejaConnue)).toBe(true);
    });
  });
});
