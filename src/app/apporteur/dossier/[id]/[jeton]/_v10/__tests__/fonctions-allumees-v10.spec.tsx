// V-38 : les fonctions allumées restent joignables, V10 allumé. Chaque test SUIT le lien de l'e-mail : désinscription
// par jeton, suivi des demandes d'appel, « l'entreprise vous a répondu ». La déclaration d'entreprise est couverte
// par `accueil-v10.spec.tsx`. Données FICTIVES.
import { renderToStaticMarkup } from "react-dom/server";
import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  dossier: "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b",
  demandes: [] as unknown[],
  lectures: [] as unknown[][],
  vuesV10: 0,
  action: (nom: string) =>
    Object.assign(() => undefined, { $$FORM_ACTION: () => ({ action: `/__${nom}` }) }),
}));
vi.mock("server-only", () => ({}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: () => {} }),
  useParams: () => ({}),
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
}));
vi.mock("@/app/apporteur/dossier/[id]/[jeton]/lire-dossier-ou-accueil", () => ({
  lireDossierOuAccueil: async (...args: unknown[]) => {
    h.lectures.push(args);
    return { id: h.dossier, statut: "signe", prenom: "Camille", restreint: false };
  },
}));
vi.mock("@/features/apporteurs-reseau/interrupteur-mes-commissions", () => ({
  mesCommissionsActive: () => true,
}));
vi.mock("@/features/apporteurs-reseau/interrupteur-challenges-espace", () => ({
  challengesEspaceActifs: () => false,
}));
vi.mock("@/server/equipe/demandes/rappel-garde", () => ({ rappelGardeActif: async () => false }));
vi.mock("../../demandes/lecture", () => ({
  fenetreRappelAllumee: async () => false,
  lireDemandesPourEspace: async () => h.demandes,
}));
vi.mock("../../demandes/garde-lecture", () => ({
  gardeAllumee: async () => false,
  avecGardes: async (d: unknown[]) => d,
  existeDemandeAppel: async () => true,
  rappelAppelAllume: async () => false,
}));
vi.mock("../../demandes/appel/appel-actions", () => ({
  prendreAppel: h.action("prendre"),
  noterEssaiAppel: h.action("essai"),
  noterContactAppel: h.action("contact"),
  demanderMessageAppel: h.action("message"),
}));
vi.mock("../../actions-deconnexion", () => ({ seDeconnecterAction: h.action("sortie") }));
vi.mock("../../demandes/actions", () => ({
  formulaireRappelPersonne: h.action("r"),
  formulaireEssaiPersonne: h.action("e"),
}));
vi.mock("../../demandes/garde-actions", () => ({
  formulaireGarde: h.action("g"),
  formulaireRappelGarde: h.action("rg"),
}));
vi.mock("../VueDemandesV10", async (importOriginal) => {
  const reel = await importOriginal<typeof import("../VueDemandesV10")>();
  return {
    VueDemandesV10: (p: Parameters<typeof reel.VueDemandesV10>[0]) => {
      h.vuesV10 += 1;
      return reel.VueDemandesV10(p);
    },
  };
});
vi.mock("@/lib/rate-limit", () => ({ checkRateLimit: vi.fn(async () => ({ allowed: true })) }));
vi.mock("@/features/newsletter/actions", () => ({ unsubscribeNewsletterAction: vi.fn() }));
vi.mock("@/server/email/opposition", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/server/email/opposition")>()),
  enregistrerOpposition: vi.fn(async () => ({ ok: true, dejaOpposee: false })),
}));

import { GET, POST } from "@/app/api/unsubscribe/route";
import { urlDossier } from "@/features/apporteurs-reseau/jeton";
import { renderEmailTemplate } from "@/lib/email/templates";
import { COOKIE_DESINSCRIPTION } from "@/lib/unsubscribe-cookie";
import { enregistrerOpposition } from "@/server/email/opposition";
import { lireJetonOpposition, urlOpposition } from "@/server/email/opposition-jeton";

import DemandesPage from "../../demandes/page";

const DEMANDE = "11111111-2222-4333-8444-555555555555";
const NOW = new Date();

