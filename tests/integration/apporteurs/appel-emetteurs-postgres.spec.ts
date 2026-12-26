/**
 * ÉMETTEURS DU RÉGIME « appel_v4 », contre un VRAI Postgres.
 *
 *     DATABASE_URL=postgresql://…/axion_test pnpm exec vitest run --config vitest.integration.config.ts tests/integration/apporteurs/appel-emetteurs-postgres.spec.ts
 *
 * Sème ses propres lignes (adresses en `.test`, SIRET absent) et les supprime. Sans `DATABASE_URL` d'une base jetable, il se
 * SAUTE. La file d'e-mails est une doublure qui enregistre les mises en file : aucun Redis, aucun e-mail.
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

type Mise = {
  template: string;
  to: string;
  payload: Record<string, unknown>;
  jobId: string | undefined;
};
const mises: Mise[] = [];
/** Comportement de la doublure de file : `ok` met en file, `refuse` répond « non enfilé », `leve` lève. */
const file = { mode: "ok" as "ok" | "refuse" | "leve" };
vi.mock("@/server/queue/queues", () => ({
  emailsQueue: null,
  enqueueEmail: async (
    template: string,
    to: string,
    _locale: string,
    payload: Record<string, unknown>,
    options?: { jobId?: string },
  ) => {
    // Laisse les appels simultanés se croiser avant de répondre.
    await new Promise((r) => setTimeout(r, 15));
    if (file.mode === "leve") throw new Error("file indisponible");
    if (file.mode === "refuse") return { enqueued: false };
    mises.push({ template, to, payload, jobId: options?.jobId });
    return { enqueued: true };
  },
}));

