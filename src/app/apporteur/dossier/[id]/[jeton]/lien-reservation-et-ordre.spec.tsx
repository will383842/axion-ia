// « Mes entreprises » : lien personnel de réservation (interrupteur) ; textes 2.11 avec le VRAI `regleDe`
// (via le VRAI `lireDossier`, prisma seul est simulé).
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const h = vi.hoisted(() => ({
  signature: { version: "2.11" } as unknown,
  declarations: [] as Array<Record<string, unknown>>,
  assurer: vi.fn(async (id: string) => `code-${id}` as string | null),
  codes: vi.fn(async (_ids: readonly string[]) => new Map<string, string>()),
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    apporteurReseau: {
      findUnique: vi.fn(async () => ({
        id: "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b",
        statut: "signe",
        versionLien: 1,
        prenom: "Marie",
        nom: "Durand",
        email: "m@example.test",
        telephone: null,
        iban: null,
        declarations: {},
        signatureApporteur: h.signature,
        pieces: [],
      })),
    },
  },
}));
vi.mock("@/features/apporteurs-reseau/avenant/depot", () => ({
  lireAvenantEnregistre: vi.fn(async () => null),
}));
vi.mock("@/features/apporteurs-reseau/siret-apporteur", () => ({
  siretDe: vi.fn(async () => null),
  enregistrerSiret: vi.fn(),
}));
vi.mock("@/lib/pii-crypto", () => ({
  decryptPii: (v: unknown) => (typeof v === "string" ? v : null),
  encryptPii: (v: unknown) => v,
}));
vi.mock("next/navigation", () => ({
  useParams: () => ({}),
  useRouter: () => ({ refresh: () => {} }),
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
}));
vi.mock("./lire-dossier-ou-accueil", async () => {
  const { lireDossier } = await import("@/features/apporteurs-reseau/donnees");
  return {
    lireDossierOuAccueil: vi.fn(async () => lireDossier("6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b")),
  };
});
vi.mock("./actions-deconnexion", () => ({ seDeconnecterAction: async () => {} }));
vi.mock("./actions-declaration", () => ({
  declarerEntrepriseAction: vi.fn(),
  rechercherEntrepriseDeclarationAction: vi.fn(),
}));
vi.mock("@/features/apporteurs-reseau/declaration-entreprise", () => ({
  lireDeclarationsDe: vi.fn(async () => h.declarations),
}));
vi.mock("@/features/apporteurs-reseau/code-reservation-base", () => ({
  assurerCodeReservation: h.assurer,
  lireCodesReservation: h.codes,
}));

import Page from "./entreprises/page";

const ID = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
const decl = (id: string, etat: string) => ({
  id,
  denomination: `Société ${id}`,
  recueAt: new Date("2026-12-01T10:00:00Z"),
  etat,
  jusquAu: new Date("2027-02-01T10:00:00Z"),
  joursRestants: 40,
  prestation: null,
  horsGrille: false,
});
const rendre = async () =>
  renderToStaticMarkup(await Page({ params: Promise.resolve({ id: ID, jeton: "j" }) })).replace(
    /&#x27;/g,
    "'",
  );

beforeEach(() => {
  vi.unstubAllEnvs();
  h.assurer.mockReset();
  h.assurer.mockImplementation(async (id: string) => `code-${id}`);
  h.codes.mockReset();
  h.codes.mockImplementation(async () => new Map<string, string>());
  h.signature = { version: "2.11" };
  h.declarations = [decl("a", "reservee"), decl("b", "terminee")];
});

