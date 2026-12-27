import { describe, expect, it } from "vitest";
import { findNonSsotPrices } from "../price-gate";

const valeurs = (texte: string) => findNonSsotPrices(texte).map((v) => v.value);

describe("montant écrit sans séparateur de milliers", () => {
  it.each([
    ["Notre audit coûte 3500 €.", 3500],
    ["Pour 3500€, nous vous faisons gagner dix heures.", 3500],
    ["Notre forfait est à 12000 euros.", 12000],
    ["En 2026 3500 € suffisent.", 3500],
    ["Comptez 3500,00 € HT.", 3500],
    ["Comptez 1490,50 € HT.", 149050],
    ["Comptez 3500 EUR HT.", 3500],
    ["Comptez 3500 eurosHT.", 3500],
    ["Comptez 3500 EURTTC.", 3500],
    ["Comptez 3500 euroTTC.", 3500],
    ["Comptez 3500 eurosHTVA.", 3500],
    ["Comptez 3500 euro.", 3500],
    ["<table><tr><td>3500 euros</td><td>par mois</td></tr></table>", 3500],
    ["Forfait <strong>3500 euros</strong>par mois.", 3500],
    ["Selon Eurostat 2025, comptez 3500 euros.", 3500],
    ["Notre audit coûte 3 500 €.", 3500],
    ["Notre audit coûte 3.500 €.", 3500],
    ["Notre audit coûte 3\u202f500 €.", 3500],
  ])("hors grille, vu : %s", (texte, valeur) => {
    expect(valeurs(texte)).toEqual([valeur]);
  });

  it.each([
    "La journée est à 1490 € HT.",
    "La journée est à 1490€ HT.",
    "La journée est à 1490,00 € HT.",
    "La journée est à 1 490,00 € HT.",
    "En 2026, 3500 entreprises ont répondu.",
    "Un serveur à 3500 $ par an.",
    "Selon l'enquête 2025 Eurostat, nos PME avancent.",
    "<table><tr><td>2024</td><td>Eurostat</td></tr></table>",
    "<h2>L'IA en 2026</h2><p>Européennes ou non, nos PME avancent.</p>",
    "Le programme Horizon 2020 Europe.",
    "Créée en 2024, EURL ou SASU ? En 2024 EURL.",
    "Un marché de 500 européens.",
    "Notre taux suit l'indice 2026 Euribor.",
    "Nos équipes étaient au salon SIDO 2025 Eurexpo Lyon.",
    "Nos visites 2025 EuraTechnologies à Lille.",
    "Trafic 2025 Eurostar et chiffres 2025 Eurosystème.",
    "En 2025 eurêka, nos PME avancent.",
    "<h2>Nos chiffres 2024</h2><p>Eurométropole de Strasbourg.</p>",
    "<table><tr><td>2026</td><td>Euribor</td></tr></table>",
  ])("prix officiel, ou pas un montant en euros : %s", (texte) => {
    expect(valeurs(texte)).toEqual([]);
  });

  it("une petite amende avec centimes n'est pas prise pour un million", () => {
    const texte = "Une amende de 10000,00 € ou 2 % du chiffre d'affaires.";
    expect(findNonSsotPrices(texte, { sanctionsLegalesTolerees: true })).toHaveLength(1);
  });

  it("une amende légale sans séparateur reste tolérée sur demande", () => {
    const texte = "Une amende de 35000000 € ou 7 % du chiffre d'affaires.";
    expect(findNonSsotPrices(texte, { sanctionsLegalesTolerees: true })).toEqual([]);
    expect(valeurs(texte)).toEqual([35000000]);
  });
});
