// Écran « Challenge » du nouvel espace (lot 2-H4c, style B). Données et montants INVENTÉS.
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { DECEMBRE, ecran, GAGNE, ligne, marche, vu } from "./demo/jeux-challenge";
import { INTERDITS_V10_TEXTES } from "./interdits";

const GARDE = readFileSync(join(__dirname, "../../l-espace-ne-compare-jamais.spec.ts"), "utf8");
const [, SOURCE] = /INTERDITS_ESPACE =\s*\/(.*)\/i;/.exec(GARDE) ?? [];
const INTERDITS_ESPACE = new RegExp(SOURCE!, "i");

const html = (p?: Parameters<typeof ecran>[0]) => renderToStaticMarkup(ecran(p));
const texte = (s: string) =>
  s
    .replace(/<[^>]+>/g, " ")
    .replace(/&#x27;/g, "'")
    .replace(/[\u00a0\u202f]/g, " ")
    .replace(/\s+/g, " ");
/** La tête seule : ce qui précède les détails repliés. */
const tete = (s: string) => texte(s.split("<details")[0]!);
const geants = (s: string) => s.match(/data-taille="geant"/g)?.length ?? 0;

const primee = (etat: string, plus = {}) =>
  vu({ avancement: ligne({ prime: { etat } as never, ...plus }) });

const ETATS = {
  regle: {},
  premierJour: { c: vu() },
  gagne: { c: GAGNE, affiche: null },
  verification: { c: primee("en_verification") },
  refusee: { c: primee("non_retenue") },
  suspendu: { affiche: { ...DECEMBRE, suspendu: true as const } },
  arrete: { c: vu({ arreteLe: "2026-12-15", moment: "fini" }), affiche: null },
  termine: { c: vu({ moment: "fini", replie: true }), affiche: null },
  aAccepter: { c: vu({ aAccepter: true }), aAccepter: [{ id: "c-dec", titre: "Décembre" }] },
  panne: { affiche: null, indisponible: true },
  aucun: { affiche: null },
};

describe("Challenge, style B", () => {
  it.each(Object.entries(ETATS))("%s : aucun mot interdit, un seul grand montant", (_n, p) => {
    const h = html(p);
    expect(texte(h)).not.toMatch(INTERDITS_ESPACE);
    for (const [nom, re] of INTERDITS_V10_TEXTES) expect(texte(h), nom).not.toMatch(re);
    expect(geants(h)).toBeLessThanOrEqual(1);
    expect(h).not.toContain("Premiers pas");
  });

  it("règle publiée : le montant, ses conditions, les dates, le règlement et l'affiche", () => {
    const h = html();
    expect(tete(h)).toContain("1 234 €");
    expect(tete(h)).toContain("pour au moins 10 Journées IA");
    expect(tete(h)).toContain("au plus tard 31 mars 2027");
    expect(tete(h)).toContain("au plus tard 30 jours");
    expect(h).toContain("/challenge/reglement/c-dec");
    expect(h).toContain("/challenge/affiche/c-dec/pdf");
    expect(h.match(/data-cases/g)).toHaveLength(1);
  });

  it("prime enregistrée : le total enregistré et sa date, comme sur la carte", () => {
    const h = html(ETATS.gagne);
    expect(tete(h)).toContain("Prime enregistrée");
    expect(tete(h)).toContain("au plus tard 11 février 2027");
    expect(h).toContain('data-detail=""');
    expect(texte(h)).toContain("À verser au plus tard le 11 février 2027");
    expect(h).not.toContain("data-pour");
  });

  it("date de versement passée, ou lot : aucune date promise", () => {
    const passee = html({ c: { ...GAGNE, aujourdhui: "2027-03-01" }, affiche: null });
    expect(tete(passee)).not.toContain("Prime à verser");
    const lot = html({
      c: { ...GAGNE, recompenses: [{ libelle: "Un séjour", remiseLe: null }] as never },
      affiche: null,
    });
    expect(tete(lot)).not.toContain("Prime à verser");
    expect(tete(lot)).toContain("Récompense enregistrée : Un séjour");
  });

  it.each(["verification", "refusee", "suspendu", "arrete"] as const)(
    "%s : aucune prime publiée en grand, le règlement reste joignable",
    (etat) => {
      const h = html(ETATS[etat]);
      expect(h).not.toContain("data-montant");
      expect(h).toContain("/challenge/reglement/c-dec");
    },
  );

  it("suspendu : ni affiche ni détail de la règle", () => {
    const h = html(ETATS.suspendu);
    expect(h).not.toContain("/challenge/affiche/");
    expect(h).not.toContain("data-marche=");
  });

  it("Premiers pas : la période de la personne, jamais un montant en tête", () => {
    const c = vu({
      genre: "premiers_pas",
      avancement: ligne({
        periode: { debutLe: "2027-01-04", finLe: "2027-04-03", libelle: null, close: false },
      }),
    });
    const h = html({ c, affiche: null });
    expect(h).not.toContain("data-montant");
    expect(h).not.toContain('data-marche=""');
    expect(tete(h)).toContain("3 avril 2027");
    expect(h).not.toContain("/challenge/affiche/");
  });
});

const JANVIER = {
  ...DECEMBRE,
  id: "c-niveaux",
  titre: "Challenge à niveaux",
  seuil: 2,
  primeHtCents: 11100,
  niveaux: [
    { seuil: 2, montantHtCents: 11100 },
    { seuil: 6, montantHtCents: 44400 },
    { seuil: 10, montantHtCents: 99900 },
  ],
};
const PALIERS = JANVIER.niveaux.map((n, i) => ({ marche: i + 1, ...n }));
const aNiveaux = (p: object, l: Parameters<typeof ligne>[0]) =>
  vu({ vue: JANVIER, paliers: PALIERS, moment: "fini", ...p, avancement: ligne(l) });
const VALIDEE = { etat: "validee" } as never;

describe("dates de versement : celles du niveau atteint, comme sur la carte", () => {
  it("virement fait : « Prime versée » et son jour", () => {
    const c = vu({
      moment: "fini",
      avancement: ligne({
        totalEnregistreHtCents: 123400,
        prime: { etat: "versee" } as never,
        marches: [marche(1, 10, 123400, { etat: "atteinte", verseeLe: "2027-02-05" })],
      }),
    });
    expect(tete(html({ c, affiche: null }))).toContain("Prime versée versée le 5 février 2027");
  });

  it("un niveau déjà viré : le total n'est pas annoncé comme entièrement à verser", () => {
    const c = aNiveaux(
      { aujourdhui: "2027-01-20" },
      {
        totalEnregistreHtCents: 44400,
        prime: VALIDEE,
        marches: [
          marche(1, 2, 11100, { etat: "atteinte", verseeLe: "2027-01-10" }),
          marche(2, 6, 44400, { etat: "atteinte", verseeAuPlusTard: "2027-04-10" }),
        ],
      },
    );
    const t = tete(html({ c, affiche: null }));
    expect(t).toContain("444 € HT en tout, dont une partie déjà versée");
    expect(t).toContain("Le reste à verser au plus tard 10 avril 2027");
    expect(t).not.toContain("Prime à verser");
  });

  it("montant corrigé : la date de la prime, jamais celle du niveau", () => {
    const marches = [marche(1, 10, 123400, { etat: "atteinte", verseeAuPlusTard: "2027-02-11" })];
    const c = (versement?: { verseeLe: null; verseeAuPlusTard: string }) =>
      vu({
        moment: "fini",
        avancement: ligne({
          totalEnregistreHtCents: 5000,
          prime: VALIDEE,
          corrigee: true,
          marches,
          ...(versement ? { versement } : {}),
        }),
      });
    const avec = html({ c: c({ verseeLe: null, verseeAuPlusTard: "2027-03-12" }), affiche: null });
    expect(tete(avec)).toContain("au plus tard 12 mars 2027");
    expect(tete(html({ c: c(), affiche: null }))).not.toContain("Prime à verser");
  });
});

describe("niveaux, règlements passés, pannes", () => {
  const niveaux = (s: string) => [...s.matchAll(/data-niveau="(\w+)"/g)].map((x) => x[1]);

  it("pendant le challenge : chaque niveau et son total, aucun atteint", () => {
    const h = html({ affiche: JANVIER });
    expect(niveaux(h)).toEqual(["neutre", "neutre", "neutre"]);
    expect(tete(h)).toContain("2 Journées IA 111 € HT");
    expect(tete(h)).toContain("10 Journées IA 999 € HT");
    expect(tete(h)).toContain("les niveaux ne s'additionnent pas");
    expect(tete(h)).not.toContain("Les niveaux :");
  });

  it("prime enregistrée : les niveaux atteints le disent aussi sans la couleur", () => {
    const l = {
      totalEnregistreHtCents: 44400,
      prime: VALIDEE,
      marches: [
        marche(1, 2, 11100, { etat: "atteinte" }),
        marche(2, 6, 44400, { etat: "atteinte", verseeAuPlusTard: "2027-04-10" }),
        marche(3, 10, 99900),
      ],
    };
    const h = html({ c: aNiveaux({}, l), affiche: null });
    expect(niveaux(h)).toEqual(["atteint", "atteint", "neutre"]);
    expect(tete(h)).toContain("Niveau atteint : 6 Journées IA 444 € HT");
    // Étapes passées, arrêté : jamais le niveau suivant.
    const etapes = aNiveaux({ genre: "carte_annee" }, { ...l, typeLigne: "etapes_passees" });
    expect(niveaux(html({ c: etapes, affiche: null }))).toEqual(["atteint", "atteint"]);
    const arrete = html({ c: aNiveaux({ arreteLe: "2026-12-15" }, l), affiche: null });
    expect(niveaux(arrete)).toEqual(["atteint", "atteint"]);
    expect(tete(arrete)).toContain("Challenge arrêté le 15 décembre 2026");
  });

  it("refusé, suspendu ou terminé sans prime : aucun niveau en tête", () => {
    const refus = aNiveaux({}, { prime: { etat: "non_retenue" } as never });
    expect(niveaux(html({ c: refus, affiche: null }))).toEqual([]);
    expect(niveaux(html({ c: aNiveaux({}, {}), affiche: null }))).toEqual([]);
    expect(niveaux(html({ affiche: { ...JANVIER, suspendu: true as const } }))).toEqual([]);
  });

  it.each(Object.entries(ETATS))("%s : les règlements passés restent joignables", (_n, p) => {
    expect(html(p)).toMatch(/href="[^"]*\/challenge\/reglements"/);
  });

  it("suivi en panne : dit, avec « Réessayer », jamais « Aucun challenge »", () => {
    const h = html({ affiche: null, suiviEnPanne: true });
    expect(texte(h)).toContain("Vos primes ne s'affichent pas pour le moment.");
    expect(h).toContain('role="alert"');
    expect(texte(h)).not.toContain("Aucun challenge");
    expect(html()).not.toContain("data-suivi-en-panne");
  });
});

describe("page Challenge : branchement", () => {
  it("le nouvel écran n'est rendu que derrière la garde du nouvel espace", () => {
    const page = readFileSync(join(__dirname, "../../challenge/page.tsx"), "utf8");
    expect(page).toContain("const nouveau = espaceV10Pour(dossier.id);");
    expect(page).toContain("nouveau ? await lireVosChallenges(dossier.id) : null");
    expect(page).toMatch(/<VueChallenge\s+ctx=/);
    expect(page).toContain("suiviEnPanne={challenges === null && challengesPaliersActifs()}");
  });
});

describe("recette N4 : challenge à plusieurs niveaux", () => {
  it("la phrase vaut pour tous les niveaux : aucun « au moins 10 Journées IA »", () => {
    const c = vu({ vue: JANVIER, paliers: PALIERS, avancement: ligne({}) });
    const t = texte(html({ c, affiche: JANVIER }));
    expect(t).toMatch(/Pour les Journées IA facturées [^.]* à des entreprises/);
    expect(t).not.toMatch(/pour au moins 10/i);
  });
});
