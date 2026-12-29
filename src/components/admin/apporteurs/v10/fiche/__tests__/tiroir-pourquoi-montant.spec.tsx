/**
 * DS-24 — le tiroir « Pourquoi ce montant ? » de la fiche apporteur (console V10).
 * Interrupteur éteint : rien n'est rendu et rien n'est lu (rendu identique au caractère près).
 */
import { readFileSync } from "node:fs";

import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { formulesInterdites } from "@/features/apporteurs-reseau/challenge-textes-interdits";
import type { CommissionFigee } from "@/features/apporteurs-reseau/pourquoi-montant";

const lire = vi.hoisted(() => vi.fn());
vi.mock("@/features/apporteurs-reseau/pourquoi-montant-lecture", () => ({
  lireCommissionFigee: lire,
}));

import { PourquoiMontantDeLaCommission } from "../PourquoiMontantDeLaCommission";
import { TiroirPourquoiMontant } from "../TiroirPourquoiMontant";
import { pourquoiMontantConsole } from "@/features/apporteurs-reseau/pourquoi-montant";

const figee: CommissionFigee = {
  activite: "audit",
  palier: null,
  parrainage: false,
  statut: "versee",
  factureHtCents: 200_000,
  prixPublicHtCents: null,
  montantCents: 60_000,
  regleAppliquee: "taux_ht",
  versionContrat: "2.8",
  numeroCommande: "F-2026-0042",
  paiementIntegralLe: new Date("2026-11-30T10:00:00Z"),
  motifNul: null,
  litigeDepuis: null,
  litigeMotif: null,
  origineDenomination: "Boulangerie Dupont",
  autofactureNumero: "AXI-APP-2026-0007",
  autofactureEmiseLe: new Date("2026-12-01T08:00:00Z"),
  autofactureAttenteMotif: null,
  avoirNumero: null,
  verseeLe: new Date("2026-12-05T09:00:00Z"),
  virementIbanFin4: "1234",
};

