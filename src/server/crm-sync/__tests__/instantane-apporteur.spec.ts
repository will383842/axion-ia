// V2-23 : la photo fermée d'un apporteur contresigné. Aucune donnée réelle.
import { describe, expect, it } from "vitest";

import { estSociete } from "@/features/apporteurs-reseau/signature-regles";
import { dernierJourDuContrat } from "@/features/apporteurs-reseau/resiliation";
import { STATUTS_JURIDIQUES } from "@/lib/statut-juridique";

import {
  CLES_RESEAU,
  SELECT_APPORTEUR,
  SELECT_RESILIATION,
  corpsReseau,
  empreintePhoto,
  photoApporteur,
  type LigneApporteur,
  type LigneResiliation,
  type PhotoApporteur,
} from "../instantane-apporteur";
import { jourParis } from "../instantane-dossier";

const ID = "11111111-2222-4333-8444-555555555555";
const LE = new Date("2026-12-23T12:00:00.000Z");

function ligne(x: Partial<LigneApporteur> = {}): LigneApporteur {
  return {
    id: ID,
    statut: "signe",
    signeParSocieteAt: new Date("2026-03-02T10:00:00Z"),
    resilieAt: null,
    statutJuridique: "sas",
    ...x,
  };
}

function resiliation(x: Partial<LigneResiliation> = {}): LigneResiliation {
  return {
    apporteurId: ID,
    fondement: "11.1",
    effetLe: new Date("2026-12-31T23:00:00Z"), // 1er janvier 2027, 00 h à Paris
    executeeAt: null,
    ...x,
  };
}

function photo(l: LigneApporteur, r: LigneResiliation | null = null): PhotoApporteur {
  const res = photoApporteur(l, r);
  if (!res.ok) throw new Error(res.motif);
  return res.photo;
}

function motif(l: LigneApporteur, r: LigneResiliation | null = null): string {
  const res = photoApporteur(l, r);
  if (res.ok) throw new Error("un refus était attendu");
  return res.motif;
}

describe("listes fermées", () => {
  it("le corps porte exactement les six clés", () => {
    const attendu = [
      "reference_externe",
      "type",
      "statut",
      "contrat_signe_le",
      "contrat_fin_le",
      "emis_le",
    ];
    expect([...CLES_RESEAU]).toEqual(attendu);
    expect(Object.keys(JSON.parse(corpsReseau(photo(ligne()), LE)))).toEqual(attendu);
  });

  it("les deux select ne lisent rien d'autre", () => {
    expect(SELECT_APPORTEUR).toStrictEqual({
      id: true,
      statut: true,
      signeParSocieteAt: true,
      resilieAt: true,
      statutJuridique: true,
    });
    expect(SELECT_RESILIATION).toStrictEqual({
      apporteurId: true,
      fondement: true,
      effetLe: true,
      executeeAt: true,
    });
  });

  it("une fiche piégée ne fait sortir aucune sentinelle", () => {
    const pieges = {
      prenom: "SENTINELLE_PRENOM",
      nom: "SENTINELLE_NOM",
      email: "sentinelle@exemple.invalid",
      telephone: "SENTINELLE_TEL",
      iban: "SENTINELLE_IBAN",
      siren: "SENTINELLE_SIREN",
      commission: "SENTINELLE_COMMISSION",
      reference_externe: "SENTINELLE_REF",
    };
    const l = { ...ligne({ statut: "resilie", resilieAt: LE }), ...pieges };
    const r = { ...resiliation(), motif: "SENTINELLE_MOTIF", ...pieges };
    const p = { ...photo(l, r), ...{ nom: "SENTINELLE_PHOTO" } };
    const corps = corpsReseau(p, LE);
    expect(corps).not.toMatch(/sentinelle/i);
    expect(Object.keys(JSON.parse(corps))).toEqual([...CLES_RESEAU]);
    expect(JSON.stringify(photo(l, r))).not.toMatch(/sentinelle/i);
  });
});

