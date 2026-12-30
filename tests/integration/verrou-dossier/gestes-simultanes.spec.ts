/**
 * Deux gestes simultanés sur le dossier client, avec les VRAIS verrous de
 * PostgreSQL. Le premier geste est suspendu juste avant une écriture, le second
 * est lancé, puis le premier reprend.
 *
 * Exige une base PostgreSQL JETABLE, toutes migrations appliquées ; le test y
 * efface ses lignes : `volumetrie:seed`, joué ensuite en CI, refuse une base où
 * il reste des clients.
 */

import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, it } from "vitest";

import { PrismaClient } from "../../../prisma/generated/client";
import type { BaseTransactionnelle, Tx } from "../../../src/features/dossier-client/base";
import { deplacerRencontre } from "../../../src/features/dossier-client/deplacer";
import { fusionnerFiches } from "../../../src/features/dossier-client/fusionner";
import { validerApresLAppel } from "../../../src/features/dossier-client/valider";
import { ajouterPersonnePourVoix } from "../../../src/server/visio/gestes-compte-rendu";

if (!/@(127\.0\.0\.1|localhost)[:/]/.test(process.env["DATABASE_URL"] ?? "")) {
  throw new Error("DATABASE_URL local et jetable exigé");
}

const db = new PrismaClient();
const ADMIN = randomUUID();
const MOTIF = "Même client, saisi deux fois par erreur.";

const clients: string[] = [];
const rencontres: string[] = [];

/** `replica`, le temps des journaux en ajout seul ; le reste s'efface contraintes actives. */
afterAll(async () => {
  try {
    await db.$transaction(async (tx) => {
      const deLaFiche = { where: { clientId: { in: clients } } };
      const faits = await tx.fait.findMany({ ...deLaFiche, select: { id: true } });
      const projets = await tx.projet.findMany({ ...deLaFiche, select: { id: true } });
      const desProjets = { where: { projetId: { in: projets.map((p) => p.id) } } };
      const fusions = { absorbeId: { in: clients } };

      await tx.$executeRawUnsafe("SET LOCAL session_replication_role = replica");
      await tx.faitEvenement.deleteMany({ where: { faitId: { in: faits.map((f) => f.id) } } });
      await tx.rencontreRattachementEvenement.deleteMany({
        where: { rencontreId: { in: rencontres } },
      });
      await tx.projetEvenement.deleteMany(desProjets);
      await tx.clientFusionElement.deleteMany({ where: { fusion: fusions } });
      await tx.$executeRawUnsafe("SET LOCAL session_replication_role = origin");

      await tx.fait.deleteMany(deLaFiche);
      await tx.rencontre.deleteMany({ where: { id: { in: rencontres } } });
      await tx.projetSuivi.deleteMany(desProjets);
      await tx.projetContact.deleteMany(deLaFiche);
      await tx.projet.deleteMany(deLaFiche);
      await tx.clientFusion.deleteMany({ where: fusions });
      await tx.clientContact.deleteMany(deLaFiche);
      await tx.client.deleteMany({ where: { id: { in: clients } } });
    });
    expect(await db.client.count({ where: { id: { in: clients } } })).toBe(0);
  } finally {
    await db.$disconnect();
  }
});

async function fiche(): Promise<string> {
  const c = await db.client.create({
    data: { numero: `T390-${randomUUID().slice(0, 12)}`, raisonSociale: "Fiche de test" },
    select: { id: true },
  });
  clients.push(c.id);
  return c.id;
}

async function rencontre(clientId: string): Promise<string> {
  const r = await db.rencontre.create({
    data: {
      source: "saisie_manuelle",
      type: "visio",
      titre: "Rendez-vous de test",
      statut: "planifie",
      debutPrevu: new Date("2026-01-05T10:00:00Z"),
      clientId,
      rattachementStatut: "valide",
    },
    select: { id: true },
  });
  rencontres.push(r.id);
  return r.id;
}

/** Attend qu'une requête soit bloquée sur un verrou, ou que `geste` soit fini. */
async function bloqueOuFini(geste: Promise<unknown>): Promise<void> {
  let fini = false;
  void geste.finally(() => (fini = true)).catch(() => undefined);
  for (let n = 0; n < 200 && !fini; n++) {
    const [l] = await db.$queryRaw<{ n: bigint }[]>`
      SELECT count(*) AS n FROM pg_stat_activity
       WHERE datname = current_database() AND wait_event_type = 'Lock'`;
    if (Number(l?.n ?? 0) > 0) return;
    await new Promise((r) => setTimeout(r, 25));
  }
}