describe.skipIf(!jetable)("émetteurs appel_v4 sur Postgres réel", () => {
  let prisma: typeof import("@/lib/prisma").prisma;
  let e: typeof import("@/server/equipe/demandes/emetteurs-appel");
  let inf: typeof import("@/server/equipe/demandes/informer");
  let dep: typeof import("@/server/email/relecture-au-depart");

  const TAG = "test-appel-emetteurs";
  const CLE_GARDE = "equipe.garde_demandes";
  const CLE_APPEL = "equipe.appel_reception";
  const CLIENT_EMAIL = "client-secret@societe-demo.test";
  const CLIENT_TEL = "0600000000";
  const CLIENT_NOM = "Camille Secrète";
  const ids = { demandes: [] as string[], apporteurs: [] as string[], submissions: [] as string[] };
  const DANS_2H = () => new Date(Date.now() + 2 * 3_600_000);
  const IL_Y_A_1H = () => new Date(Date.now() - 3_600_000);

  async function interrupteur(cle: string, actif: boolean) {
    const value = { actif, depuis: actif ? "2026-12-01T00:00:00.000Z" : null };
    await prisma.siteSetting.upsert({
      where: { key: cle },
      create: { key: cle, value },
      update: { value },
    });
  }
  const interrupteurGarde = (actif: boolean) => interrupteur(CLE_GARDE, actif);
  const interrupteurAppel = (actif: boolean) => interrupteur(CLE_APPEL, actif);
  /** A8 : relu par un cache de 30 s, vidé à chaque écriture. */
  async function interrupteurReponse(actif: boolean) {
    await interrupteur("equipe.e_mail_reponse_client", actif);
    (await import("@/server/equipe/interrupteurs")).viderCacheInterrupteursEquipe();
  }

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

  async function demande(o: {
    apporteurId: string;
    regime?: string | null;
    gardeJusquAt?: Date | null;
    appelEtat?: string | null;
    appelJusquAt?: Date | null;
    repriseAt?: Date | null;
    appelPrisAt?: Date | null;
  }) {
    const submissionId = randomUUID();
    ids.submissions.push(submissionId);
    await prisma.submission.create({
      data: {
        id: submissionId,
        type: "contact",
        companyName: "Atelier Démo",
        contactName: CLIENT_NOM,
        contactEmail: CLIENT_EMAIL,
        contactPhone: CLIENT_TEL,
        details: { message: "Mon besoin libre confidentiel 0611223344" },
      },
    });
    const id = randomUUID();
    ids.demandes.push(id);
    await prisma.teamMemberDemande.create({
      data: {
        id,
        submissionId,
        memberId: randomUUID(),
        apporteurId: o.apporteurId,
        informe: "avec_coordonnees",
        regime: o.regime === undefined ? "appel_v4" : o.regime,
        gardeJusquAt: o.gardeJusquAt ?? null,
        appelEtat: o.appelEtat ?? null,
        appelJusquAt: o.appelJusquAt ?? null,
        repriseAt: o.repriseAt ?? null,
        appelPrisAt: o.appelPrisAt ?? null,
      },
    });
    return { id, submissionId };
  }

  const ligne = (id: string) => prisma.teamMemberDemande.findUniqueOrThrow({ where: { id } });

  /** Toute la mémoire de ce test tient en une chaîne : rien du client ne doit y apparaître. */
  const tout = () => JSON.stringify(mises.map((m) => ({ ...m, to: undefined })));

  beforeAll(async () => {
    ({ prisma } = await import("@/lib/prisma"));
    e = await import("@/server/equipe/demandes/emetteurs-appel");
    inf = await import("@/server/equipe/demandes/informer");
    dep = await import("@/server/email/relecture-au-depart");
  });

  beforeEach(async () => {
    mises.length = 0;
    file.mode = "ok";
    await interrupteurGarde(true);
    await interrupteurAppel(true);
    await interrupteurReponse(true);
  });

  afterAll(async () => {
    if (!prisma) return;
    await prisma.teamMemberEvent.deleteMany({ where: { details: { path: ["tag"], equals: TAG } } });
    await prisma.teamMemberDemande.deleteMany({ where: { id: { in: ids.demandes } } });
    await prisma.submission.deleteMany({ where: { id: { in: ids.submissions } } });
    await prisma.apporteurReseau.deleteMany({ where: { id: { in: ids.apporteurs } } });
    await prisma.siteSetting.deleteMany({
      where: { key: { in: [CLE_GARDE, CLE_APPEL, "equipe.e_mail_reponse_client"] } },
    });
    await prisma.$disconnect();
  });

  describe("règle partagée : réception en service OU offre posée", () => {
    it("réception éteinte APRÈS la pose : tous les envois de l'offre partent encore", async () => {
      const a = await apporteur();
      const fin = DANS_2H();
      const d = await demande({
        apporteurId: a,
        appelEtat: "essai",
        appelJusquAt: fin,
        appelPrisAt: IL_Y_A_1H(),
      });
      for (const eteindre of [() => interrupteurAppel(false), () => interrupteurGarde(false)]) {
        mises.length = 0;
        await interrupteurGarde(true);
        await interrupteurAppel(true);
        await eteindre();
        expect(await e.emettreCoordonnees(d.id)).toBe("mis-en-file");
        expect(await e.emettreRappeler(d.id, 1)).toBe("mis-en-file");
        expect(await e.emettreReservee(d.id, fin, new Date("2026-12-17T11:00:00Z"))).toBe(
          "mis-en-file",
        );
        expect(await e.emettreAttribuee(d.id, a)).toBe("mis-en-file");
      }
    });

    it("reprise sans offre, réception éteinte, attribution par l'équipe : aucun e-mail « attribuée »", async () => {
      const a = await apporteur();
      // Demande reprise sans offre ; l'attribution de la console écrit seulement l'état `attribuee` ou `forcee`.
      for (const etat of ["attribuee", "forcee"]) {
        mises.length = 0;
        const d = await demande({ apporteurId: a, repriseAt: new Date(), appelEtat: etat });
        await interrupteurAppel(false);
        expect(await e.emettreAttribuee(d.id, a), etat).toBe("ignore");
        expect(mises, etat).toHaveLength(0);
      }
    });

    it("tout éteint depuis toujours, aucune offre posée : rien ne part", async () => {
      await interrupteurGarde(false);
      await interrupteurAppel(false);
      const a = await apporteur();
      const d = await demande({ apporteurId: a, gardeJusquAt: null });
      expect(await e.emettreAttribuee(d.id, a)).toBe("ignore");
      expect(mises).toHaveLength(0);
    });
  });

  describe("message au client : une seule fois", () => {
    it("deux appels SIMULTANÉS : un seul message, une seule réservation, c2_envoye_at posé", async () => {
      const a = await apporteur();
      const d = await demande({ apporteurId: a, appelEtat: "essai", appelJusquAt: DANS_2H() });
      const [r1, r2, r3] = await Promise.all([
        e.emettreMessageClient(d.id),
        e.emettreMessageClient(d.id),
        e.emettreMessageClient(d.id),
      ]);
      expect([r1, r2, r3].filter((r) => r === "mis-en-file")).toHaveLength(1);
      expect([r1, r2, r3].filter((r) => r === "deja")).toHaveLength(2);
      expect(mises.filter((m) => m.template === "demande-appel-client-essai")).toHaveLength(1);
      const l = await ligne(d.id);
      expect(l.c2DemandeAt).not.toBeNull();
      expect(l.c2EnvoyeAt).not.toBeNull();
      // Un appel de plus, plus tard : toujours rien.
      expect(await e.emettreMessageClient(d.id)).toBe("deja");
      expect(mises).toHaveLength(1);
      // Le jobId et la charge ne portent aucune coordonnée du client ; seul le prénom du COLLABORATEUR y est.
      expect(mises[0]!.jobId).toBe(`demande-appel-client-essai-${d.id}`);
      expect(mises[0]!.payload).toMatchObject({ v: 1, demandeId: d.id });
      expect(tout()).not.toContain("secret");
      expect(tout()).not.toContain(CLIENT_TEL);
      expect(tout()).not.toContain("Secrète");
    });

    it("mise en file REFUSÉE : c2_demande_at redevient vide, et un second appel renvoie le message", async () => {
      const a = await apporteur();
      const d = await demande({ apporteurId: a, appelEtat: "essai", appelJusquAt: DANS_2H() });
      file.mode = "refuse";
      expect(await e.emettreMessageClient(d.id)).toBe("indisponible");
      const apres = await ligne(d.id);
      expect(apres.c2DemandeAt).toBeNull();
      expect(apres.c2EnvoyeAt).toBeNull();
      expect(mises).toHaveLength(0);
      file.mode = "ok";
      expect(await e.emettreMessageClient(d.id)).toBe("mis-en-file");
      expect(mises.filter((m) => m.template === "demande-appel-client-essai")).toHaveLength(1);
      expect((await ligne(d.id)).c2EnvoyeAt).not.toBeNull();
    });

    it("mise en file qui LÈVE : c2_demande_at redevient vide, et un second appel renvoie le message", async () => {
      const a = await apporteur();
      const d = await demande({ apporteurId: a, appelEtat: "essai", appelJusquAt: DANS_2H() });
      file.mode = "leve";
      expect(await e.emettreMessageClient(d.id)).toBe("indisponible");
      const apres = await ligne(d.id);
      expect(apres.c2DemandeAt).toBeNull();
      expect(apres.c2EnvoyeAt).toBeNull();
      file.mode = "ok";
      expect(await e.emettreMessageClient(d.id)).toBe("mis-en-file");
      expect(mises).toHaveLength(1);
    });

    it("une ligne ancienne n'est jamais touchée", async () => {
      const a = await apporteur();
      const ancienne = await demande({
        apporteurId: a,
        regime: null,
        appelEtat: "essai",
        appelJusquAt: DANS_2H(),
      });
      expect(await e.emettreMessageClient(ancienne.id)).toBe("ignore");
      expect((await ligne(ancienne.id)).c2DemandeAt).toBeNull();
      expect(mises).toHaveLength(0);
    });
  });

  describe("réponse du client : un e-mail par réponse", () => {
    it("deux réponses = deux e-mails (jobId par réponse) ; la même réponse rejouée = même jobId", async () => {
      const a = await apporteur();
      const d = await demande({
        apporteurId: a,
        appelEtat: "option",
        appelJusquAt: DANS_2H(),
        appelPrisAt: IL_Y_A_1H(),
      });
      const r1 = randomUUID();
      const r2 = randomUUID();
      expect(await e.emettreReponseClient(d.submissionId, r1)).toBe("mis-en-file");
      expect(await e.emettreReponseClient(d.submissionId, r2)).toBe("mis-en-file");
      expect(await e.emettreReponseClient(d.submissionId, r1)).toBe("mis-en-file");
      const ids3 = mises.map((m) => m.jobId);
      expect(ids3).toEqual([
        `demande-appel-reponse-${r1}`,
        `demande-appel-reponse-${r2}`,
        `demande-appel-reponse-${r1}`,
      ]);
      expect(new Set(ids3).size).toBe(2); // la file écarte le doublon par ce jobId
      expect(mises[0]!.template).toBe("demande-appel-reponse");
      expect(tout()).not.toContain("secret");
      expect(tout()).not.toContain("besoin");
    });

    it("demande ancienne, ou apporteur plus chargé : rien", async () => {
      const a = await apporteur();
      const ancienne = await demande({ apporteurId: a, regime: "garde_v3" });
      const vide = await demande({ apporteurId: a, regime: null });
      expect(await e.emettreReponseClient(ancienne.submissionId, randomUUID())).toBe("ignore");
      expect(await e.emettreReponseClient(vide.submissionId, randomUUID())).toBe("ignore");
      const perdue = await demande({ apporteurId: a, appelPrisAt: IL_Y_A_1H() });
      await prisma.teamMemberDemande.update({
        where: { id: perdue.id },
        data: { affectation: "perdue" },
      });
      expect(await e.emettreReponseClient(perdue.submissionId, randomUUID())).toBe("ignore");
      expect(mises).toHaveLength(0);
    });
  });

  describe("réponse du client : son interrupteur", () => {
    it("éteint : « ignore » et rien en file ; allumé : part ; éteint au départ : retenu", async () => {
      const a = await apporteur();
      const d = await demande({
        apporteurId: a,
        appelEtat: "option",
        appelJusquAt: DANS_2H(),
        appelPrisAt: IL_Y_A_1H(),
      });
      const job = {
        template: "demande-appel-reponse",
        to: `${a}@apporteur.test`,
        entityType: "ApporteurReseau",
        entityId: a,
        payload: { v: 1, demandeId: d.id, limiteAt: DANS_2H().toISOString() },
      };
      const auDepart = () => dep.RELECTURES_AU_DEPART.get("demande-appel-reponse")!(job as never);

      await interrupteurReponse(false);
      expect(await e.emettreReponseClient(d.submissionId, randomUUID())).toBe("ignore");
      expect(mises).toHaveLength(0);
      expect(await auDepart()).toBe("interrupteur « equipe.e_mail_reponse_client » éteint");

      await interrupteurReponse(true);
      expect(await e.emettreReponseClient(d.submissionId, randomUUID())).toBe("mis-en-file");
      expect(mises).toHaveLength(1);
      expect(await auDepart()).toBeNull();
    });
  });

  describe("réponse du client : demande reprise ou pas encore prise", () => {
    it("reprise par Axion-IA.com, ou pas prise par l'apporteur : aucun e-mail « l'entreprise vous a répondu »", async () => {
      const a = await apporteur();
      const reprise = await demande({
        apporteurId: a,
        appelEtat: "echue",
        appelJusquAt: IL_Y_A_1H(),
        appelPrisAt: IL_Y_A_1H(),
        repriseAt: new Date(),
      });
      const nonPrise = await demande({
        apporteurId: a,
        appelEtat: "option",
        appelJusquAt: DANS_2H(),
      });
      expect(await e.emettreReponseClient(reprise.submissionId, randomUUID())).toBe("ignore");
      expect(await e.emettreReponseClient(nonPrise.submissionId, randomUUID())).toBe("ignore");
      expect(mises).toHaveLength(0);
    });
  });

  describe("offre (informer) : régime de la LIGNE", () => {
    const donnees = () => ({
      contact: { nom: CLIENT_NOM, email: CLIENT_EMAIL, telephone: CLIENT_TEL },
      message: "Mon besoin libre confidentiel 0611223344",
      ville: "Lyon",
      entreprise: "Atelier Démo",
      rappelSouhaite: true,
      recueAt: new Date(),
    });

    it("ligne appel_v4 : e-mail d'offre, transmise_at écrit APRÈS la mise en file, aucune fenêtre ni reprise", async () => {
      const a = await apporteur();
      const limite = DANS_2H();
      const d = await demande({ apporteurId: a, gardeJusquAt: limite });
      const r = await inf.informerCollaborateur(
        {
          id: d.id,
          memberId: randomUUID(),
          apporteurId: a,
          siret: null,
          informe: "avec_coordonnees",
          avenantPageId: null,
        },
        donnees(),
        new Date(),
        { statut: "garde", gardeJusquAt: limite, promesseClientAt: limite },
      );
      expect(r.informe).toBe(true);
      expect(mises).toHaveLength(1);
      expect(mises[0]!.template).toBe("demande-appel-offre");
      expect(mises[0]!.jobId).toBe(`demande-appel-offre-${d.id}`);
      expect(mises[0]!.payload).toMatchObject({
        v: 1,
        demandeId: d.id,
        limiteAt: limite.toISOString(),
        entreprise: "Atelier Démo",
      });
      expect(tout()).not.toContain("secret");
      expect(tout()).not.toContain("besoin");
      expect(tout()).not.toContain(CLIENT_TEL);
      const l = await ligne(d.id);
      expect(l.transmiseAt).not.toBeNull();
      expect(l.fenetreRappelFinAt).toBeNull();
      expect(l.repriseAt).toBeNull();
    });

    it("ligne ANCIENNE (régime vide) : le parcours habituel, jamais l'e-mail d'offre", async () => {
      const a = await apporteur();
      const d = await demande({ apporteurId: a, regime: null });
      await inf.informerCollaborateur(
        {
          id: d.id,
          memberId: randomUUID(),
          apporteurId: a,
          siret: null,
          informe: "avec_coordonnees",
          avenantPageId: null,
          regime: null,
        },
        donnees(),
        new Date(),
      );
      expect(mises.map((m) => m.template)).toEqual(["apporteur-demande-via-page"]);
      expect(mises[0]!.jobId).toBe(`apporteur-demande-via-page-${d.id}`);
    });

    it("offre dont l'heure est passée, ou issue « prise en charge » : rien ne part, transmise_at reste vide", async () => {
      const a = await apporteur();
      const passee = await demande({ apporteurId: a, gardeJusquAt: IL_Y_A_1H() });
      const base = {
        memberId: randomUUID(),
        apporteurId: a,
        siret: null,
        informe: "avec_coordonnees" as const,
        avenantPageId: null,
      };
      expect((await inf.informerCollaborateur({ ...base, id: passee.id }, donnees())).informe).toBe(
        false,
      );
      const occupee = await demande({ apporteurId: a, gardeJusquAt: DANS_2H() });
      expect(
        (
          await inf.informerCollaborateur({ ...base, id: occupee.id }, donnees(), new Date(), {
            statut: "prise_en_charge",
          })
        ).informe,
      ).toBe(false);
      expect(mises).toHaveLength(0);
      expect((await ligne(passee.id)).transmiseAt).toBeNull();
      expect((await ligne(occupee.id)).transmiseAt).toBeNull();
    });
  });

  describe("émetteurs du module", () => {
    it("coordonnées, rappeler (un jobId par essai), réservée, attribuée, délai fini", async () => {
      const a = await apporteur();
      const fin = DANS_2H();
      const d = await demande({
        apporteurId: a,
        appelEtat: "essai",
        appelJusquAt: fin,
        appelPrisAt: IL_Y_A_1H(),
      });
      expect(await e.emettreCoordonnees(d.id)).toBe("mis-en-file");
      expect(await e.emettreRappeler(d.id, 1)).toBe("mis-en-file");
      expect(await e.emettreRappeler(d.id, 2)).toBe("mis-en-file");
      expect(await e.emettreRappeler(d.id, 0)).toBe("ignore");
      expect(await e.emettreReservee(d.id, fin, new Date("2026-12-17T11:00:00Z"))).toBe(
        "mis-en-file",
      );
      expect(await e.emettreAttribuee(d.id, a)).toBe("mis-en-file");
      // Délai fini : seulement reprise ET échue.
      expect(await e.emettreDelaiFini(d.id)).toBe("ignore");
      await prisma.teamMemberDemande.update({
        where: { id: d.id },
        data: { repriseAt: new Date(), appelEtat: "echue" },
      });
      expect(await e.emettreDelaiFini(d.id)).toBe("mis-en-file");
      expect(mises.map((m) => m.jobId)).toEqual([
        `demande-appel-coordonnees-${d.id}`,
        `demande-appel-rappeler-${d.id}-1`,
        `demande-appel-rappeler-${d.id}-2`,
        `demande-appel-reservee-${d.id}`,
        `demande-appel-attribuee-${d.id}-${a}`,
        `demande-appel-delai-fini-${d.id}`,
      ]);
      for (const m of mises) expect(m.payload).toMatchObject({ v: 1, demandeId: d.id });
      // Heure pleine écrite « 12 h » (11:00 UTC = 12 h à Paris en hiver), jamais « 12 h 00 ».
      const reservee = mises.find((m) => m.template === "demande-appel-reservee")!;
      expect(reservee.payload["appelLe"]).toBe("jeudi 17 décembre à 12 h");
      expect(JSON.stringify(mises.map((m) => m.payload))).not.toContain("h 00");
      expect(tout()).not.toContain("secret");
      expect(tout()).not.toContain(CLIENT_TEL);
    });

    it("ligne ancienne : aucune fonction n'envoie", async () => {
      const a = await apporteur();
      const d = await demande({
        apporteurId: a,
        regime: null,
        appelEtat: "echue",
        appelJusquAt: DANS_2H(),
        appelPrisAt: IL_Y_A_1H(),
        repriseAt: new Date(),
        gardeJusquAt: DANS_2H(),
      });
      expect(await e.emettreOffre(d.id)).toBe("ignore");
      expect(await e.emettreCoordonnees(d.id)).toBe("ignore");
      expect(await e.emettreRappeler(d.id, 1)).toBe("ignore");
      expect(await e.emettreReservee(d.id, DANS_2H())).toBe("ignore");
      expect(await e.emettreAttribuee(d.id, a)).toBe("ignore");
      expect(await e.emettreDelaiFini(d.id)).toBe("ignore");
      expect(await e.emettreMessageClient(d.id)).toBe("ignore");
      expect(mises).toHaveLength(0);
    });
  });

  describe("alerte interne : option en cours", () => {
    it("indique l'heure avant laquelle ne pas rappeler, seulement pour une option ou un essai à venir du régime appel", async () => {
      const { pasRappelerAvant } =
        await import("@/features/admin-submissions/reponses-entrantes-contact");
      const a = await apporteur();
      const fin = DANS_2H();
      const option = await demande({ apporteurId: a, appelEtat: "option", appelJusquAt: fin });
      const echue = await demande({
        apporteurId: a,
        appelEtat: "echue",
        appelJusquAt: IL_Y_A_1H(),
      });
      const passee = await demande({
        apporteurId: a,
        appelEtat: "option",
        appelJusquAt: IL_Y_A_1H(),
      });
      const ancienne = await demande({
        apporteurId: a,
        regime: null,
        appelEtat: "option",
        appelJusquAt: fin,
      });
      const now = new Date();
      expect((await pasRappelerAvant(option.submissionId, now))?.getTime()).toBe(fin.getTime());
      expect(await pasRappelerAvant(echue.submissionId, now)).toBeNull();
      expect(await pasRappelerAvant(passee.submissionId, now)).toBeNull();
      expect(await pasRappelerAvant(ancienne.submissionId, now)).toBeNull();
      expect(await pasRappelerAvant(randomUUID(), now)).toBeNull();
    });
  });

  describe("contrôles au départ, sur la vraie base", () => {
    const job = (template: string, apporteurId: string, demandeId: string) => ({
      template,
      to: `${apporteurId}@apporteur.test`,
      entityType: "ApporteurReseau",
      entityId: apporteurId,
      payload: { v: 1, demandeId, limiteAt: DANS_2H().toISOString() },
    });
    const lire = (template: string, j: ReturnType<typeof job>) =>
      dep.RELECTURES_AU_DEPART.get(template)!(j as never);

    it("« délai fini » exige repriseAt ET appelEtat = echue", async () => {
      const a = await apporteur();
      const sans = await demande({ apporteurId: a, appelEtat: "echue", appelJusquAt: DANS_2H() });
      expect(
        await lire("demande-appel-delai-fini", job("demande-appel-delai-fini", a, sans.id)),
      ).toMatch(/pas été reprise/);
      const nonEchue = await demande({
        apporteurId: a,
        appelEtat: "option",
        appelJusquAt: DANS_2H(),
        repriseAt: new Date(),
      });
      expect(
        await lire("demande-appel-delai-fini", job("demande-appel-delai-fini", a, nonEchue.id)),
      ).toMatch(/pas échue/);
      const bonne = await demande({
        apporteurId: a,
        appelEtat: "echue",
        appelJusquAt: DANS_2H(),
        repriseAt: new Date(),
      });
      expect(
        await lire("demande-appel-delai-fini", job("demande-appel-delai-fini", a, bonne.id)),
      ).toBeNull();
    });

    it("C2 : l'essai doit courir et l'apporteur chargé être actif", async () => {
      const a = await apporteur();
      const sansEssai = await demande({
        apporteurId: a,
        appelEtat: "option",
        appelJusquAt: DANS_2H(),
      });
      const bon = await demande({ apporteurId: a, appelEtat: "essai", appelJusquAt: DANS_2H() });
      const jobC2 = (id: string) => ({
        template: "demande-appel-client-essai",
        to: "client@societe-demo.test",
        entityType: "TeamMemberDemande",
        entityId: id,
        payload: { v: 1, demandeId: id, limiteAt: DANS_2H().toISOString() },
      });
      const lireC2 = (id: string) =>
        dep.RELECTURES_AU_DEPART.get("demande-appel-client-essai")!(jobC2(id) as never);
      expect(await lireC2(sansEssai.id)).toMatch(/essai n'est plus en cours/);
      expect(await lireC2(bon.id)).toBeNull();
      await prisma.apporteurReseau.update({
        where: { id: a },
        data: { statut: "resilie", resilieAt: new Date() },
      });
      expect(await lireC2(bon.id)).toMatch(/plus actif/);
    });

    it("offre : passée à un autre apporteur, elle n'est plus envoyée à celui-ci", async () => {
      const a = await apporteur();
      const autre = await apporteur();
      const d = await demande({ apporteurId: autre, gardeJusquAt: DANS_2H() });
      expect(await lire("demande-appel-offre", job("demande-appel-offre", a, d.id))).toMatch(
        /plus pour cet apporteur/,
      );
      expect(await lire("demande-appel-offre", job("demande-appel-offre", autre, d.id))).toBeNull();
    });

    it("interrupteur éteint et offre déjà posée : elle garde ses e-mails (offre, rappel de l'offre)", async () => {
      await interrupteurGarde(false);
      const a = await apporteur();
      const d = await demande({ apporteurId: a, gardeJusquAt: DANS_2H() });
      expect(await lire("demande-appel-offre", job("demande-appel-offre", a, d.id))).toBeNull();
    });

    it("interrupteur éteint et AUCUNE offre posée : « attribuée » part, toutes les autres sont retenues", async () => {
      await interrupteurGarde(false);
      const a = await apporteur();
      const d = await demande({ apporteurId: a, gardeJusquAt: null });
      expect(
        await lire("demande-appel-attribuee", job("demande-appel-attribuee", a, d.id)),
      ).toBeNull();
      for (const t of [
        "demande-appel-offre",
        "demande-appel-coordonnees",
        "demande-appel-rappeler",
        "demande-appel-delai-fini",
        "demande-appel-reservee",
        "demande-appel-reponse",
      ]) {
        expect(await lire(t, job(t, a, d.id)), t).toMatch(
          /interrupteur « equipe\.garde_demandes » ou « equipe\.appel_reception » éteint/,
        );
      }
    });
  });
});
