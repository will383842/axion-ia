// PARITÉ DES DEUX ESPACES APPORTEUR (lot 0-E) : pour un même dossier fictif, chaque page est rendue
// interrupteur du nouvel espace ÉTEINT puis ALLUMÉ. Tout lien, bouton, date ou information HORS ARGENT
// présent dans l'espace actuel et absent du nouvel espace (même page) doit figurer dans
// `exceptions-parite.ts`. Un manque nouveau rougit ; un manque disparu dont la ligne reste rougit aussi.
// Les montants sont comparés ailleurs (lot 0-F).
// La comparaison est faite CORPS à CORPS et CADRE à CADRE : un lien retiré d'un écran rougit même si le
// menu le porte encore. Limite : pour le candidat et le suspendu, l'accueil est le même composant des
// deux côtés (`page.tsx` n'aiguille vers le nouvel espace qu'un dossier signé et non restreint).
//
// Si une PR de l'espace ACTUEL fait rougir ce test : ajouter une ligne datée à `exceptions-parite.ts`
// et une ligne à la liste « à reporter », sans toucher `_v10`.
import { renderToReadableStream } from "react-dom/server";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { ACCUEIL } from "../../_vues/textes-accueil";
import type { AccueilAppel } from "../../demandes/lecture-accueil-appel";

import {
  CLES_DOSSIERS,
  JETON_FICTIF,
  MAINTENANT,
  SITUATIONS,
  type CleDossier,
  type SituationFictive,
} from "./dossiers-fictifs";
import { EXCEPTIONS_PARITE } from "./exceptions-parite";

const h = vi.hoisted(() => ({ s: null as unknown as SituationFictive }));