/** `db`, dont la première transaction s'arrête avant `modele.methode` le temps de `pendant`. */
function suspenduAvant(
  modele: string,
  methode: string,
  pendant: () => Promise<void>,
): BaseTransactionnelle {
  let fait = false;
  return {
    $transaction: <T>(fn: (tx: Tx) => Promise<T>) =>
      db.$transaction(
        (tx) =>
          fn(
            new Proxy(tx, {
              get(t, nom) {
                const valeur = Reflect.get(t, nom) as unknown;
                if (nom !== modele) return valeur;
                return new Proxy(valeur as object, {
                  get(m, op) {
                    const f = Reflect.get(m, op) as (...a: unknown[]) => Promise<unknown>;
                    if (op !== methode) return f;
                    return async (...a: unknown[]) => {
                      if (!fait) {
                        fait = true;
                        await pendant();
                      }
                      return f.apply(m, a);
                    };
                  },
                });
              },
            }),
          ),
        { timeout: 20_000 },
      ),
  };
}

async function ficheDe(rencontreId: string): Promise<string | null> {
  const r = await db.rencontre.findUniqueOrThrow({
    where: { id: rencontreId },
    select: { clientId: true },
  });
  return r.clientId;
}

const issue = async (p: Promise<unknown>) =>
  p.then(
    () => "ok",
    (e: unknown) => `refus : ${e instanceof Error ? e.message : String(e)}`,
  );

describe("⛔ gestes simultanés sur le dossier client", () => {
  it("« Déplacer » pendant une fusion des deux fiches : les deux aboutissent", async () => {
    const [a, b] = [await fiche(), await fiche()];
    const r = await rencontre(a);
    let fusion: Promise<string> = Promise.resolve("non lancée");
    const deplacement = issue(
      deplacerRencontre(
        suspenduAvant("rencontre", "update", async () => {
          fusion = issue(
            fusionnerFiches(db, {
              absorbeeId: a,
              absorbanteId: b,
              motif: MOTIF,
              reporterSiren: false,
              parAdminId: ADMIN,
            }),
          );
          await bloqueOuFini(fusion);
          // Laisse Postgres passer son contrôle d'interblocage sur la fusion.
          await new Promise((ok) => setTimeout(ok, 1500));
        }),
        { rencontreId: r, versClientId: b, parAdminId: ADMIN },
      ),
    );

    expect(await deplacement).toBe("ok");
    expect(await fusion).toBe("ok");
    expect(await ficheDe(r)).toBe(b);
  }, 30_000);

  it("« Déplacer » vers une fiche absorbée est refusé", async () => {
    const [a, b, c] = [await fiche(), await fiche(), await fiche()];
    const r = await rencontre(c);
    await fusionnerFiches(db, {
      absorbeeId: a,
      absorbanteId: b,
      motif: MOTIF,
      reporterSiren: false,
      parAdminId: ADMIN,
    });

    await expect(
      deplacerRencontre(db, { rencontreId: r, versClientId: a, parAdminId: ADMIN }),
    ).rejects.toThrow(/a été fusionnée/);
    expect(await ficheDe(r)).toBe(c);
  });

  it("« Valider » pendant un « Déplacer » : le projet reste sur la fiche du rendez-vous", async () => {
    const [a, b] = [await fiche(), await fiche()];
    const r = await rencontre(a);
    let deplacement: Promise<string> = Promise.resolve("non lancé");
    const validation = issue(
      validerApresLAppel(
        suspenduAvant("projet", "findMany", async () => {
          deplacement = issue(
            deplacerRencontre(db, { rencontreId: r, versClientId: b, parAdminId: ADMIN }),
          );
          await bloqueOuFini(deplacement);
        }),
        {
          rencontreId: r,
          parAdminId: ADMIN,
          projet: { mode: "nouveau", titre: "Projet de test" },
          faitsCoches: [],
          note: null,
          suivi: { issue: "reporte", suite: null, suiteLe: null },
        },
      ),
    );

    expect(await validation).toBe("ok");
    await deplacement;
    const lue = await db.rencontre.findUniqueOrThrow({
      where: { id: r },
      select: { clientId: true, projetId: true },
    });
    if (lue.projetId !== null) {
      const projet = await db.projet.findUniqueOrThrow({
        where: { id: lue.projetId },
        select: { clientId: true },
      });
      expect(projet.clientId).toBe(lue.clientId);
    }
  }, 30_000);

  it("« Ajouter comme contact » pendant un « Déplacer » : la personne suit le rendez-vous", async () => {
    const [a, b] = [await fiche(), await fiche()];
    const r = await rencontre(a);
    let deplacement: Promise<string> = Promise.resolve("non lancé");
    const base = suspenduAvant("clientContact", "create", async () => {
      deplacement = issue(
        deplacerRencontre(db, { rencontreId: r, versClientId: b, parAdminId: ADMIN }),
      );
      await bloqueOuFini(deplacement);
    });
    const ajout = issue(
      ajouterPersonnePourVoix(base as unknown as PrismaClient, {
        rencontreId: r,
        voix: "A",
        nom: "Personne de test",
        fonction: null,
        parAdminId: ADMIN,
        maintenant: new Date(),
      }),
    );

    expect(await ajout).toBe("ok");
    expect(await deplacement).toBe("ok");
    const participants = await db.rencontreParticipant.findMany({
      where: { rencontreId: r, clientId: { not: null } },
      select: { clientId: true },
    });
    for (const p of participants) expect(p.clientId).toBe(b);
  }, 30_000);
});
