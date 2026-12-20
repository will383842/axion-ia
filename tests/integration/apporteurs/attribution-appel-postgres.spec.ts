/**
 * ATTRIBUTION DEPUIS LA CONSOLE D'UNE DEMANDE EN COURS D'APPEL (appel_v4), contre un VRAI Postgres.
 *
 *     DATABASE_URL=postgresql://…/axion_test pnpm exec vitest run --config vitest.integration.config.ts tests/integration/apporteurs/attribution-appel-postgres.spec.ts
 *
 * Sème ses propres lignes (SIREN fictifs en 82x, adresses en `.test`) et les supprime. Sans `DATABASE_URL` d'une
 * base jetable, il se SAUTE. La file d'e-mails, l'alerte Telegram et le registre sont des doublures : aucun Redis,
 * aucun réseau.
 */
// @vitest-environment node

import { randomUUID } from "node:crypto";

import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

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

type Mise = { template: string; to: string; payload: Record<string, unknown>; jobId?: string };
const mises: Mise[] = [];
vi.mock("@/server/queue/queues", () => ({
  emailsQueue: null,
  enqueueEmail: async (
    template: string,
    to: string,
    _locale: string,
    payload: Record<string, unknown>,
    options?: { jobId?: string },
  ) => {
    await new Promise((r) => setTimeout(r, 10));
    mises.push({ template, to, payload, ...(options?.jobId ? { jobId: options.jobId } : {}) });
    return { enqueued: true };
  },
}));

type Alerte = { cle: string; texte: string; silencieux?: boolean; groupe?: string };
const alertes: Alerte[] = [];
vi.mock("@/features/apporteurs-reseau/alerte-telegram", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  alerterUrgent: async (a: Alerte) => {
    alertes.push(a);
    return "envoye";
  },
}));

vi.mock("@/features/apporteurs-reseau/annuaire", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  lireEtablissementParSiret: async () => ({
    ok: true,
    entreprise: { denomination: "Entreprise du Registre" },
  }),
}));

