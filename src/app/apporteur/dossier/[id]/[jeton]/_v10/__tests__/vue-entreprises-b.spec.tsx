// « Mes entreprises » au style B : ce que l'habillage ajoute ne change ni les données ni les textes. Données FICTIVES.
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const h = vi.hoisted(() => ({
  declarations: [] as Array<Record<string, unknown>>,
  commissions: new Map<string, Array<Record<string, unknown>>>(),
  lireCommissions: vi.fn(),
  lireExamen: vi.fn(),
  listeAncienne: vi.fn(),
}));
vi.mock("next/navigation", () => ({
  useParams: () => ({}),
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
}));
vi.mock("@/app/apporteur/dossier/[id]/[jeton]/lire-dossier-ou-accueil", () => ({
  lireDossierOuAccueil: vi.fn(async (_id: string, jeton: string) =>
    jeton === "jeton-valide" ? { ...dossier } : null,
  ),
}));
vi.mock("@/features/apporteurs-reseau/declaration-entreprise", () => ({
  lireDeclarationsDe: vi.fn(async () => h.declarations),
}));
vi.mock("@/features/apporteurs-reseau/prestation-presentation", () => ({
  lireCommissionsDesPresentations: (...a: unknown[]) => h.lireCommissions(...a),
}));
vi.mock("@/features/apporteurs-reseau/examen-commission", () => ({
  etatExamenPresentations: (_db: unknown, ids: string[]) => h.lireExamen(ids),
}));
vi.mock("@/features/apporteurs-reseau/signaler", () => ({ signalerErreurReseau: vi.fn() }));
vi.mock("@/features/apporteurs-reseau/interrupteur-mes-commissions", () => ({
  mesCommissionsActive: () => true,
}));
vi.mock("@/features/apporteurs-reseau/interrupteur-challenges-espace", () => ({
  challengesEspaceActifs: () => false,
}));
vi.mock("../../actions-deconnexion", () => ({
  seDeconnecterAction: Object.assign(
    vi.fn(async () => {}),
    { $$FORM_ACTION: () => ({ action: "/__se-deconnecter" }) },
  ),
}));
vi.mock("../../DeclarationEntreprise", () => ({
  DeclarationEntreprise: () => <div id="declaration-mock" />,
}));
vi.mock("../../ListeDeclarations", () => ({
  ListeDeclarations: (p: unknown) => {
    h.listeAncienne(p);
    return <ul id="liste-ancienne" />;
  },
}));
vi.mock("../../demandes/lecture", () => ({
  fenetreRappelAllumee: vi.fn(async () => true),
  lireDemandesPourEspace: vi.fn(async () => []),
}));

import { VueEntreprisesV10 } from "../VueEntreprisesV10";

const ID = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
const JETON = "jeton-valide";
const BASE = `/apporteur/dossier/${ID}/${JETON}`;
const dossier = {
  id: ID,
  statut: "signe",
  prenom: "Camille",
  restreint: false,
  regleAttribution: null,
  contratDepuis2_8: true,
};
const ctxApporteur = { mode: "apporteur" as const, id: ID, jeton: JETON, base: BASE };

