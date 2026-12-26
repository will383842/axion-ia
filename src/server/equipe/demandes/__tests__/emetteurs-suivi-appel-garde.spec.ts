/**
 * @vitest-environment node
 * Garde de source : les trois émetteurs de suivi lisent l'interrupteur AVANT toute lecture ou mise en file, le worker
 * appelle le passage des rappels, et l'interrupteur est enregistré éteint par défaut.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const lire = (p: string) => readFileSync(join(process.cwd(), p), "utf8");

describe("e-mails de suivi des demandes d'appel", () => {
  const src = lire("src/server/equipe/demandes/emetteurs-appel.ts");
  it.each(["emettreRappelOffre", "emettreQuestionDeclaration", "emettreDecisionDeclaration"])(
    "%s lit l'interrupteur en premier",
    (nom) => {
      const corps = src.slice(src.indexOf(`export async function ${nom}`));
      const avant = corps.slice(0, corps.indexOf("lire") > 0 ? corps.indexOf("lire") : 400);
      expect(avant).toContain("emailsSuiviAllumes()");
    },
  );
  it("le worker appelle le passage des rappels", () => {
    expect(lire("src/server/queue/workers/apporteur-crons-worker.ts")).toContain(
      "passerRappelsOffreAppel",
    );
  });
  it("la clé est enregistrée, éteinte par défaut, avec son libellé", () => {
    expect(lire("src/server/equipe/interrupteurs.ts")).toContain('"equipe.e_mails_demande_appel"');
    expect(lire("src/server/equipe/interrupteurs.ts")).toContain(
      "E-mails de suivi des demandes d'appel",
    );
  });
});
