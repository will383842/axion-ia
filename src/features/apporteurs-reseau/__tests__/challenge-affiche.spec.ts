import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import {
  CARTES_PROPRES,
  afficheCanonique,
  afficheDepuisFormulaire,
  modeleAffiche,
  validerAffiche,
  type RegleAffiche,
} from "../challenge-affiche";
import { formulesInterdites } from "../challenge-textes-interdits";

const DECEMBRE: RegleAffiche = {
  titre: "Challenge de décembre",
  produit: "journee-ia",
  seuil: 10,
  primeHtCents: 200_000,
  debutLe: "2026-12-01",
  finLe: "2026-12-31",
  paiementJusquAu: "2027-03-31",
  affiche: null,
};
const AUTRE: RegleAffiche = {
  titre: "Challenge de février",
  produit: "journee-ia",
  seuil: 3,
  primeHtCents: 50_000,
  debutLe: "2027-02-15",
  finLe: "2027-03-15",
  paiementJusquAu: "2027-05-20",
  affiche: { cartes: [{ cle: "virement", params: { jours: 45, repere: "verification" } }] },
};
const textes = (o: unknown): string => JSON.stringify(o);

describe("modeleAffiche : challenge de décembre 2026 tel que publié", () => {
  it("rend le modèle attendu, sans délai de virement", () => {
    expect(modeleAffiche(DECEMBRE)).toEqual({
      entete: { surtitre: "Prime exceptionnelle", maison: "Axion-IA.com" },
      hero: {
        montant: "2 000 € HT",
        titre: "Challenge de décembre",
        periode: "entre le 1er et le 31 décembre 2026",
      },
      seuil: { nombre: 10, texte: "Seuil : dix Journées IA", dessiner: true },
      etapes: [
        { numero: 1, titre: "Période", texte: "entre le 1er et le 31 décembre 2026" },
        {
          numero: 2,
          titre: "Paiement du client",
          texte: "Paiement du client reçu en entier au plus tard le 31 mars 2027",
        },
        {
          numero: 3,
          titre: "Vérification",
          texte: "Après la période, Axion-IA.com vérifie puis établit l'autofacture.",
        },
        { numero: 4, titre: "Virement", texte: "Virement après l'autofacture." },
      ],
      cartes: [
        {
          cle: "payees-en-entier",
          texte:
            "Seules comptent les Journées IA facturées dans la période et payées en entier par le client.",
        },
        {
          cle: "complement",
          texte: "La prime est un complément de commission : autofacture, TVA selon votre régime.",
        },
        {
          cle: "non-cumul",
          texte:
            "Cette prime ne se cumule pas avec une autre prime de challenge sur la même période.",
        },
        {
          cle: "memes-conditions",
          texte: "Les conditions sont les mêmes pour tous les apporteurs.",
        },
      ],
      rassurance:
        "Rien n'est attendu de vous. Aucune inscription. Ne pas obtenir cette prime ne change rien à votre contrat ni à vos commissions.",
      pied: "Seul le règlement fait foi.",
    });
    expect(textes(modeleAffiche(DECEMBRE))).not.toMatch(/30 jours/);
  });
});

describe("rien de décembre ne fuit dans un autre challenge", () => {
  it("un challenge différent ne porte ni « dix », ni « 2 000 », ni « décembre », ni « 30 jours »", () => {
    const t = textes(modeleAffiche(AUTRE));
    expect(t).not.toMatch(/dix|2 000|décembre|30 jours|1er/i);
    expect(t).toContain("Seuil : trois Journées IA");
    expect(t).toContain("500 € HT");
    expect(t).toContain("Virement sous 45 jours après la vérification.");
    expect(t).toContain("20 mai 2027");
  });
  it("le virement est l'étape 4, pas une carte « Bon à savoir »", () => {
    const m = modeleAffiche(AUTRE);
    expect(m.cartes.map((c) => c.cle)).not.toContain("virement");
    expect(m.cartes).toHaveLength(4);
  });
});

describe("seuil", () => {
  it("seuil 1 : singulier partout", () => {
    const m = modeleAffiche({ ...DECEMBRE, seuil: 1 });
    expect(m.seuil.texte).toBe("Seuil : une Journée IA");
    expect(m.seuil.dessiner).toBe(true);
  });
  it("seuil 40 : la rangée n'est pas dessinée, le seuil reste écrit", () => {
    const m = modeleAffiche({ ...DECEMBRE, seuil: 40 });
    expect(m.seuil.dessiner).toBe(false);
    expect(m.seuil.texte).toBe("Seuil : 40 Journées IA");
  });
  it("seuil 31 : dessiné ; 32 : non", () => {
    expect(modeleAffiche({ ...DECEMBRE, seuil: 31 }).seuil.dessiner).toBe(true);
    expect(modeleAffiche({ ...DECEMBRE, seuil: 32 }).seuil.dessiner).toBe(false);
  });
});

describe("cartes : ordre et plafond de quatre", () => {
  it("les cartes cochées passent avant les phrases ; jamais plus de quatre", () => {
    const m = modeleAffiche({
      ...DECEMBRE,
      affiche: { cartes: [{ cle: "registre" }, { cle: "fin-contrat" }] },
    });
    expect(m.cartes.map((c) => c.cle)).toEqual([
      "registre",
      "fin-contrat",
      "payees-en-entier",
      "complement",
    ]);
  });
  it("quatre cartes cochées : aucune phrase de complément", () => {
    const m = modeleAffiche({
      ...DECEMBRE,
      affiche: {
        cartes: [
          { cle: "registre" },
          { cle: "fin-contrat" },
          { cle: "reprise" },
          { cle: "une-fois" },
        ],
      },
    });
    expect(m.cartes.map((c) => c.cle)).toEqual(["registre", "fin-contrat", "reprise", "une-fois"]);
  });
});

