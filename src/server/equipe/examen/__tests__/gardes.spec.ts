import { describe, expect, it } from "vitest";
import { TEAM_CONSENT_VERSIONS } from "@/lib/equipe/donnees";
import {
  CODES_GARDE,
  avertissementsMots,
  codesDeTextes,
  contientEmailOuTelephone,
  gardesLegales,
  type CodeGarde,
  type EtatGardes,
} from "../gardes";
import { CODES_RAISONS, phraseDeRaison } from "../libelles";

const D = new Date("2026-12-01T10:00:00Z");
const APRES = new Date("2026-12-02T10:00:00Z");

function propre(sur: Partial<EtatGardes> = {}): EtatGardes {
  return {
    status: "a_valider",
    apporteurReseauId: "11111111-1111-4111-8111-111111111111",
    publicationConsentVersion: TEAM_CONSENT_VERSIONS.publication.apporteurV2.version,
    publicationConsentAt: D,
    withdrawnAt: null,
    erasureRequestedAt: null,
    photoKind: "reelle",
    photoConsentAt: D,
    photoValideeAt: D,
    refusActif: false,
    textesPersonne: ["J'accompagne les artisans du bâtiment à Lyon depuis deux ans."],
    textesPage: ["Camille, collaboratrice Axion-IA.com à Lyon"],
    villePropre: "Lyon",
    ...sur,
  };
}

/** Un état qui déclenche CE code (et lui seul en général). */
const DECLENCHEURS: Record<CodeGarde, Partial<EtatGardes>> = {
  accord_publication: { publicationConsentVersion: "team-publication-apporteur-v1" },
  apercu_en_cours: { status: "en_apercu" },
  consentement_image: { photoConsentAt: null },
  photo_a_valider: { photoValideeAt: null },
  refus_page: { refusActif: true },
  retrait_effacement: { erasureRequestedAt: D },
  siren: { textesPersonne: ["Mon entreprise : SIRET 123 456 789 00012."] },
  coordonnee: { textesPersonne: ["Écrivez-moi : camille@example.test"] },
  lien_reseau: { textesPersonne: ["Retrouvez-moi sur LinkedIn"] },
  mot_interdit: { textesPage: ["Camille travaille ici depuis 2023"] },
  mention_ia: { textesPage: ["Texte généré par IA"] },
  prix: { textesPersonne: ["Une journée à 1 490 € HT."] },
};

