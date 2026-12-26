/**
 * Lot 6-C3 — ce que la console V10 doit garder. Les écrans ci-dessous ne lisent PAS l'interrupteur
 * de la console V10 : allumée ou éteinte, c'est la même page qui est servie.
 */
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

const CONSOLE = path.join(process.cwd(), "src/app/[locale]/(admin)/[adminPrefix]");
const COMPOSANTS = path.join(process.cwd(), "src/components/admin");
const INTERRUPTEUR = /consoleV10Active|APPORTEUR_CONSOLE_V10|interrupteur-console-v10/;

function sources(dossier: string): string[] {
  return readdirSync(dossier).flatMap((nom) => {
    const chemin = path.join(dossier, nom);
    if (statSync(chemin).isDirectory()) return nom === "__tests__" ? [] : sources(chemin);
    return /\.tsx?$/.test(nom) && !/\.spec\./.test(nom) ? [chemin] : [];
  });
}

describe("même page servie, console V10 allumée ou non", () => {
  it.each([
    ["à appeler maintenant, reprise, rappel", "collaborateurs/demandes/page.tsx"],
    ["examen d'un appel et reprise d'une demande", "collaborateurs/demandes/[id]/page.tsx"],
    ["valider et mettre en ligne (file)", "collaborateurs/a-valider/page.tsx"],
    ["valider et mettre en ligne (fiche)", "collaborateurs/[id]/page.tsx"],
    ["codes de secours", "2fa/setup/page.tsx"],
  ])("%s", (_fonction, page) => {
    expect(existsSync(path.join(CONSOLE, page))).toBe(true);
  });

  it.each([
    path.join(CONSOLE, "collaborateurs"),
    path.join(CONSOLE, "2fa"),
    path.join(COMPOSANTS, "collaborateurs"),
  ])("aucun fichier de %s ne lit l'interrupteur", (dossier) => {
    const fichiers = sources(dossier);
    expect(fichiers.length).toBeGreaterThan(0);
    expect(fichiers.filter((f) => INTERRUPTEUR.test(readFileSync(f, "utf8")))).toEqual([]);
  });
});
