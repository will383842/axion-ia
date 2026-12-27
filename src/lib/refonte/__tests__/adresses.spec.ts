import { existsSync, readdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";

import { ADRESSES_REFONTE, CHASSIS_REFONTE } from "../adresses";
import { REFONTE, type PageRefonte } from "../pages";

const CLES = Object.keys(REFONTE.pages) as PageRefonte[];

/** Vrai si une route de `src/app/[locale]` sert ces segments (`[x]` accepte tout, sauf la route attrape-tout). */
function routeExiste(dossier: string, segments: readonly string[]): boolean {
  const [tete, ...reste] = segments;
  if (tete === undefined) return existsSync(join(dossier, "page.tsx"));
  return readdirSync(dossier, { withFileTypes: true }).some(
    (d) =>
      d.isDirectory() &&
      (d.name === tete || /^\[[^.\]]+\]$/.test(d.name)) &&
      routeExiste(join(dossier, d.name), reste),
  );
}

describe("adresses des pages de la refonte", () => {
  it("chaque clé du registre a une adresse en /fr et un libellé, et aucune clé en trop", () => {
    expect(CLES.length).toBeGreaterThan(100);
    expect(Object.keys(ADRESSES_REFONTE).sort()).toEqual([...CLES].sort());
    for (const cle of CLES) {
      expect(ADRESSES_REFONTE[cle].chemin, cle).toMatch(/^\/fr(\/[a-z0-9-]+)*$/);
      expect(ADRESSES_REFONTE[cle].libelle.trim(), cle).not.toBe("");
    }
  });

  it("chaque adresse correspond à une route du site (sauf la page d'erreur, introuvable exprès)", () => {
    const racine = resolve(process.cwd(), "src/app/[locale]");
    const mortes = CLES.filter(
      (cle) => !routeExiste(racine, ADRESSES_REFONTE[cle].chemin.split("/").slice(2)),
    );
    expect(mortes).toEqual(["erreur"]);
  });

  it.each([
    ["cas-usage-hub", "cas-usage"],
    ["carrieres", "carriere-offre"],
    ["carriere-postuler", "candidature-spontanee"],
    ["livres", "livre-fiche"],
  ] as const)("%s et %s partagent leur groupe, et personne d'autre", (a, b) => {
    const groupe = ADRESSES_REFONTE[a].groupe;
    expect(groupe).toBeTruthy();
    expect(CLES.filter((c) => ADRESSES_REFONTE[c].groupe === groupe).sort()).toEqual([a, b].sort());
  });

  it("les clés exclues et les pages à jeton ne sont pas modifiables", () => {
    const exclues: readonly PageRefonte[] = [
      "portail",
      "erreur",
      "cas-concrets",
      "landing",
      "avis-donner",
      "avis-collaborateur",
      "espace-formateur",
      "espace-ressources",
      "espace-client",
      "confirmation-newsletter",
      "verifier-attestation",
      "questionnaire-client",
      "desabonnement",
      "mes-donnees",
      "vivier-opposition",
      "robot",
      "appel-annuler",
      "appel-reporter",
      "completer-candidature",
      "candidature-supprimer",
      "apporteur-video-merci",
    ];
    expect(CLES.filter((c) => !ADRESSES_REFONTE[c].modifiable).sort()).toEqual([...exclues].sort());
    expect(CHASSIS_REFONTE.header.modifiable).toBe(false);
    expect(CHASSIS_REFONTE.footer.modifiable).toBe(false);
  });
});
