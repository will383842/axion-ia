import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import { libelleIssueEnvoi } from "../libelle-issue-envoi";
import { casesAContresigner } from "../cases-a-contresigner";

describe("libelleIssueEnvoi : les codes de la file d'e-mails sont traduits", () => {
  it.each(["en-validation", "retenu", "indisponible", "fiche-retiree"] as const)(
    "%s : une phrase française, sans le code",
    (code) => {
      const t = libelleIssueEnvoi(code);
      expect(t.length).toBeGreaterThan(20);
      expect(t).not.toContain(code);
      expect(t).toMatch(/e-mail/i);
    },
  );

  it("dit exactement si l'e-mail est parti ou non", () => {
    expect(libelleIssueEnvoi("en-validation")).toMatch(/attente de validation/);
    expect(libelleIssueEnvoi("indisponible")).toMatch(/pas parti/);
    expect(libelleIssueEnvoi("fiche-retiree")).toMatch(/retirée du réseau/);
  });

  it("verification.ts n'écrit plus jamais un code brut dans un message", () => {
    const src = readFileSync(join(__dirname, "..", "verification.ts"), "utf8");
    expect(src).not.toMatch(/e-mail : \$\{r\}/);
  });
});

describe("casesAContresigner", () => {
  it("aucune, une ou deux cases, numérotées dans l'ordre d'affichage", () => {
    expect(casesAContresigner({ alerteNom: null, kbisACocher: null })).toEqual([]);
    expect(casesAContresigner({ alerteNom: "x", kbisACocher: null })).toEqual(["nom"]);
    expect(casesAContresigner({ alerteNom: null, kbisACocher: "y" })).toEqual(["kbis"]);
    expect(casesAContresigner({ alerteNom: "x", kbisACocher: "y" })).toEqual(["nom", "kbis"]);
  });
});
