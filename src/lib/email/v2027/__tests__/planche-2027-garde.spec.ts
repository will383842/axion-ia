/**
 * Garde statique de la planche des e-mails 2027 (lot E0) : page ADMIN, serveur, sans JavaScript client,
 * `noindex`, et chaque rendu passe par le masquage des secrets puis les liens ouvrables.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const PAGE = path.resolve(
  __dirname,
  "../../../../app/[locale]/(admin)/[adminPrefix]/emails/planche-2027/page.tsx",
);
const source = readFileSync(PAGE, "utf8");

describe("page « planche-2027 »", () => {
  it("exige une session, est dynamique et non indexable", () => {
    // Droits lus dans le SSOT (`gardePage`), jamais une liste de rôles écrite dans la page.
    expect(source).toMatch(/await gardePage\("consultation", `\/fr\/\$\{adminPrefix\}\/login`\)/);
    expect(source).toMatch(/if \(!acces\.autorise\)/);
    // Administrateurs seulement, par le prédicat du SSOT, AVANT tout rendu.
    expect(source).toMatch(/if \(!peutVoirPlancheEmails2027\(acces\.role\)\)/);
    expect(source.indexOf("peutVoirPlancheEmails2027(acces.role)")).toBeLessThan(
      source.indexOf("EMAIL_TEMPLATE_NAMES.filter"),
    );
    expect(source).not.toMatch(/role !== "admin"/);
    expect(source).toMatch(/TAILLE_LOT/);
    expect(source).toMatch(/dynamic = "force-dynamic"/);
    expect(source).toMatch(/robots: \{ index: false, follow: false \}/);
  });
  it("composant serveur : aucun JavaScript client", () => {
    expect(source).not.toMatch(/^\s*["']use client["']/m);
    expect(source).not.toMatch(/\buse(State|Effect|Ref|Transition)\b/);
  });
  it("chaque rendu est masqué puis rendu ouvrable, avec le châssis 2027 forcé", () => {
    expect(source).toContain("masquerSecretsEmail");
    expect(source).toContain("rendreLiensOuvrables");
    expect(source).toContain("apercu2027: true");
    expect(source.indexOf("masquerSecretsEmail(")).toBeLessThan(
      source.indexOf("rendreLiensOuvrables("),
    );
  });
  it("la liste vient de `EMAIL_TEMPLATE_NAMES` (jamais recopiée) et le cadre est celui du lecteur commun", () => {
    expect(source).toContain("EMAIL_TEMPLATE_NAMES");
    expect(source).toContain("<LecteurEmail");
    expect(source).not.toContain("<iframe");
    expect(source).not.toMatch(/allow-scripts|allow-same-origin/);
  });
});
