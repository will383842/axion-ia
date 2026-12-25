/**
 * RATTRAPAGE DES E-MAILS D'APPEL (régime appel_v4) contre un VRAI Postgres.
 *
 *     DATABASE_URL=postgresql://…/axion_test pnpm exec vitest run --config vitest.integration.config.ts tests/integration/apporteurs/rattrapage-emails-appel-postgres.spec.ts
 *
 * Sème ses propres lignes (adresses en `.test`) et les supprime. Sans `DATABASE_URL` d'une base jetable, il se SAUTE.
 * La file d'e-mails est une doublure qui enregistre les mises en file : aucun Redis, aucun e-mail.
 */
// @vitest-environment node

import { randomUUID } from "node:crypto";

import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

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

type Mise = { template: string; jobId: string | undefined };
const mises: Mise[] = [];
vi.mock("@/server/queue/queues", () => ({
  emailsQueue: null,
  enqueueEmail: async (
    template: string,
    _to: string,
    _locale: string,
    _payload: Record<string, unknown>,
    options?: { jobId?: string },
  ) => {
    // Laisse les appels simultanés se croiser avant de répondre.
    await new Promise((r) => setTimeout(r, 15));
    mises.push({ template, jobId: options?.jobId });
    return { enqueued: true };
  },
}));