describe("étage 0 · les interdits", () => {
  it("la liste des codes est celle des phrases de Will, sans trou", () => {
    expect(Object.keys(DECLENCHEURS).sort()).toEqual([...CODES_GARDE].sort());
    for (const c of CODES_GARDE) expect(CODES_RAISONS).toContain(c);
  });

  it("une page propre passe", () => {
    expect(gardesLegales(propre())).toEqual({ ok: true });
  });

  for (const code of CODES_GARDE) {
    it(`${code} : un cas qui le déclenche, un cas propre`, () => {
      const r = gardesLegales(propre(DECLENCHEURS[code]));
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.codes).toContain(code);
      const autre = gardesLegales(propre());
      expect(autre.ok).toBe(true);
    });
  }

  it("consentement_image : photo réelle sans consentement daté", () => {
    const r = gardesLegales(propre({ photoConsentAt: null, apporteurReseauId: null }));
    expect(r).toEqual({ ok: false, codes: ["consentement_image"] });
  });

  it("photo_a_valider : consentement donné, photo pas encore validée ⇒ pas « consentement à l'image »", () => {
    const r = gardesLegales(propre({ photoValideeAt: null }));
    expect(r).toEqual({ ok: false, codes: ["photo_a_valider"] });
  });

  it("les deux cas ensemble donnent les deux codes", () => {
    const r = gardesLegales(propre({ photoValideeAt: null, photoConsentAt: null }));
    expect(r).toEqual({ ok: false, codes: ["consentement_image", "photo_a_valider"] });
  });

  it("retrait_effacement : fiche retirée dont l'accord n'est pas plus récent que le retrait", () => {
    expect(gardesLegales(propre({ withdrawnAt: APRES }))).toEqual({
      ok: false,
      codes: ["retrait_effacement"],
    });
    expect(gardesLegales(propre({ withdrawnAt: new Date("2026-11-01T00:00:00Z") }))).toEqual({
      ok: true,
    });
  });

  it("2 · « SIRET 123 456 789 00012 » et « 12345678200010 » ⇒ siren ; « 2024 » ⇒ rien", () => {
    for (const t of ["SIRET 123 456 789 00012", "12345678200010", "123 456 782", "RCS 1234"]) {
      const r = gardesLegales(propre({ textesPage: [t] }));
      expect(r).toEqual({ ok: false, codes: ["siren"] });
    }
    for (const t of ["En 2024, j'ai changé de métier.", "Appelez le 06 12 34 56 78"]) {
      expect(gardesLegales(propre({ textesPage: [t] }))).not.toEqual(
        expect.objectContaining({ codes: expect.arrayContaining(["siren"]) }),
      );
    }
    expect(gardesLegales(propre({ textesPage: ["En 2024, j'ai changé de métier."] }))).toEqual({
      ok: true,
    });
  });

  it("coordonnée : un téléphone, un lien ou un réseau social dans les textes de la personne", () => {
    for (const [t, code] of [
      ["06 12 34 56 78", "coordonnee"],
      ["https://exemple.test/moi", "lien_reseau"],
      ["Retrouvez-moi sur LinkedIn", "lien_reseau"],
    ] as const) {
      const r = gardesLegales(propre({ textesPersonne: [t] }));
      expect(r).toEqual({ ok: false, codes: [code] });
    }
  });

  it("mot interdit : seuls les interdits durs bloquent (depuis 2023, générée par IA)", () => {
    for (const t of ["Je travaille ici depuis 2023", "Page générée par IA"]) {
      const r = gardesLegales(propre({ textesPersonne: [t], villePropre: "Lyon" }));
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.codes).toContain("mot_interdit");
    }
  });

  it("le vocabulaire d'organisation ne bloque plus, mais est nommé en avertissement", () => {
    const t = [
      "Commercial en recrutement sur le territoire, indépendante, freelance, apporteur d'affaires",
    ];
    expect(gardesLegales(propre({ textesPersonne: t, textesPage: t }))).toEqual({ ok: true });
    expect(avertissementsMots([], t, null)).toEqual(
      expect.arrayContaining([
        "« commercial »",
        "« recrutement »",
        "« territoire »",
        "« indépendant »",
        "« apporteur d'affaires »",
      ]),
    );
  });

  it("Grenoble (siège) ne bloque sur aucune fiche", () => {
    const t = ["Je connais bien Grenoble."];
    for (const villePropre of ["Lyon", "Grenoble", null]) {
      expect(gardesLegales(propre({ textesPersonne: t, textesPage: t, villePropre }))).toEqual({
        ok: true,
      });
    }
  });

  it("les codes sont rendus dans l'ordre de la liste fermée", () => {
    const r = gardesLegales(
      propre({ ...DECLENCHEURS.prix, ...DECLENCHEURS.refus_page, ...DECLENCHEURS.apercu_en_cours }),
    );
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.codes).toEqual(CODES_GARDE.filter((c) => r.codes.includes(c)));
      expect(r.codes).toEqual(["apercu_en_cours", "refus_page", "prix"]);
    }
  });
});

describe("codesDeTextes (reprise, section par section)", () => {
  it("rend les codes qui ne dépendent que des textes", async () => {
    const { codesDeTextes } = await import("../gardes");
    expect(codesDeTextes(["Appelez le 06 12 34 56 78"], [], null)).toEqual(["coordonnee"]);
    expect(codesDeTextes(["Une phrase propre."], [], null)).toEqual([]);
    expect(codesDeTextes([], ["SIREN 123456789"], null)).toEqual(["siren"]);
  });
});

