// @vitest-environment node

/**
 * REFONTE-507 — défauts de mise en page des pièces au dessin accepté, mesurés sur le PDF RÉEL.
 */

import { describe, expect, it } from "vitest";

import type { PreuveSignature } from "@/server/qualiopi/documents/base-layout";

import { ContratCadrePdf } from "../contrat-cadre";
import { ConventionPdf } from "../convention";
import { ConventionTripartitePdf } from "../convention-tripartite";
import { LettreMissionV2Pdf } from "../lettre-mission-v2";
import {
  CONTRAT_486,
  CONTRAT_ORGANISME_486,
  CONVENTION_486,
  IDENTITE_486,
  TRIPARTITE_486,
  lettre486,
} from "./cas-486.spec-util";
import { cas507 } from "./formations-507.spec-util";
import {
  chevauchements,
  horsPage,
  lignes,
  mm,
  rendre,
  surLePied,
  type Rendu,
  type Texte,
} from "./geometrie-507.spec-util";

const EMPREINTE = "9f86d081884c7d659a2feaa0c55ad015a3bf4f1b2b0b822cd15d6c15b0f00a08";

const preuve = (nom: string): PreuveSignature => ({
  signataireNom: nom,
  signataireQualite: "Présidente",
  signeAtLisible: "5 mai 2026 à 10:15 (heure de Paris)",
  empreinte: EMPREINTE,
  methode: "trace",
  imageSrc:
    "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
});

/**
 * Les conventions des 22 formations servent à trois points (3, 7 sans Journée IA, D) avec les MÊMES
 * données : chacune n'est rendue qu'une fois, par acompte, et sa géométrie relue par chaque point
 * (aucun ne la modifie). « Sans Journée IA » est le champ absent : le gabarit ne teste que `=== true`.
 */
const CONVENTIONS = new Map<string, Promise<Rendu>>();
function convention(c: ReturnType<typeof cas507>[number], acompte: number): Promise<Rendu> {
  const cle = `${acompte} ${c.nom} ${c.tripartite}`;
  let r = CONVENTIONS.get(cle);
  if (r === undefined) {
    r = rendre(c.tripartite ? ConventionTripartitePdf : ConventionPdf, {
      data: c.data,
      identite: IDENTITE_486,
    });
    CONVENTIONS.set(cle, r);
  }
  return r;
}

/**
 * Chaque texte d'un cadre de signature reste dans ce cadre. Les cadres se repèrent à leur titre :
 * les titres sont alignés, à l'écart (3 mm) et au retrait (3 mm) de `charte/v3` près.
 */
function debordements(pages: Texte[][], titres: string[]): string[] {
  const page = pages.find((p) => p.some((t) => t.str.startsWith("Empreinte")));
  if (!page) return ["aucune empreinte imprimée"];
  const tetes = titres.map((n) => page.findLast((t) => t.str.startsWith(n))!);
  if (tetes.includes(undefined as never)) return [`titre de cadre introuvable : ${titres.join()}`];
  const pas = tetes[1]!.x - tetes[0]!.x;
  const fautes: string[] = [];
  const haut = tetes[0]!.y - 1;
  const bas = Math.max(...page.filter((t) => t.str.startsWith("Empreinte")).map((t) => t.y), haut);
  for (const t of page) {
    if (t.y < haut || t.y > bas + 25 || t.str.startsWith("La contresignature")) continue;
    if (t.corps > 9.6) continue;
    const i = tetes.findLastIndex((h) => t.x >= h.x - 1);
    if (i < 0) continue;
    const droite = tetes[i]!.x + pas - mm(9);
    if (t.x + t.l > droite + 0.5) fautes.push(`cadre ${i + 1} : ${t.str}`);
  }
  return fautes;
}

