/**
 * AVENANT « OPTION D'APPEL » (`option-appel-v1`) contre un VRAI Postgres : course de deux acceptations, index unique
 * partiel entre les deux versions, effet avant / au moment / après la notification, fin, étanchéité avec
 * `demandes-page-v1`, et le régime de réception qui en découle.
 *
 *     DATABASE_URL=postgresql://…/axion_test pnpm exec vitest run --config vitest.integration.config.ts tests/integration/apporteurs/avenant-appel-postgres.spec.ts
 *
 * Sème ses propres lignes (préfixe `test-avenant-appel`) et les retire. Sans `DATABASE_URL` d'une base jetable, il se
 * SAUTE. Aucun e-mail : le journal des envois (`email_logs`) est semé à la main, comme le worker l'écrit.
 */
// @vitest-environment node

import { randomUUID } from "node:crypto";

import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

// Ce qui sort du périmètre de la base : la page (lien et jeton), l'alerte de l'équipe et la mise en file de l'e-mail.
// Tout le reste (verrou, transaction Serializable, écritures, relectures) tourne sur le vrai Postgres.
const sortie = vi.hoisted(() => ({
  dossier: null as Record<string, unknown> | null,
  alertes: [] as string[],
  envois: [] as string[],
}));
vi.mock("server-only", () => ({}));
vi.mock("@/features/apporteurs-reseau/donnees", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/features/apporteurs-reseau/donnees")>()),
  lireDossierParLien: async () => sortie.dossier,
}));
vi.mock("@/features/apporteurs-reseau/alerte-telegram", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/features/apporteurs-reseau/alerte-telegram")>()),
  alerterAvenantAppelContratChange: async (e: { apporteurId: string }) => {
    sortie.alertes.push(e.apporteurId);
    return "envoye";
  },
}));
vi.mock("@/features/apporteurs-reseau/envois", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/features/apporteurs-reseau/envois")>()),
  envoyer: async (e: { gabarit: string; entityId: string }) => {
    sortie.envois.push(`${e.gabarit}:${e.entityId}`);
    return "envoye";
  },
}));
vi.mock("@/lib/pii-crypto", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/pii-crypto")>()),
  decryptPii: (v: string | null) => v,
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

describe.skipIf(!jetable)("avenant d'appel sur Postgres réel", () => {
  let prisma: typeof import("@/lib/prisma").prisma;
  let g: typeof import("@/server/equipe/demandes/garde");
  let depot: typeof import("@/features/apporteurs-reseau/avenant-page/depot");
  let notif: typeof import("@/features/apporteurs-reseau/avenant-page/notification-appel");
  let prop: typeof import("@/features/apporteurs-reseau/avenant-page/proposition-appel");
  let acceptation: typeof import("@/features/apporteurs-reseau/avenant-page/acceptation-appel");
  let texteAppel: typeof import("@/features/apporteurs-reseau/avenant-page/texte-option-appel");

  const TAG = "test-avenant-appel";
  /** Le gabarit PROPRE à l'avenant d'appel : seul un envoi à ce nom compte comme notification. */
  const GABARIT = "apporteur-avenant-appel-enregistre";
  const CLES = ["equipe.avenant_appel", "equipe.appel_reception", "equipe.garde_demandes"];
  const apporteurs: string[] = [];
  const ACCEPTE = new Date("2026-12-01T09:00:00.000Z");
  const NOTIFIE = new Date("2026-12-01T09:05:00.000Z");

  async function interrupteurs(actif: boolean) {
    for (const key of CLES) {
      const value = { actif, depuis: actif ? "2026-11-01T00:00:00.000Z" : null };
      await prisma.siteSetting.upsert({
        where: { key },
        create: { key, value },
        update: { value },
      });
    }
    (await import("@/server/equipe/interrupteurs")).viderCacheInterrupteursEquipe();
  }

  async function apporteur(): Promise<string> {
    const id = randomUUID();
    apporteurs.push(id);
    await prisma.apporteurReseau.create({
      data: {
        id,
        statut: "signe",
        prenom: "x",
        nom: "x",
        email: "x",
        emailHash: randomUUID().replace(/-/g, "") + randomUUID().replace(/-/g, ""),
        siren: "100000009",
        signatureApporteur: { version: "2.9" },
        signeParSocieteAt: new Date("2026-11-01T10:00:00Z"),
      },
    });
    return id;
  }

  async function ligne(
    apporteurId: string,
    o: { version?: string; statut?: string; preuve?: object | null; accepteAt?: Date | null } = {},
  ): Promise<string> {
    const id = randomUUID();
    await prisma.teamPageAvenant.create({
      data: {
        id,
        apporteurId,
        version: o.version ?? "option-appel-v1",
        texte: TAG,
        texteSha256: "0".repeat(64),
        statut: o.statut ?? "accepte",
        accepteAt: o.accepteAt === undefined ? ACCEPTE : o.accepteAt,
        ...(o.preuve === null ? {} : { preuve: o.preuve ?? { version: "option-appel-v1" } }),
      },
    });
    return id;
  }

  async function envoi(
    ligneId: string,
    status: "sent" | "failed" | "pending",
    sentAt: Date | null,
  ) {
    await prisma.emailLog.create({
      data: {
        template: GABARIT,
        recipient: `${TAG}@example.test`,
        status,
        jobId: notif.cleNotificationAppel(ligneId, String(Math.random()).slice(2, 10)),
        entityType: "ApporteurReseau",
        sentAt,
      },
    });
  }

  beforeAll(async () => {
    ({ prisma } = await import("@/lib/prisma"));
    g = await import("@/server/equipe/demandes/garde");
    depot = await import("@/features/apporteurs-reseau/avenant-page/depot");
    notif = await import("@/features/apporteurs-reseau/avenant-page/notification-appel");
    prop = await import("@/features/apporteurs-reseau/avenant-page/proposition-appel");
    acceptation = await import("@/features/apporteurs-reseau/avenant-page/acceptation-appel");
    texteAppel = await import("@/features/apporteurs-reseau/avenant-page/texte-option-appel");
  });

  beforeEach(async () => {
    await interrupteurs(true);
    sortie.alertes.length = 0;
    sortie.envois.length = 0;
  });

  afterAll(async () => {
    if (!prisma) return;
    await prisma.teamPageAvenant.deleteMany({ where: { apporteurId: { in: apporteurs } } });
    await prisma.apporteurReseauRetrait.deleteMany({ where: { apporteurId: { in: apporteurs } } });
    await prisma.apporteurResiliation.deleteMany({ where: { apporteurId: { in: apporteurs } } });
    await prisma.apporteurAvenant.deleteMany({ where: { apporteurId: { in: apporteurs } } });
    await prisma.emailLog.deleteMany({ where: { recipient: `${TAG}@example.test` } });
    await prisma.emailOutbox.deleteMany({ where: { recipient: `${TAG}@example.test` } });
    await prisma.apporteurReseau.deleteMany({ where: { id: { in: apporteurs } } });
    await prisma.siteSetting.deleteMany({ where: { key: { in: CLES } } });
    await prisma.$disconnect();
  });

  it("course de deux acceptations : une seule passe", async () => {
    const a = await apporteur();
    const id = await ligne(a, { statut: "propose", accepteAt: null, preuve: null });
    const r = await Promise.allSettled([
      depot.changerStatutPage(id, "propose", "accepte", { version: "option-appel-v1" }),
      depot.changerStatutPage(id, "propose", "accepte", { version: "option-appel-v1" }),
    ]);
    expect(r.filter((x) => x.status === "fulfilled")).toHaveLength(1);
    expect(r.filter((x) => x.status === "rejected")).toHaveLength(1);
  });

  it("une ligne active par apporteur, toutes versions : demandes-page-v1 accepté bloque l'option d'appel", async () => {
    const a = await apporteur();
    await ligne(a, { version: "demandes-page-v1" });
    await expect(
      depot.creerPropositionPage({
        apporteurId: a,
        texte: TAG,
        texteSha256: "0".repeat(64),
        version: "option-appel-v1",
      }),
    ).rejects.toMatchObject({ code: "deja_actif" });
  });

  it("effet : faux avant et AU MOMENT de la notification, vrai après ; lu dans une transaction", async () => {
    const a = await apporteur();
    const id = await ligne(a);
    expect(await g.avenantAppelEnVigueur(a, new Date("2026-12-10"), prisma)).toBe(false);
    await envoi(id, "failed", null);
    await envoi(id, "pending", null);
    expect(await g.avenantAppelEnVigueur(a, new Date("2026-12-10"), prisma)).toBe(false);
    await envoi(id, "sent", NOTIFIE);
    expect(await g.avenantAppelEnVigueur(a, new Date(NOTIFIE.getTime() - 1000), prisma)).toBe(
      false,
    );
    expect(await g.avenantAppelEnVigueur(a, NOTIFIE, prisma)).toBe(false);
    expect(await g.avenantAppelEnVigueur(a, new Date(NOTIFIE.getTime() + 1), prisma)).toBe(true);
    const dansTx = await prisma.$transaction((tx) =>
      g.avenantAppelEnVigueur(a, new Date("2026-12-10"), tx as never),
    );
    expect(dansTx).toBe(true);
  });

  /** Un message parqué en corbeille (clé d'origine gardée en `job_id`), puis, une fois approuvé, sa ligne de journal `outbox-<id>`. */
  async function parquer(
    ligneId: string,
    o: { statut: "a_valider" | "approuve" | "envoye" | "refuse" },
  ): Promise<string> {
    const id = randomUUID();
    await prisma.emailOutbox.create({
      data: {
        id,
        template: GABARIT,
        recipient: `${TAG}@example.test`,
        payload: {},
        sujet: TAG,
        statut: o.statut,
        jobId: notif.cleNotificationAppel(ligneId, "1"),
      },
    });
    return id;
  }
  async function journalCorbeille(
    outboxId: string,
    status: "sent" | "failed" | "pending",
    sentAt: Date | null,
    template = GABARIT,
  ) {
    await prisma.emailLog.create({
      data: {
        template,
        recipient: `${TAG}@example.test`,
        status,
        jobId: `outbox-${outboxId}`,
        entityType: "ApporteurReseau",
        sentAt,
      },
    });
  }

  it("notification parquée en corbeille puis approuvée : reconnue seulement par la ligne du journal « sent » de CETTE ligne d'avenant", async () => {
    const a = await apporteur();
    const id = await ligne(a);
    const autre = await ligne(await apporteur());
    const sortie = await parquer(id, { statut: "a_valider" });
    // Parquée, rien de parti : pas en vigueur, et la console dit « en cours » (aucun second envoi à faire).
    expect(await g.avenantAppelEnVigueur(a, new Date("2026-12-10"), prisma)).toBe(false);
    expect((await notif.etatNotificationAppel(id, { version: "option-appel-v1" })).etat).toBe(
      "en_cours",
    );
    // Approuvée mais pas encore envoyée : toujours rien (l'état de la corbeille ne prouve rien).
    await prisma.emailOutbox.update({ where: { id: sortie }, data: { statut: "envoye" } });
    expect(await notif.envoiReussiDansLeJournal(id)).toBeNull();
    await journalCorbeille(sortie, "failed", null);
    expect(await notif.envoiReussiDansLeJournal(id)).toBeNull();
    // Le journal d'une AUTRE ligne d'avenant, ou d'un autre gabarit, ne prouve rien pour celle-ci.
    const sortieAutre = await parquer(autre, { statut: "envoye" });
    await journalCorbeille(sortieAutre, "sent", NOTIFIE);
    expect(await notif.envoiReussiDansLeJournal(id)).toBeNull();
    const sortieMauvaisGabarit = await parquer(id, { statut: "envoye" });
    await journalCorbeille(sortieMauvaisGabarit, "sent", NOTIFIE, "apporteur-photo-a-refaire");
    expect(await notif.envoiReussiDansLeJournal(id)).toBeNull();
    // La ligne du journal « sent » sous `outbox-<id>` : la notification est faite.
    await journalCorbeille(sortie, "sent", NOTIFIE);
    expect((await notif.envoiReussiDansLeJournal(id))?.toISOString()).toBe(NOTIFIE.toISOString());
    expect(await g.avenantAppelEnVigueur(a, NOTIFIE, prisma)).toBe(false);
    expect(await g.avenantAppelEnVigueur(a, new Date(NOTIFIE.getTime() + 1), prisma)).toBe(true);
    expect((await notif.constaterNotificationAppel(id))?.toISOString()).toBe(NOTIFIE.toISOString());
  });

  it("la date de notification est posée UNE SEULE FOIS dans la preuve", async () => {
    const a = await apporteur();
    const id = await ligne(a);
    await envoi(id, "sent", NOTIFIE);
    expect((await notif.constaterNotificationAppel(id))?.toISOString()).toBe(NOTIFIE.toISOString());
    // Un envoi réussi plus ancien apparaît ensuite (journal corrigé) : la date déjà posée ne bouge pas.
    await envoi(id, "sent", new Date("2026-12-01T09:01:00Z"));
    expect((await notif.constaterNotificationAppel(id))?.toISOString()).toBe(NOTIFIE.toISOString());
    const l = await prisma.teamPageAvenant.findUnique({ where: { id }, select: { preuve: true } });
    expect((l!.preuve as { notifieAt: string; version: string }).notifieAt).toBe(
      NOTIFIE.toISOString(),
    );
    expect((l!.preuve as { version: string }).version).toBe("option-appel-v1");
  });

  it("fin demandée par l'apporteur : en vigueur avant, plus après ; la preuve est complétée", async () => {
    const a = await apporteur();
    const id = await ligne(a, {
      preuve: { version: "option-appel-v1", notifieAt: NOTIFIE.toISOString() },
    });
    const fin = new Date("2026-12-15T12:00:00Z");
    const r = await prop.enregistrerFinAvenantAppel(
      a,
      { initiative: "apporteur", motif: "demande écrite" },
      fin,
    );
    expect(r.ok).toBe(true);
    const l = await prisma.teamPageAvenant.findUnique({ where: { id } });
    expect(l!.statut).toBe("retire");
    expect(l!.retireAt!.toISOString()).toBe(fin.toISOString());
    expect((l!.preuve as { notifieAt: string }).notifieAt).toBe(NOTIFIE.toISOString());
    expect((l!.preuve as { fin: { initiative: string } }).fin.initiative).toBe("apporteur");
    expect(await g.avenantAppelEnVigueur(a, new Date("2026-12-10"), prisma)).toBe(true);
    expect(await g.avenantAppelEnVigueur(a, fin, prisma)).toBe(false);
    expect(await g.avenantAppelEnVigueur(a, new Date("2026-12-20"), prisma)).toBe(false);
    // demandes-page-v1 accepté ne peut jamais finir ainsi.
    const b = await apporteur();
    await ligne(b, { version: "demandes-page-v1" });
    expect(
      (await prop.enregistrerFinAvenantAppel(b, { initiative: "apporteur", motif: "m" })).ok,
    ).toBe(false);
  });

  it("étanchéité : demandes-page-v1 n'active pas l'option d'appel, ni l'inverse", async () => {
    const v1 = await apporteur();
    await ligne(v1, {
      version: "demandes-page-v1",
      preuve: { notifieAt: NOTIFIE.toISOString() },
    });
    expect(await g.avenantAppelEnVigueur(v1, new Date("2026-12-10"), prisma)).toBe(false);
    expect(await depot.avenantPageAccepte(v1, new Date("2026-12-10"))).not.toBeNull();

    const appel = await apporteur();
    await ligne(appel, { preuve: { notifieAt: NOTIFIE.toISOString() } });
    expect(await g.avenantAppelEnVigueur(appel, new Date("2026-12-10"), prisma)).toBe(true);
    expect(await depot.avenantPageAccepte(appel, new Date("2026-12-10"))).toBeNull();
    expect(await depot.lireAvenantPage(appel)).toBeNull();
  });

  it("réception : appel_v4 seulement après la notification, et jamais interrupteur de réception éteint", async () => {
    const a = await apporteur();
    await ligne(a, { preuve: { notifieAt: NOTIFIE.toISOString() } });
    expect(await g.regimeDemande(a, new Date(NOTIFIE.getTime() - 1), prisma)).toBeNull();
    expect(await g.regimeDemande(a, new Date("2026-12-10"), prisma)).toBe("appel_v4");
    await prisma.siteSetting.update({
      where: { key: "equipe.appel_reception" },
      data: { value: { actif: false, depuis: null } },
    });
    (await import("@/server/equipe/interrupteurs")).viderCacheInterrupteursEquipe();
    expect(await g.regimeDemande(a, new Date("2026-12-10"), prisma)).toBeNull();
  });

  it("réception : sans `equipe.garde_demandes`, aucune offre ne naît (les e-mails seraient retenus)", async () => {
    const a = await apporteur();
    await ligne(a, { preuve: { notifieAt: NOTIFIE.toISOString() } });
    expect(await g.regimeDemande(a, new Date("2026-12-10"), prisma)).toBe("appel_v4");
    await prisma.siteSetting.update({
      where: { key: "equipe.garde_demandes" },
      data: { value: { actif: false, depuis: null } },
    });
    (await import("@/server/equipe/interrupteurs")).viderCacheInterrupteursEquipe();
    expect(await g.regimeDemande(a, new Date("2026-12-10"), prisma)).toBeNull();
  });

  it("n°5 : un envoi réussi sous l'ANCIEN nom de gabarit (texte de l'avenant 2.8) ne compte jamais comme notification", async () => {
    const a = await apporteur();
    const id = await ligne(a);
    await prisma.emailLog.create({
      data: {
        template: "apporteur-avenant-enregistre",
        recipient: `${TAG}@example.test`,
        status: "sent",
        jobId: notif.cleNotificationAppel(id, "1"),
        entityType: "ApporteurReseau",
        sentAt: NOTIFIE,
      },
    });
    expect(await notif.envoiReussiDansLeJournal(id)).toBeNull();
    expect(await g.avenantAppelEnVigueur(a, new Date("2026-12-10"), prisma)).toBe(false);
    // Rien n'est parti sous le bon nom : la console voit « absente » et propose de renvoyer.
    expect((await notif.etatNotificationAppel(id, { version: "option-appel-v1" })).etat).toBe(
      "absente",
    );
    // Sous le nom propre de la variante : la notification est faite.
    await envoi(id, "sent", NOTIFIE);
    expect(await g.avenantAppelEnVigueur(a, new Date("2026-12-10"), prisma)).toBe(true);
  });

  it("n°2 : une ligne `retire` dont la fin est dans le futur reste active ; échue, elle ne l'est plus", async () => {
    const a = await apporteur();
    const maintenant = new Date("2026-12-10T10:00:00Z");
    const id = await ligne(a, { statut: "retire" });
    await prisma.teamPageAvenant.update({
      where: { id },
      data: { retireAt: new Date("2026-12-20T00:00:00Z") },
    });
    expect((await depot.lireAvenantPageActif(a, maintenant))?.id).toBe(id);
    // Lu dans la transaction qui écrit (verrou de la fiche en première requête).
    const dansTx = await depot.sousVerrouApporteur(
      a,
      async (tx, instant) => (await depot.lireAvenantPageActif(a, instant, tx))?.id ?? null,
      maintenant,
    );
    expect(dansTx).toBe(id);
    expect(await depot.lireAvenantPageActif(a, new Date("2026-12-21T00:00:00Z"))).toBeNull();
    // Sans le filtre « fin future », une seconde proposition passerait l'index unique partiel.
    await expect(
      depot.creerPropositionPage({
        apporteurId: a,
        texte: TAG,
        texteSha256: "0".repeat(64),
        version: "demandes-page-v1",
      }),
    ).resolves.toBeDefined();
  });

  it("n°4 : version et empreinte du contrat rangées dans la proposition, relues à l'acceptation", async () => {
    const a = await apporteur();
    const { id } = await depot.creerPropositionPage({
      apporteurId: a,
      texte: TAG,
      texteSha256: "0".repeat(64),
      version: "option-appel-v1",
      preuve: { contrat: { version: "2.9", sha256: "c".repeat(64) } },
    });
    const l = await prisma.teamPageAvenant.findUnique({ where: { id }, select: { preuve: true } });
    expect(l!.preuve).toEqual({ contrat: { version: "2.9", sha256: "c".repeat(64) } });
    const courant = await prop.contratEnVigueurPourAppel(
      { id: a, signatureApporteur: { version: "2.9" } },
      "c".repeat(64),
      new Date("2026-12-10"),
    );
    expect(courant).toEqual({ version: "2.9", sha256: "c".repeat(64) });
    // Le contrat change (empreinte archivée différente) : la valeur courante n'est plus celle du remplissage.
    const change = await prop.contratEnVigueurPourAppel(
      { id: a, signatureApporteur: { version: "2.9" } },
      "d".repeat(64),
      new Date("2026-12-10"),
    );
    expect(change?.sha256).not.toBe("c".repeat(64));
    // Sans empreinte archivée : rien (la proposition est refusée).
    expect(
      await prop.contratEnVigueurPourAppel(
        { id: a, signatureApporteur: { version: "2.9" } },
        null,
        new Date("2026-12-10"),
      ),
    ).toBeNull();
  });

  it("n°6 : la fin du CONTRAT arrête la prise d'une offre non prise, comme la fin de l'avenant", async () => {
    const fini = await import("@/server/equipe/demandes/avenant-appel-fini");
    const a = await apporteur();
    await ligne(a, { preuve: { version: "option-appel-v1", notifieAt: NOTIFIE.toISOString() } });
    const date = new Date("2026-12-10T10:00:00Z");
    expect(await fini.avenantAppelFini(a, date, prisma)).toBe(false);
    // Préavis de résiliation encore en cours : l'avenant continue.
    await prisma.apporteurReseau.update({
      where: { id: a },
      data: { resilieAt: new Date("2026-12-20T00:00:00Z") },
    });
    expect(await fini.avenantAppelFini(a, date, prisma)).toBe(false);
    // Contrat terminé : fini, la prise est refusée.
    await prisma.apporteurReseau.update({
      where: { id: a },
      data: { resilieAt: new Date("2026-12-09T00:00:00Z") },
    });
    expect(await fini.avenantAppelFini(a, date, prisma)).toBe(true);
    // Un apporteur qui n'a jamais accepté l'avenant n'est pas concerné.
    const b = await apporteur();
    await prisma.apporteurReseau.update({
      where: { id: b },
      data: { resilieAt: new Date("2026-12-09T00:00:00Z") },
    });
    expect(await fini.avenantAppelFini(b, date, prisma)).toBe(false);
  });

  it("n°12 : course « acceptation contre retrait » : une seule écriture passe, jamais les deux", async () => {
    for (let i = 0; i < 5; i++) {
      const a = await apporteur();
      const id = await ligne(a, { statut: "propose", accepteAt: null, preuve: null });
      const r = await Promise.allSettled([
        depot.changerStatutPage(id, "propose", "accepte", { version: "option-appel-v1" }),
        depot.changerStatutPage(id, "propose", "retire", { version: "option-appel-v1" }),
      ]);
      expect(r.filter((x) => x.status === "fulfilled")).toHaveLength(1);
      const l = await prisma.teamPageAvenant.findUnique({ where: { id } });
      expect(["accepte", "retire"]).toContain(l!.statut);
      // Le statut final est celui de la seule écriture réussie, avec SA date et pas l'autre.
      if (l!.statut === "accepte") {
        expect(l!.accepteAt).not.toBeNull();
        expect(l!.retireAt).toBeNull();
      } else {
        expect(l!.retireAt).not.toBeNull();
      }
    }
  });

  // ---------------------------------------------------------------------------------------------------------
  // A4 : l'acceptation (`deciderAvenantAppel`) en vraie base : verrou, avenant de contrat pendant l'acceptation,
  // deux acceptations simultanées.
  // ---------------------------------------------------------------------------------------------------------
  const SHA_CONTRAT = "c".repeat(64);

  /** Une proposition réelle (texte rempli, empreinte juste, contrat 2.9 rangé) et le dossier que la page lirait. */
  async function propositionAAccepter(): Promise<{
    a: string;
    ligneId: string;
    empreinte: string;
  }> {
    const a = await apporteur();
    const texte = texteAppel.remplirPropositionAppel({
      societeIdentite: "Société d'essai",
      apporteurPartie: "Prénom NOM",
      apporteurStatut: "entrepreneur individuel",
      apporteurSiren: "100 000 009",
      apporteurEtablissement: "dont le siège est 1 rue d'essai",
      apporteurRepresentant: ", agissant en son nom propre",
      versionSignee: "2.9",
      dateContresignature: "1 novembre 2026",
      contratSigneSha256: SHA_CONTRAT,
    });
    const empreinte = texteAppel.sha256TexteAppel(texte);
    const { id } = await depot.creerPropositionPage({
      apporteurId: a,
      texte,
      texteSha256: empreinte,
      version: "option-appel-v1",
      preuve: { contrat: { version: "2.9", sha256: SHA_CONTRAT } },
    });
    sortie.dossier = {
      id: a,
      restreint: false,
      statut: "signe",
      prenom: "Prénom",
      nom: "Nom",
      statutJuridique: "entrepreneur_individuel",
      siren: "100000009",
      adresse: "1 rue d'essai",
      contratSigneSha256: SHA_CONTRAT,
    };
    return { a, ligneId: id, empreinte };
  }

  const decider = (a: string, empreinte: string) =>
    acceptation.deciderAvenantAppel({
      apporteurId: a,
      jeton: "jeton-essai",
      decision: "accepte",
      cases: texteAppel.CASES_AVENANT_APPEL.map((c) => c.cle),
      ipHash: null,
      userAgent: null,
      empreinteLue: empreinte,
    });

  const statutDe = async (id: string) =>
    (await prisma.teamPageAvenant.findUnique({ where: { id }, select: { statut: true } }))!.statut;

  /** Un avenant de CONTRAT enregistré et déjà en vigueur (version 2.11, autre empreinte) : le contrat a changé. */
  async function enregistrerAvenantDeContrat(apporteurId: string, db: typeof prisma = prisma) {
    await db.apporteurAvenant.create({
      data: {
        apporteurId,
        numero: 1,
        versionCible: "2.11",
        versionDepart: "2.9",
        texteAvenant: TAG,
        texteAvenantSha256: "a".repeat(64),
        texteContratSha256: "e".repeat(64),
        statut: "enregistre",
        enregistreAt: new Date(Date.now() - 3 * 86_400_000),
      },
    });
  }

  it("A4 · verrou : l'acceptation attend la ligne verrouillée (`FOR UPDATE … ::uuid`), puis passe une fois libérée", async () => {
    const { a, ligneId, empreinte } = await propositionAAccepter();
    let liberer!: () => void;
    const tenu = new Promise<void>((r) => (liberer = r));
    let verrouPris!: () => void;
    const pris = new Promise<void>((r) => (verrouPris = r));
    const detenteur = prisma.$transaction(
      async (tx) => {
        await tx.$queryRaw`SELECT "id" FROM "team_page_avenants" WHERE "id" = ${ligneId}::uuid FOR UPDATE`;
        verrouPris();
        await tenu;
      },
      { timeout: 30_000 },
    );
    await pris;

    let fini = false;
    const decision = decider(a, empreinte).then((r) => {
      fini = true;
      return r;
    });
    // La transaction de l'acceptation est bloquée sur le verrou : rien n'est rendu, rien n'est écrit. Ce qui attend est
    // bien la requête de verrou posée en PREMIER (et non l'écriture qui suit) : lu dans l'activité de la base.
    let enAttente = 0;
    for (let i = 0; i < 30 && enAttente === 0; i++) {
      await new Promise((r) => setTimeout(r, 100));
      const l = await prisma.$queryRaw<{ n: bigint }[]>`
        SELECT count(*)::bigint AS n FROM pg_stat_activity
        WHERE wait_event_type = 'Lock' AND query LIKE '%FOR UPDATE%' AND query LIKE '%team_page_avenants%'`;
      enAttente = Number(l[0]?.n ?? 0);
    }
    expect(enAttente).toBeGreaterThanOrEqual(1);
    expect(fini).toBe(false);
    expect(await statutDe(ligneId)).toBe("propose");

    liberer();
    await detenteur;
    expect(await decision).toEqual({ ok: true, statut: "accepte" });
    expect(await statutDe(ligneId)).toBe("accepte");
    expect(sortie.envois).toHaveLength(1);
  });

  it("A4 · avenant de contrat enregistré pendant l'acceptation : refus `contrat_change`, rien d'écrit, une alerte, aucune notification", async () => {
    const { a, ligneId, empreinte } = await propositionAAccepter();
    // L'avenant de contrat est validé APRÈS les contrôles d'avant la transaction et AVANT son verrou : seule la
    // relecture dans la transaction peut le voir.
    const original = prisma.$transaction.bind(prisma);
    const espion = vi
      .spyOn(prisma, "$transaction")
      .mockImplementationOnce(((...args: unknown[]) =>
        enregistrerAvenantDeContrat(a).then(() =>
          (original as (...x: unknown[]) => unknown)(...args),
        )) as never);
    try {
      const r = await decider(a, empreinte);
      expect(r).toMatchObject({
        ok: false,
        raison: "refus",
        message: acceptation.LIBELLE_REFUS_AVENANT_APPEL.contrat_change,
      });
    } finally {
      espion.mockRestore();
    }
    expect(await statutDe(ligneId)).toBe("propose");
    expect(sortie.alertes).toEqual([a]);
    expect(sortie.envois).toHaveLength(0);
    const l = await prisma.teamPageAvenant.findUnique({
      where: { id: ligneId },
      select: { accepteAt: true },
    });
    expect(l!.accepteAt).toBeNull();
  });

  it("A4 · avenant de contrat validé pendant que la ligne est verrouillée (après la prise de vue) : l'acceptation le précède, résultat cohérent", async () => {
    const { a, ligneId, empreinte } = await propositionAAccepter();
    let liberer!: () => void;
    const tenu = new Promise<void>((r) => (liberer = r));
    let verrouPris!: () => void;
    const pris = new Promise<void>((r) => (verrouPris = r));
    const detenteur = prisma.$transaction(
      async (tx) => {
        await tx.$queryRaw`SELECT "id" FROM "team_page_avenants" WHERE "id" = ${ligneId}::uuid FOR UPDATE`;
        verrouPris();
        await tenu;
      },
      { timeout: 30_000 },
    );
    await pris;
    const decision = decider(a, empreinte);
    await new Promise((r) => setTimeout(r, 1_000));
    await enregistrerAvenantDeContrat(a); // validé pendant l'attente du verrou
    liberer();
    await detenteur;
    // Le contrôle de la transaction a pris sa vue avant l'avenant : l'acceptation le précède. Dans tous les cas le
    // résultat est cohérent : soit acceptée (et notifiée une fois), soit refusée sans rien écrire.
    const r = await decision;
    if (r.ok) {
      expect(await statutDe(ligneId)).toBe("accepte");
      expect(sortie.envois).toHaveLength(1);
    } else {
      expect(r.message).toBe(acceptation.LIBELLE_REFUS_AVENANT_APPEL.contrat_change);
      expect(await statutDe(ligneId)).toBe("propose");
      expect(sortie.envois).toHaveLength(0);
    }
  });

  /**
   * Pose `pendant` APRÈS les contrôles d'avant la transaction et AVANT sa première requête (le verrou) : sous
   * Serializable la vue de la transaction naît à cette première requête, donc seule la relecture faite avec `tx`
   * peut voir ce qui est posé là. (Posé pendant l'attente d'un verrou déjà tenu, il serait après la vue : l'acceptation
   * le précède, c'est le cas du test précédent.)
   */
  async function accepterAvecPoseAvantLeVerrou(
    a: string,
    empreinte: string,
    pendant: () => Promise<unknown>,
  ) {
    const original = prisma.$transaction.bind(prisma);
    const espion = vi
      .spyOn(prisma, "$transaction")
      .mockImplementationOnce(((...args: unknown[]) =>
        pendant().then(() => (original as (...x: unknown[]) => unknown)(...args))) as never);
    try {
      return await decider(a, empreinte);
    } finally {
      espion.mockRestore();
    }
  }

  /** Tient la ligne verrouillée, lance l'acceptation, attend qu'elle soit bloquée sur le verrou, attend `ms`, libère. */
  async function accepterApresAttenteDuVerrou(
    a: string,
    ligneId: string,
    empreinte: string,
    ms: number,
  ) {
    let liberer!: () => void;
    const tenu = new Promise<void>((r) => (liberer = r));
    let verrouPris!: () => void;
    const pris = new Promise<void>((r) => (verrouPris = r));
    const detenteur = prisma.$transaction(
      async (tx) => {
        await tx.$queryRaw`SELECT "id" FROM "team_page_avenants" WHERE "id" = ${ligneId}::uuid FOR UPDATE`;
        verrouPris();
        await tenu;
      },
      { timeout: 30_000 },
    );
    await pris;
    const decision = decider(a, empreinte);
    await new Promise((r) => setTimeout(r, ms));
    liberer();
    await detenteur;
    return decision;
  }

  async function verifierRefusNonEligible(r: Awaited<ReturnType<typeof decider>>, ligneId: string) {
    expect(r).toMatchObject({
      ok: false,
      raison: "refus",
      message: acceptation.LIBELLE_REFUS_AVENANT_APPEL.non_eligible,
    });
    expect(await statutDe(ligneId)).toBe("propose");
    expect(sortie.envois).toHaveLength(0);
    expect(sortie.alertes).toHaveLength(0);
    const l = await prisma.teamPageAvenant.findUnique({
      where: { id: ligneId },
      select: { accepteAt: true },
    });
    expect(l!.accepteAt).toBeNull();
  }

  it("A4 · retrait posé entre les contrôles et le verrou de la ligne : refus « non éligible », ligne restée `propose`, aucune notification", async () => {
    const { a, ligneId, empreinte } = await propositionAAccepter();
    const r = await accepterAvecPoseAvantLeVerrou(a, empreinte, () =>
      prisma.apporteurReseauRetrait.create({ data: { apporteurId: a, motif: TAG } }),
    );
    await verifierRefusNonEligible(r, ligneId);
  });

  it("A4 · résiliation en cours posée entre les contrôles et le verrou de la ligne : refus « non éligible », ligne restée `propose`, aucune notification", async () => {
    const { a, ligneId, empreinte } = await propositionAAccepter();
    const r = await accepterAvecPoseAvantLeVerrou(a, empreinte, () =>
      prisma.apporteurResiliation.create({
        data: {
          apporteurId: a,
          initiative: "societe",
          fondement: "11.1",
          notifieeLe: new Date(),
          effetLe: new Date(Date.now() + 30 * 86_400_000),
          parId: TAG,
        },
      }),
    );
    await verifierRefusNonEligible(r, ligneId);
  });

  it("A4 · une seule heure pour la preuve, le texte rempli et la colonne `accepteAt`, même après l'attente du verrou", async () => {
    const { a, ligneId, empreinte } = await propositionAAccepter();
    const r = await accepterApresAttenteDuVerrou(a, ligneId, empreinte, 1_200);
    expect(r).toEqual({ ok: true, statut: "accepte" });
    const l = await prisma.teamPageAvenant.findUnique({
      where: { id: ligneId },
      select: { accepteAt: true, preuve: true },
    });
    const preuve = l!.preuve as { accepteAt: string; texteRempli: string };
    expect(l!.accepteAt).not.toBeNull();
    expect(preuve.accepteAt).toBe(l!.accepteAt!.toISOString());
    const dateTexte = (
      await import("@/features/apporteurs-reseau/signature-regles")
    ).dateHeureParis(l!.accepteAt!);
    expect(preuve.texteRempli).toContain(dateTexte);
  });

  it("A4 · deux acceptations simultanées : une seule acceptation, une seule notification, « ok » pour les deux", async () => {
    for (let i = 0; i < 3; i++) {
      sortie.envois.length = 0;
      const { a, ligneId, empreinte } = await propositionAAccepter();
      const [r1, r2] = await Promise.all([decider(a, empreinte), decider(a, empreinte)]);
      expect(r1).toEqual({ ok: true, statut: "accepte" });
      expect(r2).toEqual({ ok: true, statut: "accepte" });
      expect(await statutDe(ligneId)).toBe("accepte");
      expect(
        await prisma.teamPageAvenant.count({
          where: { apporteurId: a, version: "option-appel-v1", statut: "accepte" },
        }),
      ).toBe(1);
      expect(sortie.envois).toEqual([`apporteur-avenant-appel-enregistre:${a}`]);
    }
  });
});
