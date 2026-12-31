/**
 * Toute route de `src/app` dont un segment porte un jeton doit être couverte par
 * `urlPorteUnSecret` : une nouvelle route à `[token]` ou `[jeton]` oubliée rougit ici.
 */

import { readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { urlPorteUnSecret } from "./routes-privees";

const APP = join(process.cwd(), "src", "app");
/** Paramètres dont la valeur est un secret. */
const PARAMETRE_SECRET = /token|jeton|signature|secret|hash/i;

function routes(dossier: string, segments: string[] = []): string[][] {
  const trouvees: string[][] = [];
  for (const e of readdirSync(dossier, { withFileTypes: true })) {
    if (e.isDirectory()) {
      if (segments.length === 0 && e.name === "api") continue;
      trouvees.push(...routes(join(dossier, e.name), [...segments, e.name]));
    } else if (/^(page|route)\.tsx?$/.test(e.name)) {
      trouvees.push(segments);
    }
  }
  return trouvees;
}

/** Adresses d'exemple d'une route : avec et sans préfixe de langue. */
function adresses(segments: string[]): string[] {
  const visibles = segments.filter((s) => !/^\(.*\)$/.test(s));
  const localisee = visibles[0] === "[locale]";
  const reste = (localisee ? visibles.slice(1) : visibles).map((s) =>
    s.startsWith("[") ? "x1.y2-Z3" : s,
  );
  const chemin = `/${reste.join("/")}`;
  return localisee ? [chemin, `/fr${chemin}`, `/en${chemin}`] : [chemin];
}

const aSecret = routes(APP).filter((segments) =>
  segments.some((s) => s.startsWith("[") && PARAMETRE_SECRET.test(s)),
);

describe("routes à jeton de src/app", () => {
  it("le parcours trouve bien des routes à jeton", () => {
    expect(aSecret.length).toBeGreaterThan(15);
  });

  it("toutes sont écartées de la mesure", () => {
    const oubliees = aSecret.flatMap(adresses).filter((a) => !urlPorteUnSecret(a));
    expect(oubliees).toEqual([]);
  });
});

describe("familles nommées", () => {
  it.each([
    "/fr/espace-formateur/mission/abc.def",
    "/fr/espace-formateur/connexion/abc.def",
    "/fr/espace-ressources/connexion/abc.def",
    "/fr/verifier-attestation/abc.def",
    "/apporteur/dossier/12/abc.def",
    "/apporteur/dossier/12/abc.def/factures/F-1",
    "/apporteur/dossier/compte/3/abc",
    "/formateur/dossier/12/abc.def",
    "/questionnaire/12/abc.def",
    "/questionnaire/rappels/12/abc.def",
    "/questionnaire/preaudit/12/abc.def",
    "/document/12/abc.def",
    "/apporteur%2Fdossier%2F12%2Fabc",
  ])("écarte %s", (p) => {
    expect(urlPorteUnSecret(p)).toBe(true);
  });

  it.each([
    "/fr/espace-formateur",
    "/fr/espace-formateur/connexion",
    "/fr/espace-formateur/sessions/abc",
    "/fr/espace-ressources/connexion",
    "/fr/verifier-attestation",
    "/fr/apporteur-affaires",
    "/fr/apporteur-affaires/video",
    "/fr/questionnaire-barometre-ia-2027",
    "/fr/formations",
    "/fr/observatoire-ia/participer",
  ])("laisse mesurer %s", (p) => {
    expect(urlPorteUnSecret(p)).toBe(false);
  });
});
