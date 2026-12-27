// Gardes de l'annuaire et de « Ma liste » (V4-10) : des outils libres, jamais un travail demandé. Aucun
// mot d'ordre, aucun compteur, aucun seuil ni challenge alimenté ; le carnet n'est lu ni par la console
// ni par le CRM.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

const V10 = "src/app/apporteur/dossier/[id]/[jeton]/_v10/annuaire";
const LECTURE = "src/features/apporteurs-reseau/annuaire";

const fichiers = (dossier: string): string[] =>
  readdirSync(dossier, { withFileTypes: true }).flatMap((e) => {
    const chemin = join(dossier, e.name).replaceAll("\\", "/");
    if (e.isDirectory()) return e.name === "__tests__" ? [] : fichiers(chemin);
    return /\.tsx?$/.test(e.name) && !/\.(spec|test)\./.test(e.name) ? [chemin] : [];
  });
/** La source sans ses commentaires : une règle écrite en commentaire n'est pas un mot à l'écran. */
const code = (f: string) =>
  readFileSync(f, "utf8").replace(/\/\*[\s\S]*?\*\/|(^|[^:])\/\/.*$/gm, "$1");

const MOTS_INTERDITS =
  /\b(objectifs?|quotas?|challenges?|primes?|classements?|scores?|rang|points|badges?|niveaux?|performances?|progression|relanc\w*|missions?|tâches?|tournées?|obligatoires?|vous devez|il faut|secteur attribué|votre zone|votre portefeuille|km)\b/i;
/** Un nombre de choses annoncé (« 12 résultats », « 3 échanges »). */
const NOMBRE_DE =
  /(\d+|\$\{[^}]*\})\s*(résultats?|entreprises?|échanges?|fiches?|déclarations?)\b/i;

/** Tout ce qu'un fichier de textes peut écrire à l'écran. */
const chaines = (valeur: unknown): string[] =>
  typeof valeur === "string"
    ? [valeur]
    : typeof valeur === "object" && valeur !== null
      ? Object.values(valeur).flatMap(chaines)
      : [];

const SOURCES = [...fichiers(V10), ...fichiers(LECTURE)];

describe("annuaire : aucun mot d'ordre, compteur ni seuil", () => {
  it("le motif attrape ce qu'il doit attraper", () => {
    for (const t of ["Votre objectif", "Relancez-le", "à 3 km", "12 points"])
      expect(t).toMatch(MOTS_INTERDITS);
    expect("12 résultats").toMatch(NOMBRE_DE);
  });

  it("les textes des écrans", async () => {
    const trouver = await import("@/app/apporteur/dossier/[id]/[jeton]/_v10/annuaire/textes");
    const echanges =
      await import("@/app/apporteur/dossier/[id]/[jeton]/_v10/annuaire/textes-echanges");
    const textes = chaines([trouver.TEXTES_TROUVER, echanges.TEXTES_ECHANGES]);
    expect(textes.length).toBeGreaterThan(30);
    expect(textes.filter((t) => MOTS_INTERDITS.test(t) || NOMBRE_DE.test(t))).toEqual([]);
  });

  it("aucun texte écrit en dur dans les écrans ne contourne la règle", () => {
    expect(SOURCES.length).toBeGreaterThan(8);
    const ecrans = fichiers(V10).filter((f) => f.endsWith(".tsx"));
    const ecrits = ecrans.flatMap((f) =>
      [...code(f).matchAll(/>\s*([A-ZÀ-Ü][^<>{}=;]{3,})\s*</g)].map((m) => `${f} : ${m[1]}`),
    );
    expect(ecrits).toEqual([]);
  });

  it("ni challenge, ni prime, ni jauge, ni compte en base", () => {
    for (const f of SOURCES) {
      const s = code(f);
      expect(s, f).not.toMatch(/from "[^"]*(challenge|prime|palier)[^"]*"/i);
      expect(s, f).not.toMatch(
        /<progress|<meter|role="(progressbar|meter)"|\.count\(|\.aggregate\(/,
      );
      expect(s, f).not.toMatch(NOMBRE_DE);
    }
  });

  it("aucun challenge ne lit l'annuaire ni « Ma liste »", () => {
    const challenges = fichiers("src").filter((f) => /challenge|palier/i.test(f));
    expect(challenges.length).toBeGreaterThan(10);
    for (const f of challenges)
      expect(code(f), f).not.toMatch(/annuaire\/(lecture|echanges)|apporteurListe|apporteur_liste/);
  });

  it("le carnet : ni console, ni CRM, ni tâche de fond", () => {
    const fermes = fichiers("src").filter((f) =>
      /\(admin\)|components\/admin|app\/api\/|server\/|crm-sync|partners-sync/.test(f),
    );
    expect(fermes.length).toBeGreaterThan(500);
    const lecteurs = fermes.filter((f) =>
      /\.apporteur(Liste|ListeInterlocuteur|Transmission)\.|apporteur_(liste|transmissions)/.test(
        code(f),
      ),
    );
    expect(lecteurs).toEqual([]);
  });
});