vi.mock("server-only", () => ({}));
vi.mock("next/navigation", () => ({
  useParams: () => ({}),
  usePathname: () => "",
  useSearchParams: () => new URLSearchParams(),
  useRouter: () => ({ refresh: () => {}, push: () => {}, replace: () => {} }),
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
  redirect: (url: string) => {
    throw new Error(`NEXT_REDIRECT ${url}`);
  },
}));
// Base factice : tout est vide, sauf les avenants de la situation courante.
vi.mock("@/lib/prisma", () => {
  type Ou = { where?: { statut?: string | { in?: string[] } } };
  const avenants = (args?: Ou) => {
    const voulu = args?.where?.statut;
    const liste = typeof voulu === "string" ? [voulu] : voulu?.in;
    return (h.s?.avenants ?? []).filter((a) => !liste || liste.includes(a.statut));
  };
  const table = (nom: string) =>
    new Proxy(
      {},
      {
        get: (_c, methode: string) => async (args?: Ou & { orderBy?: { numero?: string } }) => {
          if (nom === "apporteurAvenant") {
            const l = avenants(args);
            const tries = args?.orderBy?.numero === "desc" ? [...l].reverse() : l;
            if (methode === "findMany") return tries;
            if (methode === "findFirst" || methode === "findUnique") return tries[0] ?? null;
          }
          if (methode === "findMany" || methode === "groupBy") return [];
          if (methode === "count") return 0;
          if (methode === "aggregate") return { _count: { _all: 0 }, _sum: {} };
          return null;
        },
      },
    );
  return { prisma: new Proxy({}, { get: (_c, nom: string) => table(nom) }) };
});
vi.mock("@/features/apporteurs-reseau/donnees", async (original) => ({
  ...(await original<typeof import("@/features/apporteurs-reseau/donnees")>()),
  lireDossierParLien: vi.fn(async () => h.s.dossier),
  etatLienDossier: vi.fn(async () => ({ ok: true, statut: h.s.dossier.statut, versionLien: 1 })),
  vigilanceDemandeeA: vi.fn(async () => h.s.vigilance),
}));
vi.mock("@/features/apporteurs-reseau/declaration-entreprise", async (original) => ({
  ...(await original<typeof import("@/features/apporteurs-reseau/declaration-entreprise")>()),
  lireDeclarationsDe: vi.fn(async () => h.s.declarations),
}));
vi.mock("@/features/apporteurs-reseau/espace-commissions", async (original) => ({
  ...(await original<typeof import("@/features/apporteurs-reseau/espace-commissions")>()),
  lireEspaceCommissions: vi.fn(async () => h.s.commissions),
}));
vi.mock("@/features/apporteurs-reseau/releve-mensuel/espace", async (original) => ({
  ...(await original<typeof import("@/features/apporteurs-reseau/releve-mensuel/espace")>()),
  relevesDeLEspace: vi.fn(async () => h.s.releves),
}));
vi.mock("@/features/apporteurs-reseau/stats-espace-lecture", () => ({
  lireStatsEspace: vi.fn(async () => h.s.stats),
  lireProchainRendezVous: vi.fn(
    async () =>
      null satisfies Awaited<
        ReturnType<
          typeof import("@/features/apporteurs-reseau/stats-espace-lecture").lireProchainRendezVous
        >
      >,
  ),
}));
vi.mock("@/features/apporteurs-reseau/resiliation", async (original) => ({
  ...(await original<typeof import("@/features/apporteurs-reseau/resiliation")>()),
  lireResiliationEnCours: vi.fn(
    async () =>
      (h.s.resiliation
        ? {
            ...h.s.resiliation,
            notifieeLe: "1 décembre 2026",
            effetLe: "1 février 2027",
            preavis: true,
            emailNotifEnvoye: true,
            emailNotifEnAttente: false,
          }
        : null) satisfies Awaited<
        ReturnType<typeof import("@/features/apporteurs-reseau/resiliation").lireResiliationEnCours>
      >,
  ),
}));
vi.mock("@/features/apporteurs-reseau/page-equipe-lecture", async (original) => ({
  ...(await original<typeof import("@/features/apporteurs-reseau/page-equipe-lecture")>()),
  pageEquipeDemandable: vi.fn(async () => h.s.dossier.statut === "signe"),
  lireVuePageEquipe: vi.fn(async () => ({
    eligible: h.s.dossier.statut === "signe",
    etat: h.s.page,
    slug: h.s.page === "en_ligne" ? "camille" : null,
    aUnePhoto: h.s.page !== "aucune",
    motifPhoto: null,
    prenom: h.s.dossier.prenom,
  })),
}));
vi.mock("@/features/apporteurs-reseau/code-reservation-base", () => ({
  lireCodesReservation: vi.fn(async () => new Map(Object.entries(h.s.codesReservation))),
  assurerCodeReservation: vi.fn(async (id: string) => h.s.codesReservation[id] ?? null),
}));
vi.mock("@/features/apporteurs-reseau/carte-code", async (original) => ({
  ...(await original<typeof import("@/features/apporteurs-reseau/carte-code")>()),
  assurerCodeCarte: vi.fn(async () => "codecarte"),
  lireCodeCarte: vi.fn(async () => "codecarte"),
}));
vi.mock("@/features/apporteurs-reseau/documents-prives", async (original) => ({
  ...(await original<typeof import("@/features/apporteurs-reseau/documents-prives")>()),
  lireLivret: () => new Uint8Array(1),
}));
vi.mock("@/lib/r2-storage", async (original) => ({
  ...(await original<typeof import("@/lib/r2-storage")>()),
  isR2Configured: () => true,
  getSignedUrlR2: vi.fn(async (cle: string) => `https://stockage.test/${cle}`),
}));
vi.mock("@/server/equipe/interrupteurs", async (original) => {
  const reel = await original<typeof import("@/server/equipe/interrupteurs")>();
  return {
    ...reel,
    interrupteurEquipeActif: vi.fn(
      async (cle: string) => cle !== reel.CLES_EQUIPE.fenetreRappel || h.s.fenetreRappel,
    ),
  };
});
vi.mock("../../demandes/lecture", async (original) => ({
  ...(await original<typeof import("../../demandes/lecture")>()),
  fenetreRappelAllumee: vi.fn(async () => h.s.fenetreRappel),
  lireDemandesPourEspace: vi.fn(async () => h.s.demandes),
  // Même règle que la vraie lecture : le lien suit l'interrupteur, l'encart une fenêtre encore ouverte.
  lireAccueilDemandes: vi.fn(
    async () =>
      ({
        lien: h.s.fenetreRappel,
        fenetreOuverte:
          h.s.fenetreRappel &&
          h.s.demandes.some(
            (d) =>
              !d.ligne.repriseAt &&
              !!d.ligne.fenetreRappelFinAt &&
              d.ligne.fenetreRappelFinAt > new Date(),
          ),
        offresEnCours: 0,
        offreLimite: null,
      }) satisfies Awaited<ReturnType<typeof import("../../demandes/lecture").lireAccueilDemandes>>,
  ),
}));
vi.mock("../../demandes/lecture-accueil-appel", async (original) => ({
  ...(await original<typeof import("../../demandes/lecture-accueil-appel")>()),
  lireAccueilAppel: vi.fn(async () => {
    const appel = h.s.demandes.some((d) => d.appel);
    return {
      attendUnGeste: appel,
      rubrique: appel || (h.s.fenetreRappel && h.s.demandes.length > 0),
    } satisfies AccueilAppel;
  }),
}));
vi.mock("../../demandes/garde-lecture", async (original) => ({
  ...(await original<typeof import("../../demandes/garde-lecture")>()),
  avecGardes: vi.fn(async (d: unknown) => d),
  existeDemandeAppel: vi.fn(async () => h.s.demandes.some((x) => x.appel)),
}));
vi.mock("../../avenant-appel/EncartAvenantAppel", async (original) => ({
  ...(await original<typeof import("../../avenant-appel/EncartAvenantAppel")>()),
  lireEtatEncartAvenantAppel: vi.fn(
    async () =>
      (h.s.demandes.some((d) => d.appel) ? "attend" : null) satisfies Awaited<
        ReturnType<
          typeof import("../../avenant-appel/EncartAvenantAppel").lireEtatEncartAvenantAppel
        >
      >,
  ),
}));