const demande = () => ({
  id: DEMANDE,
  creeAt: NOW,
  avecCoordonnees: true,
  ligne: { informe: "avec_coordonnees", creeAt: NOW, regime: "appel_v4" },
  emailNonRemis: false,
  entreprise: null,
  contactNom: null,
  telephone: null,
  email: null,
  ville: null,
  message: null,
  rappelSouhaite: false,
  appel: {
    etat: "offre",
    test: false,
    rappelSouhaite: false,
    fin: new Date(NOW.getTime() + 3_600_000),
    finInitiale: null,
    prolongations: 0,
    faits: { secteur: null, effectif: null, departement: null, besoin: null },
    coordonnees: null,
    messageClientAt: null,
    rendezVousAt: null,
    contact: null,
  },
});

beforeEach(() => {
  h.demandes = [demande()];
  h.lectures = [];
  h.vuesV10 = 0;
  vi.clearAllMocks();
  vi.stubEnv("APPORTEUR_ESPACE_V10_ENABLED", "true");
  vi.stubEnv("AUTH_SECRET", "secret-fictif-de-test-de-32-caracteres-au-moins");
  vi.stubEnv("NEXT_PUBLIC_SITE_URL", "https://axion-ia.com");
});
afterEach(() => vi.unstubAllEnvs());

/** Le bouton de l'e-mail, suivi jusqu'à la page : adresse, lecture du dossier, vue V10 et ancre. */
async function suivre(gabarit: string): Promise<void> {
  // Le chemin signé de `urlDossier`, sous l'hôte public : le gabarit n'ouvre qu'une adresse https.
  const lienEspace = `https://axion-ia.com${new URL(urlDossier(h.dossier, 1)!).pathname}`;
  const r = await renderEmailTemplate(gabarit as never, "fr", {
    v: 1,
    demandeId: DEMANDE,
    lienEspace,
    entreprise: "Atelier Démo",
    limite: "jeudi 17 décembre, 18 h",
    dateFin: "14 février 2027",
  });
  const href = /href="([^"]*#demande-[^"]*)"/.exec(r.html)?.[1];
  expect(href).toBeDefined();
  const url = new URL(href!);
  const [, , , id, jeton, page] = url.pathname.split("/");
  expect(page).toBe("demandes");
  const html = renderToStaticMarkup(
    await DemandesPage({ params: Promise.resolve({ id: id!, jeton: jeton! }) }),
  );
  expect(h.lectures).toEqual([[h.dossier, jeton]]);
  expect(h.vuesV10).toBe(1);
  expect(html).toContain(`id="${url.hash.slice(1)}"`);
}

describe("V10 allumé : e-mails de suivi des demandes d'appel", () => {
  it.each([
    "demande-appel-offre",
    "demande-appel-rappel-offre",
    "demande-appel-coordonnees",
    "demande-appel-attribuee",
  ])("%s : son bouton ouvre la demande dans le nouvel espace", suivre);
});

describe("V10 allumé : « l'entreprise vous a répondu »", () => {
  it("son bouton ouvre la demande dans le nouvel espace", () => suivre("demande-appel-reponse"));
});

describe("V10 allumé : désinscription par jeton", () => {
  it("le lien ouvre la page de confirmation, puis la confirmation enregistre l'opposition", async () => {
    vi.stubEnv("OPPOSITION_JETON_V2", "true");
    vi.stubEnv("OPPOSITION_JETON_SECRET", "secret-opposition-fictif-de-test-assez-long-0001");
    const adresse = "camille@exemple.invalid";
    const lien = urlOpposition(adresse);

    const ouverture = await GET(new NextRequest(lien));
    expect(ouverture.status).toBe(303);
    expect(new URL(ouverture.headers.get("location")!).pathname).toBe("/fr/desabonnement");
    expect(enregistrerOpposition).not.toHaveBeenCalled();
    const jeton = ouverture.cookies.get(COOKIE_DESINSCRIPTION)!.value;
    expect(lireJetonOpposition(jeton)).toBe(adresse);

    const confirmation = await POST(
      new NextRequest("https://axion-ia.com/api/unsubscribe", {
        method: "POST",
        headers: {
          "content-type": "application/x-www-form-urlencoded",
          cookie: `${COOKIE_DESINSCRIPTION}=${jeton}`,
        },
        body: "",
      }),
    );
    expect(confirmation.headers.get("location")).toContain("status=ok");
    expect(enregistrerOpposition).toHaveBeenCalledWith(jeton);
  });
});
