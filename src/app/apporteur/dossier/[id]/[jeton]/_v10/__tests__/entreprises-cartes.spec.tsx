// DS-6 : « Mes entreprises » dans le nouveau design : cartes groupées par état et feuille « Déclarer ».
// Rendu serveur, sans navigateur. Écrit AVANT le code (rouge d'abord).
import { signalerErreurReseau } from "@/features/apporteurs-reseau/signaler";
import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const h = vi.hoisted(() => ({
  declarations: [] as Array<Record<string, unknown>>,
  commissions: new Map<string, Array<Record<string, unknown>>>(),
  lireCommissions: vi.fn(),
  lireExamen: vi.fn(),
  listeAncienne: vi.fn(),
}));
vi.mock("next/navigation", () => ({
  useParams: () => ({}),
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
}));
vi.mock("@/app/apporteur/dossier/[id]/[jeton]/lire-dossier-ou-accueil", () => ({
  lireDossierOuAccueil: vi.fn(async (_id: string, jeton: string) =>
    jeton === "jeton-valide" ? { ...dossier } : null,
  ),
}));
vi.mock("@/features/apporteurs-reseau/declaration-entreprise", () => ({
  lireDeclarationsDe: vi.fn(async () => h.declarations),
}));
vi.mock("@/features/apporteurs-reseau/prestation-presentation", () => ({
  lireCommissionsDesPresentations: (...a: unknown[]) => h.lireCommissions(...a),
}));
vi.mock("@/features/apporteurs-reseau/examen-commission", () => ({
  etatExamenPresentations: (_db: unknown, ids: string[]) => h.lireExamen(ids),
}));
vi.mock("@/features/apporteurs-reseau/signaler", () => ({ signalerErreurReseau: vi.fn() }));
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
vi.mock("../../ListeDeclarations", () => ({
  ListeDeclarations: (p: unknown) => {
    h.listeAncienne(p);
    return <ul id="liste-ancienne" />;
  },
}));
vi.mock("../../demandes/lecture", () => ({
  fenetreRappelAllumee: vi.fn(async () => true),
  lireDemandesPourEspace: vi.fn(async () => []),
}));

import { formulesInterdites } from "@/features/apporteurs-reseau/challenge-textes-interdits";

import EntreprisesPage from "../../entreprises/page";
import { TEXTES_ENTREPRISES } from "../textes-v10/entreprises";
import { VueEntreprisesV10 } from "../VueEntreprisesV10";

const ID = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
const AUTRE = "0a0a0a0a-1111-4222-8333-444444444444";
const JETON = "jeton-valide";
const BASE = `/apporteur/dossier/${ID}/${JETON}`;
const BASE_CONSOLE = "/fr/console/apporteurs/x/espace";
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

const decl = (id: string, etat: string, sur: Record<string, unknown> = {}) => ({
  id,
  denomination: `Entreprise ${id}`,
  recueAt: new Date("2026-11-02T10:00:00Z"),
  etat,
  jusquAu: null,
  prestation: null,
  horsGrille: false,
  ...sur,
});
const JEU = [
  decl("a", "a_l_etude"),
  decl("b", "sans_reponse"),
  decl("c", "en_attente"),
  decl("d", "reservee", { jusquAu: new Date("2027-02-01T10:00:00Z") }),
  decl("e", "confirmee", { jusquAu: new Date("2027-04-14T10:00:00Z") }),
  decl("f", "expiree", { denomination: "Domaine des Coteaux" }),
  decl("g", "non_disponible", { denomination: "Garage du Pont" }),
];
const commission = (sur: Record<string, unknown> = {}) => ({
  id: "k1",
  montantCents: 15000,
  statut: "due",
  prestationRealiseeAt: new Date("2026-12-03T10:00:00Z"),
  autofactureNumero: null,
  palier: null,
  ...sur,
});