vi.mock("@/features/apporteurs-reseau/page-provisoire-espace", async (original) => ({
  ...(await original<typeof import("@/features/apporteurs-reseau/page-provisoire-espace")>()),
  pageProvisoireEnLigne: vi.fn(async () => h.s.pageSurLeSite),
  surLeSiteProposable: vi.fn(async () => h.s.surLeSiteProposable),
}));
// Challenges : un challenge publié en cours et l'annonce du mois suivant (on est après le 20).
vi.mock("@/features/apporteurs-reseau/challenge-donnees", async (original) => {
  const vue = (id: string, titre: string, debutLe: string, finLe: string) => ({
    id,
    titre,
    produit: "journee_ia",
    seuil: 2,
    primeHtCents: 33300,
    debutLe,
    finLe,
    paiementJusquAu: finLe,
    affiche: null,
  });
  return {
    ...(await original<typeof import("@/features/apporteurs-reseau/challenge-donnees")>()),
    lireEncartChallenge: vi.fn(async () =>
      vue("defi-courant", "Défi inventé de décembre", "2026-12-01", "2026-12-31"),
    ),
    lireAnnonceChallenge: vi.fn(async () =>
      vue("defi-suivant", "Défi inventé de janvier", "2027-01-01", "2027-01-31"),
    ),
  };
});

