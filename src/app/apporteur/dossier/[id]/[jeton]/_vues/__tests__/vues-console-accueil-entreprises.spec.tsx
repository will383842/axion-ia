// Lot 3 du plan ACCES-ESPACE-APPORTEUR : les vues « Accueil » et « Entreprises » en vue
// administrateur (mode console) sont en LECTURE SEULE. Chaque garde est verrouillée ici : si
// on la retire, un test rougit. Les composants interactifs de l'espace sont remplacés par une
// SENTINELLE (un `<form>` marqué) : en console elle ne doit jamais apparaître ; côté
// apporteur elle doit apparaître (preuve que le montage de test les atteint bien).
// Données FICTIVES.
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { ContexteEspace } from "../contexte";

const ID = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
const JETON = "jeton-secret-de-test";

const h = vi.hoisted(() => ({ compte: "normal" as string }));

vi.mock("server-only", () => ({}));
vi.mock("@/features/apporteurs-reseau/page-equipe-lecture", () => ({
  pageEquipeDemandable: async () => true,
}));
vi.mock("@/features/apporteurs-reseau/resiliation", () => ({
  lireResiliationEnCours: async () => ({ dernierJourLe: new Date("2027-01-31T12:00:00Z") }),
}));
vi.mock("next/navigation", () => ({
  useParams: () => ({}),
  useRouter: () => ({ refresh: () => {}, push: () => {} }),
  usePathname: () => "/",
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
}));
vi.mock("@/features/apporteurs-reseau/donnees", () => ({
  vigilanceDemandeeA: vi.fn(async () => true),
}));
vi.mock("@/features/apporteurs-reseau/declaration-entreprise", () => ({
  lireDeclarationsDe: vi.fn(async () => [
    {
      id: "d1",
      denomination: "Boulangerie Martin",
      etat: "reservee",
      recueAt: new Date("2026-11-02T12:00:00Z"),
      jusquAu: new Date("2027-02-02T12:00:00Z"),
      prestation: null,
      horsGrille: false,
    },
  ]),
}));
vi.mock("@/features/apporteurs-reseau/changement-iban-espace-lecture", () => ({
  lireSectionCompte: vi.fn(async () => ({
    etat: { etat: h.compte },
    fin4: "1234",
    demandeId: null,
  })),
}));
vi.mock("@/features/apporteurs-reseau/challenge-donnees", () => ({
  lireEncartChallenge: vi.fn(async () => ({
    id: "0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d",
    titre: "Challenge de novembre",
    produit: "journee-ia",
    seuil: 10,
    primeHtCents: 200_000,
    debutLe: "2026-11-01",
    finLe: "2026-11-30",
    paiementJusquAu: null,
  })),
  lireAnnonceChallenge: vi.fn(async () => ({
    id: "1b2c3d4e-5f6a-4b7c-8d9e-0f1a2b3c4d5e",
    titre: "Challenge de décembre",
    produit: "journee-ia",
    seuil: 5,
    primeHtCents: 100_000,
    debutLe: "2026-12-01",
    finLe: "2026-12-31",
    paiementJusquAu: null,
  })),
}));
vi.mock("@/features/apporteurs-reseau/interrupteur-mes-commissions", () => ({
  mesCommissionsActive: () => true,
}));
vi.mock("@/features/apporteurs-reseau/espace-commissions", () => ({
  lireEspaceCommissions: vi.fn(async () => ({
    entreprises: [],
    horsEntreprise: [],
    pieces: [],
    tronque: false,
    virements: [
      {
        numero: "V1",
        echeanceLe: new Date("2026-12-20T12:00:00Z"),
        montants: { htCents: 120_000, tvaCents: 24_000, ttcCents: 144_000 },
      },
    ],
  })),
}));
vi.mock("@/features/apporteurs-reseau/stats-espace-lecture", () => ({
  lireStatsEspace: vi.fn(async () => ({
    periode: 12,
    mois: ["06", "07", "08", "09", "10", "11"].map((m, i) => ({
      cle: `2026-${m}`,
      libelle: m,
      verseCents: i * 10_000,
      declarees: i,
    })),
    entonnoir: { declarees: 0, validees: 0, reglees: 0, versees: 0 },
    parType: [],
    verseCentsPeriode: 150_000,
    maxVerseCents: 50_000,
    maxDeclarees: 5,
    tronque: false,
    vide: false,
  })),
  lireProchainRendezVous: vi.fn(async () => ({
    denomination: "Boulangerie Martin",
    le: new Date("2026-12-15T12:00:00Z"),
  })),
}));
vi.mock("../../actions-deconnexion", () => ({ seDeconnecterAction: async () => {} }));

