/**
 * C50 : inventaire. Tout fichier de `src/` qui appelle directement la porte (`evaluerPorte`,
 * `evaluerPorteAvec`), le contrôle avant publication ou `verifierPorteSansTolerance` doit être sur la
 * liste blanche ci-dessous, et les fichiers qui DÉCIDENT « bloquant ou non » doivent passer par
 * `decider` (`decision-unique.ts`). Un nouveau chemin qui rappelle la porte avec ses propres options de
 * tolérance fait échouer ce test : il faut le brancher sur la fonction unique, puis l'ajouter ici avec
 * sa raison.
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { describe, expect, it } from "vitest";
import { CRITERES_FORME } from "../../chaine/contrat-porte";
import { CRITERES_FORME_NON_BLOQUANTS } from "../criteres-forme";

const RACINE = join(__dirname, "..", "..", "..", "..", "..");
const SRC = join(RACINE, "src");

/** Fichier → raison. Tout appel direct hors de cette liste est refusé. */
const LISTE_BLANCHE: Readonly<Record<string, string>> = {
  "src/server/content-gen/porte-qualite/porte.ts": "définition de la porte",
  "src/server/content-gen/porte-qualite/index.ts": "ré-export",
  "src/server/content-gen/porte-qualite/a-blanc.ts":
    "approbation (liste, fiche, console, masse, campagne) : décide par decider",
  "src/server/content-gen/porte-qualite/point-final.ts":
    "publication du worker (humaine et automatique) : décide par decider",
  "src/server/content-gen/porte-qualite/mode-maj.ts":
    "mise à jour d'un article existant : décide par decider",
  "src/server/content-gen/porte-qualite/observation.ts":
    "mode ombre : écrit un verdict, ne bloque rien",
  "src/server/content-gen/depot/depot.ts":
    "dépôt hors application : verdict consigné, ne bloque rien",
  "src/server/content-gen/chaine/branchement/ports-io.ts":
    "porte du générateur : la chaîne classe fond/forme avec criteres-forme.ts (source unique)",
  "src/server/content-gen/plan-365/publication-auto.ts":
    "définition de verifierPorteSansTolerance : lit le verdict par decider",
  "src/server/queue/workers/content-publish-worker.ts":
    "appelle verifierPorteSansTolerance, qui lit le verdict par decider",
};

/** Fichiers qui tranchent « bloque ou non » : ils DOIVENT passer par la fonction unique. */
const DOIVENT_DECIDER: ReadonlyArray<string> = [
  "src/server/content-gen/porte-qualite/a-blanc.ts",
  "src/server/content-gen/porte-qualite/point-final.ts",
  "src/server/content-gen/porte-qualite/mode-maj.ts",
  "src/server/content-gen/plan-365/publication-auto.ts",
];

