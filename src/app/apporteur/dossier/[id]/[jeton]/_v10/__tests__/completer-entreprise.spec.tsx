// @vitest-environment node
// « Compléter » dans la carte d'une entreprise (lot 10-C3) : éteint = rien, les cinq états, l'action.
// Rendu serveur, données FICTIVES.
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const ID = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
const P = "11111111-1111-4111-8111-111111111111";
const h = vi.hoisted(() => ({
  cookie: undefined as string | undefined,
  pose: [] as Array<[string, string]>,
  lecturesComplements: 0,
  lignes: [] as Array<{
    presentationId: string;
    type: string;
    statut: string;
    emisLe?: Date | null;
    acquitteLe: Date | null;
    resultat?: string | null;
  }>,
  proposer: vi.fn(),
  emprunt: vi.fn(async () => null as string | null),
}));

vi.mock("server-only", () => ({}));
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: () => (h.cookie ? { value: h.cookie } : undefined),
    set: (n: string, v: string) => h.pose.push([n, v]),
  }),
}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: () => {} }),
  useParams: () => ({}),
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
  redirect: (url: string) => {
    throw new Error(`REDIRECT ${url}`);
  },
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    apporteurReseau: { findFirst: async () => ({ id: ID }) },
    presentationEntreprise: { findMany: async () => [{ id: P }] },
    presentationComplement: {
      findMany: async () => {
        h.lecturesComplements++;
        return h.lignes;
      },
    },
  },
}));
vi.mock("@/features/apporteurs-reseau/declaration-entreprise", () => ({
  lireDeclarationsDe: async () => [
    {
      id: P,
      denomination: "Entreprise Fictive",
      recueAt: new Date("2027-01-05T10:00:00Z"),
      etat: "reservee",
      jusquAu: new Date("2027-03-05T10:00:00Z"),
      prestation: null,
      horsGrille: false,
    },
  ],
}));
vi.mock("@/features/apporteurs-reseau/completer/complements", async (orig) => {
  const vrai = await orig<typeof import("@/features/apporteurs-reseau/completer/complements")>();
  return { ...vrai, proposerComplement: h.proposer };
});
vi.mock("@/features/apporteurs-reseau/prestation-presentation", () => ({
  lireCommissionsDesPresentations: async () => new Map(),
}));
vi.mock("@/features/apporteurs-reseau/donnees", () => ({
  lireDossierParLien: async (_id: string, jeton: string) =>
    jeton === "bon" ? { id: ID, statut: "signe", restreint: false } : null,
}));
vi.mock("@/features/apporteurs-reseau/design-v10/interrupteur-espace-v10", () => ({
  espaceV10Pour: () => true,
}));
vi.mock("@/features/apporteurs-reseau/signature", () => ({ etatDeLaPage: () => "signe" }));
vi.mock("@/features/apporteurs-reseau/emprunt/garde-acte", () => ({
  refusActeEnEmprunt: h.emprunt,
}));
vi.mock("../../demandes/lecture", () => ({ fenetreRappelAllumee: async () => false }));
vi.mock("../../demandes/garde-lecture", () => ({
  gardeAllumee: async () => false,
  existeDemandeAppel: async () => false,
}));
vi.mock("../../demandes/lecture-accueil-appel", () => ({
  lireAccueilAppel: async () => ({ rubrique: false }),
}));
vi.mock("../../EspaceCadre", () => ({
  EspaceCadre: ({ children }: { children: React.ReactNode }) => <main>{children}</main>,
}));
vi.mock("@sentry/nextjs", () => ({ captureException: vi.fn() }));

import { VueEntreprisesV10 } from "../VueEntreprisesV10";
import { proposerComplementAction } from "../entreprises/completer-action";
import { lireRetourComplement } from "../entreprises/textes-completer";

const rendre = async (mode: "apporteur" | "console" = "apporteur") =>
  renderToStaticMarkup(
    await VueEntreprisesV10({
      dossier: { id: ID, prenom: "Camille", statut: "signe", restreint: false } as never,
      contexte:
        mode === "apporteur"
          ? { mode, id: ID, jeton: "bon", base: "/b" }
          : ({ mode, id: ID, base: "/c" } as never),
    }),
  );

const retour = (issue: "envoye" | "erreur", message: string, valeur = "") =>
  JSON.stringify({ presentation: P, issue, message, type: "ville", valeur });

beforeEach(() => {
  Object.assign(h, { cookie: undefined, lecturesComplements: 0, lignes: [] });
  h.pose.length = 0;
  h.proposer.mockReset().mockResolvedValue({ ok: true });
  h.emprunt.mockReset().mockResolvedValue(null);
  vi.stubEnv("APPORTEUR_COMPLETER_ENABLED", "true");
});
afterEach(() => vi.unstubAllEnvs());

