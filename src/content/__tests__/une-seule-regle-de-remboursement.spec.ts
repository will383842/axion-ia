/**
 * UNE SEULE règle de remboursement (décision du dirigeant, 11/12/2026) : celle de l'affiche Journée IA du 10/12/2026.
 * « Moins de 10 000 € HT de gains identifiés par an : journée remboursée intégralement (hors dépassements et part payée par un financeur), sur demande
 * écrite sous 30 jours, décideur et équipe prévue présents à l'audit ; un remboursement par SIREN ou groupe. »
 *
 * La source est `REGLE_REMBOURSEMENT` (`src/content/journee-ia-commun.ts`). Ce test échoue si :
 *   · un texte du code, d'une fiche, d'une page, d'un e-mail ou des CGV porte une autre règle (« 3 fois le prix »,
 *     « 4 470 € ») ;
 *   · l'affiche, la fiche Services ou les CGV ne disent pas ce que dit la constante (seuil, délais, TVA, condition) ;
 *   · le prix HT, le TTC, le délai du rapport, les 60 jours et le seuil de déduction de l'affiche ne sont pas ceux des
 *     constantes.
 */
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative, resolve } from "node:path";

import { describe, expect, it } from "vitest";

import { getLegal } from "@/content/legal";
import {
  DELAI_DEDUCTION_JOURS,
  DELAI_RAPPORT_JOURS_OUVRES,
  GARANTIE,
  GARANTIE_PHRASE,
  CONDITION_GARANTIE,
  REGLE_REMBOURSEMENT,
  SEUIL_DEVIS_DEDUCTION_EUR,
  SEUIL_REMBOURSEMENT_EUR,
  prixJourneeTtcEur,
} from "@/content/journee-ia-commun";
import { DUREE_RDV, OFFRE_JOURNEE_IA } from "@/content/offre";
import { JOURNEE_IA_TIER, formatAmount } from "@/content/pricing";
import * as affiche from "@/features/apporteurs-reseau/supports/affiche-journee-ia";
import { CATALOGUE_FICHES } from "@/features/apporteurs-reseau/supports/catalogue";
import { textesDeLaFiche } from "@/features/apporteurs-reseau/supports/fiches";
import { ficheServices } from "@/features/apporteurs-reseau/supports/fiches/services";

import { ANCIENNE_REGLE } from "./ancienne-regle-remboursement";

const RACINE = resolve(__dirname, "../../..");
const SRC = join(RACINE, "src");

/** Espaces ordinaires, fines et insécables : une seule forme pour comparer. */
const norme = (t: string): string => t.replace(/[\s  ]+/g, " ");

function fichiers(d: string, s: string[] = []): string[] {
  for (const n of readdirSync(d)) {
    const c = join(d, n);
    if (statSync(c).isDirectory()) {
      if (n === "node_modules" || n === "__tests__" || n === "cgv-archives" || n === "generated")
        continue;
      fichiers(c, s);
    } else if (/\.(ts|tsx|json|md|txt)$/.test(n) && !/\.(spec|test)\./.test(n)) s.push(c);
  }
  return s;
}

/**
 * Les SEULS fichiers qui disent encore l'ancienne règle ou son montant, et pourquoi.
 * Chaque ligne est une dette ou une barrière, jamais un texte publié.
 */