describe.skipIf(!jetable)("attribution d'une demande appel_v4 sur Postgres réel", () => {
  let prisma: typeof import("@/lib/prisma").prisma;
  let f: typeof import("@/features/apporteurs-reseau/affectation-forcee");
  let o: typeof import("@/features/apporteurs-reseau/option-appel");
  let ser: typeof import("@/features/apporteurs-reseau/serialisation");

  const CLE = "equipe.affectation_forcee";
  const ADMIN = randomUUID();
  const MOTIF = "Décision prise après échange avec la direction";
  const ids = {
    demandes: [] as string[],
    apporteurs: [] as string[],
    submissions: [] as string[],
    sirens: [] as string[],
  };
  const DANS_2H = () => new Date(Date.now() + 2 * 3_600_000);
  const IL_Y_A_1H = () => new Date(Date.now() - 3_600_000);
  // Départ aléatoire : deux passages ne se heurtent pas sur l'index unique des SIRET.
  let compteur = Math.floor(Math.random() * 3_000_000);

  /** Un SIRET valable (Luhn) pour un SIREN neuf. */
  function nouveauSiret(): { siren: string; siret: string } {
    const siren = String(820_000_000 + compteur++);
    ids.sirens.push(siren);
    const base = `${siren}0001`;
    for (let c = 0; c < 10; c++) {
      const siret = `${base}${c}`;
      let somme = 0;
      for (let i = 0; i < 14; i++) {
        let n = Number(siret[13 - i]);
        if (i % 2 === 1) {
          n *= 2;
          if (n > 9) n -= 9;
        }
        somme += n;
      }
      if (somme % 10 === 0) return { siren, siret };
    }
    throw new Error("aucun SIRET valable");
  }

  /** Un SIRET valable (Luhn) d'un AUTRE établissement du même SIREN. */
  function autreEtablissement(siren: string): string {
    const base = `${siren}0002`;
    for (let c = 0; c < 10; c++) {
      const siret = `${base}${c}`;
      let somme = 0;
      for (let i = 0; i < 14; i++) {
        let n = Number(siret[13 - i]);
        if (i % 2 === 1) {
          n *= 2;
          if (n > 9) n -= 9;
        }
        somme += n;
      }
      if (somme % 10 === 0) return siret;
    }
    throw new Error("aucun SIRET valable");
  }

  async function interrupteur(actif: boolean) {
    const value = { actif, depuis: actif ? "2026-12-01T00:00:00.000Z" : null };
    await prisma.siteSetting.upsert({
      where: { key: CLE },
      create: { key: CLE, value },
      update: { value },
    });
  }

  async function apporteur(
    o2: { prenom?: string; statut?: "signe" | "dossier_en_cours"; siren?: string } = {},
  ) {
    const id = randomUUID();
    ids.apporteurs.push(id);
    await prisma.apporteurReseau.create({
      data: {
        id,
        statut: (o2.statut ?? "signe") as never,
        prenom: o2.prenom ?? "Dominique",
        nom: "Démo",
        email: `${id}@apporteur.test`,
        emailHash: randomUUID().replace(/-/g, "") + randomUUID().replace(/-/g, ""),
        ...(o2.siren ? { siren: o2.siren } : {}),
      },
    });
    return id;
  }

  async function demande(d: {
    apporteurId: string | null;
    siren: string | null;
    siret: string | null;
    regime?: string | null;
    appelEtat?: string | null;
    appelJusquAt?: Date | null;
    appelContactId?: string | null;
    repriseAt?: Date | null;
    gardeJusquAt?: Date | null;
    promesseClientAt?: Date | null;
  }) {
    const submissionId = randomUUID();
    ids.submissions.push(submissionId);
    await prisma.submission.create({
      data: {
        id: submissionId,
        type: "contact",
        companyName: "Atelier Démo",
        contactName: "Camille Secrète",
        contactEmail: `client-${submissionId}@societe-demo.test`,
        contactPhone: "0600000000",
        details: { message: "Besoin libre confidentiel" },
      },
    });
    const id = randomUUID();
    ids.demandes.push(id);
    await prisma.teamMemberDemande.create({
      data: {
        id,
        submissionId,
        memberId: randomUUID(),
        apporteurId: d.apporteurId,
        siren: d.siren,
        siret: d.siret,
        informe: "avec_coordonnees",
        regime: d.regime === undefined ? "appel_v4" : d.regime,
        appelEtat: d.appelEtat ?? null,
        appelJusquAt: d.appelJusquAt ?? null,
        appelContactId: d.appelContactId ?? null,
        repriseAt: d.repriseAt ?? null,
        gardeJusquAt: d.gardeJusquAt ?? null,
        promesseClientAt: d.promesseClientAt ?? null,
      },
    });
    return id;
  }

  const ligne = (id: string) => prisma.teamMemberDemande.findUniqueOrThrow({ where: { id } });
  const presentations = (siren: string) =>
    prisma.presentationEntreprise.findMany({ where: { siren } });
  const RE_REFUS_OPTION =
    /^Un autre apporteur suit cette demande jusqu'au [a-z]+ \d{1,2} [a-zéû]+( \d{4})? à \d{1,2} h( \d{2})?\.$/;
  const attribuer = (
    e: Partial<Parameters<typeof f.affecterDeForce>[0]> & {
      apporteurId: string;
      siret: string;
    },
  ) => f.affecterDeForce({ motif: MOTIF, parId: ADMIN, ...e });

  beforeAll(async () => {
    ({ prisma } = await import("@/lib/prisma"));
    f = await import("@/features/apporteurs-reseau/affectation-forcee");
    o = await import("@/features/apporteurs-reseau/option-appel");
    ser = await import("@/features/apporteurs-reseau/serialisation");
    await prisma.adminUser.create({
      data: {
        id: ADMIN,
        name: "Admin essai",
        email: `${ADMIN}@admin.test`,
        passwordHash: "mot de passe essai",
        role: "super_admin",
      },
    });
  });

  beforeEach(async () => {
    mises.length = 0;
    alertes.length = 0;
    await interrupteur(true);
    // Réception « appel » en service : les deux interrupteurs ensemble (sinon « attribuée » ne part pas sans offre).
    for (const key of ["equipe.garde_demandes", "equipe.appel_reception"]) {
      const value = { actif: true, depuis: "2026-12-01T00:00:00.000Z" };
      await prisma.siteSetting.upsert({
        where: { key },
        create: { key, value },
        update: { value },
      });
    }
  });

  afterAll(async () => {
    if (!prisma) return;
    const pres = await prisma.presentationEntreprise.findMany({
      where: { siren: { in: ids.sirens } },
      select: { id: true },
    });
    const pid = pres.map((p) => p.id);
    await prisma.activityLog.deleteMany({ where: { adminUserId: ADMIN } });
    await prisma.apporteurAffectationForcee.deleteMany({ where: { siren: { in: ids.sirens } } });
    await prisma.presentationReservation.deleteMany({ where: { presentationId: { in: pid } } });
    await prisma.presentationEtablissement.deleteMany({ where: { presentationId: { in: pid } } });
    await prisma.presentationEntreprise.deleteMany({ where: { id: { in: pid } } });
    await prisma.priseEnChargeSociete.deleteMany({ where: { siren: { in: ids.sirens } } });
    await prisma.teamMemberDemande.deleteMany({ where: { id: { in: ids.demandes } } });
    await prisma.submission.deleteMany({ where: { id: { in: ids.submissions } } });
    await prisma.apporteurReseau.deleteMany({ where: { id: { in: ids.apporteurs } } });
    await prisma.siteSetting.deleteMany({
      where: { key: { in: [CLE, "equipe.garde_demandes", "equipe.appel_reception"] } },
    });
    await prisma.adminUser.deleteMany({ where: { id: ADMIN } });
    await prisma.$disconnect();
  });

  const emailsAttribuee = () => mises.filter((m) => m.template === "demande-appel-attribuee");

  describe("même apporteur que la page", () => {
    it("option à l'heure : `attribuee`, présentation liée, UN e-mail, une info Telegram silencieuse", async () => {
      const { siren, siret } = nouveauSiret();
      const a = await apporteur({ prenom: "Lucie" });
      const d = await demande({
        apporteurId: a,
        siren,
        siret,
        appelEtat: "option",
        appelJusquAt: DANS_2H(),
      });
      const r = await attribuer({ apporteurId: a, siret, demandeId: d });
      expect(r).toMatchObject({ ok: true, appel: { demandeId: d, etat: "attribuee" } });
      const l = await ligne(d);
      expect(l.appelEtat).toBe("attribuee");
      expect(l.repriseAt).toBeNull();
      const p = await presentations(siren);
      expect(p).toHaveLength(1);
      expect(l.presentationId).toBe(p[0]!.id);
      // Un seul e-mail, celui de l'appel ; pas l'annonce d'attribution de l'ancien chemin.
      expect(emailsAttribuee()).toHaveLength(1);
      expect(emailsAttribuee()[0]!.jobId).toBe(`demande-appel-attribuee-${d}-${a}`);
      expect(mises.filter((m) => m.template.startsWith("apporteur-attribution"))).toHaveLength(0);
      expect(mises).toHaveLength(1);
      // Info interne, sans son, une fois, clé par demande ; aucune coordonnée du client.
      expect(alertes).toHaveLength(1);
      expect(alertes[0]).toMatchObject({
        cle: `appel-info-attribution-${d}`,
        silencieux: true,
        groupe: "clients",
      });
      expect(alertes[0]!.texte).toContain(
        "📌 Atelier Démo est attribuée à Lucie depuis la console.",
      );
      expect(alertes[0]!.texte).toContain("Motif dans la fiche.");
      expect(alertes[0]!.texte).not.toContain("Secrète");
      expect(alertes[0]!.texte).not.toContain(MOTIF);
      // La trace ne porte aucun texte libre.
      const trace = await prisma.activityLog.findFirstOrThrow({
        where: { adminUserId: ADMIN, targetId: p[0]!.id },
      });
      expect(JSON.stringify(trace.changes)).not.toContain(MOTIF);
      expect(trace.changes).toMatchObject({ demandeId: d, appelEtat: "attribuee" });
      // L'option ne tient plus la place.
      expect(await o.optionAppelOccupe(prisma, { siren, siret })).toBe(false);
    });

    it("option échue non balayée : fermée (`echue`, `appel_echu`) puis attribuée", async () => {
      const { siren, siret } = nouveauSiret();
      const a = await apporteur();
      const limite = IL_Y_A_1H();
      const d = await demande({
        apporteurId: a,
        siren,
        siret,
        appelEtat: "option",
        appelJusquAt: limite,
      });
      const r = await attribuer({ apporteurId: a, siret, demandeId: d });
      expect(r).toMatchObject({ ok: true, appel: { etat: "attribuee" } });
      const l = await ligne(d);
      expect(l.appelEtat).toBe("attribuee");
      // Attribuée au même apporteur : la demande est vivante, la reprise de l'échéance est remise à vide.
      expect(l.repriseAt).toBeNull();
      expect(l.repriseMotif).toBeNull();
      expect(l.reprisePar).toBeNull();
      expect(emailsAttribuee()).toHaveLength(1);
      // La trace garde l'historique : l'option était échue, la reprise a été effacée.
      const trace = await prisma.activityLog.findFirstOrThrow({
        where: { adminUserId: ADMIN, action: "presentation.affectation_forcee" },
        orderBy: { createdAt: "desc" },
      });
      expect(trace.changes).toMatchObject({
        appelEtat: "attribuee",
        appelEtatAvant: "option",
        repriseEffacee: true,
      });
    });

    it("demande déjà balayée (`echue`, reprise posée), même apporteur : `attribuee`, reprise remise à vide", async () => {
      const { siren, siret } = nouveauSiret();
      const a = await apporteur({ prenom: "Lucie" });
      const d = await demande({
        apporteurId: a,
        siren,
        siret,
        appelEtat: "echue",
        appelJusquAt: IL_Y_A_1H(),
        repriseAt: IL_Y_A_1H(),
      });
      await prisma.teamMemberDemande.update({
        where: { id: d },
        data: { repriseMotif: "appel_echu", reprisePar: "systeme" },
      });
      const r = await attribuer({ apporteurId: a, siret, demandeId: d });
      expect(r).toMatchObject({ ok: true, appel: { demandeId: d, etat: "attribuee" } });
      const l = await ligne(d);
      expect(l.appelEtat).toBe("attribuee");
      expect(l.repriseAt).toBeNull();
      expect(l.repriseMotif).toBeNull();
      expect(l.reprisePar).toBeNull();
      expect(l.presentationId).not.toBeNull();
    });
  });

  describe("autre apporteur que celui de la page", () => {
    it("`forcee` : reprise posée, motif `will`, présentation de la demande VIDE", async () => {
      const { siren, siret } = nouveauSiret();
      const page = await apporteur({ prenom: "Page" });
      const cible = await apporteur({ prenom: "Cible" });
      const d = await demande({
        apporteurId: page,
        siren,
        siret,
        appelEtat: "echue",
        appelJusquAt: IL_Y_A_1H(),
        repriseAt: IL_Y_A_1H(),
      });
      const r = await attribuer({ apporteurId: cible, siret, demandeId: d });
      expect(r).toMatchObject({ ok: true, appel: { demandeId: d, etat: "forcee" } });
      const l = await ligne(d);
      expect(l.appelEtat).toBe("forcee");
      expect(l.repriseAt).not.toBeNull();
      expect(l.repriseMotif).toBe("will");
      expect(l.reprisePar).toBe(ADMIN);
      expect(l.presentationId).toBeNull();
      const p = await presentations(siren);
      expect(p).toHaveLength(1);
      expect(p[0]!.apporteurId).toBe(cible);
      // Le seul e-mail part vers le bénéficiaire.
      expect(emailsAttribuee()).toHaveLength(1);
      expect(emailsAttribuee()[0]!.jobId).toBe(`demande-appel-attribuee-${d}-${cible}`);
    });

    it("demande sans option : la reprise est POSÉE (`reprise_at`, motif `will`)", async () => {
      const { siren, siret } = nouveauSiret();
      const page = await apporteur();
      const cible = await apporteur();
      const d = await demande({ apporteurId: page, siren, siret, gardeJusquAt: DANS_2H() });
      const avant = Date.now();
      const r = await attribuer({ apporteurId: cible, siret, demandeId: d });
      expect(r).toMatchObject({ ok: true, appel: { etat: "forcee" } });
      const l = await ligne(d);
      expect(l.repriseAt).not.toBeNull();
      expect(l.repriseAt!.getTime()).toBeGreaterThanOrEqual(avant - 1000);
      expect(l.repriseMotif).toBe("will");
    });

    it("option d'un AUTRE encore à l'heure : REFUS jusqu'à l'heure limite, sans nommer personne ; après elle, l'attribution passe", async () => {
      const { siren, siret } = nouveauSiret();
      const page = await apporteur({ prenom: "Marion" });
      const cible = await apporteur({ prenom: "Cible" });
      const d = await demande({
        apporteurId: page,
        siren,
        siret,
        appelEtat: "essai",
        appelJusquAt: DANS_2H(),
      });
      const refus = await attribuer({ apporteurId: cible, siret, demandeId: d });
      expect(refus).toMatchObject({ ok: false, code: "option_autre_en_cours" });
      const message = (refus as { message: string }).message;
      expect(message).toMatch(RE_REFUS_OPTION);
      expect(message).not.toContain("Marion");
      // Une seconde tentative est refusée de même : il n'existe plus de confirmation.
      expect(await attribuer({ apporteurId: cible, siret, demandeId: d })).toMatchObject({
        ok: false,
        code: "option_autre_en_cours",
      });
      // Rien d'écrit.
      expect((await ligne(d)).appelEtat).toBe("essai");
      expect(await presentations(siren)).toHaveLength(0);
      expect(mises).toHaveLength(0);
      expect(alertes).toHaveLength(0);
      // L'heure limite passée : l'attribution redevient possible (option close, puis demande forcée).
      await prisma.teamMemberDemande.update({
        where: { id: d },
        data: { appelJusquAt: IL_Y_A_1H() },
      });
      const apres = await attribuer({ apporteurId: cible, siret, demandeId: d });
      expect(apres).toMatchObject({ ok: true, appel: { etat: "forcee" } });
      const l = await ligne(d);
      expect(l.appelEtat).toBe("forcee");
      expect(l.repriseMotif).toBe("will");
      expect(await o.optionAppelOccupe(prisma, { siren, siret })).toBe(false);
      const trace = await prisma.activityLog.findFirstOrThrow({
        where: { adminUserId: ADMIN, action: "presentation.affectation_forcee" },
        orderBy: { createdAt: "desc" },
      });
      expect(trace.changes).not.toHaveProperty("autreOption");
    });

    it("après l'heure limite, le motif de 15 caractères reste exigé", async () => {
      const { siren, siret } = nouveauSiret();
      const page = await apporteur();
      const cible = await apporteur();
      const d = await demande({
        apporteurId: page,
        siren,
        siret,
        appelEtat: "option",
        appelJusquAt: IL_Y_A_1H(),
      });
      const r = await attribuer({ apporteurId: cible, siret, demandeId: d, motif: "trop court" });
      expect(r).toMatchObject({ ok: false, code: "motif_court" });
      expect((await ligne(d)).appelEtat).toBe("option");
    });

    it("réservation (contact noté) d'un AUTRE : refus `deja_suivie`", async () => {
      const { siren, siret } = nouveauSiret();
      const page = await apporteur();
      const cible = await apporteur();
      const d = await demande({
        apporteurId: page,
        siren,
        siret,
        appelEtat: "contact",
        appelContactId: randomUUID(),
        appelJusquAt: DANS_2H(),
      });
      const r = await attribuer({
        apporteurId: cible,
        siret,
        demandeId: d,
        confirmeMemeEntreprise: true,
      });
      expect(r).toMatchObject({ ok: false, code: "deja_suivie" });
      expect((await ligne(d)).appelEtat).toBe("contact");
      expect(await presentations(siren)).toHaveLength(0);
      expect(mises).toHaveLength(0);
    });

    it("réservation d'un autre, SANS demande liée : même refus", async () => {
      const { siren, siret } = nouveauSiret();
      const page = await apporteur();
      const cible = await apporteur();
      await demande({
        apporteurId: page,
        siren,
        siret,
        appelEtat: "contact",
        appelContactId: randomUUID(),
      });
      // Une option ouverte d'un autre sur le même périmètre n'est pas nécessaire : la réservation suffit à refuser.
      await demande({
        apporteurId: page,
        siren,
        siret,
        appelEtat: "option",
        appelJusquAt: DANS_2H(),
      });
      const r = await attribuer({
        apporteurId: cible,
        siret,
        personneNom: "Personne Jointe",
        personneEmail: "personne@societe-demo.test",
      });
      expect(r).toMatchObject({ ok: false, code: "deja_suivie" });
    });
  });

  describe("prise en charge par Axion-IA.com", () => {
    it("une prise en charge vivante est terminée (`terminee_at`) avant d'attribuer", async () => {
      const { siren, siret } = nouveauSiret();
      const a = await apporteur();
      const d = await demande({
        apporteurId: a,
        siren,
        siret,
        appelEtat: "echue",
        appelJusquAt: IL_Y_A_1H(),
        repriseAt: IL_Y_A_1H(),
      });
      const maintenant = new Date();
      const pec = await prisma.priseEnChargeSociete.create({
        data: {
          siren,
          siret,
          enregistreeAt: IL_Y_A_1H(),
          reserveeJusquAt: new Date(maintenant.getTime() + 30 * 86_400_000),
          parId: "systeme",
          motif: "appel échu",
        },
      });
      const r = await attribuer({ apporteurId: a, siret, demandeId: d });
      expect(r).toMatchObject({ ok: true });
      const apres = await prisma.priseEnChargeSociete.findUniqueOrThrow({ where: { id: pec.id } });
      expect(apres.termineeAt).not.toBeNull();
    });
  });

  describe("sans demande liée", () => {
    it("cherche l'option ouverte du périmètre : refus tant qu'elle court, puis la passe `forcee` après l'heure", async () => {
      const { siren, siret } = nouveauSiret();
      const page = await apporteur({ prenom: "Nadia" });
      const cible = await apporteur({ prenom: "Cible" });
      const d = await demande({
        apporteurId: page,
        siren,
        siret,
        appelEtat: "option",
        appelJusquAt: DANS_2H(),
      });
      const entree = {
        apporteurId: cible,
        siret,
        personneNom: "Personne Jointe",
        personneEmail: "personne@societe-demo.test",
      };
      const refus = await attribuer(entree);
      expect(refus).toMatchObject({ ok: false, code: "option_autre_en_cours" });
      expect((refus as { message: string }).message).toMatch(RE_REFUS_OPTION);
      expect((refus as { message: string }).message).not.toContain("Nadia");
      expect(await presentations(siren)).toHaveLength(0);
      await prisma.teamMemberDemande.update({
        where: { id: d },
        data: { appelJusquAt: IL_Y_A_1H() },
      });
      const apres = await attribuer(entree);
      expect(apres).toMatchObject({ ok: true, appel: { demandeId: d } });
      const l = await ligne(d);
      // Option échue d'un autre, sans demande liée : fermée comme le ferait l'échéance.
      expect(["forcee", "echue"]).toContain(l.appelEtat);
      expect(emailsAttribuee()).toHaveLength(1);
    });

    it("option d'un autre ÉCHUE non balayée : fermée (`echue`, `appel_echu`), attribution sans confirmation", async () => {
      const { siren, siret } = nouveauSiret();
      const page = await apporteur();
      const cible = await apporteur();
      const limite = IL_Y_A_1H();
      const d = await demande({
        apporteurId: page,
        siren,
        siret,
        appelEtat: "option",
        appelJusquAt: limite,
      });
      const r = await attribuer({
        apporteurId: cible,
        siret,
        personneNom: "Personne Jointe",
        personneEmail: "personne@societe-demo.test",
      });
      expect(r).toMatchObject({ ok: true });
      const l = await ligne(d);
      expect(l.appelEtat).toBe("forcee");
      expect(await o.optionAppelOccupe(prisma, { siren, siret })).toBe(false);
    });

    it("option échue d'un AUTRE sur une AUTRE demande : fermée `echue` / `appel_echu` / `systeme`", async () => {
      const { siren, siret } = nouveauSiret();
      const page = await apporteur();
      const cible = await apporteur();
      const limite = IL_Y_A_1H();
      const echue = await demande({
        apporteurId: page,
        siren,
        siret,
        appelEtat: "option",
        appelJusquAt: limite,
      });
      const deLaCible = await demande({ apporteurId: cible, siren, siret });
      const r = await attribuer({ apporteurId: cible, siret, demandeId: deLaCible });
      expect(r).toMatchObject({ ok: true, appel: { demandeId: deLaCible, etat: "attribuee" } });
      const l = await ligne(echue);
      expect(l.appelEtat).toBe("echue");
      expect(l.repriseMotif).toBe("appel_echu");
      expect(l.reprisePar).toBe("systeme");
      expect(l.repriseAt?.getTime()).toBe(limite.getTime());
      expect((await ligne(deLaCible)).appelEtat).toBe("attribuee");
    });
  });

  describe("contrôles qui ne changent pas", () => {
    it("motif de moins de 15 caractères : `motif_court`, rien d'écrit", async () => {
      const { siren, siret } = nouveauSiret();
      const a = await apporteur();
      const d = await demande({
        apporteurId: a,
        siren,
        siret,
        appelEtat: "option",
        appelJusquAt: DANS_2H(),
      });
      const r = await attribuer({ apporteurId: a, siret, demandeId: d, motif: "trop court" });
      expect(r).toMatchObject({ ok: false, code: "motif_court" });
      expect((await ligne(d)).appelEtat).toBe("option");
    });

    it("apporteur non éligible (contrat non signé) : `apporteur_non_eligible`", async () => {
      const { siren, siret } = nouveauSiret();
      const page = await apporteur();
      const cible = await apporteur({ statut: "dossier_en_cours" });
      const d = await demande({
        apporteurId: page,
        siren,
        siret,
        appelEtat: "option",
        appelJusquAt: DANS_2H(),
      });
      const r = await attribuer({ apporteurId: cible, siret, demandeId: d });
      expect(r).toMatchObject({ ok: false, code: "apporteur_non_eligible" });
      expect((await ligne(d)).appelEtat).toBe("option");
    });

    it("propre entreprise de l'apporteur (même SIREN) : confirmation exigée, jamais de commission", async () => {
      const { siren, siret } = nouveauSiret();
      const a = await apporteur({ siren });
      const d = await demande({
        apporteurId: a,
        siren,
        siret,
        appelEtat: "option",
        appelJusquAt: DANS_2H(),
      });
      const sans = await attribuer({ apporteurId: a, siret, demandeId: d });
      expect(sans).toMatchObject({ ok: false, code: "confirmation_meme_entreprise" });
      expect((await ligne(d)).appelEtat).toBe("option");
      expect(mises).toHaveLength(0);
      const avec = await attribuer({
        apporteurId: a,
        siret,
        demandeId: d,
        confirmeMemeEntreprise: true,
      });
      expect(avec).toMatchObject({ ok: true, appel: { etat: "attribuee" } });
      const trace = await prisma.activityLog.findFirstOrThrow({
        where: { adminUserId: ADMIN, action: "presentation.affectation_forcee" },
        orderBy: { createdAt: "desc" },
      });
      expect(trace.changes).toMatchObject({ confirmation: "confirmation_meme_entreprise" });
      expect(await prisma.apporteurAffectationForcee.count({ where: { siren } })).toBe(1);
    });

    it("SIRET d'un AUTRE SIREN que la demande : `siret_different` ; demande sans SIREN : permis", async () => {
      const { siren, siret } = nouveauSiret();
      const autre = nouveauSiret();
      const a = await apporteur();
      const d = await demande({
        apporteurId: a,
        siren,
        siret,
        appelEtat: "option",
        appelJusquAt: DANS_2H(),
      });
      const r = await attribuer({ apporteurId: a, siret: autre.siret, demandeId: d });
      expect(r).toMatchObject({ ok: false, code: "siret_different" });
      expect((await ligne(d)).appelEtat).toBe("option");
      expect(await presentations(autre.siren)).toHaveLength(0);
      // Demande sans SIREN ni SIRET : aucun écart à reprocher.
      const sansSiren = await demande({ apporteurId: a, siren: null, siret: null });
      const r2 = await attribuer({ apporteurId: a, siret: autre.siret, demandeId: sansSiren });
      expect(r2).toMatchObject({ ok: true, appel: { demandeId: sansSiren } });
      expect(await presentations(autre.siren)).toHaveLength(1);
    });

    it("garde_v3 : inchangé (aucun état d'appel, annonce d'attribution de toujours, aucune info Telegram)", async () => {
      const { siren, siret } = nouveauSiret();
      const a = await apporteur();
      const d = await demande({
        apporteurId: a,
        siren,
        siret,
        regime: "garde_v3",
        gardeJusquAt: DANS_2H(),
      });
      const r = await attribuer({ apporteurId: a, siret, demandeId: d });
      expect(r).toMatchObject({ ok: true });
      expect((r as { appel?: unknown }).appel).toBeUndefined();
      const l = await ligne(d);
      expect(l.appelEtat).toBeNull();
      expect(l.repriseAt).toBeNull();
      expect(l.presentationId).not.toBeNull();
      expect(emailsAttribuee()).toHaveLength(0);
      expect(alertes).toHaveLength(0);
      // L'annonce d'attribution de toujours est bien celle qui part.
      expect(mises.filter((m) => m.template === "apporteur-attribution-confirmee")).toHaveLength(1);
    });
  });

  describe("SIRET saisi différent de celui de la demande (même SIREN)", () => {
    it("réservation d'un AUTRE sur la demande de référence : refus `deja_suivie`", async () => {
      const { siren, siret } = nouveauSiret();
      const saisi = autreEtablissement(siren);
      const page = await apporteur();
      const cible = await apporteur();
      const d = await demande({
        apporteurId: page,
        siren,
        siret,
        appelEtat: "contact",
        appelContactId: randomUUID(),
        appelJusquAt: DANS_2H(),
      });
      const r = await attribuer({ apporteurId: cible, siret: saisi, demandeId: d });
      expect(r).toMatchObject({ ok: false, code: "deja_suivie" });
      expect((await ligne(d)).appelEtat).toBe("contact");
      expect(await presentations(siren)).toHaveLength(0);
      expect(mises).toHaveLength(0);
    });

    it("option d'un AUTRE à l'heure sur la demande de référence : refus, puis après l'heure l'avertissement d'établissement", async () => {
      const { siren, siret } = nouveauSiret();
      const saisi = autreEtablissement(siren);
      const page = await apporteur({ prenom: "Marion" });
      const cible = await apporteur({ prenom: "Cible" });
      const d = await demande({
        apporteurId: page,
        siren,
        siret,
        appelEtat: "option",
        appelJusquAt: DANS_2H(),
      });
      const refus = await attribuer({ apporteurId: cible, siret: saisi, demandeId: d });
      expect(refus).toMatchObject({ ok: false, code: "option_autre_en_cours" });
      expect((await ligne(d)).appelEtat).toBe("option");
      expect(await presentations(siren)).toHaveLength(0);
      await prisma.teamMemberDemande.update({
        where: { id: d },
        data: { appelJusquAt: IL_Y_A_1H() },
      });
      const apres = await attribuer({ apporteurId: cible, siret: saisi, demandeId: d });
      expect(apres).toMatchObject({ ok: true, appel: { demandeId: d, etat: "forcee" } });
      const texte = (apres as { avertissement?: string }).avertissement ?? "";
      expect(texte).toContain("même entreprise");
      expect(texte).not.toContain("Marion");
      expect((await ligne(d)).appelEtat).toBe("forcee");
    });
  });

  describe("demande `garde_v3` : les options `appel_v4` du périmètre restent contrôlées", () => {
    it("option d'un AUTRE à l'heure : refus ; après l'heure l'option est close, la demande garde ne change pas", async () => {
      const { siren, siret } = nouveauSiret();
      const a = await apporteur({ prenom: "Lucie" });
      const cible = await apporteur({ prenom: "Cible" });
      const option = await demande({
        apporteurId: a,
        siren,
        siret,
        appelEtat: "option",
        appelJusquAt: DANS_2H(),
      });
      const garde = await demande({
        apporteurId: cible,
        siren,
        siret,
        regime: "garde_v3",
        gardeJusquAt: DANS_2H(),
      });
      const refus = await attribuer({ apporteurId: cible, siret, demandeId: garde });
      expect(refus).toMatchObject({ ok: false, code: "option_autre_en_cours" });
      expect(await presentations(siren)).toHaveLength(0);
      expect((await ligne(option)).appelEtat).toBe("option");
      await prisma.teamMemberDemande.update({
        where: { id: option },
        data: { appelJusquAt: IL_Y_A_1H() },
      });
      const apres = await attribuer({ apporteurId: cible, siret, demandeId: garde });
      expect(apres).toMatchObject({ ok: true });
      expect((apres as { appel?: unknown }).appel).toBeUndefined();
      expect(["forcee", "echue"]).toContain((await ligne(option)).appelEtat);
      const g = await ligne(garde);
      expect(g.appelEtat).toBeNull();
      expect(g.repriseAt).toBeNull();
      // La demande garde est liée à la présentation, l'annonce d'avant part, aucun e-mail d'appel.
      expect(g.presentationId).not.toBeNull();
      expect(mises.filter((m) => m.template === "apporteur-attribution-confirmee")).toHaveLength(1);
      expect(emailsAttribuee()).toHaveLength(0);
    });

    it("réservation d'un AUTRE sur l'établissement : refus `deja_suivie`", async () => {
      const { siren, siret } = nouveauSiret();
      const a = await apporteur();
      const cible = await apporteur();
      await demande({
        apporteurId: a,
        siren,
        siret,
        appelEtat: "contact",
        appelContactId: randomUUID(),
        appelJusquAt: DANS_2H(),
      });
      const garde = await demande({
        apporteurId: cible,
        siren,
        siret,
        regime: "garde_v3",
        gardeJusquAt: DANS_2H(),
      });
      const r = await attribuer({ apporteurId: cible, siret, demandeId: garde });
      expect(r).toMatchObject({ ok: false, code: "deja_suivie" });
      expect(await presentations(siren)).toHaveLength(0);
    });
  });

  describe("journal d'activité en échec", () => {
    it("aucune attribution, rien d'envoyé : la transaction entière est annulée", async () => {
      const { siren, siret } = nouveauSiret();
      const a = await apporteur({ prenom: "Lucie" });
      const d = await demande({
        apporteurId: a,
        siren,
        siret,
        appelEtat: "option",
        appelJusquAt: DANS_2H(),
      });
      await prisma.$executeRawUnsafe(`
        CREATE OR REPLACE FUNCTION essai_journal_refuse() RETURNS trigger AS $$
        BEGIN
          IF NEW.action = 'presentation.affectation_forcee' THEN
            RAISE EXCEPTION 'panne simulée du journal';
          END IF;
          RETURN NEW;
        END $$ LANGUAGE plpgsql`);
      await prisma.$executeRawUnsafe(
        `CREATE TRIGGER essai_journal_refuse BEFORE INSERT ON activity_logs FOR EACH ROW EXECUTE FUNCTION essai_journal_refuse()`,
      );
      try {
        await expect(attribuer({ apporteurId: a, siret, demandeId: d })).rejects.toBeDefined();
      } finally {
        await prisma.$executeRawUnsafe(
          `DROP TRIGGER IF EXISTS essai_journal_refuse ON activity_logs`,
        );
        await prisma.$executeRawUnsafe(`DROP FUNCTION IF EXISTS essai_journal_refuse()`);
      }
      expect(await presentations(siren)).toHaveLength(0);
      const l = await ligne(d);
      expect(l.appelEtat).toBe("option");
      expect(l.presentationId).toBeNull();
      expect(mises).toHaveLength(0);
      expect(alertes).toHaveLength(0);
    });
  });

  describe("courses et double clic", () => {
    it("double clic : une seule présentation, une seule affectation, UN e-mail, UNE info", async () => {
      const { siren, siret } = nouveauSiret();
      const a = await apporteur();
      const d = await demande({
        apporteurId: a,
        siren,
        siret,
        appelEtat: "option",
        appelJusquAt: DANS_2H(),
      });
      const resultats = await Promise.all([
        attribuer({ apporteurId: a, siret, demandeId: d }),
        attribuer({ apporteurId: a, siret, demandeId: d }),
        attribuer({ apporteurId: a, siret, demandeId: d }),
      ]);
      expect(resultats.filter((r) => r.ok && !("dejaFait" in r && r.dejaFait))).toHaveLength(1);
      for (const r of resultats) if (!r.ok) expect(r.message.length).toBeGreaterThan(0);
      expect(await presentations(siren)).toHaveLength(1);
      expect(await prisma.apporteurAffectationForcee.count({ where: { siren } })).toBe(1);
      expect(emailsAttribuee()).toHaveLength(1);
      expect(alertes).toHaveLength(1);
      expect((await ligne(d)).appelEtat).toBe("attribuee");
    });

    /** Ce que fait une prise : mêmes verrous (SIREN, puis demande), écriture conditionnelle. */
    async function prise(id: string, apporteurId: string, siren: string): Promise<number> {
      return ser.avecRelanceSerialisation(() =>
        prisma.$transaction(async (tx) => {
          await o.verrouillerDemande(tx, { siren, demandeId: id, avecDemande: true });
          const n = await tx.teamMemberDemande.updateMany({
            where: { id, regime: "appel_v4", apporteurId, appelEtat: null, repriseAt: null },
            data: { appelEtat: "option", appelJusquAt: DANS_2H(), appelPrisAt: new Date() },
          });
          return n.count;
        }, ser.OPTIONS_SERIALIZABLE),
      );
    }

    /** Ce que fait un contact noté : option ou essai à l'heure, sans reprise. */
    async function contact(id: string, apporteurId: string, siren: string): Promise<number> {
      return ser.avecRelanceSerialisation(() =>
        prisma.$transaction(async (tx) => {
          await o.verrouillerDemande(tx, { siren, demandeId: id, avecDemande: true });
          const n = await tx.teamMemberDemande.updateMany({
            where: {
              id,
              regime: "appel_v4",
              apporteurId,
              repriseAt: null,
              appelContactId: null,
              appelEtat: { in: ["option", "essai"] },
              appelJusquAt: { gt: new Date() },
            },
            data: { appelEtat: "contact", appelContactId: randomUUID() },
          });
          return n.count;
        }, ser.OPTIONS_SERIALIZABLE),
      );
    }

    it("course attribution / prise : un seul gagnant, jamais les deux", async () => {
      for (let i = 0; i < 6; i++) {
        const { siren, siret } = nouveauSiret();
        const page = await apporteur();
        const cible = await apporteur();
        const d = await demande({ apporteurId: page, siren, siret });
        const [r, n] = await Promise.all([
          attribuer({ apporteurId: cible, siret, demandeId: d }),
          prise(d, page, siren),
        ]);
        const l = await ligne(d);
        if (r.ok) {
          // L'attribution a gagné (avant la prise ; après elle, l'option de l'autre la refuse).
          expect(l.appelEtat).toBe("forcee");
          expect(n).toBe(0);
          expect(await presentations(siren)).toHaveLength(1);
        } else {
          expect(r).toMatchObject({ code: "option_autre_en_cours" });
          expect(l.appelEtat).toBe("option");
          expect(n).toBe(1);
          expect(await presentations(siren)).toHaveLength(0);
        }
      }
    });

    it("course attribution / contact : l'attribution est toujours refusée, le contact passe seul", async () => {
      for (let i = 0; i < 6; i++) {
        const { siren, siret } = nouveauSiret();
        const page = await apporteur();
        const cible = await apporteur();
        const d = await demande({
          apporteurId: page,
          siren,
          siret,
          appelEtat: "option",
          appelJusquAt: DANS_2H(),
        });
        const [r, n] = await Promise.all([
          attribuer({ apporteurId: cible, siret, demandeId: d }),
          contact(d, page, siren),
        ]);
        const l = await ligne(d);
        // Avant le contact : l'option de l'autre court (refus) ; après : il a parlé à l'entreprise (refus).
        expect(r.ok).toBe(false);
        expect(["option_autre_en_cours", "deja_suivie"]).toContain((r as { code?: string }).code);
        expect(l.appelEtat).toBe("contact");
        expect(n).toBe(1);
        expect(await presentations(siren)).toHaveLength(0);
        expect(emailsAttribuee()).toHaveLength(0);
      }
    });
  });

  describe("verrous et écritures conditionnelles", () => {
    /** Tient un verrou advisory de transaction jusqu'à `liberer()`. */
    async function tenir(cle: string) {
      let liberer: () => void = () => undefined;
      const attente = new Promise<void>((r) => (liberer = r));
      let pose: () => void = () => undefined;
      const prise = new Promise<void>((r) => (pose = r));
      const tx = prisma.$transaction(
        async (t) => {
          await t.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${cle}))`;
          pose();
          await attente;
        },
        { timeout: 30_000 },
      );
      await prise;
      return { liberer, fini: tx };
    }
    const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));

    it("l'attribution attend le verrou de la DEMANDE, puis passe", async () => {
      const { siren, siret } = nouveauSiret();
      const a = await apporteur();
      const d = await demande({
        apporteurId: a,
        siren,
        siret,
        appelEtat: "option",
        appelJusquAt: DANS_2H(),
      });
      const verrou = await tenir(o.cleVerrouDemande(d));
      let fini = false;
      const p = attribuer({ apporteurId: a, siret, demandeId: d }).then((r) => {
        fini = true;
        return r;
      });
      await pause(500);
      expect(fini).toBe(false);
      verrou.liberer();
      await verrou.fini;
      expect(await p).toMatchObject({ ok: true });
    });

    it("l'attribution attend le verrou du SIREN de l'entreprise ET celui de la fiche du collaborateur", async () => {
      const { siren, siret } = nouveauSiret();
      const autreSiren = nouveauSiret().siren;
      for (const cle of [o.cleVerrouSiren(siren), o.cleVerrouSiren(autreSiren)]) {
        const a = await apporteur({ siren: autreSiren });
        const d = await demande({
          apporteurId: a,
          siren,
          siret,
          appelEtat: "option",
          appelJusquAt: DANS_2H(),
        });
        const verrou = await tenir(cle);
        let fini = false;
        const p = attribuer({
          apporteurId: a,
          siret,
          demandeId: d,
          confirmeMemeEntreprise: true,
        }).then((r) => {
          fini = true;
          return r;
        });
        await pause(500);
        expect(fini).toBe(false);
        verrou.liberer();
        await verrou.fini;
        expect(await p).toMatchObject({ ok: true });
        // La suivante part d'une entreprise libre.
        await prisma.presentationEntreprise.deleteMany({ where: { siren } });
        await prisma.teamMemberDemande.update({ where: { id: d }, data: { appelEtat: "echue" } });
      }
    });

    it("écriture conditionnelle perdue : la transaction entière est annulée", async () => {
      const { siren, siret } = nouveauSiret();
      const a = await apporteur();
      const d = await demande({
        apporteurId: a,
        siren,
        siret,
        appelEtat: "option",
        appelJusquAt: DANS_2H(),
      });
      const ap = await import("@/features/apporteurs-reseau/attribution-appel");
      const lue = await prisma.teamMemberDemande.findUniqueOrThrow({
        where: { id: d },
        select: {
          id: true,
          memberId: true,
          apporteurId: true,
          presentationId: true,
          regime: true,
          siren: true,
          siret: true,
          appelEtat: true,
          appelJusquAt: true,
          appelContactId: true,
          repriseAt: true,
        },
      });
      // L'état change entre la lecture et l'écriture (rien d'autre ne bouge) : la ligne lue est périmée.
      await prisma.teamMemberDemande.update({ where: { id: d }, data: { appelEtat: "essai" } });
      await expect(
        prisma.$transaction(async (tx) => {
          await tx.priseEnChargeSociete.create({
            data: {
              siren,
              siret,
              enregistreeAt: new Date(),
              reserveeJusquAt: DANS_2H(),
              parId: "systeme",
            },
          });
          return ap.ecrireAppel(tx, {
            controle: {
              ok: true,
              reference: lue,
              optionTrouvee: false,
              options: [],
              prises: [],
            },
            apporteurId: a,
            presentationId: randomUUID(),
            parId: ADMIN,
            maintenant: new Date(),
          });
        }),
      ).rejects.toBeInstanceOf(ap.EcritureAppelPerdue);
      expect((await ligne(d)).appelEtat).toBe("essai");
      // Rien de ce qui précédait dans la transaction n'a été gardé.
      expect(await prisma.priseEnChargeSociete.count({ where: { siren } })).toBe(0);
    });
  });

  describe("relance des conflits", () => {
    it("un interblocage 40P01 sous P2010 est relancé, puis réussit", async () => {
      let essais = 0;
      const r = await ser.avecRelanceSerialisation(async () => {
        essais += 1;
        if (essais < 3)
          throw Object.assign(new Error("deadlock"), { code: "P2010", meta: { code: "40P01" } });
        return "ok";
      });
      expect(r).toBe("ok");
      expect(essais).toBe(3);
    });
  });

  describe("proposition et priorités d'un AUTRE apporteur", () => {
    it("PROPOSITION faite à un autre (offre pas encore prise) : refus jusqu'à son heure limite, sans nommer personne", async () => {
      const { siren, siret } = nouveauSiret();
      const page = await apporteur({ prenom: "Marion" });
      const cible = await apporteur();
      const d = await demande({
        apporteurId: page,
        siren,
        siret,
        gardeJusquAt: DANS_2H(),
        promesseClientAt: DANS_2H(),
      });
      // Depuis la demande, et sans demande liée (l'offre du périmètre est cherchée).
      for (const e of [
        { demandeId: d },
        { personneNom: "Camille Essai", personneEmail: "c@societe-demo.test" },
      ]) {
        const r = await attribuer({ apporteurId: cible, siret, ...e });
        expect(r).toMatchObject({ ok: false, code: "option_autre_en_cours" });
        expect((r as { message: string }).message).toMatch(RE_REFUS_OPTION);
        expect((r as { message: string }).message).not.toContain("Marion");
      }
      expect((await ligne(d)).repriseAt).toBeNull();
      expect(await presentations(siren)).toHaveLength(0);
      // Le titulaire de la proposition lui-même : pas de refus pour cette raison.
      expect(await attribuer({ apporteurId: page, siret, demandeId: d })).toMatchObject({
        ok: true,
      });
    });

    it("le refus n'empêche pas un autre apporteur de DÉCLARER : sa déclaration clôt la proposition", async () => {
      const { siren, siret } = nouveauSiret();
      const page = await apporteur();
      const declarant = await apporteur();
      const d = await demande({
        apporteurId: page,
        siren,
        siret,
        gardeJusquAt: DANS_2H(),
        promesseClientAt: DANS_2H(),
      });
      expect(await attribuer({ apporteurId: declarant, siret, demandeId: d })).toMatchObject({
        ok: false,
        code: "option_autre_en_cours",
      });
      const p = await import("@/features/apporteurs-reseau/presentations");
      const r = await p.creerPresentation({
        apporteurId: declarant,
        siret,
        denomination: "Atelier Démo",
        personneNom: "Camille Essai",
        personneEmail: "c@societe-demo.test",
      } as never);
      expect(r.ok).toBe(true);
      const l = await ligne(d);
      expect(l.appelEtat).toBe("close_autre");
      expect(l.repriseMotif).toBe("autre_declaration");
    });

    it("priorité de 30 jours d'un autre (réservation terminée, repos) : refus", async () => {
      const { siren, siret } = nouveauSiret();
      const autre = await apporteur();
      const cible = await apporteur();
      const pr = await prisma.presentationEntreprise.create({
        data: {
          apporteurId: autre,
          siren,
          statut: "terminee",
          denomination: "Atelier Démo",
          personneNom: "x",
          personneEmail: "x",
          recueAt: new Date(Date.now() - 70 * 86_400_000),
        },
        select: { id: true },
      });
      await prisma.presentationEtablissement.create({
        data: { presentationId: pr.id, siret, entreprise: false },
      });
      await prisma.presentationReservation.create({
        data: {
          presentationId: pr.id,
          regle: "rendez_vous",
          reserveeJusquAt: new Date(Date.now() - 10 * 86_400_000),
          echueAt: new Date(Date.now() - 10 * 86_400_000),
        },
      });
      const d = await demande({ apporteurId: null, siren, siret });
      const r = await attribuer({ apporteurId: cible, siret, demandeId: d });
      expect(r).toMatchObject({ ok: false });
      expect((await ligne(d)).appelEtat).toBeNull();
      expect((await presentations(siren)).filter((x) => x.apporteurId === cible)).toHaveLength(0);
    });

    it("priorité de 15 jours d'un autre (premier rang de file d'attente informé) : refus", async () => {
      const { siren, siret } = nouveauSiret();
      const autre = await apporteur();
      const cible = await apporteur();
      await prisma.declarationEnAttente.create({
        data: {
          presentationId: randomUUID(),
          apporteurId: autre,
          siren,
          siret,
          cleFile: siret,
          recueAt: new Date(Date.now() - 20 * 86_400_000),
          statut: "informee",
          informeeAt: new Date(Date.now() - 86_400_000),
          fenetreFinAt: new Date(Date.now() + 14 * 86_400_000),
        },
      });
      const d = await demande({ apporteurId: null, siren, siret });
      const r = await attribuer({ apporteurId: cible, siret, demandeId: d });
      expect(r).toMatchObject({ ok: false });
      expect((await presentations(siren)).filter((x) => x.apporteurId === cible)).toHaveLength(0);
    });
  });
});
