/**
 * Espace client (ADR 0086, lot L7) : accueil, documents, prestation, compte. Les trois réponses du contrat ne se
 * confondent jamais (valeur, `null`, panne), et chaque rôle ne voit que ses familles. Les lectures en base sont
 * doublées ; leur mise en forme (`lecture/presentation.ts`) est la vraie.
 */
import { readFileSync } from "node:fs";
import type { ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { MaPrestation, MesPrestations, PieceVue } from "@/server/espace-client/lecture/types";

const d = vi.hoisted(() => ({
  etat: vi.fn(),
  session: vi.fn(),
  prestations: vi.fn(),
  pieces: vi.fn(),
  maPrestation: vi.fn(),
  compte: vi.fn(),
  cookie: undefined as string | undefined,
  rencontres: vi.fn(),
  personnes: vi.fn(),
}));
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("404");
  },
  redirect: (u: string) => {
    throw new Error(`vers ${u}`);
  },
}));
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: () => (d.cookie === undefined ? undefined : { value: d.cookie }) }),
}));
vi.mock("@/server/espace-client/interrupteur", () => ({ lireInterrupteur: d.etat }));
vi.mock("@/server/espace-client/acces/session", () => ({ lireSession: d.session }));
vi.mock("@/server/espace-client/lecture/prestations", () => ({
  lireMesPrestations: d.prestations,
}));
vi.mock("@/server/espace-client/lecture/pieces", () => ({
  lireMesPieces: d.pieces,
  lireMaPrestation: d.maPrestation,
}));
vi.mock("@/server/espace-client/lecture/rencontres", () => ({
  lireMesRencontres: d.rencontres,
}));
vi.mock("@/server/espace-client/lecture/compte", () => ({ lireMonCompte: d.compte }));

vi.mock("@/server/espace-client/lecture/personnes", () => ({ lirePersonnes: d.personnes }));

import { Entrer2027 } from "../_v2027/Ecrans";
import { plage } from "../_v2027/Espace";
import ASavoir from "../a-savoir/page";
import Compte from "../compte/page";
import Documents from "../documents/page";
import Accueil from "../page";
import Prestation from "../prestations/[cle]/page";

const ID = "00000000-0000-4000-8000-000000000001";
const SEGMENT = `projet-${ID}`;
const SORTIE = "vers /fr/espace-client/demander-acces?etat=session";
/** La forme d'un vrai jeton de session, sans en être un. */
const JETON = "j".repeat(43);
const LOIN = new Date("2099-01-18T08:00:00Z");

type Args = {
  params: Promise<{ locale: string; cle: string }>;
  searchParams: Promise<Record<string, string>>;
};
type Page = (a: Args) => Promise<ReactElement>;
const args = (recherche: Record<string, string> = {}, locale = "fr", cle = SEGMENT): Args => ({
  params: Promise.resolve({ locale, cle }),
  searchParams: Promise.resolve(recherche),
});
const html = async (page: Page, recherche?: Record<string, string>) =>
  renderToStaticMarkup(await page(args(recherche))).replace(/<style[\s\S]*?<\/style>/g, "");
const texte = (h: string) =>
  h
    .replace(/<svg[\s\S]*?<\/svg>/g, "")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ");

const membre = (role = "responsable") => ({
  membreId: "m",
  clientId: "c",
  role,
  personne: "Camille D.",
  entreprise: "Entreprise Exemple",
});
type Prestation = MesPrestations["prestations"][number];
const prestation = (n = 1, plus: Partial<Prestation> = {}): Prestation => ({
  cle: `projet:00000000-0000-4000-8000-00000000000${n}`,
  type: "formation",
  libelle: "Formations IA",
  etape: "accepte",
  projet: { id: "p", numero: `PRJ-EXEMPLE-000${n}` },
  devis: [{ id: "d", numero: "DEV-EXEMPLE-0001", statut: "accepte" }],
  sessions: [
    {
      id: "s",
      numero: "SES-EXEMPLE-0001",
      statut: "planifiee",
      dateDebut: LOIN,
      dateFin: new Date("2099-01-19T16:00:00Z"),
      nomsOuverts: true,
      nbInscrits: 3,
      presence: null,
    },
  ],
  missions: [],
  contratsCoaching: [],
  ...plus,
});
const piece = (plus: Partial<PieceVue> = {}): PieceVue => ({
  genre: "document",
  id: ID,
  type: "convention",
  famille: "conventions",
  numero: "CONV-EXEMPLE-0001",
  date: new Date("2027-01-02T10:00:00Z"),
  format: "PDF",
  servable: true,
  statut: null,
  signature: { etat: "signee" },
  prestation: { cle: `projet:${ID}`, libelle: "Formations IA" },
  ...plus,
});
const aSigner = (lienEnvoye: boolean) => piece({ signature: { etat: "a_signer", lienEnvoye } });
const facture = piece({
  genre: "facture",
  type: "facture",
  famille: "factures",
  numero: "FAC-EXEMPLE-0002",
  statut: "emise",
  signature: null,
});
const compteRendu = (plus: Partial<PieceVue> = {}) =>
  piece({
    genre: "document_projet",
    type: "document_projet",
    famille: "livrables",
    numero: "",
    date: new Date("2027-01-05T00:00:00Z"),
    format: "Word",
    signature: null,
    ...plus,
  });