// Les composants interactifs de l'espace : une sentinelle repérable.
const SENTINELLE = '<form data-sentinelle="interactif"></form>';
const sentinelle = () => <span dangerouslySetInnerHTML={{ __html: SENTINELLE }} />;
vi.mock("../../DeclarationEntreprise", () => ({ DeclarationEntreprise: () => sentinelle() }));
vi.mock("../../DepotPiece", () => ({ DepotPiece: () => sentinelle() }));
vi.mock("../../MonCompteBancaire", () => ({ MonCompteBancaire: () => sentinelle() }));
vi.mock("../../DossierEnLigne", () => ({ DossierEnLigne: () => sentinelle() }));
vi.mock("../../LienAide", () => ({ LienAide: () => sentinelle() }));

import { VueAccueil } from "../VueAccueil";
import { VueEntreprises } from "../VueEntreprises";

const APPORTEUR: ContexteEspace = {
  mode: "apporteur",
  id: ID,
  jeton: JETON,
  base: `/apporteur/dossier/${ID}/${JETON}`,
};
const CONSOLE: ContexteEspace = {
  mode: "console",
  id: ID,
  base: "/fr/admin-test/apporteurs/" + ID + "/espace",
};

const BASE = {
  id: ID,
  prenom: "Marie",
  nom: "Dupont",
  email: "marie@example.test",
  telephone: "0600000000",
  siren: "123456789",
  denomination: "Dupont SAS",
  adresse: "1 rue X",
  statutJuridique: "SAS",
  regimeTva: "assujetti",
  numeroTva: "FR123",
  ibanMasque: "FR76 •••• 1234",
  ibanSaisi: true,
  declarations: {},
  dernierMessage: null,
  aContratSigne: true,
  versionLien: 1,
  regleAttribution: null,
  contratDepuis2_8: true,
  pieces: [
    { type: "vigilance", statut: "a_retransmettre", motif: "illisible", nomFichier: "a.pdf" },
    { type: "immatriculation", statut: "deposee", motif: null, nomFichier: "b.pdf" },
  ],
};
type Dossier = Parameters<typeof VueAccueil>[0]["dossier"];
const dossier = (extra: Record<string, unknown>): Dossier => ({ ...BASE, ...extra }) as Dossier;

const ETATS: Record<string, Dossier> = {
  dossier_en_cours: dossier({ statut: "dossier_en_cours", siren: null, ibanSaisi: false }),
  a_completer: dossier({ statut: "a_completer", dernierMessage: "Merci de compléter" }),
  a_verifier: dossier({ statut: "a_verifier" }),
  signe: dossier({ statut: "signe" }),
  restreint: dossier({ statut: "signe", restreint: true }),
};

const accueil = async (d: Dossier, c: ContexteEspace) =>
  renderToStaticMarkup((await VueAccueil({ dossier: d, contexte: c })) ?? <></>);
const entreprises = async (d: Dossier, c: ContexteEspace) =>
  renderToStaticMarkup(
    await VueEntreprises({ dossier: d, contexte: c, declaration: () => sentinelle() }),
  );

