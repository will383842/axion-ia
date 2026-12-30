// Lot 2-A : « Mes entreprises » V10 dit ce que dit l'espace actuel (lien de réservation, jours restants,
// texte du contrat signé, « réservée », onglet Demandes, ouverture de la feuille). Données FICTIVES.
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const h = vi.hoisted(() => ({
  dossier: null as Record<string, unknown> | null,
  declarations: new Map<string, Array<Record<string, unknown>>>(),
  fenetre: false,
  demandesAppel: new Set<string>(),
  garde: false,
  existe: vi.fn(),
  rubrique: new Set<string>(),
  codes: vi.fn(async (_ids: readonly string[]) => new Map<string, string>()),
  assurer: vi.fn(async (id: string) => `code-${id}`),
}));
vi.mock("next/navigation", () => ({
  useParams: () => ({}),
  useRouter: () => ({ refresh: () => {} }),
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
}));
vi.mock("@/app/apporteur/dossier/[id]/[jeton]/lire-dossier-ou-accueil", () => ({
  lireDossierOuAccueil: vi.fn(async () => h.dossier),
}));
vi.mock("@/features/apporteurs-reseau/declaration-entreprise", () => ({
  lireDeclarationsDe: vi.fn(async (id: string) => h.declarations.get(id) ?? []),
}));
vi.mock("@/features/apporteurs-reseau/prestation-presentation", () => ({
  lireCommissionsDesPresentations: vi.fn(async () => new Map()),
}));
vi.mock("@/features/apporteurs-reseau/code-reservation-base", () => ({
  assurerCodeReservation: h.assurer,
  lireCodesReservation: h.codes,
}));
vi.mock("../../demandes/lecture", () => ({ fenetreRappelAllumee: vi.fn(async () => h.fenetre) }));
vi.mock("../../demandes/garde-lecture", () => ({
  existeDemandeAppel: (id: string) => h.existe(id),
  gardeAllumee: vi.fn(async () => h.garde),
}));
vi.mock("../../demandes/lecture-accueil-appel", () => ({
  lireAccueilAppel: vi.fn(async (id: string) => ({
    attendUnGeste: false,
    rubrique: h.rubrique.has(id),
  })),
}));
vi.mock("../../actions-deconnexion", () => ({
  seDeconnecterAction: Object.assign(
    vi.fn(async () => {}),
    { $$FORM_ACTION: () => ({ action: "/__se-deconnecter" }) },
  ),
}));
vi.mock("../../DeclarationEntreprise", () => ({
  DeclarationEntreprise: (p: { lignesComment: readonly string[] }) => (
    <div id="declaration-mock">{p.lignesComment.join(" | ")}</div>
  ),
}));

import { etatPourApporteur } from "@/features/apporteurs-reseau/declaration-regles";

import EntreprisesPage from "../../entreprises/page";
import { ListeDeclarations } from "../../ListeDeclarations";

const A = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
const B = "0a0a0a0a-1111-4222-8333-444444444444";
const dossierDe = (id: string, sur: Record<string, unknown> = {}) => ({
  id,
  statut: "signe",
  prenom: "Camille",
  restreint: false,
  regleAttribution: "rendez_vous",
  contratDepuis2_8: true,
  contratSigne2_11: false,
  ...sur,
});
const decl = (id: string, etat: string, sur: Record<string, unknown> = {}) => ({
  id,
  denomination: `Société ${id}`,
  recueAt: new Date("2026-12-01T10:00:00Z"),
  etat,
  jusquAu: null,
  prestation: null,
  horsGrille: false,
  ...sur,
});