const mesPieces = (pieces: PieceVue[], tronque = false, remisAutrement = false) =>
  d.pieces.mockResolvedValue({ pieces, tronque, remisAutrement });
const mesPrestations = (prestations: Prestation[], tronque = false) =>
  d.prestations.mockResolvedValue({ prestations, tronque });
const maPrestation = (p: Partial<MaPrestation> = {}) =>
  d.maPrestation.mockResolvedValue({
    prestation: prestation(),
    pieces: [],
    tronque: false,
    remisAutrement: false,
    ...p,
  });

const journal = vi.spyOn(console, "error");
beforeEach(() => {
  journal.mockReset();
  d.cookie = "JETON-SECRET";
  d.etat.mockReset().mockResolvedValue("ouvert");
  d.session.mockReset().mockResolvedValue(membre());
  d.prestations.mockReset();
  d.pieces.mockReset();
  d.maPrestation.mockReset();
  d.compte.mockReset().mockResolvedValue({
    entreprise: "Entreprise Exemple",
    adresse: "1 rue de l’Exemple, 00000 Ville",
    personne: "Camille D.",
    email: "camille@example.org",
    role: "responsable",
  });
  d.rencontres.mockReset().mockResolvedValue([]);
  d.personnes.mockReset().mockResolvedValue(null);
  mesPrestations([prestation()]);
  mesPieces([piece(), facture]);
  maPrestation();
});
afterEach(() => vi.clearAllMocks());

const PAGES: ReadonlyArray<readonly [string, Page, () => typeof d.pieces, string]> = [
  ["accueil", Accueil as Page, () => d.prestations, "/fr/espace-client"],
  ["documents", Documents as Page, () => d.pieces, "/fr/espace-client/documents"],
  [
    "prestation",
    Prestation as Page,
    () => d.maPrestation,
    `/fr/espace-client/prestations/${SEGMENT}`,
  ],
  ["compte", Compte as Page, () => d.compte, "/fr/espace-client/compte"],
];

describe.each(PAGES)("%s", (nom, page, lecture, adresse) => {
  it("espace éteint, ou hors du français : 404, sans lire ni session ni donnée", async () => {
    await expect(page(args({}, "en"))).rejects.toThrow("404");
    d.etat.mockResolvedValue("eteint");
    await expect(page(args())).rejects.toThrow("404");
    expect(d.session).not.toHaveBeenCalled();
    expect(lecture()).not.toHaveBeenCalled();
  });

  it("réglage illisible, cookie bien formé : l'écran de panne, sans rien lire ni rien nommer", async () => {
    d.etat.mockResolvedValue("illisible");
    d.cookie = JETON;
    const h = await html(page);
    expect(h).toContain("L’affichage n’a pas abouti.");
    expect(h).toMatch(new RegExp(`href="${adresse}"[^>]*>(?:<svg[\\s\\S]*?</svg>)?Réessayer`));
    expect(h).not.toMatch(/Camille|Entreprise Exemple/);
    expect(h).not.toContain(JETON);
    expect(d.session).not.toHaveBeenCalled();
    expect(lecture()).not.toHaveBeenCalled();
  });

  it.each([undefined, "", "JETON-SECRET", "j".repeat(44)])(
    "réglage illisible, cookie %j : 404, comme un espace éteint",
    async (cookie) => {
      d.etat.mockResolvedValue("illisible");
      d.cookie = cookie;
      await expect(page(args())).rejects.toThrow("404");
      expect(d.session).not.toHaveBeenCalled();
    },
  );

  it("espace éteint ou hors du français : 404 même avec un cookie bien formé", async () => {
    d.cookie = JETON;
    d.etat.mockResolvedValue("illisible");
    await expect(page(args({}, "en"))).rejects.toThrow("404");
    d.etat.mockResolvedValue("eteint");
    await expect(page(args())).rejects.toThrow("404");
  });

  it("session fermée : demander un lien, sans lire de donnée", async () => {
    d.session.mockResolvedValue(null);
    await expect(page(args())).rejects.toThrow(SORTIE);
    expect(lecture()).not.toHaveBeenCalled();
  });

  it("panne de lecture : « Réessayer », jamais une page vide, et rien de la panne au journal", async () => {
    lecture().mockRejectedValue(new Error("SECRET-DE-LA-BASE"));
    const h = await html(page);
    expect(h).toContain("L’affichage n’a pas abouti.");
    expect(h).toMatch(new RegExp(`href="${adresse}"[^>]*>(?:<svg[\\s\\S]*?</svg>)?Réessayer`));
    expect(texte(h)).not.toMatch(/Aucun|SECRET/);
    expect(h).toContain('action="/fr/espace-client/quitter"');
    expect(journal).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(journal.mock.calls)).not.toContain("SECRET");
  });

  it("panne de la session : le même écran, sans personne ni renvoi vers « demander un lien »", async () => {
    d.session.mockRejectedValue(new Error("base"));
    const h = await html(page);
    expect(h).toContain("L’affichage n’a pas abouti.");
    expect(h).not.toMatch(/Camille|Entreprise Exemple/);
    expect(lecture()).not.toHaveBeenCalled();
  });

  it("aucun périmètre (`null`) : accès retiré, jamais un écran vide", async () => {
    for (const f of [d.prestations, d.pieces, d.maPrestation, d.compte]) f.mockResolvedValue(null);
    await expect(page(args())).rejects.toThrow(SORTIE);
  });

  it("un seul h1, un seul en-tête, « Quitter », vouvoiement, aucun mot interdit", async () => {
    const h = await html(page);
    expect(h.match(/<h1/g), nom).toHaveLength(1);
    expect(h.match(/<header class="hd"/g)).toHaveLength(1);
    expect(h).toContain('data-page="espace-client"');
    expect(h).toContain('<form action="/fr/espace-client/quitter" method="post">');
    expect(h).not.toContain("JETON-SECRET");
    const t = texte(h).replace(/certificats? de réalisation/gi, "");
    expect(t).not.toMatch(
      /garanti|abonnement|qualiopi|certifi|diagnostic|attestation|bras droit|—/i,
    );
    expect(t).not.toMatch(/(?<!\p{L})(?:tu|ton|ta|tes|toi)(?!\p{L})/iu);
    // « Livrables » : le nom du filtre, sur la page des documents seulement.
    const horsFiltre = nom === "documents" ? t.replace(/ Livrables /, " ") : t;
    expect(horsFiltre).not.toMatch(
      /Axion-IA(?!\.com)|jours ouvrés|rendez-vous|livrable|satisfaction/i,
    );
  });
});

