// « Challenge » : accès, règle affichée sans compteur, et lien vers les règlements passés.
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const h = vi.hoisted(() => ({
  dossier: null as Record<string, unknown> | null,
  encart: null as Record<string, unknown> | null,
  avenir: null as Record<string, unknown> | null,
  commissions: true,
  challenges: true,
  aAccepter: [] as Array<{ id: string; titre: string }>,
  lire: vi.fn(),
}));
vi.mock("next/navigation", () => ({
  useParams: () => ({}),
  redirect: (vers: string) => {
    throw new Error(`NEXT_REDIRECT ${vers}`);
  },
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
}));
vi.mock("@/features/apporteurs-reseau/donnees", () => ({
  etatLienDossier: vi.fn(async () => "invalide"),
  lireDossierParLien: vi.fn(async () => h.dossier),
}));
vi.mock("@/features/apporteurs-reseau/interrupteur-mes-commissions", () => ({
  mesCommissionsActive: () => h.commissions,
}));
vi.mock("@/features/apporteurs-reseau/interrupteur-challenges-espace", () => ({
  challengesEspaceActifs: () => h.challenges,
}));
vi.mock("@/features/apporteurs-reseau/acceptation-reglement", () => ({
  reglementsAAccepter: async () => h.aAccepter,
}));
vi.mock("../actions-deconnexion", () => ({ seDeconnecterAction: async () => {} }));
vi.mock("./EncartChallenge", () => ({
  lireAffichePourEspace: async () => {
    h.lire();
    return { enCours: h.encart, aVenir: h.avenir };
  },
  LienReglementsPasses: ({ id, jeton }: { id: string; jeton: string }) => (
    <a id="reglements-mock" href={`/apporteur/dossier/${id}/${jeton}/challenge/reglements`}>
      Règlements des challenges passés →
    </a>
  ),
}));

import { ID_DOSSIER_EXEMPLE } from "@/features/apporteurs-reseau/jeton";

import Page, { metadata } from "./page";

const ID = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
const BASE = `/apporteur/dossier/${ID}/jeton-valide`;

const params = (id = ID) => ({ params: Promise.resolve({ id, jeton: "jeton-valide" }) });
const rendre = async (id = ID) => renderToStaticMarkup(await Page(params(id)));
const texte = (x: string) =>
  x
    .replace(/<[^>]+>/g, " ")
    .replace(/&#x27;/g, "'")
    .replace(/\s+/g, " ");

beforeEach(() => {
  vi.clearAllMocks();
  h.dossier = { id: ID, statut: "signe", prenom: "Marie", restreint: false };
  h.commissions = true;
  h.challenges = true;
  h.avenir = null;
  h.aAccepter = [];
  h.encart = {
    id: "0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d",
    titre: "Challenge de test",
    produit: "journee-ia",
    seuil: 10,
    primeHtCents: 200000,
    debutLe: "2026-12-01",
    finLe: "2026-12-31",
    paiementJusquAu: "2027-01-31",
    affiche: null,
  };
});

describe("accès", () => {
  it("noindex", () =>
    expect(metadata.robots).toMatchObject({ index: false, follow: false, nocache: true }));

  it("mode restreint : retour à l'accueil du dossier, rien de la page n'est lu", async () => {
    h.dossier = { ...(h.dossier as object), restreint: true };
    await expect(rendre()).rejects.toThrow(/^NEXT_REDIRECT \/apporteur\/dossier\//);
    expect(h.lire).not.toHaveBeenCalled();
  });

  it.each([
    ["interrupteur éteint", () => (h.challenges = false)],
    ["lien invalide", () => (h.dossier = null)],
    [
      "dossier non signé",
      () => (h.dossier = { ...(h.dossier as object), statut: "dossier_en_cours" }),
    ],
  ])("%s : 404", async (_n, regler) => {
    regler();
    await expect(rendre()).rejects.toThrow("NEXT_NOT_FOUND");
    expect(h.lire).not.toHaveBeenCalled();
  });

  it("lien d'exemple : écran d'exemple, jamais un 404, sans lire la base", async () => {
    h.dossier = null;
    expect(texte(await rendre(ID_DOSSIER_EXEMPLE))).toContain("lien d'exemple");
    expect(h.lire).not.toHaveBeenCalled();
  });
});

describe("rendu", () => {
  it("règlement à accepter : la demande et son lien en haut ; rien à accepter : absente", async () => {
    expect(texte(await rendre())).not.toContain("Règlement à accepter");
    h.aAccepter = [{ id: "0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4e", titre: "Essai" }];
    const html = await rendre();
    expect(texte(html)).toContain("Règlement à accepter");
    expect(html).toContain(`${BASE}/challenge/reglement/0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4e`);
  });

  it("un challenge publié : l'affiche, ses deux liens, puis les règlements passés", async () => {
    const html = await rendre();
    expect(texte(html)).toContain("Challenge de test");
    expect(texte(html)).toContain("2 000 € HT");
    expect(html).toContain(`${BASE}/challenge/reglement/0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d`);
    expect(html).toContain(`${BASE}/challenge/affiche/0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d`);
    expect(html).toContain(`${BASE}/challenge/reglements`);
  });

  it("le challenge à venir s'ajoute sous « À venir », jamais à la place", async () => {
    h.avenir = {
      ...(h.encart as object),
      id: "1a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d",
      titre: "Suite",
    };
    const t = texte(await rendre());
    expect(t).toContain("Challenge de test");
    expect(t).toMatch(/À venir.*Suite/);
  });

  it("aucun challenge publié : une phrase neutre et les règlements passés", async () => {
    h.encart = null;
    const html = await rendre();
    expect(texte(html)).toContain("Aucun challenge en cours.");
    expect(html).toContain('id="reglements-mock"');
  });

  it("aucun compteur, aucune barre, aucun délai restant (garde F7)", async () => {
    const html = await rendre();
    const t = texte(html);
    expect(html).not.toMatch(/<progress|role="progressbar"/i);
    expect(t).not.toMatch(/\d+ sur \d+|il vous reste|plus que|encore \d|J-\d/i);
    for (const mot of ["moyenne", "classement", "rang", "salarié", "subordination"]) {
      expect(t.toLowerCase(), mot).not.toMatch(
        new RegExp(`(^|[^\\p{L}])${mot}([^\\p{L}]|$)`, "iu"),
      );
    }
    expect(t).not.toContain("%");
  });

  it("un seul h1", async () => {
    expect((await rendre()).match(/<h1/g)?.length ?? 0).toBe(1);
  });
});
