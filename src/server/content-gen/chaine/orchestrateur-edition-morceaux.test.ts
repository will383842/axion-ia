/**
 * Après la dernière vérification ciblée : une phrase douteuse ne retient plus tout l'article.
 * Vérificateur, vérification ciblée et réparation sont les VRAIS ; les autres rôles sont simulés.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("./roles/strateg-brief", async (original) => ({
  ...(await original<object>()),
  strategeBrief: vi.fn(),
}));
vi.mock("./roles/collecteur-faits", async (original) => ({
  ...(await original<object>()),
  collecterFaits: vi.fn(),
}));
vi.mock("./roles/redacteur", async (original) => ({
  ...(await original<object>()),
  redigerArticle: vi.fn(),
  reecrireSections: vi.fn(),
}));
vi.mock("./roles/expert-critique", async (original) => ({
  ...(await original<object>()),
  critiquerArticle: vi.fn(),
}));
vi.mock("./roles/editeur-forme", () => ({ editerForme: vi.fn() }));

import { lancerContenu, type Besoin, type PortsChaine } from "./orchestrateur";
import { CRITERES_BLOQUANTS } from "./codes-refus";
import { strategeBrief } from "./roles/strateg-brief";
import { collecterFaits } from "./roles/collecteur-faits";
import { redigerArticle } from "./roles/redacteur";
import { critiquerArticle } from "./roles/expert-critique";
import { editerForme } from "./roles/editeur-forme";

const CNIL =
  "Pour un sous-traitant de la vallée de l'Arve, la recommandation de la CNIL change le choix d'outil : un plan client sous accord de confidentialité ne doit passer que par un compte professionnel sans réutilisation des données.";
const GAIN = "Le gain visé est du chiffre d'affaires en plus, à effectif égal.";
const URL_SOURCE = "https://www.cnil.fr/fr/recommandation";
const EXTRAIT = "La CNIL publie des recommandations sur l'usage des outils par les entreprises";
const REMPLISSAGE = "Relisez chaque ligne avant de répondre. ".repeat(50).trim();
const apport = (type: string, p: string) => `<!--apport:${type}--><p>${p}</p><!--/apport-->`;
const EXEMPLE = apport("A", "Prenez une demande de prix et relisez chaque ligne avec l'atelier.");
const CHIFFRE = apport("B", "Notez chaque semaine les demandes restées sans réponse.");

const article = (bodyHtml: string) => ({
  directAnswer: "Une réponse courte et simple.",
  bodyHtml: `<h2>Choisir son outil</h2>${bodyHtml}<p>${REMPLISSAGE}</p>`,
  faq: [],
  h1DansSortieBrute: false,
});

let appels: { complet: number; cible: number };
let nuancee: string | null;

beforeEach(() => {
  appels = { complet: 0, cible: 0 };
  nuancee = null;
  vi.stubEnv("CONTENT_CHAINE_EDITORIALE", "true");
  for (const r of ["STRATEG", "COLLECTEUR", "REDACTEUR", "EXPERT", "VERIFICATEUR", "EDITEUR"])
    vi.stubEnv(`CONTENT_CHAINE_ROLE_${r}`, "true");
  vi.mocked(strategeBrief).mockResolvedValue({
    verdict: "brief_pret",
    brief: { motCle: "outil", intention: "information", questions: [] },
    structure: {
      h1: "Comment choisir son outil ?",
      lecteur: { profil: "pme", metier: "services" },
      faitsACollecter: [],
      planHn: [{ type: "reponse", intitule: "Choisir son outil" }],
      gabaritCible: "guide",
      liensInternes: [],
      fourchetteMots: { min: 1, max: 3000 },
      faqPrevue: [],
      angleUnique: "a",
    },
    relectureHumaineObligatoire: false,
  } as never);
  vi.mocked(collecterFaits).mockResolvedValue({
    verdict: "dossier_complet",
    faits: [
      {
        enonce: "La CNIL publie des recommandations.",
        extrait: EXTRAIT,
        url: URL_SOURCE,
        editeur: "CNIL",
        datePublication: "2026-03-10",
        confiance: "haute",
      },
    ],
  } as never);
  vi.mocked(critiquerArticle).mockResolvedValue({
    verdict: "ok",
    corrections: [],
    notes: { q3: 5 },
  } as never);
});
afterEach(() => vi.unstubAllEnvs());

/** `edite` : le texte rendu par l'éditeur (absent : inchangé). */
async function lancer(bodyHtml: string, edite?: string) {
  const a = article(bodyHtml);
  vi.mocked(redigerArticle).mockResolvedValue({
    verdict: "redige",
    article: a,
    problemes: [],
  } as never);
  vi.mocked(editerForme).mockImplementation((async (e: { article: unknown }) => ({
    verdict: "edite",
    article: edite === undefined ? e.article : article(edite),
    motifRejet: null,
    rejetsPartiels: [{ section: 0, motif: "chiffres_modifies" }],
    renvoiR4: [],
    problemesResiduels: [],
  })) as never);
  const ports: PortsChaine = {
    appel: async (req) => {
      if (req.outils !== undefined) {
        appels.complet += 1;
        return {
          texte: JSON.stringify({
            affirmations:
              nuancee === null
                ? []
                : [
                    {
                      affirmation: nuancee,
                      section: 0,
                      verdict: "a_nuancer",
                      remarque: "La source ne dit pas cela.",
                      sourceUrl: URL_SOURCE,
                      extrait: EXTRAIT,
                    },
                  ],
          }),
          coutUsd: 0.1,
          sources: [],
        };
      }
      // Correction ciblée d'avant l'éditeur (correction-ciblee.spec.ts) : muette ici, donc sautée.
      if (req.user.includes('source="phrase-1"')) return { texte: "", coutUsd: 0, sources: [] };
      appels.cible += 1;
      return { texte: JSON.stringify({ phrases: [] }), coutUsd: 0.05, sources: [] };
    },
    maintenant: () => new Date("2026-12-31T00:00:00Z"),
    urlSite: "https://axion-ia.com",
    urlCouvrante: () => null,
    pageProprietaire: () => null,
    testerLien: async (url) => ({ statut: 200, urlFinale: url }),
    appelerPorte: async () => ({
      etat: "ok",
      coutUsd: 0,
      sortie: {
        versionPorte: "t",
        verdict: "publiable",
        note: 95,
        criteres: CRITERES_BLOQUANTS.map(
          (id) => ({ id, etat: "ok", preuve: "", raison: "" }) as never,
        ),
      },
    }),
    enregistrerRefus: async () => undefined,
    journaliser: async () => undefined,
    deposerEnRelecture: async () => undefined,
  };
  const r = await lancerContenu({ contenuId: "c1", strateg: {} } as unknown as Besoin, ports);
  if (r.issue !== "a_relire") throw new Error(`issue ${JSON.stringify(r)}`);
  return r.contenu;
}

