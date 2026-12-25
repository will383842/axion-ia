/**
 * MESSAGES DES GESTES D'APPEL (prise, essai, contact, échéance) contre un VRAI Postgres.
 *
 *     DATABASE_URL=postgresql://…/axion_test pnpm exec vitest run --config vitest.integration.config.ts tests/integration/apporteurs/appel-messages-gestes-postgres.spec.ts
 *
 * Sème ses propres lignes (adresses en `.test`) et les supprime. Sans `DATABASE_URL` d'une base jetable, il se SAUTE.
 * La file d'e-mails et l'alerte Telegram sont des doublures qui enregistrent leurs appels : aucun Redis, aucun envoi.
 * Les dates partent de l'heure réelle (jamais figées).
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
/** `ok` met en file, `refuse` répond « non enfilé », `leve` lève. */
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
    await new Promise((r) => setTimeout(r, 10));
    if (file.mode === "leve") throw new Error("file indisponible");
    if (file.mode === "refuse") return { enqueued: false };
    mises.push({ template, to, payload, jobId: options?.jobId });
    return { enqueued: true };
  },
}));

type Info = { cle: string; texte: string; silencieux: boolean | undefined; groupe: unknown };
const infos: Info[] = [];
const dejaParties = new Set<string>();
vi.mock("@/features/apporteurs-reseau/alerte-telegram", () => ({
  alerterUrgent: async (e: {
    cle: string;
    texte: string | (() => string | Promise<string>);
    silencieux?: boolean;
    groupe?: unknown;
  }) => {
    // Même contrat que la vraie : une clé déjà partie ne repart pas.
    if (dejaParties.has(e.cle)) return "deja_envoye";
    dejaParties.add(e.cle);
    const texte = typeof e.texte === "function" ? await e.texte() : e.texte;
    infos.push({ cle: e.cle, texte, silencieux: e.silencieux, groupe: e.groupe });
    return "envoye";
  },
}));

