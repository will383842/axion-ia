/**
 * ÉCHÉANCE DES OFFRES ET OPTIONS D'APPEL (régime appel_v4) contre un VRAI Postgres.
 *
 *     DATABASE_URL=postgresql://…/axion_test pnpm exec vitest run --config vitest.integration.config.ts tests/integration/apporteurs/echeance-appel-postgres.spec.ts
 *
 * Sème ses propres lignes (SIREN fictifs, `informe` = `test-echeance-appel`) et les supprime. Sans `DATABASE_URL`, il
 * se SAUTE ; il refuse de tourner contre une base qui n'est pas jetable.
 */
// @vitest-environment node

import { randomUUID } from "node:crypto";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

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

describe.skipIf(!jetable)("échéance de l'appel sur Postgres réel", () => {
  let prisma: typeof import("@/lib/prisma").prisma;
  let e: typeof import("@/server/equipe/demandes/echeance-appel");
  let m: typeof import("@/features/apporteurs-reseau/option-appel");
  let ser: typeof import("@/features/apporteurs-reseau/serialisation");

  const TAG = "test-echeance-appel";
  const ids: string[] = [];
  const members: string[] = [];
  const sirens: string[] = [];
  let compteur = 0;
  const nouveauSiren = () => {
    const s = String(700_000_100 + compteur++ * 7);
    sirens.push(s);
    return s;
  };
  const L = new Date("2026-12-01T10:00:00.000Z");
  const heure = (d: Date) => () => d;

  async function semer(o: {
    siren: string | null;
    siret?: string | null;
    etat?: string | null;
    limite?: Date | null;
    garde?: Date | null;
    promesse?: Date | null;
    regime?: string | null;
    repriseAt?: Date | null;
    contact?: string | null;
    rappelPersonneAt?: Date | null;
    fenetreRappelFinAt?: Date | null;
  }) {
    const id = randomUUID();
    const memberId = randomUUID();
    ids.push(id);
    members.push(memberId);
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
    await prisma.teamMemberDemande.create({
      data: {
        id,
        submissionId: randomUUID(),
        memberId,
        informe: TAG,
        siren: o.siren,
        siret: o.siret === undefined ? (o.siren ? `${o.siren}00011` : null) : o.siret,
        apporteurId: randomUUID(),
        regime: o.regime === undefined ? "appel_v4" : o.regime,
        appelEtat: o.etat === undefined ? "option" : o.etat,
        appelJusquAt: o.limite === undefined ? L : o.limite,
        gardeJusquAt: o.garde ?? null,
        promesseClientAt: o.promesse ?? null,
        repriseAt: o.repriseAt ?? null,
        appelContactId: o.contact ?? null,
        rappelPersonneAt: o.rappelPersonneAt ?? null,
        fenetreRappelFinAt: o.fenetreRappelFinAt ?? null,
      },
    });
    return id;
  }
  const lire = (id: string) => prisma.teamMemberDemande.findUniqueOrThrow({ where: { id } });
  const prises = (siren: string) => prisma.priseEnChargeSociete.findMany({ where: { siren } });
  const traces = (id: string, action: string) =>
    prisma.teamMemberEvent.findMany({
      where: { action, details: { path: ["demandeId"], equals: id } },
    });

  beforeAll(async () => {
    ({ prisma } = await import("@/lib/prisma"));
    e = await import("@/server/equipe/demandes/echeance-appel");
    m = await import("@/features/apporteurs-reseau/option-appel");
    ser = await import("@/features/apporteurs-reseau/serialisation");
  });

  afterAll(async () => {
    if (!prisma) return;
    await prisma.teamMemberEvent.deleteMany({ where: { memberId: { in: members } } });
    await prisma.teamMemberDemande.deleteMany({ where: { informe: TAG } });
    await prisma.priseEnChargeSociete.deleteMany({ where: { siren: { in: sirens } } });
    await prisma.teamMember.deleteMany({ where: { id: { in: members } } });
    await prisma.$disconnect();
  });

  it("limite moins 1 ms : rien n'est écrit (l'heure est relue DANS la transaction)", async () => {
    const siren = nouveauSiren();
    const id = await semer({ siren });
    // Le passage a vu l'échéance (maintenant = limite), mais l'heure relue dedans est 1 ms AVANT la limite.
    const r = await e.passerEcheancesAppel(L, prisma, {
      ...e.DEPENDANCES_ECHEANCE,
      heure: heure(new Date(L.getTime() - 1)),
    });
    expect(r.reprises).toBe(0);
    const l = await lire(id);
    expect(l.repriseAt).toBeNull();
    expect(l.appelEtat).toBe("option");
    expect(await prises(siren)).toHaveLength(0);
  });

  it("limite exacte et limite plus 1 ms : reprise datée de la LIMITE, prise en charge datée de la limite, état « echue »", async () => {
    for (const delta of [0, 1]) {
      const siren = nouveauSiren();
      const id = await semer({ siren });
      const t = new Date(L.getTime() + delta);
      const r = await e.passerEcheancesAppel(t, prisma, {
        ...e.DEPENDANCES_ECHEANCE,
        heure: heure(t),
      });
      expect(r.reprises).toBeGreaterThanOrEqual(1);
      const l = await lire(id);
      expect(l.repriseAt?.toISOString()).toBe(L.toISOString());
      expect(l.repriseMotif).toBe("appel_echu");
      expect(l.reprisePar).toBe("systeme");
      expect(l.appelEtat).toBe("echue");
      const p = await prises(siren);
      expect(p).toHaveLength(1);
      expect(p[0]!.enregistreeAt.toISOString()).toBe(L.toISOString());
      expect((await traces(id, "demande.reprise")).length).toBe(1);
    }
  });

  it("l'entreprise a appelé : la réserve des vérifications (art. 3.5) ne bloque pas la prise en charge", async () => {
    const siren = nouveauSiren();
    const apporteurId = randomUUID();
    await prisma.apporteurVerification.create({
      data: {
        apporteurId,
        origine: "verifier",
        siren,
        siret: `${siren}00011`,
        reponse: "disponible",
        verifieeAt: new Date(L.getTime() - 86_400_000),
      },
    });
    await semer({ siren });
    await e.passerEcheancesAppel(L, prisma, { ...e.DEPENDANCES_ECHEANCE, heure: heure(L) });
    expect(await prises(siren)).toHaveLength(1);
    await prisma.apporteurVerification.deleteMany({ where: { apporteurId } });
  });

  it("une offre sans option (appel_etat vide) échoit sur garde_jusqu_at", async () => {
    const siren = nouveauSiren();
    const g = new Date("2026-12-02T09:00:00.000Z");
    const id = await semer({
      siren,
      etat: null,
      limite: null,
      garde: g,
      promesse: new Date(g.getTime() - 3_600_000),
    });
    const t = new Date(g.getTime() + 5);
    await e.passerEcheancesAppel(t, prisma, { ...e.DEPENDANCES_ECHEANCE, heure: heure(t) });
    const l = await lire(id);
    expect(l.repriseAt?.toISOString()).toBe(g.toISOString());
    expect(l.appelEtat).toBe("echue");
    expect(await prises(siren)).toHaveLength(1);
  });

  it("lignes garde_v3, sans régime, déjà reprises, avec contact ou rappel : inchangées", async () => {
    const t = new Date(L.getTime() + 60_000);
    const a = await semer({ siren: nouveauSiren(), regime: "garde_v3", etat: null, garde: L });
    const b = await semer({ siren: nouveauSiren(), regime: null, etat: null, garde: L });
    const c = await semer({ siren: nouveauSiren(), repriseAt: new Date(L.getTime() - 1000) });
    const d = await semer({ siren: nouveauSiren(), contact: randomUUID() });
    const f = await semer({ siren: nouveauSiren(), rappelPersonneAt: L });
    await e.passerEcheancesAppel(t, prisma, { ...e.DEPENDANCES_ECHEANCE, heure: heure(t) });
    for (const id of [a, b, d, f]) expect((await lire(id)).repriseAt).toBeNull();
    expect((await lire(c)).repriseMotif).toBeNull();
    expect((await lire(d)).appelEtat).toBe("option");
  });

  it("contact et échéance simultanés : jamais les deux", async () => {
    for (let i = 0; i < 4; i++) {
      const siren = nouveauSiren();
      const id = await semer({ siren });
      const t = new Date(L.getTime() + 1);
      const contact = ser.avecRelanceSerialisation(() =>
        prisma.$transaction(
          async (tx) => {
            await m.verrouillerDemande(tx, { siren, demandeId: id, avecDemande: true });
            return tx.teamMemberDemande.updateMany({
              where: { id, repriseAt: null, appelContactId: null },
              data: { appelContactId: randomUUID(), rappelPersonneAt: t },
            });
          },
          { isolationLevel: "Serializable" },
        ),
      );
      await Promise.all([
        contact,
        e.passerEcheancesAppel(t, prisma, { ...e.DEPENDANCES_ECHEANCE, heure: heure(t) }),
      ]);
      const l = await lire(id);
      expect(!!l.repriseAt && !!l.appelContactId).toBe(false);
      // Le gagnant est complet : soit la reprise ET la prise en charge, soit le contact et rien d'autre.
      expect((await prises(siren)).length).toBe(l.repriseAt ? 1 : 0);
    }
  });

  it("deux passages simultanés : une seule reprise, une seule prise en charge", async () => {
    const siren = nouveauSiren();
    const id = await semer({ siren });
    const t = new Date(L.getTime() + 1);
    const dep = { ...e.DEPENDANCES_ECHEANCE, heure: heure(t) };
    const [a, b] = await Promise.all([
      e.passerEcheancesAppel(t, prisma, dep),
      e.passerEcheancesAppel(t, prisma, dep),
    ]);
    expect(await prises(siren)).toHaveLength(1);
    expect((await traces(id, "demande.reprise")).length).toBe(1);
    expect(a.reprises + b.reprises).toBeGreaterThanOrEqual(1);
    expect((await lire(id)).appelEtat).toBe("echue");
  });

  it("panne au milieu : rien n'est écrit, et le passage suivant reprend", async () => {
    const siren = nouveauSiren();
    const id = await semer({ siren });
    const t = new Date(L.getTime() + 1);
    const r = await e.passerEcheancesAppel(t, prisma, {
      heure: heure(t),
      priseEnCharge: async () => {
        throw new Error("panne simulée");
      },
    });
    expect(r.reprises).toBe(0);
    const l = await lire(id);
    expect(l.repriseAt).toBeNull();
    expect(l.repriseMotif).toBeNull();
    expect(l.appelEtat).toBe("option");
    expect(await prises(siren)).toHaveLength(0);
    expect(await traces(id, "demande.reprise")).toHaveLength(0);
    await e.passerEcheancesAppel(t, prisma, { ...e.DEPENDANCES_ECHEANCE, heure: heure(t) });
    expect((await lire(id)).appelEtat).toBe("echue");
    expect(await prises(siren)).toHaveLength(1);
  });

  it("occupation née APRÈS la limite : la reprise reste, aucune seconde occupation, trace du refus", async () => {
    const siren = nouveauSiren();
    const id = await semer({ siren });
    // Un autre occupant (prise en charge) s'est installé une heure après la limite, avant le passage.
    const apres = new Date(L.getTime() + 3_600_000);
    await prisma.priseEnChargeSociete.create({
      data: {
        siren,
        siret: null,
        enregistreeAt: apres,
        reserveeJusquAt: new Date(apres.getTime() + 60 * 86_400_000),
        parId: "autre",
        motif: "test",
      },
    });
    const t = new Date(L.getTime() + 2 * 3_600_000);
    const premier = await e.passerEcheancesAppel(t, prisma, {
      ...e.DEPENDANCES_ECHEANCE,
      heure: heure(t),
    });
    expect(premier.repares).toBe(0); // un refus tracé n'est pas une réparation
    const l = await lire(id);
    expect(l.repriseAt?.toISOString()).toBe(L.toISOString());
    expect(l.appelEtat).toBe("echue");
    expect(await prises(siren)).toHaveLength(1); // seulement l'occupant d'avant
    expect((await traces(id, "demande.prise_en_charge_refusee")).length).toBe(1);
    // Rejoué : la trace du refus empêche toute recréation.
    await e.passerEcheancesAppel(t, prisma, { ...e.DEPENDANCES_ECHEANCE, heure: heure(t) });
    expect(await prises(siren)).toHaveLength(1);
    expect((await traces(id, "demande.prise_en_charge_refusee")).length).toBe(1);
  });

  it("sans SIREN : reprise sans prise en charge", async () => {
    const id = await semer({ siren: null, siret: null });
    const t = new Date(L.getTime() + 1);
    await e.passerEcheancesAppel(t, prisma, { ...e.DEPENDANCES_ECHEANCE, heure: heure(t) });
    const l = await lire(id);
    expect(l.repriseAt?.toISOString()).toBe(L.toISOString());
    expect(l.appelEtat).toBe("echue");
  });

  it("nouvelle option acceptée après l'échéance : l'index unique est libéré", async () => {
    const siren = nouveauSiren();
    const siret = `${siren}00011`;
    await semer({ siren, siret });
    // Avant le passage, l'option échue GARDE la place.
    await expect(semer({ siren, siret })).rejects.toMatchObject({ code: "P2002" });
    const t = new Date(L.getTime() + 1);
    await e.passerEcheancesAppel(t, prisma, { ...e.DEPENDANCES_ECHEANCE, heure: heure(t) });
    // Après : un autre établissement du même SIREN n'est pas concerné, et le SIRET lui-même est libre côté index.
    await expect(
      semer({ siren, siret, limite: new Date(L.getTime() + 86_400_000) }),
    ).resolves.toBeTruthy();
  });

  it("réparation : ligne échue sans prise en charge ni refus → recréée datée de la limite ; jouée deux fois, une seule", async () => {
    const siren = nouveauSiren();
    const id = await semer({
      siren,
      etat: "echue",
      limite: L,
      repriseAt: L,
    });
    await prisma.teamMemberDemande.update({
      where: { id },
      data: { repriseMotif: "appel_echu", reprisePar: "systeme" },
    });
    const t = new Date(L.getTime() + 3_600_000);
    const dep = { ...e.DEPENDANCES_ECHEANCE, heure: heure(t) };
    const a = await e.reparerPrisesEnChargeAppel(t, prisma, dep);
    const b = await e.reparerPrisesEnChargeAppel(t, prisma, dep);
    expect(a.repares).toBe(1);
    expect(b.repares).toBe(0);
    const p = await prises(siren);
    expect(p).toHaveLength(1);
    expect(p[0]!.enregistreeAt.toISOString()).toBe(L.toISOString());
  });

  it("heure relue à CHAQUE essai : un conflit rejoué voit l'heure du second essai (limite − 1 ms, puis limite + 1 ms)", async () => {
    const siren = nouveauSiren();
    const id = await semer({ siren });
    let appels = 0;
    let transactions = 0;
    const db = {
      teamMemberDemande: prisma.teamMemberDemande,
      $queryRaw: prisma.$queryRaw.bind(prisma),
      // Le premier essai va jusqu'au bout puis échoue en conflit (annulé en entier) ; le second réussit.
      $transaction: async (fn: (tx: never) => Promise<unknown>, o?: never) => {
        transactions += 1;
        if (transactions > 1) return prisma.$transaction(fn as never, o);
        return prisma.$transaction(async (tx) => {
          await fn(tx as never);
          throw Object.assign(new Error("conflit simulé"), { code: "P2034" });
        }, o);
      },
    } as unknown as Parameters<typeof e.passerEcheancesAppel>[1];
    const r = await e.passerEcheancesAppel(new Date(L.getTime() + 1), db, {
      ...e.DEPENDANCES_ECHEANCE,
      heure: () => new Date(L.getTime() + (++appels === 1 ? -1 : 1)),
    });
    expect(transactions).toBe(2);
    expect(r.reprises).toBe(1);
    expect((await lire(id)).repriseAt?.toISOString()).toBe(L.toISOString());
  });

  it("une panne sur une ligne n'arrête pas les suivantes : la seconde est reprise, une erreur neutre est rendue", async () => {
    const sirenA = nouveauSiren();
    const sirenB = nouveauSiren();
    const a = await semer({ siren: sirenA });
    const b = await semer({ siren: sirenB });
    const t = new Date(L.getTime() + 1);
    const r = await e.passerEcheancesAppel(t, prisma, {
      heure: heure(t),
      priseEnCharge: async (tx, siren, ...reste) => {
        if (siren === sirenA) throw new Error(`panne simulée ${sirenA}`);
        return e.DEPENDANCES_ECHEANCE.priseEnCharge(tx, siren, ...reste);
      },
    });
    expect(r.reprises).toBe(1);
    expect((await lire(a)).repriseAt).toBeNull();
    expect((await lire(b)).appelEtat).toBe("echue");
    // Le message d'origine (qui porte un SIREN) ne sort jamais : nom d'erreur seulement.
    expect(r.echecs).toHaveLength(1);
    expect(JSON.stringify([r.echecs[0]!.message, r.echecs[0]!.stack])).not.toContain(sirenA);
    // Nettoyage : la ligne A est reprise au passage suivant, hors de ce test.
    await e.passerEcheancesAppel(t, prisma, { ...e.DEPENDANCES_ECHEANCE, heure: heure(t) });
  });

  it("HORS INTERRUPTEUR : sans aucun réglage de garde, l'échéance, la prise en charge et la réparation tournent", async () => {
    await prisma.siteSetting.deleteMany({ where: { key: "equipe.garde_demandes" } });
    const siren = nouveauSiren();
    const id = await semer({ siren });
    const t = new Date(L.getTime() + 1);
    await e.passerEcheancesAppel(t, prisma, { ...e.DEPENDANCES_ECHEANCE, heure: heure(t) });
    expect((await lire(id)).appelEtat).toBe("echue");
    expect(await prises(siren)).toHaveLength(1);
  });

  it("sans promesse client (doublon jamais offert) : rendue à l'équipe à son heure limite, SANS prise en charge ni trace de refus", async () => {
    const siren = nouveauSiren();
    const g = new Date("2026-12-03T09:00:00.000Z");
    const id = await semer({ siren, etat: null, limite: null, garde: g, promesse: null });
    const t = new Date(g.getTime() + 5);
    // Avant l'heure limite : rien.
    await e.passerEcheancesAppel(new Date(g.getTime() - 1), prisma, {
      ...e.DEPENDANCES_ECHEANCE,
      heure: heure(new Date(g.getTime() - 1)),
    });
    expect((await lire(id)).repriseAt).toBeNull();
    const dep = { ...e.DEPENDANCES_ECHEANCE, heure: heure(t) };
    const r = await e.passerEcheancesAppel(t, prisma, dep);
    expect(r.sansOffre).toBeGreaterThanOrEqual(1);
    const l = await lire(id);
    expect(l.repriseAt?.toISOString()).toBe(g.toISOString());
    expect(l.repriseMotif).toBe("appel_sans_offre");
    expect(l.reprisePar).toBe("systeme");
    expect(l.appelEtat).toBeNull();
    expect(await prises(siren)).toHaveLength(0);
    expect(await traces(id, "demande.prise_en_charge_refusee")).toHaveLength(0);
    expect(await traces(id, "demande.reprise")).toHaveLength(1);
    // Rejoué, réparation comprise : toujours aucune prise en charge.
    await e.passerEcheancesAppel(t, prisma, dep);
    expect(await prises(siren)).toHaveLength(0);
  });

  it("réparation pré-filtrée : 2 lignes déjà réparées + 1 à réparer = UNE seule transaction", async () => {
    const t = new Date(L.getTime() + 3_600_000);
    const dep = { ...e.DEPENDANCES_ECHEANCE, heure: heure(t) };
    // Deux lignes échues proprement (prise en charge posée par l'échéance elle-même).
    for (let i = 0; i < 2; i++) await semer({ siren: nouveauSiren() });
    await e.passerEcheancesAppel(new Date(L.getTime() + 1), prisma, {
      ...e.DEPENDANCES_ECHEANCE,
      heure: heure(new Date(L.getTime() + 1)),
    });
    // Une troisième : échue, reprise écrite, prise en charge perdue.
    const siren = nouveauSiren();
    const id = await semer({ siren, etat: "echue", repriseAt: L });
    await prisma.teamMemberDemande.update({
      where: { id },
      data: { repriseMotif: "appel_echu", reprisePar: "systeme" },
    });
    let transactions = 0;
    const db = {
      teamMemberDemande: prisma.teamMemberDemande,
      $queryRaw: prisma.$queryRaw.bind(prisma),
      $transaction: (fn: never, o?: never) => {
        transactions += 1;
        return prisma.$transaction(fn, o);
      },
    } as unknown as Parameters<typeof e.reparerPrisesEnChargeAppel>[1];
    const r = await e.reparerPrisesEnChargeAppel(t, db, dep);
    expect(r.repares).toBe(1);
    expect(transactions).toBe(1);
    expect(await prises(siren)).toHaveLength(1);
    // Plus rien à faire : zéro transaction ouverte.
    transactions = 0;
    expect((await e.reparerPrisesEnChargeAppel(t, db, dep)).repares).toBe(0);
    expect(transactions).toBe(0);
  });

  it("orpheline (ni état ni heure limite) : reprise après 10 min datée de sa création, sans prise en charge, une seule fois", async () => {
    const siren = nouveauSiren();
    const id = await semer({ siren, etat: null, limite: null, garde: null });
    const cree = (await lire(id)).creeAt;
    // Avant 10 minutes : rien.
    const tot = new Date(cree.getTime() + 9 * 60_000);
    await e.passerEcheancesAppel(tot, prisma, { ...e.DEPENDANCES_ECHEANCE, heure: heure(tot) });
    expect((await lire(id)).repriseAt).toBeNull();
    // À 10 minutes : reprise, puis un second passage n'ajoute rien.
    const t = new Date(cree.getTime() + 10 * 60_000);
    const dep = { ...e.DEPENDANCES_ECHEANCE, heure: heure(t) };
    await e.passerEcheancesAppel(t, prisma, dep);
    await e.passerEcheancesAppel(t, prisma, dep);
    const l = await lire(id);
    expect(l.repriseAt?.toISOString()).toBe(cree.toISOString());
    expect(l.repriseMotif).toBe("appel_sans_offre");
    expect(l.appelEtat).toBeNull();
    expect(await prises(siren)).toHaveLength(0);
    expect(await traces(id, "demande.reprise")).toHaveLength(1);
    expect(await traces(id, "demande.prise_en_charge_refusee")).toHaveLength(0);
  });

  it("aucun écrivain existant de repriseAt n'atteint une ligne appel_v4", async () => {
    const [{ passerRepriseDemandes }, { reprendreSansFenetre }] = await Promise.all([
      import("@/server/equipe/demandes/reprise"),
      import("@/server/equipe/demandes/fenetre"),
    ]);
    const passe = new Date(L.getTime() - 86_400_000);
    const siren = nouveauSiren();
    const id = await semer({ siren, fenetreRappelFinAt: passe });
    await prisma.siteSetting.upsert({
      where: { key: "equipe.fenetre_rappel" },
      create: { key: "equipe.fenetre_rappel", value: { actif: true, depuis: null } },
      update: { value: { actif: true, depuis: null } },
    });
    await passerRepriseDemandes(new Date(L.getTime() + 1));
    await reprendreSansFenetre({ id, memberId: (await lire(id)).memberId }, L, true);
    const l = await lire(id);
    expect(l.repriseAt).toBeNull();
    expect(l.appelEtat).toBe("option");
    await prisma.siteSetting.deleteMany({ where: { key: "equipe.fenetre_rappel" } });
  });
});