const SIGNEES = [
  {
    nom: "convention",
    composant: ConventionPdf,
    data: {
      ...CONVENTION_486,
      signatures: { axionia: preuve("Camille Martin"), client: preuve("Claire Fontaine") },
    },
    titres: ["Pour l'organisme de formation", "Pour le client"],
  },
  {
    nom: "convention tripartite",
    composant: ConventionTripartitePdf,
    data: {
      ...TRIPARTITE_486,
      signatures: {
        axionia: preuve("Camille Martin"),
        client: preuve("Claire Fontaine"),
        financeur: preuve("Paul Exemple"),
      },
    },
    titres: ["Pour l'organisme", "Pour le client", "Pour l'OPCO"],
  },
  ...[CONTRAT_486, CONTRAT_ORGANISME_486].map((c) => ({
    nom: `contrat-cadre ${c.nature}`,
    composant: ContratCadrePdf,
    data: {
      ...c,
      dessin: 3 as const,
      signatures: { axionia: preuve("Camille Martin"), sous_traitant: preuve("Claire Fontaine") },
    },
    titres: [
      c.nature === "organisme" ? "Pour l'organisme sous-traitant" : "Le formateur indépendant",
      "Pour Axion-IA SAS",
    ],
  })),
  {
    nom: "lettre de mission",
    composant: LettreMissionV2Pdf,
    data: {
      ...lettre486(),
      dessin: 3 as const,
      signatures: { axionia: preuve("Camille Martin"), formateur: preuve("Claire Fontaine") },
    },
    titres: ["Pour le formateur", "Pour Axion-IA SAS"],
  },
];

describe("REFONTE-507, point 1 — pièces signées : l'empreinte reste dans son cadre", () => {
  for (const p of SIGNEES) {
    it(`${p.nom} : chaque mot dans son cadre, l'empreinte entière`, async () => {
      const r = await rendre(p.composant, { data: p.data, identite: IDENTITE_486 });
      expect(debordements(r.pages, p.titres)).toEqual([]);
      const colle = r.pages.map((pg) => pg.map((t) => t.str).join("")).join("");
      // Coupée en lignes fixes, SANS tiret ajouté.
      expect(colle).not.toMatch(/[0-9a-f]{4}-(?![0-9])/);
      const hexa = r.pages
        .flatMap((pg) => lignes(pg))
        .flatMap((t) => t.str.match(/[0-9a-f]{16,}/g) ?? [])
        .join("");
      expect(hexa.length).toBe(EMPREINTE.length * p.titres.length);
    }, 120_000);
  }
});

/** Tout ce que le pied des pièces imprime, pour l'identité d'essai. */
const PIED = [
  `${IDENTITE_486.raisonSociale} — ${IDENTITE_486.adresseSiege}`,
  `SIRET ${IDENTITE_486.siret}  ·  NDA ${IDENTITE_486.nda}`,
  `${IDENTITE_486.email}  ·  ${IDENTITE_486.telephone}  ·  ${IDENTITE_486.site}`,
  `Axion-IA.com  ·  ${IDENTITE_486.raisonSociale}  ·  `,
].join("  ·  ");

/** Les défauts communs d'un rendu : rien sur le pied, hors page, superposé, ni rogné. */
function defauts(r: Rendu, margeBasse = mm(24)): string[] {
  return [
    ...r.alertes,
    ...r.pages.flatMap((p, i) =>
      [
        ...surLePied(p, PIED, margeBasse).map((t) => `sur le pied : ${t}`),
        ...horsPage(p).map((t) => `hors page : ${t}`),
        ...chevauchements(p).map((t) => `superposés : ${t}`),
      ].map((t) => `p. ${i + 1} ${t}`),
    ),
  ];
}

describe("REFONTE-507, point 3 — conditions financières jamais sur le pied de page", () => {
  for (const acompte of [30, 0]) {
    it(`les 22 formations, deux conventions, acompte ${acompte} %`, async () => {
      const fautes: string[] = [];
      for (const c of cas507(acompte)) {
        const r = await convention(c, acompte);
        fautes.push(...defauts(r).map((t) => `${c.nom} : ${t}`));
      }
      expect(fautes).toEqual([]);
    }, 600_000);
  }
});