const ID = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
const html = (n: React.ReactNode): string => renderToStaticMarkup(<>{n}</>);
const texte = (h: string): string =>
  h
    .replace(/<[^>]+>/g, " ")
    .replace(/&#x27;/g, "'")
    .replace(/[\u00a0\u202f]/g, " ")
    .replace(/\s+/g, " ");

beforeEach(() => {
  lire.mockReset();
  lire.mockResolvedValue(figee);
});
afterEach(() => {
  delete process.env.APPORTEUR_CONSOLE_V10_ENABLED;
});

describe("interrupteur éteint : rendu identique au caractère près", () => {
  it.each([undefined, "false", "TRUE", "1", " true "])(
    "APPORTEUR_CONSOLE_V10_ENABLED=%j : aucune sortie, aucune lecture",
    async (valeur) => {
      if (valeur !== undefined) process.env.APPORTEUR_CONSOLE_V10_ENABLED = valeur;
      const sortie = await PourquoiMontantDeLaCommission({ commissionId: ID, apporteurId: ID });
      expect(sortie).toBeNull();
      expect(html(sortie)).toBe("");
      expect(lire).not.toHaveBeenCalled();
    },
  );

  it("la page insère le point d'entrée en UNE seule ligne, dans la ligne de commission", () => {
    const fiche = "src/app/[locale]/(admin)/[adminPrefix]/apporteurs/[id]";
    const page = readFileSync(`${fiche}/_onglets/activite.tsx`, "utf8");
    expect(page.match(/<PourquoiMontantDeLaCommission\b/g)).toHaveLength(1);
    // Deux lignes seulement : l'import et l'usage.
    expect(
      page.split("\n").filter((l) => l.includes("PourquoiMontantDeLaCommission")),
    ).toHaveLength(2);
    // La garde de session précède toute lecture, inchangée.
    const garde = readFileSync(`${fiche}/page.tsx`, "utf8");
    expect(garde.indexOf('gardePage("apporteurs_consultation"')).toBeGreaterThan(-1);
    expect(garde.indexOf('gardePage("apporteurs_consultation"')).toBeLessThan(
      garde.indexOf("OngletActivite({"),
    );
  });
});

describe("interrupteur allumé", () => {
  beforeEach(() => {
    process.env.APPORTEUR_CONSOLE_V10_ENABLED = "true";
  });

  it("lit la commission POUR CET apporteur et rend le tiroir", async () => {
    const sortie = await PourquoiMontantDeLaCommission({ commissionId: "c1", apporteurId: "a1" });
    expect(lire).toHaveBeenCalledWith("c1", "a1");
    const h = html(sortie);
    expect(h).toContain("<details");
    expect(texte(h)).toContain("Pourquoi ce montant ?");
    expect(texte(h)).toContain("30 % du prix HT");
    expect(texte(h)).toContain("F-2026-0042");
    expect(texte(h)).toContain("AXI-APP-2026-0007");
    expect(texte(h)).toContain("Boulangerie Dupont");
  });

  it("commission d'un autre apporteur ou absente : rien", async () => {
    lire.mockResolvedValue(null);
    expect(
      await PourquoiMontantDeLaCommission({ commissionId: "c1", apporteurId: "a2" }),
    ).toBeNull();
  });

  it("prime de challenge : rien (vague challenges)", async () => {
    lire.mockResolvedValue({
      ...figee,
      activite: "prime_challenge",
      regleAppliquee: "prime_challenge",
    });
    expect(
      await PourquoiMontantDeLaCommission({ commissionId: "c1", apporteurId: "a1" }),
    ).toBeNull();
  });

  it("une lecture qui échoue ne casse pas la fiche : rien n'est rendu", async () => {
    lire.mockRejectedValue(new Error("base"));
    expect(
      await PourquoiMontantDeLaCommission({ commissionId: "c1", apporteurId: "a1" }),
    ).toBeNull();
  });
});

describe("TiroirPourquoiMontant : rendu", () => {
  const h = html(<TiroirPourquoiMontant explication={pourquoiMontantConsole(figee)!} />);

  it("zéro JavaScript : <details>, aucun script ni gestionnaire", () => {
    expect(h).toMatch(/^<details/);
    expect(h).not.toMatch(/<script|onClick|onclick/);
    for (const f of ["TiroirPourquoiMontant.tsx", "PourquoiMontantDeLaCommission.tsx"])
      expect(readFileSync(`src/components/admin/apporteurs/v10/fiche/${f}`, "utf8")).not.toMatch(
        /["']use client["']/,
      );
  });

  it("15 px (--text-admin-md), cible de 44 px, jetons seulement, aucun bleu ni couleur en dur", () => {
    expect(h).toContain("text-[length:var(--text-admin-md)]");
    expect(h).toContain("min-h-[44px]");
    expect(h).not.toMatch(/#[0-9a-f]{3,8}\b|rgb\(|--color-primary|blue|bleu/i);
    expect(h).not.toMatch(/text-\[(?:1[0-4]|[0-9])px\]/);
  });

  it("montant, prix HT, paiement intégral, règle, version, motif, autofacture, virement", () => {
    const t = texte(h);
    for (const attendu of [
      "600 €",
      "2 000 €",
      "Paiement intégral reçu",
      "30 novembre 2026",
      "Version 2.8",
      "Autofacture",
      "Virement",
      "5 décembre 2026",
      "1234",
    ])
      expect(t, attendu).toContain(attendu);
  });

  it("commission nulle : le motif est affiché", () => {
    const n = html(
      <TiroirPourquoiMontant
        explication={pourquoiMontantConsole({
          ...figee,
          montantCents: 0,
          motifNul: "animee_par_l_apporteur",
        })!}
      />,
    );
    expect(texte(n)).toContain("anime lui-même");
  });

  it("textes : aucun interdit (point d'exclamation, décompte, classement, « Axion-IA » sans .com…)", () => {
    const t = texte(h);
    expect(t).not.toMatch(
      /!|depuis 2023|Grenoble|Aucun gain garanti|il vous reste|plus que|jours restants|encore \d|classement|bravo|palier débloqué|Action IA|indépendant|%\s*d'évolution/i,
    );
    expect(t.replace(/Axion-IA\.com/g, "")).not.toMatch(/Axion-IA/);
    expect(formulesInterdites(t)).toEqual([]);
    for (const f of [
      "TiroirPourquoiMontant.tsx",
      "PourquoiMontantDeLaCommission.tsx",
      "textes-pourquoi-montant.ts",
    ]) {
      const s = readFileSync(`src/components/admin/apporteurs/v10/fiche/${f}`, "utf8");
      expect(s.replace(/Axion-IA\.com/g, "")).not.toMatch(/Axion-IA/);
    }
  });

  it("n'importe aucune fonction de calcul", () => {
    for (const f of ["TiroirPourquoiMontant.tsx", "PourquoiMontantDeLaCommission.tsx"])
      expect(readFileSync(`src/components/admin/apporteurs/v10/fiche/${f}`, "utf8")).not.toMatch(
        /calculer/i,
      );
  });
});

describe("gardes : aucun nouvel accès", () => {
  it("le tiroir n'est importé que par la fiche apporteur (déjà gardée par gardePage « consultation »)", async () => {
    const { execSync } = await import("node:child_process");
    const sortie = execSync(
      "grep -rl 'PourquoiMontantDeLaCommission' src --include=*.ts --include=*.tsx || true",
      { encoding: "utf8" },
    );
    const fichiers = sortie.split("\n").filter(Boolean);
    const hors = fichiers.filter(
      (f) =>
        !f.includes("v10/fiche/") &&
        !/\/__tests__\/.*\.spec\.tsx?$/.test(f) && // un test peut simuler le composant : il ne l'importe pas en production
        f !== "src/app/[locale]/(admin)/[adminPrefix]/apporteurs/[id]/_onglets/activite.tsx",
    );
    expect(hors).toEqual([]);
  });
});