describe("accueil", () => {
  it("rien : l'espace est prêt, sans promesse ni étape", async () => {
    mesPrestations([]);
    mesPieces([]);
    const t = texte(await html(Accueil as Page));
    expect(t).toContain("Votre espace est prêt.");
    expect(t).not.toContain("Votre prochaine étape");
  });

  it("un document à signer passe avant tout, et la pastille le compte", async () => {
    mesPieces([aSigner(true), facture]);
    const t = texte(await html(Accueil as Page));
    expect(t).toContain("Signer la convention de formation");
    expect(t).toContain("1 document à signer");
    expect(t).toContain("À faire");
  });

  it("liste tronquée : la tâche reste, sans total ni pastille", async () => {
    const autre = { ...aSigner(false), id: "00000000-0000-4000-8000-000000000009" };
    mesPieces([aSigner(true), autre]);
    expect(texte(await html(Accueil as Page))).toMatch(/1 sur 2\..*Voir les 2 à faire/);
    mesPieces([aSigner(true), autre], true);
    const t = texte(await html(Accueil as Page));
    expect(t).toContain("Signer la convention de formation");
    expect(t).not.toMatch(/1 sur 2|Voir les 2|2 documents à signer/);
  });

  it("sinon la prochaine date connue, jamais une date passée ni annulée", async () => {
    expect(texte(await html(Accueil as Page))).toContain("Du 18 au 19 janvier 2099");
    const s = prestation().sessions[0]!;
    mesPrestations([
      prestation(1, { sessions: [{ ...s, statut: "annulee" }] }),
      prestation(2, { sessions: [{ ...s, dateDebut: new Date("2020-01-01") }] }),
    ]);
    const t = texte(await html(Accueil as Page));
    expect(t).not.toMatch(/2099|2020/);
    expect(t).toContain("Aucun document à signer");
  });

  describe("dates", () => {
    const section = (h: string) =>
      /<section class="bloc" aria-labelledby="ec-dates">[\s\S]*?<\/section>/.exec(h)?.[0] ?? "";
    const seance = (n: number, debut: string, statut = "planifiee") => ({
      ...prestation().sessions[0]!,
      id: `s${n}`,
      numero: `SES-${n}`,
      statut,
      dateDebut: new Date(debut),
      dateFin: new Date(debut),
    });
    const avec = (...sessions: ReturnType<typeof seance>[]) =>
      mesPrestations([prestation(1, { sessions })]);
    afterEach(() => vi.useRealTimers());

    it("la séance du matin même reste visible jusqu'à minuit à Paris, même passée en cours", async () => {
      vi.useFakeTimers({ toFake: ["Date"] });
      for (const statut of ["planifiee", "en_cours"]) {
        avec(seance(1, "2027-01-18T08:00:00Z", statut));
        vi.setSystemTime("2027-01-18T22:59:59Z");
        const h = await html(Accueil as Page);
        expect(texte(h).match(/18 janvier 2027/g)).toHaveLength(2);
        expect(texte(h)).toContain("À venir");
        vi.setSystemTime("2027-01-18T23:00:00Z");
        expect(texte(await html(Accueil as Page))).not.toMatch(/18 janvier|Prochaines dates/);
      }
    });

    it("cinq au plus, la plus proche d'abord, avec le nom de l'offre et le numéro", async () => {
      avec(...[6, 2, 5, 1, 4, 3].map((n) => seance(n, `2099-01-0${n}T08:00:00Z`)));
      const s = section(await html(Accueil as Page));
      expect([...s.matchAll(/<b>(\d) janvier 2099<\/b>/g)].map((m) => m[1])).toEqual([
        "1",
        "2",
        "3",
        "4",
        "5",
      ]);
      expect(texte(s)).toContain("Formations IA, N° SES-1");
    });

    it("absente si rien n'est prévu : ni titre, ni phrase", async () => {
      avec(seance(1, "2020-01-01T08:00:00Z"));
      expect(texte(await html(Accueil as Page))).not.toContain("Prochaines dates");
    });

    it("sous une signature à faire, qui garde la carte", async () => {
      mesPieces([aSigner(true)]);
      const t = texte(await html(Accueil as Page));
      expect(t).toMatch(/Signer la convention.*Prochaines dates.*Du 18 au 19 janvier 2099/);
    });

    it("rencontre : la phrase et le jour, rien d'autre, même si le reste arrivait", async () => {
      avec();
      const indiscrete = { objet: "INTERDIT", lieu: "INTERDIT", titre: "INTERDIT" };
      d.rencontres.mockResolvedValue([{ id: "r", debutPrevu: LOIN, ...indiscrete }]);
      const h = await html(Accueil as Page);
      expect(texte(section(h)).trim()).toBe(
        "Prochaines dates 18 janvier 2099 Rencontre avec l’équipe Axion-IA.com",
      );
      expect(h).not.toContain("INTERDIT");
      expect(texte(h)).not.toMatch(/\d ?h(?:\d|\b)|\d:\d/);
    });

    it("espace sans prestation : la rencontre prévue s'affiche quand même", async () => {
      mesPrestations([]);
      d.rencontres.mockResolvedValue([{ id: "r", debutPrevu: LOIN }]);
      expect(texte(await html(Accueil as Page))).toMatch(
        /Votre espace est prêt\..*Prochaines dates.*18 janvier 2099/,
      );
    });

    it("rencontres illisibles : l'écran de panne ; accès retiré : la sortie", async () => {
      d.rencontres.mockRejectedValue(new Error("SECRET"));
      const h = await html(Accueil as Page);
      expect(h).toContain("L’affichage n’a pas abouti.");
      expect(h).not.toMatch(/Prochaines dates|SECRET/);
      d.rencontres.mockResolvedValue(null);
      await expect((Accueil as Page)(args())).rejects.toThrow(SORTIE);
    });
  });

  it("rien à signer n'est affirmé ni sur une liste tronquée, ni à un rôle sans documents", async () => {
    mesPrestations([prestation(1, { sessions: [] })]);
    mesPieces([], true);
    expect(await html(Accueil as Page)).not.toContain("Aucun document à signer");
    mesPieces([], false, true);
    expect(await html(Accueil as Page)).not.toContain("Aucun document à signer");
    mesPieces([]);
    d.session.mockResolvedValue(membre("lecteur"));
    expect(await html(Accueil as Page)).not.toContain("Aucun document à signer");
    d.session.mockResolvedValue(membre());
    expect(await html(Accueil as Page)).toContain("Aucun document à signer");
  });

  it("quatre prestations, puis toutes avec `?toutes=1`", async () => {
    mesPrestations([1, 2, 3, 4, 5].map((n) => prestation(n)));
    const quatre = await html(Accueil as Page);
    expect(quatre.match(/<article/g)).toHaveLength(4);
    expect(quatre).toContain('href="/fr/espace-client?toutes=1"');
    expect((await html(Accueil as Page, { toutes: "1" })).match(/<article/g)).toHaveLength(5);
    expect((await html(Accueil as Page, { toutes: "oui" })).match(/<article/g)).toHaveLength(4);
  });

  it("aucun rang d'étape", async () => {
    expect(texte(await html(Accueil as Page))).not.toMatch(/Étape \d|sur \d/);
  });
});