/**
 * Titres d'article (corps 14) suivis, sur leur page, de moins de trois lignes de texte.
 */
function titresOrphelins(r: Rendu): string[] {
  return r.pages.flatMap((page, i) => {
    const corps = page.filter((t) => t.y < 841.89 - mm(24) && t.corps < 40);
    return corps
      .filter((t) => Math.abs(t.corps - 14) < 0.3)
      .flatMap((titre) => {
        const sous = new Set(
          corps
            .filter((t) => t.y > titre.y + 5 && Math.abs(t.corps - 14) >= 0.3)
            .map((t) => Math.round(t.y / 3)),
        );
        return sous.size < 3 ? [`p. ${i + 1} « ${titre.str} » : ${sous.size} ligne(s)`] : [];
      });
  });
}

describe("REFONTE-507, point 7 — un titre est suivi d'au moins trois lignes", () => {
  for (const journeeIa of [false, true]) {
    it(`les 22 formations, deux conventions${journeeIa ? ", Journée IA" : ""}`, async () => {
      const fautes: string[] = [];
      for (const acompte of [30, 0]) {
        for (const c of cas507(acompte)) {
          const r = journeeIa
            ? await rendre(c.tripartite ? ConventionTripartitePdf : ConventionPdf, {
                data: { ...c.data, journeeIa },
                identite: IDENTITE_486,
              })
            : await convention(c, acompte);
          fautes.push(...titresOrphelins(r).map((t) => `${c.nom} (${acompte} %) : ${t}`));
        }
      }
      expect(fautes).toEqual([]);
    }, 900_000);
  }

  for (const c of [CONTRAT_486, CONTRAT_ORGANISME_486]) {
    it(`contrat-cadre ${c.nature}`, async () => {
      const r = await rendre(ContratCadrePdf, {
        data: { ...c, dessin: 3 },
        identite: IDENTITE_486,
      });
      expect(titresOrphelins(r)).toEqual([]);
    }, 120_000);
  }
});

describe("REFONTE-507, point 8 — contrat-cadre, article 1 : ni tiret ajouté, ni ponctuation seule", () => {
  const SOCIETE = {
    ...CONTRAT_486,
    cocontractant: {
      ...CONTRAT_486.cocontractant,
      societe: { denomination: "Fontaine Conseil", forme: "SASU", capital: "1 000 €" },
    },
  };
  const CERTIFIE = { ...IDENTITE_486, qualiopi: "FR-2026-001" };
  const cas = [
    { nom: "indépendant", data: CONTRAT_486, identite: IDENTITE_486 },
    { nom: "indépendant en société", data: SOCIETE, identite: IDENTITE_486 },
    { nom: "organisme", data: CONTRAT_ORGANISME_486, identite: IDENTITE_486 },
    { nom: "organisme, Axion certifiée", data: CONTRAT_ORGANISME_486, identite: CERTIFIE },
  ];
  for (const c of cas) {
    it(
      c.nom,
      async () => {
        const r = await rendre(ContratCadrePdf, {
          data: { ...c.data, dessin: 3 },
          identite: c.identite,
        });
        const toutes = r.pages.flatMap((p) => lignes(p)).map((l) => l.str.trim());
        expect(toutes.filter((l) => /^[.,](\s|$)/.test(l))).toEqual([]);
        // Un tiret en fin de ligne n'est admis que s'il est dans le mot (« Saint-/Étienne »).
        const imprimees = toutes.filter((l) => /\p{L}-$/u.test(l));
        expect(imprimees.filter((l) => !/(Saint|Auvergne|Rhône|e)-$/u.test(l))).toEqual([]);
        expect(
          toutes.filter((l) => /(Présidente|Grenoble|Alpes|Étienne|Martin)-$/.test(l)),
        ).toEqual([]);
      },
      120_000,
    );
  }
});