describe("lien personnel de réservation", () => {
  it("interrupteur éteint : aucun code lu ni écrit, aucun bloc", async () => {
    const html = await rendre();
    expect(h.assurer).not.toHaveBeenCalled();
    expect(h.codes).not.toHaveBeenCalled();
    expect(html).not.toContain("réserver une visio");
    expect(html).not.toContain("/rdv/");
  });

  it("interrupteur allumé : un <details> replié, pour les seules déclarations réservées", async () => {
    vi.stubEnv("APPORTEURS_LIEN_RESERVATION_ENABLED", "true");
    const html = await rendre();
    // La carte garde sa marge et passe à la ligne : deux classes distinctes, jamais « p-4flex-wrap ».
    expect(html).toContain("border flex-wrap p-4");
    expect(html).not.toContain("p-4flex-wrap");
    expect(h.codes).toHaveBeenCalledTimes(1);
    expect(h.codes).toHaveBeenCalledWith(["a"]);
    expect(h.assurer).toHaveBeenCalledWith("a");
    expect(h.assurer).toHaveBeenCalledTimes(1);
    expect(html).toContain("/rdv/code-a");
    expect(html).not.toContain("/rdv/code-b");
    expect(html).toMatch(/<details(?![^>]*\sopen)[^>]*>\s*<summary[^>]*>[^<]*lien/i);
  });

  it("le <summary> porte la dénomination en sr-only", async () => {
    vi.stubEnv("APPORTEURS_LIEN_RESERVATION_ENABLED", "true");
    const html = await rendre();
    expect(html).toMatch(/<summary[^>]*>[^<]*lien[^<]*<span class="sr-only"> : Société a<\/span>/i);
  });

  it("un code déjà posé : une seule requête, aucun appel à assurerCodeReservation", async () => {
    vi.stubEnv("APPORTEURS_LIEN_RESERVATION_ENABLED", "true");
    h.codes.mockImplementation(async () => new Map([["a", "deja-la"]]));
    const html = await rendre();
    expect(html).toContain("/rdv/deja-la");
    expect(h.assurer).not.toHaveBeenCalled();
  });

  it("une erreur sur un lien ne fait jamais tomber la page", async () => {
    vi.stubEnv("APPORTEURS_LIEN_RESERVATION_ENABLED", "true");
    h.declarations = [decl("a", "reservee"), decl("c", "reservee")];
    h.assurer.mockImplementation(async (id: string) => {
      if (id === "a") throw new Error("base indisponible");
      return `code-${id}`;
    });
    const html = await rendre();
    expect(html).toContain("Société a");
    expect(html).not.toContain("/rdv/code-a");
    expect(html).toContain("/rdv/code-c");
    // La lecture groupée elle-même en échec : la page se rend, sans lien.
    h.codes.mockRejectedValue(new Error("lecture impossible"));
    expect(await rendre()).toContain("Société a");
  });
});

describe("textes « Comment ça se passe » : contrat 2.11 + interrupteurs", () => {
  const RESERVE = "réservé pendant ces 60 jours";
  it("signature 2.11, deux interrupteurs allumés : le texte de la réservation", async () => {
    vi.stubEnv("APPORTEURS_VALIDATION_RDV", "true");
    vi.stubEnv("APPORTEURS_RESERVATION_SUFFIT", "true");
    expect(await rendre()).toContain(RESERVE);
  });
  it("signature 2.8 : jamais le texte de la 2.11", async () => {
    h.signature = { version: "2.8" };
    vi.stubEnv("APPORTEURS_VALIDATION_RDV", "true");
    vi.stubEnv("APPORTEURS_RESERVATION_SUFFIT", "true");
    const html = await rendre();
    expect(html).not.toContain(RESERVE);
    expect(html).toContain("a eu lieu");
  });
  it("interrupteur « la réservation suffit » éteint : le texte « rendez-vous »", async () => {
    vi.stubEnv("APPORTEURS_VALIDATION_RDV", "true");
    const html = await rendre();
    expect(html).not.toContain(RESERVE);
    expect(html).toContain("a eu lieu");
  });
});

describe("« Mes entreprises » : la liste en haut dès qu'il y a une déclaration", () => {
  const place = (html: string, motif: string) => html.indexOf(motif);
  it("bouton, liste, formulaire, puis « Comment ça se passe » replié", async () => {
    const html = await rendre();
    const bouton = place(html, 'href="#declarer"');
    const liste = place(html, "Société a");
    const formulaire = place(html, 'id="declarer"');
    const comment = place(html, "Comment ça se passe");
    expect(bouton).toBeGreaterThan(-1);
    expect(bouton).toBeLessThan(liste);
    expect(liste).toBeLessThan(formulaire);
    expect(formulaire).toBeLessThan(comment);
    expect(html).toMatch(/<details[^>]*>\s*<summary[^>]*>Comment ça se passe/);
    expect(html).toContain("min-h-[48px]");
    // Bandeau fixe de 56 px sous 900 px : le titre du formulaire ne passe pas dessous.
    expect(html).toContain("scroll-mt-[72px] min-[900px]:scroll-mt-4");
  });
  it("aucune déclaration : ni bouton, ni <details>, explication visible avant le formulaire", async () => {
    h.declarations = [];
    const html = await rendre();
    expect(html).not.toContain('href="#declarer"');
    expect(html).not.toContain("scroll-mt-");
    expect(html).not.toMatch(/<details[^>]*>\s*<summary[^>]*>Comment ça se passe/);
    expect(place(html, "Comment ça se passe")).toBeGreaterThan(-1);
    // Le premier <form> de la page est la déconnexion du cadre : on prend celui de la déclaration.
    const formDeclaration = html.indexOf("<form", html.indexOf('id="declarer"'));
    expect(formDeclaration).toBeGreaterThan(-1);
    expect(place(html, "Comment ça se passe")).toBeLessThan(formDeclaration);
  });
});