describe("après la dernière vérification ciblée", () => {
  it("6 : phrase à nuancer encore douteuse, seule dans son apport : le bloc entier part", async () => {
    nuancee = CNIL;
    const c = await lancer(EXEMPLE + CHIFFRE + apport("C", CNIL));
    expect(c.article.bodyHtml).not.toContain("vallée de l'Arve");
    expect(c.article.bodyHtml).not.toContain("apport:C");
    expect(c.article.bodyHtml).toContain("apport:A");
    expect(c.article.bodyHtml).toContain("apport:B");
    expect(c.correctionsARelire?.map((x) => x.probleme)).toContain("phrase_retiree");
    expect(c.correctionsARelire?.some((x) => x.probleme.startsWith("affirmation_a_"))).toBe(false);
    // La règle ne change pas : une phrase retirée impose la relecture.
    expect(c.relectureObligatoire).toBe(true);
    // 9 : aucun appel de plus.
    expect(appels).toEqual({ complet: 1, cible: 1 });
  });

  it("6 bis : s'il ne restait qu'un apport, la phrase reste et part en relecture", async () => {
    nuancee = CNIL;
    const c = await lancer(EXEMPLE + apport("C", CNIL));
    expect(c.article.bodyHtml).toContain("vallée de l'Arve");
    expect(c.relectureObligatoire).toBe(true);
    expect(c.correctionsARelire?.some((x) => x.nature === "doute")).toBe(true);
    expect(c.correctionsARelire?.map((x) => x.probleme)).not.toContain("phrase_retiree");
  });

  it.each([
    ["seule puce de sa liste", `<ul><li><!--apport:C-->${CNIL}<!--/apport--></li></ul>`],
    ["annoncée juste avant", `<p>Voici l'angle à retenir :</p>${apport("C", CNIL)}`],
  ])("6 ter : apport %s : la phrase reste et part en relecture", async (_n, bloc) => {
    nuancee = CNIL;
    const c = await lancer(EXEMPLE + CHIFFRE + bloc);
    expect(c.article.bodyHtml).toContain(bloc);
    expect(c.relectureObligatoire).toBe(true);
    expect(c.correctionsARelire?.some((x) => x.nature === "doute")).toBe(true);
  });

  it("7 : phrase jamais reprochée par le vérificateur complet : gardée, simple note", async () => {
    const c = await lancer(`<p>${GAIN}</p>`);
    expect(c.article.bodyHtml).toContain(GAIN);
    const avis = c.correctionsARelire?.filter((x) => x.verification?.affirmation === GAIN);
    expect(avis).toHaveLength(1);
    expect(avis![0]!.nature).toBeUndefined();
    expect(appels).toEqual({ complet: 1, cible: 1 });
  });

  it("phrase neuve de l'éditeur douteuse : le bloc d'origine revient", async () => {
    const origine = "<p>Relisez le plan avant de répondre.</p>";
    const c = await lancer(
      origine,
      "<p>Relisez le plan avant de répondre. La loi impose cette relecture à chaque atelier.</p>",
    );
    expect(c.article.bodyHtml).toContain(origine);
    expect(c.article.bodyHtml).not.toContain("La loi impose");
  });

  it("phrase reprochée revenue avec son bloc : l'avis reste, même s'il vise deux blocs", async () => {
    const un = "Un plan client passe par un compte professionnel.";
    const deux = "Un accord de confidentialité couvre chaque plan.";
    nuancee = `${un} ${deux}`;
    const suite = "Gardez la fiche de réglage du moule près de la presse.";
    const c = await lancer(
      `<p>${un} ${suite} Rangez les plans par client.</p><p>${deux} Notez la date du devis.</p>`,
      `<p>${suite} La loi impose cette relecture à chaque atelier. Rangez les plans par client.</p><p>Notez la date du devis.</p>`,
    );
    expect(c.article.bodyHtml).toContain(un);
    expect(c.correctionsARelire?.some((x) => x.verification?.affirmation === nuancee)).toBe(true);
  });

  it("les morceaux non gardés sont notés, sans avis pour le relecteur", async () => {
    const c = await lancer("<p>Relisez le plan avant de répondre.</p>");
    const note = c.correctionsARelire?.find((x) => x.probleme === "chiffres_modifies");
    expect(note).toMatchObject({ section: 0, demandeePar: "editeur" });
    expect(note?.nature).toBeUndefined();
  });
});