/** Un texte libre de `n` caractères, fait de mots tous différents : un mot perdu se voit. */
function texteLong(n: number, prefixe: string): { texte: string; mots: string[] } {
  const mots = Array.from(
    { length: Math.ceil(n / 8) },
    (_, i) => `${prefixe}${String(i).padStart(4, "0")}`,
  );
  return { texte: mots.join(" "), mots };
}

/** Chaque mot saisi est imprimé une fois, dans la page : rien de rogné, rien sur le pied. */
function toutImprime(r: Rendu, mots: string[], margeBasse = mm(24)): string[] {
  const imprimes = r.pages.flatMap((p) =>
    p.filter((t) => t.y < 841.89 - margeBasse).flatMap((t) => t.str.match(/[a-z]{2}\d{4}/g) ?? []),
  );
  const manquants = mots.filter((m) => !imprimes.includes(m));
  return [
    ...(manquants.length > 0 ? [`${manquants.length} mot(s) perdu(s), dont ${manquants[0]}`] : []),
    ...defauts(r, margeBasse),
  ];
}

describe("REFONTE-507, point 9 — champs libres longs", () => {
  const CHAMPS = ["publicVise", "lieu", "objectif"] as const;
  for (const champ of CHAMPS) {
    for (const n of [600, 1_200, 3_000, 6_000]) {
      it(`conventions, ${champ} de ${n} caractères : tout le texte, dans la page`, async () => {
        const { texte, mots } = texteLong(n, "ab");
        const saisie = champ === "objectif" ? { objectifs: [texte] } : { [champ]: texte };
        for (const [composant, data] of [
          [ConventionPdf, { ...CONVENTION_486, ...saisie }],
          [ConventionTripartitePdf, { ...TRIPARTITE_486, ...saisie }],
        ] as const) {
          const r = await rendre(composant, { data, identite: IDENTITE_486 });
          expect(toutImprime(r, mots)).toEqual([]);
        }
      }, 300_000);
    }
  }

  for (const n of [3_000, 6_000]) {
    it(`contrat-cadre, adresse de ${n} caractères`, async () => {
      const { texte, mots } = texteLong(n, "cd");
      const data = {
        ...CONTRAT_486,
        dessin: 3 as const,
        cocontractant: { ...CONTRAT_486.cocontractant, adresse: texte },
      };
      const r = await rendre(ContratCadrePdf, { data, identite: IDENTITE_486 });
      expect(toutImprime(r, mots)).toEqual([]);
    }, 300_000);

    it(`lettre de mission, intitulé et mention de ${n} caractères`, async () => {
      const titre = texteLong(n, "ef");
      const mention = texteLong(n, "gh");
      const data = { ...lettre486({ titre: titre.texte }), mentionExpresse: mention.texte };
      const r = await rendre(LettreMissionV2Pdf, { data, identite: IDENTITE_486 });
      expect(toutImprime(r, [...titre.mots, ...mention.mots], mm(19))).toEqual([]);
    }, 300_000);
  }

  it("contrat-cadre, adresse électronique très longue : elle reste dans la page", async () => {
    const email = `prenom.compose-tres-long.nom-de-famille-interminable@${"sous-domaine.".repeat(4)}exemple.fr`;
    for (const base of [CONTRAT_486, CONTRAT_ORGANISME_486]) {
      const data = { ...base, dessin: 3 as const, cocontractant: { ...base.cocontractant, email } };
      const r = await rendre(ContratCadrePdf, { data, identite: IDENTITE_486 });
      expect(defauts(r)).toEqual([]);
      const colle = r.pages.flatMap((p) => p.map((t) => t.str)).join("");
      expect(colle.replace(/\s/g, "")).toContain(email);
      // Dans la carte de droite, pas au-delà : la page fait 595 pt, sa marge 16 mm.
      const bord = 595.28 - mm(16) - mm(4);
      expect(
        r.pages.flat().filter((t) => t.x + t.l > bord && t.str.includes("sous-domaine")),
      ).toEqual([]);
    }
  }, 120_000);
});

