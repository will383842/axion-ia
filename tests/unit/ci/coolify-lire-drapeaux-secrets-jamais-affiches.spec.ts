// `coolify-lire-drapeaux.yml` : nouveaux drapeaux (apporteurs, e-mail) ajoutés à la liste fermée, et
// GARANTIE qu'aucune valeur secrète ne s'affiche. On exécute le vrai programme `jq` du workflow sur
// des valeurs sentinelles : si l'une d'elles ressort, le test échoue.
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const lire = readFileSync(".github/workflows/coolify-lire-drapeaux.yml", "utf8");

function programmeJq(): string {
  const m = lire.match(/jq -r --argjson cles "\$cles" '\n([\s\S]*?)' 2>\/dev\/null\n\s+done/);
  if (!m) throw new Error("programme jq introuvable");
  return m[1]!;
}
function cles(): string[] {
  const m = lire.match(/cles='(\[[^\n]*\])'/);
  if (!m) throw new Error("liste fermée introuvable");
  return JSON.parse(m[1]!) as string[];
}
function afficher(envs: Array<{ key: string; value: string | null }>): string {
  return execFileSync("jq", ["-r", "--argjson", "cles", JSON.stringify(cles()), programmeJq()], {
    input: JSON.stringify(envs.map((e) => ({ ...e, is_preview: false }))),
    encoding: "utf8",
  });
}

const NOUVEAUX = [
  "APPORTEURS_VALIDATION_RDV",
  "APPORTEURS_EMAIL_REFUS",
  "APPORTEURS_KBIS_AUTO",
  "PARTNERS_SYNC_ENABLED",
  "ZEPTOMAIL_WEBHOOK_KEY",
  "CALENDLY_APPORTEUR_URL",
  "INDEXNOW_KEY",
  "BING_WMT_API_KEY",
  "REVALIDATE_SECRET",
];

describe("coolify-lire-drapeaux : nouveaux drapeaux", () => {
  it("sont dans la liste fermée", () => {
    for (const k of NOUVEAUX) expect(cles()).toContain(k);
  });

  it("🔴 la clé du webhook et l'URL Calendly ne s'affichent JAMAIS : présent / absent seulement", () => {
    const sortie = afficher([
      { key: "ZEPTOMAIL_WEBHOOK_KEY", value: "SENTINELLE-CLE-WEBHOOK-1234" },
      { key: "CALENDLY_APPORTEUR_URL", value: "https://calendly.com/SENTINELLE-URL" },
    ]);
    expect(sortie).not.toContain("SENTINELLE");
    expect(sortie).not.toContain("calendly.com");
    expect(sortie).toMatch(/ZEPTOMAIL_WEBHOOK_KEY = présent/);
    expect(sortie).toMatch(/CALENDLY_APPORTEUR_URL = présent/);
  });

  it("🔴 identifiants de la boîte Search Console (O12) : présent / absent seulement, même « true »", () => {
    const noms = [
      "GSC_BOITE_ZOHO_CLIENT_ID",
      "GSC_BOITE_ZOHO_CLIENT_SECRET",
      "GSC_BOITE_ZOHO_REFRESH_TOKEN",
      "GSC_BOITE_ZOHO_ACCOUNT_ID",
    ];
    for (const value of ["SENTINELLE-O12", "true"]) {
      const sortie = afficher(noms.map((key) => ({ key, value })));
      for (const k of noms) expect(sortie).toMatch(new RegExp(`^${k} = présent \\(`, "m"));
      expect(sortie).not.toMatch(/SENTINELLE|GSC_BOITE_ZOHO_\w+ = true/);
    }
    expect(afficher([])).toContain("GSC_BOITE_ZOHO_REFRESH_TOKEN = absent");
  });

  it("🔴 clés d'indexation et de revalidation : présent / absent seulement, même si la valeur est « true »", () => {
    const noms = ["INDEXNOW_KEY", "BING_WMT_API_KEY", "REVALIDATE_SECRET"];
    const sortie = afficher(noms.map((key) => ({ key, value: `SENTINELLE-${key}` })));
    expect(sortie).not.toContain("SENTINELLE");
    const vraies = afficher(noms.map((key) => ({ key, value: "true" })));
    for (const k of noms) {
      expect(sortie).toContain(`${k} = présent (valeur non lisible)`);
      expect(vraies).toContain(`${k} = présent (valeur non lisible)`);
      expect(afficher([])).toContain(`${k} = absent`);
    }
  });

  it("absentes : « absent »", () => {
    const sortie = afficher([]);
    expect(sortie).toMatch(/ZEPTOMAIL_WEBHOOK_KEY = absent/);
    expect(sortie).toMatch(/CALENDLY_APPORTEUR_URL = absent/);
  });

  it("KB_FACT_FUSION_THEMES et les drapeaux non booléens : jamais la valeur, true/false seulement", () => {
    const sortie = afficher([
      { key: "KB_FACT_FUSION_THEMES", value: "SENTINELLE-THEME" },
      { key: "APPORTEURS_KBIS_AUTO", value: "true" },
      { key: "APPORTEURS_EMAIL_REFUS", value: "SENTINELLE-AUTRE" },
    ]);
    expect(sortie).not.toContain("SENTINELLE");
    expect(sortie).toMatch(/APPORTEURS_KBIS_AUTO = true/);
  });

  it("reste en lecture seule", () => {
    expect(lire).not.toMatch(/\b(PATCH|POST|PUT|DELETE)\b/);
  });
});