const EXCEPTIONS: Readonly<Record<string, string>> = {
  "src/features/apporteurs-reseau/contrat-v2.ts":
    "contrat signé par les apporteurs (empreinte et version) : changer la règle demande une nouvelle version du contrat, décision du dirigeant",
  "src/features/apporteurs-reseau/avenant/texte-avenant-2-12.ts":
    "cite l'ancienne règle pour expliquer le changement",
  "src/features/apporteurs-reseau/avenant/texte-avenant-2-13.ts":
    "cite l'ancienne règle pour expliquer le changement",
  "src/server/actions/qualiopi/garanties-journee-ia.ts":
    "plafond de l'avoir que la console peut offrir (4 470 € HT, décision du 25/11/2026), distinct du seuil de remboursement",
  "src/server/qualiopi/devis/assistant/textes-rubriques.ts":
    "ancien paragraphe des devis déjà enregistrés, gardé pour être reconnu et remplacé (jamais imprimé)",
  "src/server/qualiopi/documents/templates/archives/garantie-journee-ia-figee.ts":
    "ancien paragraphe des conventions SIGNÉES v9 à v12, figé mot pour mot pour rejouer leur exemplaire signé (jamais imprimé sur une nouvelle pièce)",
  "src/server/qualiopi/devis/conditions-particulieres.ts":
    "commentaire sur l'ancien paragraphe des devis déjà enregistrés",
  "src/server/garanties-journee-ia/regles.ts": "idem : plafond de l'avoir offert",
  "src/app/[locale]/(admin)/[adminPrefix]/garanties-journee-ia/[id]/page.tsx":
    "idem : plafond de l'avoir offert",
  "src/lib/contenu/interdits-publication.ts":
    "barrière : bloque l'ancien montant dans les textes générés",
  "src/lib/knowledge/pack-journee-ia.ts":
    "barrière : rejette l'ancien montant dans le pack du chatbot",
  "src/server/content-gen/knowledge/journee-ia-fiche.ts":
    "barrière : l'ancien seuil est un interdit de la fiche du générateur",
};

describe("une seule règle de remboursement : aucun texte ne la contredit", () => {
  const lus = fichiers(SRC);

  it("le balayage lit bien le code (un balayage vide ne prouve rien)", () => {
    expect(lus.length).toBeGreaterThan(1500);
  });

  it("aucun fichier du code ne porte l'ancienne règle (3 fois le prix, 4 470 €), hors exceptions écrites", () => {
    const fautes: string[] = [];
    for (const f of lus) {
      const rel = relative(RACINE, f).replace(/\\/g, "/");
      if (rel in EXCEPTIONS) continue;
      const m = ANCIENNE_REGLE.exec(norme(readFileSync(f, "utf8")));
      if (m) fautes.push(`${rel} : « ${m[0]} »`);
    }
    expect(fautes).toEqual([]);
  });

  it("chaque exception écrite existe encore (une exception périmée est retirée)", () => {
    for (const rel of Object.keys(EXCEPTIONS)) {
      expect(
        lus.map((f) => relative(RACINE, f).replace(/\\/g, "/")),
        rel,
      ).toContain(rel);
    }
  });

  it("la constante unique : seuil fixe de 10 000 € HT, délais 30 / 15 / 30 jours, sans le mot « garantie »", () => {
    expect(SEUIL_REMBOURSEMENT_EUR).toBe(10000);
    expect(REGLE_REMBOURSEMENT.delaiDemandeJours).toBe(30);
    expect(REGLE_REMBOURSEMENT.delaiReponseJours).toBe(15);
    expect(REGLE_REMBOURSEMENT.delaiVirementJours).toBe(30);
    expect(norme(REGLE_REMBOURSEMENT.phrase)).toContain("10 000 € HT par an");
    expect(JSON.stringify(REGLE_REMBOURSEMENT)).not.toMatch(/garanti/i);
    expect(GARANTIE).toContain(GARANTIE_PHRASE);
    expect(GARANTIE_PHRASE).toBe(REGLE_REMBOURSEMENT.phrase);
    expect(CONDITION_GARANTIE).toBe(REGLE_REMBOURSEMENT.condition);
    expect(OFFRE_JOURNEE_IA.garantie.seuilGainsEur).toBe(SEUIL_REMBOURSEMENT_EUR);
  });
});