const texte = (x: string) =>
  x
    .replace(/<[^>]+>/g, " ")
    .replace(/&#x27;|&#39;/g, "'")
    .replace(/&amp;/g, "&")
    .replace(/ | /g, " ")
    .replace(/\s+/g, " ");

const vue = async (etat?: string, ctx: typeof ctxApporteur | typeof ctxConsole = ctxApporteur) =>
  renderToStaticMarkup(
    await VueEntreprisesV10({
      dossier: dossier as never,
      contexte: ctx,
      etat,
      declaration: () => <div id="declaration-mock" />,
    }),
  );

/** Le fragment d'un groupe : de son intertitre au suivant (ou à la fin). */
const groupe = (html: string, titre: string): string => {
  const sections = html.split(/<section[^>]*data-groupe/).slice(1);
  return sections.find((s) => s.includes(`>${titre}<`)) ?? "";
};

beforeEach(() => {
  vi.clearAllMocks();
  h.declarations = JEU;
  h.commissions = new Map();
  h.lireCommissions.mockImplementation(async () => h.commissions);
  h.lireExamen.mockImplementation(async () => ({ enExamen: new Set(), nonRetenues: new Set() }));
  process.env.APPORTEUR_ESPACE_V10_ENABLED = "true";
});
afterEach(() => {
  delete process.env.APPORTEUR_ESPACE_V10_ENABLED;
  delete process.env.APPORTEUR_ESPACE_V10_PILOTES;
});

describe("groupes par état, avec intertitres", () => {
  it("quatre groupes dans l'ordre : à suivre, protégées, terminées, non disponible", async () => {
    const html = await vue();
    const titres = [...html.matchAll(/<h2[^>]*data-intertitre[^>]*>([\s\S]*?)<\/h2>/g)].map((m) =>
      texte(m[1]!).trim(),
    );
    expect(titres).toEqual([
      "À suivre en ce moment",
      "Réservées et protégées",
      "Terminées",
      "Non disponible",
    ]);
  });

  it("chaque groupe porte ses déclarations, une carte chacune", async () => {
    const html = await vue();
    const noms = (t: string) =>
      [...groupe(html, t).matchAll(/data-carte="([^"]+)"/g)].map((m) => m[1]);
    expect(noms("À suivre en ce moment")).toEqual(["a", "b", "c"]);
    expect(noms("Réservées et protégées")).toEqual(["d", "e"]);
    expect(noms("Terminées")).toEqual(["f"]);
    expect(noms("Non disponible")).toEqual(["g"]);
  });

  it("l'ancienne liste n'est plus rendue en V10 ; une seule lecture des déclarations", async () => {
    await vue();
    expect(h.listeAncienne).not.toHaveBeenCalled();
  });

  it("un groupe vide n'a pas d'intertitre", async () => {
    h.declarations = [decl("a", "a_l_etude")];
    const t = texte(await vue());
    expect(t).toContain("À suivre en ce moment");
    expect(t).not.toContain("Non disponible");
    expect(t).not.toMatch(/Terminées[^0-9]*Terminées/);
  });

  it.each([
    ["suivre", ["a", "b", "c"]],
    ["protegees", ["d", "e"]],
    ["terminees", ["f"]],
  ])("?etat=%s : seul ce groupe est rendu, jamais « Non disponible »", async (etat, ids) => {
    const html = await vue(etat);
    expect([...html.matchAll(/data-carte="([^"]+)"/g)].map((m) => m[1])).toEqual(ids);
    expect(html).not.toContain('data-carte="g"');
  });
});

describe("la carte", () => {
  it("commission due mais suspendue : le mot, jamais le montant", async () => {
    h.commissions = new Map([
      ["f", [commission({ id: "k9", montantCents: 70_000, statut: "due", suspendue: true })]],
    ]);
    const t = texte(groupe(await vue(), "Terminées"));
    expect(t).toContain("Commission suspendue");
    expect(t).not.toContain("Commission due");
    expect(t).not.toContain("700");
  });

  it("pastille d'initiales (décorative), nom de l'entreprise, état en mot ET en forme", async () => {
    const html = await vue();
    const carte = groupe(html, "Terminées");
    expect(carte).toContain(">DD<");
    expect(carte).toMatch(/aria-hidden="true"[^>]*>DD</);
    expect(texte(carte)).toContain("Domaine des Coteaux");
    // forme (icône SVG) + mot : jamais la couleur seule
    const aSuivre = groupe(html, "À suivre en ce moment");
    expect(aSuivre).toContain("<svg");
    expect(texte(aSuivre)).toContain("Reçue, en vérification");
    expect(texte(groupe(html, "Réservées et protégées"))).toContain("Protégée");
    expect(texte(groupe(html, "Réservées et protégées"))).toContain("Réservée");
  });

  it("« Réservée jusqu'au <date> » et « Protégée jusqu'au <date> » ; sans jours restants lus, aucun décompte", async () => {
    const t = texte(await vue());
    expect(t).toContain("Réservée jusqu'au 1 février 2027");
    expect(t).toContain("Protégée jusqu'au 14 avril 2027");
    expect(t).not.toMatch(/encore \d|plus que|jours? restants?/i);
  });

  it("l'action principale mène au détail (sans JavaScript)", async () => {
    const html = await vue();
    expect(texte(html)).toContain("Voir le détail");
    expect(html).toContain("<details");
    expect(html).not.toContain("<script");
    expect(html).not.toContain("onClick");
  });

  it("le détail reprend la date de déclaration, et la prestation pour un contrat antérieur à 2.8", async () => {
    h.declarations = [
      decl("p", "confirmee", {
        jusquAu: new Date("2027-04-14T10:00:00Z"),
        prestation: { etat: "en_attente" },
        horsGrille: true,
      }),
    ];
    const html = await renderToStaticMarkup(
      await VueEntreprisesV10({
        dossier: { ...dossier, contratDepuis2_8: false } as never,
        contexte: ctxApporteur,
        declaration: () => null,
      }),
    );
    const t = texte(html);
    expect(t).toContain("Déclarée le 2 novembre 2026");
    expect(t).toContain("Prestation commandée, en attente de réalisation");
    expect(t).toContain("hors grille");
    // contrat 2.8 : aucune ligne de prestation
    expect(texte(await vue())).not.toContain("Prestation commandée");
  });

  it("aucun numéro SIREN ou SIRET dans le rendu", async () => {
    expect(await vue()).not.toMatch(/\b\d{9}\b|\b\d{14}\b/);
  });
});

describe("parité avec ListeDeclarations : une seule phrase d'état datée (la PR 3435 et la PR 3506)", () => {
  it("Terminée le <date> : rangée dans « Terminées », jamais « Terminée jusqu'au »", async () => {
    h.declarations = [decl("t", "terminee", { jusquAu: new Date("2027-03-05T10:00:00Z") })];
    const html = await vue();
    expect(texte(groupe(html, "Terminées"))).toContain("Terminée le 5 mars 2027");
    expect(texte(html)).not.toMatch(/Terminée jusqu'au/);
  });

  it("Protégée, à vous jusqu'au <date> : rangée dans « Protégées »", async () => {
    h.declarations = [decl("v", "validee", { jusquAu: new Date("2027-03-05T10:00:00Z") })];
    const html = await vue();
    expect(texte(groupe(html, "Réservées et protégées"))).toContain(
      "Protégée, à vous jusqu'au 5 mars 2027",
    );
  });

  it("Expirée : jamais « Expirée jusqu'au », jamais de date future sans réservation", async () => {
    h.declarations = [
      decl("x", "expiree", { jusquAu: new Date("2026-10-05T10:00:00Z") }),
      decl("y", "expiree", { jusquAu: null }),
    ];
    const t = texte(await vue());
    expect(t).toContain("Expirée le 5 octobre 2026");
    expect(t).not.toMatch(/Expirée jusqu'au/);
    const carteY = /data-carte="y"[\s\S]*?<\/details>/.exec(await vue())?.[0] ?? "";
    expect(texte(carteY)).not.toMatch(/jusqu'au|\b2027\b/);
  });

  it("la phrase est écrite UNE fois par carte (pas de mot d'état répété avant la date)", async () => {
    const t = texte(
      groupe(await vue(), "À suivre en ce moment") + groupe(await vue(), "Réservées et protégées"),
    );
    expect((t.match(/Réservée(?!s)/g) ?? []).length).toBe(1); // « Réservées » est l'intertitre
  });

  it("les terminées et validées comptent dans la bande de résumé et le filtre ?etat=", async () => {
    h.declarations = [
      decl("t", "terminee", { jusquAu: new Date("2027-03-05T10:00:00Z") }),
      decl("v", "validee", { jusquAu: new Date("2027-03-05T10:00:00Z") }),
    ];
    expect(
      [...(await vue("terminees")).matchAll(/data-carte="([^"]+)"/g)].map((m) => m[1]),
    ).toEqual(["t"]);
    expect(
      [...(await vue("protegees")).matchAll(/data-carte="([^"]+)"/g)].map((m) => m[1]),
    ).toEqual(["v"]);
  });
});

describe("« Terminées » : la commission lue du figé", () => {
  it("le montant écrit est EXACTEMENT celui de la commission enregistrée, en vert, avec le mot « Commission »", async () => {
    h.commissions = new Map([["f", [commission({ montantCents: 12345 })]]]);
    const html = await vue();
    const carte = groupe(html, "Terminées");
    expect(texte(carte)).toMatch(/Commission due\s+123,45 €/);
    expect(carte).toMatch(/text-sage[^"]*"[^>]*>[\s\S]*?123,45/);
  });

  it("jamais recalculé : aucune somme, un montant par commission vivante ; reprise et montant vide ignorés", async () => {
    h.commissions = new Map([
      [
        "f",
        [
          commission({ id: "k1", montantCents: 10000 }),
          commission({ id: "k2", montantCents: 5000 }),
          commission({ id: "k3", montantCents: 9999, statut: "reprise" }),
          commission({ id: "k4", montantCents: null }),
        ],
      ],
    ]);
    const t = texte(groupe(await vue(), "Terminées"));
    expect(t).toContain("100,00 €");
    expect(t).toContain("50,00 €");
    expect(t).not.toContain("150,00 €"); // pas de somme calculée côté écran
    expect(t).not.toContain("99,99 €");
  });

  it("IMP-12 : le montant de la commission ne se coupe jamais (nowrap)", async () => {
    h.commissions = new Map([["f", [commission({ id: "k1", montantCents: 50000 })]]]);
    const carte = groupe(await vue(), "Terminées");
    expect(carte).toMatch(/whitespace-nowrap[^>]*>Commission due 500,00 €/);
  });

  it("« due » et « versée » sont distinguées, chacune avec son montant", async () => {
    h.commissions = new Map([
      [
        "f",
        [
          commission({ id: "k1", montantCents: 10000, statut: "due" }),
          commission({ id: "k2", montantCents: 5000, statut: "versee" }),
        ],
      ],
    ]);
    const t = texte(groupe(await vue(), "Terminées"));
    expect(t).toMatch(/Commission due\s+100,00 €/);
    expect(t).toMatch(/Commission versée\s+50,00 €/);
  });

  it.each(["annulee", "a_qualifier", "en_attente_vigilance", "reprise"])(
    "statut « %s » avec un montant : le statut en toutes lettres, aucun montant",
    async (statut) => {
      h.commissions = new Map([["f", [commission({ montantCents: 77777, statut })]]]);
      const t = texte(groupe(await vue(), "Terminées"));
      expect(t).toContain(TEXTES_ENTREPRISES.commissionSansMontant[statut]!);
      expect(t).not.toMatch(/€|777/);
    },
  );

  it("sans commission : la carte « Terminées » n'écrit aucun montant", async () => {
    expect(texte(groupe(await vue(), "Terminées"))).not.toMatch(/€/);
  });

  it("« Réservées et confirmées » et « Terminées » font lire des commissions ; « À suivre » n'affiche aucun montant", async () => {
    h.commissions = new Map([
      ["a", [commission({ montantCents: 77700 })]],
      ["f", [commission({ montantCents: 12345 })]],
    ]);
    const html = await vue();
    expect(h.lireCommissions).toHaveBeenCalledWith(["d", "e", "f"]);
    expect(texte(groupe(html, "À suivre en ce moment"))).not.toMatch(/€/);
  });

  it("« Réservées et confirmées » : la commission d'une vente payée montre son montant, avec la coche", async () => {
    h.commissions = new Map([["d", [commission({ montantCents: 50_000 })]]]);
    const carte = groupe(await vue(), "Réservées et confirmées");
    expect(texte(carte)).toMatch(/Commission due\s+500,00 €/);
    expect(carte).toMatch(/text-sage[^"]*"[^>]*><svg[\s\S]*?500,00/);
    expect(h.lireExamen).toHaveBeenCalledWith(["d"]);
  });

  it.each([
    ["Réservées et confirmées", "d"],
    ["Terminées", "f"],
  ])(
    "vente en examen, « %s » : le montant sans coche ni vert, et l'examen est dit",
    async (titre, id) => {
      h.commissions = new Map([[id, [commission({ montantCents: 50_000 })]]]);
      h.lireExamen.mockImplementation(async () => ({
        enExamen: new Set([id]),
        nonRetenues: new Set(),
      }));
      const carte = groupe(await vue(), titre);
      expect(texte(carte)).toMatch(/Commission due\s+500,00 €/);
      expect(texte(carte)).toContain("En cours de vérification. Nous revenons vers vous.");
      expect(carte).not.toContain("text-sage");
    },
  );

  it("commission déjà versée, ou examen d'une autre vente : rien ne change ; examen illisible : la carte s'affiche", async () => {
    h.commissions = new Map([
      ["d", [commission({ montantCents: 50_000 })]],
      ["f", [commission({ montantCents: 20_000, statut: "versee" })]],
    ]);
    h.lireExamen.mockImplementation(async () => ({
      enExamen: new Set(["f"]),
      nonRetenues: new Set(),
    }));
    expect(texte(await vue())).not.toContain("En cours de vérification");
    h.lireExamen.mockRejectedValue(new Error("panne fictive"));
    expect(texte(await vue())).toMatch(/Commission due\s+500,00 €/);
    // La panne n'est jamais muette.
    expect(signalerErreurReseau).toHaveBeenCalledWith(
      "espace entreprises : lecture de l'examen impossible",
      expect.any(Error),
    );
  });

  it("le fichier de la carte n'importe ni regles.ts ni aucun calcul de commission", () => {
    const racine = "src/app/apporteur/dossier/[id]/[jeton]/_v10/";
    for (const f of [
      "entreprises/CarteEntreprise.tsx",
      "entreprises/ListeGroupee.tsx",
      "VueEntreprisesV10.tsx",
    ]) {
      const s = readFileSync(racine + f, "utf8");
      expect(s, f).not.toMatch(/calculerCommission|palier|montantCents\s*[*/+-]/);
    }
    // les cartes n'importent pas regles.ts (la durée de protection de la vue est un libellé existant)
    for (const f of ["entreprises/CarteEntreprise.tsx", "entreprises/ListeGroupee.tsx"])
      expect(readFileSync(racine + f, "utf8"), f).not.toMatch(
        /features\/apporteurs-reseau\/regles["']/,
      );
  });
});

describe("« Non disponible » : grisé, discret, sans cause", () => {
  it("la carte est grisée et n'énonce aucune cause", async () => {
    const carte = groupe(await vue(), "Non disponible");
    expect(carte).toMatch(/text-fg-soft/);
    expect(texte(carte)).toContain("Garage du Pont");
    expect(texte(carte)).not.toMatch(
      /déjà|attribu|autre apporteur|hors champ|connue|concurren|raison|cause|pourquoi/i,
    );
    expect(texte(carte)).not.toMatch(/€/);
  });
});

describe("feuille « Déclarer une entreprise »", () => {
  it("le bouton plein ouvre la feuille ; le formulaire existant est à l'intérieur, tel quel", async () => {
    const html = await vue();
    expect(html).toContain("popover");
    expect(html).toMatch(/popovertarget=[^>]*>\s*Déclarer une entreprise/i);
    const feuille = html.slice(html.indexOf('popover="auto"'));
    expect(feuille).toContain("declaration-mock");
    expect(html).not.toContain('href="#declarer"');
  });

  it("état vide : « Déclarez votre première entreprise » ET la feuille reste disponible", async () => {
    h.declarations = [];
    const html = await vue();
    expect(texte(html)).toContain("Déclarez votre première entreprise");
    expect(html).toContain("declaration-mock");
  });

  it("« Comment bien déclarer » n'apparaît qu'une fois : l'encadré du formulaire, pas de second bloc replié", async () => {
    const html = renderToStaticMarkup(
      await VueEntreprisesV10({
        dossier: dossier as never,
        contexte: ctxApporteur,
        // Le formulaire réel porte déjà ce titre dans son encadré « lignesComment ».
        declaration: () => <p>{TEXTES_ENTREPRISES.commentTitre}</p>,
      }),
    );
    expect(html.split(TEXTES_ENTREPRISES.commentTitre).length - 1).toBe(1);
    expect(html).not.toMatch(/<summary[^>]*>[^<]*Comment bien déclarer/);
  });

  it("vue administrateur : lecture seule, aucune feuille, aucun formulaire, aucun lien de l'espace", async () => {
    const html = await vue(undefined, ctxConsole);
    expect(html).not.toContain("popover=");
    expect(html).not.toContain("<form");
    expect(html).not.toContain("declaration-mock");
    expect(html).not.toContain("/apporteur/dossier/");
    expect(html).not.toContain("Ouvrir l'aide");
    // les cartes restent lisibles
    expect(texte(html)).toContain("Domaine des Coteaux");
  });
});

describe("accès et isolation", () => {
  it("jeton de A sur l'identifiant de B : 404 neutre, aucune lecture de déclaration ni de commission", async () => {
    await expect(
      EntreprisesPage({ params: Promise.resolve({ id: AUTRE, jeton: "jeton-de-a" }) }),
    ).rejects.toThrow("NEXT_NOT_FOUND");
    expect(h.lireCommissions).not.toHaveBeenCalled();
  });

  it("les commissions sont lues pour les seules déclarations de l'apporteur du jeton", async () => {
    const html = renderToStaticMarkup(
      await EntreprisesPage({ params: Promise.resolve({ id: ID, jeton: JETON }) }),
    );
    expect(texte(html)).toContain("Non disponible");
    expect(h.lireCommissions).toHaveBeenCalledWith(["d", "e", "f"]);
  });
});

describe("garde V10 : sources et textes", () => {
  const FICHIERS = [
    "entreprises/CarteEntreprise.tsx",
    "entreprises/ListeGroupee.tsx",
    "entreprises/FeuilleDeclaration.tsx",
    "textes-v10/entreprises.ts",
  ];
  it.each(FICHIERS)("%s : serveur, sans hexadécimal ni --color-primary", (f) => {
    const s = readFileSync(`src/app/apporteur/dossier/[id]/[jeton]/_v10/${f}`, "utf8");
    expect(s).not.toMatch(/["']use client["']/);
    expect(s).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
    expect(s).not.toMatch(/color-primary|\bbg-primary\b/);
    expect(s).not.toMatch(/text-\[(?:1[0-5]|[0-9])px\]/); // aucun texte sous 16 px
  });

  it("les textes V10 passent les listes d'interdits", () => {
    const tous = JSON.stringify(TEXTES_ENTREPRISES);
    expect(formulesInterdites(tous)).toEqual([]);
    expect(tous).not.toMatch(/[!！]|il vous reste|plus que|encore|jours restants|bravo/i);
    expect(tous).not.toMatch(/Axion-IA(?!\.com)|depuis 2023|Grenoble|Aucun gain garanti/);
  });

  it("rendu complet : aucun interdit dans le HTML", async () => {
    h.commissions = new Map([["f", [commission()]]]);
    const t = texte(await vue());
    expect(t).not.toMatch(
      /[!！]|il vous reste|plus que|encore \d|jours restants|bravo|classement/i,
    );
    expect(t).not.toMatch(/Axion-IA(?!\.com)|depuis 2023|Grenoble|Aucun gain garanti/);
    expect(t.toLowerCase()).not.toMatch(/challenge|prime du mois|présenter un contact/);
  });
});
