/**
 * GESTES D'APPEL PAR LES ACTIONS SERVEUR de l'espace (`appel-actions.ts`) contre un VRAI Postgres.
 * Le moteur n'est pas simulé : prise, essai, 2e essai, contact, trop tard, demande d'un autre apporteur, emprunt,
 * double envoi, demande d'un autre régime. Seuls l'adresse IP, le débit, la redirection et les deux sorties (file
 * d'e-mails, alerte Telegram) sont remplacés : aucun Redis, aucun envoi. La file accepte tout et enregistre ses appels.
 *
 *     DATABASE_URL=postgresql://…/axion_e2e_test pnpm exec vitest run --config vitest.integration.config.ts tests/integration/apporteurs/appel-espace-actions-postgres.spec.ts
 *
 * Sème ses propres lignes (SIREN fictifs, motif `test-appel-espace`) et les supprime. Sans base jetable, il se SAUTE.
 */
// @vitest-environment node

import { randomUUID } from "node:crypto";

import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/navigation", () => ({
  RedirectType: { replace: "replace", push: "push" },
  redirect: (url: string) => {
    throw Object.assign(new Error("NEXT_REDIRECT"), { url });
  },
}));
vi.mock("@/lib/client-ip", () => ({ getClientIp: async () => "203.0.113.7" }));
vi.mock("@/lib/rate-limit", () => ({ checkRateLimit: async () => ({ allowed: true }) }));
const emprunt = vi.hoisted(() => ({ actif: false }));
vi.mock("@/features/apporteurs-reseau/emprunt/garde-acte", () => ({
  refusActeEnEmprunt: async () => (emprunt.actif ? "emprunt" : null),
}));
/** Gabarits mis en file, avec leur `jobId` (sans la file, chaque e-mail serait tracé « non parti »). */
const mises = vi.hoisted(() => [] as Array<{ template: string; jobId: string | undefined }>);
vi.mock("@/server/queue/queues", () => ({
  emailsQueue: null,
  enqueueEmail: async (
    template: string,
    _to: string,
    _locale: string,
    _payload: Record<string, unknown>,
    options?: { jobId?: string },
  ) => {
    mises.push({ template, jobId: options?.jobId });
    return { enqueued: true };
  },
}));
vi.mock("@/features/apporteurs-reseau/alerte-telegram", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/features/apporteurs-reseau/alerte-telegram")>()),
  alerterUrgent: async () => "envoye",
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

describe.skipIf(!jetable)("actions d'appel de l'espace sur Postgres réel", () => {
  let prisma: typeof import("@/lib/prisma").prisma;
  let A: typeof import("@/app/apporteur/dossier/[id]/[jeton]/demandes/appel/appel-actions");
  let jetonDossier: typeof import("@/features/apporteurs-reseau/jeton").jetonDossier;
  let lire: typeof import("@/app/apporteur/dossier/[id]/[jeton]/demandes/lecture");

  const TAG = "test-appel-espace";
  // Un lundi, 10 h UTC. Heure limite de garde : 12 h UTC.
  const T0 = new Date("2026-12-21T10:00:00.000Z");
  const GARDE = new Date("2026-12-21T12:00:00.000Z");
  const apporteurs: string[] = [];
  const demandes: string[] = [];
  const soumissions: string[] = [];
  /** Membre fictif : les traces d'équipe (clé étrangère) s'écrivent pour de bon, et le test les relit. */
  let membreId = "";
  let siren = 300_000_000 + Math.floor(Math.random() * 600_000_000);

  type Proprio = { id: string; jeton: string };
  async function semerApporteur(): Promise<Proprio> {
    const id = randomUUID();
    apporteurs.push(id);
    const r = await prisma.apporteurReseau.create({
      data: {
        id,
        statut: "signe",
        prenom: "x",
        nom: "x",
        email: `${TAG}-${id}@example.invalid`,
        emailHash: `${TAG}-${id}`.padEnd(64, "0").slice(0, 64),
        siren: String(siren++),
      },
      select: { versionLien: true },
    });
    return { id, jeton: jetonDossier(id, r.versionLien)! };
  }

  async function semerDemande(
    p: Proprio,
    o: {
      regime?: string | null;
      etat?: string | null;
      prisAt?: Date | null;
      garde?: Date;
      promesse?: Date | null;
      submissionId?: string;
      avecCoordonnees?: boolean;
    } = {},
  ): Promise<string> {
    const id = randomUUID();
    demandes.push(id);
    const s = String(siren++);
    await prisma.teamMemberDemande.create({
      data: {
        id,
        submissionId: o.submissionId ?? randomUUID(),
        memberId: membreId,
        informe: o.avecCoordonnees ? "avec_coordonnees" : TAG,
        apporteurId: p.id,
        siren: s,
        siret: `${s}00011`,
        regime: o.regime === undefined ? "appel_v4" : o.regime,
        transmiseAt: T0,
        gardeJusquAt: o.garde ?? GARDE,
        promesseClientAt: o.promesse === undefined ? new Date("2026-12-21T13:00:00Z") : o.promesse,
        appelEtat: o.etat ?? null,
        appelPrisAt: o.prisAt ?? null,
        appelJusquAt: o.etat ? (o.garde ?? GARDE) : null,
        appelProlongations: o.etat ? 0 : null,
      },
    });
    return id;
  }

  const base = (p: Proprio, _d: string) => `/apporteur/dossier/${p.id}/${p.jeton}/demandes`;
  function form(p: Proprio, d: string, extra: Record<string, string> = {}): FormData {
    const fd = new FormData();
    fd.set("id", p.id);
    fd.set("jeton", p.jeton);
    fd.set("demandeId", d);
    for (const [k, v] of Object.entries(extra)) fd.set(k, v);
    return fd;
  }
  /** Lance l'action et rend l'adresse de redirection (tout clic finit par une redirection). */
  async function cliquer(action: (fd: FormData) => Promise<void>, fd: FormData): Promise<string> {
    try {
      await action(fd);
    } catch (e) {
      const u = (e as { url?: string }).url;
      if (u) return u;
      throw e;
    }
    throw new Error("aucune redirection");
  }
  const essaiForm = (p: Proprio, d: string, vues: 0 | 1 | 2, cle = randomUUID()) =>
    form(p, d, {
      cleEnvoi: cle,
      prolongationsVues: String(vues),
      comment: "telephone",
      quand: "maintenant",
    });
  const contactForm = (
    p: Proprio,
    d: string,
    cle = randomUUID(),
    extra: Record<string, string> = {},
  ) =>
    form(p, d, {
      cleEnvoi: cle,
      comment: "telephone",
      quand: "maintenant",
      souhait: "rappel",
      certifie: "oui",
      ...extra,
    });

  /** Une soumission avec coordonnées chiffrées (données fictives). */
  async function semerSoumission(): Promise<{ id: string; entreprise: string }> {
    const { encryptPii } = await import("@/lib/pii-crypto");
    const { hashEmailForLookup } = await import("@/lib/security/email-hash");
    const u = randomUUID().slice(0, 8);
    const email = `client.${TAG}.${u}@exemple.invalid`;
    const entreprise = `Boulangerie Fictive ${u}`;
    const s = await prisma.submission.create({
      data: {
        type: "contact",
        locale: "fr",
        companyName: entreprise,
        contactName: encryptPii("Alice Fictive")!,
        contactEmail: encryptPii(email)!,
        contactEmailHash: hashEmailForLookup(email)!,
        contactPhone: encryptPii("+33612345678")!,
        details: { unifiedType: "contact", message: "Bonjour, un essai." },
      },
      select: { id: true },
    });
    soumissions.push(s.id);
    return { id: s.id, entreprise };
  }
  const traces = async (id: string) =>
    (
      await prisma.teamMemberEvent.findMany({
        where: { details: { path: ["demandeId"], equals: id } },
        select: { action: true },
      })
    )
      .map((t) => t.action)
      .sort();

  const ligne = (id: string) => prisma.teamMemberDemande.findUniqueOrThrow({ where: { id } });
  const journal = (id: string) =>
    prisma.teamMemberDemandeAppel.findMany({ where: { demandeId: id } });
  const heure = (d: Date) => vi.setSystemTime(d);

  beforeAll(async () => {
    process.env["PII_ENCRYPTION_KEY"] ??= "a".repeat(64);
    ({ prisma } = await import("@/lib/prisma"));
    A = await import("@/app/apporteur/dossier/[id]/[jeton]/demandes/appel/appel-actions");
    ({ jetonDossier } = await import("@/features/apporteurs-reseau/jeton"));
    lire = await import("@/app/apporteur/dossier/[id]/[jeton]/demandes/lecture");
    const m = await prisma.teamMember.create({
      data: {
        slug: `${TAG}-${randomUUID().slice(0, 8)}`,
        category: "apporteur",
        status: "brouillon",
        firstName: "Fictif",
        jobTitle: "Apporteur fictif",
      },
      select: { id: true },
    });
    membreId = m.id;
  });
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    heure(T0);
    emprunt.actif = false;
    mises.length = 0;
  });
  afterEach(() => vi.useRealTimers());
  afterAll(async () => {
    if (!prisma) return;
    await prisma.teamMemberEvent.deleteMany({ where: { memberId: membreId } });
    await prisma.teamMemberDemandeAppel.deleteMany({ where: { demandeId: { in: demandes } } });
    await prisma.teamMemberDemande.deleteMany({ where: { id: { in: demandes } } });
    const ps = await prisma.presentationEntreprise.findMany({
      where: { apporteurId: { in: apporteurs } },
      select: { id: true },
    });
    const ids = ps.map((x) => x.id);
    await prisma.presentationReservation.deleteMany({ where: { presentationId: { in: ids } } });
    await prisma.presentationEtablissement.deleteMany({ where: { presentationId: { in: ids } } });
    await prisma.presentationEntreprise.deleteMany({ where: { id: { in: ids } } });
    await prisma.apporteurReseauRetrait.deleteMany({ where: { apporteurId: { in: apporteurs } } });
    await prisma.apporteurReseau.deleteMany({ where: { id: { in: apporteurs } } });
    await prisma.submission.deleteMany({ where: { id: { in: soumissions } } });
    await prisma.teamMember.deleteMany({ where: { id: membreId } });
    await prisma.$disconnect();
  });

  it("prise : écrit l'option, rend ?fait=pris ; un second clic rend ?fait=deja sans rien changer", async () => {
    const p = await semerApporteur();
    const d = await semerDemande(p);
    expect(await cliquer(A.prendreAppel, form(p, d))).toBe(`${base(p, d)}?fait=pris&demande=${d}`);
    const l = await ligne(d);
    expect(l.appelEtat).toBe("option");
    expect(l.appelPrisAt?.getTime()).toBe(T0.getTime());
    expect(l.appelJusquAt?.getTime()).toBe(GARDE.getTime());
    expect(await cliquer(A.prendreAppel, form(p, d))).toBe(`${base(p, d)}?fait=deja&demande=${d}`);
    expect((await ligne(d)).appelPrisAt?.getTime()).toBe(T0.getTime());
    // la trace d'équipe est écrite (une seule : le second clic n'en ajoute pas)
    expect(await traces(d)).toEqual(["demande.appel_prise"]);
    // et l'e-mail des coordonnées est mis en file une seule fois
    expect(mises).toEqual([
      { template: "demande-appel-coordonnees", jobId: `demande-appel-coordonnees-${d}` },
    ]);
  });

  it("parcours : prise, essai, 2e essai (après l'heure limite), contact", async () => {
    const p = await semerApporteur();
    const d = await semerDemande(p);
    await cliquer(A.prendreAppel, form(p, d));
    // 1er essai
    heure(new Date("2026-12-21T10:30:00Z"));
    expect(await cliquer(A.noterEssaiAppel, essaiForm(p, d, 0))).toBe(
      `${base(p, d)}?fait=essai&demande=${d}`,
    );
    expect((await ligne(d)).appelProlongations).toBe(1);
    // 2e essai trop tôt (avant l'heure limite de départ) : refusé, rien n'est écrit
    const avant = (await journal(d)).length;
    expect(await cliquer(A.noterEssaiAppel, essaiForm(p, d, 1))).toBe(
      `${base(p, d)}?refus=essai_trop_tot&demande=${d}`,
    );
    expect(await journal(d)).toHaveLength(avant);
    // 2e essai après l'heure limite de départ
    heure(new Date("2026-12-21T12:05:00Z"));
    expect(await cliquer(A.noterEssaiAppel, essaiForm(p, d, 1))).toBe(
      `${base(p, d)}?fait=essai&demande=${d}`,
    );
    expect((await ligne(d)).appelProlongations).toBe(2);
    // un 3e essai : épuisé
    expect(await cliquer(A.noterEssaiAppel, essaiForm(p, d, 2))).toBe(
      `${base(p, d)}?refus=essais_epuises&demande=${d}`,
    );
    // contact
    expect(await cliquer(A.noterContactAppel, contactForm(p, d))).toBe(
      `${base(p, d)}?fait=contact&demande=${d}`,
    );
    expect(await journal(d)).toHaveLength(3);
    expect((await journal(d)).map((j) => j.nature).sort()).toEqual(["contact", "essai", "essai"]);
    expect(await traces(d)).toEqual([
      "demande.appel_contact",
      "demande.appel_essai",
      "demande.appel_essai",
      "demande.appel_prise",
    ]);
    expect(mises.map((m) => m.jobId)).toEqual([
      `demande-appel-coordonnees-${d}`,
      `demande-appel-rappeler-${d}-1`,
      `demande-appel-rappeler-${d}-2`,
      `demande-appel-reservee-${d}`,
    ]);
  });

  it("double envoi : même cleEnvoi = même réponse, une seule ligne de journal ; l'ancien écran (vues 0) est refusé", async () => {
    const p = await semerApporteur();
    const d = await semerDemande(p);
    await cliquer(A.prendreAppel, form(p, d));
    heure(new Date("2026-12-21T10:30:00Z"));
    const cle = randomUUID();
    const [a, b] = await Promise.all([
      cliquer(A.noterEssaiAppel, essaiForm(p, d, 0, cle)),
      cliquer(A.noterEssaiAppel, essaiForm(p, d, 0, cle)),
    ]);
    expect([a, b].sort()).toEqual(
      [`${base(p, d)}?fait=deja&demande=${d}`, `${base(p, d)}?fait=essai&demande=${d}`].sort(),
    );
    expect(await journal(d)).toHaveLength(1);
    expect((await ligne(d)).appelProlongations).toBe(1);
    // rejeu ultérieur : toujours « déjà enregistré »
    expect(await cliquer(A.noterEssaiAppel, essaiForm(p, d, 0, cle))).toBe(
      `${base(p, d)}?fait=deja&demande=${d}`,
    );
    // autre clé, ancien écran, avant l'heure limite de départ : « essai_trop_tot » prime (ordre voulu), rien d'écrit
    expect(await cliquer(A.noterEssaiAppel, essaiForm(p, d, 0))).toBe(
      `${base(p, d)}?refus=essai_trop_tot&demande=${d}`,
    );
    expect(await journal(d)).toHaveLength(1);
    // 2e essai fait après l'heure initiale, mais avec l'ancien écran (vues 0) : conflit visible, rien d'écrit
    heure(new Date("2026-12-21T12:05:00Z"));
    expect(await cliquer(A.noterEssaiAppel, essaiForm(p, d, 0))).toBe(
      `${base(p, d)}?refus=conflit&demande=${d}`,
    );
    expect(await journal(d)).toHaveLength(1);
    expect((await ligne(d)).appelProlongations).toBe(1);
    // contact en double
    const c = randomUUID();
    const r = await Promise.all([
      cliquer(A.noterContactAppel, contactForm(p, d, c)),
      cliquer(A.noterContactAppel, contactForm(p, d, c)),
    ]);
    expect(r.filter((u) => u.includes("fait=contact"))).toHaveLength(1);
    expect(r.filter((u) => u.includes("fait=deja"))).toHaveLength(1);
    expect((await journal(d)).filter((j) => j.nature === "contact")).toHaveLength(1);
  });

  it("heure dépassée : prise, essai et contact tardifs rendent ?refus=trop_tard ; l'essai tardif ne prolonge rien", async () => {
    const p = await semerApporteur();
    const jamais = await semerDemande(p);
    heure(new Date("2026-12-21T12:00:00Z")); // exactement l'heure limite
    expect(await cliquer(A.prendreAppel, form(p, jamais))).toBe(
      `${base(p, jamais)}?refus=trop_tard&demande=${jamais}`,
    );
    expect((await ligne(jamais)).appelEtat).toBeNull();

    heure(T0);
    const d = await semerDemande(p);
    await cliquer(A.prendreAppel, form(p, d));
    heure(new Date("2026-12-21T12:30:00Z"));
    const fin = (await ligne(d)).appelJusquAt?.getTime();
    expect(await cliquer(A.noterEssaiAppel, essaiForm(p, d, 0))).toBe(
      `${base(p, d)}?refus=trop_tard&demande=${d}`,
    );
    const l = await ligne(d);
    expect(l.appelProlongations).toBe(0);
    expect(l.appelJusquAt?.getTime()).toBe(fin);
    expect(await cliquer(A.noterContactAppel, contactForm(p, d))).toBe(
      `${base(p, d)}?refus=trop_tard&demande=${d}`,
    );
  });

  it("un fait antérieur à la prise est refusé (?refus=saisie), un fait dans le futur aussi, sans écriture", async () => {
    const p = await semerApporteur();
    const d = await semerDemande(p);
    heure(new Date("2026-12-21T10:30:00Z"));
    await cliquer(A.prendreAppel, form(p, d));
    heure(new Date("2026-12-21T11:00:00Z"));
    const avant = (id: string) =>
      form(p, id, {
        cleEnvoi: randomUUID(),
        prolongationsVues: "0",
        comment: "telephone",
        quand: "autre",
        quandAt: "2026-12-21T11:15", // 10 h 15 UTC = 11 h 15 Paris
      });
    expect(await cliquer(A.noterEssaiAppel, avant(d))).toBe(
      `${base(p, d)}?refus=saisie&demande=${d}`,
    );
    const futur = form(p, d, {
      cleEnvoi: randomUUID(),
      prolongationsVues: "0",
      comment: "telephone",
      quand: "autre",
      quandAt: "2026-12-21T13:00",
    });
    expect(await cliquer(A.noterEssaiAppel, futur)).toBe(`${base(p, d)}?refus=saisie&demande=${d}`);
    expect(await journal(d)).toHaveLength(0);
    expect((await ligne(d)).appelProlongations).toBe(0);
  });

  it("demande d'un autre apporteur : adresse générique, aucune écriture, aucune donnée de l'autre", async () => {
    const moi = await semerApporteur();
    const autre = await semerApporteur();
    const d = await semerDemande(autre);
    const u = await cliquer(A.prendreAppel, form(moi, d));
    expect(u).toBe(`${base(moi, d)}?refus=indisponible&demande=${d}`);
    const l = await ligne(d);
    expect(l.appelEtat).toBeNull();
    expect(l.appelPrisAt).toBeNull();
    expect(await cliquer(A.noterContactAppel, contactForm(moi, d))).toBe(u);
    expect(await journal(d)).toHaveLength(0);
  });

  it("emprunt (voir en tant que) : ?refus=emprunt, rien d'écrit", async () => {
    const p = await semerApporteur();
    const d = await semerDemande(p);
    emprunt.actif = true;
    expect(await cliquer(A.prendreAppel, form(p, d))).toBe(
      `${base(p, d)}?refus=emprunt&demande=${d}`,
    );
    expect((await ligne(d)).appelEtat).toBeNull();
  });

  it("sans ligne appel_v4 : l'espace est celui d'avant (aucune carte), et un geste sur un autre régime est refusé sans écriture", async () => {
    const p = await semerApporteur();
    const ancien = await semerDemande(p, { regime: null });
    const offre = await semerDemande(p, { regime: "offre_priorite" });
    const liste = await lire.lireDemandesPourEspace(p.id, T0);
    expect(liste.map((x) => x.id).sort()).toEqual([ancien, offre].sort());
    for (const x of liste) expect(x.appel).toBeUndefined();

    const avant = await Promise.all([ancien, offre].map(ligne));
    for (const d of [ancien, offre]) {
      expect(await cliquer(A.prendreAppel, form(p, d))).toBe(
        `${base(p, d)}?refus=non_prenable&demande=${d}`,
      );
      expect(await cliquer(A.noterEssaiAppel, essaiForm(p, d, 0))).toMatch(
        /\?refus=(non_prenable|refus)&/,
      );
      expect(await cliquer(A.noterContactAppel, contactForm(p, d))).toMatch(
        /\?refus=(non_prenable|refus)&/,
      );
      expect(await journal(d)).toHaveLength(0);
    }
    expect(await Promise.all([ancien, offre].map(ligne))).toEqual(avant);
  });

  it("doublon jamais offert (aucune promesse faite au client) : texte neutre, jamais « à prendre » ; le clic est refusé sans écriture", async () => {
    const p = await semerApporteur();
    const d = await semerDemande(p, { promesse: null });
    const [x] = await lire.lireDemandesPourEspace(p.id, T0);
    expect(x?.appel?.etat).toBe("inconnu");
    expect(x?.appel?.coordonnees).toBeNull();
    expect(await cliquer(A.prendreAppel, form(p, d))).toBe(
      `${base(p, d)}?refus=non_prenable&demande=${d}`,
    );
    expect((await ligne(d)).appelEtat).toBeNull();
    // une demande neuve avec promesse reste « à prendre »
    const e = await semerDemande(p);
    const l = await lire.lireDemandesPourEspace(p.id, T0);
    expect(l.find((y) => y.id === e)?.appel?.etat).toBe("offre");
  });

  it("coordonnées : visibles après la prise, restent visibles après un contact noté (même heure limite passée), masquées après une heure passée sans contact ; après une reprise, seul le nom de l'entreprise reste", async () => {
    const p = await semerApporteur();
    const sub = await semerSoumission();
    const d = await semerDemande(p, { submissionId: sub.id, avecCoordonnees: true });
    const vue = async (quand: Date) => {
      const l = (await lire.lireDemandesPourEspace(p.id, quand)).find((y) => y.id === d)!;
      return {
        etat: l.appel?.etat,
        carte: l.appel?.coordonnees?.entreprise ?? null,
        plat: l.entreprise,
        personne: [l.contactNom, l.telephone, l.email, l.message],
      };
    };
    const RIEN = [null, null, null, null];
    await cliquer(A.prendreAppel, form(p, d));
    const pris = await vue(T0);
    expect(pris).toMatchObject({ etat: "pris", carte: sub.entreprise, plat: sub.entreprise });
    // les quatre champs de la personne sont bien là : leur absence plus bas prouve donc un masque
    expect(pris.personne).toEqual([
      "Alice Fictive",
      "+33612345678",
      expect.stringContaining("@exemple.invalid"),
      "Bonjour, un essai.",
    ]);
    // heure limite passée sans contact : masqué (carte ET champs à plat)
    expect(await vue(new Date("2026-12-21T12:30:00Z"))).toMatchObject({
      carte: null,
      plat: null,
      personne: RIEN,
    });
    // contact noté avant l'heure : visibles, y compris après l'heure limite
    heure(new Date("2026-12-21T11:00:00Z"));
    expect(await cliquer(A.noterContactAppel, contactForm(p, d))).toBe(
      `${base(p, d)}?fait=contact&demande=${d}`,
    );
    for (const quand of ["2026-12-21T11:01:00Z", "2026-12-21T12:30:00Z"]) {
      expect(await vue(new Date(quand))).toEqual({
        etat: "contact",
        carte: sub.entreprise,
        plat: sub.entreprise,
        personne: pris.personne,
      });
    }
    // reprise par l'équipe : la carte et toute coordonnée de la personne sont masquées, seul le nom de l'entreprise reste
    // (décision écrite dans `lecture.ts`)
    await prisma.teamMemberDemande.update({
      where: { id: d },
      data: { repriseAt: new Date("2026-12-21T12:40:00Z") },
    });
    expect(await vue(new Date("2026-12-21T12:45:00Z"))).toMatchObject({
      carte: null,
      plat: sub.entreprise,
      personne: RIEN,
    });
  });

  it("« demander le message » : refus « indisponible », rien d'écrit (le bouton n'est pas proposé)", async () => {
    const p = await semerApporteur();
    const d = await semerDemande(p, { etat: "essai", prisAt: T0 });
    expect(await cliquer(A.demanderMessageAppel, form(p, d, { cleEnvoi: randomUUID() }))).toBe(
      `${base(p, d)}?refus=indisponible&demande=${d}`,
    );
    expect(await journal(d)).toHaveLength(0);
  });
});
