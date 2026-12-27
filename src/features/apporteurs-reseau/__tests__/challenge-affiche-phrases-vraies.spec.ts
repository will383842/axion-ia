// Chaque phrase de la zone 2 de l'affiche est liée ici au code qui la rend vraie. Si quelqu'un change
// la règle dans le code, la phrase correspondante rougit : l'affiche ne dit jamais une règle fausse.
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import { PHRASES_TOUJOURS_VRAIES } from "../challenge-affiche";
import { fenetreDeConstat, journeeCompte } from "../challenge-regles";

const AR = join(__dirname, "..");
const lire = (f: string) => readFileSync(join(AR, f), "utf8");
const RACINE = join(AR, "..", "..", "..");

const JOURNEE = {
  jourFacture: "2026-12-10",
  debutLe: "2026-12-01",
  finLe: "2026-12-31",
  payeeIntegralementLe: "2027-01-15",
  paiementJusquAu: "2027-03-31" as string | null,
  netHtCents: 100_000,
};

/** Une assertion par phrase. Une phrase sans entrée ici fait échouer le dernier test. */
const FONDEMENTS: Record<keyof typeof PHRASES_TOUJOURS_VRAIES, () => void> = {
  "rien-attendu": () => {
    // Aucun module de manquement, de résiliation, de retrait ou de relance n'importe les challenges.
    const modules = readdirSync(AR).filter(
      (x) =>
        /^(manquement|resiliation|retrait|declaration-regles|passage-quotidien|relance)/.test(x) &&
        x.endsWith(".ts"),
    );
    expect(modules.length).toBeGreaterThan(0);
    // Exceptions : le passage quotidien lance l'annonce (une information, jamais une exigence) et la
    // publication programmée (lot 5-D3 : un geste de l'équipe, rien d'un apporteur). Ces lignes exactes sont retirées ; toute autre mention des challenges rougit encore.
    const annonce = new Set([
      'import { etapeAnnonceChallenge } from "./etape-annonce-challenge";',
      '| "annonce-challenge"',
      '["annonce-challenge", () => etapeAnnonceChallenge(maintenant)],',
      'import { etapePublicationProgrammee } from "./challenge-publication-programmee";',
      // Rafraîchissement des pages publiques : aucune donnée d'apporteur, aucune exigence.
      'import { rafraichirAuChangementDeJour } from "./challenge-public-rafraichir";',
    ]);
    for (const f of modules) {
      const code = lire(f)
        .split("\n")
        .filter((l) => f !== "passage-quotidien.ts" || !annonce.has(l.trim()))
        .join("\n");
      expect(code, f).not.toMatch(/challenge/i);
    }
    // Et l'annonce ne touche ni à la fiche de l'apporteur, ni aux primes, ni à un manquement.
    expect(lire("etape-annonce-challenge.ts")).not.toMatch(
      /apporteurReseau\.(update|upsert|delete)|challengePrime|commissionApporteur|manquement|resiliation/i,
    );
  },
  "pour-chacun": () => {
    // Le modèle du challenge n'a ni seuil individuel ni liste de personnes.
    const schema = readFileSync(join(RACINE, "prisma", "schema.prisma"), "utf8");
    const bloc = schema.slice(schema.indexOf("model ChallengeApporteur {"));
    const corps = bloc.slice(0, bloc.indexOf("\n}"));
    expect(corps).not.toMatch(/apporteurId|apporteur_id|destinataire|participant/i);
  },
  "en-plus": () => {
    // La prime validée devient une commission : elle suit l'autofacture et le relevé…
    expect(lire("actions-primes-console.ts")).toMatch(/commissionApporteur\.create/);
    // … et une seule prime ordinaire par apporteur et par challenge (index unique partiel, migration M-CH2 ; seules
    // les primes de présentation, une par personne présentée, peuvent être plusieurs).
    const sql = readFileSync(
      join(
        RACINE,
        "prisma/migrations/20261226160000_challenges_acceptations_presentation_lots/migration.sql",
      ),
      "utf8",
    ).replace(/\s+/g, " ");
    expect(sql).toContain(
      'CREATE UNIQUE INDEX "challenges_primes_une_ordinaire_uniq" ON "challenges_primes"("challenge_id", "apporteur_id") WHERE "presente_id" IS NULL;',
    );
  },
  "prix-reduit": () => {
    // Net réduit mais positif : la Journée compte (D-7) ; net nul (offerte, remboursée) : non.
    expect(journeeCompte({ ...JOURNEE, netHtCents: 50_000 })).toBe(true);
    expect(journeeCompte({ ...JOURNEE, netHtCents: 1 })).toBe(true);
    expect(journeeCompte({ ...JOURNEE, netHtCents: 0 })).toBe(false);
  },
  "pas-de-palier": () => {
    // Une règle = un seuil et une prime ; aucune colonne de palier, de tranche ni de prime intermédiaire.
    const schema = readFileSync(join(RACINE, "prisma", "schema.prisma"), "utf8");
    const bloc = schema.slice(schema.indexOf("model ChallengeApporteur {"));
    const corps = bloc.slice(0, bloc.indexOf("\n}"));
    expect(corps.match(/^\s+seuil\s/gm)).toHaveLength(1);
    expect(corps.match(/^\s+primeHtCents\s/gm)).toHaveLength(1);
    expect(corps).not.toMatch(/palier|tranche|intermediaire|intermédiaire/i);
  },
  "payees-en-entier": () => {
    expect(journeeCompte(JOURNEE)).toBe(true);
    expect(journeeCompte({ ...JOURNEE, payeeIntegralementLe: null })).toBe(false); // non payée
    expect(journeeCompte({ ...JOURNEE, payeeIntegralementLe: "2027-04-01" })).toBe(false); // payée trop tard
    expect(journeeCompte({ ...JOURNEE, jourFacture: "2027-01-02" })).toBe(false); // hors période
    expect(journeeCompte({ ...JOURNEE, netHtCents: 0 })).toBe(false); // offerte ou remboursée
  },
  verification: () => {
    const c = { finLe: "2026-12-31", paiementJusquAu: "2027-03-31" };
    expect(fenetreDeConstat(c, "2026-12-31")).toBe(false); // jamais avant la fin
    expect(fenetreDeConstat(c, "2027-01-01")).toBe(true); // seulement après
  },
  "fait-foi": () => {
    // Le règlement publié reste une page lisible de l'espace : c'est lui qui fonde la prime.
    const page = join(
      RACINE,
      "src/app/apporteur/dossier/[id]/[jeton]/challenge/reglement/[challengeId]/page.tsx",
    );
    expect(readFileSync(page, "utf8").length).toBeGreaterThan(0);
  },
};

describe("phrases toujours vraies de l'affiche", () => {
  for (const cle of Object.keys(PHRASES_TOUJOURS_VRAIES) as Array<keyof typeof FONDEMENTS>) {
    it(`« ${cle} » est fondée sur le code`, () => FONDEMENTS[cle]?.());
  }
  it("chaque phrase du catalogue a son fondement, et lui seul", () => {
    expect(Object.keys(FONDEMENTS).sort()).toEqual(Object.keys(PHRASES_TOUJOURS_VRAIES).sort());
  });
});

describe("garde-fous des fichiers challenge-*", () => {
  it("le modèle de l'affiche n'a ni rang, ni participant, ni classement, ni export", () => {
    const src = lire("challenge-affiche.ts").replace(/\/\*[\s\S]*?\*\//, "");
    expect(src).not.toMatch(/\brang\b|participant|classement|\bexport\s+async/i);
  });
});
