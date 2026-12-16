import { execFileSync } from "node:child_process";
import { describe, expect, it } from "vitest";

import { empreinteCleIndexNow, ligneJournalCleIndexNow } from "../indexnow-empreinte";

const CLE_FICTIVE = "cle-fictive-0123456789abcdef";

function empreinteScript(valeur: string): string {
  return execFileSync("bash", ["scripts/seo/empreinte-cle.sh"], {
    input: valeur,
    encoding: "utf8",
  });
}

describe("empreinte de la clé IndexNow", () => {
  it("12 caractères hexadécimaux, stable", () => {
    const e = empreinteCleIndexNow(CLE_FICTIVE);
    expect(e).toMatch(/^[0-9a-f]{12}$/);
    expect(empreinteCleIndexNow(CLE_FICTIVE)).toBe(e);
    expect(empreinteCleIndexNow(CLE_FICTIVE + "x")).not.toBe(e);
  });

  it("le script et la fonction donnent la même empreinte", () => {
    expect(empreinteScript(CLE_FICTIVE).trim()).toBe(empreinteCleIndexNow(CLE_FICTIVE));
  });

  it("🔴 la clé n'apparaît dans aucune sortie (script, fonction, ligne de journal)", () => {
    expect(empreinteScript(CLE_FICTIVE)).not.toContain(CLE_FICTIVE);
    expect(ligneJournalCleIndexNow({ INDEXNOW_KEY: CLE_FICTIVE })).not.toContain(CLE_FICTIVE);
    expect(ligneJournalCleIndexNow({ INDEXNOW_KEY: CLE_FICTIVE })).toBe(
      `indexnow: empreinte ${empreinteCleIndexNow(CLE_FICTIVE)}`,
    );
  });

  it("clé absente : le dit, sans empreinte", () => {
    expect(ligneJournalCleIndexNow({})).toBe("indexnow: clé absente");
    expect(ligneJournalCleIndexNow({ INDEXNOW_KEY: "" })).toBe("indexnow: clé absente");
  });
});
