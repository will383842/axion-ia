/**
 * @vitest-environment node
 */
// Rendu RÉEL de la page « demandes de contact » (vrai composant serveur, vraie lecture, Prisma et
// cadre simulés). Avant la prise : un titre « Demande reçue le JJ/MM à H h MM » et rien d'autre,
// ni numéro, ni ville, ni donnée nominative. Après la prise (ou hors régime) : les données.
import { renderToStaticMarkup } from "react-dom/server";
import { createElement, type ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({ demandes: { findMany: vi.fn() }, subs: { findMany: vi.fn() } }));

vi.mock("server-only", () => ({}));
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("404");
  },
}));
vi.mock("@/lib/pii-crypto", () => ({ decryptPii: (v: string | null) => v }));
vi.mock("@/lib/prisma", () => ({
  prisma: { teamMemberDemande: m.demandes, submission: m.subs },
}));
vi.mock("@/server/equipe/interrupteurs", () => ({
  CLES_EQUIPE: { accesDemandesContact: "k", fenetreRappel: "f" },
  interrupteurEquipeActif: async () => true,
}));
vi.mock("@/server/equipe/demandes/reprise", () => ({ JOB_ID_DEMANDE_VIA_PAGE: "d:" }));
vi.mock("@/server/rgpd/ecarter-au-lieu-d-effacer", () => ({
  ecarterPourDemandeEffacement: vi.fn(),
}));
vi.mock("@/app/apporteur/dossier/[id]/[jeton]/lire-dossier-ou-accueil", () => ({
  lireDossierOuAccueil: async () => ({
    id: "33333333-3333-4333-8333-333333333333",
    statut: "signe",
    restreint: false,
    prenom: "Zoe",
  }),
}));
vi.mock("../../../EspaceCadre", () => ({
  EspaceCadre: (p: { titre: string; children: ReactNode }) =>
    createElement("main", null, createElement("h1", null, p.titre), p.children),
}));
vi.mock("../actions", () => ({ demanderEffacementDemandesContactAction: vi.fn() }));

import Page, { metadata } from "../page";

const ID = "33333333-3333-4333-8333-333333333333";
const IDENTITE = [
  "Boulangerie Martin",
  "Paul Martin",
  "0600000000",
  "paul@example.org",
  "Mon message prive",
  "12345678900011",
];

const ligne = (p: Record<string, unknown> = {}) => ({
  submissionId: "s1",
  creeAt: new Date("2026-12-01T10:00:00Z"),
  informe: "avec_coordonnees",
  regime: "garde_v3",
  rappelSouhaite: true,
  rappelPersonneAt: null,
  rappelPersonneIssue: null,
  secondEssaiAt: null,
  secondEssaiIssue: null,
  ...p,
});
const soumission = (ville: unknown) => ({
  id: "s1",
  companyName: "Boulangerie Martin",
  siret: "12345678900011",
  contactName: "Paul Martin",
  contactPhone: "0600000000",
  contactEmail: "paul@example.org",
  details: { ville, message: "Mon message prive" },
});
const rendre = async () =>
  renderToStaticMarkup(
    (await Page({
      params: Promise.resolve({ id: ID, jeton: "j" }),
      searchParams: Promise.resolve({}),
    })) as never,
  );
const compter = (html: string, texte: string) => html.split(texte).length - 1;

beforeEach(() => {
  vi.clearAllMocks();
});

describe("page « demandes de contact » : rendu avant la prise", () => {
  it("un titre daté à l'heure de Paris, aucune identité, aucun numéro, aucune ville", async () => {
    m.demandes.findMany.mockResolvedValue([
      ligne(),
      ligne({ creeAt: new Date("2026-07-01T07:05:00Z") }),
    ]);
    m.subs.findMany.mockResolvedValue([soumission("Lyon")]);
    const html = await rendre();
    for (const v of IDENTITE) expect(html).not.toContain(v);
    expect(html).not.toContain("Lyon");
    expect(html).not.toMatch(/n°|Demande n/);
    expect(html).toContain("Demande reçue le 01/12 à 11 h 00");
    expect(html).toContain("Demande reçue le 01/07 à 9 h 05");
    // La date n'est dite qu'une fois par carte : pas de « Reçue le 1er décembre 2026 » en plus.
    expect(compter(html, "01/12")).toBe(1);
    expect(compter(html, "01/07")).toBe(1);
    expect(html).not.toContain("décembre");
    expect(html).not.toContain("Reçue le");
    expect(html).toContain("<h1>Mes demandes de contact</h1>");
    expect(JSON.stringify(metadata)).not.toMatch(/Martin|Lyon/);
  });
  it("ville piégée : rien n'en sort, ni échappée ni brute", async () => {
    m.demandes.findMany.mockResolvedValue([ligne()]);
    m.subs.findMany.mockResolvedValue([soumission("<b>Paul Martin</b> 69000")]);
    const html = await rendre();
    for (const v of ["Paul Martin", "69000", "&lt;b&gt;", "<b>"]) expect(html).not.toContain(v);
    expect(html).toContain("Demande reçue le 01/12 à 11 h 00");
  });
  it("sans ville : même titre", async () => {
    m.demandes.findMany.mockResolvedValue([ligne()]);
    m.subs.findMany.mockResolvedValue([soumission(undefined)]);
    const html = await rendre();
    expect(html).toContain("Demande reçue le 01/12 à 11 h 00");
    for (const v of IDENTITE) expect(html).not.toContain(v);
  });
});

describe("page « demandes de contact » : rendu après la prise", () => {
  it("les données sont visibles, une seule fois chacune, sans le titre du masque", async () => {
    m.demandes.findMany.mockResolvedValue([ligne({ rappelPersonneIssue: "acceptee" })]);
    m.subs.findMany.mockResolvedValue([soumission("Lyon")]);
    const html = await rendre();
    for (const v of IDENTITE.slice(0, 5)) expect(compter(html, v)).toBe(1);
    expect(html).not.toContain("12345678900011"); // le SIRET n'est jamais lu
    expect(compter(html, "Lyon")).toBe(1);
    expect(html).toContain("Reçue le 1er décembre 2026");
    expect(html).not.toContain("Demande reçue");
  });
  it("hors régime : parcours habituel, données visibles", async () => {
    m.demandes.findMany.mockResolvedValue([ligne({ regime: null })]);
    m.subs.findMany.mockResolvedValue([soumission("Lyon")]);
    const html = await rendre();
    expect(html).toContain("paul@example.org");
    expect(html).not.toContain("Demande reçue");
  });
});

describe("effacement : ce que la page annonce avant le clic", () => {
  beforeEach(() => {
    m.demandes.findMany.mockResolvedValue([ligne()]);
    m.subs.findMany.mockResolvedValue([]);
  });
  it("rien n'est présenté comme déjà fait, et l'exception est dite", async () => {
    const html = (await rendre()).replace(/&#x27;/g, "'");
    expect(html).toContain("Si vous le demandez, Axion-IA.com ne vous enverra plus aucun e-mail");
    expect(html).toContain("sauf le lien vers vos données si vous le demandez");
    expect(html).not.toContain("mis à l'écart");
    expect(html).not.toContain("Votre demande est enregistrée");
  });

  it("une adresse longue passe à la ligne au lieu de déborder", async () => {
    m.demandes.findMany.mockResolvedValue([ligne({ regime: null })]);
    m.subs.findMany.mockResolvedValue([soumission("Lyon")]);
    expect(await rendre()).toMatch(/<ul class="[^"]*\[overflow-wrap:anywhere\]/);
  });
});
