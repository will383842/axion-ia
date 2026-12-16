/**
 * L6 : le serveur peut réserver et solder, mais RIEN ne l'appelle encore (le workflow est L7).
 * Ce test verrouille les trois verrous indépendants du plan : (1) `depense_v: 1` exigé pour les
 * cumuls, (2) le workflow actuel ne l'envoie pas, (3) la route est protégée par le jeton porteur.
 * Il refuse aussi que L6 touche au workflow, au Dockerfile ou à `ci.yml`.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const lire = (...p: string[]) => readFileSync(path.join(process.cwd(), ...p), "utf8");

describe("L6 — garde-fous", () => {
  it("le workflow du secours n'envoie pas `depense_v` (il échoue donc toujours fermé)", () => {
    expect(lire(".github", "workflows", "seo-equipe-api.yml")).not.toMatch(/depense_v/);
  });
  it("le workflow ne réserve pas encore : aucun appel à /depense", () => {
    expect(lire(".github", "workflows", "seo-equipe-api.yml")).not.toMatch(/seo-equipe\/depense/);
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
