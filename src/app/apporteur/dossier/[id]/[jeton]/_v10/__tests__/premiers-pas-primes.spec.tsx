// « Premiers pas » : dates, ajout par vente, total et conditions, pareil sur les trois écrans.
// Personnes, dates, seuils et montants INVENTÉS.
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import type { ChallengeVu } from "../challenge/lecture";
import { premiersPas, TROIS_ECRANS, SIX } from "./demo/jeux-premiers-pas";
import { vu, ecran, ligne } from "./demo/jeux-challenge";
import { INTERDITS_V10_TEXTES } from "./interdits";

const texte = (s: string) =>
  s
    .replace(/<[^>]+>/g, " ")
    .replace(/&#x27;/g, "'")
    .replace(/[\u00a0\u202f]/g, " ")
    .replace(/\s+/g, " ");
/** Sans les détails repliés : la page doit tout montrer sans déplier. */
const visible = (html: string) => html.replace(/<details[\s\S]*?<\/details>/g, " ");
// Lot D (G2) : la carte de l'Accueil est courte (une seule ligne de montant). Le détail complet se vérifie
// sur les deux autres écrans ; l'Accueil a ses essais plus bas.
const ecrans = Object.entries(TROIS_ECRANS).filter(([nom]) => nom !== "accueil");
const rendu = (rendre: (c: ChallengeVu) => React.ReactNode, c: ChallengeVu) =>
  visible(renderToStaticMarkup(<>{rendre(c)}</>));

const LIGNES = [
  "1re Journée IA : + 110 €",
  "2e Journée IA : + 110 €",
  "3e Journée IA : + 110 €",
  "4e Journée IA : + 110 €",
  "8e Journée IA : + 460 €",
  "12e Journée IA : + 800 €",
];
const TOTAL = "12 Journées IA : 1 700 € de primes en tout";
const cochees = (html: string) => html.match(/data-coche=""/g)?.length ?? 0;

describe.each(ecrans)("%s", (_nom, rendre) => {
  it("dates de la personne, ajouts, total et conditions, dans cet ordre", () => {
    const t = texte(rendu(rendre, premiersPas()));
    const attendus = [
      "Vos 100 premiers jours : du 12 mars au 20 juin 2031",
      "Des primes en plus de vos commissions. Montants hors taxes.",
      ...LIGNES,
      TOTAL,
      "La date qui compte est celle de la facture du client.",
      "Le client paie en entier, dans le délai du règlement.",
      "Le prix de la Journée est d'au moins 1 234 € HT.",
      "Après vos 100 jours, vous gardez les primes déjà gagnées.",
      "Lire le règlement",
    ];
    let place = -1;
    for (const morceau of attendus) {
      const i = t.indexOf(morceau, place + 1);
      expect(i, morceau).toBeGreaterThan(place);
      place = i;
    }
    expect(t).not.toContain("31 décembre 2031");
    expect(t).not.toContain("15 février 2032");
    expect(t).not.toMatch(/à partir de \d+ Journée/i);
    expect(t).not.toContain("ne s'additionnent pas");
  });

  it("une autre durée : rien n'est écrit en dur", () => {
    const t = texte(rendu(rendre, premiersPas({ dureeJours: 90, finLe: "2031-06-10" })));
    expect(t).toContain("Vos 90 premiers jours : du 12 mars au 10 juin 2031");
    expect(t).toContain("Après vos 90 jours, vous gardez les primes déjà gagnées.");
    expect(t).not.toMatch(/100 (premiers )?jours/);
  });

  it("trois ventes validées : trois lignes cochées et la prime en tout, niveaux toujours là", () => {
    const html = rendu(rendre, premiersPas({ atteints: 3, prime: "validee" }));
    const t = texte(html);
    expect(cochees(html)).toBe(3);
    expect(t).toContain("Prime en tout : 330 € HT");
    for (const l of [...LIGNES, TOTAL]) expect(t).toContain(l);
  });

  it("quatre niveaux : quatre lignes et leur total", () => {
    const t = texte(rendu(rendre, premiersPas({ niveaux: SIX.slice(0, 4) })));
    expect(t.match(/Journée IA : \+ /g)).toHaveLength(4);
    expect(t).toContain("4 Journées IA : 440 € de primes en tout");
  });

  it("aucun prix minimum : rien n'est dit du prix", () => {
    const t = texte(
      rendu(
        rendre,
        premiersPas({ surVue: { faits: { prixMinimumCents: null } as never, prixMinimum: true } }),
      ),
    );
    expect(t).not.toMatch(/prix/i);
  });

  it("source illisible : aucune date, « Mise à jour en cours »", () => {
    const t = texte(rendu(rendre, premiersPas({ surVu: { avancement: "indisponible" } })));
    expect(t).toContain("Mise à jour en cours");
    expect(t).not.toMatch(/premiers jours :|Votre période|du 12 mars/);
    expect(t).not.toContain("31 décembre 2031");
    const passee = texte(
      rendu(
        rendre,
        premiersPas({
          surVu: { avancement: "indisponible", moment: "fini", aujourdhui: "2032-01-10" },
        }),
      ),
    );
    expect(passee).not.toContain("31 décembre 2031");
  });

  it("suspendu : la mention, plus aucun ajout", () => {
    const t = texte(
      rendu(
        rendre,
        premiersPas({ surVue: { suspendu: true }, surVu: { suspenduLe: "2031-04-01" } }),
      ),
    );
    expect(t).toContain("Ce challenge est suspendu.");
    expect(t).not.toMatch(/Journée IA : \+|primes en tout/);
    expect(t).toContain("Lire le règlement");
  });

  it.each([
    [
      "arrêté",
      { atteints: 0, surVu: { arreteLe: "2031-04-01", moment: "fini" as const } },
      "Challenge arrêté le 1ᵉʳ avril 2031",
    ],
    ["refusé", { atteints: 0, prime: "non_retenue" }, "Prime non retenue"],
    ["corrigé", { atteints: 2, prime: "validee", surLigne: { corrigee: true } }, "Montant corrigé"],
    [
      "versement suspendu",
      { atteints: 2, prime: "validee", surLigne: { suspendue: true } },
      "Versement suspendu",
    ],
    ["en vérification", { atteints: 2, prime: "enregistree" }, "Prime en cours de vérification"],
    ["à revoir", { atteints: 0, prime: "en_verification" }, "Prime en cours de vérification"],
  ] as const)("%s : l'état est dit, jamais « prime enregistrée » trop tôt", (etat, p, dit) => {
    const t = texte(rendu(rendre, premiersPas(p as Parameters<typeof premiersPas>[0])));
    expect(t).toContain(dit);
    if (etat === "en vérification") expect(t).not.toContain("Prime enregistrée");
    for (const [nom, re] of INTERDITS_V10_TEXTES) expect(t, nom).not.toMatch(re);
  });

  it("accord demandé, puis donné : il n'est plus réclamé", () => {
    const surVue = { acceptationRequise: true };
    const demande = premiersPas({
      surVue,
      surVu: { aAccepter: true, acceptation: { demandee: true, accepteLe: null } as never },
    });
    expect(texte(rendu(rendre, demande))).toContain("Votre accord est demandé");
    const donne = premiersPas({
      surVue,
      surVu: {
        acceptation: { demandee: true, accepteLe: new Date("2031-03-20T10:00:00Z") } as never,
      },
    });
    expect(texte(rendu(rendre, donne))).not.toContain("Votre accord est demandé");
  });
});

describe("accueil : la carte courte", () => {
  const court = (p: Parameters<typeof premiersPas>[0] = {}) => {
    const html = rendu(TROIS_ECRANS.accueil, premiersPas(p));
    return { html, t: texte(html) };
  };

  it("ses dates, une ligne (le premier niveau), « Voir le challenge »", () => {
    const { t } = court();
    expect(t).toContain("Vos 100 premiers jours : du 12 mars au 20 juin 2031");
    expect(t.match(/€/g)).toHaveLength(1);
    expect(t).toContain(LIGNES[0]);
    expect(t).toContain("Voir le challenge");
  });

  it("une autre durée : rien n'est écrit en dur", () => {
    const { t } = court({ dureeJours: 90, finLe: "2031-06-10" });
    expect(t).toContain("Vos 90 premiers jours : du 12 mars au 10 juin 2031");
    expect(t).not.toMatch(/100 (premiers )?jours/);
  });

  it("trois ventes validées : la ligne passe au quatrième niveau", () => {
    const { t } = court({ atteints: 3, prime: "validee" });
    expect(t).toContain(LIGNES[3]);
    expect(t).not.toContain(LIGNES[0]);
    expect(t.match(/€/g)).toHaveLength(1);
  });

  it("source illisible : aucune date, aucune prime « en tout »", () => {
    const { t } = court({ surVu: { avancement: "indisponible" } });
    expect(t).not.toMatch(/premiers jours :|Votre période|du 12 mars|31 décembre 2031/);
    expect(t).not.toContain("Prime en tout");
  });

  it("suspendu : dit, plus aucun montant", () => {
    const { t } = court({ surVue: { suspendu: true }, surVu: { suspenduLe: "2031-04-01" } });
    expect(t).toContain("Challenge suspendu");
    expect(t).not.toContain("€");
  });

  it("arrêté ou refusé : l'état est dit, aucun montant à gagner", () => {
    const arrete = court({ atteints: 0, surVu: { arreteLe: "2031-04-01", moment: "fini" } }).t;
    expect(arrete).toContain("Challenge arrêté le 1ᵉʳ avril 2031");
    expect(arrete).not.toContain("€");
    const refuse = court({ atteints: 0, prime: "non_retenue" }).t;
    expect(refuse).toContain("Prime non retenue");
    expect(refuse).not.toContain("€");
  });

  it("jamais « prime enregistrée », jamais un mot interdit", () => {
    for (const p of [{}, { atteints: 2, prime: "enregistree" }]) {
      const { t } = court(p as Parameters<typeof premiersPas>[0]);
      expect(t).not.toContain("Prime enregistrée");
      for (const [nom, re] of INTERDITS_V10_TEXTES) expect(t, nom).not.toMatch(re);
    }
  });
});

describe("un autre challenge", () => {
  const avec = (niveaux: ReadonlyArray<readonly [number, number]>) => {
    const c = premiersPas({ niveaux, surVu: { avancement: ligne() } });
    const reste = { ...c };
    delete reste.genre;
    delete reste.dureeJours;
    return vu({ ...reste, aujourdhui: "2031-04-10" });
  };

  it.each(ecrans)("%s : niveaux 1, 3, 5 : des totaux, comme avant", (_nom, rendre) => {
    const t = texte(
      rendu(
        rendre,
        avec([
          [1, 7000],
          [3, 29000],
          [5, 61000],
        ]),
      ),
    );
    expect(t).toContain("610 € HT");
    expect(t).not.toMatch(/Journée IA : \+/);
  });

  it.each(ecrans)("%s : cinq niveaux sans trou : ajout par vente puis total", (_nom, rendre) => {
    const t = texte(
      rendu(
        rendre,
        avec([
          [1, 7000],
          [2, 15000],
          [3, 24000],
          [4, 34000],
          [5, 45000],
        ]),
      ),
    );
    expect(t).toContain("1re Journée IA : + 70 €");
    expect(t).toContain("5e Journée IA : + 110 €");
    expect(t).toContain("5 Journées IA : 450 € de primes en tout");
    expect(t).toContain("Montants hors taxes.");
    expect(t).not.toContain("ne s'additionnent pas");
    expect(t).not.toContain("premiers jours");
  });
});

describe("marches de la page", () => {
  it("la hauteur suit le rang jusqu'à dix", () => {
    const dix = Array.from({ length: 10 }, (_, i) => [i + 1, (i + 1) * 10000] as const);
    const html = renderToStaticMarkup(
      ecran({ c: premiersPas({ niveaux: dix }), affiche: null }),
    ).split("<details")[0]!;
    const px = [...html.matchAll(/min-\[1100px\]:min-h-\[(\d+)px\]/g)].map((m) => Number(m[1]));
    expect(px).toHaveLength(10);
    expect(px).toEqual([...px].sort((a, b) => a - b));
    expect(new Set(px).size).toBe(10);
  });
});
