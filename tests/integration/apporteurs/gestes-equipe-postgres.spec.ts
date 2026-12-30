/**
 * GESTES DE L'ÉQUIPE (reprendre, ajouter le SIRET, ne plus relancer) contre un VRAI Postgres.
 *
 *     DATABASE_URL=postgresql://…/axion_test pnpm exec vitest run --config vitest.integration.config.ts tests/integration/apporteurs/gestes-equipe-postgres.spec.ts
 *
 * Sème ses propres lignes (SIREN fictifs, `informe` = `test-gestes-equipe`) et les supprime. Sans `DATABASE_URL`, il
 * se SAUTE ; il refuse de tourner contre une base qui n'est pas jetable.
 */
// @vitest-environment node

import { randomUUID } from "node:crypto";

import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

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

describe.skipIf(!jetable)("gestes de l'équipe sur Postgres réel", () => {
  let prisma: typeof import("@/lib/prisma").prisma;
  let g: typeof import("@/server/equipe/demandes/gestes-equipe");
  let luhnValid: typeof import("@/lib/siret").luhnValid;

  const TAG = "test-gestes-equipe";
  const demandes: string[] = [];
  const members: string[] = [];
  const soumissions: string[] = [];
  const apporteurs: string[] = [];
  const sirens: string[] = [];
  let compteur = 0;
  const T0 = new Date("2026-12-21T10:00:00.000Z");
  const chemin = (s: string) => `/fr/admin/${s}`;

  const nouveauSiren = () => {
    const s = String(710_000_100 + compteur++ * 13);
    sirens.push(s);
    return s;
  };
  /** Un SIRET à clé valide pour ce SIREN. */
  const siretDe = (siren: string, nic = "0001") => {
    for (let c = 0; c < 10; c++) if (luhnValid(`${siren}${nic}${c}`)) return `${siren}${nic}${c}`;
    throw new Error("aucune clé");
  };

  const ADMIN = { userId: "admin-1", role: "admin" };
  function deps(o: { role?: string; ouvert?: boolean } = {}) {
    const revalider = vi.fn();
    return {
      revalider,
      d: {
        session: async () => ({ userId: ADMIN.userId, role: o.role ?? ADMIN.role }),
        interrupteur: async () => o.ouvert ?? true,
        db: prisma as unknown as import("@/server/equipe/demandes/gestes-equipe").DbGestes,
        revalider,
        maintenant: () => T0,
      },
    };
  }

  async function semer(
    o: {
      siren?: string | null;
      siret?: string | null;
      regime?: string | null;
      etat?: string | null;
      promesse?: Date | null;
      garde?: Date | null;
      contact?: string | null;
      repriseAt?: Date | null;
      supprimee?: boolean;
      exclueAt?: Date | null;
      relance1At?: Date | null;
      presentationId?: string | null;
    } = {},
  ) {
    const id = randomUUID();
    const memberId = randomUUID();
    const submissionId = randomUUID();
    demandes.push(id);
    members.push(memberId);
    soumissions.push(submissionId);
    await prisma.teamMember.create({
      data: {
        id: memberId,
        slug: `${TAG}-${memberId}`,
        category: "test",
        firstName: "Test",
        jobTitle: "Test",
      },
    });
    await prisma.submission.create({
      data: {
        id: submissionId,
        type: "contact",
        companyName: "Société d'essai",
        contactName: "Alex Martin",
        contactEmail: `${submissionId}@exemple.invalid`,
        details: {},
        deletedAt: o.supprimee ? new Date(T0.getTime() - 60_000) : null,
      },
    });
    const siren = o.siren === undefined ? nouveauSiren() : o.siren;
    await prisma.teamMemberDemande.create({
      data: {
        id,
        submissionId,
        memberId,
        informe: TAG,
        apporteurId: randomUUID(),
        siren,
        siret: o.siret === undefined ? null : o.siret,
        regime: o.regime === undefined ? "appel_v4" : o.regime,
        appelEtat: o.etat === undefined ? null : o.etat,
        promesseClientAt: o.promesse ?? null,
        gardeJusquAt: o.garde ?? null,
        appelContactId: o.contact ?? null,
        repriseAt: o.repriseAt ?? null,
        campagneExclueAt: o.exclueAt ?? null,
        relance1At: o.relance1At ?? null,
        presentationId: o.presentationId ?? null,
      },
    });
    return { id, siren: siren as string, memberId };
  }
  const lire = (id: string) => prisma.teamMemberDemande.findUniqueOrThrow({ where: { id } });
  const traces = (id: string, action: string) =>
    prisma.teamMemberEvent.findMany({
      where: { action, details: { path: ["demandeId"], equals: id } },
    });
  const prises = (siren: string) => prisma.priseEnChargeSociete.findMany({ where: { siren } });

  beforeAll(async () => {
    ({ prisma } = await import("@/lib/prisma"));
    g = await import("@/server/equipe/demandes/gestes-equipe");
    ({ luhnValid } = await import("@/lib/siret"));
  });

  afterAll(async () => {
    if (!prisma) return;
    await prisma.teamMemberEvent.deleteMany({ where: { memberId: { in: members } } });
    await prisma.teamMemberDemande.deleteMany({ where: { informe: TAG } });
    await prisma.priseEnChargeSociete.deleteMany({ where: { siren: { in: sirens } } });
    await prisma.presentationEntreprise.deleteMany({ where: { apporteurId: { in: apporteurs } } });
    await prisma.apporteurReseau.deleteMany({ where: { id: { in: apporteurs } } });
    await prisma.submission.deleteMany({ where: { id: { in: soumissions } } });
    await prisma.teamMember.deleteMany({ where: { id: { in: members } } });
    await prisma.$disconnect();
  });

  // ───────────────────────── accès (communs aux trois gestes) ─────────────────────────

  it("rôle autre qu'administrateur ou interrupteur éteint : refus, rien d'écrit", async () => {
    const { id } = await semer();
    for (const geste of [
      (x: ReturnType<typeof deps>) => g.reprendreDemandeAppel({ demandeId: id }, x.d, chemin),
      (x: ReturnType<typeof deps>) => g.exclureDesRelances({ demandeId: id }, x.d, chemin),
      (x: ReturnType<typeof deps>) =>
        g.completerSiret({ demandeId: id, siret: "73282932000074" }, x.d, chemin),
    ]) {
      const role = deps({ role: "editor" });
      expect(await geste(role)).toMatchObject({ ok: false, code: "acces_refuse" });
      const eteint = deps({ ouvert: false });
      expect(await geste(eteint)).toMatchObject({ ok: false, code: "interrupteur_eteint" });
      expect(role.revalider).not.toHaveBeenCalled();
      expect(eteint.revalider).not.toHaveBeenCalled();
    }
    const l = await lire(id);
    expect(l.repriseAt).toBeNull();
    expect(l.siret).toBeNull();
    expect(l.campagneExclueAt).toBeNull();
  });

  it("l'interrupteur illisible vaut éteint", async () => {
    const { id } = await semer();
    const x = deps();
    const r = await g.reprendreDemandeAppel(
      { demandeId: id },
      {
        ...x.d,
        interrupteur: async () => {
          throw new Error("panne");
        },
      },
      chemin,
    );
    expect(r).toMatchObject({ ok: false, code: "interrupteur_eteint" });
  });

  it("saisie invalide : identifiant illisible, champ en trop", async () => {
    const x = deps();
    expect(await g.reprendreDemandeAppel({ demandeId: "x" }, x.d, chemin)).toMatchObject({
      code: "saisie_invalide",
    });
    expect(
      await g.exclureDesRelances({ demandeId: randomUUID(), en_trop: 1 }, x.d, chemin),
    ).toMatchObject({ code: "saisie_invalide" });
  });

  // ───────────────────────── 1. reprendre ─────────────────────────

  it("reprise : écrit repriseAt, motif will, état échu et la prise en charge dans la même transaction", async () => {
    const { id, siren, memberId } = await semer({ etat: "option" });
    const x = deps();
    const r = await g.reprendreDemandeAppel({ demandeId: id }, x.d, chemin);
    expect(r).toMatchObject({ ok: true, priseEnCharge: true });
    const l = await lire(id);
    expect(l.repriseAt?.toISOString()).toBe(T0.toISOString());
    expect(l.repriseMotif).toBe("will");
    expect(l.reprisePar).toBe("admin-1");
    expect(l.appelEtat).toBe("echue");
    const p = await prises(siren);
    expect(p).toHaveLength(1);
    expect(p[0]?.parId).toBe("admin-1");
    // Trace après la transaction : identifiants et codes seulement.
    const t = await traces(id, "demande.reprise");
    expect(t).toHaveLength(1);
    expect(t[0]?.memberId).toBe(memberId);
    expect(t[0]?.details).toEqual({ demandeId: id, motif: "will" });
    // La liste, la fiche et « À relancer » sont rafraîchies.
    expect(x.revalider).toHaveBeenCalledWith([
      "/fr/admin/collaborateurs/demandes",
      `/fr/admin/collaborateurs/demandes/${id}`,
      "/fr/admin/collaborateurs/demandes/a-relancer",
    ]);
  });

  it("reprise : la réserve des vérifications (art. 3.5) ne bloque pas, l'entreprise a appelé elle-même", async () => {
    const { id, siren } = await semer({ etat: "option" });
    const apporteurId = randomUUID();
    await prisma.apporteurVerification.create({
      data: {
        apporteurId,
        origine: "verifier",
        siren,
        siret: `${siren}00011`,
        reponse: "disponible",
        verifieeAt: new Date(T0.getTime() - 86_400_000),
      },
    });
    const r = await g.reprendreDemandeAppel({ demandeId: id }, deps().d, chemin);
    expect(r).toMatchObject({ ok: true, priseEnCharge: true });
    await prisma.apporteurVerification.deleteMany({ where: { apporteurId } });
  });

  it("reprise : l'option libérée laisse la place à une autre demande du même SIRET", async () => {
    const siren = nouveauSiren();
    const siret = siretDe(siren);
    const a = await semer({ siren, siret, etat: "option" });
    await g.reprendreDemandeAppel({ demandeId: a.id }, deps().d, chemin);
    await expect(
      semer({ siren, siret, etat: "option" }), // l'index partiel unique ne se heurte plus
    ).resolves.toBeTruthy();
  });

  it("reprise : refus contact_deja_note, deja_reprise, introuvable, autre régime, client déjà rappelé", async () => {
    const x = deps();
    const contact = await semer({ contact: randomUUID() });
    expect(await g.reprendreDemandeAppel({ demandeId: contact.id }, x.d, chemin)).toMatchObject({
      ok: false,
      code: "contact_deja_note",
    });
    const reprise = await semer({ repriseAt: T0 });
    expect(await g.reprendreDemandeAppel({ demandeId: reprise.id }, x.d, chemin)).toMatchObject({
      code: "deja_reprise",
    });
    expect(await g.reprendreDemandeAppel({ demandeId: randomUUID() }, x.d, chemin)).toMatchObject({
      code: "introuvable",
    });
    const autre = await semer({ regime: "garde_v3" });
    expect(await g.reprendreDemandeAppel({ demandeId: autre.id }, x.d, chemin)).toMatchObject({
      code: "autre_regime",
    });
    const sans = await semer({ regime: null });
    expect(await g.reprendreDemandeAppel({ demandeId: sans.id }, x.d, chemin)).toMatchObject({
      code: "autre_regime",
    });
    for (const i of [contact.id, reprise.id, autre.id, sans.id]) {
      expect((await lire(i)).repriseMotif).toBeNull();
    }
    expect(await traces(contact.id, "demande.reprise")).toHaveLength(0);
    expect(x.revalider).not.toHaveBeenCalled();
  });

  it("reprise sans entreprise identifiée : message exact, aucune prise en charge, rien d'autre écrit", async () => {
    const { id } = await semer({ siren: null, siret: null });
    const r = await g.reprendreDemandeAppel({ demandeId: id }, deps().d, chemin);
    expect(r).toEqual({
      ok: true,
      priseEnCharge: false,
      message: "Demande reprise. Aucune entreprise identifiée : ajoutez le SIRET.",
    });
    expect((await lire(id)).repriseAt).not.toBeNull();
    expect(await traces(id, "demande.prise_en_charge_refusee")).toHaveLength(0);
  });

  it("reprise : soumission effacée = refus, rien d'écrit", async () => {
    const { id } = await semer({ supprimee: true });
    expect(await g.reprendreDemandeAppel({ demandeId: id }, deps().d, chemin)).toMatchObject({
      code: "demande_effacee",
    });
    expect((await lire(id)).repriseAt).toBeNull();
  });

  it("reprise : entreprise déjà occupée = demande reprise, prise en charge refusée et tracée", async () => {
    const siren = nouveauSiren();
    await prisma.priseEnChargeSociete.create({
      data: {
        siren,
        siret: null,
        enregistreeAt: T0,
        reserveeJusquAt: new Date(T0.getTime() + 30 * 86_400_000),
        parId: "autre",
        motif: "essai",
      },
    });
    const { id } = await semer({ siren });
    const r = await g.reprendreDemandeAppel({ demandeId: id }, deps().d, chemin);
    expect(r).toMatchObject({ ok: true, priseEnCharge: false });
    expect((await lire(id)).repriseAt).not.toBeNull();
    expect(await prises(siren)).toHaveLength(1);
    expect(await traces(id, "demande.prise_en_charge_refusee")).toHaveLength(1);
  });

  it("reprise : une panne de la prise en charge n'écrit rien du tout (même transaction)", async () => {
    const { id, siren } = await semer({ etat: "option" });
    const x = deps();
    const base = prisma as unknown as import("@/server/equipe/demandes/gestes-equipe").DbGestes;
    const db = {
      ...base,
      teamMemberDemande: base.teamMemberDemande,
      teamMemberEvent: base.teamMemberEvent,
      $transaction: <T>(
        fn: (tx: never) => Promise<T>,
        o?: { isolationLevel: "Serializable" },
      ): Promise<T> =>
        (base.$transaction as (f: unknown, o?: unknown) => Promise<T>)(
          async (tx: Record<string, unknown>) =>
            fn({
              ...tx,
              priseEnChargeSociete: {
                create: async () => {
                  throw Object.assign(new Error("panne"), { code: "XX000" });
                },
              },
              // Les lectures de l'occupation restent celles de la vraie transaction.
              $queryRaw: (tx as { $queryRaw: unknown }).$queryRaw,
              $executeRaw: (tx as { $executeRaw: unknown }).$executeRaw,
              teamMemberDemande: tx["teamMemberDemande"],
              submission: tx["submission"],
              presentationEntreprise: tx["presentationEntreprise"],
              declarationEnAttente: tx["declarationEnAttente"],
              presentationEtablissement: tx["presentationEtablissement"],
              presentationReservation: tx["presentationReservation"],
            } as never),
          o,
        ),
    };
    const spy = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const r = await g.reprendreDemandeAppel({ demandeId: id }, { ...x.d, db: db as never }, chemin);
    spy.mockRestore();
    expect(r).toMatchObject({ ok: false, code: "erreur" });
    const l = await lire(id);
    expect(l.repriseAt).toBeNull();
    expect(l.appelEtat).toBe("option");
    expect(await prises(siren)).toHaveLength(0);
  });

  it("deux reprises en même temps : une seule écrit, l'autre est refusée, une seule prise en charge", async () => {
    const { id, siren } = await semer({ etat: "option" });
    const rs = await Promise.all([
      g.reprendreDemandeAppel({ demandeId: id }, deps().d, chemin),
      g.reprendreDemandeAppel({ demandeId: id }, deps().d, chemin),
    ]);
    expect(rs.filter((r) => r.ok)).toHaveLength(1);
    const refus = rs.find((r) => !r.ok);
    expect(refus).toMatchObject({
      ok: false,
      code: expect.stringMatching(/^(deja_reprise|conflit)$/),
    });
    expect(await prises(siren)).toHaveLength(1);
    expect(await traces(id, "demande.reprise")).toHaveLength(1);
  });

  // ───────────────────────── 2. ajouter le SIRET ─────────────────────────

  it("SIRET : écrit siret et origine équipe, ne crée ni présentation ni prise en charge", async () => {
    const { id, siren } = await semer();
    const siret = siretDe(siren);
    const x = deps();
    const r = await g.completerSiret(
      { demandeId: id, siret: ` ${siret.slice(0, 9)} ${siret.slice(9)} ` },
      x.d,
      chemin,
    );
    expect(r).toMatchObject({ ok: true });
    const l = await lire(id);
    expect(l.siret).toBe(siret);
    expect(l.siretOrigine).toBe("equipe");
    expect(l.presentationId).toBeNull();
    expect(l.appelEtat).toBeNull();
    expect(l.repriseAt).toBeNull();
    expect(await prises(siren)).toHaveLength(0);
    expect(await traces(id, "demande.siret_complete")).toHaveLength(1);
    expect(x.revalider).toHaveBeenCalledTimes(1);
    // Double envoi : sans effet, sans nouvelle trace ni rafraîchissement.
    const x2 = deps();
    expect(await g.completerSiret({ demandeId: id, siret }, x2.d, chemin)).toMatchObject({
      ok: true,
      deja: true,
    });
    expect(await traces(id, "demande.siret_complete")).toHaveLength(1);
    expect(x2.revalider).not.toHaveBeenCalled();
  });

  it("SIRET : forme ou clé fausse = siret_invalide, autre entreprise = autre_entreprise", async () => {
    const { id, siren } = await semer();
    const x = deps();
    for (const faux of [
      "",
      "123",
      "abcdefghijklmn",
      "00000000000000",
      `${siren}00019`.replace(/.$/, "0"),
    ]) {
      const r = await g.completerSiret({ demandeId: id, siret: faux }, x.d, chemin);
      // « 14 chiffres sans clé » peut tomber juste : on ne teste que les refus attendus.
      if (!luhnValid(faux) || faux.length !== 14 || /^(\d)\1+$/.test(faux))
        expect(r).toMatchObject({ ok: false, code: "siret_invalide" });
    }
    const autreSiren = nouveauSiren();
    expect((await lire(id)).siret).toBeNull();
    expect(x.revalider).not.toHaveBeenCalled();
    // Un SIRET valide mais d'une autre entreprise : code et texte dédiés, le SIREN en place n'est jamais remplacé.
    const autre = await g.completerSiret(
      { demandeId: id, siret: siretDe(autreSiren) },
      x.d,
      chemin,
    );
    expect(autre).toEqual({
      ok: false,
      code: "autre_entreprise",
      message: "Ce SIRET n'appartient pas à l'entreprise de la demande.",
    });
    const l = await lire(id);
    expect(l.siret).toBeNull();
    expect(l.siren).toBe(siren);
    expect(x.revalider).not.toHaveBeenCalled();
  });

  it("SIRET : la colonne siren, vide, est écrite dans le même geste", async () => {
    const { id } = await semer({ siren: null, siret: null });
    const siren = nouveauSiren();
    const siret = siretDe(siren);
    expect(await g.completerSiret({ demandeId: id, siret }, deps().d, chemin)).toMatchObject({
      ok: true,
    });
    const l = await lire(id);
    expect(l.siret).toBe(siret);
    expect(l.siren).toBe(siren);
    expect(l.siretOrigine).toBe("equipe");
  });

  it("SIRET sans SIREN : une option d'un autre apporteur sur l'entreprise entière = refus, rien d'écrit", async () => {
    const siren = nouveauSiren();
    // Option posée sur l'entreprise (sans SIRET), par une autre demande.
    await semer({ siren, siret: null, etat: "option" });
    const cible = await semer({ siren: null, siret: null });
    const x = deps();
    expect(
      await g.completerSiret({ demandeId: cible.id, siret: siretDe(siren) }, x.d, chemin),
    ).toMatchObject({ ok: false, code: "autre_demande" });
    const l = await lire(cible.id);
    expect(l.siret).toBeNull();
    expect(l.siren).toBeNull();
    expect(x.revalider).not.toHaveBeenCalled();
  });

  it("SIRET sans SIREN : une réservation vivante d'un autre apporteur sur ce SIREN = refus, rien d'écrit", async () => {
    const siren = nouveauSiren();
    const app = randomUUID();
    apporteurs.push(app);
    await prisma.apporteurReseau.create({
      data: {
        id: app,
        statut: "signe",
        prenom: "x",
        nom: "x",
        email: `${TAG}-${app}@example.invalid`,
        emailHash: `${TAG}-${app}`.padEnd(64, "0").slice(0, 64),
        siren: null,
      },
    });
    const pres = await prisma.presentationEntreprise.create({
      data: {
        apporteurId: app,
        siren,
        denomination: "Société d'essai",
        personneNom: "x",
        personneEmail: "x",
        recueAt: T0,
        statut: "reservee",
        protegeeJusquAt: null,
      },
    });
    await prisma.presentationReservation.create({
      data: {
        presentationId: pres.id,
        regle: "rendez_vous",
        reserveeJusquAt: new Date(T0.getTime() + 30 * 86_400_000),
      },
    });
    const cible = await semer({ siren: null, siret: null });
    const x = deps();
    try {
      expect(
        await g.completerSiret({ demandeId: cible.id, siret: siretDe(siren) }, x.d, chemin),
      ).toMatchObject({ ok: false, code: "deja_suivie" });
      const l = await lire(cible.id);
      expect(l.siret).toBeNull();
      expect(l.siren).toBeNull();
      expect(x.revalider).not.toHaveBeenCalled();
    } finally {
      await prisma.presentationReservation.deleteMany({ where: { presentationId: pres.id } });
    }
  });

  it("SIRET : un autre établissement du même SIREN, sans option sur celui-ci, est accepté (aucune contrainte d'unicité touchée)", async () => {
    const siren = nouveauSiren();
    await semer({ siren, siret: siretDe(siren, "0002"), etat: "option" });
    const cible = await semer({ siren: null, siret: null });
    expect(
      await g.completerSiret({ demandeId: cible.id, siret: siretDe(siren) }, deps().d, chemin),
    ).toMatchObject({ ok: true });
    expect((await lire(cible.id)).siren).toBe(siren);
  });

  it("SIRET : déjà posé par la ligne = siret_deja_pose", async () => {
    const siren = nouveauSiren();
    const { id } = await semer({ siren, siret: siretDe(siren, "0002") });
    expect(
      await g.completerSiret({ demandeId: id, siret: siretDe(siren) }, deps().d, chemin),
    ).toMatchObject({ code: "siret_deja_pose" });
  });

  it("SIRET : une autre demande vivante porte une option ou une offre sur ce SIRET = autre_demande", async () => {
    for (const portee of [
      { etat: "option" },
      { etat: "essai" },
      { etat: null, promesse: T0, garde: new Date(T0.getTime() + 3_600_000) },
    ]) {
      const siren = nouveauSiren();
      const siret = siretDe(siren);
      await semer({ siren, siret, ...portee });
      const cible = await semer({ siren, siret: null });
      const x = deps();
      expect(await g.completerSiret({ demandeId: cible.id, siret }, x.d, chemin)).toMatchObject({
        ok: false,
        code: "autre_demande",
      });
      expect((await lire(cible.id)).siret).toBeNull();
      expect(x.revalider).not.toHaveBeenCalled();
    }
  });

  it("SIRET : une autre demande REPRISE ne bloque pas", async () => {
    const siren = nouveauSiren();
    const siret = siretDe(siren);
    await semer({ siren, siret, etat: "echue", repriseAt: T0 });
    const cible = await semer({ siren, siret: null });
    expect(await g.completerSiret({ demandeId: cible.id, siret }, deps().d, chemin)).toMatchObject({
      ok: true,
    });
  });

  it("SIRET : entreprise déjà suivie par un apporteur = deja_suivie", async () => {
    const siren = nouveauSiren();
    const siret = siretDe(siren);
    const app = randomUUID();
    apporteurs.push(app);
    await prisma.apporteurReseau.create({
      data: {
        id: app,
        statut: "signe",
        prenom: "x",
        nom: "x",
        email: `${TAG}-${app}@example.invalid`,
        emailHash: `${TAG}-${app}`.padEnd(64, "0").slice(0, 64),
        siren: null,
      },
    });
    await prisma.presentationEntreprise.create({
      data: {
        apporteurId: app,
        siren,
        denomination: "Société d'essai",
        personneNom: "x",
        personneEmail: "x",
        recueAt: T0,
        statut: "confirmee",
        protegeeJusquAt: new Date(T0.getTime() + 30 * 86_400_000),
      },
    });
    const cible = await semer({ siren, siret: null });
    const x = deps();
    expect(await g.completerSiret({ demandeId: cible.id, siret }, x.d, chemin)).toMatchObject({
      ok: false,
      code: "deja_suivie",
    });
    expect((await lire(cible.id)).siret).toBeNull();
    expect(x.revalider).not.toHaveBeenCalled();
  });

  it("SIRET : option ou présentation déjà sur la demande = refus, rien d'écrit", async () => {
    const siren = nouveauSiren();
    const siret = siretDe(siren);
    const x = deps();
    for (const o of [{ etat: "option" }, { presentationId: randomUUID() }]) {
      const cible = await semer({ siren: nouveauSiren(), siret: null, ...o });
      const s = await lire(cible.id);
      const sr = siretDe(s.siren as string);
      expect(await g.completerSiret({ demandeId: cible.id, siret: sr }, x.d, chemin)).toMatchObject(
        {
          ok: false,
          code: "demande_engagee",
        },
      );
      expect((await lire(cible.id)).siret).toBeNull();
    }
    void siret;
  });

  it("SIRET : soumission effacée ou demande absente = refus", async () => {
    const { id, siren } = await semer({ supprimee: true });
    const x = deps();
    expect(
      await g.completerSiret({ demandeId: id, siret: siretDe(siren) }, x.d, chemin),
    ).toMatchObject({ code: "demande_effacee" });
    expect(
      await g.completerSiret({ demandeId: randomUUID(), siret: siretDe(siren) }, x.d, chemin),
    ).toMatchObject({ code: "introuvable" });
  });

  it("deux ajouts de SIRET en même temps : une écriture, l'autre est un rejeu sans effet", async () => {
    const { id, siren } = await semer();
    const siret = siretDe(siren);
    const rs = await Promise.all([
      g.completerSiret({ demandeId: id, siret }, deps().d, chemin),
      g.completerSiret({ demandeId: id, siret }, deps().d, chemin),
    ]);
    expect(rs.every((r) => r.ok)).toBe(true);
    expect(rs.filter((r) => r.ok && r.deja === true)).toHaveLength(1);
    expect(await traces(id, "demande.siret_complete")).toHaveLength(1);
  });

  it("reprise et ajout de SIRET en même temps sur la même demande : l'état final est cohérent", async () => {
    const { id, siren } = await semer();
    const siret = siretDe(siren);
    const rs = await Promise.all([
      g.reprendreDemandeAppel({ demandeId: id }, deps().d, chemin),
      g.completerSiret({ demandeId: id, siret }, deps().d, chemin),
    ]);
    expect(rs.every((r) => r.ok)).toBe(true);
    const l = await lire(id);
    expect(l.repriseAt).not.toBeNull();
    expect(l.siret).toBe(siret);
    expect(l.siretOrigine).toBe("equipe");
  });

  // ───────────────────────── 3. ne plus relancer ─────────────────────────

  it("exclusion : écrit les colonnes de campagne, sans opposition ni effacement", async () => {
    const relance = new Date("2026-12-10T09:00:00.000Z");
    const { id, siren } = await semer({ relance1At: relance });
    const x = deps();
    const oppositionsAvant = await prisma.emailOpposition.count();
    expect(await g.exclureDesRelances({ demandeId: id }, x.d, chemin)).toMatchObject({ ok: true });
    const l = await lire(id);
    expect(l.campagneExclueAt?.toISOString()).toBe(T0.toISOString());
    expect(l.campagneExclueMotif).toBe("equipe");
    expect(l.campagneExcluePar).toBe("admin-1");
    // Rien n'est effacé, aucune opposition posée.
    expect(l.relance1At?.toISOString()).toBe(relance.toISOString());
    expect(l.siren).toBe(siren);
    expect(await prisma.emailOpposition.count()).toBe(oppositionsAvant);
    expect(await traces(id, "demande.exclue_des_relances")).toHaveLength(1);
    expect(x.revalider).toHaveBeenCalledTimes(1);
    // Double envoi (même motif « equipe ») : succès « déjà fait », aucune réécriture.
    const x2 = deps();
    const r = await g.exclureDesRelances(
      { demandeId: id },
      { ...x2.d, maintenant: () => new Date(T0.getTime() + 5000) },
      chemin,
    );
    expect(r).toMatchObject({ ok: true, deja: true });
    expect((await lire(id)).campagneExclueAt?.toISOString()).toBe(T0.toISOString());
    expect(await traces(id, "demande.exclue_des_relances")).toHaveLength(1);
    expect(x2.revalider).not.toHaveBeenCalled();
  });

  it("exclusion : déjà écartée par une opposition ou un effacement = refus, motif gardé", async () => {
    const { id } = await semer({ exclueAt: T0 });
    await prisma.teamMemberDemande.update({
      where: { id },
      data: { campagneExclueMotif: "opposition" },
    });
    expect(await g.exclureDesRelances({ demandeId: id }, deps().d, chemin)).toMatchObject({
      code: "deja_exclue",
    });
    expect((await lire(id)).campagneExclueMotif).toBe("opposition");
  });

  it("exclusion : soumission effacée ou demande absente = refus", async () => {
    const { id } = await semer({ supprimee: true });
    expect(await g.exclureDesRelances({ demandeId: id }, deps().d, chemin)).toMatchObject({
      code: "demande_effacee",
    });
    expect(await g.exclureDesRelances({ demandeId: randomUUID() }, deps().d, chemin)).toMatchObject(
      {
        code: "introuvable",
      },
    );
  });

  it("deux exclusions en même temps : une seule écrit, l'autre est un rejeu sans effet", async () => {
    const { id } = await semer();
    const rs = await Promise.all([
      g.exclureDesRelances({ demandeId: id }, deps().d, chemin),
      g.exclureDesRelances({ demandeId: id }, deps().d, chemin),
    ]);
    // Le second passage trouve l'état voulu : succès « déjà fait » (ou conflit de sérialisation, rien d'écrit).
    expect(rs.filter((r) => r.ok && r.deja !== true)).toHaveLength(1);
    for (const r of rs) {
      if (!r.ok) expect(r.code).toBe("conflit");
    }
    expect(await traces(id, "demande.exclue_des_relances")).toHaveLength(1);
  });
});
