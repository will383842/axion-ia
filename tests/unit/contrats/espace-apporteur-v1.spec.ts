// @vitest-environment node
//
// Contrat de l'annuaire des entreprises de l'espace apporteur (Axion-IA.com ↔ CRM).
//
// Source   : will383842/axion-crm-pro, docs/contrats/espace-apporteur-v1.json
// Recopié  : commit 145bae10383589862fbb74459d33561ca2f46656 (branche main), à l'octet.
// Règle    : le CRM change le contrat en premier, le site recopie ensuite. Une
//            rupture de compatibilité = /v2, jamais une modification de /v1.
//
// Le site n'appelle encore rien. Ce test prouve que la copie est cohérente et
// inchangée depuis la recopie (empreinte) ; il ne lit pas le fichier publié par le CRM.

import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

import {
  controlerSchema,
  definitionCitee,
  valider,
  type Definitions,
  type Schema,
} from "./validateur-schema";

type Contrat = {
  version: string;
  canal: { base: string };
  points_acces: { demande: string; reponses: Record<string, string> }[];
  $defs: Definitions;
  exemples: { titre: string; definition: string; corps: unknown }[];
  [cle: string]: unknown;
};

const BRUT = readFileSync(path.resolve("docs/contrats/espace-apporteur-v1.json"), "utf8");
// À mettre à jour à chaque recopie depuis le CRM, jamais pour accepter une retouche locale.
const EMPREINTE = "2ae8685a079f0cb55593ab872c1741b81e741af49115b467581743c6ae6c8acd";
const copie = (): Contrat => JSON.parse(BRUT) as Contrat;

const CLES_RACINE = [
  "$schema",
  "title",
  "description",
  "version",
  "canal",
  "points_acces",
  "codes",
  "$defs",
  "exemples",
];

// Comparés à chaque segment d'un nom de champ (`contact_email` → contact, email).
// « denomination » n'est pas « nom » : la comparaison porte sur le segment entier.
const SEGMENTS_DE_PERSONNE =
  /^(noms?|prenoms?|e?mails?|courriels?|telephones?|tel|mobile|portable|dirigeants?|contacts?)$/;
const EMAIL = /[^\s@"]+@[^\s@"]+\.[a-z]{2,}/i;
// Numéro français, non collé à d'autres chiffres (un SIRET n'en est pas un).
const TELEPHONE = /(?<!\d)(?:\+33|0033|0)[\s.-]*[1-9](?:[\s.-]*\d{2}){4}(?!\d)/;

/** Toutes les règles du contrat ; vide = conforme. */
function ecarts(contrat: Contrat): string[] {
  const trouves: string[] = [];
  const defs = contrat.$defs;

  try {
    for (const cle of Object.keys(contrat)) {
      if (!CLES_RACINE.includes(cle)) throw new Error(`clé inconnue à la racine : ${cle}`);
    }
    for (const [nom, schema] of Object.entries(defs)) controlerSchema(schema, defs, nom);

    for (const point of contrat.points_acces) {
      definitionCitee(point.demande, defs);
      for (const [code, reponse] of Object.entries(point.reponses)) {
        if (code === "404" && reponse === "corps vide") continue;
        definitionCitee(reponse, defs);
      }
    }

    for (const { titre, definition, corps } of contrat.exemples) {
      const schema = definitionCitee(`#/$defs/${definition}`, defs);
      trouves.push(...valider(corps, schema, defs).map((e) => `${titre} — ${e}`));
      if (definition.endsWith("_demande")) continue;
      const texte = JSON.stringify(corps);
      if (EMAIL.test(texte)) trouves.push(`${titre} — e-mail dans une réponse`);
      if (TELEPHONE.test(texte)) trouves.push(`${titre} — téléphone dans une réponse`);
    }

    // Les deux formes d'entreprise rendue : ligne de recherche et fiche.
    for (const nom of ["entreprise", "fiche_reponse"]) {
      const schema = definitionCitee(`#/$defs/${nom}`, defs);
      if (schema.additionalProperties !== false) trouves.push(`${nom} : définition ouverte`);
      const proprietes = schema.properties as Definitions;
      for (const champ of Object.keys(proprietes)) {
        if (champ.split("_").some((s) => SEGMENTS_DE_PERSONNE.test(s))) {
          trouves.push(`${nom} : champ de personne : ${champ}`);
        }
      }
      for (const champ of ["siret", "site_web"]) {
        const sous = proprietes[champ];
        if (!sous || valider(null, sous, defs).length > 0) {
          trouves.push(`${nom} : ${champ} refuse null`);
        }
      }
    }
  } catch (erreur) {
    trouves.push((erreur as Error).message);
  }

  if (contrat.version !== "v1") trouves.push("version autre que v1");
  if (contrat.canal.base !== "/api/internal/espace-apporteur/v1") {
    trouves.push("chemin de base modifié");
  }
  return trouves;
}

