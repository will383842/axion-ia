// Après « Clore » : aucun rappel ne part. Trois garanties, une par canal :
//   1. l'alerte « À appeler » du passage quotidien ignore un dossier classé ;
//   2. la liste (étape « dossier-classe ») ne le propose plus à appeler ;
//   3. le geste « Clore » classe le dossier dans la transaction qui écrit l'appel (donc le lien est
//      fermé et le dossier est dans la table des classés, que le passage lit).

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import { estAAppeler } from "@/lib/commercial-application/a-appeler";
import { etapeDuSuivi } from "@/lib/commercial-application/etape-suivi-apporteur";

const MAINTENANT = new Date("2026-12-20T10:00:00Z");

describe("après « Clore », aucun rappel ne part", () => {
  it("un dossier classé n'a plus d'étape « contrat envoyé » : jamais à appeler", () => {
    const etape = etapeDuSuivi(
      {
        dossier: {
          id: "d",
          statut: "dossier_en_cours",
          signeParSocieteAt: null,
          contratEnvoyeLe: new Date("2026-11-01T10:00:00Z"),
          classe: true,
        },
      },
      MAINTENANT,
    );
    expect(etape.type).toBe("dossier-classe");
    expect(estAAppeler(etape, { nombre: 0, dernier: null }, MAINTENANT)).toBe(false);
    expect(
      estAAppeler(
        etape,
        {
          nombre: 1,
          dernier: { id: "x", appeleAt: MAINTENANT, decision: "clore", revoirLe: null },
        },
        MAINTENANT,
      ),
    ).toBe(false);
  });

  it("le passage lit les classés et saute ces dossiers (idsClasses avant tout calcul)", () => {
    const src = readFileSync(
      join(process.cwd(), "src/features/apporteurs-reseau/a-appeler-passage.ts"),
      "utf8",
    );
    expect(src).toMatch(/apporteurReseauRetrait\.findMany\(\{\s*where: \{ remisLe: null \}/);
    expect(src).toMatch(/candidats\.filter\(\(c\) => !retires\.has\(c\.id\)\)/);
  });

  it("« Clore » classe dans la transaction de l'appel (jamais une ligne « clore » seule)", () => {
    const src = readFileSync(
      join(process.cwd(), "src/features/commercial-application/appels-relance.ts"),
      "utf8",
    );
    expect(src.indexOf("classerDansTransaction(tx")).toBeGreaterThan(0);
    expect(src.indexOf("classerDansTransaction(tx")).toBeLessThan(
      src.indexOf("tx.apporteurAppel.create"),
    );
  });
});
