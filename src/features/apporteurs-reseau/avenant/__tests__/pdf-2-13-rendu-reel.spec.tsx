// @vitest-environment node
/** Rendu RÉEL du certificat de l'avenant n° 4 : les cases y sont celles de son article 7. */
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { empreinte } from "../../contrat-pdf";
import { detailDesCases } from "../acceptation-regles";
import { rendreAvenantPdf, rendrePreuveAvenantPdf } from "../acceptation-pdf";
import {
  TEXTE_AVENANT_2_13,
  TEXTE_CONTRAT_2_13_SHA256,
  casesAvenant2_13,
} from "../texte-avenant-2-13";

/** Texte lisible du PDF (pdftotext). `null` si l'outil est absent : seul le contrôle de structure reste. */
function lire(b: Buffer): string | null {
  const dossier = mkdtempSync(join(tmpdir(), "pdf-avenant-4-"));
  try {
    const f = join(dossier, "a.pdf");
    writeFileSync(f, b);
    return execFileSync("pdftotext", ["-layout", f, "-"]).toString().replace(/\s+/g, " ");
  } catch {
    return null;
  } finally {
    rmSync(dossier, { recursive: true, force: true });
  }
}

describe("avenant n° 4 : certificat réel", () => {
  it("cite les cases de l'article 7, jamais de l'article 5", async () => {
    const cases = casesAvenant2_13("2.9");
    const cochees = cases.filter((c) => c.obligatoire).map((c) => c.cle);
    const b = await rendrePreuveAvenantPdf({
      versionDepart: "2.9",
      versionCible: "2.13",
      preuve: {
        cases: cochees,
        casesDetail: detailDesCases(cases, cochees),
        ipHash: "ip-hachee-essai",
        navigateur: "Chrome sur Android",
        accepteAt: "2027-02-10T10:00:00.000Z",
        texteAvenantSha256: empreinte(TEXTE_AVENANT_2_13),
        texteRempli: TEXTE_AVENANT_2_13,
        texteRempliSha256: empreinte(TEXTE_AVENANT_2_13),
        texteContratSha256: TEXTE_CONTRAT_2_13_SHA256,
        ficheCommissions: { cle: "k", sha256: "empreinte-fiche-essai" },
        versionDepart: "2.9",
        versionCible: "2.13",
      },
    });
    expect(b.subarray(0, 4).toString()).toBe("%PDF");
    const t = lire(b);
    if (t === null) return;
    expect(t).toContain("Cases de l'article 7 :");
    expect(t).not.toContain("Cases de l'article 5 :");
    expect(t).toContain("fiche des commissions jointe (annexe 1 bis) : empreinte-fiche-essai");
  });
});

describe("avenant n° 4 : le texte en PDF", () => {
  it("chaque puce est sur sa ligne, sans accent grave", async () => {
    const b = await rendreAvenantPdf({
      texteAvenant: "- premiere puce\n- seconde puce\n\nEmpreinte `abc`.",
      versionDepart: "2.9",
      versionCible: "2.13",
      preuve: {
        cases: [],
        ipHash: null,
        navigateur: null,
        accepteAt: "2027-02-10T10:00:00.000Z",
        texteAvenantSha256: "a",
        texteRempli: "x",
        texteRempliSha256: "a",
        texteContratSha256: "a",
        versionDepart: "2.9",
        versionCible: "2.13",
      },
    });
    const t = lire(b);
    if (t === null) return;
    expect(t).toContain("• premiere puce • seconde puce");
    expect(t).toContain("Empreinte abc.");
  });
});
