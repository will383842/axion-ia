/**
 * REFONTE-488 — cliquet : tout fichier de `src/` qui crée une facture, un paiement, active un plan
 * ou enregistre un « acompte reçu » appelle la garde des demandes d'argent, ou figure dans la liste
 * d'exceptions avec sa raison.
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const RACINE = path.resolve(__dirname, "../../..");

const DECLENCHEURS = [
  /\.(factureFormation|payment)\.(create|createMany|upsert)\(/,
  /\.planRecurrent\.(create|createMany|upsert|update|updateMany)\(/,
  /(?<!function )\b(genererFactureLibre|genererFactureCoaching|genererFactureFormation|emettreFactureFormationSession|emettreFactureBrouillon|enregistrerPaiementFacture|preparerEnvoiFactureEmail)\(/,
  /\bacompteRecu: v\./,
];
const GARDE =
  /\b(refusPaiementDevis|refusPaiementFacture|exigerHorsDevis|lireEtatDevis|devisDuClientDansLeurDelai)\(/g;

/** Nombre d'appels à la garde attendu : en retirer un seul fait rougir. */
const GARDES_ATTENDUES: Record<string, number> = {
  "src/server/actions/qualiopi/audit-missions.ts": 1,
  "src/server/actions/qualiopi/facturation-hub.ts": 8,
  "src/server/actions/qualiopi/factures-inter.ts": 2,
  "src/server/email/relecture-au-depart.ts": 1,
  "src/server/qualiopi/coaching-1to1/facturation-1to1.ts": 1,
  "src/server/qualiopi/documents/production/producteurs.ts": 1,
  "src/server/qualiopi/financements/facture-auto-session.ts": 1,
  "src/server/qualiopi/financements/facture-envoi-email.ts": 1,
  "src/server/qualiopi/financements/facture-formation-emission.ts": 1,
  "src/server/qualiopi/financements/plan-recurrent.ts": 1,
  "src/server/queue/workers/qualiopi-formation-crons-worker.ts": 1,
};

const EXCEPTIONS: Record<string, string> = {
  "src/server/actions/qualiopi/coaching-facturation.ts":
    "la garde est dans le service appelé (facturation-1to1)",
  "src/server/actions/qualiopi/facturation-emails.ts":
    "la garde est dans le service appelé (facture-envoi-email)",
  "src/server/actions/qualiopi/financements.ts":
    "la garde est dans le service appelé (facture-formation-emission)",
  "src/server/qualiopi/devis/proposer-plans.ts":
    "plans créés en pause ; la garde est au passage à actif (facturation-hub)",
  "src/server/qualiopi/financements/facturation-service.ts":
    "aucun appelant : à garder avant tout branchement",
  "src/server/qualiopi/financements/facture-libre.ts":
    "les appelants gardent (crochet `avant`) ; l'avoir reste libre",
};

function fichiers(dossier: string): string[] {
  return readdirSync(dossier).flatMap((nom) => {
    const chemin = path.join(dossier, nom);
    if (statSync(chemin).isDirectory()) return nom === "__tests__" ? [] : fichiers(chemin);
    return /\.tsx?$/.test(nom) && !/\.(spec|test)\.|spec-util/.test(nom) ? [chemin] : [];
  });
}

/** Les commentaires ne comptent ni comme déclencheur ni comme garde. */
const sansCommentaires = (code: string): string =>
  code.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");

const sources = new Map(
  fichiers(path.join(RACINE, "src")).map((f) => [
    path.relative(RACINE, f).split(path.sep).join("/"),
    sansCommentaires(readFileSync(f, "utf8")),
  ]),
);

function manquements(code: ReadonlyMap<string, string>): string[] {
  const nbGardes = (f: string) => code.get(f)?.match(GARDE)?.length ?? 0;
  const sansGarde = [...code]
    .filter(([, c]) => DECLENCHEURS.some((d) => d.test(c)))
    .filter(([f]) => !(f in GARDES_ATTENDUES) && !(f in EXCEPTIONS))
    .map(([f]) => `${f} : ni garde ni exception`);
  const gardesRetirees = Object.entries(GARDES_ATTENDUES)
    .filter(([f, n]) => nbGardes(f) < n)
    .map(([f, n]) => `${f} : ${nbGardes(f)} appel(s) à la garde, ${n} attendu(s)`);
  return [...sansGarde, ...gardesRetirees];
}

describe("cliquet des demandes d'argent", () => {
  it("chaque chemin appelle la garde ou est une exception motivée", () => {
    expect(manquements(sources)).toEqual([]);
  });

  it("aucune exception périmée", () => {
    const perimees = Object.keys(EXCEPTIONS).filter(
      (f) => !DECLENCHEURS.some((d) => d.test(sources.get(f) ?? "")),
    );
    expect(perimees).toEqual([]);
  });

  it.each(Object.keys(GARDES_ATTENDUES))("rougit quand on retire un appel : %s", (f) => {
    const retire = new Map(sources);
    retire.set(f, sources.get(f)!.replace(new RegExp(GARDE.source), "rien("));
    expect(manquements(retire).join()).toContain(f);
  });

  it("rougit pour un nouveau fichier qui crée une facture sans garde", () => {
    const nouveau = new Map(sources).set("src/nouveau.ts", "await tx.factureFormation.create({})");
    expect(manquements(nouveau)).toEqual(["src/nouveau.ts : ni garde ni exception"]);
  });
});
