/**
 * Carnet de l'apporteur (lots 10-D2, MC-15) : jamais lu par la console, le CRM ni une tâche de fond, et
 * jamais effacé tout seul. Contrôle statique : la liste des fichiers permis est FERMÉE.
 * Lot 10-E1 : `carnet/retours-crm` applique ce qu'une personne a demandé au CRM (bloquer, effacer) et
 * date l'accusé ; `crm-sync/inbound` l'appelle sans toucher les tables, et rien ne repart au CRM.
 * Lot 10-E2 : au geste de l'apporteur, une copie d'UN contact est figée ; `crm-sync/reseau-transmission`
 * envoie cette copie seule, par `carnet/transmission`. Le reste du carnet ne part jamais.
 * Gestes de la console (`carnet/console`, `carnet/comptage`) : effacer à la demande d'une personne (un
 * nombre par e-mail ; par téléphone, le nom noté et l'entreprise, pour cocher), copie ou effacement après
 * la fin du contrat, relancer un envoi.
 */
import { readdirSync, readFileSync } from "node:fs";
import { join, relative, sep } from "node:path";

import { describe, expect, it } from "vitest";

const RACINE = join(__dirname, "../../..");
const APPORTEUR = "src/app/apporteur/dossier/[id]/[jeton]/_v10/";

const fichiers = (dossier: string): string[] =>
  readdirSync(join(RACINE, dossier), { withFileTypes: true }).flatMap((e) => {
    const chemin = `${dossier}/${e.name}`;
    if (e.isDirectory()) return e.name === "__tests__" ? [] : fichiers(chemin);
    return /\.(ts|tsx|mjs)$/.test(e.name) && !/\.(spec|test)\./.test(e.name) ? [chemin] : [];
  });

const sources = [...fichiers("src"), ...fichiers("scripts")].map((f) => ({
  nom: relative(RACINE, join(RACINE, f)).split(sep).join("/"),
  texte: readFileSync(join(RACINE, f), "utf8"),
}));

/** Qui touche les trois tables, par Prisma ou en SQL. */
const TABLES =
  /\.apporteur(Liste|ListeInterlocuteur|Transmission)\b|\b(FROM|JOIN|INTO|UPDATE)\s+"?apporteur_(liste|transmissions)/i;
/** Qui importe la liste, le carnet ou l'effacement ciblé. */
const IMPORTS =
  /["'/]carnet\/(service|export-csv|transmission|console|comptage)["']|\/ma-liste["']|\bviderListeEtCarnet\b/;

/** Les seuls fichiers de la console qui mènent au carnet, liste fermée. */
const CONSOLE_PERMISE = [
  "src/features/conformite-rgpd/actions-carnets.ts",
  "src/features/apporteurs-reseau/actions-carnet-console.ts",
  "src/components/admin/apporteurs/fiche/BlocCarnet.tsx",
  // La cloche dit dans combien de carnets figure la personne : un nombre, rien d'autre.
  "src/server/rgpd/ecarter-au-lieu-d-effacer.ts",
];

const permis = (nom: string) =>
  nom.startsWith("src/features/apporteurs-reseau/carnet/") ||
  nom === "src/features/apporteurs-reseau/ma-liste.ts" ||
  nom === "src/lib/rgpd-erase.ts" ||
  nom === "src/lib/rgpd-reseau-apporteur.ts" ||
  // 10-E2 : l'envoi des copies transmises. Il passe par `carnet/transmission`, sans toucher les tables.
  nom === "src/server/crm-sync/reseau-transmission.ts" ||
  nom.startsWith(APPORTEUR) ||
  CONSOLE_PERMISE.includes(nom);

describe("le carnet n'est lu que par son apporteur", () => {
  it("la recherche voit bien les lecteurs connus", () => {
    const vus = sources.filter((s) => TABLES.test(s.texte)).map((s) => s.nom);
    expect(vus).toContain("src/features/apporteurs-reseau/carnet/service.ts");
    expect(vus).toContain("src/lib/rgpd-reseau-apporteur.ts");
  });

  it("aucun autre fichier (console, CRM, file, script) ne touche les tables ni le service", () => {
    const fautifs = sources
      .filter((s) => !permis(s.nom) && (TABLES.test(s.texte) || IMPORTS.test(s.texte)))
      .map((s) => s.nom);
    expect(fautifs).toEqual([]);
  });

  it("aucune purge : ni suppression, ni effacement lancé par le temps", () => {
    for (const s of sources.filter((x) => permis(x.nom))) {
      expect(s.texte, s.nom).not.toMatch(
        /apporteur(Liste|ListeInterlocuteur|Transmission)\s*\.\s*delete/,
      );
    }
    const effaceurs = sources.filter((s) => /\bviderListeEtCarnet\s*\(/.test(s.texte));
    expect(effaceurs.map((s) => s.nom).sort()).toEqual([
      "src/features/apporteurs-reseau/carnet/console.ts",
      "src/features/apporteurs-reseau/carnet/retours-crm.ts",
      "src/features/apporteurs-reseau/carnet/service.ts",
      "src/lib/rgpd-erase.ts",
    ]);
  });
});