const texte = (x: string) =>
  x
    .replace(/<[^>]+>/g, " ")
    .replace(/&#x27;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/\s+/g, " ");

const section = (html: string, marqueur: string): string => {
  const i = html.indexOf(marqueur);
  expect(i, `section « ${marqueur} » absente`).toBeGreaterThan(-1);
  // Seule la base des liens diffère (espace de l'apporteur ou route console) : on l'uniformise.
  return html
    .slice(i, html.indexOf("</section>", i))
    .replaceAll(APPORTEUR.base, "BASE")
    .replaceAll(CONSOLE.base, "BASE");
};

beforeEach(() => {
  h.compte = "normal";
  process.env.APPORTEUR_CHALLENGES_ESPACE_ENABLED = "true";
});

type Rendu = { nom: string; html: () => Promise<string> };
const RENDUS: Rendu[] = [
  ...Object.entries(ETATS).map(([nom, d]) => ({
    nom: `accueil ${nom}`,
    html: () => accueil(d, CONSOLE),
  })),
  { nom: "entreprises", html: () => entreprises(ETATS.signe!, CONSOLE) },
];

describe.each(RENDUS)("vue console : $nom", ({ html }) => {
  it("aucun <form>, aucun composant interactif, aucune sentinelle", async () => {
    const h = await html();
    expect(h).not.toContain("<form");
    expect(h).not.toContain("data-sentinelle");
    expect(h).not.toMatch(/<(button|input|select|textarea)\b/);
  });

  it("aucun jeton, aucun chemin de l'espace de l'apporteur", async () => {
    const h = await html();
    expect(h).not.toContain(JETON);
    expect(h).not.toContain('name="jeton"');
    expect(h).not.toContain("/apporteur/dossier/");
  });

  it("aucun lien vers un document ou une page hors menu", async () => {
    const hrefs = [...(await html()).matchAll(/href="([^"]*)"/g)].map((m) => m[1]!);
    for (const href of hrefs) {
      // Le menu de l'espace a son onglet « Ma page web » : seul ce lien exact est permis.
      if (href === `${CONSOLE.base}/ma-page`) continue;
      expect(href).not.toMatch(
        /\/(contrat|releves|factures\/|charte|livret|guide|fiche-commissions|ma-page|outils|avenant|grille|challenge\/reglement)/,
      );
      expect(href).not.toContain("dl=1");
    }
  });

  it("aucun « Se déconnecter »", async () => {
    expect(texte(await html())).not.toMatch(/Se déconnecter|Quitter/);
  });
});

describe("vue console : les liens entre onglets restent dans la console", () => {
  it("l'accueil signé ne renvoie qu'à la route console", async () => {
    const hrefs = [...(await accueil(ETATS.signe!, CONSOLE)).matchAll(/href="([^"]*)"/g)].map(
      (m) => m[1]!,
    );
    expect(hrefs.length).toBeGreaterThan(0);
    for (const href of hrefs.filter((x) => !x.startsWith("#")))
      expect(href, href).toMatch(new RegExp(`^${CONSOLE.base}`));
  });
});

