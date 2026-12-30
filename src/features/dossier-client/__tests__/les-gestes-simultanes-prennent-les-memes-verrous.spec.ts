// @vitest-environment node
/**
 * ⛔ Les gestes qui écrivent selon la fiche d'un rendez-vous (« Déplacer »,
 * « Après l'appel », « Ajouter comme contact ») verrouillent les FICHES puis le
 * rendez-vous avant d'écrire, et rejouent après un interblocage.
 *
 * Mutations qui font rougir : retirer le verrou d'un de ces gestes, inverser
 * l'ordre, retirer le rejeu, retirer le refus d'une fiche d'arrivée absorbée.
 * Les vrais verrous : `tests/integration/verrou-dossier/gestes-simultanes.spec.ts`.
 */

import { describe, expect, it } from "vitest";

import type { PrismaClient } from "../../../../prisma/generated/client";
import { ajouterPersonnePourVoix } from "@/server/visio/gestes-compte-rendu";
import type { BaseTransactionnelle, Tx } from "../base";
import { deplacerRencontre } from "../deplacer";
import { validerApresLAppel } from "../valider";
import { dossierEnMemoire, fiche, id } from "./_dossier-en-memoire";

const ADMIN = "00000000-0000-4000-8000-0000000000ad";
const RENCONTRE = id(5);

function scene(fusions: ReadonlyArray<Record<string, unknown>> = []) {
  const a = fiche({ raisonSociale: "Fiche A" });
  const b = fiche({ raisonSociale: "Fiche B" });
  const base = dossierEnMemoire({
    client: [a, b],
    clientFusion: [...fusions].map((f) => ({ ...f, absorbeId: b["id"], absorbantId: a["id"] })),
    rencontre: [
      {
        id: RENCONTRE,
        source: "calendly",
        type: "visio",
        titre: "t",
        clientId: a["id"],
        projetId: null,
        rattachementStatut: "valide",
        calendlyEventId: null,
        estTestInterne: false,
      },
    ],
  });
  return { base, a: a["id"] as string, b: b["id"] as string };
}

/** La base, qui note ses requêtes brutes et, `pannes` fois, sort en interblocage. */
function espionne(source: ReturnType<typeof scene>["base"], pannes = 0) {
  const db = source.client as unknown as BaseTransactionnelle;
  const journal: string[] = [];
  let restantes = pannes;
  const espion: BaseTransactionnelle = {
    $transaction: <T>(fn: (tx: Tx) => Promise<T>) =>
      db.$transaction(async (tx) => {
        const resultat = await fn(
          new Proxy(tx, {
            get(t, nom, recepteur) {
              if (nom !== "$queryRaw") return Reflect.get(t, nom, recepteur) as unknown;
              return async (sql: TemplateStringsArray) => {
                journal.push(sql.join("?").replace(/\s+/g, " "));
                return [];
              };
            },
          }),
        );
        if (restantes > 0) {
          restantes -= 1;
          throw Object.assign(new Error("deadlock detected"), { code: "P2034" });
        }
        return resultat;
      }),
  };
  return { db: espion, journal };
}

const APRES_L_APPEL = {
  rencontreId: RENCONTRE,
  parAdminId: ADMIN,
  projet: { mode: "aucun" },
  faitsCoches: [],
  note: null,
  suivi: { issue: "reporte", suite: null, suiteLe: null },
} as const;

const PERSONNE = {
  rencontreId: RENCONTRE,
  voix: "A",
  nom: "Personne de test",
  fonction: null,
  parAdminId: ADMIN,
  maintenant: new Date("2026-01-05T10:00:00Z"),
};

const FICHES = /FROM clients .*FOR KEY SHARE/;

describe("⛔ les gestes simultanés prennent les mêmes verrous", () => {
  it("« Déplacer » : les deux fiches puis le rendez-vous, et rejoue un interblocage", async () => {
    const { base, b } = scene();
    const { db, journal } = espionne(base, 1);

    await deplacerRencontre(db, { rencontreId: RENCONTRE, versClientId: b, parAdminId: ADMIN });

    expect(journal[0]).toMatch(FICHES);
    expect(journal[1]).toMatch(/FROM rencontres .*FOR UPDATE/);
    expect(journal).toHaveLength(4);
    expect(base.tables["rencontre"]?.[0]?.["clientId"]).toBe(b);
    expect(base.tables["rencontreRattachementEvenement"]).toHaveLength(1);
  });

  it("« Déplacer » refuse une fiche d'arrivée absorbée par une fusion", async () => {
    const { base, a, b } = scene([{ defaiteLe: null }]);

    await expect(
      deplacerRencontre(espionne(base).db, {
        rencontreId: RENCONTRE,
        versClientId: b,
        parAdminId: ADMIN,
      }),
    ).rejects.toThrow(/a été fusionnée/);
    expect(base.tables["rencontre"]?.[0]?.["clientId"]).toBe(a);
  });

  it("« Après l'appel » verrouille avant d'écrire, et rejoue un interblocage", async () => {
    const { base } = scene();
    const { db, journal } = espionne(base, 1);

    await validerApresLAppel(db, APRES_L_APPEL);

    expect(journal[0]).toMatch(FICHES);
    expect(journal[1]).toMatch(/FROM rencontres .*FOR NO KEY UPDATE/);
    expect(journal).toHaveLength(4);
  });

  it("« Ajouter comme contact » verrouille avant d'écrire, et ne crée qu'une personne", async () => {
    const { base } = scene();
    const { db, journal } = espionne(base, 1);

    await ajouterPersonnePourVoix(db as unknown as PrismaClient, PERSONNE);

    expect(journal[0]).toMatch(FICHES);
    expect(journal[1]).toMatch(/FROM rencontres .*FOR NO KEY UPDATE/);
    expect(base.tables["clientContact"]).toHaveLength(1);
  });
});
