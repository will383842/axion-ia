// « Mes supports » : la carte de visite de l'apporteur. Réservée à un apporteur signé, hors mode restreint,
// interrupteur allumé ; sinon un écran « Réservé » (jamais un 404). L'aperçu ne montre que le nom complet, la
// mention, le téléphone et l'e-mail ; aucun lien vers /c/ ; téléchargements vers la route PDF.
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  dossier: null as Record<string, unknown> | null,
  actif: true,
  code: "abcdefghjk" as string | null,
  contexte: {
    pageEnLigne: true,
    palette: null as string | null,
    accordPage: "n" as "f" | "m" | "n",
  },
}));
vi.mock("server-only", () => ({}));
vi.mock("@/features/apporteurs-reseau/donnees", () => ({
  lireDossierParLien: vi.fn(async () => h.dossier),
  etatLienDossier: vi.fn(async () => "invalide"),
}));
vi.mock("next/navigation", () => ({ redirect: vi.fn() }));
vi.mock("@/features/apporteurs-reseau/interrupteur-carte-visite", () => ({
  carteVisiteActive: () => h.actif,
}));
vi.mock("@/features/apporteurs-reseau/interrupteur-mes-commissions", () => ({
  mesCommissionsActive: () => true,
}));
vi.mock("@/features/apporteurs-reseau/interrupteur-challenges-espace", () => ({
  challengesEspaceActifs: () => true,
}));
vi.mock("../actions-deconnexion", () => ({ seDeconnecterAction: async () => {} }));
vi.mock("@/features/apporteurs-reseau/carte-code", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/features/apporteurs-reseau/carte-code")>()),
  assurerCodeCarte: vi.fn(async () => h.code),
}));
vi.mock("@/features/apporteurs-reseau/carte-visite-donnees", () => ({
  lireContexteCarte: vi.fn(async () => h.contexte),
}));

import { ID_DOSSIER_EXEMPLE } from "@/features/apporteurs-reseau/jeton";

import Page, { generateMetadata } from "./page";

const ID = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
const params = (id = ID) => ({ params: Promise.resolve({ id, jeton: "jeton-valide" }) });
const rendre = async (q: Record<string, string> = {}, id = ID) =>
  renderToStaticMarkup(await Page({ ...params(id), searchParams: Promise.resolve(q) }));
