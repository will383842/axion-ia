import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import {
  CARTES_PROPRES,
  afficheCanonique,
  afficheDepuisBase,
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

const CARTES_FIXES_MAQUETTE = [
  {
    cle: "pour-chacun",
    titre: "Pour chacun",
    texte: "Chaque apporteur qui remplit toutes les conditions du règlement reçoit la prime.",
  },
  {
    cle: "en-plus",
    titre: "En plus de vos commissions",
    texte: "La prime s'ajoute. Une seule fois par apporteur.",
  },
  {
    cle: "prix-reduit",
    titre: "Prix réduit",
    texte: "Une Journée IA vendue à prix réduit compte pour une.",
  },
  { cle: "pas-de-palier", titre: "Pas de palier", texte: "Il n'y a pas de prime intermédiaire." },
];

describe("modeleAffiche : fidèle à la maquette validée (décembre 2026)", () => {
  const DEC_30: RegleAffiche = {
    ...DECEMBRE,
    titre: "Prime exceptionnelle de décembre 2026",
    affiche: { cartes: [{ cle: "virement", params: { jours: 30, repere: "seuil" } }] },
  };
  it("sans carte propre : les six écarts sont comblés, sauf l'étape « Sous 30 jours »", () => {
    expect(modeleAffiche({ ...DECEMBRE, titre: "Prime exceptionnelle de décembre 2026" })).toEqual({
      entete: { surtitre: "Apporteurs d'affaires", maison: "Axion-IA.com" },
      hero: {
        montant: "2 000 € HT",
        titre: "Prime exceptionnelle de décembre 2026",
        periode: "Du 1er au 31 décembre 2026",
        pour: {
          avant: "pour au moins",
          pastille: "10 Journées IA",
          apres: "facturées en décembre à des entreprises qui vous sont attribuées.",
        },
      },
      seuil: {
        nombre: 10,
        dessiner: true,
        note: "Les Journées IA facturées à vos entreprises. C'est la date de la facture qui compte.",
      },
      etapes: [
        { numero: 1, quand: "1er – 31 déc. 2026", texte: "Les Journées IA sont facturées." },
        {
          numero: 2,
          quand: "Au plus tard le 31 mars 2027",
          texte: "Les entreprises les ont payées en entier.",
        },
        { numero: 3, quand: "Ensuite", texte: "Axion-IA.com vérifie et établit l'autofacture." },
        { numero: 4, quand: "Après l'autofacture", texte: "La prime est versée par virement." },
      ],
      cartes: CARTES_FIXES_MAQUETTE,
      rassurance: {
        titre: "Rien n'est attendu de vous.",
        texte:
          "Aucune inscription, aucun rappel. Ne pas obtenir cette prime ne change rien à votre contrat ni à vos commissions.",
      },
      pied: {
        titre: "Seul le règlement fait foi.",
        texte: "Il se lit dans votre espace, rubrique « Challenge ».",
      },
    });
  });
  it("avec la carte virement 30 jours : l'étape 4 est celle de la maquette", () => {
    const m = modeleAffiche(DEC_30);
    expect(m.etapes[3]).toEqual({
      numero: 4,
      quand: "Sous 30 jours",
      texte: "La prime est virée, au plus tard 30 jours après le paiement de la 10e Journée.",
    });
    expect(m.cartes).toEqual(CARTES_FIXES_MAQUETTE);
  });
});

describe("rien de décembre ne fuit dans un autre challenge", () => {
  it("un challenge différent ne porte ni « 10 », ni « 2 000 », ni « décembre », ni « 30 jours »", () => {
    const t = textes(modeleAffiche(AUTRE));
    expect(t).not.toMatch(/\b10\b|dix|2 000|décembre|déc\.|30 jours|1er/i);
    expect(t).toContain("3 Journées IA");
    expect(t).toContain("500 € HT");
    expect(t).toContain("Sous 45 jours");
    expect(t).toContain("au plus tard 45 jours après la vérification");
    expect(t).toContain("Au plus tard le 20 mai 2027");
    expect(t).toContain("15 févr. 2027 – 15 mars 2027");
    expect(t).toContain("entre le 15 février 2027 et le 15 mars 2027");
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
    expect(m.hero.pour.pastille).toBe("1 Journée IA");
    expect(m.hero.pour.apres).toMatch(/^facturée /);
    expect(m.seuil.dessiner).toBe(true);
  });
  it("seuil 40 : la rangée n'est pas dessinée, le seuil reste écrit", () => {
    const m = modeleAffiche({ ...DECEMBRE, seuil: 40 });
    expect(m.seuil.dessiner).toBe(false);
    expect(m.hero.pour.pastille).toBe("40 Journées IA");
  });
  it("seuil 31 : dessiné ; 32 : non", () => {
    expect(modeleAffiche({ ...DECEMBRE, seuil: 31 }).seuil.dessiner).toBe(true);
    expect(modeleAffiche({ ...DECEMBRE, seuil: 32 }).seuil.dessiner).toBe(false);
  });
});

describe("cartes : ordre et plafond de quatre", () => {
  it("les cartes cochées passent avant les cartes fixes ; jamais plus de quatre", () => {
    const m = modeleAffiche({
      ...DECEMBRE,
      affiche: { cartes: [{ cle: "registre" }, { cle: "fin-contrat" }] },
    });
    expect(m.cartes.map((c) => c.cle)).toEqual([
      "registre",
      "fin-contrat",
      "pour-chacun",
      "en-plus",
    ]);
    expect(m.cartes.every((c) => c.titre.length > 0)).toBe(true);
  });
  it("quatre cartes cochées : aucune carte fixe ; « une seule prime » est déjà dans « En plus »", () => {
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
    expect(m.cartes.map((c) => c.cle)).toEqual([
      "registre",
      "fin-contrat",
      "reprise",
      "pour-chacun",
    ]);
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
  it("une carte ajoutée après coup (B6) est hors empreinte ; la lecture en base la garde", () => {
    const brut = {
      cartes: [{ cle: "virement", params: { jours: 30, repere: "seuil" } }],
      horsEmpreinte: true,
      ajouteesLe: "2026-12-08T10:00:00.000Z",
      ajouteesPar: "adm-1",
    };
    const lue = afficheDepuisBase(brut);
    expect(lue).toMatchObject({ horsEmpreinte: true, ajouteesPar: "adm-1" });
    expect(afficheCanonique(lue)).toBeUndefined();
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

describe("carte « Pas de palier » : seulement avec au plus une marche", () => {
  const cles = (nbPaliers?: number) =>
    modeleAffiche({ ...DECEMBRE, ...(nbPaliers ? { nbPaliers } : {}) }).cartes.map((c) => c.cle);
  it("une marche (ou non dit) : présente ; plusieurs : absente", () => {
    expect(cles()).toContain("pas-de-palier");
    expect(cles(1)).toContain("pas-de-palier");
    expect(cles(3)).not.toContain("pas-de-palier");
  });
});
