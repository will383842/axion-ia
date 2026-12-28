// Écran « Challenge » du nouvel espace (lot 2-H4c, style B). Données et montants INVENTÉS.
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { DECEMBRE, ecran, GAGNE, ligne, vu } from "./demo/jeux-challenge";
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

describe("page Challenge : branchement", () => {
  it("le nouvel écran n'est rendu que derrière la garde du nouvel espace", () => {
    const page = readFileSync(join(__dirname, "../../challenge/page.tsx"), "utf8");
    expect(page).toContain("const nouveau = espaceV10Pour(dossier.id);");
    expect(page).toContain("nouveau ? await lireVosChallenges(dossier.id) : null");
    expect(page).toMatch(/<VueChallenge\s+ctx=/);
  });
});
