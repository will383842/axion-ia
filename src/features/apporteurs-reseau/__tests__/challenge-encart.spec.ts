// La phrase automatique de l'encart d'un challenge : seuil, montant, période, puis renvoi aux
// conditions du règlement. La prime n'y est jamais présentée comme automatique.
// Ni l'empreinte d'un règlement publié ni le calcul ne bougent. Montants inventés.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";

import { describe, expect, it } from "vitest";

import { PHRASES_TOUJOURS_VRAIES, modeleAffiche } from "../challenge-affiche";
import { phrasesDeLEncart } from "../challenge-encart";
import { empreinteChallenge, journeeCompte, seuilAtteint } from "../challenge-regles";
import { formulesInterdites } from "../challenge-textes-interdits";

const VUE = {
  id: "c1",
  titre: "Challenge d'essai",
  produit: "journee-ia" as const,
  seuil: 3,
  primeHtCents: 12_300,
  debutLe: "2027-04-01",
  finLe: "2027-04-30",
  paiementJusquAu: null,
};

describe("phrase de l'encart", () => {
  it("dit montant, seuil, période et renvoie aux conditions du règlement", () => {
    const p = phrasesDeLEncart(VUE);
    const t = `${p.principale} ${p.rassurance}`;
    expect(t).toContain(
      "Une prime de 123 € HT est proposée pour au moins trois Journées IA facturées entre le 1er et le 30 avril 2027 et payées en entier, à des entreprises qui vous sont attribuées selon votre contrat. Elle n'est pas automatique : elle est soumise aux conditions du règlement, à lire. Cette prime ne se cumule pas avec une autre prime de challenge sur la même période.",
    );
    expect(t).not.toMatch(/est versée|à tout apporteur|vendre|vendu|!/);
    expect(formulesInterdites(t)).toEqual([]);
  });

  it("seuil 1 et date limite de paiement", () => {
    expect(
      phrasesDeLEncart({ ...VUE, seuil: 1, paiementJusquAu: "2027-05-15" }).principale,
    ).toContain(
      "pour au moins une Journée IA facturée entre le 1er et le 30 avril 2027 et payée en entier, paiement reçu au plus tard le 15 mai 2027, à des entreprises",
    );
  });

  it("l'affiche ne présente pas non plus la prime comme automatique", () => {
    const attendu =
      "Chaque apporteur qui remplit les conditions du règlement peut recevoir la prime.";
    expect(PHRASES_TOUJOURS_VRAIES["pour-chacun"]).toBe(attendu);
    const affiche = modeleAffiche({ ...VUE, affiche: null });
    expect(affiche.cartes.find((c) => c.cle === "pour-chacun")?.texte).toBe(attendu);
  });

  it("aucun écran ne reprend l'ancienne phrase de challenge-regles", () => {
    const racine = join(process.cwd(), "src");
    const fautifs: string[] = [];
    const visiter = (dossier: string) => {
      for (const nom of readdirSync(dossier)) {
        const chemin = join(dossier, nom);
        if (statSync(chemin).isDirectory()) {
          if (nom !== "__tests__") visiter(chemin);
        } else if (/\.tsx?$/.test(nom) && !/\.spec\./.test(nom)) {
          const imports = readFileSync(chemin, "utf8").match(
            /import\s*\{[^}]*\bphrasesDeLEncart\b[^}]*\}\s*from\s*"[^"]*challenge-regles"/,
          );
          if (imports) fautifs.push(relative(racine, chemin).split(sep).join("/"));
        }
      }
    };
    visiter(racine);
    // Le nouveau module (rassurance reprise) et l'aperçu d'exemple de la console, tenu par une autre PR ouverte.
    expect(fautifs.sort()).toEqual([
      "features/apporteurs-reseau/challenge-encart.ts",
      "server/email/apercu/payloads-exemple.ts",
    ]);
  });
});

describe("rien d'autre ne bouge", () => {
  it("l'empreinte d'une règle publiée est inchangée", () => {
    expect(
      empreinteChallenge({
        titre: VUE.titre,
        debutLe: VUE.debutLe,
        finLe: VUE.finLe,
        paiementJusquAu: null,
        produit: VUE.produit,
        critere: "facturees_dans_la_periode",
        seuil: VUE.seuil,
        primeHtCents: VUE.primeHtCents,
        reglement: "Règlement d'essai.",
        affiche: null,
      }),
    ).toBe("7817ad7e1c5a317409462aa2241d7e462b6619d741bc6e5a32d77486947bac6b");
  });

  it("le calcul est inchangé", () => {
    const journee = {
      jourFacture: "2027-04-10",
      debutLe: VUE.debutLe,
      finLe: VUE.finLe,
      payeeIntegralementLe: "2027-04-20",
      paiementJusquAu: null,
      netHtCents: 1,
    };
    expect(journeeCompte(journee)).toBe(true);
    expect(journeeCompte({ ...journee, payeeIntegralementLe: null })).toBe(false);
    expect(seuilAtteint(3, 3)).toBe(true);
    expect(seuilAtteint(2, 3)).toBe(false);
  });
});