const contrat = copie();
const passe = (definition: string, valeur: unknown) =>
  valider(valeur, definitionCitee(`#/$defs/${definition}`, contrat.$defs), contrat.$defs);

describe("contrat de l'annuaire de l'espace apporteur, v1", () => {
  it("est la recopie exacte du fichier du CRM", () => {
    expect(createHash("sha256").update(BRUT).digest("hex")).toBe(EMPREINTE);
  });

  it("la copie respecte toutes les règles", () => {
    expect(ecarts(contrat)).toEqual([]);
  });

  it("a des exemples pour chacune des définitions de demande et de réponse", () => {
    const illustrees = new Set(contrat.exemples.map((e) => e.definition));
    expect([...illustrees].sort()).toEqual([
      "erreur",
      "fiche_demande",
      "fiche_reponse",
      "recherche_demande",
      "recherche_reponse",
    ]);
  });

  const filtres = { departements: ["38"] };

  it.each([
    ["champ en trop", "recherche_demande", { filtres, apporteur: "x" }],
    ["champ en trop dans les filtres", "recherche_demande", { filtres: { ville: "x" } }],
    ["champ en trop, fiche", "fiche_demande", { siret: "10000000900017", page: 1 }],
    ["page 0", "recherche_demande", { filtres, page: 0 }],
    ["page 26", "recherche_demande", { filtres, page: 26 }],
    ["texte de 81 caractères", "recherche_demande", { filtres: { texte: "a".repeat(81) } }],
    ["tri inconnu", "recherche_demande", { filtres, tri: "taille" }],
  ])("refuse : %s", (_, definition, valeur) => {
    expect(passe(definition, valeur)).not.toEqual([]);
  });

  it.each([
    ["page 1", { filtres, page: 1 }],
    ["page 25", { filtres, page: 25 }],
    ["texte de 80 caractères", { filtres: { texte: "a".repeat(80) } }],
  ])("accepte la borne : %s", (_, valeur) => {
    expect(passe("recherche_demande", valeur)).toEqual([]);
  });
});

describe("la garde rougit sur une copie cassée", () => {
  const def = (c: Contrat, nom: string) => c.$defs[nom] as Schema & { properties: Definitions };
  const corps = (c: Contrat, definition: string) =>
    c.exemples.find((e) => e.definition === definition)!.corps as Record<string, unknown>;

  it.each<[string, (c: Contrat) => void, RegExp]>([
    [
      "exemple hors schéma",
      (c) => void (corps(c, "fiche_reponse").siren = "12"),
      /siren : pattern/,
    ],
    ["définition supprimée", (c) => void delete c.$defs.erreur, /définition absente/],
    [
      "mot-clé inconnu",
      (c) => void (def(c, "entreprise").properties.siren!.format = "x"),
      /mot-clé inconnu : format/,
    ],
    [
      "champ de personne",
      (c) => void (def(c, "entreprise").properties.dirigeant_nom = { type: "string" }),
      /champ de personne/,
    ],
    [
      "site_web non nul",
      (c) => void (def(c, "fiche_reponse").properties.site_web!.type = "string"),
      /site_web refuse null/,
    ],
    [
      "e-mail dans une réponse",
      (c) => void (corps(c, "fiche_reponse").enseigne = "a@societe.example"),
      /e-mail dans une réponse/,
    ],
    [
      "téléphone dans une réponse",
      (c) => void (corps(c, "fiche_reponse").enseigne = "01 99 00 00 00"),
      /téléphone dans une réponse/,
    ],
    ["autre version", (c) => void (c.version = "v2"), /version/],
    ["autre chemin de base", (c) => void (c.canal.base = "/api/v2"), /chemin de base/],
  ])("%s", (_, casser, attendu) => {
    const cassee = copie();
    casser(cassee);
    expect(ecarts(cassee).join("\n")).toMatch(attendu);
  });
});