describe("documents de session remis hors de l'espace", () => {
  const PHRASE =
    "comme la convention, la facture ou les certificats, vous sont remis par votre interlocuteur habituel.";
  it("la page des documents le dit, vide ou non, et seulement alors", async () => {
    for (const pieces of [[], [facture]]) {
      mesPieces(pieces, false, true);
      const t = texte(await html(Documents as Page));
      expect(t.split(PHRASE)).toHaveLength(2);
      expect(t).not.toMatch(/bientôt|prochainement|à partir du/i);
      mesPieces(pieces);
      expect(texte(await html(Documents as Page))).not.toContain(PHRASE);
    }
  });

  it("la page d'une prestation aussi, et seulement si la lecture le dit ; pas au Lecteur", async () => {
    maPrestation({ remisAutrement: true });
    expect(texte(await html(Prestation as Page))).toContain(PHRASE);
    d.session.mockResolvedValue(membre("lecteur"));
    expect(texte(await html(Prestation as Page))).not.toContain(PHRASE);
    d.session.mockResolvedValue(membre());
    maPrestation();
    expect(texte(await html(Prestation as Page))).not.toContain(PHRASE);
  });
});

describe("la phrase « remis autrement » ne nomme que les pièces du rôle", () => {
  it.each([
    ["responsable", "comme la convention, la facture ou les certificats,"],
    ["facturation", "comme la convention ou la facture,"],
    ["formation_rh", "comme la convention ou les certificats,"],
  ])("%s", async (role, attendu) => {
    d.session.mockResolvedValue(membre(role));
    mesPieces([facture], false, true);
    maPrestation({ remisAutrement: true });
    for (const page of [Documents, Prestation]) {
      expect(texte(await html(page as Page))).toContain(
        `Certains documents de session, ${attendu}`,
      );
    }
  });

  it("filtre « Conventions » vide, pièce fermée : la phrase, une seule fois, à la place de « Aucune »", async () => {
    const PHRASE = "vous sont remis par votre interlocuteur habituel.";
    mesPieces([facture], false, true);
    const t = texte(await html(Documents as Page, { famille: "conventions" }));
    expect(t).not.toContain("Aucune convention");
    expect(t.split(PHRASE)).toHaveLength(2);
    mesPieces([facture]);
    expect(texte(await html(Documents as Page, { famille: "conventions" }))).toContain(
      "Aucune convention pour l’instant.",
    );
    mesPieces([piece()], false, true);
    expect(texte(await html(Documents as Page, { famille: "factures" }))).toContain(
      "Aucune facture pour l’instant.",
    );
  });
});