const PAGES = {
  accueil: () => import("../../page"),
  entreprises: () => import("../../entreprises/page"),
  demandes: () => import("../../demandes/page"),
  documents: () => import("../../documents/page"),
  supports: () => import("../../supports/page"),
  "mes-commissions": () => import("../../mes-commissions/page"),
  factures: () => import("../../factures/page"),
  stats: () => import("../../stats/page"),
  aide: () => import("../../aide/page"),
  commissions: () => import("../../commissions/page"),
};
type Page = keyof typeof PAGES;

/** Faits hors argent cherchés dans le texte, des deux côtés (nom → motif). */
const INFORMATIONS: Record<string, RegExp> = {
  "entreprise réservée (nom)": /Boulangerie Inventée/,
  "entreprise au dernier jour (nom)": /Menuiserie Imaginaire/,
  "entreprise à l'étude (nom)": /Garage Supposé/,
  "entreprise expirée (nom)": /Fleuriste Fictive/,
  "entreprise non disponible (nom)": /Imprimerie Chimère/,
  "état « réservée »": /[Rr]éservée/,
  // Le nouvel espace dit « Reçue, en vérification » (défaut 3).
  "état « à l'étude »": /[àÀ] l.étude|Reçue, en vérification/,
  "état « expirée »": /[Ee]xpirée|a expiré/,
  "état « non disponible »": /(pas|non) disponible/i,
  "état « versée »": /[Vv]ersée/,
  "texte du contrat 2.11 (validation à la réservation)":
    /rendez-vous avec Axion-IA\.com est réservé pendant/,
  "jours restants": /\d+ jours? restants?|[Ii]l (vous )?reste \d+ jours?|encore \d+ jours?/,
  "dernier jour": /[Dd]ernier jour/,
  "message de l'équipe au candidat": /Il manque une pièce lisible/,
  "motif de refus d'une pièce (illisible)": /illisible|pas lisible/i,
  "préavis : dernier jour du contrat": /28 février 2027|28\/02\/2027/,
  "à faire : demande d'appel": new RegExp(ACCUEIL.demandeAppel),
  "à faire : avenant": new RegExp(ACCUEIL.avenant),
  "à faire : attestations": new RegExp(ACCUEIL.pieces),
  "à faire : compte bancaire": new RegExp(ACCUEIL.compteBancaire),
  "à faire : rappel": new RegExp(ACCUEIL.rappel),
  "à faire : préavis": /Votre contrat prend fin le/,
  "demande à rappeler (nom)": /Papeterie Illusoire/,
  "demande à rappeler : téléphone": /01 99 00 00 03/,
  "case « rappel avant la fin d'une offre »": /Recevoir un rappel une heure avant la fin/,
  "demande : entreprise": /Cabinet Irréel/,
  "demande : contact": /Paul Inventé/,
  "demande : téléphone": /01 99 00 00 02/,
  "demande : message du client": /au sujet d.une formation/,
  "demande reprise (nom)": /Librairie Songe/,
  "relevé mensuel": /[Rr]elevé/,
  "numéro de facture": /AXI-APP-2026-0001/,
  "numéro d'avoir": /AXI-APP-2026-0003/,
  "avenant (mention)": /[Aa]venant/,
  // Pas « page web » : le menu affiche toujours « Ma page web », l'information ne manquerait jamais.
  "page sur le site (mention)": /sur le site/i,
  "compte bancaire (mention)": /compte bancaire|IBAN/,
  "adresse e-mail de la personne": /camille@exemple\.test/,
};

const MOIS = [
  "janvier",
  "février",
  "mars",
  "avril",
  "mai",
  "juin",
  "juillet",
  "août",
  "septembre",
  "octobre",
  "novembre",
  "décembre",
];
const DATE = new RegExp(
  `\\b(\\d{1,2})(?:er)? (${MOIS.join("|")}) (\\d{4})|\\b(\\d{2})/(\\d{2})/(\\d{4})`,
  "g",
);
/** Une même date écrite de deux façons compte une seule fois : « 29/12/2026 » = « 29 décembre 2026 ». */
const dates = (texte: string) =>
  [...texte.matchAll(DATE)].map((m) =>
    m[1]
      ? `${m[3]}-${String(MOIS.indexOf(m[2]!) + 1).padStart(2, "0")}-${m[1].padStart(2, "0")}`
      : `${m[6]}-${m[5]}-${m[4]}`,
  );