const APPEL_DIRECT =
  /\bevaluerPorte(?:Avec)?\s*\(|\bverifierPorteSansTolerance\s*\(|controle-avant-publication/;
/** Anciennes listes de tolérance, supprimées : une seule liste de forme existe. */
const ANCIENNES_LISTES =
  /CRITERES_PORTE_DE_FORME|CRITERES_FORME_DEROGEABLES|estCritereDeFormeDeLaPorte|derogationForme|evaluerDerogationHumaine|analyserFormeSeule/;

/**
 * Course avec un fichier témoin : `tests/unit/ci/mcp-ne-fuit-aucun-chemin-admin.spec.ts` crée puis
 * retire `src/server/mcp/__temoin-de-garde.ts` pendant que ce test parcourt les sources. Un fichier
 * ou dossier disparu entre le listage et sa lecture (ENOENT seulement) est ignoré ; toute autre
 * erreur est relancée telle quelle.
 */
function siPresent<T>(lecture: () => T): T | undefined {
  try {
    return lecture();
  } catch (erreur) {
    if ((erreur as NodeJS.ErrnoException).code === "ENOENT") return undefined;
    throw erreur;
  }
}

function fichiersSource(dossier: string, sortie: string[] = []): string[] {
  for (const nom of siPresent(() => readdirSync(dossier)) ?? []) {
    const chemin = join(dossier, nom);
    const st = siPresent(() => statSync(chemin));
    if (!st) continue;
    if (st.isDirectory()) {
      if (nom === "node_modules" || nom === "__tests__") continue;
      fichiersSource(chemin, sortie);
    } else if (/\.(ts|tsx)$/.test(nom) && !/\.(spec|test)\.tsx?$/.test(nom)) {
      sortie.push(chemin);
    }
  }
  return sortie;
}

const rel = (f: string): string => relative(RACINE, f).split(sep).join("/");
const fichiers = fichiersSource(SRC).flatMap((f) => {
  const texte = siPresent(() => readFileSync(f, "utf8"));
  return texte === undefined ? [] : [{ chemin: rel(f), texte }];
});

describe("décision unique : inventaire des chemins qui appellent la porte", () => {
  it("aucun fichier hors liste blanche n'appelle la porte ou le contrôle avant publication", () => {
    const hors = fichiers
      .filter((f) => APPEL_DIRECT.test(f.texte) && !(f.chemin in LISTE_BLANCHE))
      .map((f) => f.chemin);
    expect(hors).toEqual([]);
  });

  it("la liste blanche ne contient aucun fichier disparu ou qui n'appelle plus rien", () => {
    const mortes = Object.keys(LISTE_BLANCHE).filter((c) => {
      const f = fichiers.find((x) => x.chemin === c);
      return !f || !APPEL_DIRECT.test(f.texte);
    });
    // `index.ts` réexporte sans appeler ; les autres doivent appeler.
    expect(mortes.filter((c) => !c.endsWith("porte-qualite/index.ts"))).toEqual([]);
  });

  it("les fichiers qui tranchent passent par la fonction unique `decider`", () => {
    for (const c of DOIVENT_DECIDER) {
      const f = fichiers.find((x) => x.chemin === c);
      expect(f, c).toBeDefined();
      expect(f!.texte, c).toMatch(/from "(?:\.\/|\.\.\/porte-qualite\/)decision-unique"/);
      expect(f!.texte, c).toMatch(/\bdecider\(/);
    }
  });

  it("aucune ancienne liste de tolérance (forme dérogeable, forme du plan 365, dérogation humaine) ne subsiste", () => {
    const restes = fichiers
      .filter((f) => ANCIENNES_LISTES.test(f.texte) && !f.chemin.endsWith("decision-unique.ts"))
      .map((f) => f.chemin);
    expect(restes).toEqual([]);
  });

  it("la chaîne du générateur classe fond / forme comme la décision unique (liste copiée, gardée identique)", () => {
    const inter = CRITERES_FORME.filter((id) => CRITERES_FORME_NON_BLOQUANTS.has(id)).sort();
    const attendus = [...CRITERES_FORME_NON_BLOQUANTS].filter((id) => /^B\d+$/.test(id)).sort();
    expect(inter).toEqual(attendus);
    // Hors liste unique : seuls les critères jamais écrits (B09, B12, B16) et B11 (jugé cause par cause).
    expect(CRITERES_FORME.filter((id) => !CRITERES_FORME_NON_BLOQUANTS.has(id)).sort()).toEqual([
      "B09",
      "B11",
      "B12",
      "B16",
    ]);
  });

  it("aucun chemin de contenu n'offre « Publier quand même » (la forme ne bloque jamais, le fond ne se contourne pas)", () => {
    const restes = fichiers
      .filter((f) =>
        /approveReviewFormeSeule|publierQuandMemeDepuis(?:Console|Fiche)|demanderDerogationForme/.test(
          f.texte,
        ),
      )
      .map((f) => f.chemin);
    expect(restes).toEqual([]);
  });
});