describe.skipIf(!jetable)("messages des gestes d'appel sur Postgres réel", () => {
  let prisma: typeof import("@/lib/prisma").prisma;
  let g: typeof import("@/server/equipe/demandes/appel-gestes");
  let ech: typeof import("@/server/equipe/demandes/echeance-appel");
  let em: typeof import("@/server/equipe/demandes/emetteurs-appel");
  let sw: typeof import("@/server/equipe/interrupteurs");

  const TAG = "test-appel-messages";
  const CLE = "equipe.appel_reception";
  const CLIENT_EMAIL = "client-secret@societe-demo.test";
  const PERSONNE = "Camille Secrète";
  const NOTE = "note libre confidentielle 0611223344";
  const ids = {
    demandes: [] as string[],
    apporteurs: [] as string[],
    submissions: [] as string[],
    membres: [] as string[],
  };
  let sirenSuivant = 810_000_000;
  const nouveauSiren = () => String(sirenSuivant++);
  const MIN = 60_000;
  const H = 3_600_000;

  // La réception n'est « en service » que si `equipe.garde_demandes` ET `equipe.appel_reception` sont allumés
  // (`reception-en-service.ts`) : le premier reste allumé, le test pilote le second.
  const CLE_GARDE = "equipe.garde_demandes";
  async function interrupteur(actif: boolean) {
    const value = { actif, depuis: actif ? new Date().toISOString() : null };
    await prisma.siteSetting.upsert({
      where: { key: CLE },
      create: { key: CLE, value },
      update: { value },
    });
    const allume = { actif: true, depuis: new Date().toISOString() };
    await prisma.siteSetting.upsert({
      where: { key: CLE_GARDE },
      create: { key: CLE_GARDE, value: allume },
      update: { value: allume },
    });
    sw.viderCacheInterrupteursEquipe();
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
        siren: "552100554",
      },
    });
    return id;
  }

  async function demande(o: {
    apporteurId: string;
    siret?: boolean;
    garde?: Date | null;
    etat?: string | null;
    prisAt?: Date | null;
    jusqu?: Date | null;
    prolongations?: number | null;
    siren?: string | null;
  }) {
    const submissionId = randomUUID();
    ids.submissions.push(submissionId);
    await prisma.submission.create({
      data: {
        id: submissionId,
        type: "contact",
        companyName: "Atelier Démo",
        contactName: PERSONNE,
        contactEmail: CLIENT_EMAIL,
        contactPhone: "0600000000",
        details: { message: "besoin libre" },
      },
    });
    const id = randomUUID();
    const memberId = randomUUID();
    ids.demandes.push(id);
    ids.membres.push(memberId);
    const siren = o.siren === undefined ? nouveauSiren() : o.siren;
    const maintenant = Date.now();
    await prisma.teamMemberDemande.create({
      data: {
        id,
        submissionId,
        memberId,
        apporteurId: o.apporteurId,
        informe: TAG,
        regime: "appel_v4",
        siren,
        siret: o.siret && siren ? `${siren}00011` : null,
        gardeJusquAt: o.garde === undefined ? new Date(maintenant + 2 * H) : o.garde,
        promesseClientAt: new Date(maintenant + 3 * H),
        appelEtat: o.etat ?? null,
        appelPrisAt: o.prisAt ?? null,
        appelJusquAt: o.jusqu ?? null,
        appelProlongations: o.prolongations ?? null,
      },
    });
    return id;
  }

  /** Une demande déjà prise, avec une option qui court encore. */
  async function option(apporteurId: string, o: { siret?: boolean; siren?: string | null } = {}) {
    const maintenant = Date.now();
    const jusqu = new Date(maintenant + 2 * H);
    return demande({
      apporteurId,
      ...(o.siret !== undefined ? { siret: o.siret } : {}),
      ...(o.siren !== undefined ? { siren: o.siren } : {}),
      garde: jusqu,
      etat: "option",
      prisAt: new Date(maintenant - 30 * MIN),
      jusqu,
      prolongations: 0,
    });
  }

  const moteur = () => g.creerGestesAppel(() => new Date());
  const lire = (id: string) => prisma.teamMemberDemande.findUniqueOrThrow({ where: { id } });
  const mailsDe = (template: string) => mises.filter((m) => m.template === template);
  const essai = (id: string, apporteurId: string, vues: 0 | 1 | 2 = 0) => ({
    demandeId: id,
    apporteurId,
    cleEnvoi: randomUUID(),
    prolongationsVues: vues,
    moyen: "telephone" as const,
    faitAt: new Date(Date.now() - 5 * MIN),
  });
  const contact = (id: string, apporteurId: string) => ({
    demandeId: id,
    apporteurId,
    cleEnvoi: randomUUID(),
    moyen: "visio" as const,
    faitAt: new Date(Date.now() - 10 * MIN),
    personneJointe: PERSONNE,
    suite: "rdv" as const,
    motifSansSuite: null,
    suiteAt: new Date(Date.now() + 48 * H),
    note: NOTE,
    certifie: true as const,
  });
  const tout = () => JSON.stringify({ mises, infos });

  // Expressions DISTINCTES du code testé : le texte attendu est reconstruit ici, à partir de l'heure réelle.
  const parties = (d: Date) =>
    Object.fromEntries(
      new Intl.DateTimeFormat("fr-FR", {
        timeZone: "Europe/Paris",
        day: "2-digit",
        month: "2-digit",
        hour: "numeric",
        minute: "2-digit",
        hourCycle: "h23",
      })
        .formatToParts(d)
        .map((p) => [p.type, p.value]),
    ) as Record<string, string>;
  const heure = (d: Date) => {
    const p = parties(d);
    return `${Number(p["hour"])} h${p["minute"] === "00" ? "" : ` ${p["minute"]}`}`;
  };
  const jourIso = (d: Date) => d.toLocaleDateString("sv-SE", { timeZone: "Europe/Paris" });
  const limiteTexte = (limite: Date, maintenant: Date) =>
    jourIso(limite) === jourIso(maintenant)
      ? heure(limite)
      : jourIso(limite) === jourIso(new Date(maintenant.getTime() + 24 * H))
        ? `demain ${heure(limite)}`
        : null;
  const lien = (id: string) => new RegExp(`https?://\\S+/collaborateurs/demandes/${id}$`);

  beforeAll(async () => {
    process.env["PII_ENCRYPTION_KEY"] ??= "a".repeat(64);
    ({ prisma } = await import("@/lib/prisma"));
    g = await import("@/server/equipe/demandes/appel-gestes");
    ech = await import("@/server/equipe/demandes/echeance-appel");
    em = await import("@/server/equipe/demandes/emetteurs-appel");
    sw = await import("@/server/equipe/interrupteurs");
  });

  beforeEach(async () => {
    mises.length = 0;
    infos.length = 0;
    dejaParties.clear();
    file.mode = "ok";
    await interrupteur(true);
  });

  afterAll(async () => {
    if (!prisma) return;
    await prisma.teamMemberDemandeAppel.deleteMany({ where: { demandeId: { in: ids.demandes } } });
    const ps = await prisma.presentationEntreprise.findMany({
      where: { apporteurId: { in: ids.apporteurs } },
      select: { id: true },
    });
    const pids = ps.map((p) => p.id);
    await prisma.presentationReservation.deleteMany({ where: { presentationId: { in: pids } } });
    await prisma.presentationEtablissement.deleteMany({ where: { presentationId: { in: pids } } });
    await prisma.presentationEntreprise.deleteMany({ where: { id: { in: pids } } });
    await prisma.teamMemberEvent.deleteMany({ where: { memberId: { in: ids.membres } } });
    // Sans fiche en base, la trace d'un e-mail non parti est gardée sans rattachement : on la retrouve par la demande.
    for (const id of ids.demandes)
      await prisma.teamMemberEvent.deleteMany({
        where: { memberId: null, details: { path: ["demandeId"], equals: id } },
      });
    await prisma.teamMemberDemande.deleteMany({ where: { id: { in: ids.demandes } } });
    await prisma.submission.deleteMany({ where: { id: { in: ids.submissions } } });
    await prisma.apporteurReseauRetrait.deleteMany({
      where: { apporteurId: { in: ids.apporteurs } },
    });
    await prisma.apporteurReseau.deleteMany({ where: { id: { in: ids.apporteurs } } });
    await prisma.siteSetting.deleteMany({ where: { key: { in: [CLE, CLE_GARDE] } } });
    await prisma.$disconnect();
  });

  // ─────────────── PRISE ───────────────

  describe("prise", () => {
    it("e-mail des coordonnées + information interne sans son, aux textes exacts ; un 2e clic n'envoie rien", async () => {
      const a = await apporteur();
      const id = await demande({ apporteurId: a });
      const avant = new Date();
      expect(await moteur().prendre({ demandeId: id, apporteurId: a })).toEqual({
        ok: true,
        fait: "pris",
        deja: false,
      });
      const l = await lire(id);
      expect(mailsDe("demande-appel-coordonnees")).toHaveLength(1);
      expect(mailsDe("demande-appel-coordonnees")[0]!.jobId).toBe(
        `demande-appel-coordonnees-${id}`,
      );
      expect(infos).toHaveLength(1);
      const i = infos[0]!;
      expect(i.cle).toBe(`appel-info-prise-${id}`);
      expect(i.silencieux).toBe(true);
      const limite = limiteTexte(l.appelJusquAt!, avant);
      if (limite) {
        expect(i.texte).toMatch(
          new RegExp(
            `^✋ Dominique prend la demande de Atelier Démo\\. Appel possible jusqu'à ${limite}\\. Rien à faire\\. https?://\\S+/collaborateurs/demandes/${id}$`,
          ),
        );
      }
      expect(i.texte).toMatch(lien(id));
      // Second clic : « déjà », rien de plus.
      expect(await moteur().prendre({ demandeId: id, apporteurId: a })).toEqual({
        ok: true,
        fait: "pris",
        deja: true,
      });
      expect(mises).toHaveLength(1);
      expect(infos).toHaveLength(1);
      expect(tout()).not.toContain(CLIENT_EMAIL);
    });

    it("deux clics SIMULTANÉS (deux onglets) : un seul e-mail, une seule information", async () => {
      const a = await apporteur();
      const id = await demande({ apporteurId: a });
      const r = await Promise.all([
        moteur().prendre({ demandeId: id, apporteurId: a }),
        moteur().prendre({ demandeId: id, apporteurId: a }),
      ]);
      expect(r.every((x) => x.ok)).toBe(true);
      expect(mailsDe("demande-appel-coordonnees")).toHaveLength(1);
      expect(infos).toHaveLength(1);
    });

    it("file d'e-mails REFUSÉE : la prise reste réussie, l'échec est tracé et signalé à l'équipe, l'information interne part quand même", async () => {
      const a = await apporteur();
      const id = await demande({ apporteurId: a });
      file.mode = "refuse";
      expect((await moteur().prendre({ demandeId: id, apporteurId: a })).ok).toBe(true);
      expect((await lire(id)).appelEtat).toBe("option");
      expect(mises).toHaveLength(0);
      // Deux messages internes, et deux seulement : l'e-mail non parti, puis l'information de prise.
      expect(infos.map((i) => i.cle)).toEqual([
        `appel-email-non-parti-${id}-demande-appel-coordonnees`,
        `appel-info-prise-${id}`,
      ]);
      expect(infos.every((i) => i.silencieux === true)).toBe(true);
      expect(infos[0]!.texte).toContain("n'est pas parti");
      expect(infos[0]!.texte).toMatch(lien(id));
      expect(tout()).not.toContain(CLIENT_EMAIL);
      const echecs = await prisma.teamMemberEvent.findMany({
        where: {
          action: "demande.email_non_parti",
          details: { path: ["demandeId"], equals: id },
        },
        select: { details: true },
      });
      expect(echecs.map((e) => e.details)).toEqual([
        { demandeId: id, gabarit: "demande-appel-coordonnees", resultat: "indisponible" },
      ]);
    });

    it("prise REFUSÉE (trop tard) : aucun envoi", async () => {
      const a = await apporteur();
      const id = await demande({ apporteurId: a, garde: new Date(Date.now() - MIN) });
      expect(await moteur().prendre({ demandeId: id, apporteurId: a })).toEqual({
        ok: false,
        code: "trop_tard",
      });
      expect(mises).toHaveLength(0);
      expect(infos).toHaveLength(0);
    });
  });

  // ─────────────── ESSAI ───────────────

  describe("essai", () => {
    it("rappel à l'apporteur, AUCUN message au client, information « essai 1 sur 2 » puis « essai 2 sur 2 »", async () => {
      const a = await apporteur();
      const id = await option(a);
      const avant = new Date();
      expect((await moteur().noterEssai(essai(id, a, 0))).ok).toBe(true);
      const l1 = await lire(id);
      expect(l1.c2DemandeAt).toBeNull();
      expect(l1.c2EnvoyeAt).toBeNull();
      expect(mailsDe("demande-appel-rappeler").map((m) => m.jobId)).toEqual([
        `demande-appel-rappeler-${id}-1`,
      ]);
      expect(mailsDe("demande-appel-client-essai")).toHaveLength(0);
      expect(infos[0]!.cle).toBe(`appel-info-essai-${id}-1`);
      expect(infos[0]!.silencieux).toBe(true);
      const limite = limiteTexte(l1.appelJusquAt!, avant);
      if (limite) {
        expect(infos[0]!.texte).toMatch(
          new RegExp(
            `^📞 Dominique a essayé d'appeler Atelier Démo sans réponse \\(essai 1 sur 2\\)\\. Demande gardée jusqu'à ${limite}\\. Rien à faire\\. https?://\\S+/collaborateurs/demandes/${id}$`,
          ),
        );
      }
      // 2e essai : l'heure limite de départ est passée (le 2e essai se compte après elle).
      await prisma.teamMemberDemande.update({
        where: { id },
        data: { gardeJusquAt: new Date(Date.now() - 20 * MIN) },
      });
      expect((await moteur().noterEssai(essai(id, a, 1))).ok).toBe(true);
      expect(mailsDe("demande-appel-rappeler").map((m) => m.jobId)).toEqual([
        `demande-appel-rappeler-${id}-1`,
        `demande-appel-rappeler-${id}-2`,
      ]);
      expect(mailsDe("demande-appel-client-essai")).toHaveLength(0);
      // Le bouton « demander le message » envoie, une seule fois.
      expect(await moteur().demanderMessage({ demandeId: id, apporteurId: a })).toMatchObject({
        ok: true,
        fait: "message",
      });
      const client = mailsDe("demande-appel-client-essai");
      expect(client).toHaveLength(1);
      expect(client[0]!.jobId).toBe(`demande-appel-client-essai-${id}`);
      expect(client[0]!.to).toBe(CLIENT_EMAIL);
      expect(infos.map((i) => i.cle)).toEqual([
        `appel-info-essai-${id}-1`,
        `appel-info-essai-${id}-2`,
      ]);
      expect(infos[1]!.texte).toContain("(essai 2 sur 2)");
    });

    it("deux onglets : même essai envoyé deux fois en même temps, un seul passe, un seul e-mail de chaque", async () => {
      const a = await apporteur();
      const id = await option(a);
      const r = await Promise.all([
        moteur().noterEssai(essai(id, a, 0)),
        moteur().noterEssai(essai(id, a, 0)),
      ]);
      expect(r.filter((x) => x.ok)).toHaveLength(1);
      expect(mailsDe("demande-appel-rappeler")).toHaveLength(1);
      expect(mailsDe("demande-appel-client-essai")).toHaveLength(0);
      expect(infos).toHaveLength(1);
    });

    it("même clé d'envoi rejouée : aucun message de plus", async () => {
      const a = await apporteur();
      const id = await option(a);
      const e = essai(id, a, 0);
      expect((await moteur().noterEssai(e)).ok).toBe(true);
      expect(await moteur().noterEssai(e)).toEqual({ ok: true, fait: "essai", deja: true });
      expect(mailsDe("demande-appel-rappeler")).toHaveLength(1);
      expect(mailsDe("demande-appel-client-essai")).toHaveLength(0);
      expect(infos).toHaveLength(1);
    });

    it("écran périmé (conflit) : transaction annulée = aucun envoi, aucune réservation", async () => {
      const a = await apporteur();
      const id = await option(a);
      expect(await moteur().noterEssai(essai(id, a, 1))).toEqual({ ok: false, code: "conflit" });
      expect(mises).toHaveLength(0);
      expect(infos).toHaveLength(0);
      const l = await lire(id);
      expect(l.c2DemandeAt).toBeNull();
      expect(l.appelProlongations).toBe(0);
    });

    it("saisie interne de la Société : le journal est écrit, aucun message, aucune réservation", async () => {
      const a = await apporteur();
      const id = await option(a);
      const r = await moteur().noterEssai({ ...essai(id, a, 0), auteur: "societe" });
      expect(r.ok).toBe(true);
      expect(mises).toHaveLength(0);
      expect(infos).toHaveLength(0);
      expect((await lire(id)).c2DemandeAt).toBeNull();
    });

    it("file REFUSÉE pour le client (au clic) : c2_envoye_at reste vide, la réservation est levée, le geste réussit", async () => {
      const a = await apporteur();
      const id = await option(a);
      expect((await moteur().noterEssai(essai(id, a, 0))).ok).toBe(true);
      file.mode = "refuse";
      expect((await moteur().demanderMessage({ demandeId: id, apporteurId: a })).ok).toBe(true);
      const l = await lire(id);
      expect(l.appelEtat).toBe("essai");
      expect(l.c2EnvoyeAt).toBeNull();
      expect(l.c2DemandeAt).toBeNull();
      expect(mailsDe("demande-appel-client-essai")).toHaveLength(0);
    });

    it("file qui LÈVE (au clic) : le geste réussit quand même, c2_envoye_at reste vide", async () => {
      const a = await apporteur();
      const id = await option(a);
      expect((await moteur().noterEssai(essai(id, a, 0))).ok).toBe(true);
      file.mode = "leve";
      expect((await moteur().demanderMessage({ demandeId: id, apporteurId: a })).ok).toBe(true);
      const l = await lire(id);
      expect(l.c2EnvoyeAt).toBeNull();
      expect(l.c2DemandeAt).toBeNull();
    });
  });

  // ─────────────── CONTACT ───────────────

  describe("contact", () => {
    it("client réservé : e-mail « réservée » + information « a parlé », sans la personne ni la note", async () => {
      const a = await apporteur();
      const id = await option(a, { siret: true });
      const c = contact(id, a);
      expect((await moteur().noterContact(c)).ok).toBe(true);
      const l = await lire(id);
      expect(l.affectation).toBe("gardee");
      const res = mailsDe("demande-appel-reservee");
      expect(res).toHaveLength(1);
      expect(res[0]!.jobId).toBe(`demande-appel-reservee-${id}`);
      expect(infos).toHaveLength(1);
      expect(infos[0]!.cle).toBe(`appel-info-contact-${id}`);
      expect(infos[0]!.silencieux).toBe(true);
      const p = parties(c.faitAt);
      expect(infos[0]!.texte).toMatch(
        new RegExp(
          `^✅ Dominique a parlé à Atelier Démo \\(le ${p["day"]}/${p["month"]} à ${heure(c.faitAt)}, en visio\\)\\. Suite : rendez-vous prévu\\. Rien à faire\\. https?://\\S+/collaborateurs/demandes/${id}$`,
        ),
      );
      expect(tout()).not.toContain("Secrète");
      expect(tout()).not.toContain("0611223344");
      expect(tout()).not.toContain(CLIENT_EMAIL);
      // Un second envoi du même contact (autre clé) : « déjà noté », rien de plus.
      expect(await moteur().noterContact(contact(id, a))).toEqual({
        ok: true,
        fait: "deja",
        deja: true,
      });
      expect(mises).toHaveLength(1);
      expect(infos).toHaveLength(1);
    });

    it("sans SIRET : aucune réservation donc pas d'e-mail « réservée », l'information part", async () => {
      const a = await apporteur();
      const id = await option(a, { siret: false });
      expect((await moteur().noterContact(contact(id, a))).ok).toBe(true);
      expect(mailsDe("demande-appel-reservee")).toHaveLength(0);
      expect(infos).toHaveLength(1);
    });

    it("deux contacts SIMULTANÉS : un seul e-mail « réservée », une seule information", async () => {
      const a = await apporteur();
      const id = await option(a, { siret: true });
      const r = await Promise.all([
        moteur().noterContact(contact(id, a)),
        moteur().noterContact(contact(id, a)),
      ]);
      expect(r.every((x) => x.ok)).toBe(true);
      expect(mailsDe("demande-appel-reservee")).toHaveLength(1);
      expect(infos).toHaveLength(1);
    });

    it("contact TARDIF (heure limite passée) : aucun message", async () => {
      const a = await apporteur();
      const id = await demande({
        apporteurId: a,
        siret: true,
        etat: "option",
        prisAt: new Date(Date.now() - 3 * H),
        jusqu: new Date(Date.now() - MIN),
        garde: new Date(Date.now() - MIN),
        prolongations: 0,
      });
      const r = await moteur().noterContact({
        ...contact(id, a),
        faitAt: new Date(Date.now() - 2 * H),
      });
      expect(r).toEqual({ ok: false, code: "trop_tard" });
      expect(mises).toHaveLength(0);
      expect(infos).toHaveLength(0);
    });

    it("saisie interne de la Société : aucun message", async () => {
      const a = await apporteur();
      const id = await option(a, { siret: true });
      expect((await moteur().noterContact({ ...contact(id, a), auteur: "societe" })).ok).toBe(true);
      expect(mises).toHaveLength(0);
      expect(infos).toHaveLength(0);
    });
  });

  // ─────────────── MESSAGE AU CLIENT DEMANDÉ ───────────────

  describe("« demander le message »", () => {
    it("après un essai : une seule fois, même en deux clics simultanés", async () => {
      const a = await apporteur();
      const id = await option(a);
      await prisma.teamMemberDemande.update({
        where: { id },
        data: { appelEtat: "essai", appelProlongations: 1 },
      });
      const r = await Promise.all([
        moteur().demanderMessage({ demandeId: id, apporteurId: a }),
        moteur().demanderMessage({ demandeId: id, apporteurId: a }),
      ]);
      expect(r.filter((x) => x.ok && x.fait === "message")).toHaveLength(1);
      expect(r.filter((x) => x.ok && x.fait === "deja")).toHaveLength(1);
      expect(mailsDe("demande-appel-client-essai")).toHaveLength(1);
      expect((await lire(id)).c2EnvoyeAt).not.toBeNull();
      expect(await moteur().demanderMessage({ demandeId: id, apporteurId: a })).toEqual({
        ok: true,
        fait: "deja",
        deja: true,
      });
      expect(mailsDe("demande-appel-client-essai")).toHaveLength(1);
    });

    it("avant tout essai : refusé, rien n'est écrit", async () => {
      const a = await apporteur();
      const id = await option(a);
      expect(await moteur().demanderMessage({ demandeId: id, apporteurId: a })).toEqual({
        ok: false,
        code: "non_prenable",
      });
      expect((await lire(id)).c2DemandeAt).toBeNull();
      expect(mises).toHaveLength(0);
    });

    it("apporteur plus habilité (résilié) : refusé, aucune réservation, aucun message", async () => {
      const a = await apporteur();
      const id = await option(a);
      await prisma.teamMemberDemande.update({
        where: { id },
        data: { appelEtat: "essai", appelProlongations: 1 },
      });
      await prisma.apporteurReseau.update({ where: { id: a }, data: { resilieAt: new Date() } });
      expect(await moteur().demanderMessage({ demandeId: id, apporteurId: a })).toEqual({
        ok: false,
        code: "non_prenable",
      });
      expect((await lire(id)).c2DemandeAt).toBeNull();
      expect(mailsDe("demande-appel-client-essai")).toHaveLength(0);
    });

    it("demande d'un AUTRE apporteur : même réponse qu'une demande absente", async () => {
      const a = await apporteur();
      const autre = await apporteur();
      const id = await option(a);
      await prisma.teamMemberDemande.update({ where: { id }, data: { appelEtat: "essai" } });
      expect(await moteur().demanderMessage({ demandeId: id, apporteurId: autre })).toEqual({
        ok: false,
        code: "refus",
      });
      expect(mises).toHaveLength(0);
    });
  });

  // ─────────────── ÉCHÉANCE ───────────────

  describe("échéance", () => {
    it("option échue reprise : e-mail « délai fini » une seule fois, même si le passage est rejoué", async () => {
      const a = await apporteur();
      const id = await demande({
        apporteurId: a,
        siren: null,
        etat: "option",
        prisAt: new Date(Date.now() - 3 * H),
        jusqu: new Date(Date.now() - MIN),
        garde: new Date(Date.now() - MIN),
        prolongations: 0,
      });
      const r = await ech.passerEcheancesAppel(new Date());
      expect(r.reprises).toBeGreaterThanOrEqual(1);
      const l = await lire(id);
      expect(l.repriseAt).not.toBeNull();
      expect(l.appelEtat).toBe("echue");
      // D'autres lignes de ce fichier, échues elles aussi, sont reprises par le même passage : on ne lit que la nôtre.
      const siens = () =>
        mailsDe("demande-appel-delai-fini").filter(
          (m) => m.jobId === `demande-appel-delai-fini-${id}`,
        );
      expect(siens()).toHaveLength(1);
      await ech.passerEcheancesAppel(new Date());
      expect(siens()).toHaveLength(1);
    });

    it("l'émetteur exige repriseAt ET « echue » : une option encore ouverte ou une reprise sans état échu n'envoie rien", async () => {
      const a = await apporteur();
      const ouverte = await option(a);
      expect(await em.emettreDelaiFini(ouverte)).toBe("ignore");
      const reprise = await option(a);
      await prisma.teamMemberDemande.update({
        where: { id: reprise },
        data: { repriseAt: new Date() },
      });
      expect(await em.emettreDelaiFini(reprise)).toBe("ignore");
      const echueSansReprise = await option(a);
      await prisma.teamMemberDemande.update({
        where: { id: echueSansReprise },
        data: { appelEtat: "echue" },
      });
      expect(await em.emettreDelaiFini(echueSansReprise)).toBe("ignore");
      expect(mises).toHaveLength(0);
    });
  });

  // ─────────────── INTERRUPTEUR ÉTEINT ───────────────

  describe("interrupteur éteint", () => {
    // Règle unique (`emissionAppelPermise`) : réception en service OU offre réellement posée sur la demande.
    it("offre déjà posée : réception éteinte ensuite, les gestes réussissent et les e-mails de l'offre partent encore", async () => {
      await interrupteur(false);
      const a = await apporteur();
      const p = await demande({ apporteurId: a });
      expect((await moteur().prendre({ demandeId: p, apporteurId: a })).ok).toBe(true);
      const e = await option(a);
      expect((await moteur().noterEssai(essai(e, a, 0))).ok).toBe(true);
      const c = await option(a, { siret: true });
      expect((await moteur().noterContact(contact(c, a))).ok).toBe(true);
      // Les e-mails des offres posées partent : ce que l'apporteur a été promis reste tenu.
      expect(mises.length).toBeGreaterThan(0);
      expect(
        mises.every((m) => m.to !== CLIENT_EMAIL || m.template.startsWith("demande-appel")),
      ).toBe(true);
    });

    it("aucune offre posée : rien ne part, aucune réservation, quel que soit l'émetteur", async () => {
      await interrupteur(false);
      const a = await apporteur();
      const sans = await demande({
        apporteurId: a,
        garde: null,
        etat: null,
        prisAt: null,
        jusqu: null,
      });
      const avant = mises.length;
      expect(await em.emettreCoordonnees(sans)).toBe("ignore");
      expect(await em.emettreDelaiFini(sans)).toBe("ignore");
      expect(await em.emettreAttribuee(sans, a)).toBe("ignore");
      expect((await moteur().demanderMessage({ demandeId: sans, apporteurId: a })).ok).toBe(false);
      expect(mises).toHaveLength(avant);
      expect(infos).toHaveLength(0);
      expect((await lire(sans)).c2DemandeAt).toBeNull();
    });

    it("interrupteur ILLISIBLE (valeur absurde) : éteint, donc rien pour une demande sans offre", async () => {
      await prisma.siteSetting.update({ where: { key: CLE }, data: { value: "oui" } });
      sw.viderCacheInterrupteursEquipe();
      const a = await apporteur();
      const sans = await demande({
        apporteurId: a,
        garde: null,
        etat: null,
        prisAt: null,
        jusqu: null,
      });
      const avant = mises.length;
      expect(await em.emettreAttribuee(sans, a)).toBe("ignore");
      expect(mises).toHaveLength(avant);
      expect(infos).toHaveLength(0);
    });
  });
});
