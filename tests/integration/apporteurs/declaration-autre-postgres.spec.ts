/**
 * DÉCLARATION D'UN AUTRE APPORTEUR pendant la proposition ou l'option d'une demande `appel_v4`, contre un VRAI Postgres.
 *
 *     DATABASE_URL=postgresql://…/axion_test pnpm exec vitest run --config vitest.integration.config.ts tests/integration/apporteurs/declaration-autre-postgres.spec.ts
 *
 * Sème ses propres lignes (SIREN fictifs, motif `test-declaration-autre`) et les supprime. Sans `DATABASE_URL` d'une base
 * jetable, il se SAUTE. Le registre public n'est jamais interrogé ; aucun e-mail ne part (interrupteurs absents).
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

vi.mock("@/features/apporteurs-reseau/registre-presentation", () => ({
  constaterRegistre: async () => ({ etat: "active", ville: null }),
  enregistrerConstat: async () => undefined,
}));
vi.mock("@/features/apporteurs-reseau/annuaire", () => ({
  lireEtablissementParSiret: async () => ({ ok: false }),
}));

// Bascule d'essai : la clôture échoue comme si une demande avait changé pendant la déclaration.
const bascule = vi.hoisted(() => ({ perdue: false }));
vi.mock("@/features/apporteurs-reseau/cloture-autre-declaration", async (importOriginal) => {
  const o =
    await importOriginal<typeof import("@/features/apporteurs-reseau/cloture-autre-declaration")>();
  return {
    ...o,
    cloreDemandesPourAutreDeclaration: (
      ...a: Parameters<typeof o.cloreDemandesPourAutreDeclaration>
    ) =>
      bascule.perdue
        ? Promise.reject(new o.ClotureAppelPerdue())
        : o.cloreDemandesPourAutreDeclaration(...a),
  };
});

describe.skipIf(!jetable)("déclaration d'un autre apporteur pendant une demande appel_v4", () => {
  let prisma: typeof import("@/lib/prisma").prisma;
  let p: typeof import("@/features/apporteurs-reseau/presentations");
  let c: typeof import("@/features/apporteurs-reseau/cloture-autre-declaration");
  let e: typeof import("@/server/equipe/demandes/echeance-appel");
  let o: typeof import("@/features/apporteurs-reseau/option-appel");
  let rp: typeof import("@/features/apporteurs-reseau/reponse-presentation");
  let g: typeof import("@/server/equipe/demandes/appel-gestes");

  const TAG = "test-declaration-autre";
  // Un lundi, 10 h UTC.
  const T0 = new Date("2026-12-21T10:00:00.000Z");
  const RECUE = new Date("2026-12-21T10:30:00.000Z");
  const FIN = new Date("2026-12-21T12:00:00.000Z");
  const apporteurs: string[] = [];
  const members: string[] = [];
  const sirens: string[] = [];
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
  const frais = () => {
    const s = avecCle(
      `7${String(Date.now() % 10000).padStart(4, "0")}${String(++compteur).padStart(3, "0")}`,
    );
    sirens.push(s);
    return s;
  };
  const etab = (siren: string, n: string) => avecCle(`${siren}${n}`);

  async function apporteur(o: { avant26?: boolean } = {}) {
    const id = randomUUID();
    apporteurs.push(id);
    await prisma.apporteurReseau.create({
      data: {
        id,
        statut: "signe",
        prenom: "x",
        nom: "x",
        email: `${TAG}-${id}@example.invalid`,
        emailHash: randomUUID().replace(/-/g, "") + randomUUID().replace(/-/g, ""),
        siren: null,
        ...(o.avant26 ? { signatureApporteur: { version: "2.5" } } : {}),
      },
    });
    return id;
  }

  async function demande(o: {
    apporteurId: string;
    siren: string;
    siret: string | null;
    etat?: string | null;
    jusqu?: Date | null;
    garde?: Date | null;
    promesse?: boolean;
    prisAt?: Date | null;
  }) {
    const id = randomUUID();
    const memberId = randomUUID();
    members.push(memberId);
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
        apporteurId: o.apporteurId,
        siren: o.siren,
        siret: o.siret,
        regime: "appel_v4",
        appelEtat: o.etat ?? null,
        appelJusquAt: o.jusqu ?? null,
        appelPrisAt: o.prisAt ?? null,
        appelProlongations: o.etat ? 0 : null,
        gardeJusquAt: o.garde === undefined ? FIN : o.garde,
        promesseClientAt: o.promesse === false ? null : new Date("2026-12-21T13:00:00Z"),
        creeAt: T0,
      },
    });
    return id;
  }
  const option = (apporteurId: string, siren: string, siret: string | null, jusqu = FIN) =>
    demande({ apporteurId, siren, siret, etat: "option", jusqu, prisAt: T0 });

  const declarer = (apporteurId: string, siret: string, maintenant = RECUE) =>
    p.creerPresentation(
      {
        apporteurId,
        siret,
        denomination: "Société d'essai",
        personneNom: "Camille Essai",
        personneEmail: "personne@example.invalid",
      } as never,
      maintenant,
    );
  const ligne = (id: string) => prisma.teamMemberDemande.findUniqueOrThrow({ where: { id } });
  const traces = (id: string) =>
    prisma.teamMemberEvent.count({
      where: {
        action: c.ACTION_CLOSE_AUTRE_DECLARATION,
        details: { path: ["demandeId"], equals: id },
      },
    });

  async function attendClose(id: string, recue = RECUE) {
    const l = await ligne(id);
    expect(l.appelEtat).toBe(c.ETAT_APPEL_CLOSE_AUTRE);
    expect(l.repriseAt?.toISOString()).toBe(recue.toISOString());
    expect(l.repriseMotif).toBe(c.MOTIF_REPRISE_AUTRE_DECLARATION);
    expect(l.reprisePar).toBe("systeme");
    expect(await traces(id)).toBe(1);
  }
  async function attendOuverte(id: string, etat: string | null) {
    const l = await ligne(id);
    expect(l.appelEtat).toBe(etat);
    expect(l.repriseAt).toBeNull();
    expect(await traces(id)).toBe(0);
  }
  const pecs = (siren: string) => prisma.priseEnChargeSociete.count({ where: { siren } });

  beforeAll(async () => {
    process.env["PII_ENCRYPTION_KEY"] ??= "a".repeat(64);
    ({ prisma } = await import("@/lib/prisma"));
    p = await import("@/features/apporteurs-reseau/presentations");
    c = await import("@/features/apporteurs-reseau/cloture-autre-declaration");
    e = await import("@/server/equipe/demandes/echeance-appel");
    o = await import("@/features/apporteurs-reseau/option-appel");
    rp = await import("@/features/apporteurs-reseau/reponse-presentation");
    g = await import("@/server/equipe/demandes/appel-gestes");
  });

  afterAll(async () => {
    if (!prisma) return;
    const ps = await prisma.presentationEntreprise.findMany({
      where: { apporteurId: { in: apporteurs } },
      select: { id: true },
    });
    const ids = ps.map((x) => x.id);
    // La file d'attente refuse toute suppression (déclencheur) : ses lignes restent, et la présentation qu'elles
    // portent aussi si une clé la retient. Base jetable.
    await prisma.presentationReservation.deleteMany({ where: { presentationId: { in: ids } } });
    await prisma.presentationEtablissement.deleteMany({ where: { presentationId: { in: ids } } });
    await prisma.presentationCoordonnees
      .deleteMany({ where: { presentationId: { in: ids } } })
      .catch(() => undefined);
    await prisma.presentationEntreprise
      .deleteMany({ where: { id: { in: ids } } })
      .catch(() => undefined);
    const ds = await prisma.teamMemberDemande.findMany({
      where: { informe: TAG },
      select: { id: true },
    });
    await prisma.teamMemberDemandeAppel.deleteMany({
      where: { demandeId: { in: ds.map((d) => d.id) } },
    });
    await prisma.teamMemberDemande.deleteMany({ where: { informe: TAG } });
    await prisma.teamMemberEvent.deleteMany({ where: { memberId: { in: members } } });
    await prisma.teamMember.deleteMany({ where: { id: { in: members } } });
    await prisma.priseEnChargeSociete.deleteMany({ where: { siren: { in: sirens } } });
    await prisma.apporteurReseauRetrait
      .deleteMany({ where: { apporteurId: { in: apporteurs } } })
      .catch(() => undefined);
    await prisma.apporteurReseau
      .deleteMany({ where: { id: { in: apporteurs } } })
      .catch(() => undefined);
    await prisma.$disconnect();
  });

  it("titulaire lui-même : refus qui le renvoie à sa demande ; rien n'est écrit, rien n'est clos", async () => {
    const s = frais();
    const siret = etab(s, "0001");
    const titulaire = await apporteur();
    const id = await option(titulaire, s, siret);
    const r = await declarer(titulaire, siret);
    expect(r).toMatchObject({
      ok: false,
      refus: "demande_en_cours",
      message: c.MESSAGE_DEMANDE_EN_COURS,
    });
    await attendOuverte(id, "option");
    expect(await prisma.presentationEntreprise.count({ where: { apporteurId: titulaire } })).toBe(
      0,
    );
  });

  it("titulaire pendant sa PROPOSITION (pas encore prise) : même refus", async () => {
    const s = frais();
    const siret = etab(s, "0001");
    const titulaire = await apporteur();
    const id = await demande({ apporteurId: titulaire, siren: s, siret });
    const r = await declarer(titulaire, siret);
    expect(r).toMatchObject({ ok: false, refus: "demande_en_cours" });
    await attendOuverte(id, null);
  });

  it("autre apporteur pendant l'OPTION : déclaration réservée, option close dans la même transaction, sans prise en charge", async () => {
    const s = frais();
    const siret = etab(s, "0001");
    const titulaire = await apporteur();
    const autre = await apporteur();
    const id = await option(titulaire, s, siret);
    const r = await declarer(autre, siret);
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.attente).toBeUndefined();
    await attendClose(id);
    expect(await pecs(s)).toBe(0);
    // L'index unique partiel ne retient plus la place, et l'occupation d'appel ne voit plus rien.
    expect(await o.optionAppelOccupe(prisma, { siren: s, siret })).toBe(false);
    // Le passage d'échéance suivant (après l'heure limite) ne crée aucune prise en charge.
    const res = await e.passerEcheancesAppel(new Date(FIN.getTime() + 60_000));
    expect(res.echecs).toEqual([]);
    expect(await pecs(s)).toBe(0);
    await attendClose(id);
  });

  it("option posée sur un SIRET SANS SIREN : close aussi (SIREN = 9 premiers chiffres du SIRET)", async () => {
    const s = frais();
    const siret = etab(s, "0001");
    const titulaire = await apporteur();
    const autre = await apporteur();
    const id = await option(titulaire, s, siret);
    await prisma.teamMemberDemande.update({ where: { id }, data: { siren: null } });
    // Un SIRET invalide sans SIREN ne place rien dans le périmètre.
    const faux = await option(titulaire, s, `${s}9999`.slice(0, 14));
    await prisma.teamMemberDemande.update({ where: { id: faux }, data: { siren: null } });
    const r = await declarer(autre, siret);
    expect(r.ok).toBe(true);
    await attendClose(id);
    expect((await ligne(faux)).appelEtat).not.toBe(c.ETAT_APPEL_CLOSE_AUTRE);
  });

  it("clôture qui n'a pas pris : message clair, rien n'est écrit (ni déclaration, ni clôture)", async () => {
    const s = frais();
    const siret = etab(s, "0001");
    const titulaire = await apporteur();
    const autre = await apporteur();
    const id = await option(titulaire, s, siret);
    bascule.perdue = true;
    try {
      const r = await declarer(autre, siret);
      expect(r).toEqual({ ok: false, message: c.MESSAGE_CLOTURE_PERDUE });
    } finally {
      bascule.perdue = false;
    }
    await attendOuverte(id, "option");
    expect(await prisma.presentationEntreprise.count({ where: { apporteurId: autre } })).toBe(0);
  });

  it("autre apporteur pendant la PROPOSITION : la proposition est close", async () => {
    const s = frais();
    const siret = etab(s, "0001");
    const id = await demande({ apporteurId: await apporteur(), siren: s, siret });
    expect((await declarer(await apporteur(), siret)).ok).toBe(true);
    await attendClose(id);
    await e.passerEcheancesAppel(new Date(FIN.getTime() + 60_000));
    expect(await pecs(s)).toBe(0);
  });

  it("prise en charge DÉJÀ enregistrée : déclaration en file d'attente, rien n'est clos", async () => {
    const s = frais();
    const siret = etab(s, "0001");
    const id = await option(await apporteur(), s, siret);
    await prisma.priseEnChargeSociete.create({
      data: {
        siren: s,
        siret,
        enregistreeAt: T0,
        reserveeJusquAt: new Date("2027-02-20T23:00:00Z"),
        parId: "systeme",
      },
    });
    const r = await declarer(await apporteur(), siret);
    expect(r).toMatchObject({ ok: true, attente: "en_attente" });
    await attendOuverte(id, "option");
  });

  it("déclaration qui ne réserve pas (un troisième apporteur retient déjà l'établissement) : rien n'est clos", async () => {
    const s = frais();
    const siret = etab(s, "0001");
    const troisieme = await apporteur();
    expect((await declarer(troisieme, siret, T0)).ok).toBe(true);
    const id = await option(await apporteur(), s, siret);
    const r = await declarer(await apporteur(), siret);
    expect(r.ok).toBe(true);
    await attendOuverte(id, "option");
  });

  it("deux SIRET différents ne se gênent pas ; « toute l'entreprise » ferme l'option d'un établissement", async () => {
    const s = frais();
    const siretA = etab(s, "0001");
    const siretB = etab(s, "0002");
    const idB = await option(await apporteur(), s, siretB);
    expect((await declarer(await apporteur(), siretA)).ok).toBe(true);
    await attendOuverte(idB, "option");
    // Un apporteur signé avant la 2.6 déclare l'entreprise entière.
    const entier = await apporteur({ avant26: true });
    const s2 = frais();
    const idC = await option(await apporteur(), s2, etab(s2, "0002"));
    expect((await declarer(entier, etab(s2, "0001"))).ok).toBe(true);
    await attendClose(idC);
  });

  it("option ÉCHUE pas encore balayée : déclaration acceptée, option close, aucune prise en charge ensuite", async () => {
    const s = frais();
    const siret = etab(s, "0001");
    const echue = new Date(RECUE.getTime() - 60_000);
    const id = await option(await apporteur(), s, siret, echue);
    expect((await declarer(await apporteur(), siret)).ok).toBe(true);
    await attendClose(id);
    const res = await e.passerEcheancesAppel(new Date(RECUE.getTime() + 60_000));
    expect(res.reprises).toBe(0);
    expect(await pecs(s)).toBe(0);
  });

  it("après la clôture, l'ancien titulaire utilise le formulaire habituel", async () => {
    const s = frais();
    const siret = etab(s, "0001");
    const titulaire = await apporteur();
    const id = await option(titulaire, s, siret);
    expect((await declarer(await apporteur(), siret)).ok).toBe(true);
    await attendClose(id);
    const r = await declarer(titulaire, siret, new Date(RECUE.getTime() + 60_000));
    expect(r.ok).toBe(true);
  });

  it("« Bien reçu » de la déclaration n'est plus bloqué par l'option close", async () => {
    const s = frais();
    const siret = etab(s, "0001");
    await option(await apporteur(), s, siret);
    const r = await declarer(await apporteur(), siret);
    expect(r.ok).toBe(true);
    if (r.ok) expect(await rp.refusBienRecu(prisma, r.id, RECUE)).toBeNull();
  });

  it("deux déclarations simultanées d'autres apporteurs : une seule réservation, une seule clôture", async () => {
    const s = frais();
    const siret = etab(s, "0001");
    const id = await option(await apporteur(), s, siret);
    const [a, b] = [await apporteur(), await apporteur()];
    const rs = await Promise.all([
      declarer(a, siret, RECUE),
      declarer(b, siret, new Date(RECUE.getTime() + 1)),
    ]);
    expect(rs.every((r) => r.ok)).toBe(true);
    const l = await ligne(id);
    expect(l.appelEtat).toBe(c.ETAT_APPEL_CLOSE_AUTRE);
    expect(await traces(id)).toBe(1);
    // Une seule des deux déclarations retient l'établissement : l'autre se voit occupée par la première.
    const ps = await prisma.presentationEntreprise.findMany({
      where: { apporteurId: { in: [a, b] } },
      select: { id: true, apporteurId: true },
    });
    expect(ps).toHaveLength(2);
    const occ = await import("@/features/apporteurs-reseau/occupation");
    const libres = await Promise.all(
      ps.map(
        async (x) =>
          !(await occ.perimetreOccupeParPresentation(
            prisma,
            { siren: s, siret, entreprise: false },
            new Date(RECUE.getTime() + 2),
            { saufApporteurId: x.apporteurId },
          )),
      ),
    );
    expect(libres.filter(Boolean)).toHaveLength(0);
    // L'occupation vue par chacun : la première déclaration reçue est seule à pouvoir répondre « Bien reçu ».
    const refus = await Promise.all(ps.map((x) => rp.refusBienRecu(prisma, x.id, RECUE)));
    expect(refus.filter((x) => x === null)).toHaveLength(1);
  });

  describe("contact du titulaire et déclaration d'un autre au même moment : le premier enregistré gagne", () => {
    const contact = (demandeId: string, apporteurId: string) => ({
      demandeId,
      apporteurId,
      cleEnvoi: randomUUID(),
      moyen: "telephone" as const,
      faitAt: new Date("2026-12-21T10:20:00Z"),
      personneJointe: null,
      suite: "rappel" as const,
      motifSansSuite: null,
      suiteAt: null,
      note: null,
      certifie: true as const,
    });

    it("contact d'abord : la demande passe au contact, la déclaration suivante ne clôt rien", async () => {
      const s = frais();
      const siret = etab(s, "0001");
      const titulaire = await apporteur();
      const id = await option(titulaire, s, siret);
      const rc = await g.creerGestesAppel(() => RECUE).noterContact(contact(id, titulaire));
      expect(rc).toMatchObject({ ok: true, fait: "contact" });
      expect((await declarer(await apporteur(), siret, new Date(RECUE.getTime() + 1))).ok).toBe(
        true,
      );
      const l = await ligne(id);
      expect(l.appelEtat).toBe("contact");
      expect(l.repriseAt).toBeNull();
      expect(await traces(id)).toBe(0);
    });

    it("déclaration d'abord : la demande est close, le contact du titulaire est refusé", async () => {
      const s = frais();
      const siret = etab(s, "0001");
      const titulaire = await apporteur();
      const id = await option(titulaire, s, siret);
      expect((await declarer(await apporteur(), siret)).ok).toBe(true);
      const rc = await g
        .creerGestesAppel(() => new Date(RECUE.getTime() + 1))
        .noterContact(contact(id, titulaire));
      expect(rc).toEqual({ ok: false, code: "reprise_equipe" });
      await attendClose(id);
    });

    it("en même temps : exactement un des deux gagne, jamais les deux", async () => {
      for (let i = 0; i < 3; i++) {
        const s = frais();
        const siret = etab(s, "0001");
        const titulaire = await apporteur();
        const id = await option(titulaire, s, siret);
        const autre = await apporteur();
        const [rc, rd] = await Promise.all([
          g.creerGestesAppel(() => RECUE).noterContact(contact(id, titulaire)),
          declarer(autre, siret, RECUE),
        ]);
        expect(rd.ok).toBe(true);
        const l = await ligne(id);
        if (rc.ok) {
          expect(l.appelEtat).toBe("contact");
          expect(l.repriseAt).toBeNull();
          expect(await traces(id)).toBe(0);
        } else {
          expect(rc).toEqual({ ok: false, code: "reprise_equipe" });
          await attendClose(id);
        }
      }
    });
  });
});