const texte = (x: string) =>
  x
    .replace(/<[^>]+>/g, " ")
    .replace(/&#x27;|&#39;/g, "'")
    .replace(/\s+/g, " ");
const rendre = async () =>
  renderToStaticMarkup(await EntreprisesPage({ params: Promise.resolve({ id: A, jeton: "j" }) }));
const carte = (html: string, id: string) =>
  new RegExp(`data-carte="${id}"[\\s\\S]*?</details>`).exec(html)?.[0] ?? "";

beforeEach(() => {
  vi.unstubAllEnvs();
  vi.clearAllMocks();
  vi.stubEnv("APPORTEUR_ESPACE_V10_ENABLED", "true");
  h.dossier = dossierDe(A);
  h.declarations = new Map([
    [A, [decl("a", "reservee", { jusquAu: new Date("2027-02-01T10:00:00Z") })]],
    [B, [decl("b", "reservee", { jusquAu: new Date("2027-02-01T10:00:00Z") })]],
  ]);
  h.fenetre = false;
  h.demandesAppel = new Set();
  h.garde = false;
  h.rubrique = new Set();
  h.existe.mockImplementation(async (id: string) => h.demandesAppel.has(id));
});
afterEach(() => vi.unstubAllEnvs());

describe("lien personnel de réservation", () => {
  it("allumé : chaque carte « Réservée » de A porte SON lien et les trois messages, rien de B", async () => {
    vi.stubEnv("APPORTEURS_LIEN_RESERVATION_ENABLED", "true");
    const jusquAu = new Date("2027-02-01T10:00:00Z");
    h.declarations.set(A, [
      decl("a", "reservee", { jusquAu }),
      decl("a2", "reservee", { jusquAu }),
    ]);
    const html = await rendre();
    const c = carte(html, "a");
    expect(c).toContain("/rdv/code-a<");
    expect(c).not.toContain("/rdv/code-a2");
    expect(carte(html, "a2")).toContain("/rdv/code-a2");
    for (const titre of ["Par e-mail", "Message court", "Sur LinkedIn"])
      expect(texte(c)).toContain(titre);
    expect(html).not.toContain("/rdv/code-b");
    expect(h.codes).toHaveBeenCalledWith(["a", "a2"]);
  });

  it("le résumé annonce le lien, seulement sur une carte qui en a un", async () => {
    const annonce = "Voir le lien de réservation et le détail";
    expect(texte(carte(await rendre(), "a"))).not.toContain(annonce);
    vi.stubEnv("APPORTEURS_LIEN_RESERVATION_ENABLED", "true");
    expect(texte(carte(await rendre(), "a"))).toContain(annonce);
  });

  it("éteint : aucun code lu ni écrit, aucun lien", async () => {
    const html = await rendre();
    expect(html).not.toContain("/rdv/");
    expect(h.codes).not.toHaveBeenCalled();
    expect(h.assurer).not.toHaveBeenCalled();
  });
});

describe("jours restants : les mêmes que dans l'espace actuel", () => {
  const TERME = new Date("2027-02-10T11:00:00Z");
  const lue = (maintenant: string) =>
    etatPourApporteur(
      {
        statut: "reservee",
        contactEnvoyeAt: null,
        recueAt: new Date("2026-12-12T11:00:00Z"),
        protegeeJusquAt: null,
      },
      new Date(maintenant),
      { reserveeJusquAt: TERME, rendezVousPrisAt: null, rendezVousAt: null } as never,
    )!;
  const phrase = (t: string) =>
    /(Il reste \d+ jours? pour un rendez-vous|Dernier jour : [^.]+\.|Expirée le)/.exec(t)?.[1];

  it.each([
    ["J-1", "2027-02-09T09:00:00Z", "Il reste 1 jour pour un rendez-vous", true],
    [
      "J-0",
      "2027-02-10T09:00:00Z",
      "Dernier jour : un rendez-vous réservé avant minuit compte.",
      true,
    ],
    ["dépassée", "2027-02-11T09:00:00Z", "Expirée le", false],
    ["J-10", "2027-01-31T09:00:00Z", "Il reste 10 jours pour un rendez-vous", true],
    ["J-11", "2027-01-30T09:00:00Z", "Il reste 11 jours pour un rendez-vous", false],
  ])("%s", async (_nom, maintenant, attendu, orange) => {
    const d = decl("a", "reservee", lue(maintenant));
    h.declarations.set(A, [d]);
    const v10 = carte(await rendre(), "a");
    const actuel = renderToStaticMarkup(<ListeDeclarations declarations={[d as never]} />);
    expect(phrase(texte(actuel))).toBe(attendu);
    expect(phrase(texte(v10))).toBe(attendu);
    expect(v10.includes('data-pastille="orange"')).toBe(orange);
  });
});

describe("ligne « prestation » : entreprise par entreprise, dans les deux espaces", () => {
  it("absente pour l'entreprise déclarée sous l'avenant, gardée pour l'ancienne", async () => {
    const LIGNE = "Prestation commandée, en attente de réalisation";
    const prestation = { etat: "en_attente" };
    const ancienne = decl("a", "confirmee", { prestation });
    const nouvelle = decl("a2", "confirmee", { prestation, sansRealisation: true });
    h.dossier = dossierDe(A, { contratDepuis2_8: false });
    h.declarations.set(A, [ancienne, nouvelle]);
    const html = await rendre();
    expect(texte(carte(html, "a"))).toContain(LIGNE);
    expect(texte(carte(html, "a2"))).not.toContain(LIGNE);
    const actuel = (d: unknown) =>
      texte(renderToStaticMarkup(<ListeDeclarations declarations={[d as never]} />));
    expect(actuel(ancienne)).toContain(LIGNE);
    expect(actuel(nouvelle)).not.toContain(LIGNE);
  });
});

describe("texte « Comment ça se passe » selon le contrat signé", () => {
  const RESERVE = "est réservé pendant ces 60 jours";
  beforeEach(() => {
    vi.stubEnv("APPORTEURS_VALIDATION_RDV", "true");
    vi.stubEnv("APPORTEURS_RESERVATION_SUFFIT", "true");
  });
  it("signataire 2.11 : le texte 2.11", async () => {
    h.dossier = dossierDe(A, { contratSigne2_11: true });
    expect(texte(await rendre())).toContain(RESERVE);
  });
  it("signataire 2.9 : le sien, jamais celui de la 2.11", async () => {
    const t = texte(await rendre());
    expect(t).not.toContain(RESERVE);
    expect(t).toContain("a eu lieu");
  });
  it("signataire 2.11, « la réservation suffit » éteint : le texte « rendez-vous »", async () => {
    vi.stubEnv("APPORTEURS_RESERVATION_SUFFIT", "false");
    h.dossier = dossierDe(A, { contratSigne2_11: true });
    expect(texte(await rendre())).not.toContain(RESERVE);
  });
});

describe("le mot « réservée »", () => {
  it("tuile et intertitre disent « Réservées et protégées », la carte confirmée « Protégée » (EN-B8)", async () => {
    h.declarations.set(A, [decl("e", "confirmee", { jusquAu: new Date("2027-04-14T10:00:00Z") })]);
    const t = texte(await rendre());
    expect(t).toContain("Réservées");
    expect(t).toContain("Protégée jusqu'au 14 avril 2027");
    expect(t).not.toMatch(/Confirmée|Validée/);
  });
});

describe("onglet « Demandes reçues »", () => {
  it("fenêtre éteinte, A a une demande d'appel : l'onglet est là", async () => {
    h.demandesAppel = new Set([A]);
    expect(texte(await rendre())).toContain("Demandes reçues");
    expect(h.existe).toHaveBeenCalledWith(A);
  });
  it("fenêtre éteinte, seule B a une demande d'appel : pas d'onglet chez A", async () => {
    h.demandesAppel = new Set([B]);
    expect(texte(await rendre())).not.toContain("Demandes reçues");
    expect(h.existe).not.toHaveBeenCalledWith(B);
  });
});

describe("onglet « Demandes reçues » : offre de priorité", () => {
  it("fenêtre éteinte, aucune demande d'appel, offre allumée : l'onglet est là", async () => {
    h.garde = true;
    expect(texte(await rendre())).toContain("Demandes reçues");
  });
});

describe("onglet « Demandes reçues » : offre déjà posée", () => {
  it("les trois autres lectures à faux, la rubrique de A ouverte : l'onglet est là", async () => {
    h.rubrique = new Set([A]);
    expect(texte(await rendre())).toContain("Demandes reçues");
  });
  it("tout à faux chez A (seule la rubrique de B est ouverte) : pas d'onglet", async () => {
    h.rubrique = new Set([B]);
    expect(texte(await rendre())).not.toContain("Demandes reçues");
  });
});

describe("« Déclarer » : l'ancre ouvre la feuille", () => {
  it("la cible #declarer existe, porte la feuille, et la montre ouverte sans JavaScript", async () => {
    const html = await rendre();
    expect(html).toMatch(
      /id="declarer"[^>]*:target_\[popover\]\]:block[^>]*>[\s\S]*?popover="auto"/,
    );
    expect(html).not.toContain("<script");
  });

  it("arrivé par l'ancre : un lien « Fermer » ramène à la liste, visible seulement là", async () => {
    const html = await rendre();
    expect(html).toContain("[&amp;:target&gt;a]:inline-flex");
    expect(html).toMatch(
      /id="declarer"[^>]*><a href="\/apporteur\/dossier\/[^"]*\/j\/entreprises" class="[^"]*\bhidden\b[^"]*">Fermer<\/a>/,
    );
  });
});