describe("une seule règle de remboursement : l'affiche, les CGV et les fiches disent la même chose", () => {
  const seuil = norme(formatAmount(SEUIL_REMBOURSEMENT_EUR, "fr", { compact: true }));
  const texteAffiche = norme(
    [
      affiche.MENTION_RECTO.corps1,
      affiche.MENTION_VERSO.corps1,
      affiche.CARTES_VERSO.remb1,
      affiche.CARTES_VERSO.rembGras,
      affiche.ENTETE_VERSO.titre1,
      affiche.ENTETE_VERSO.titre4,
    ].join(" "),
  );

  it("l'affiche porte le seuil, pas de « TVA comprise » et le délai de la demande de la constante", () => {
    expect(texteAffiche).toContain(`${seuil} HT par an`);
    expect(texteAffiche).toContain("remboursée intégralement");
    expect(texteAffiche).not.toContain("TVA comprise");
    expect(texteAffiche).toContain("hors heures de dépassement");
    expect(texteAffiche).toContain("part payée par un financeur");
    expect(REGLE_REMBOURSEMENT.phrase).not.toContain("TVA comprise");
    expect(REGLE_REMBOURSEMENT.montant).not.toContain("TVA comprise");
    expect(texteAffiche).toContain(`sous ${REGLE_REMBOURSEMENT.delaiDemandeJours} jours`);
  });

  it("les CGV (art. 47.10) disent le même seuil, les mêmes délais, TVA comprise", () => {
    const a47 =
      getLegal("conditions-generales").fr.sections.find((s) => s.title.includes("Article 47. "))
        ?.body ?? "";
    const t = norme(a47);
    expect(t).toContain(`n'atteint pas ${seuil.replace("€", "euros")} HT par an`);
    expect(t).toContain(
      "remboursement de la journée selon (f), c'est-à-dire de son prix TVA comprise, hors heures de dépassement",
    );
    expect(t).toContain(
      `dans les ${REGLE_REMBOURSEMENT.delaiDemandeJours} jours suivant la remise du rapport`,
    );
    expect(t).toContain(`répond par écrit dans les ${REGLE_REMBOURSEMENT.delaiReponseJours} jours`);
    expect(t).toContain(
      `dans les ${REGLE_REMBOURSEMENT.delaiVirementJours} jours suivant l'acceptation`,
    );
    expect(t).not.toMatch(/\d fois le prix HT/);
  });

  it("aucune fiche à remettre ne porte de règle de remboursement : un renvoi seulement, jamais « garantie »", () => {
    const services = JSON.stringify(ficheServices());
    expect(services).not.toMatch(/garanti|rembours/i);
    expect(CATALOGUE_FICHES.some((f) => /garanti/i.test(f.titre + f.quand + f.pourQui))).toBe(
      false,
    );
  });
});

describe("cohérence des chiffres de l'affiche avec les constantes", () => {
  const prix = norme(formatAmount(JOURNEE_IA_TIER.priceFlat ?? 0, "fr", { compact: true }));
  const tout = norme(
    JSON.stringify([
      affiche.PROMESSE,
      affiche.TOTAL_PILE,
      affiche.CARTES_VERSO,
      affiche.MENTION_RECTO,
      affiche.MENTION_VERSO,
      affiche.BANDEAU_JOUR,
      affiche.ETAPES_VERSO,
      affiche.EXEMPLE_VERSO,
    ]),
  );

  it("prix HT et TTC : ceux de pricing.ts (1 490 € HT, 1 788 € TTC), calculés", () => {
    expect(JOURNEE_IA_TIER.priceFlat).toBe(1490);
    expect(prixJourneeTtcEur()).toBe(1788);
    expect(tout).toContain(`${prix} HT`);
    expect(tout).toContain(
      `${norme(formatAmount(prixJourneeTtcEur(), "fr", { compact: true }))} TTC`,
    );
  });

  it("aucun délai de rapport ; délai de déduction et seuil de déduction : ceux des constantes", () => {
    expect(DELAI_RAPPORT_JOURS_OUVRES).toBe(10);
    expect(DELAI_DEDUCTION_JOURS).toBe(60);
    expect(SEUIL_DEVIS_DEDUCTION_EUR).toBe(5000);
    expect(tout).not.toContain(`${DELAI_RAPPORT_JOURS_OUVRES} jours ouvrés`);
    expect(tout).toContain(`${DELAI_DEDUCTION_JOURS} jours`);
    expect(tout).toContain(
      `${norme(formatAmount(SEUIL_DEVIS_DEDUCTION_EUR, "fr", { compact: true }))} HT`,
    );
  });

  it("la durée du Diagnostic IA (45 minutes) est celle de l'offre, sur toutes les fiches", () => {
    expect(Number.parseInt(DUREE_RDV, 10)).toBe(45);
    for (const c of CATALOGUE_FICHES) {
      const textes = textesDeLaFiche(c.cle);
      if (!textes) continue;
      for (const m of JSON.stringify(textes).matchAll(/\b(\d+)\s?(?:min\b|minutes)/g)) {
        expect(Number(m[1]), `${c.cle} : « ${m[0]} »`).toBe(Number.parseInt(DUREE_RDV, 10));
      }
    }
  });
});