describe("éteint : rien ne change", () => {
  it("aucune lecture, aucun bloc, et le même rendu même avec un cookie resté là", async () => {
    vi.stubEnv("APPORTEUR_COMPLETER_ENABLED", "");
    const sans = await rendre();
    h.cookie = retour("envoye", "Merci.");
    expect(await rendre()).toBe(sans);
    expect(sans).not.toContain("Compléter");
    expect(h.lecturesComplements).toBe(0);
  });
  it("console : jamais de saisie", async () => {
    expect(await rendre("console")).not.toContain("data-completer");
  });
});

describe("les cinq états", () => {
  it("vide : la phrase et le formulaire, replié", async () => {
    const html = await rendre();
    expect(html).toContain("Vous n&#x27;avez encore rien proposé");
    expect(html).toContain(`data-completer="${P}"`);
    expect(html).not.toContain('open=""');
  });
  it("chargement : sans JavaScript, l'attente est dite au bouton", async () => {
    const html = await rendre();
    expect(html).toContain(`aria-describedby="completer-attente-${P}"`);
    expect(html).toContain("n&#x27;appuyez qu&#x27;une fois");
  });
  it("erreur : message en alerte, saisie gardée, carte et bloc dépliés", async () => {
    h.cookie = retour("erreur", "Commune inconnue.", "Grenobl");
    const html = await rendre();
    expect(html).toMatch(/role="alert"[^>]*>Commune inconnue\./);
    expect(html).toContain('value="Grenobl"');
    expect(html.match(/open=""/g)).toHaveLength(2);
  });
  it("envoyé : confirmation et proposition en vérification", async () => {
    h.cookie = retour("envoye", "Merci.");
    h.lignes = [{ presentationId: P, type: "ville", statut: "propose", acquitteLe: null }];
    const html = await rendre();
    expect(html).toMatch(/role="status"[^>]*>Merci\./);
    expect(html).toContain("Ville : en cours de vérification");
  });
  it("fichier des entreprises pas encore atteint : validé, pas encore transmis", async () => {
    // `emisLe` seul : un essai sans réponse, ou refusé par le CRM.
    h.lignes = [
      { presentationId: P, type: "ville", statut: "valide", emisLe: new Date(), acquitteLe: null },
    ];
    expect(await rendre()).toContain("pas encore transmis");
    h.lignes = [
      {
        presentationId: P,
        type: "ville",
        statut: "valide",
        acquitteLe: new Date(),
        resultat: "entreprise_rapprochee:1_rempli_0_proposee",
      },
    ];
    expect(await rendre()).toContain("validé et transmis");
  });
});

const envoyer = (jeton = "bon") => {
  const f = new FormData();
  for (const [k, v] of Object.entries({
    id: ID,
    jeton,
    presentation: P,
    type: "ville",
    valeur: "Lyon",
  }))
    f.set(k, v);
  return proposerComplementAction(f);
};
const rappel = () => lireRetourComplement(h.pose[0]?.[1]);

describe("l'action", () => {
  it("l'identité vient du lien ; la réponse revient sans la valeur dans l'adresse", async () => {
    await expect(envoyer()).rejects.toThrow(
      `REDIRECT /apporteur/dossier/${ID}/bon/entreprises#completer-${P}`,
    );
    expect(h.proposer).toHaveBeenCalledWith({
      apporteurId: ID,
      presentationId: P,
      type: "ville",
      valeur: "Lyon",
    });
    expect(rappel()).toMatchObject({ issue: "envoye", valeur: "" });
  });
  it("session d'emprunt : refus, rien n'est proposé", async () => {
    h.emprunt.mockResolvedValueOnce("Refusé en emprunt.");
    await expect(envoyer()).rejects.toThrow("REDIRECT");
    expect(h.emprunt).toHaveBeenCalledWith(ID, "bon", "complement_entreprise");
    expect(h.proposer).not.toHaveBeenCalled();
    expect(rappel()).toMatchObject({ issue: "erreur", message: "Refusé en emprunt." });
  });
  it("panne : message neutre, saisie gardée", async () => {
    h.proposer.mockRejectedValueOnce(new Error("détail interne"));
    await expect(envoyer()).rejects.toThrow("REDIRECT");
    expect(rappel()).toMatchObject({ issue: "erreur", valeur: "Lyon" });
    expect(h.pose[0]![1]).not.toContain("détail interne");
  });
  it("lien faux ou fonction éteinte : 404, rien n'est proposé", async () => {
    await expect(envoyer("faux")).rejects.toThrow("NEXT_NOT_FOUND");
    vi.stubEnv("APPORTEUR_COMPLETER_ENABLED", "");
    await expect(envoyer()).rejects.toThrow("NEXT_NOT_FOUND");
    expect(h.proposer).not.toHaveBeenCalled();
  });
  it("un cookie de forme inattendue est ignoré", () => {
    for (const x of [undefined, "", "{", "[]", '{"issue":"envoye"}', "null"])
      expect(lireRetourComplement(x)).toBeNull();
  });
});
