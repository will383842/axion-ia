// Chaque phrase de la zone 2 de l'affiche est liée ici au code qui la rend vraie. Si quelqu'un change
// la règle dans le code, la phrase correspondante rougit : l'affiche ne dit jamais une règle fausse.
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import { PHRASES_TOUJOURS_VRAIES } from "../challenge-affiche";
import { fenetreDeConstat, journeeCompte, periodesSeChevauchent } from "../challenge-regles";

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
    // Le passage quotidien ne fait que LANCER l'étape d'annonce (import, nom d'étape, appel) : on
    // retire ces lignes avant de chercher le mot, pour qu'un autre lien reste détecté.
    const sansEtapeAnnonce = (t: string) =>
      t
        .split("\n")
        .filter((l) => !/etapeAnnonceChallenge|"annonce-challenge"/.test(l))
        .join("\n");
    for (const f of modules) expect(sansEtapeAnnonce(lire(f)), f).not.toMatch(/challenge/i);
  },
  "memes-conditions": () => {
    // Le modèle du challenge n'a ni seuil individuel ni liste de personnes.
    const schema = readFileSync(join(RACINE, "prisma", "schema.prisma"), "utf8");
    const bloc = schema.slice(schema.indexOf("model ChallengeApporteur {"));
    const corps = bloc.slice(0, bloc.indexOf("\n}"));
    expect(corps).not.toMatch(/apporteurId|apporteur_id|destinataire|participant/i);
  },
  "payees-en-entier": () => {
    expect(journeeCompte(JOURNEE)).toBe(true);
    expect(journeeCompte({ ...JOURNEE, payeeIntegralementLe: null })).toBe(false); // non payée
    expect(journeeCompte({ ...JOURNEE, payeeIntegralementLe: "2027-04-01" })).toBe(false); // payée trop tard
    expect(journeeCompte({ ...JOURNEE, jourFacture: "2027-01-02" })).toBe(false); // hors période
    expect(journeeCompte({ ...JOURNEE, netHtCents: 0 })).toBe(false); // offerte ou remboursée
  },
  complement: () => {
    // La prime validée devient une commission : elle suit l'autofacture et le relevé.
    expect(lire("actions-primes-console.ts")).toMatch(/commissionApporteur\.create/);
  },
  "non-cumul": () => {
    expect(
      periodesSeChevauchent(
        { debutLe: "2026-12-01", finLe: "2026-12-31" },
        { debutLe: "2026-12-31", finLe: "2027-01-31" },
      ),
    ).toBe(true);
    const donnees = lire("challenge-donnees.ts");
    expect(donnees).toMatch(/periodesSeChevauchent/);
    expect(donnees).toMatch(/refus\("chevauche"\)/);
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