describe("documents", () => {
  it("lien simple vers la route des pièces ; sans fichier, la ligne reste sans bouton", async () => {
    mesPieces([piece(), { ...facture, servable: false }]);
    const h = await html(Documents as Page);
    expect(h).toContain(`href="/fr/espace-client/pieces/document/${ID}"`);
    expect(h).toContain("FAC-EXEMPLE-0002");
    expect(h).not.toContain("/pieces/facture/");
    expect(h.match(/class="dlb"/g)).toHaveLength(1);
  });

  it("filtre : seulement sa famille ; vide, il le dit pour elle", async () => {
    const conventions = await html(Documents as Page, { famille: "conventions" });
    expect(conventions).toContain("CONV-EXEMPLE-0001");
    expect(conventions).not.toContain("FAC-EXEMPLE-0002");
    expect(texte(await html(Documents as Page, { famille: "devis" }))).toContain(
      "Aucun devis pour l’instant.",
    );
  });

  it.each([
    ["responsable", ["devis", "factures", "conventions", "attestations", "livrables"]],
    ["facturation", ["devis", "factures", "conventions"]],
    ["formation_rh", ["conventions", "attestations", "livrables"]],
    ["lecteur", []],
  ])("%s : ses familles, et pas une de plus", async (role, familles) => {
    d.session.mockResolvedValue(membre(role));
    const h = await html(Documents as Page);
    expect([...h.matchAll(/\?famille=(\w+)"/g)].map((m) => m[1])).toEqual(familles);
  });

  it("filtre « Livrables » : le compte rendu, sa date, son vrai format, rien d'interne", async () => {
    const interne = { titre: "INTERDIT", fichierNom: "INTERDIT.docx", fichierSha256: "INTERDIT" };
    mesPieces([piece(), { ...compteRendu(), ...interne }]);
    const h = await html(Documents as Page, { famille: "livrables" });
    expect(texte(h)).toContain("Compte rendu du 5 janvier 2027");
    expect(h).toContain('aria-label="Télécharger le compte rendu du 5 janvier 2027, Word"');
    expect(h).toContain(`href="/fr/espace-client/pieces/document_projet/${ID}?dl=1"`);
    expect(h).not.toMatch(/CONV-EXEMPLE|INTERDIT|N°/);
    const vide = texte(await html(Documents as Page, { famille: "devis" }));
    expect(vide).toContain("Aucun devis");
  });

  it("Lecteur : l'écran le dit, et sa prestation n'a pas de bloc « Documents » vide", async () => {
    d.session.mockResolvedValue(membre("lecteur"));
    mesPieces([]);
    expect(texte(await html(Documents as Page))).toContain(
      "Votre rôle ne donne pas accès aux documents.",
    );
    maPrestation({ prestation: prestation(1) });
    expect(await html(Prestation as Page)).not.toContain("ec-documents");
    d.session.mockResolvedValue(membre());
    expect(await html(Prestation as Page)).toContain("ec-documents");
  });

  it("famille interdite au rôle : comme une valeur inconnue", async () => {
    d.session.mockResolvedValue(membre("formation_rh"));
    mesPieces([piece()]);
    const interdite = await html(Documents as Page, { famille: "factures" });
    expect(interdite).toBe(await html(Documents as Page, { famille: "nimporte" }));
    expect(interdite).toBe(await html(Documents as Page));
    expect(texte(interdite)).not.toMatch(/factures?/i);
  });

  it("téléchargement en échec : dit seulement avec `?echec=1`", async () => {
    expect(await html(Documents as Page, { echec: "1" })).toContain("n’a pas abouti");
    expect(await html(Documents as Page)).not.toContain("n’a pas abouti");
  });

  it("à signer : « envoyé » seulement si un lien valide existe", async () => {
    mesPieces([aSigner(true)]);
    expect(texte(await html(Documents as Page))).toContain(
      "Le lien de signature a été envoyé par e-mail",
    );
    mesPieces([aSigner(false)]);
    expect(texte(await html(Documents as Page))).not.toContain("envoyé");
  });

  it("numéro de pièce : d'un seul tenant dans la liste et dans « À signer »", async () => {
    const bloc = '<span class="ref">N°\u00a0CONV-EXEMPLE-0001</span>';
    mesPieces([aSigner(true)]);
    expect((await html(Documents as Page)).split(bloc)).toHaveLength(3);
    expect(await html(Accueil as Page)).toContain(bloc);
  });

  it("liste tronquée : la phrase, aucun total", async () => {
    mesPieces([piece(), facture], true);
    const t = texte(await html(Documents as Page));
    expect(t).toContain("Les 200 plus récents sont affichés.");
    expect(t).not.toContain("2 documents");
    const filtre = texte(await html(Documents as Page, { famille: "factures" }));
    expect(filtre).toContain("Parmi les 200 documents les plus récents.");
    expect(filtre).not.toContain("Les 200 plus récents sont affichés.");
  });
});

describe("prestation datée dans l'avenir", () => {
  const s = prestation().sessions[0]!;
  const passee = {
    ...s,
    dateDebut: new Date("2020-01-06T08:00:00Z"),
    dateFin: new Date("2020-01-06T16:00:00Z"),
  };
  const carte = async () => {
    const h = await html(Accueil as Page);
    return texte(/<article class="card pc">[\s\S]*?<\/article>/.exec(h)![0]);
  };

  it("tout est à venir : « À venir », jamais « En cours », à l'accueil et sur sa page", async () => {
    expect(await carte()).toContain("À venir");
    expect(await carte()).not.toContain("En cours");
    const t = texte(await html(Prestation as Page));
    expect(t).toContain("À venir");
    expect(t).not.toContain("En cours");
  });

  it("une séance déjà passée : « En cours »", async () => {
    mesPrestations([prestation(1, { sessions: [passee, s] })]);
    expect(await carte()).toContain("En cours");
  });

  it("une séance annulée ne compte pas", async () => {
    mesPrestations([prestation(1, { sessions: [{ ...passee, statut: "annulee" }, s] })]);
    expect(await carte()).toContain("À venir");
  });

  it("une signature attendue passe avant : « À faire »", async () => {
    mesPieces([aSigner(true)]);
    mesPrestations([prestation(1, { cle: `projet:${ID}` })]);
    expect(await carte()).toContain("À faire");
  });
});

describe("accueil vide", () => {
  it("« Voir les prestations » mène à la présentation des offres, pas aux tarifs", async () => {
    mesPrestations([]);
    mesPieces([]);
    const h = await html(Accueil as Page);
    expect(h).toMatch(/href="\/fr#offre"[^>]*>Voir les prestations/);
    expect(h).not.toContain("/fr/tarifs");
    // L'ancre visée existe sur la page d'accueil publique.
    expect(readFileSync("src/app/[locale]/_v2027/Corps.tsx", "utf8")).toContain('id="offre"');
  });
});

describe("prestation", () => {
  it("inconnue ou d'une autre entreprise : introuvable", async () => {
    d.maPrestation.mockResolvedValue(null);
    await expect((Prestation as Page)(args())).rejects.toThrow("404");
  });

  it("panne avec une adresse mal formée : « Réessayer » ne la reprend pas", async () => {
    d.maPrestation.mockRejectedValue(new Error("x"));
    const h = renderToStaticMarkup(await (Prestation as Page)(args({}, "fr", "javascript:x")));
    expect(h).not.toContain("javascript:x");
  });

  it("frise : l'accord et les dates prouvés, sans contact ni promesse", async () => {
    const t = texte(await html(Prestation as Page));
    expect(t).toMatch(/Accord.*Formation.*Du 18 au 19 janvier 2099/);
    expect(t).not.toMatch(/Votre contact|Ensuite|Préparation|Certificats/);
  });

  it("certificats : l'étape n'est faite que si toutes les séances le sont", async () => {
    const s = prestation().sessions[0]!;
    const pieces = [piece({ type: "certificat_realisation", famille: "attestations" })];
    const faite = { ...s, statut: "realisee" };
    maPrestation({ prestation: prestation(1, { sessions: [faite] }), pieces });
    expect(texte(await html(Prestation as Page))).toContain("Certificats de réalisation");
    maPrestation({ prestation: prestation(1, { sessions: [faite, s] }), pieces });
    expect(texte(await html(Prestation as Page))).not.toContain("Certificats de réalisation");
  });

  it("documents tronqués : la page le dit, même quand elle en montre", async () => {
    const phrase = "Des documents plus anciens peuvent manquer.";
    maPrestation({ pieces: [piece()] });
    expect(await html(Prestation as Page)).not.toContain(phrase);
    maPrestation({ pieces: [piece()], tronque: true });
    const h = await html(Prestation as Page);
    expect(h).toContain("CONV-EXEMPLE-0001");
    expect(h).toContain(phrase);
  });

  it("compte rendu : dans la liste, puis dans les documents finaux une fois terminée, jamais deux fois", async () => {
    maPrestation({ pieces: [compteRendu()] });
    const enCours = texte(await html(Prestation as Page));
    expect(enCours).not.toContain("Vos documents finaux");
    expect(enCours.match(/Compte rendu du 5 janvier 2027/g)).toHaveLength(1);
    maPrestation({ prestation: prestation(1, { etape: "terminee" }), pieces: [compteRendu()] });
    const finie = texte(await html(Prestation as Page));
    expect(finie).toMatch(/Vos documents finaux.*Compte rendu du 5 janvier 2027/);
    expect(finie.match(/Compte rendu du 5 janvier 2027/g)).toHaveLength(1);
    expect(finie).not.toContain("Aucun document");
  });

  it("rien de prouvé : aucune frise", async () => {
    maPrestation({ prestation: prestation(1, { devis: [], sessions: [] }) });
    expect(await html(Prestation as Page)).not.toContain('aria-label="Les étapes"');
  });

  it("séance annulée ou reportée : absente de la frise", async () => {
    const s = prestation().sessions[0]!;
    maPrestation({
      prestation: prestation(1, {
        sessions: [
          { ...s, statut: "annulee" },
          { ...s, statut: "reportee" },
        ],
      }),
    });
    expect(texte(await html(Prestation as Page))).not.toContain("2099");
  });

  const realisee = (plus: Partial<Prestation["sessions"][number]> = {}) => ({
    ...prestation().sessions[0]!,
    statut: "realisee",
    nomsOuverts: true,
    nbInscrits: 37,
    presence: { phrase: "Formation réalisée", taux: null },
    ...plus,
  });
  const terminee = (...sessions: ReturnType<typeof realisee>[]) =>
    maPrestation({ prestation: prestation(1, { etape: "terminee", sessions }) });

  it("rien de publié : la phrase seule, ni taux, ni satisfaction, ni nombre d'inscrits", async () => {
    terminee(realisee());
    const t = texte(await html(Prestation as Page));
    expect(t).toContain("Formation réalisée");
    expect(t).not.toMatch(/37|%|Satisfaction/);
  });

  it("publié : les deux moyennes, jamais un effectif", async () => {
    terminee(
      realisee({
        presence: { phrase: "Formation réalisée", taux: { valeur: 87, effectif: 23 } },
        satisfaction: { valeur: 4.3, effectif: 19 },
      }),
    );
    const t = texte(await html(Prestation as Page));
    expect(t).toMatch(/Formation réalisée\s+87.% de présence en moyenne/);
    expect(t).toMatch(/4,3\s+sur 5 en moyenne/);
    expect(t).not.toMatch(/37|23|19 (?!janvier)/);
  });

  it("deux sessions : chacune ses dates et ses chiffres, dans l'ordre, jamais de moyenne", async () => {
    const taux = (valeur: number) => ({
      phrase: "Formation réalisée",
      taux: { valeur, effectif: 6 },
    });
    const dates = (jour: string) => ({
      dateDebut: new Date(`${jour}T08:00:00Z`),
      dateFin: new Date(`${jour}T16:00:00Z`),
    });
    terminee(
      realisee({ id: "s2", ...dates("2027-03-08"), presence: taux(60), satisfaction: null }),
      realisee({ id: "s1", ...dates("2027-02-01"), presence: taux(80) }),
    );
    const t = texte(await html(Prestation as Page));
    const bloc = t.slice(t.indexOf("En résumé"));
    expect(bloc).toMatch(
      /1 février 2027.*80.%.*8 mars 2027.*60.%.*Effectif insuffisant pour restituer/s,
    );
    expect(bloc).not.toMatch(/70.%/);
  });

  it("à signer : la tâche, et l'étiquette « À faire »", async () => {
    maPrestation({ pieces: [aSigner(false)] });
    const t = texte(await html(Prestation as Page));
    expect(t).toContain("À faire de votre côté");
    expect(t).toContain("Pour recevoir le lien de signature, écrivez-nous.");
    expect(t).not.toContain("envoyé");
  });
});

describe("compte", () => {
  // La vue du Responsable : `compte-acces.spec.tsx`.
  it.each(["facturation", "formation_rh", "lecteur"])(
    "%s : son rôle, la phrase commune, et aucune autre personne",
    async (role) => {
      d.compte.mockResolvedValue({
        entreprise: "Entreprise Exemple",
        adresse: null,
        personne: "Camille D.",
        email: "camille@example.org",
        role,
      });
      const h = await html(Compte as Page);
      const t = texte(h);
      expect(t).toMatch(/Vous suivez une autre entreprise ?\? Demandez un lien\./);
      expect(h).toContain('href="/fr/espace-client/demander-acces"');
      expect(t).toContain("Mon rôle");
      // « Qui peut faire quoi ? » le dit du Responsable, et de lui seul.
      const droits =
        "Responsable : voit les prestations et tous les documents de l’espace, invite et retire.";
      expect(t.split(droits)).toHaveLength(2);
      expect(t.replace(droits, "")).not.toMatch(
        /Inviter|Les personnes de l’espace|Collègue|retire/i,
      );
      expect(h).not.toContain("/compte/acces/");
    },
  );

  it("déconnexion partout : un formulaire POST, qui dit « pour cette entreprise »", async () => {
    expect(await html(Compte as Page)).toMatch(
      /<form action="\/fr\/espace-client\/quitter\/partout" method="post"><button type="submit"[^>]*>[^<]*pour cette entreprise<\/button><\/form>/,
    );
  });
});

describe("plage de dates, au jour de Paris", () => {
  it.each([
    ["2027-01-18T08:00Z", "2027-01-18T16:00Z", "18 janvier 2027"],
    ["2027-01-18T08:00Z", "2027-01-19T16:00Z", "Du 18 au 19 janvier 2027"],
    ["2027-01-30T08:00Z", "2027-02-02T16:00Z", "Du 30 janvier au 2 février 2027"],
    ["2026-12-31T08:00Z", "2027-01-02T16:00Z", "Du 31 décembre 2026 au 2 janvier 2027"],
    // 23 h 30 UTC le 17 : déjà le 18 à Paris.
    ["2027-01-17T23:30Z", "2027-01-18T16:00Z", "18 janvier 2027"],
  ])("%s, %s", (a, b, attendu) => expect(plage(new Date(a), new Date(b))).toBe(attendu));
});

describe("« À savoir »", () => {
  const page = ASavoir as unknown as Page;

  it.each(["eteint", "illisible"])("%s, sans cookie de session : introuvable", async (etat) => {
    d.etat.mockResolvedValue(etat);
    d.cookie = undefined;
    await expect(page(args())).rejects.toThrow("404");
    expect(d.session).not.toHaveBeenCalled();
  });

  it("sans session : la suite « demander un lien », sans le texte", async () => {
    d.session.mockResolvedValue(null);
    await expect(page(args())).rejects.toThrow(SORTIE);
  });

  it.each([
    ["responsable", "fermez son accès ou demandez-nous de le faire."],
    ["facturation", "demandez-nous de fermer son accès."],
    ["formation_rh", "demandez-nous de fermer son accès."],
    ["lecteur", "demandez-nous de fermer son accès."],
  ])("%s : les cinq points, et le point 2 dit ce que ce rôle peut faire", async (role, suite) => {
    d.session.mockResolvedValue(membre(role));
    const h = await html(page);
    const t = texte(h);
    expect(h.match(/<li class="card"/g)).toHaveLength(5);
    expect(t).toContain(`Si une personne quitte l’entreprise, ${suite}`);
    expect(t).toContain("On n’y signe rien et on n’y envoie pas de message.");
    expect(t).toContain("celui que vous avez reçu ou signé fait foi.");
    expect(t).toContain(
      "Le rapport de La Journée IA est envoyé par e-mail à votre entreprise. S’il figure ici, c’est une copie.",
    );
    expect(t).toContain("restent inchangés.");
  });

  it("le bas de l'espace mène à la page et aux conditions générales, avec leur précision", async () => {
    const h = await html(page);
    expect(h).toContain('href="/fr/espace-client/a-savoir"');
    expect(h).toContain('href="/fr/conditions-generales"');
    expect(texte(h)).toContain(
      "Conditions générales La version de votre commande est celle que vous avez acceptée.",
    );
  });
});

describe("personne dont le nom n'est pas renseigné", () => {
  beforeEach(() => {
    mesPrestations([]);
    mesPieces([]);
    d.session.mockResolvedValue({ ...membre(), personne: "" });
  });

  it("accueil : « Bonjour » seul, et le bouton pour quitter reste là", async () => {
    const h = await html(Accueil as Page);
    expect(h).toMatch(/<h1>Bonjour<\/h1>/);
    expect(texte(h)).toContain("Nom non renseigné");
    expect(h).toContain("Quitter l’espace");
    expect(texte(h)).not.toContain("Nom à compléter");
  });

  it("entrée : la phrase se lit sans nom", () => {
    const t = texte(
      renderToStaticMarkup(
        <Entrer2027 personne="" entreprise="Entreprise Exemple" formulaire={(b) => b} />,
      ),
    );
    expect(t).toContain("Vous entrez dans l’espace client de Entreprise Exemple");
    expect(t).not.toContain("en tant que");
  });
});
