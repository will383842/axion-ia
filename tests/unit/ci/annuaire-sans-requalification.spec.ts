// Gardes de l'annuaire et de « Ma liste » (V4-10) : des outils libres, jamais un travail demandé. Aucun
// mot d'ordre, aucun compteur, aucun seuil ni challenge alimenté ; le carnet n'est lu ni par la console
// ni par le CRM.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { MOTS_INTERDITS } from "./_annuaire-mots-interdits";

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

  it("le carnet : son service n'est pas importé non plus (les retours du CRM ont leur module)", () => {
    const fermes = fichiers("src").filter((f) =>
      /\(admin\)|components\/admin|app\/api\/|server\/|crm-sync|partners-sync/.test(f),
    );
    const import_ =
      /(from|import\()\s*"[^"]*(apporteurs-reseau\/ma-liste|apporteurs-reseau\/carnet\/(?!retours-crm")[^"]*)"/;
    expect('from "@/features/apporteurs-reseau/carnet/service"').toMatch(import_);
    // Seul l'envoi d'un contact transmis exprès par l'apporteur (lot 10-E2) lit le module des copies figées.
    const ENVOI = "src/server/crm-sync/reseau-transmission.ts";
    // Et les gestes de la console sur les carnets (effacer à la demande, fin de contrat, relance).
    const GESTES: Record<string, string> = {
      [ENVOI]: "transmission",
      "src/components/admin/apporteurs/fiche/BlocCarnet.tsx": "console",
      "src/server/rgpd/ecarter-au-lieu-d-effacer.ts": "comptage",
    };
    const sansEnvoi = (f: string) => {
      const permis = GESTES[f.replaceAll("\\", "/")];
      return permis
        ? code(f).replaceAll(`"@/features/apporteurs-reseau/carnet/${permis}"`, "")
        : code(f);
    };
    expect(code(ENVOI)).toMatch(import_);
    expect(fermes.filter((f) => import_.test(sansEnvoi(f)))).toEqual([]);
  });
});
