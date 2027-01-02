// DS-5 (liste et formulaire repris par DS-6 : cartes groupées, feuille) : « Mes entreprises » (onglets, bande de résumé) et « Demandes reçues » dans le nouveau design.
// Rendu serveur, sans navigateur. Les pages sont appelées avec l'interrupteur V10 allumé.
import { renderToReadableStream, renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const h = vi.hoisted(() => ({
  annuaire: true,
  dossier: null as Record<string, unknown> | null,
  declarations: [] as Array<{ id: string; etat: string; denomination: string }>,
  fenetre: true,
  challenges: false,
  carnet: false,
  listeProps: [] as Array<{ declarations: Array<{ id: string }> }>,
  lireDeclarations: vi.fn(),
  lireDemandes: vi.fn(),
}));
vi.mock("next/navigation", () => ({
  useParams: () => ({}),
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
}));
vi.mock("@/app/apporteur/dossier/[id]/[jeton]/lire-dossier-ou-accueil", () => ({
  lireDossierOuAccueil: vi.fn(async (_id: string, jeton: string) =>
    jeton === "jeton-valide" ? h.dossier : null,
  ),
}));
vi.mock("@/features/apporteurs-reseau/declaration-entreprise", () => ({
  lireDeclarationsDe: (...a: unknown[]) => h.lireDeclarations(...a),
}));
vi.mock("../annuaire/echanges", async (original) => ({
  ...(await original<typeof import("../annuaire/echanges")>()),
  lireEchanges: vi.fn(async () => []),
}));
vi.mock("@/features/apporteurs-reseau/carnet/ouverture", () => ({
  carnetOuvertPour: vi.fn(async () => h.carnet),
}));
vi.mock("@/features/apporteurs-reseau/contrat-en-vigueur-parmi", () => ({
  contratEnVigueurParmi: vi.fn(async () => h.annuaire),
}));
vi.mock("@/features/apporteurs-reseau/prestation-presentation", () => ({
  lireCommissionsDesPresentations: vi.fn(async () => new Map()),
}));
vi.mock("@/features/apporteurs-reseau/interrupteur-mes-commissions", () => ({
  mesCommissionsActive: () => true,
}));
vi.mock("@/features/apporteurs-reseau/interrupteur-challenges-espace", () => ({
  challengesEspaceActifs: () => h.challenges,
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
  ListeDeclarations: (p: { declarations: Array<{ id: string }> }) => {
    h.listeProps.push(p);
    return <ul id="liste-mock">{p.declarations.map((d) => `<${d.id}>`).join("")}</ul>;
  },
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
  fenetreRappelAllumee: vi.fn(async () => h.fenetre),
  lireDemandesPourEspace: (...a: unknown[]) => h.lireDemandes(...a),
}));

import { JETON_EMPRUNT } from "@/features/apporteurs-reseau/emprunt/jeton-emprunt";
import type { EtatDeclaration } from "@/features/apporteurs-reseau/declaration-regles";
import { formulesInterdites } from "@/features/apporteurs-reseau/challenge-textes-interdits";

import DemandesPage from "../../demandes/page";
import EntreprisesPage from "../../entreprises/page";
import { VueEchanges } from "../annuaire/VueEchanges";
import { VueTrouver } from "../annuaire/VueTrouver";
import { OngletsEntreprises } from "../entreprises/OngletsEntreprises";
import { grouperDeclarations } from "../entreprises/BandeResume";
import { TEXTES_ENTREPRISES } from "../textes-v10/entreprises";
import { VueDemandesV10 } from "../VueDemandesV10";
import { VueEntreprisesV10 } from "../VueEntreprisesV10";

const ID = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
const AUTRE = "0a0a0a0a-1111-4222-8333-444444444444";
const JETON = "jeton-valide";
const BASE = `/apporteur/dossier/${ID}/${JETON}`;
const BASE_CONSOLE = "/fr/console/apporteurs/x/espace";

const decl = (id: string, etat: string, denomination = `Entreprise ${id}`) => ({
  id,
  denomination,
  recueAt: new Date("2026-11-02T10:00:00Z"),
  etat,
  jusquAu: null,
  prestation: null,
});
const JEU = [
  decl("a", "a_l_etude"),
  decl("b", "sans_reponse"),
  decl("c", "en_attente"),
  decl("d", "reservee"),
  decl("e", "confirmee"),
  decl("f", "expiree"),
  decl("g", "non_disponible"),
];

const dossier = {
  id: ID,
  statut: "signe",
  prenom: "Camille",
  restreint: false,
  regleAttribution: null,
  contratDepuis2_8: true,
};
const ctxApporteur = { mode: "apporteur" as const, id: ID, jeton: JETON, base: BASE };
const ctxConsole = { mode: "console" as const, id: ID, base: BASE_CONSOLE };

const texte = (x: string) =>
  x
    .replace(/<[^>]+>/g, " ")
    .replace(/&#x27;|&#39;/g, "'")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ");

const cartes = (html: string) => [...html.matchAll(/data-carte="([^"]+)"/g)].map((m) => m[1]);

/** Annuaire allumé, le cadre lit l'ouverture : il se rend en flux, pas d'un seul coup. */
const rendre = async (el: React.ReactElement) => {
  const flux = await renderToReadableStream(el);
  await flux.allReady;
  return (await new Response(flux).text()).replace(/<!-- -->/g, "");
};

const vue = async (etat?: string, ctx: typeof ctxApporteur | typeof ctxConsole = ctxApporteur) => {
  const el = await VueEntreprisesV10({
    dossier: dossier as never,
    contexte: ctx,
    etat,
    declaration: () => <div id="declaration-mock" />,
  });
  return process.env.APPORTEUR_ANNUAIRE_ENABLED === "true" ? rendre(el) : renderToStaticMarkup(el);
};

beforeEach(() => {
  vi.clearAllMocks();
  h.dossier = { ...dossier };
  h.declarations = JEU;
  h.fenetre = true;
  h.challenges = false;
  h.listeProps = [];
  h.lireDeclarations.mockImplementation(async () => h.declarations);
  h.lireDemandes.mockImplementation(async () => []);
  process.env.APPORTEUR_ESPACE_V10_ENABLED = "true";
});
afterEach(() => {
  delete process.env.APPORTEUR_ESPACE_V10_ENABLED;
  delete process.env.APPORTEUR_ESPACE_V10_PILOTES;
});

describe("regroupement et bande de résumé", () => {
  it("à suivre = à l'étude, sans réponse, en attente ; protégées = réservée, confirmée ; terminées = expirée", () => {
    const g = grouperDeclarations(JEU as unknown as Array<{ id: string; etat: EtatDeclaration }>);
    expect(g.suivre.map((d) => d.id)).toEqual(["a", "b", "c"]);
    expect(g.protegees.map((d) => d.id)).toEqual(["d", "e"]);
    expect(g.terminees.map((d) => d.id)).toEqual(["f"]);
  });

  it("les trois tuiles portent EXACTEMENT les comptes de la liste, lus en une seule lecture", async () => {
    const html = await vue();
    const t = texte(html);
    expect(t).toMatch(/3 À suivre en ce moment/);
    expect(t).toMatch(/2 Réservées/);
    expect(t).toMatch(/1 Terminées/);
    expect(h.lireDeclarations).toHaveBeenCalledTimes(1);
    // sans filtre : les cartes portent toutes les déclarations, « non disponible » comprise
    expect(cartes(html)).toEqual(["a", "b", "c", "d", "e", "f", "g"]);
  });

  it.each([
    ["suivre", ["a", "b", "c"]],
    ["protegees", ["d", "e"]],
    ["terminees", ["f"]],
  ])("?etat=%s filtre la liste côté serveur", async (etat, attendu) => {
    expect(cartes(await vue(etat))).toEqual(attendu);
  });

  it("?etat inconnu = aucun filtre", async () => {
    expect(cartes(await vue("n-importe-quoi"))).toHaveLength(7);
  });

  it("les tuiles sont des liens GET (?etat=) sous la base, sans JavaScript", async () => {
    const html = await vue();
    for (const e of ["suivre", "protegees", "terminees"])
      expect(html).toContain(`href="${BASE}/entreprises?etat=${e}"`);
    expect(html).not.toContain("<script");
    expect(html).not.toContain("onClick");
  });

  it("filtre actif : « Voir toutes mes entreprises » revient à la liste complète", async () => {
    const html = await vue("suivre");
    expect(texte(html)).toContain(TEXTES_ENTREPRISES.voirToutes);
    expect(html).toContain(`href="${BASE}/entreprises"`);
  });

  it("filtre sans résultat : une phrase, pas une liste vide muette", async () => {
    h.declarations = [decl("a", "a_l_etude")];
    const html = await vue("terminees");
    expect(texte(html)).toContain(TEXTES_ENTREPRISES.filtreVide);
  });
});

describe("onglets", () => {
  it("« Mes déclarations » et « Demandes reçues » seulement", async () => {
    const html = await vue();
    const t = texte(html);
    expect(t).toContain("Mes déclarations");
    expect(t).toContain("Demandes reçues");
    for (const absent of ["Trouver", "Ma liste", "Mes échanges"]) expect(t).not.toContain(absent);
    expect(html).toContain(`href="${BASE}/demandes"`);
  });

  it("« Mes échanges » mène à l'annuaire, réglage allumé seulement, jamais en vue administrateur ; « Trouver » n'est plus un onglet", async () => {
    const lien = `href="${BASE}/entreprises/trouver"`;
    const echanges = `href="${BASE}/entreprises/echanges"`;
    expect(await vue()).not.toContain(lien);
    expect(await vue()).not.toContain(echanges);
    vi.stubEnv("APPORTEUR_ANNUAIRE_ENABLED", "true");
    expect(await vue()).not.toContain(lien);
    expect(await vue()).toContain(echanges);
    expect(texte(await vue(undefined, ctxConsole))).not.toContain("Trouver");
    vi.unstubAllEnvs();
  });

  it("« Mes déclarations » est l'onglet actif sur cette page", () => {
    const html = renderToStaticMarkup(
      <OngletsEntreprises contexte={ctxApporteur} actif="declarations" avecDemandes />,
    );
    expect(html).toMatch(/aria-current="page"[^>]*>Mes déclarations/);
  });

  it("« Demandes reçues » absent quand equipe.fenetre_rappel est éteint", async () => {
    h.fenetre = false;
    const t = texte(await vue());
    expect(t).not.toContain("Demandes reçues");
    expect(t).toContain("Mes déclarations");
  });
});

describe("état vide et formulaire", () => {
  it("aucune déclaration : « Déclarez votre première entreprise », pas de liste", async () => {
    h.declarations = [];
    const html = await vue();
    expect(texte(html)).toContain("Déclarez votre première entreprise");
    expect(cartes(html)).toEqual([]);
  });

  it("le bouton « Déclarer une entreprise » ouvre la feuille (DS-6), le formulaire est réemployé", async () => {
    const html = await vue();
    expect(html).toMatch(/popovertarget=[^>]*>\s*Déclarer une entreprise/i);
    expect(html).toContain("declaration-mock");
  });
});

describe("vue administrateur (mode console)", () => {
  it("lecture seule : aucun formulaire, aucun bouton de déclaration, liens sous contexte.base", async () => {
    const html = await vue(undefined, ctxConsole);
    expect(html).not.toContain("<form");
    expect(html).not.toContain("declaration-mock");
    expect(html).toContain(`href="${BASE_CONSOLE}/entreprises?etat=suivre"`);
    expect(html).not.toContain("popover=");
    expect(html).not.toContain("/apporteur/dossier/");
  });
});

describe("Demandes reçues", () => {
  const demande = (sur: Record<string, unknown> = {}) => ({
    id: "11111111-1111-4111-8111-111111111111",
    creeAt: new Date("2026-12-07T09:05:00Z"),
    avecCoordonnees: true,
    ligne: {
      informe: "avec_coordonnees",
      creeAt: new Date("2026-12-07T09:05:00Z"),
      transmiseAt: new Date("2026-12-07T09:05:00Z"),
      fenetreRappelFinAt: new Date("2026-12-07T13:05:00Z"), // 14 h 05 à Paris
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
    ...sur,
  });
  const rendre = (
    demandes: unknown[] | null,
    ctx: typeof ctxApporteur | typeof ctxConsole = ctxApporteur,
  ) =>
    renderToStaticMarkup(
      <VueDemandesV10
        dossier={dossier as never}
        demandes={demandes as never}
        maintenant={new Date("2026-12-07T10:00:00Z")} // même jour : 11 h à Paris
        contexte={ctx}
      />,
    );

  it("titre « Demandes reçues », rattachée à Mes entreprises", () => {
    const html = rendre([demande()]);
    expect(texte(html)).toContain("Demandes reçues");
    // le cadre V10 allume « Mes entreprises », jamais « Ma page web »
    expect(html).toMatch(
      /aria-current="page"[^>]*href="[^"]*\/entreprises"|href="[^"]*\/entreprises"[^>]*aria-current="page"/,
    );
    expect(html).not.toMatch(/href="[^"]*\/ma-page"[^>]*aria-current="page"/);
  });

  it("« à rappeler avant 14 h 05 » à la place du décompte ; aucun « encore »", () => {
    const t = texte(rendre([demande()]));
    expect(t).toContain("À rappeler avant 14 h 05");
    expect(t).not.toMatch(/encore/i);
    expect(t).not.toMatch(/\(\s*encore/);
  });

  it("un autre jour : l'heure limite porte le jour (« demain 10 h 05 »)", () => {
    const html = rendre([
      demande({
        ligne: { ...demande().ligne, fenetreRappelFinAt: new Date("2026-12-08T09:05:00Z") },
      }),
    ]);
    expect(texte(html)).toContain("À rappeler avant demain 10 h 05");
  });

  it("aucun composant à compte à rebours (aucun JavaScript client nouveau)", () => {
    const html = rendre([demande()]);
    expect(html).not.toContain("<script");
  });

  it("« J'ai parlé au client » inchangé (formulaire existant), absent en console", () => {
    expect(rendre([demande()])).toContain("J&#x27;ai parlé au client");
    const c = rendre([demande()], ctxConsole);
    expect(c).not.toContain("J&#x27;ai parlé au client");
    expect(c).not.toContain("<form");
  });

  it("état vide et erreur", () => {
    expect(texte(rendre([]))).toContain("Aucune demande pour l'instant");
    expect(texte(rendre(null))).toContain("Un problème est survenu.");
  });
});

describe("pages : aiguillage, accès, isolation", () => {
  const params = (id = ID, jeton = JETON) => ({ params: Promise.resolve({ id, jeton }) });

  it("interrupteur allumé : la page entreprises rend le V10 ; ?etat est lu", async () => {
    const html = renderToStaticMarkup(
      await EntreprisesPage({ ...params(), searchParams: Promise.resolve({ etat: "protegees" }) }),
    );
    expect(texte(html)).toContain("À suivre en ce moment");
    expect(cartes(html)).toEqual(["d", "e"]);
  });

  it("pilote listé, interrupteur éteint : le V10 aussi ; autre apporteur : l'ancienne vue", async () => {
    delete process.env.APPORTEUR_ESPACE_V10_ENABLED;
    process.env.APPORTEUR_ESPACE_V10_PILOTES = ID;
    const v10 = renderToStaticMarkup(await EntreprisesPage(params()));
    expect(texte(v10)).toContain("À suivre en ce moment");
    process.env.APPORTEUR_ESPACE_V10_PILOTES = AUTRE;
    const ancien = renderToStaticMarkup(await EntreprisesPage(params()));
    expect(texte(ancien)).not.toContain("À suivre en ce moment");
  });

  it("la page demandes rend le V10 allumé, et lit les demandes de l'apporteur du jeton", async () => {
    const html = renderToStaticMarkup(await DemandesPage(params()));
    expect(texte(html)).toContain("Demandes reçues");
    expect(h.lireDemandes).toHaveBeenCalledWith(ID, expect.any(Date));
  });

  it("jeton de A sur l'identifiant de B : 404 neutre sur les deux pages, aucune lecture", async () => {
    await expect(EntreprisesPage(params(AUTRE, "jeton-de-a"))).rejects.toThrow("NEXT_NOT_FOUND");
    await expect(DemandesPage(params(AUTRE, "jeton-de-a"))).rejects.toThrow("NEXT_NOT_FOUND");
    expect(h.lireDeclarations).not.toHaveBeenCalled();
    expect(h.lireDemandes).not.toHaveBeenCalled();
  });

  it("demandes : fenêtre de rappel éteinte, lien bon = « pas ouverte »", async () => {
    h.fenetre = false;
    const html = renderToStaticMarkup(await DemandesPage(params()));
    expect(html.replace(/<[^>]+>/g, "")).toContain(
      "Cette page n&#x27;est pas ouverte dans votre espace.",
    );
  });

  it("mode restreint : « pas ouverte » en V10 ; non signé : « bientôt », sans rien du dossier", async () => {
    h.dossier = { ...dossier, restreint: true };
    const ferme = renderToStaticMarkup(await EntreprisesPage(params()));
    expect(ferme.replace(/<[^>]+>/g, "")).toContain(
      "Cette page n&#x27;est pas ouverte dans votre espace.",
    );
    h.dossier = { ...dossier, statut: "dossier_en_cours" };
    const html = renderToStaticMarkup(await EntreprisesPage(params()));
    expect(html).toContain("Cette page s&#x27;ouvre quand votre contrat est signé");
    expect(html).not.toContain(dossier.prenom);
  });
});

describe("challenges éteints et textes", () => {
  it("aucune trace de challenge, prime ou présentation d'un contact (interrupteur éteint)", async () => {
    const t = texte(await vue()).toLowerCase();
    for (const mot of ["challenge", "prime du mois", "présenter un contact", "règlement"])
      expect(t).not.toContain(mot);
  });

  it("les textes V10 passent les listes d'interdits (aucun décompte, aucun « ! », aucun « Axion-IA » sans .com)", () => {
    const tous = JSON.stringify(TEXTES_ENTREPRISES);
    expect(formulesInterdites(tous)).toEqual([]);
    expect(tous).not.toMatch(/[!！]|il vous reste|plus que|encore|jours restants|bravo/i);
    expect(tous).not.toMatch(/Axion-IA(?!\.com)/);
  });
});

describe("onglets nombreux", () => {
  // Corrections E (audit I9) : au téléphone, une ligne qui glisse (elle seule, pas la page).
  it("à l'ordinateur ils passent à la ligne ; au téléphone la ligne seule glisse", async () => {
    const html = await vue();
    expect(html).toContain('<ul class="flex flex-wrap gap-2 ');
    expect(html).toContain("min-[240px]:max-[767px]:overflow-x-auto");
    expect(html).not.toContain("md:flex-nowrap");
  });
});

describe("« Mon carnet » : l'onglet et l'écran suivent le contrat, pas le seul interrupteur", () => {
  afterEach(() => {
    h.carnet = false;
    vi.unstubAllEnvs();
  });

  it.each([false, true])("ouvert pour lui : %s", async (ouvert) => {
    vi.stubEnv("APPORTEUR_CARNET_ENABLED", "true");
    vi.stubEnv("APPORTEUR_ESPACE_V10_ENABLED", "true");
    h.carnet = ouvert;
    const params = Promise.resolve({ id: ID, jeton: JETON });
    const entreprises = renderToStaticMarkup(
      await EntreprisesPage({ params, searchParams: Promise.resolve({}) }),
    );
    const demandes = renderToStaticMarkup(await DemandesPage({ params }));
    expect(entreprises.includes("?vue=carnet")).toBe(ouvert);
    expect(demandes.includes("?vue=carnet")).toBe(ouvert);
    if (!ouvert) {
      const force = renderToStaticMarkup(
        await EntreprisesPage({ params, searchParams: Promise.resolve({ vue: "carnet" }) }),
      );
      expect(force).not.toContain('id="carnet"');
    }
  });

  it("en « agir comme lui », le carnet reste fermé, même demandé par l'adresse", async () => {
    h.carnet = true;
    const rendu = async (vueDemandee?: string) =>
      renderToStaticMarkup(
        await VueEntreprisesV10({
          dossier: dossier as never,
          contexte: { ...ctxApporteur, jeton: JETON_EMPRUNT },
          vue: vueDemandee,
        }),
      );
    expect(await rendu("carnet")).toBe(await rendu());
  });
});

describe("les mêmes onglets sur les cinq écrans", () => {
  afterEach(() => {
    h.carnet = false;
    vi.unstubAllEnvs();
  });
  const onglets = (html: string) =>
    texte(html.match(/<nav aria-label="[^"]*"[^>]*data-onglets[\s\S]*?<\/nav>/)?.[0] ?? "").trim();
  const params = Promise.resolve({ id: ID, jeton: JETON });
  const commun = { dossier: dossier as never, contexte: ctxApporteur };

  it("annuaire et carnet ouverts : les quatre, partout, dans le même ordre", async () => {
    vi.stubEnv("APPORTEUR_ANNUAIRE_ENABLED", "true");
    vi.stubEnv("APPORTEUR_ESPACE_V10_ENABLED", "true");
    h.carnet = true;
    const ecrans = await Promise.all(
      [
        await VueEntreprisesV10(commun),
        await VueEntreprisesV10({ ...commun, vue: "carnet" }),
        await VueEchanges({ ...commun, jeton: JETON }),
        await DemandesPage({ params }),
      ].map(async (e) => onglets(await rendre(e))),
    );
    expect(ecrans).toEqual(
      Array(4).fill("Mes déclarations Mes échanges Demandes reçues Mon carnet"),
    );
    // « Trouver » est au menu : sa page ne porte plus les onglets de « Mes entreprises ».
    const trouver = await VueTrouver({ ...commun, jeton: JETON, recherche: null, fiche: null });
    expect(onglets(await rendre(trouver))).toBe("");
  });

  it("contrat d'avant la 2.13 : ni « Trouver » ni « Mes échanges », nulle part", async () => {
    vi.stubEnv("APPORTEUR_ANNUAIRE_ENABLED", "true");
    vi.stubEnv("APPORTEUR_ESPACE_V10_ENABLED", "true");
    h.annuaire = false;
    const ecrans = await Promise.all(
      [await VueEntreprisesV10(commun), await DemandesPage({ params })].map(async (e) =>
        onglets(await rendre(e)),
      ),
    );
    h.annuaire = true;
    expect(ecrans).toEqual(Array(2).fill("Mes déclarations Demandes reçues"));
  });

  it("dossier restreint : ni « Trouver » ni « Mes échanges », qui répondraient 404", async () => {
    vi.stubEnv("APPORTEUR_ANNUAIRE_ENABLED", "true");
    const html = await rendre(
      await VueEntreprisesV10({ ...commun, dossier: { ...dossier, restreint: true } as never }),
    );
    expect(onglets(html)).toBe("Mes déclarations Demandes reçues");
  });
});
