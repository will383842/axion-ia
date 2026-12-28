// @vitest-environment node
/**
 * ⛔ « Déplacer » verrouille le rendez-vous AVANT de le lire : un autre geste
 * en cours sur lui (déplacement, rangement, écriture de ses faits) se termine
 * d'abord, puis on lit où il est.
 *
 * Mutation qui fait rougir : retirer le `SELECT … FOR UPDATE`, ou le placer
 * après la lecture → le journal nomme l'ancienne fiche, pas la vraie.
 * Angle mort : l'attente réelle du verrou est celle de Postgres ; ici on
 * rejoue ce que l'autre geste a validé pendant cette attente.
 */

import { describe, expect, it } from "vitest";

import type { BaseTransactionnelle, Tx } from "../base";
import { deplacerRencontre } from "../deplacer";
import { dossierEnMemoire, fiche, id } from "./_dossier-en-memoire";

const ADMIN = "00000000-0000-4000-8000-0000000000ad";

describe("⛔ déplacer verrouille la rencontre avant de la lire", () => {
  it("part de la fiche où l'autre déplacement l'a laissée", async () => {
    const a = fiche({ raisonSociale: "Fiche A" });
    const b = fiche({ raisonSociale: "Fiche B" });
    const c = fiche({ raisonSociale: "Fiche C" });
    const rencontreId = id(5);
    const base = dossierEnMemoire({
      client: [a, b, c],
      rencontre: [
        {
          id: rencontreId,
          source: "calendly",
          type: "visio",
          titre: "t",
          clientId: a["id"],
          rattachementStatut: "valide",
          calendlyEventId: null,
          estTestInterne: false,
        },
      ],
    });
    const db = base.client as unknown as BaseTransactionnelle;
    const verrous: string[] = [];
    // Pendant l'attente du verrou, un premier déplacement (A → B) est validé.
    const avecAttente: BaseTransactionnelle = {
      $transaction: <T>(fn: (tx: Tx) => Promise<T>) =>
        db.$transaction((tx) =>
          fn(
            new Proxy(tx, {
              get(t, nom, recepteur) {
                if (nom !== "$queryRaw") return Reflect.get(t, nom, recepteur) as unknown;
                return async (sql: TemplateStringsArray) => {
                  verrous.push(sql.join("?"));
                  const ligne = base.tables["rencontre"]?.[0] as Record<string, unknown>;
                  ligne["clientId"] = b["id"];
                  return [{ id: rencontreId }];
                };
              },
            }),
          ),
        ),
    };

    await deplacerRencontre(avecAttente, {
      rencontreId,
      versClientId: c["id"] as string,
      parAdminId: ADMIN,
    });

    expect(verrous.join()).toMatch(/FROM rencontres[\s\S]*FOR UPDATE/);
    expect(base.tables["rencontreRattachementEvenement"]?.[0]?.["ancienClientId"]).toBe(b["id"]);
  });
});