describe("contrôle renforcé des coordonnées et des numéros (données fictives)", () => {
  it.each([
    ["espaces doubles", "06  12  34  56  78"],
    ["tirets longs", "06\u201312\u201334\u201356\u201378"],
    ["espaces fines", "06\u202f12\u202f34\u202f56\u202f78"],
    ["chiffres pleine chasse", "\uff10\uff16 12 34 56 78"],
    ["indicatif avec (0)", "+33 (0)6 12 34 56 78"],
    ["indicatif 0033", "0033 6 12 34 56 78"],
    ["barres obliques", "06/12/34/56/78"],
    ["collé après wa.me", "wa.me/33612345678"],
    ["[at]", "camille [at] exemple.fr"],
    ["(at)", "camille(at)exemple.fr"],
    ["arobase", "camille arobase exemple.fr"],
    ["espaces autour de @", "camille @ exemple.fr"],
    ["@ pleine chasse", "camille\uff20exemple.fr"],
  ])("%s : trouvé", (_nom, texte) => {
    expect(contientEmailOuTelephone([texte])).toBe(true);
  });

  it.each([
    "Depuis 38000 2019",
    "Un pays de 100 000 000 d'habitants",
    "Un budget de 1 000 000 000",
    "Une journée à 1 490 € HT",
    "Le 01/12/2026 puis le 15/12/2026",
    "Du 01/12/2026 - 15/12/2026",
    "De 2015 - 2018",
    "De 2015 à 2018, puis 2019 2020 2021",
    "Suivez-moi @ Lyon. Merci",
  ])("« %s » : ni coordonnée ni numéro d'entreprise", (texte) => {
    expect(contientEmailOuTelephone([texte])).toBe(false);
    expect(codesDeTextes([], [texte], null)).not.toContain("siren");
  });

  it.each([
    ["9 chiffres collés, clé valide", "Numéro 123456782", true],
    ["groupés 3-3-3, clé valide", "Numéro 123 456 782", true],
    ["14 chiffres, clé valide", "Numéro 123 456 782 00010", true],
    ["après une année", "En 2019 123456782", true],
    ["clé fausse", "Numéro 123 456 789", false],
    ["dans une adresse web", "https://exemple.test/profil-123456782", false],
  ])("SIREN, %s", (_nom, texte, attendu) => {
    expect(codesDeTextes([], [texte], null).includes("siren")).toBe(attendu);
  });
});

describe("reprise 2 : écritures qui passaient encore (données fictives)", () => {
  it.each([
    "+262 692 12 34 56",
    "+32 475 12 34 56",
    "+41 79 123 45 67",
    "33 6 12 34 56 78",
    "(06) 12 34 56 78",
    "06 · 12 · 34 · 56 · 78",
    "06 • 12 • 34 • 56 • 78",
    "06_12_34_56_78",
    "jean [at] gmail [dot] com",
    "jean (at) gmail (point) com",
    "jean at gmail.com",
    "jean@gmail . com",
  ])("« %s » : coordonnée", (texte) => {
    expect(contientEmailOuTelephone([texte])).toBe(true);
    expect(codesDeTextes([texte], [], null)).toContain("coordonnee");
  });

  it.each(["FR40732829320", "FR40 732 829 320", "732/829/320"])(
    "« %s » : numéro d'entreprise",
    (texte) => {
      expect(codesDeTextes([], [texte], null)).toContain("siren");
    },
  );

  it.each([
    "09/2015 - 2019",
    "05.2016 - 2020",
    "07.08.2019-10.09.2020",
    "+150 000 000 € de ventes",
    "+12 000 000 euros",
    "2015 - 2019",
    "01/02/2020",
    "1 200 000 clients",
    "24h/24 7j/7",
    "de 2 000 à 15 000 €",
    "sept. 2015 – 2019",
    "Bac +5 2015 - 2019",
    "Développeur at Booking.com",
    "Suivez-moi @ Lyon. Pro du bâtiment",
  ])("« %s » : ni coordonnée ni numéro d'entreprise", (texte) => {
    expect(contientEmailOuTelephone([texte])).toBe(false);
    expect(codesDeTextes([], [texte], null)).not.toContain("siren");
  });

  it.each(["a", "1", "+", "(0", "a.", "1.", "a@", "0.", "+1", "06/2015-"])(
    "20 000 caractères sans espace (« %s » répété) : rapide",
    (motif) => {
      const texte = motif.repeat(Math.ceil(20_000 / motif.length));
      const debut = performance.now();
      codesDeTextes([texte], [texte], null);
      expect(performance.now() - debut).toBeLessThan(1000);
    },
  );

  it("un lien ou un réseau seul est un conseil, pas une coordonnée", () => {
    for (const t of ["https://exemple.test/moi", "Retrouvez-moi sur LinkedIn"]) {
      expect(codesDeTextes([t], [], null)).toEqual(["lien_reseau"]);
    }
  });
});