const net = (t: string | null | undefined) => (t ?? "").replace(/\s+/g, " ").trim();

function elements(racine: Element | null, base: string): Set<string> {
  const sortie = new Set<string>();
  if (!racine) return sortie;
  for (const a of racine.querySelectorAll("a[href]")) {
    // « Télécharger » du nouvel espace porte `?dl=1` : c'est la même route de pièce.
    const href = a
      .getAttribute("href")!
      .split(base)
      .join("~")
      .replace(/(\/(?:factures|releves)\/[^?#]+)\?dl=1$/, "$1");
    if (href !== "#contenu") sortie.add(`lien | ${href}`);
  }
  for (const b of racine.querySelectorAll('button, summary, input[type="submit"]')) {
    const libelle = net(b.getAttribute("aria-label") ?? b.getAttribute("value") ?? "");
    const texte = b.tagName === "INPUT" ? libelle : net(b.textContent) || libelle;
    if (texte) sortie.add(`bouton | ${texte}`);
  }
  // Un saut entre les blocs, sinon deux textes voisins se collent.
  const texte = net(
    [...racine.querySelectorAll("*")]
      .flatMap((e) =>
        [...e.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent ?? ""),
      )
      .join(" "),
  );
  for (const d of dates(texte)) sortie.add(`date | ${d}`);
  const lisible = net(racine.textContent);
  for (const [nom, motif] of Object.entries(INFORMATIONS))
    if (motif.test(lisible) || motif.test(texte)) sortie.add(`information | ${nom}`);
  return sortie;
}

/** `null` : la page n'existe pas pour ce dossier (404 ou redirection). */
async function rendre(page: Page, cle: CleDossier, nouveau: boolean) {
  h.s = SITUATIONS[cle];
  vi.stubEnv("APPORTEUR_ESPACE_V10_ENABLED", nouveau ? "true" : "false");
  const { default: Composant } = (await PAGES[page]()) as unknown as {
    default: (p: unknown) => Promise<React.ReactElement>;
  };
  const { id } = h.s.dossier;
  let html: string;
  try {
    const arbre = await Composant({
      params: Promise.resolve({ id, jeton: JETON_FICTIF }),
      searchParams: Promise.resolve({}),
    });
    const erreurs: unknown[] = [];
    const flux = await renderToReadableStream(arbre, { onError: (e) => void erreurs.push(e) });
    await flux.allReady;
    html = await new Response(flux).text();
    if (erreurs.length > 0) throw erreurs[0];
  } catch (e) {
    if (e instanceof Error && /^NEXT_(NOT_FOUND|REDIRECT)/.test(e.message)) return null;
    throw e;
  }
  const doc = new DOMParser().parseFromString(html, "text/html");
  const base = `/apporteur/dossier/${id}/${JETON_FICTIF}`;
  const main = doc.querySelector("main");
  if (!main) return { page: elements(doc.body, base), cadre: new Set<string>() };
  const autour = doc.body.cloneNode(true) as HTMLElement;
  autour.querySelector("main")?.remove();
  return { page: elements(main, base), cadre: elements(autour, base) };
}

/** Clé « page | type | élément » → dossiers concernés. */
async function mesurer() {
  const manques = new Map<string, Set<CleDossier>>();
  const noter = (cle: string, d: CleDossier) =>
    manques.set(cle, (manques.get(cle) ?? new Set<CleDossier>()).add(d));
  const comptes = { pages: 0, elements: 0 };
  /** Informations réellement rendues par l'espace actuel. */
  const vues = new Set<string>();
  for (const d of CLES_DOSSIERS) {
    for (const page of Object.keys(PAGES) as Page[]) {
      const ancien = await rendre(page, d, false);
      const neuf = await rendre(page, d, true);
      if (!ancien) {
        if (neuf) noter(`${page} | page | ouverte en trop`, d);
        continue;
      }
      for (const e of [...ancien.page, ...ancien.cadre])
        if (e.startsWith("information | ")) vues.add(e.slice("information | ".length));
      comptes.pages += 1;
      if (!neuf) {
        noter(`${page} | page | introuvable`, d);
        continue;
      }
      // Corps à corps, cadre à cadre : le menu ne doit pas masquer un retrait dans le corps.
      for (const zone of ["page", "cadre"] as const) {
        comptes.elements += ancien[zone].size;
        for (const e of ancien[zone])
          if (!neuf[zone].has(e)) noter(`${zone === "cadre" ? "cadre" : page} | ${e}`, d);
      }
    }
  }
  return { manques, comptes, vues };
}

const trier = (m: Iterable<[string, Iterable<string>]>) =>
  [...m]
    .map(([cle, d]) => `${cle} [${[...d].sort().join(", ")}]`)
    .sort((a, b) => a.localeCompare(b, "fr"));

describe("parité de l'espace actuel et du nouvel espace (liens, boutons, informations hors argent)", () => {
  let mesure: Awaited<ReturnType<typeof mesurer>>;

  beforeAll(async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(MAINTENANT);
    for (const nom of [
      "APPORTEUR_MES_COMMISSIONS_ENABLED",
      "APPORTEUR_CARTE_VISITE_ENABLED",
      "APPORTEUR_SUPPORTS_FICHES_ENABLED",
      "APPORTEUR_KIT_RESEAUX_ENABLED",
      "APPORTEUR_CHANGEMENT_EMAIL_ENABLED",
      "APPORTEUR_CHANGEMENT_IBAN_ENABLED",
      "APPORTEURS_LIEN_RESERVATION_ENABLED",
      "APPORTEUR_CHALLENGES_ESPACE_ENABLED",
      "APPORTEURS_RESERVATION_SUFFIT",
    ])
      vi.stubEnv(nom, "true");
    vi.stubEnv("APPORTEUR_ESPACE_V10_PILOTES", "");
    mesure = await mesurer();
  }, 120_000);

  afterAll(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
  });

  it("la mesure porte bien sur quelque chose (jamais un vert à vide)", () => {
    expect(mesure.comptes.pages).toBeGreaterThanOrEqual(25);
    expect(mesure.comptes.elements).toBeGreaterThanOrEqual(300);
  });

  it("chaque information cherchée est vue au moins une fois dans l'espace actuel", () => {
    expect(Object.keys(INFORMATIONS).filter((nom) => !mesure.vues.has(nom))).toEqual([]);
  });

  it("les manques du nouvel espace sont exactement la liste d'exceptions", () => {
    // Un même manque peut relever de deux lignes selon le dossier : les dossiers sont réunis.
    const parManque = new Map<string, string[]>();
    for (const e of EXCEPTIONS_PARITE)
      parManque.set(e.manque, [...(parManque.get(e.manque) ?? []), ...e.dossiers]);
    const attendus = trier(parManque);
    expect(trier(mesure.manques)).toEqual(attendus);
  });

  it("chaque exception porte une date et une ligne du plan (« FORME » : avec sa note), sans doublon", () => {
    for (const e of EXCEPTIONS_PARITE) {
      expect(e.depuis, e.manque).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(e.ligne, e.manque).toMatch(/^(V-\d{2}|A-\d{2}|FORME)$/);
      if (e.ligne === "FORME") expect(e.note?.trim(), e.manque).toBeTruthy();
    }
    const couples = EXCEPTIONS_PARITE.flatMap((e) => e.dossiers.map((d) => `${e.manque} [${d}]`));
    expect(new Set(couples).size).toBe(couples.length);
  });
});