const decl = (id: string, etat: string, sur: Record<string, unknown> = {}) => ({
  id,
  denomination: `Entreprise ${id}`,
  recueAt: new Date("2026-11-02T10:00:00Z"),
  etat,
  jusquAu: null,
  prestation: null,
  horsGrille: false,
  ...sur,
});
const JEU = [
  decl("a", "a_l_etude"),
  decl("b", "sans_reponse"),
  decl("c", "en_attente"),
  decl("d", "reservee", { jusquAu: new Date("2027-02-01T10:00:00Z") }),
  decl("e", "confirmee", { jusquAu: new Date("2027-04-14T10:00:00Z") }),
  decl("f", "expiree", { denomination: "Domaine des Coteaux" }),
  decl("g", "non_disponible", { denomination: "Garage du Pont" }),
];
const texte = (x: string) =>
  x
    .replace(/<[^>]+>/g, " ")
    .replace(/&#x27;|&#39;/g, "'")
    .replace(/&amp;/g, "&")
    .replace(/ | /g, " ")
    .replace(/\s+/g, " ");

const vue = async (etat?: string, ctx: typeof ctxApporteur = ctxApporteur) =>
  renderToStaticMarkup(
    await VueEntreprisesV10({
      dossier: dossier as never,
      contexte: ctx,
      etat,
      declaration: () => <div id="declaration-mock" />,
    }),
  );

/** Le fragment d'un groupe : de son intertitre au suivant (ou à la fin). */
const groupe = (html: string, titre: string): string => {
  const sections = html.split(/<section[^>]*data-groupe/).slice(1);
  return sections.find((s) => s.includes(`>${titre}<`)) ?? "";
};

beforeEach(() => {
  vi.clearAllMocks();
  h.declarations = JEU;
  h.commissions = new Map();
  h.lireCommissions.mockImplementation(async () => h.commissions);
  h.lireExamen.mockImplementation(async () => ({ enExamen: new Set(), nonRetenues: new Set() }));
  process.env.APPORTEUR_ESPACE_V10_ENABLED = "true";
});
afterEach(() => {
  delete process.env.APPORTEUR_ESPACE_V10_ENABLED;
  delete process.env.APPORTEUR_ESPACE_V10_PILOTES;
});

describe("style B : le décor suit les données du serveur", () => {
  it("jours restants et date de fin : repris tels quels, en décor (la phrase reste écrite)", async () => {
    h.declarations = [
      decl("d", "reservee", { jusquAu: new Date("2027-02-07T10:00:00Z"), joursRestants: 53 }),
      decl("f", "expiree", { jusquAu: new Date("2026-11-18T10:00:00Z") }),
    ];
    const html = await vue();
    expect(html).toMatch(/aria-hidden="true" data-jours="" class="sb-jours"><b>53<\/b>jours/);
    expect(texte(html)).toContain("expirée le 18 novembre 2026");
    expect(texte(html)).toContain("Il reste 53 jours");
  });

  it("un rendez-vous pris : plus de compte de jours", async () => {
    h.declarations = [decl("d", "reservee", { joursRestants: 53, rendezVousPris: true })];
    expect(await vue()).not.toContain("data-jours");
  });

  it("la tuile choisie est la seule marquée courante, les trois liens restent", async () => {
    const html = await vue("protegees");
    for (const e of ["suivre", "protegees", "terminees"]) expect(html).toContain(`?etat=${e}"`);
    const groupeTuiles = /<div role="group"[\s\S]*?<\/ul>/.exec(html)![0];
    expect(groupeTuiles.match(/aria-current="true"/g)).toHaveLength(1);
    expect(groupeTuiles).toMatch(/etat=protegees" data-fond="encre" aria-current="true"/);
  });

  it("chaque groupe a son fond ; « Réservées et protégées » est le panneau vert", async () => {
    const html = await vue();
    expect(html).toMatch(/data-groupe="protegees"[^>]*data-fond="vert"/);
    expect(groupe(html, "À suivre en ce moment")).toContain('data-fond="peche"');
  });

  it("chemin : chaque entreprise à l'étape donnée par le serveur ; pas de « Signée » ; rien si filtré", async () => {
    h.declarations = [
      decl("a", "reservee", { etape: "declaree" }),
      decl("b", "confirmee", { etape: "payee" }),
    ];
    const html = await vue();
    const etape = (n: string) =>
      new RegExp(`data-etape="${n}"[\\s\\S]*?(?=data-etape=|</ol>)`).exec(html)![0];
    expect(etape("declaree")).toContain('href="#ent-a"');
    expect(etape("payee")).toContain('href="#ent-b"');
    expect(etape("versee")).toContain("aucune");
    expect(texte(html)).not.toContain("Signée");
    expect(await vue("protegees")).not.toContain("data-etape");
  });

  it("de nouveau disponible : la date du serveur et « Déclarer » avec le SIRET ; SIRET dans le détail", async () => {
    h.declarations = [
      decl("c", "en_attente", {
        redeclarableJusquAu: new Date("2027-01-10T10:00:00Z"),
        siret: "90000000100012",
      }),
    ];
    const t = texte(await vue());
    expect(t).toContain(
      "De nouveau disponible : vous pouvez la déclarer jusqu'au 10 janvier 2027.",
    );
    expect(t).not.toContain("En attente (");
    expect(t).toContain("SIRET 900 000 001 00012");
    expect(await vue()).toContain('value="90000000100012"');
  });
});

describe("carte d'entreprise : le libellé ne doit jamais écraser le nom", () => {
  it("le nom garde une largeur de base et le libellé passe à la ligne, aligné à droite", async () => {
    const html = await vue();
    const nom = html.match(/<span class="min-w-0 flex-1[^"]*"/g) ?? [];
    expect(nom.length).toBeGreaterThan(0);
    for (const n of nom) expect(n).toContain("sm:basis-48");
    const libelles = html.match(/class="[^"]*shrink-0[^"]*sm:w-auto[^"]*"/g) ?? [];
    expect(libelles).toHaveLength(nom.length);
    for (const l of libelles) expect(l).toContain("sm:ml-auto");
  });
});