describe("vue console : chaque action de l'apporteur est remplacée par un encart inerte", () => {
  const ENCART = "Il ne fonctionne pas dans la vue administrateur.";

  it("accueil signé : déclarer une entreprise, déposer une pièce, changer de compte", async () => {
    const t = texte(await accueil(ETATS.signe!, CONSOLE));
    expect(t).toContain("Ici, l'apporteur voit le bouton « Déclarer une entreprise ».");
    expect(t).toContain("Ici, l'apporteur voit le bouton « Déposer ");
    expect(t).toContain("Ici, l'apporteur voit le bouton « Changer de compte ».");
    expect(t).toContain(ENCART);
  });

  it("l'état d'une pièce est écrit en texte", async () => {
    const t = texte(await accueil(ETATS.signe!, CONSOLE));
    expect(t).toContain("À renvoyer : ");
  });

  it("le compte bancaire : seule la fin du compte, jamais un IBAN entier", async () => {
    const t = texte(await accueil(ETATS.signe!, CONSOLE));
    expect(t).toContain("qui se termine par 1234");
    expect(t).not.toMatch(/FR76|IBAN/);
  });

  it("les liens de document sont du texte suivi de la mention", async () => {
    const t = texte(await accueil(ETATS.signe!, CONSOLE));
    expect(t).toContain("(lien actif pour l'apporteur)");
    expect(t).toContain("Lire le règlement (lien actif pour l'apporteur)");
    expect(t).toContain("Règlements des challenges passés (lien actif pour l'apporteur)");
  });

  it("mode restreint : seulement l'état des pièces de vigilance, pas de dépôt", async () => {
    const t = texte(await accueil(ETATS.restreint!, CONSOLE));
    expect(t).toContain("Ici, l'apporteur voit le bouton « Déposer ");
  });

  it("dossier à vérifier : les pièces demandées sont en lecture", async () => {
    const h = await accueil(ETATS.a_verifier!, CONSOLE);
    expect(h).not.toContain("data-sentinelle");
  });

  it("dossier en cours : « Marie remplit son dossier en ligne » et ce qu'il reste à compléter", async () => {
    const t = texte(await accueil(ETATS.dossier_en_cours!, CONSOLE));
    expect(t).toContain("Marie remplit son dossier en ligne");
    expect(t).toContain("Ce qu'il reste à compléter");
  });

  it("entreprises : le formulaire est remplacé, la liste reste", async () => {
    const t = texte(await entreprises(ETATS.signe!, CONSOLE));
    expect(t).toContain("Ici, l'apporteur voit le bouton « Déclarer une entreprise ».");
    expect(t).toContain("Boulangerie Martin");
  });

  it("chaque état du compte bancaire est lisible sans formulaire", async () => {
    for (const etat of ["ferme", "normal", "a-confirmer", "sans-telephone"]) {
      h.compte = etat;
      const html = await accueil(ETATS.signe!, CONSOLE);
      expect(html, etat).not.toContain("<form");
      expect(html, etat).not.toContain("data-sentinelle");
    }
  });
});

describe("mode apporteur : les vrais composants sont là (preuve du montage)", () => {
  it("accueil signé : dépôt, compte, lien du contrat avec le jeton", async () => {
    const h = await accueil(ETATS.signe!, APPORTEUR);
    expect(h).toContain("data-sentinelle");
    expect(h).toContain(`${APPORTEUR.base}/contrat?dl=1`);
    expect(h).toContain(`${APPORTEUR.base}/entreprises#declarer`);
    expect(texte(h)).toContain("Se déconnecter");
    expect(texte(h)).not.toContain("lien actif pour l'apporteur");
  });

  it("accueil dossier en cours : le parcours en 4 étapes", async () => {
    const h = await accueil(ETATS.dossier_en_cours!, APPORTEUR);
    expect(h).toContain("data-sentinelle");
  });

  it("entreprises : le formulaire de déclaration", async () => {
    expect(await entreprises(ETATS.signe!, APPORTEUR)).toContain("data-sentinelle");
  });
});

describe("mêmes titres et mêmes chiffres qu'en mode apporteur", () => {
  it("accueil signé : titre, vignettes, nouvelles", async () => {
    const a = await accueil(ETATS.signe!, APPORTEUR);
    const c = await accueil(ETATS.signe!, CONSOLE);
    expect(section(c, 'aria-label="En un coup d&#x27;oeil"')).toBe(
      section(a, 'aria-label="En un coup d&#x27;oeil"'),
    );
    expect(section(c, 'aria-labelledby="dernieres-nouvelles"')).toBe(
      section(a, 'aria-labelledby="dernieres-nouvelles"'),
    );
    expect(section(c, 'aria-labelledby="verse-6-mois"')).toBe(
      section(a, 'aria-labelledby="verse-6-mois"'),
    );
    expect(c).toContain("<h1");
    expect(texte(c)).toContain("Bonjour Marie");
    expect(texte(a)).toContain("Bonjour Marie");
  });

  it("entreprises : la liste des déclarations est identique", async () => {
    const a = await entreprises(ETATS.signe!, APPORTEUR);
    const c = await entreprises(ETATS.signe!, CONSOLE);
    expect(section(c, 'aria-labelledby="liste-declarations"')).toBe(
      section(a, 'aria-labelledby="liste-declarations"'),
    );
  });
});
