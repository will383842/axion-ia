// DS-5 : interrupteur V10 ÉTEINT = les pages « Mes entreprises » et « Demandes reçues » rendent
// l'ancien écran, jamais la vue V10. Plus d'instantané figé (il cassait à chaque évolution
// légitime de l'ancien écran par les autres sessions, ex. les PR 3435 et 3506) : les vues V10 sont
// remplacées par une sentinelle, et on vérifie qu'elle n'apparaît QUE pour le bon apporteur.
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const h = vi.hoisted(() => ({
  dossier: {
    id: "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b",
    statut: "signe",
    prenom: "Camille",
    restreint: false,
    regleAttribution: null,
    contratDepuis2_8: true,
  },
  declarations: [] as unknown[],
}));
vi.mock("next/navigation", () => ({
  useParams: () => ({}),
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
}));
vi.mock("@/app/apporteur/dossier/[id]/[jeton]/lire-dossier-ou-accueil", () => ({
  lireDossierOuAccueil: vi.fn(async () => h.dossier),
}));
vi.mock("@/features/apporteurs-reseau/declaration-entreprise", () => ({
  lireDeclarationsDe: vi.fn(async () => h.declarations),
}));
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
vi.mock("../../demandes/actions", () => ({
  formulaireRappelPersonne: Object.assign(
    vi.fn(async () => {}),
    { $$FORM_ACTION: () => ({ action: "/__rappel" }) },
  ),
  formulaireEssaiPersonne: Object.assign(
    vi.fn(async () => {}),
    { $$FORM_ACTION: () => ({ action: "/__essai" }) },
  ),
}));
vi.mock("../../demandes/lecture", () => ({
  fenetreRappelAllumee: vi.fn(async () => true),
  lireDemandesPourEspace: vi.fn(async () => [
    {
      id: "11111111-1111-4111-8111-111111111111",
      creeAt: new Date("2026-12-07T09:05:00Z"),
      avecCoordonnees: true,
      ligne: {
        informe: "avec_coordonnees",
        creeAt: new Date("2026-12-07T09:05:00Z"),
        transmiseAt: new Date("2026-12-07T09:05:00Z"),
        fenetreRappelFinAt: new Date("2099-12-07T13:05:00Z"),
        rappelPersonneAt: null,
        repriseAt: null,
        repriseMotif: null,
        rappelAxionAt: null,
        rappelAxionIssue: null,
        relance1At: null,
        relance2At: null,
        relancesMotif: null,
        calendlyEventId: null,
        issue: "en_cours",
      },
      emailNonRemis: false,
      entreprise: "Martin SARL",
      contactNom: "Paul Martin",
      telephone: "0102030405",
      email: null,
      ville: "Lyon",
      message: null,
      rappelSouhaite: false,
    },
  ]),
}));

vi.mock("../VueEntreprisesV10", () => ({
  VueEntreprisesV10: async () => <div id="SENTINELLE-V10" />,
}));
vi.mock("../VueDemandesV10", () => ({
  VueDemandesV10: () => <div id="SENTINELLE-V10" />,
}));

import DemandesPage from "../../demandes/page";
import EntreprisesPage from "../../entreprises/page";

const ID = h.dossier.id;
const params = Promise.resolve({ id: ID, jeton: "jeton-valide" });

const decl = (id: string, etat: string) => ({
  id,
  denomination: `Entreprise ${id}`,
  recueAt: new Date("2026-11-02T10:00:00Z"),
  etat,
  jusquAu: etat === "reservee" ? new Date("2027-05-02T10:00:00Z") : null,
  prestation: null,
  horsGrille: false,
});

async function toutLeRendu(): Promise<string> {
  const sortie: string[] = [];
  for (const declarations of [
    [],
    [
      decl("a", "a_l_etude"),
      decl("b", "reservee"),
      decl("c", "expiree"),
      decl("d", "non_disponible"),
    ],
  ]) {
    h.declarations = declarations;
    sortie.push(
      `<!-- entreprises : ${declarations.length} déclaration(s) -->\n` +
        renderToStaticMarkup(await EntreprisesPage({ params })),
    );
  }
  sortie.push(`<!-- demandes -->\n${renderToStaticMarkup(await DemandesPage({ params }))}`);
  return sortie.join("\n") + "\n";
}

describe("Mes entreprises et Demandes reçues, interrupteur V10 éteint", () => {
  afterEach(() => {
    delete process.env.APPORTEUR_ESPACE_V10_ENABLED;
    delete process.env.APPORTEUR_ESPACE_V10_PILOTES;
  });

  it("absent : l'ancien écran, jamais la vue V10", async () => {
    const html = await toutLeRendu();
    expect(html).not.toContain("SENTINELLE-V10");
    expect(html).toContain('id="declaration-mock"');
    expect(html).toContain("Martin SARL");
  });

  it("« false » et pilote d'un autre apporteur : le même HTML que l'interrupteur absent", async () => {
    const absent = await toutLeRendu();
    process.env.APPORTEUR_ESPACE_V10_ENABLED = "false";
    process.env.APPORTEUR_ESPACE_V10_PILOTES = "un-autre-apporteur";
    const eteint = await toutLeRendu();
    expect(eteint).toBe(absent);
    expect(eteint).not.toContain("SENTINELLE-V10");
  });

  it("pilote = cet apporteur : la vue V10 est bien aiguillée (preuve que la sentinelle marche)", async () => {
    process.env.APPORTEUR_ESPACE_V10_PILOTES = ID;
    expect(await toutLeRendu()).toContain("SENTINELLE-V10");
  });
});
