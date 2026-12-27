// Garde-fous du dirigeant : un challenge est une INVITATION LIBRE (risque de salariat, §1.5).
// Le message d'annonce unique est autorisé depuis le 05/12/2026 ; rien d'autre ne l'est.
// Les modules qui touchent au contrat, au manquement, à la résiliation ou aux relances
// n'importent AUCUN code de challenge ; aucun envoi d'e-mail ne vient des challenges ; aucun
// champ de rang ou de participants.
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/server/reviews/queries", () => ({
  getPublishedReviewStats: async () => ({ count: 0, average: 0 }),
}));

import { EMAIL_TEMPLATE_NAMES } from "@/lib/email/templates";

const AR = join(__dirname, "..");
const lire = (f: string) => readFileSync(join(AR, f), "utf8");
const SRC = join(AR, "..", "..");
const NOM_ANNONCE = '"apporteur-challenge-annonce"';
const IMPORT_ETAPE = /^.*from "\.\/etape-annonce-challenge";?\s*$/gm;
const ENTREE_ETAPE = /^.*\["annonce-challenge",.*$/gm;
const NOM_ETAPE_DU_TYPE = /^\s*\| "annonce-challenge"\s*$/gm;
/** Lot 5-D3 : la publication programmée, geste de l'équipe (rien d'un apporteur). */
const IMPORT_PUBLICATION =
  /^import \{ etapePublicationProgrammee \} from "\.\/challenge-publication-programmee";$/m;
/** Lot 5-D3 : le CALENDRIER (la règle publiée, aucune donnée d'apporteur) s'exporte ; `rang` = niveau. */
const PERMIS_CALENDRIER: Record<string, RegExp> = {
  "challenge-import.ts": /"rang"|p\["rang"\]|\brang: i \+ 1\b/g,
  "challenge-publication-programmee.ts": /\brang: (?:true|"asc")|\bp\.rang\b/g,
  "challenge-duplication.ts": /\bexporterCalendrier\b|\brang: "asc"|\brang: i \+ 1\b/g,
};
// Page publique : le passage horaire rafraîchit les pages au changement de jour. Ces deux lignes
// exactes ne lisent aucune donnée d'apporteur ; toute autre mention rougit encore.
const RAFRAICHIR =
  /^(import \{ rafraichirAuChangementDeJour \} from "\.\/challenge-public-rafraichir";| {2}await rafraichirAuChangementDeJour\(maintenant\);)$/gm;

/** Tous les fichiers de `src/` (hors tests) qui contiennent `NOM_ANNONCE`. */
function fichiersQuiNommentLAnnonce(dossier = SRC): string[] {
  const trouves: string[] = [];
  for (const e of readdirSync(dossier, { withFileTypes: true })) {
    const chemin = join(dossier, e.name);
    if (e.isDirectory()) {
      if (e.name === "__tests__" || e.name === "node_modules") continue;
      trouves.push(...fichiersQuiNommentLAnnonce(chemin));
    } else if (/\.(ts|tsx)$/.test(e.name) && !/\.(spec|test)\./.test(e.name)) {
      if (readFileSync(chemin, "utf8").includes(NOM_ANNONCE)) trouves.push(chemin);
    }
  }
  return trouves;
}
const challenge = readdirSync(AR).filter(
  (f) => /^(challenge-|actions-challenges-)/.test(f) && f.endsWith(".ts"),
);

describe("challenges : invitation libre", () => {
  it("les fichiers de challenge existent", () => {
    expect(challenge.length).toBeGreaterThanOrEqual(4);
  });
  it("aucun module de manquement, résiliation, retrait ni passage quotidien n'importe les challenges", () => {
    for (const f of readdirSync(AR).filter(
      (x) =>
        /^(manquement|resiliation|retrait|declaration-regles|passage-quotidien|envois|relance)/.test(
          x,
        ) && x.endsWith(".ts"),
    )) {
      // Seules exceptions : le nom du gabarit d'annonce (envois.ts) et, une fois l'étape posée (fiche A3), l'import
      // de `./etape-annonce-challenge`, l'entrée `"annonce-challenge"` du passage quotidien et son nom dans le type des étapes. Rien d'autre.
      const lu = lire(f)
        .split(NOM_ANNONCE)
        .join("")
        .replace(IMPORT_ETAPE, "")
        .replace(IMPORT_PUBLICATION, "")
        .replace(ENTREE_ETAPE, "")
        .replace(NOM_ETAPE_DU_TYPE, "")
        .replace(RAFRAICHIR, "");
      expect(lu, f).not.toMatch(/challenge/i);
    }
  });
  it("un seul nom de gabarit contient « challenge »", () => {
    expect(EMAIL_TEMPLATE_NAMES.filter((n) => /challenge/i.test(n))).toEqual([
      "apporteur-challenge-annonce",
    ]);
  });
  it("seuls les fichiers d'inscription nomment le gabarit d'annonce ; un seul fichier pourra l'envoyer (A3)", () => {
    const AUTORISES = [
      "src/lib/email/templates/index.tsx",
      "src/server/queue/types.ts",
      "src/server/email/apercu/catalogue.ts",
      "src/server/email/apercu/payloads-exemple.ts",
      "src/server/email/outbox-policy.ts",
      // 2026-12-09 (R-03) : la liste fermée des sollicitations soumises à l'opposition.
      "src/server/email/verdict-envoi.ts",
      // Droit de lecture du corps des e-mails : classe le gabarit, ne l'envoie pas.
      "src/server/email/droit-corps-email.ts",
      // L6a : liste des gabarits réglables. L’annonce y figure parmi les EXCLUS ; ce fichier n’envoie rien.
      "src/server/email/templates-reglables.ts",
      "src/features/apporteurs-reseau/envois.ts",
      "src/features/apporteurs-reseau/libelle-gabarit.ts",
      // L'unique émetteur, posé par la fiche A3 (pas encore présent : le gabarit est INERTE).
      "src/features/apporteurs-reseau/etape-annonce-challenge.ts",
    ];
    const racine = join(SRC, "..");
    const nommeurs = fichiersQuiNommentLAnnonce().map((f) => f.slice(racine.length + 1));
    expect(nommeurs.filter((f) => !AUTORISES.includes(f))).toEqual([]);
  });
  it("aucun gabarit, aucune étape, aucune tâche ne mêle « challenge » à « relance », « rappel » ou « reminder »", () => {
    const melange =
      /challenge[\w-]*(relance|rappel|reminder)|(relance|rappel|reminder)[\w-]*challenge/i;
    for (const f of [
      join(SRC, "server/queue/types.ts"),
      join(SRC, "server/queue/queues.ts"),
      join(AR, "passage-quotidien.ts"),
      join(AR, "envois.ts"),
    ])
      expect(readFileSync(f, "utf8"), f).not.toMatch(melange);
    for (const n of EMAIL_TEMPLATE_NAMES) expect(n).not.toMatch(melange);
    for (const f of readdirSync(AR)) expect(f).not.toMatch(melange);
  });
  it("aucun envoi d'e-mail ni mise en file depuis les challenges", () => {
    for (const f of challenge)
      expect(lire(f), f).not.toMatch(/enqueueEmail|from "\.\/envois"|nodemailer|sendMail/);
  });
  it("aucun rang, aucun classement, aucun nombre de participants, aucun export", () => {
    for (const f of challenge) {
      const code = lire(f)
        .replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, "")
        // Seule exception : la colonne `rang` numérote les NIVEAUX d'un challenge (1, 2, 3), jamais
        // une place d'apporteur. Cette ligne d'écriture exacte, et rien d'autre.
        .replace(/^\s*rang: i \+ 1,$/m, "")
        .replace(PERMIS_CALENDRIER[f] ?? /(?!)/g, "")
        // Le règlement validé dit qu'il n'y a PAS de classement (contrat, article 4.8.1).
        .replace("sans objectif et sans classement", "");
      // Le filtre de formules NOMME les classements qu'il interdit : seul « classement » y est permis.
      // `challenge-paliers.ts` et `challenge-recompenses.ts` lisent la colonne `rang` : la marche d'UN
      // challenge, jamais le rang d'une personne.
      const motif = f.endsWith("challenge-textes-interdits.ts")
        ? /\brang\b|\bparticipants?\b|exporter|\/export\b/i
        : f === "challenge-paliers.ts" || f === "challenge-recompenses.ts"
          ? /\bparticipants?\b|\bclassement\b|exporter|\/export\b/i
          : /\brang\b|\bparticipants?\b|\bclassement\b|exporter|\/export\b/i;
      expect(code, f).not.toMatch(motif);
    }
  });
  it("le schéma n'a aucun champ « apporteurs concernés » ni seuil individuel", () => {
    const schema = readFileSync(join(AR, "..", "..", "..", "prisma", "schema.prisma"), "utf8");
    const m = /model ChallengeApporteur \{[\s\S]*?\n\}/.exec(schema)?.[0] ?? "";
    expect(m).toContain("seuil");
    expect(m).not.toMatch(/apporteurId|apporteursConcernes|seuilIndividuel/);
  });
});
