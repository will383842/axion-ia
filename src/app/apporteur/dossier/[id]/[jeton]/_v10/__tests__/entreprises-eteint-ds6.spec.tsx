// DS-6 : interrupteur V10 ÉTEINT = la page « Mes entreprises » rend le même HTML que `main`, au caractère
// près, avec un jeu qui couvre chaque état de déclaration, la prestation et le « hors grille ».
// L'instantané `__instantanes__/entreprises-avant-ds6.html` a été produit en exécutant ce test sur un
// arbre de travail de `origin/main` : il ne se régénère JAMAIS pour faire passer ce test.
// Mis à jour le 2026-12-21, sur décision de Will (consigne « Mes entreprises, la liste en haut ») : dès qu'il y a
// au moins une déclaration, la page porte un bouton « Déclarer une entreprise » (#declarer), puis la liste, puis le
// formulaire. Le jeu à 0 déclaration n'a pas bougé d'un octet ; le diff du HTML mis en forme est dans la PR.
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
    contratDepuis2_8: false,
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

import EntreprisesPage from "../../entreprises/page";

const ID = h.dossier.id;
const params = Promise.resolve({ id: ID, jeton: "jeton-valide" });

const decl = (id: string, etat: string, sur: Record<string, unknown> = {}) => ({
  id,
  denomination: `Entreprise ${id}`,
  recueAt: new Date("2026-11-02T10:00:00Z"),
  etat,
  jusquAu: etat === "reservee" || etat === "confirmee" ? new Date("2027-05-02T10:00:00Z") : null,
  prestation: null,
  horsGrille: false,
  ...sur,
});

const JEUX = [
  [],
  [
    decl("a", "a_l_etude"),
    decl("b", "sans_reponse"),
    decl("c", "en_attente"),
    decl("d", "reservee"),
    decl("e", "confirmee", { prestation: { etat: "en_attente" } }),
    decl("f", "expiree", {
      prestation: { etat: "realisee", le: new Date("2026-12-03T10:00:00Z") },
      horsGrille: true,
    }),
    decl("g", "non_disponible"),
  ],
];

async function toutLeRendu(): Promise<string> {
  const sortie: string[] = [];
  for (const declarations of JEUX) {
    h.declarations = declarations;
    sortie.push(
      `<!-- entreprises : ${declarations.length} déclaration(s) -->\n` +
        renderToStaticMarkup(await EntreprisesPage({ params })),
    );
  }
  return sortie.join("\n") + "\n";
}

describe("Mes entreprises, interrupteur V10 éteint", () => {
  afterEach(() => {
    delete process.env.APPORTEUR_ESPACE_V10_ENABLED;
    delete process.env.APPORTEUR_ESPACE_V10_PILOTES;
  });

  it("absent : même HTML qu'avant le lot", async () => {
    await expect(await toutLeRendu()).toMatchFileSnapshot(
      "./__instantanes__/entreprises-avant-ds6.html",
    );
  });

  it("« false » et pilote d'un autre apporteur : le même HTML aussi", async () => {
    process.env.APPORTEUR_ESPACE_V10_ENABLED = "false";
    process.env.APPORTEUR_ESPACE_V10_PILOTES = "un-autre-apporteur";
    await expect(await toutLeRendu()).toMatchFileSnapshot(
      "./__instantanes__/entreprises-avant-ds6.html",
    );
  });
});