describe("règles", () => {
  it("un contrat signé sans résiliation", () => {
    expect(photo(ligne())).toStrictEqual({
      reference_externe: `site:apporteur:${ID}`,
      type: "societe",
      statut: "actif",
      contrat_signe_le: "2026-03-02",
      contrat_fin_le: null,
    });
    expect(photo(ligne()).reference_externe).toMatch(/^[A-Za-z0-9_:-]{8,128}$/);
  });

  it.each(STATUTS_JURIDIQUES.map((s) => s.valeur))("type de %s : même règle qu'estSociete", (s) => {
    expect(photo(ligne({ statutJuridique: s })).type).toBe(
      estSociete(s) ? "societe" : "particulier",
    );
  });

  it("micro-entrepreneur et entrepreneur individuel sont des particuliers", () => {
    for (const s of ["micro_entrepreneur", "entrepreneur_individuel"])
      expect(photo(ligne({ statutJuridique: s })).type).toBe("particulier");
  });

  it("11.1 : la veille de l'effet, comme dernierJourDuContrat", () => {
    const r = resiliation();
    const p = photo(ligne(), r);
    expect(p.statut).toBe("actif"); // préavis : fin future, encore actif
    expect(p.contrat_fin_le).toBe("2026-12-31");
    expect(p.contrat_fin_le).toBe(jourParis(dernierJourDuContrat(r.effetLe)));
  });

  it.each([
    "2026-03-28T23:00:00Z", // veille du passage à l'heure d'été
    "2026-03-29T22:00:00Z", // lendemain, minuit à Paris en été
    "2026-10-24T22:00:00Z", // passage à l'heure d'hiver
    "2026-10-25T23:00:00Z",
    "2026-12-31T23:00:00Z",
  ])("11.1, effet %s : égalité avec dernierJourDuContrat", (iso) => {
    const effetLe = new Date(iso);
    expect(photo(ligne(), resiliation({ effetLe })).contrat_fin_le).toBe(
      jourParis(dernierJourDuContrat(effetLe)),
    );
  });

  it.each(["11.2", "12.5"])("%s, effet immédiat : le jour de l'effet", (fondement) => {
    const effet = new Date("2026-06-15T09:00:00Z");
    const p = photo(
      ligne({ statut: "resilie", resilieAt: effet }),
      resiliation({ fondement, effetLe: effet, executeeAt: effet }),
    );
    expect(p).toMatchObject({ statut: "termine", contrat_fin_le: "2026-06-15" });
  });

  it("résilié en 11.1 : la veille de resilieAt (et non d'effetLe)", () => {
    const p = photo(
      ligne({ statut: "resilie", resilieAt: new Date("2026-09-30T22:00:00Z") }),
      resiliation({ executeeAt: LE }),
    );
    expect(p).toMatchObject({ statut: "termine", contrat_fin_le: "2026-09-30" });
  });

  it("résilié sans ligne de résiliation : le jour de resilieAt", () => {
    const p = photo(ligne({ statut: "resilie", resilieAt: new Date("2026-09-30T22:30:00Z") }));
    expect(p.contrat_fin_le).toBe("2026-10-01");
  });

  it("effet atteint mais statut encore signe : reste actif", () => {
    const p = photo(ligne(), resiliation({ effetLe: new Date("2026-05-31T22:00:00Z") }));
    expect(p).toMatchObject({ statut: "actif", contrat_fin_le: "2026-05-31" });
  });

  it("signe avec une résiliation déjà exécutée : pas de fin, la clé reste", () => {
    const p = photo(ligne(), resiliation({ executeeAt: LE }));
    expect(p.contrat_fin_le).toBeNull();
    expect(corpsReseau(p, LE)).toContain('"contrat_fin_le":null');
  });

  it.each([
    ["2026-07-01T23:30:00Z", "2026-07-02"], // été
    ["2026-01-15T23:30:00Z", "2026-01-16"], // hiver
    ["2026-01-15T22:30:00Z", "2026-01-15"],
    ["2026-12-31T23:30:00Z", "2027-01-01"],
    ["2026-12-31T12:00:00Z", "2026-12-31"],
  ])("signature %s : jour de Paris %s", (iso, jour) => {
    expect(photo(ligne({ signeParSocieteAt: new Date(iso) })).contrat_signe_le).toBe(jour);
  });

  it("emis_le est en ISO 8601", () => {
    expect(JSON.parse(corpsReseau(photo(ligne()), LE)).emis_le).toBe("2026-12-23T12:00:00.000Z");
  });
});

describe("refus, jamais devinés", () => {
  const cas: Array<[string, string, LigneApporteur, LigneResiliation | null]> = [
    ["pas contresigné", "pas_contresigne", ligne({ signeParSocieteAt: null }), null],
    ["forme absente", "forme_juridique_absente", ligne({ statutJuridique: null }), null],
    ["forme inconnue", "forme_juridique_inconnue", ligne({ statutJuridique: "SENTINELLE" }), null],
    ["résilié sans date", "resilie_sans_date", ligne({ statut: "resilie" }), null],
    [
      "fin avant signature",
      "fin_avant_signature",
      ligne({ statut: "resilie", resilieAt: new Date("2026-01-01T12:00:00Z") }),
      null,
    ],
    ["autre statut", "statut_incoherent", ligne({ statut: "a_verifier" }), null],
    ["identifiant non conforme", "reference_invalide", ligne({ id: "a b.c" }), null],
    [
      "résiliation d'un autre",
      "resiliation_d_un_autre",
      ligne(),
      resiliation({ apporteurId: "99999999-2222-4333-8444-555555555555" }),
    ],
    ["date illisible", "date_illisible", ligne({ signeParSocieteAt: new Date("x") }), null],
    ["effet illisible", "date_illisible", ligne(), resiliation({ effetLe: new Date("x") })],
  ];

  it.each(cas)("%s", (_nom, attendu, l, r) => {
    expect(motif(l, r)).toBe(attendu);
    expect(motif(l, r)).toMatch(/^[a-z_]+$/); // aucun motif ne porte une donnée
  });
});

describe("empreinte", () => {
  const base = photo(ligne());

  it("ne dépend pas d'emis_le", () => {
    const avec = { ...base, emis_le: "2000-01-01T00:00:00.000Z" };
    expect(empreintePhoto(avec)).toBe(empreintePhoto(base));
    expect(empreintePhoto(base)).toMatch(/^[0-9a-f]{64}$/);
  });

  it("ne dépend pas de l'ordre des clés de l'objet reçu", () => {
    const inverse = Object.fromEntries(Object.entries(base).reverse()) as unknown as PhotoApporteur;
    expect(empreintePhoto(inverse)).toBe(empreintePhoto(base));
  });

  it.each([
    ["reference_externe", "site:apporteur:autre-id"],
    ["type", "particulier"],
    ["statut", "termine"],
    ["contrat_signe_le", "2026-03-03"],
    ["contrat_fin_le", "2026-12-31"],
  ])("change avec %s", (cle, valeur) => {
    expect(empreintePhoto({ ...base, [cle]: valeur })).not.toBe(empreintePhoto(base));
  });
});