/** Le contenu de la page seulement (le menu de l'espace a ses propres textes). */
const principal = (x: string): string => /<main[\s\S]*<\/main>/.exec(x)?.[0] ?? x;
const texte = (x: string) =>
  x
    .replace(/<[^>]+>/g, " ")
    .replace(/&#x27;/g, "'")
    .replace(/\s+/g, " ");

const signe = {
  id: ID,
  statut: "signe",
  restreint: false,
  prenom: "Lea",
  nom: "Marchand",
  email: "lea@exemple.test",
  telephone: "0612345678",
  siren: "SENT-SIREN-123456789",
  siret: "SENT-SIRET-12345678900011",
  adresse: "SENT-ADRESSE 12 rue du Test",
  ibanMasque: "SENT-IBAN-FR76XXXX",
  numeroTva: "SENT-TVA-FR12345678901",
  denomination: "SENT-DENOMINATION SAS",
  codeNaf: "SENT-NAF-6201Z",
  declarations: { SENT_CLE: "SENT-DECLARATION" },
};

beforeEach(() => {
  h.actif = true;
  h.dossier = { ...signe };
  h.code = "abcdefghjk";
  h.contexte = { pageEnLigne: true, palette: null, accordPage: "n" };
});

describe("accès", () => {
  it("noindex, nofollow ; le titre suit l'onglet « La Journée IA », allumé seulement", async () => {
    const titre = (vue?: string) =>
      generateMetadata({ ...params(), searchParams: Promise.resolve(vue ? { vue } : {}) });
    expect((await titre("journee-ia")).title).toEqual({ absolute: "Mes supports — Axion-IA.com" });
    vi.stubEnv("APPORTEUR_ONGLET_JOURNEE_IA_ENABLED", "true");
    vi.stubEnv("APPORTEUR_ESPACE_V10_ENABLED", "true");
    expect((await titre()).title).toEqual({ absolute: "Mes supports — Axion-IA.com" });
    const m = await titre("journee-ia");
    expect(m.title).toEqual({ absolute: "La Journée IA — Axion-IA.com" });
    expect(m.robots).toMatchObject({ index: false, follow: false });
    vi.unstubAllEnvs();
  });
  it.each([
    [
      "interrupteur éteint",
      () => void (h.actif = false),
      "Bientôt",
      "Votre contrat n'est pas en cause.",
    ],
    [
      "non signé",
      () => void (h.dossier = { ...signe, statut: "dossier_en_cours" }),
      "Réservé",
      "Cette page s'ouvre une fois votre contrat signé.",
    ],
    [
      "restreint",
      () => void (h.dossier = { ...signe, restreint: true }),
      "Réservé",
      "Votre espace est en accès limité",
    ],
    [
      "lien invalide",
      () => void (h.dossier = null),
      "Réservé",
      "Ce lien ne permet pas d'ouvrir cette page.",
    ],
  ])("écran d'accès, jamais un 404, message juste : %s", async (_n, prep, pastille, phrase) => {
    prep();
    const html = await rendre();
    expect(texte(html)).toContain(pastille);
    expect(texte(html)).toContain(phrase);
    expect(html).not.toContain("Aperçu");
    expect(html).not.toContain('data-carte="recto"');
  });
  it("page éteinte : ne dit jamais que le contrat n'est pas signé (D3)", async () => {
    h.actif = false;
    const t = texte(await rendre());
    expect(t).toContain(
      "Cette page n'est pas ouverte pour le moment. Votre contrat n'est pas en cause. Revenez dans quelques jours ; si elle reste fermée, écrivez-nous depuis la page d'aide de votre espace.",
    );
    expect(t).not.toContain("réservée aux apporteurs dont le contrat est signé");
  });
  it("lien d'exemple : message dédié", async () => {
    expect(texte(await rendre({}, ID_DOSSIER_EXEMPLE))).toContain(
      "Ceci est un lien d'exemple : cette page ne s'y ouvre pas. Ouvrez-la depuis votre propre lien personnel.",
    );
  });
  it("table absente (pas de code) : « Bientôt disponible »", async () => {
    h.code = null;
    const html = await rendre();
    expect(texte(html)).toContain("Bientôt disponible");
    expect(html).not.toContain('data-carte="recto"');
  });
});

describe("l'aperçu", () => {
  it("nom complet, mention, téléphone, e-mail ; rien d'autre", async () => {
    const html = await rendre();
    const t = texte(html);
    for (const v of [
      "Lea",
      "Marchand",
      "Collaborateur Axion-IA.com",
      "06 12 34 56 78",
      "lea@exemple.test",
    ])
      expect(t).toContain(v);
    expect(html).not.toContain("SENT");
    expect(html).not.toContain("SENT_CLE");
  });
  it("accord « f » de la page : mention au féminin, aucun choix affiché", async () => {
    h.contexte.accordPage = "f";
    const html = await rendre();
    expect(texte(html)).toContain("Collaboratrice Axion-IA.com");
    expect(html).not.toContain("data-choix-accord");
  });
  it("accord « n » : deux grands boutons, carte neutre sans choix, prune avec `accord=f`", async () => {
    const sans = await rendre();
    expect(sans).toContain('data-choix-accord="f"');
    expect(sans).toContain('data-choix-accord="m"');
    expect(sans).not.toContain("accord=m&amp;dl=1");
    const f = await rendre({ accord: "f" });
    expect(texte(f)).toContain("Collaboratrice Axion-IA.com");
    expect(f).toContain("accord=f&amp;dl=1");
    expect(f).not.toBe(sans);
  });
  it("aucun lien vers /c/ ; le QR n'est qu'une image `data:`", async () => {
    const html = await rendre();
    expect(html).not.toMatch(/href="[^"]*\/c\//);
    expect(html).toContain("data:image/svg+xml;base64,");
  });
  it("trois téléchargements (recto, verso, complet) vers la route PDF ; plus de planche", async () => {
    const html = await rendre();
    for (const f of ["recto", "verso", "complet"]) {
      expect(html).toContain(
        `/apporteur/dossier/${ID}/jeton-valide/supports/carte/pdf?format=${f}&amp;dl=1`,
      );
    }
    expect(html).not.toMatch(/planche|format=imprimeur/i);
    const t = texte(principal(html));
    for (const l of ["Télécharger le recto", "Télécharger le verso", "Télécharger recto + verso"])
      expect(t).toContain(l);
  });
  it("guide « Commander mes cartes » en 5 étapes, replié dans les conseils, sans nom d'imprimeur", async () => {
    const html = await rendre();
    const t = texte(principal(html));
    expect(t).toContain("Commander mes cartes");
    const guide = /id="guide-commande"[\s\S]*?<\/ol>/.exec(html)?.[0] ?? "";
    expect(guide.match(/<li>/g)?.length).toBe(5);
    // Les conseils sont dans un bloc replié, sous les boutons de téléchargement.
    expect(html).toMatch(/<details[^>]*data-conseils-carte[\s\S]*id="guide-commande"/);
    expect(html.indexOf('data-telechargement="complet"')).toBeLessThan(
      html.indexOf("data-conseils-carte"),
    );
    expect(t).not.toMatch(/Vistaprint|Moo\b|Printoclock|Exaprint/i);
    expect(t).not.toMatch(/CMJN|€|prix/i);
    expect(t).toContain("85 × 55 mm");
    expect(t).toContain("petite quantité");
    expect(t).toContain("tel quel");
  });
  it("aperçu : recto et verso côte à côte", async () => {
    const html = await rendre();
    expect(html).toContain('data-carte="recto"');
    expect(html).toContain('data-carte="verso"');
    expect(html).toContain("grid-cols-2");
  });
  it("pastille du QR : « Ma page web » si la page est en ligne, sinon « Axion-IA.com »", async () => {
    expect(texte(principal(await rendre()))).toContain("Ma page");
    h.contexte.pageEnLigne = false;
    expect(texte(principal(await rendre()))).not.toContain("Ma page");
  });
  it("conseils d'impression présents ; ni « ! », ni « Grenoble », ni somme", async () => {
    const t = texte(principal(await rendre()));
    expect(t).toContain("Conseils d'impression");
    expect(t).not.toMatch(/!|Grenoble|€/);
  });
});