describe("textes : formules de pression et mots interdits de l'espace", () => {
  const INTERDITS =
    /classement|\brang\b|objectif|moyenne|record|bravo|félicitations|performance|progression|il vous reste|plus que|jours restants|dépêchez|quota|vs\b|▲|▼|compar(?:aison|er|ez|atif|é|ée)|meilleur|devance|palmar[èe]s|leader|\bscore\b|\btop\b|Grenoble|Aucun gain garanti/i;
  it.each([
    ["décembre", DECEMBRE],
    ["autre", AUTRE],
    [
      "toutes les cartes",
      {
        ...DECEMBRE,
        affiche: {
          cartes: [
            { cle: "registre" },
            { cle: "fin-contrat" },
            { cle: "reprise" },
            { cle: "une-fois" },
          ],
        },
      },
    ],
  ])("%s", (_n, regle) => {
    const t = JSON.stringify(modeleAffiche(regle as RegleAffiche), null, 0);
    expect(formulesInterdites(t)).toEqual([]);
    expect(t).not.toMatch(INTERDITS);
    expect(t).not.toMatch(/\d+ sur \d+|progress|rang|participant|classement/i);
  });
  it("la marque s'écrit « Axion-IA.com », jamais « Axion-IA » seul", () => {
    const t = textes(modeleAffiche(DECEMBRE));
    expect(t.match(/Axion-IA(?!\.com)/g)).toBeNull();
    expect(t).toContain("Axion-IA.com");
  });
  it("la source n'importe ni compteur ni donnée d'apporteur", () => {
    const src = readFileSync(join(__dirname, "..", "challenge-affiche.ts"), "utf8");
    expect(src).not.toMatch(
      /\bprisma\b|apporteurId|\bclassement\b|\bparticipant\b|\bexport\b\s+async/i,
    );
  });
});

describe("validerAffiche", () => {
  const REGLEMENT =
    "Virement sous 30 jours. Aucune prime hors registre. Contrat en cours. Prime reprise : repris. Une seule prime.";
  it("aucune carte : rien à figer", () => {
    expect(validerAffiche(null, REGLEMENT)).toEqual({ ok: true, valeur: null });
    expect(validerAffiche({ cartes: [] }, REGLEMENT)).toEqual({ ok: true, valeur: null });
  });
  it("cartes valides", () => {
    const r = validerAffiche(
      {
        cartes: [
          { cle: "virement", params: { jours: 30, repere: "autofacture" } },
          { cle: "registre" },
        ],
      },
      REGLEMENT,
    );
    expect(r).toEqual({
      ok: true,
      valeur: {
        cartes: [
          { cle: "virement", params: { jours: 30, repere: "autofacture" } },
          { cle: "registre" },
        ],
      },
    });
  });
  it("carte inconnue : refus avec son nom", () => {
    const r = validerAffiche({ cartes: [{ cle: "bonus" }] }, REGLEMENT);
    expect(r).toEqual({ ok: false, erreurs: ["Carte inconnue : « bonus »."] });
  });
  it.each([
    [{ jours: 0, repere: "autofacture" }],
    [{ jours: 181, repere: "autofacture" }],
    [{ jours: 3.5, repere: "autofacture" }],
    [{ jours: 30, repere: "ailleurs" }],
    [{ jours: 30 }],
    [undefined],
  ])("virement : paramètres hors liste %j", (params) => {
    const r = validerAffiche({ cartes: [{ cle: "virement", params }] }, REGLEMENT);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.erreurs[0]).toMatch(/Délai de virement/);
  });
  it("motif absent du règlement : refus avec le nom de la carte", () => {
    const r = validerAffiche({ cartes: [{ cle: "registre" }] }, "Règlement sans rien.");
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.erreurs[0]).toContain("Entreprise active au registre");
    const v = validerAffiche(
      { cartes: [{ cle: "virement", params: { jours: 45, repere: "autofacture" } }] },
      REGLEMENT,
    );
    expect(v.ok).toBe(false);
  });
  it("carte sans paramètre : un paramètre en trop est refusé ; doublon et plus de quatre aussi", () => {
    expect(
      validerAffiche({ cartes: [{ cle: "registre", params: { jours: 3 } }] }, REGLEMENT).ok,
    ).toBe(false);
    expect(
      validerAffiche({ cartes: [{ cle: "registre" }, { cle: "registre" }] }, REGLEMENT).ok,
    ).toBe(false);
    const cinq = Object.keys(CARTES_PROPRES).map((cle) =>
      cle === "virement" ? { cle, params: { jours: 30, repere: "autofacture" } } : { cle },
    );
    expect(validerAffiche({ cartes: cinq }, REGLEMENT).ok).toBe(false);
  });
});

describe("afficheDepuisFormulaire et forme canonique", () => {
  it("aucune case : null", () => {
    expect(afficheDepuisFormulaire({})).toBeNull();
    expect(afficheCanonique(null)).toBeUndefined();
    expect(afficheCanonique({ cartes: [] })).toBeUndefined();
  });
  it("cases cochées dans l'ordre du catalogue", () => {
    expect(
      afficheDepuisFormulaire({
        carte_registre: "oui",
        carte_virement: "oui",
        virementJours: " 30 ",
        virementRepere: "autofacture",
      }),
    ).toEqual({
      cartes: [
        { cle: "virement", params: { jours: 30, repere: "autofacture" } },
        { cle: "registre" },
      ],
    });
  });
});
