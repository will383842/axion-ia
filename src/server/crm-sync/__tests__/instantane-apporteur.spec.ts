// V2-23 : la photo fermée d'un apporteur contresigné. Aucune donnée réelle.
import { readFileSync, statSync } from "node:fs";
import path from "node:path";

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
  jourParis as jourParisCopie,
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

function photo(
  l: LigneApporteur,
  r: LigneResiliation | null = null,
  ecarte = false,
): PhotoApporteur {
  const res = photoApporteur(l, r, ecarte);
  if (!res.ok) throw new Error(res.motif);
  return res.photo;
}

function motif(l: LigneApporteur, r: LigneResiliation | null = null): string {
  const res = photoApporteur(l, r, false);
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

  it("sans résiliation : pas de fin, la clé reste", () => {
    const p = photo(ligne());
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

  it.each([
    "2026-07-14T21:59:59.999Z", // été : juste avant minuit à Paris
    "2026-07-14T22:00:00.000Z", // été : minuit
    "2026-01-14T22:59:59.999Z", // hiver : juste avant minuit
    "2026-01-14T23:00:00.000Z", // hiver : minuit
    "2026-03-28T22:59:59.999Z", // nuit du passage à l'heure d'été (29 mars)
    "2026-03-28T23:00:00.000Z",
    "2026-03-29T00:59:59.999Z", // 01:59:59 à Paris
    "2026-03-29T01:00:00.000Z", // 03:00 à Paris
    "2026-03-29T21:59:59.999Z",
    "2026-03-29T22:00:00.000Z",
    "2026-10-24T21:59:59.999Z", // nuit du passage à l'heure d'hiver (25 octobre)
    "2026-10-24T22:00:00.000Z",
    "2026-10-25T00:59:59.999Z", // 02:59:59 en heure d'été
    "2026-10-25T01:00:00.000Z", // 02:00 en heure d'hiver
    "2026-10-25T22:59:59.999Z",
    "2026-10-25T23:00:00.000Z",
    "2026-12-31T22:59:59.999Z",
    "2026-12-31T23:00:00.000Z",
  ])("jourParis, copie égale à l'original : %s", (iso) => {
    const d = new Date(iso);
    expect(jourParisCopie(d)).toBe(jourParis(d));
    expect(jourParisCopie(d)).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it("jourParis : date illisible, null ici et undefined à l'original", () => {
    expect(jourParisCopie(new Date("x"))).toBeNull();
    expect(jourParis(new Date("x"))).toBeUndefined();
  });

  describe("signe avec resilieAt rempli", () => {
    const resilieAt = new Date("2026-09-30T22:00:00Z");

    it("sans aucune résiliation : refus", () => {
      expect(motif(ligne({ resilieAt }))).toBe("statut_incoherent");
    });

    it("avec une résiliation en cours : pas de refus", () => {
      expect(photo(ligne({ resilieAt }), resiliation({ executeeAt: null })).statut).toBe("actif");
    });

    it("avec une résiliation exécutée : refus", () => {
      expect(motif(ligne({ resilieAt }), resiliation({ executeeAt: LE }))).toBe(
        "statut_incoherent",
      );
    });

    it("résiliation exécutée sans resilieAt : refusé aussi", () => {
      expect(motif(ligne(), resiliation({ executeeAt: LE }))).toBe("statut_incoherent");
    });

    it("sans resilieAt ni résiliation : actif", () => {
      expect(photo(ligne()).statut).toBe("actif");
    });
  });

  it("emis_le est en ISO 8601", () => {
    expect(JSON.parse(corpsReseau(photo(ligne()), LE)).emis_le).toBe("2026-12-23T12:00:00.000Z");
  });
});

describe("demande d'effacement", () => {
  it("contrat en cours : « suspendu », mêmes six clés, autre empreinte", () => {
    const p = photo(ligne(), null, true);
    expect(p).toStrictEqual({ ...photo(ligne()), statut: "suspendu" });
    expect(Object.keys(JSON.parse(corpsReseau(p, LE)))).toEqual([...CLES_RESEAU]);
    expect(empreintePhoto(p)).not.toBe(empreintePhoto(photo(ligne())));
  });

  it("résilié : « termine », la demande ne change rien", () => {
    const l = ligne({ statut: "resilie", resilieAt: LE });
    expect(photo(l, null, true)).toStrictEqual(photo(l));
    expect(photo(l, null, true).statut).toBe("termine");
  });

  it("ne rattrape aucun refus", () => {
    const res = photoApporteur(ligne({ signeParSocieteAt: null }), null, true);
    expect(res).toStrictEqual({ ok: false, motif: "pas_contresigne" });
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

// Le worker tourne hors de Next : `server-only` n'y résout pas. On suit les imports
// comme la garde `tests/unit/ci/aucun-module-du-worker-nimporte-server-only` (les
// imports de type compris : elle les suit aussi).
describe("importable par le worker", () => {
  const SRC = path.join(process.cwd(), "src");

  function resoudre(spec: string, depuis: string): string | null {
    let base: string;
    if (spec.startsWith("@/")) base = path.join(SRC, spec.slice(2));
    else if (spec.startsWith(".")) base = path.resolve(path.dirname(depuis), spec);
    else return null;
    const candidats = [".ts", ".tsx", "/index.ts", "/index.tsx"].map((s) => `${base}${s}`);
    return candidats.find((c) => statSync(c, { throwIfNoEntry: false })?.isFile()) ?? null;
  }

  it("aucun module atteint n'importe server-only", () => {
    const file = [path.join(SRC, "server/crm-sync/instantane-apporteur.ts")];
    const vus = new Set<string>();
    const fautifs: string[] = [];
    while (file.length > 0) {
      const f = file.pop()!;
      if (vus.has(f)) continue;
      vus.add(f);
      const source = readFileSync(f, "utf8");
      if (/^\s*import\s+["']server-only["']/m.test(source)) fautifs.push(path.relative(SRC, f));
      const motifs = /(?:\bfrom\s+|\bimport\s+|\bimport\s*\(\s*)["']([^"']+)["']/g;
      for (const [, spec] of source.matchAll(motifs)) {
        const cible = resoudre(spec!, f);
        if (cible) file.push(cible);
      }
    }
    // Témoin : la marche suit bien l'alias `@/`.
    expect([...vus]).toContain(path.join(SRC, "lib/statut-juridique.ts"));
    expect(fautifs).toEqual([]);
  });
});