/** Page où s'imprime le premier morceau de texte commençant par `debut`. */
const pageDe = (r: Rendu, debut: string): number =>
  r.pages.findIndex((p) => p.some((t) => t.str.startsWith(debut)));

describe("REFONTE-507, point D — la carte « Objet » ne se coupe pas, la page 1 n'est pas vide", () => {
  it("les 22 formations, deux conventions", async () => {
    const fautes: string[] = [];
    for (const c of cas507(30)) {
      const r = await convention(c, 30);
      // Deux cartes entières : chacune commence et finit sur la même page.
      const cartes: Array<[string, string]> = [
        ["Intitulé", "Objectifs"],
        ["Public visé", "Sanction de la formation"],
      ];
      for (const [debut, fin] of cartes) {
        if (pageDe(r, debut) !== pageDe(r, fin))
          fautes.push(`${c.nom} : carte « ${debut} » coupée`);
      }
      const bas = Math.max(...r.pages[0]!.filter((t) => t.y < 770).map((t) => t.y));
      if (bas < 0.7 * 841.89) fautes.push(`${c.nom} : page 1 vide sous ${Math.round(bas)} pt`);
    }
    expect(fautes).toEqual([]);
  }, 900_000);
});

/** Hauteur, en part de page, du dernier texte de corps de chaque page. */
const remplissage = (r: Rendu): number[] =>
  r.pages.map((p) => Math.max(...p.filter((t) => t.y < 775).map((t) => t.y)) / 841.89);

describe("REFONTE-507, point D — contrat-cadre : pas de page à moitié vide", () => {
  for (const c of [CONTRAT_486, CONTRAT_ORGANISME_486]) {
    it(`${c.nature} : chaque page avant la dernière est remplie, l'annexe 1 garde sa tête`, async () => {
      const r = await rendre(ContratCadrePdf, {
        data: { ...c, dessin: 3 },
        identite: IDENTITE_486,
      });
      expect(
        remplissage(r)
          .slice(0, -1)
          .map((v, i) => (v < 0.72 ? `p. ${i + 1} : ${Math.round(v * 100)} %` : ""))
          .filter(Boolean),
      ).toEqual([]);
      // Chaque page qui porte une ligne d'un tableau en porte la tête.
      for (const page of r.pages) {
        const t = page.map((x) => x.str);
        if (t.includes("comme une annulation par Axion")) expect(t).toContain("Montant ou règle");
      }
    }, 120_000);
  }
});

describe("REFONTE-507, point D — lettre de mission", () => {
  const signatures = { axionia: preuve("Camille Martin"), formateur: preuve("Claire Fontaine") };
  for (const [nom, data] of [
    ["une date", lettre486({ jours: 1 })],
    ["une date, signée", { ...lettre486({ jours: 1 }), signatures }],
    ["une date, sans mandat", { ...lettre486({ jours: 1 }), autofacturation: false }],
    ["deux dates", lettre486()],
  ] as const) {
    it(`${nom} : une page, de l'air entre les blocs`, async () => {
      const r = await rendre(LettreMissionV2Pdf, { data, identite: IDENTITE_486 });
      expect(r.pages.length).toBe(1);
      expect(defauts(r, mm(19))).toEqual([]);
      // Deux blocs qui se suivent sont plus écartés que deux lignes d'un même bloc.
      const y = (debut: string) => r.pages[0]!.find((t) => t.str.startsWith(debut))!.y;
      const avant = Math.max(...r.pages[0]!.filter((t) => t.y < y("7. ") - 2).map((t) => t.y));
      // La section 7 tient sur deux lignes au moins : son pas de ligne sert de mesure.
      const pas = Math.min(
        ...r.pages[0]!.filter((t) => t.y > y("7. ") + 2).map((t) => t.y - y("7. ")),
      );
      expect((y("7. ") - avant) / pas).toBeGreaterThan(1.15);
    }, 120_000);
  }
});