describe("AU27 A5 : écritures qui ne sont pas des téléphones (données fictives)", () => {
  it.each([
    "+10 000 - 15 000 clients",
    "+2 500 000 - 3 000 000 €",
    "+12 345 678 visites",
    "01-2020 - 2023",
    "08.30-12.30 / 14.00",
    "Ouvert 08.30-12.30 / 14.00-18.00",
    "08.30-12.30 14.00-18.00",
    "9h00-12h00",
    "9.00 12.00 / 14.00 18.00",
    "9.00 12.30 13.45 18.15",
    "ouvert 08.00-12.00 (35 h)",
    "08.30-12.30 / 8.30-12.00",
    "08.30-12.30 14 h 30",
    "08.30-12.30 67 places",
  ])("« %s » : rien", (texte) => {
    expect(contientEmailOuTelephone([texte])).toBe(false);
    expect(codesDeTextes([], [texte], null)).not.toContain("siren");
  });

  it.each([
    "06 - 12 - 34 - 56 - 78",
    "06.12-23.45.67",
    "06.12-23.45 67",
    "06.12-23.45/67",
    "06.12-23.45 - 67",
    "06.12-23.45 67.",
    "06.12-23.45 6 7",
    "06.12-23.45 (6)7",
    "0033 6 12 34 56 78",
    "00 33 6 12 34 56 78",
    "+33 612 345 678 clients bienvenus",
    "01-20-20-20-23",
  ])("« %s » : reste un téléphone", (texte) => {
    expect(contientEmailOuTelephone([texte])).toBe(true);
  });
});

describe("AU27 A6 : écritures désormais bloquées (données fictives)", () => {
  it.each([
    "jean.dupont arobase gmail point com",
    "0041 79 123 45 67",
    "(0)6 12 34 56 78",
    "mailto:jean%40gmail.com",
  ])("« %s » : coordonnée", (texte) => {
    expect(contientEmailOuTelephone([texte])).toBe(true);
  });

  it("14 chiffres groupés 3-3-3-3-2 sans le mot SIRET : numéro d'entreprise si la clé est juste", () => {
    expect(codesDeTextes([], ["732 829 320 000 74"], null)).toContain("siren");
    expect(codesDeTextes([], ["732 829 320 000 75"], null)).not.toContain("siren");
  });

  it.each(["00 41 ", "(0) ", "08.30-", "01-2020 - ", "000 - ", "@a point ", "%40", "123 456 "])(
    "20 000 caractères (« %s » répété) : rapide",
    (motif) => {
      const texte = motif.repeat(Math.ceil(20_000 / motif.length));
      const debut = performance.now();
      codesDeTextes([texte], [texte], null);
      expect(performance.now() - debut).toBeLessThan(1000);
    },
  );
});

describe("AU27 A7 : la phrase du code « coordonnee » vaut pour un ancien et un nouvel examen", () => {
  it("cite l'e-mail, le téléphone et le lien ou réseau des anciens examens", () => {
    const phrase = phraseDeRaison("coordonnee")!;
    expect(phrase).toContain("e-mail ou téléphone");
    expect(phrase).toContain("ancien examen");
    expect(phrase).toContain("un lien, LinkedIn, Instagram ou Facebook");
  });
});
