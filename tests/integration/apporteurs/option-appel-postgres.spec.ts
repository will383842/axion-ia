/**
 * OPTION D'APPEL : fondations contre un VRAI Postgres (index partiel unique, interblocage, transaction).
 *
 *     DATABASE_URL=postgresql://…/axion_test pnpm exec vitest run --config vitest.integration.config.ts tests/integration/apporteurs/option-appel-postgres.spec.ts
 *
 * Aucune ligne `appel_v4` n'existe en production et rien n'en crée : ce test sème ses propres lignes (SIREN/SIRET
 * fictifs, préfixe de motif `test-option-appel`) et les supprime. Sans `DATABASE_URL`, il se SAUTE (il n'impose pas Postgres
 * à l'exécution unitaire) ; il refuse de tourner contre une base qui n'est pas jetable.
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

describe.skipIf(!jetable)("option d'appel sur Postgres réel", () => {
  // Imports tardifs : le singleton Prisma ne s'ouvre que si la base est admise.
  let prisma: typeof import("@/lib/prisma").prisma;
  let m: typeof import("@/features/apporteurs-reseau/option-appel");
  let ser: typeof import("@/features/apporteurs-reseau/serialisation");
  let pec: typeof import("@/features/apporteurs-reseau/prise-en-charge-societe");

  const SIREN = "552100554";
  const SIRET_A = `${SIREN}00011`;
  const SIRET_B = `${SIREN}00029`;
  const SIREN2 = "732829320";
  const ids: string[] = [];
  const TAG = "test-option-appel";

  async function semer(o: {
    siren: string | null;
    siret: string | null;
    etat: string | null;
    apporteurId?: string | null;
    repriseAt?: Date | null;
    jusqu?: Date | null;
    regime?: string | null;
  }) {
    const id = randomUUID();
    ids.push(id);
    await prisma.teamMemberDemande.create({
      data: {
        id,
        submissionId: randomUUID(),
        memberId: randomUUID(),
        informe: TAG,
        siren: o.siren,
        siret: o.siret,
        apporteurId: o.apporteurId ?? randomUUID(),
        regime: o.regime === undefined ? "appel_v4" : o.regime,
        appelEtat: o.etat,
        appelJusquAt: o.jusqu ?? null,
        repriseAt: o.repriseAt ?? null,
      },
    });
    return id;
  }

  beforeAll(async () => {
    ({ prisma } = await import("@/lib/prisma"));
    m = await import("@/features/apporteurs-reseau/option-appel");
    ser = await import("@/features/apporteurs-reseau/serialisation");
    pec = await import("@/features/apporteurs-reseau/prise-en-charge-societe");
  });

  afterAll(async () => {
    if (!prisma) return;
    await prisma.teamMemberDemande.deleteMany({ where: { informe: TAG } });
    await prisma.priseEnChargeSociete.deleteMany({ where: { siren: { in: [SIREN, SIREN2] } } });
    await prisma.$disconnect();
  });

  it("deux options simultanées sur le même établissement : une seule passe, l'autre est reconnue", async () => {
    const essais = await Promise.allSettled([
      semer({ siren: SIREN, siret: SIRET_A, etat: "option" }),
      semer({ siren: SIREN, siret: SIRET_A, etat: "option" }),
    ]);
    const refus = essais.filter((r) => r.status === "rejected") as PromiseRejectedResult[];
    expect(essais.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(refus).toHaveLength(1);
    const err = refus[0]!.reason as { code?: string; meta?: unknown };
    expect(err.code).toBe("P2002");
    // Forme réelle de `meta.target` constatée ici, lue par le traducteur sans en dépendre.
    // eslint-disable-next-line no-console
    console.info("P2002 meta =", JSON.stringify(err.meta));
    expect(m.causeUnicite(err)).toBe("option_occupee");
  });

  it("le double envoi (cle_envoi) se distingue de l'option occupée", async () => {
    const demandeId = randomUUID();
    const cle = randomUUID();
    const ligne = () =>
      prisma.teamMemberDemandeAppel.create({
        data: {
          demandeId,
          auteur: "apporteur",
          nature: "reel",
          faitAt: new Date(),
          moyen: "telephone",
          controle: "a_controler",
          cleEnvoi: cle,
        },
      });
    await ligne();
    const err = await ligne().then(
      () => null,
      (e: unknown) => e,
    );
    // eslint-disable-next-line no-console
    console.info("P2002 cle_envoi meta =", JSON.stringify((err as { meta?: unknown }).meta));
    expect(m.causeUnicite(err)).toBe("cle_envoi");
    await prisma.teamMemberDemandeAppel.deleteMany({ where: { demandeId } });
  });

  it("un essai occupe comme une option ; une option reprise ne retient plus rien", async () => {
    await semer({ siren: SIREN2, siret: `${SIREN2}00017`, etat: "essai" });
    await semer({
      siren: SIREN2,
      siret: `${SIREN2}00025`,
      etat: "option",
      repriseAt: new Date(),
    });
    const lire = (siret: string | null) =>
      m.optionAppelOccupe(prisma, {
        siren: SIREN2,
        siret,
        saufApporteurId: randomUUID(),
        maintenant: new Date(),
      });
    expect(await lire(`${SIREN2}00017`)).toBe(true);
    expect(await lire(`${SIREN2}00025`)).toBe(false);
  });

  it("deux établissements d'un même SIREN : chacun a sa propre option, l'entreprise entière est occupée", async () => {
    await semer({ siren: SIREN, siret: SIRET_B, etat: "option" });
    const autre = randomUUID();
    const lire = (siret: string | null) =>
      m.optionAppelOccupe(prisma, {
        siren: SIREN,
        siret,
        saufApporteurId: autre,
        maintenant: new Date(),
      });
    expect(await lire(SIRET_A)).toBe(true);
    expect(await lire(SIRET_B)).toBe(true);
    expect(await lire(`${SIREN}00037`)).toBe(false); // un troisième établissement reste libre
    expect(await lire(null)).toBe(true); // toute l'entreprise
  });

  it("l'option échue GARDE la place (aucun filtre sur l'heure) ; la demande ignorée et l'apporteur ignoré ne bloquent pas", async () => {
    const s = "404833048";
    const app = randomUUID();
    const id = await semer({
      siren: s,
      siret: `${s}00019`,
      etat: "option",
      apporteurId: app,
      jusqu: new Date("2020-01-01T00:00:00Z"),
    });
    const base = { siren: s, siret: `${s}00019`, maintenant: new Date() };
    expect(await m.optionAppelOccupe(prisma, { ...base, saufApporteurId: randomUUID() })).toBe(
      true,
    );
    expect(await m.optionAppelOccupe(prisma, { ...base, saufApporteurId: app })).toBe(false);
    expect(
      await m.optionAppelOccupe(prisma, {
        ...base,
        saufApporteurId: randomUUID(),
        saufDemandeId: id,
      }),
    ).toBe(false);
  });

  it("la lecture passe par `tx` : une option posée dans la transaction (non validée) n'est vue que par elle", async () => {
    const s = "379128337";
    const siret = `${s}00017`;
    class Annulation extends Error {}
    let vuParTx: boolean | undefined;
    let vuParLeGlobal: boolean | undefined;
    await prisma
      .$transaction(async (tx) => {
        await tx.teamMemberDemande.create({
          data: {
            id: randomUUID(),
            submissionId: randomUUID(),
            memberId: randomUUID(),
            informe: TAG,
            siren: s,
            siret,
            apporteurId: randomUUID(),
            regime: "appel_v4",
            appelEtat: "option",
          },
        });
        vuParTx = await m.optionAppelOccupe(tx, { siren: s, siret, maintenant: new Date() });
        // Le client global est une autre connexion : il ne voit pas la ligne tant que la transaction n'est pas validée.
        vuParLeGlobal = await m.optionAppelOccupe(prisma, {
          siren: s,
          siret,
          maintenant: new Date(),
        });
        throw new Annulation();
      })
      .catch((e) => {
        if (!(e instanceof Annulation)) throw e;
      });
    expect(vuParTx).toBe(true);
    expect(vuParLeGlobal).toBe(false);
  });

  it("une ligne dont seul le SIRET est renseigné occupe quand même la place", async () => {
    const s = "775670417";
    await semer({ siren: null, siret: `${s}00012`, etat: "option" });
    expect(
      await m.optionAppelOccupe(prisma, { siren: s, siret: `${s}00012`, maintenant: new Date() }),
    ).toBe(true);
    expect(await m.optionAppelOccupe(prisma, { siren: s, siret: null })).toBe(true);
  });

  it("deux valeurs vides ne sont jamais égales (apporteur absent : « un autre » ; SIREN absent : rien comparé)", async () => {
    const s = "775665912";
    await semer({ siren: s, siret: `${s}00012`, etat: "option", apporteurId: null });
    const base = { siren: s, siret: `${s}00012`, maintenant: new Date() };
    expect(await m.optionAppelOccupe(prisma, { ...base, saufApporteurId: randomUUID() })).toBe(
      true,
    );
    // Sans apporteur à exclure, rien n'est écarté ; un apporteur vide n'est pas non plus égal à un autre vide.
    expect(await m.optionAppelOccupe(prisma, { ...base, saufApporteurId: null })).toBe(true);
    expect(
      await m.optionAppelOccupe(prisma, { siren: null, siret: null, maintenant: new Date() }),
    ).toBe(false);
  });

  it("l'interblocage 40P01 est relancé (y compris enveloppé par Prisma) ; P2002 ne l'est jamais", async () => {
    const cle = Math.floor(Math.random() * 1e6);
    let essais = 0;
    // Deux transactions prennent deux verrous dans l'ordre inverse : Postgres en annule une (40P01).
    const [a, b] = await Promise.all(
      [
        [cle, cle + 1],
        [cle + 1, cle],
      ].map(([x, y], i) =>
        ser.avecRelanceSerialisation(() =>
          prisma.$transaction(async (tx) => {
            essais++;
            await tx.$executeRaw`SELECT pg_advisory_xact_lock(${x}::bigint)`;
            await new Promise((r) => setTimeout(r, 400));
            await tx.$executeRaw`SELECT pg_advisory_xact_lock(${y}::bigint)`;
            return i;
          }),
        ),
      ),
    );
    expect([a, b]).toEqual([0, 1]);
    expect(essais).toBeGreaterThan(2); // au moins un rejeu : l'interblocage a bien eu lieu

    let tentatives = 0;
    await expect(
      ser.avecRelanceSerialisation(async () => {
        tentatives++;
        await semer({ siren: SIREN, siret: SIRET_A, etat: "option" });
      }),
    ).rejects.toMatchObject({ code: "P2002" });
    expect(tentatives).toBe(1);
  });

  it("panne au milieu de la prise en charge : rien n'est écrit", async () => {
    const s = "310000009".slice(0, 9);
    const panne = new Error("panne simulée");
    await expect(
      prisma.$transaction(async (tx) => {
        await m.verrouillerDemande(tx, { siren: s });
        const r = await pec.prendreEnChargeDansTx(
          tx as never,
          s,
          null,
          "test",
          "motif",
          new Date(),
        );
        expect(r.ok).toBe(true); // l'écriture a bien eu lieu DANS la transaction…
        throw panne;
      }),
    ).rejects.toBe(panne);
    expect(await prisma.priseEnChargeSociete.count({ where: { siren: s } })).toBe(0); // …et rien n'en reste.
  });

  it("prendreEnChargeDansTx : l'option d'une AUTRE demande refuse, la demande close est ignorée", async () => {
    const s = "552081317";
    const idOption = await semer({ siren: s, siret: `${s}00013`, etat: "option" });
    const maintenant = new Date();
    const essai = (sauf?: string) =>
      prisma.$transaction(async (tx) => {
        await m.verrouillerDemande(tx, { siren: s });
        const r = await pec.prendreEnChargeDansTx(
          tx as never,
          s,
          `${s}00013`,
          "test",
          null,
          maintenant,
          sauf ? { saufDemandeId: sauf } : {},
        );
        if (!r.ok) return r;
        throw Object.assign(new Error("annule"), { rollback: r });
      });
    expect(await essai()).toEqual({ ok: false, motif: "occupee" });
    await expect(essai(idOption)).rejects.toMatchObject({ message: "annule" });
    expect(await prisma.priseEnChargeSociete.count({ where: { siren: s } })).toBe(0);
  });
});