describe.skipIf(!jetable)("rattrapage des e-mails d'appel sur Postgres réel", () => {
  let prisma: typeof import("@/lib/prisma").prisma;
  let r: typeof import("@/server/equipe/demandes/rattrapage-emails-appel");
  let interr: typeof import("@/server/equipe/interrupteurs");
  let motif: string;

  const TAG = "test-rattrapage-appel";
  const CLE_GARDE = "equipe.garde_demandes";
  const CLE_APPEL = "equipe.appel_reception";
  const ids = { demandes: [] as string[], apporteurs: [] as string[], members: [] as string[] };
  const MIN = 60_000;
  const il_y_a = (min: number) => new Date(Date.now() - min * MIN);
  const dans = (min: number) => new Date(Date.now() + min * MIN);

  async function interrupteur(cle: string, actif: boolean) {
    const value = { actif, depuis: actif ? "2026-12-01T00:00:00.000Z" : null };
    await prisma.siteSetting.upsert({
      where: { key: cle },
      create: { key: cle, value },
      update: { value },
    });
    interr.viderCacheInterrupteursEquipe();
  }
  const interrupteurGarde = (actif: boolean) => interrupteur(CLE_GARDE, actif);
  const interrupteurAppel = (actif: boolean) => interrupteur(CLE_APPEL, actif);

  async function apporteur() {
    const id = randomUUID();
    ids.apporteurs.push(id);
    await prisma.apporteurReseau.create({
      data: {
        id,
        statut: "signe",
        prenom: "Dominique",
        nom: "Démo",
        email: `${id}@apporteur.test`,
        emailHash: randomUUID().replace(/-/g, "") + randomUUID().replace(/-/g, ""),
      },
    });
    return id;
  }

  /** Une demande « coordonnées » (prise il y a 20 min), « délai fini » ou « client » selon `cas`. */
  async function demande(
    cas: "coordonnees" | "delai" | "client",
    o: { reserveeIlYA?: number; regime?: string | null; repriseAt?: Date | null } = {},
  ) {
    const apporteurId = await apporteur();
    const memberId = randomUUID();
    ids.members.push(memberId);
    // Les traces (`team_member_events`) portent une clé étrangère vers `team_members`.
    await prisma.teamMember.create({
      data: {
        id: memberId,
        slug: `${TAG}-${memberId}`,
        category: "test",
        firstName: "Test",
        jobTitle: "Test",
      },
    });
    const submissionId = randomUUID();
    await prisma.submission.create({
      data: {
        id: submissionId,
        type: "contact",
        companyName: "Atelier Démo",
        contactName: "Camille Démo",
        contactEmail: `client-${submissionId}@societe-demo.test`,
        contactPhone: "0600000000",
        details: { message: "demande" },
      },
    });
    const id = randomUUID();
    ids.demandes.push(id);
    const reservee = il_y_a(o.reserveeIlYA ?? 20);
    await prisma.teamMemberDemande.create({
      data: {
        id,
        submissionId,
        memberId,
        apporteurId,
        informe: TAG,
        regime: o.regime === undefined ? "appel_v4" : o.regime,
        appelEtat: cas === "delai" ? "echue" : cas === "client" ? "essai" : "option",
        appelJusquAt: dans(120),
        appelPrisAt: cas === "coordonnees" ? reservee : null,
        c2DemandeAt: cas === "client" ? reservee : null,
        repriseAt: cas === "delai" ? reservee : (o.repriseAt ?? null),
      },
    });
    return { id, memberId, apporteurId };
  }

  const jobId = (cas: string, id: string) =>
    cas === "coordonnees"
      ? `demande-appel-coordonnees-${id}`
      : cas === "delai"
        ? `demande-appel-delai-fini-${id}`
        : `demande-appel-client-essai-${id}`;
  const gabarit = (cas: string) =>
    cas === "coordonnees"
      ? "demande-appel-coordonnees"
      : cas === "delai"
        ? "demande-appel-delai-fini"
        : "demande-appel-client-essai";

  const traces = (id: string, action: string) =>
    prisma.teamMemberEvent.findMany({
      where: { action, details: { path: ["demandeId"], equals: id } },
      orderBy: { createdAt: "asc" },
    });

  /** Vieillit les traces d'une demande : le délai entre deux rattrapages est écoulé. */
  async function vieillir(id: string) {
    await prisma.teamMemberEvent.updateMany({
      where: { details: { path: ["demandeId"], equals: id } },
      data: { createdAt: il_y_a(60) },
    });
  }

  const passer = () => r.passerRattrapageEmailsAppel(new Date());
  const miseDe = (id: string) => mises.filter((m) => m.jobId?.endsWith(id));

  beforeAll(async () => {
    ({ prisma } = await import("@/lib/prisma"));
    r = await import("@/server/equipe/demandes/rattrapage-emails-appel");
    interr = await import("@/server/equipe/interrupteurs");
    motif = (await import("@/server/email/email-log")).MOTIF_MISE_EN_FILE;
  });

  beforeEach(async () => {
    mises.length = 0;
    await interrupteurGarde(true);
    await interrupteurAppel(true);
  });

  afterAll(async () => {
    if (!prisma) return;
    await prisma.emailLog.deleteMany({
      where: { template: { startsWith: "demande-appel-" }, recipient: { endsWith: ".test" } },
    });
    await prisma.emailOutbox.deleteMany({ where: { payload: { path: ["tag"], equals: TAG } } });
    await prisma.teamMemberEvent.deleteMany({ where: { memberId: { in: ids.members } } });
    await prisma.teamMemberDemande.deleteMany({ where: { id: { in: ids.demandes } } });
    await prisma.teamMember.deleteMany({ where: { id: { in: ids.members } } });
    await prisma.apporteurReseau.deleteMany({ where: { id: { in: ids.apporteurs } } });
    await prisma.siteSetting.deleteMany({ where: { key: { in: [CLE_GARDE, CLE_APPEL] } } });
    await prisma.$disconnect();
  });

  for (const cas of ["coordonnees", "delai", "client"] as const) {
    describe(`e-mail « ${cas} »`, () => {
      it("absent : remis en file une fois, essai compté en base", async () => {
        const d = await demande(cas);
        const res = await passer();
        expect(res.rattrapes).toBeGreaterThanOrEqual(1);
        expect(miseDe(d.id)).toEqual([{ template: gabarit(cas), jobId: jobId(cas, d.id) }]);
        const t = await traces(d.id, r.ACTION_EMAIL_RATTRAPE);
        expect(t).toHaveLength(1);
        expect(t[0]!.details).toEqual({ demandeId: d.id, gabarit: gabarit(cas) });
      });

      it("présent au journal : rien", async () => {
        const d = await demande(cas);
        await prisma.emailLog.create({
          data: {
            template: gabarit(cas),
            recipient: `x-${d.id}@journal.test`,
            jobId: jobId(cas, d.id),
          },
        });
        await passer();
        expect(miseDe(d.id)).toHaveLength(0);
        expect(await traces(d.id, r.ACTION_EMAIL_RATTRAPE)).toHaveLength(0);
      });

      it("ligne du journal close « mise en file impossible » : compte comme absent", async () => {
        const d = await demande(cas);
        await prisma.emailLog.create({
          data: {
            template: gabarit(cas),
            recipient: `x-${d.id}@journal.test`,
            jobId: jobId(cas, d.id),
            status: "failed",
            error: motif,
          },
        });
        await passer();
        expect(miseDe(d.id)).toHaveLength(1);
      });

      it("ligne du journal en échec pour une AUTRE raison (relais) : rien", async () => {
        const d = await demande(cas);
        await prisma.emailLog.create({
          data: {
            template: gabarit(cas),
            recipient: `x-${d.id}@journal.test`,
            jobId: jobId(cas, d.id),
            status: "failed",
            error: "relais en panne",
          },
        });
        await passer();
        expect(miseDe(d.id)).toHaveLength(0);
      });

      it("ligne du journal d'un AUTRE gabarit, même jobId : l'e-mail reste absent", async () => {
        const d = await demande(cas);
        await prisma.emailLog.create({
          data: {
            template: "autre-gabarit",
            recipient: `x-${d.id}@journal.test`,
            jobId: jobId(cas, d.id),
          },
        });
        await passer();
        expect(miseDe(d.id)).toHaveLength(1);
        await prisma.emailLog.deleteMany({
          where: { template: "autre-gabarit", jobId: jobId(cas, d.id) },
        });
      });

      it("ligne de corbeille de validation de même jobId : rien", async () => {
        const d = await demande(cas);
        await prisma.emailOutbox.create({
          data: {
            template: gabarit(cas),
            recipient: `x-${d.id}@corbeille.test`,
            payload: { tag: TAG },
            sujet: "Sujet",
            jobId: jobId(cas, d.id),
          },
        });
        await passer();
        expect(miseDe(d.id)).toHaveLength(0);
        expect(await traces(d.id, r.ACTION_EMAIL_RATTRAPE)).toHaveLength(0);
      });

      it("réservation de moins de 10 minutes : rien", async () => {
        const d = await demande(cas, { reserveeIlYA: 5 });
        await passer();
        expect(miseDe(d.id)).toHaveLength(0);
      });

      it("demande déjà reprise (ou hors régime) : rien", async () => {
        const reprise = await demande(cas === "delai" ? "coordonnees" : cas, {
          repriseAt: il_y_a(15),
        });
        const hors = await demande(cas, { regime: "garde_v3" });
        await passer();
        expect(miseDe(reprise.id)).toHaveLength(0);
        expect(miseDe(hors.id)).toHaveLength(0);
      });

      it("4e constat : une seule trace d'abandon, un seul signalement, aucun envoi", async () => {
        const d = await demande(cas);
        for (let i = 0; i < 3; i++) {
          await passer();
          await vieillir(d.id);
        }
        expect(miseDe(d.id)).toHaveLength(3);
        expect(await traces(d.id, r.ACTION_EMAIL_RATTRAPE)).toHaveLength(3);
        const quatrieme = await passer();
        expect(quatrieme.abandons).toBeGreaterThanOrEqual(1);
        expect(quatrieme.echecs.some((e) => e.name === "EmailAppelNonParti")).toBe(true);
        expect(miseDe(d.id)).toHaveLength(3);
        expect(await traces(d.id, r.ACTION_EMAIL_ABANDONNE)).toHaveLength(1);
        // Les passages suivants : plus rien, plus de signalement.
        await vieillir(d.id);
        const suivant = await passer();
        expect(suivant.echecs.filter((e) => e.name === "EmailAppelNonParti")).toHaveLength(0);
        expect(miseDe(d.id)).toHaveLength(3);
        expect(await traces(d.id, r.ACTION_EMAIL_ABANDONNE)).toHaveLength(1);
      });

      it("deux passages SIMULTANÉS : un seul essai compté, une seule mise en file", async () => {
        const d = await demande(cas);
        await Promise.all([passer(), passer()]);
        expect(await traces(d.id, r.ACTION_EMAIL_RATTRAPE)).toHaveLength(1);
        expect(miseDe(d.id)).toHaveLength(1);
      });

      for (const [nom, eteindre] of [
        ["equipe.garde_demandes", () => interrupteurGarde(false)],
        ["equipe.appel_reception", () => interrupteurAppel(false)],
      ] as const) {
        it(`réception éteinte après la pose (${nom}) : l'offre posée garde son rattrapage`, async () => {
          const d = await demande(cas);
          await eteindre();
          const res = await passer();
          expect(res.rattrapes).toBeGreaterThanOrEqual(1);
          expect(miseDe(d.id)).toHaveLength(1);
          expect(await traces(d.id, r.ACTION_EMAIL_RATTRAPE)).toHaveLength(1);
        });
      }

      it("les deux interrupteurs éteints : l'offre posée garde tout de même son rattrapage", async () => {
        const d = await demande(cas);
        await interrupteurGarde(false);
        await interrupteurAppel(false);
        await passer();
        expect(miseDe(d.id)).toHaveLength(1);
      });
    });
  }

  describe("coût borné, abandons jamais perdus", () => {
    const logSain = (cas: "coordonnees" | "delai" | "client", id: string) =>
      prisma.emailLog.create({
        data: { template: gabarit(cas), recipient: `x-${id}@journal.test`, jobId: jobId(cas, id) },
      });

    it("un e-mail perdu n'est pas masqué par des demandes saines plus récentes (pages)", async () => {
      const perdue = await demande("coordonnees", { reserveeIlYA: 45 });
      for (let i = 0; i < 7; i++) {
        const saine = await demande("coordonnees", { reserveeIlYA: 12 });
        await logSain("coordonnees", saine.id);
      }
      await r.passerRattrapageEmailsAppel(new Date(), prisma, { taillePage: 3 });
      expect(miseDe(perdue.id)).toHaveLength(1);
      // Les demandes saines n'ont ouvert aucune transaction : aucune trace d'essai.
      expect(mises.filter((m) => m.jobId !== jobId("coordonnees", perdue.id))).toHaveLength(
        mises.length - 1,
      );
    });

    it("borne de durée : le passage s'arrête et le suivant reprend", async () => {
      const d = await demande("coordonnees");
      let t = 0;
      const res = await r.passerRattrapageEmailsAppel(new Date(), prisma, {
        horloge: () => (t += 1000),
        budgetMs: 500,
      });
      expect(res.interrompu).toBe(true);
      expect(miseDe(d.id)).toHaveLength(0);
      await r.passerRattrapageEmailsAppel(new Date());
      expect(miseDe(d.id)).toHaveLength(1);
    });

    async function auQuatrieme(cas: "coordonnees" | "delai" | "client") {
      const d = await demande(cas);
      for (let i = 0; i < 3; i++) {
        await prisma.teamMemberEvent.create({
          data: {
            memberId: d.memberId,
            action: r.ACTION_EMAIL_RATTRAPE,
            actor: "systeme",
            details: { demandeId: d.id, gabarit: gabarit(cas) },
            createdAt: il_y_a(60),
          },
        });
      }
      return d;
    }

    it("signalement en échec : aucune trace d'abandon, le passage suivant resignale", async () => {
      const d = await auQuatrieme("coordonnees");
      await r.passerRattrapageEmailsAppel(new Date(), prisma, {
        signaler: () => {
          throw new Error("panne");
        },
      });
      expect(await traces(d.id, r.ACTION_EMAIL_ABANDONNE)).toHaveLength(0);
      const vus: string[] = [];
      await r.passerRattrapageEmailsAppel(new Date(), prisma, {
        signaler: (e) => void vus.push(e.name),
      });
      expect(vus).toContain("EmailAppelNonParti");
      expect(await traces(d.id, r.ACTION_EMAIL_ABANDONNE)).toHaveLength(1);
    });

    it("plafond propre aux abandons : les surnuméraires attendent, sans trace, puis sont signalés", async () => {
      const ds: Awaited<ReturnType<typeof auQuatrieme>>[] = [];
      for (let i = 0; i < r.ABANDONS_MAX_PAR_PASSAGE + 2; i++) ds.push(await auQuatrieme("delai"));
      const vus: string[] = [];
      const signaler = (e: Error) => void vus.push(e.name);
      await r.passerRattrapageEmailsAppel(new Date(), prisma, { signaler });
      const tracees = async () =>
        (await Promise.all(ds.map((d) => traces(d.id, r.ACTION_EMAIL_ABANDONNE)))).filter(
          (t) => t.length > 0,
        ).length;
      expect(await tracees()).toBeGreaterThanOrEqual(r.ABANDONS_MAX_PAR_PASSAGE);
      await r.passerRattrapageEmailsAppel(new Date(), prisma, { signaler });
      await r.passerRattrapageEmailsAppel(new Date(), prisma, { signaler });
      expect(await tracees()).toBe(ds.length);
      expect(vus.length).toBeGreaterThanOrEqual(ds.length);
    });
  });

  describe("la décision relit tout dans la transaction (sans s'appuyer sur la lecture préalable)", () => {
    const decide = (cas: "coordonnees" | "delai" | "client", id: string) =>
      r.decider(
        r.CIBLES.find((c) => c.gabarit === gabarit(cas))!,
        { id, siren: null },
        prisma,
      );

    it("réservation de moins de 10 minutes : rien", async () => {
      const d = await demande("coordonnees", { reserveeIlYA: 3 });
      expect(await decide("coordonnees", d.id)).toEqual({ quoi: "rien" });
    });

    it("hors régime appel_v4 : rien", async () => {
      const d = await demande("coordonnees", { regime: "garde_v3" });
      expect(await decide("coordonnees", d.id)).toEqual({ quoi: "rien" });
    });

    it("contrôle : une demande en règle est bien rattrapée", async () => {
      const d = await demande("coordonnees");
      expect((await decide("coordonnees", d.id)).quoi).toBe("rattrape");
    });
  });

  describe("règle partagée avec le worker d'e-mails (motifRetenueAppel)", () => {
    it("coordonnées : le délai est fini → rien", async () => {
      const d = await demande("coordonnees");
      await prisma.teamMemberDemande.update({
        where: { id: d.id },
        data: { appelJusquAt: il_y_a(1) },
      });
      await passer();
      expect(miseDe(d.id)).toHaveLength(0);
    });

    it("client : le délai est fini → rien", async () => {
      const d = await demande("client");
      await prisma.teamMemberDemande.update({
        where: { id: d.id },
        data: { appelJusquAt: il_y_a(1) },
      });
      await passer();
      expect(miseDe(d.id)).toHaveLength(0);
    });

    it("délai fini : le contact est déclaré → rien", async () => {
      const d = await demande("delai");
      await prisma.teamMemberDemande.update({
        where: { id: d.id },
        data: { appelContactId: randomUUID() },
      });
      await passer();
      expect(miseDe(d.id)).toHaveLength(0);
    });

    it("coordonnées : la ligne n'est plus à cet apporteur ou n'est plus prise → rien", async () => {
      const d = await demande("coordonnees");
      await prisma.teamMemberDemande.update({ where: { id: d.id }, data: { appelPrisAt: null } });
      await passer();
      expect(miseDe(d.id)).toHaveLength(0);
    });
  });

  it("délai fini : une entreprise attribuée par Axion-IA.com n'est pas rattrapée", async () => {
    const d = await demande("delai");
    await prisma.apporteurAffectationForcee.create({
      data: {
        demandeId: d.id,
        apporteurId: d.apporteurId,
        siren: "700000001",
        presentationId: randomUUID(),
        motif: "essai",
        parId: TAG,
      },
    });
    await passer();
    expect(miseDe(d.id)).toHaveLength(0);
    await prisma.apporteurAffectationForcee.deleteMany({ where: { demandeId: d.id } });
  });
});
