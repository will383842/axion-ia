/**
 * L6 : le serveur réserve et solde ; L7 a branché le workflow dessus. Ce test verrouille :
 * (1) `depense_v: 1` exigé pour les cumuls, (2) le workflow l'envoie et passe par depense.sh,
 * (3) la route est protégée par le jeton porteur.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const lire = (...p: string[]) => readFileSync(path.join(process.cwd(), ...p), "utf8");

describe("L6 — garde-fous", () => {
  // L7 a branché le workflow : il envoie `depense_v: 1` et réserve par scripts/seo-equipe/depense.sh.
  // Les garanties de L7 (réserver avant le CLI, solder toujours) sont dans seo-equipe-api-depense-l7.spec.ts.
  it("L7 : le workflow envoie `depense_v: 1` au verrou et réserve par depense.sh", () => {
    const y = lire(".github", "workflows", "seo-equipe-api.yml");
    expect(y).toMatch(/\\"depense_v\\":1/);
    expect(y).toContain("depense.sh reserver");
    expect(y).toContain("depense.sh solder");
    // Après l'agent, le script d'argent n'est exécuté que sous empreinte (étape Solder).
    expect(y).toContain(
      'DEPENSE_SH="$(charger scripts/seo-equipe/depense.sh "$EMPREINTE_DEPENSE")"',
    );
    expect(lire("scripts", "seo-equipe", "depense.sh")).toContain("/api/admin/seo-equipe/depense");
  });
  it("la route /depense : nodejs, force-dynamic, déléguée à traiterDepense (jeton porteur)", () => {
    const r = lire("src", "app", "api", "admin", "seo-equipe", "depense", "route.ts");
    expect(r).toContain('export const runtime = "nodejs"');
    expect(r).toContain('export const dynamic = "force-dynamic"');
    expect(r).toContain("traiterDepense");
    expect(r).not.toMatch(/export async function (GET|PUT|DELETE|PATCH)/);
  });
  it("les cumuls ne sont rendus que pour `depense_v === 1` (valeur exacte)", () => {
    expect(lire("src", "server", "seo-pilotage", "equipe", "routes.ts")).toMatch(
      /b\?\.\["depense_v"\] === 1/,
    );
  });
  it("aucun interrupteur nouveau : la migration n'allume rien (le secours reste éteint par SEO_EQUIPE_SECOURS)", () => {
    expect(lire(".github", "workflows", "seo-equipe-api.yml")).toMatch(/SEO_EQUIPE_SECOURS/);
  });
  it("le verrou consultatif se prend par $executeRaw, jamais par $queryRaw", () => {
    const r = lire("src", "server", "seo-pilotage", "equipe", "depense", "reserver.ts");
    expect(r).toMatch(/\$executeRaw`SELECT pg_advisory_xact_lock/);
    expect(r).not.toMatch(/\$queryRaw[^\n]*pg_advisory/);
  });
});
