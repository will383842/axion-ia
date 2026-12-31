// Lot 0-F : un même jeu (montants inventés), lu par les VRAIES lectures des trois écrans (espace actuel,
// nouvel espace, console) sur une base factice en mémoire. Chaque montant montré est comparé à ce qu'il
// devrait être ; les différences connues sont listées dans `ecarts-argent-attendus.ts`.
import { TEXTES_VERSEMENTS_V10 as V } from "../textes-v10/versements";
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";

import { renderToStaticMarkup } from "react-dom/server";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import type { MondeArgent } from "./commissions-jeux";

const h = vi.hoisted(() => ({ monde: null as unknown as MondeArgent }));

// ── La base factice : les seules tables et les seuls filtres que ces lectures emploient ──
vi.mock("@/lib/prisma", () => {
  type Ligne = Record<string, unknown>;
  const egal = (a: unknown, b: unknown) =>
    a instanceof Date && b instanceof Date ? a.getTime() === b.getTime() : a === b;
  const correspond = (l: Ligne, where: Ligne | undefined): boolean =>
    Object.entries(where ?? {}).every(([cle, f]) => {
      if (f === undefined) return true;
      if (cle === "OR") return (f as Ligne[]).some((w) => correspond(l, w));
      if (cle === "AND") return (f as Ligne[]).every((w) => correspond(l, w));
      if (!(cle in l)) throw new Error(`base factice : colonne inconnue « ${cle} »`);
      const v = l[cle] ?? null;
      if (f === null || typeof f !== "object" || f instanceof Date) return egal(v, f);
      return Object.entries(f as Ligne).every(([op, x]) => {
        if (op === "in") return (x as unknown[]).includes(v);
        if (op === "notIn") return v !== null && !(x as unknown[]).includes(v);
        if (op === "not") return !egal(v, x);
        if (op === "startsWith") return typeof v === "string" && v.startsWith(x as string);
        if (v === null) return false;
        if (op === "gte") return (v as Date) >= (x as Date);
        if (op === "gt") return (v as Date) > (x as Date);
        if (op === "lte") return (v as Date) <= (x as Date);
        throw new Error(`base factice : filtre inconnu « ${op} »`);
      });
    });
  const table = (lignes: () => Ligne[]) => {
    const lire = (a: { where?: Ligne; take?: number; skip?: number } = {}) => {
      const r = lignes().filter((l) => correspond(l, a.where));
      return r.slice(a.skip ?? 0, a.take === undefined ? undefined : (a.skip ?? 0) + a.take);
    };
    return {
      findMany: async (a?: Parameters<typeof lire>[0]) => lire(a),
      findFirst: async (a?: Parameters<typeof lire>[0]) => lire(a)[0] ?? null,
      findUnique: async (a?: Parameters<typeof lire>[0]) => lire(a)[0] ?? null,
      groupBy: async () => {
        const n = new Map<unknown, number>();
        for (const l of lignes()) n.set(l.statut, (n.get(l.statut) ?? 0) + 1);
        return [...n].map(([statut, c]) => ({ statut, _count: { _all: c } }));
      },
    };
  };
  const vide = () => table(() => []);
  return {
    prisma: {
      challengePrime: { findFirst: async () => null, findUnique: async () => null },
      challengePrimeVersement: { findFirst: async () => null, findUnique: async () => null },
      presentationEntreprise: table(() => h.monde.presentations),
      commissionApporteur: table(() => h.monde.commissions),
      pieceAutofactureApporteur: table(() => h.monde.pieces),
      releveMensuelApporteur: table(() => h.monde.releves),
      teamMemberDemande: table(() => h.monde.demandes),
      teamMemberDemandeAppel: table(() => h.monde.appels),
      presentationReservation: vide(),
      apporteurAffectationForcee: vide(),
      teamMemberEvent: vide(),
      factureFormation: vide(),
      apporteurRegimeTvaChangement: vide(),
      apporteurAvenant: vide(),
      apporteurReseau: table(() => [
        {
          id: h.monde.commissions[0]!.apporteurId,
          regimeTva: (h.monde.commissions[0]!.apporteur as { regimeTva: string }).regimeTva,
          numeroTva: null,
        },
      ]),
      $queryRaw: async () => [],
    },
  };
});
vi.mock("server-only", () => ({}));
vi.mock("next/navigation", () => ({
  useParams: () => ({}),
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
}));
vi.mock("../../actions-deconnexion", () => ({
  seDeconnecterAction: Object.assign(
    vi.fn(async () => {}),
    { $$FORM_ACTION: () => ({ action: "/__se-deconnecter" }) },
  ),
}));

// ── Accueil du nouvel espace : tout ce qui n'est pas l'argent est neutralisé ──
vi.mock("@/features/apporteurs-reseau/page-equipe-lecture", () => ({
  pageEquipeDemandable: async () => false,
  lireVuePageEquipe: async () => ({ eligible: false, etat: "aucune", prenom: "Marie" }),
}));
vi.mock("@/features/apporteurs-reseau/resiliation", async (original) => ({
  ...(await original<typeof import("@/features/apporteurs-reseau/resiliation")>()),
  lireResiliationEnCours: async () => null,
}));
vi.mock("@/features/apporteurs-reseau/donnees", () => ({
  lireDossierParLien: async () => null,
  etatLienDossier: async () => "ok",
  vigilanceDemandeeA: async () => false,
}));
vi.mock("@/features/apporteurs-reseau/declaration-entreprise", () => ({
  // Une déclaration : sans elle, l'accueil montre l'écran du premier jour, sans argent.
  lireDeclarationsDe: async () => [
    {
      id: "p1",
      denomination: "ENTREPRISE FICTIVE",
      recueAt: new Date("2026-09-01T09:00:00Z"),
      etat: "a_l_etude",
      jusquAu: null,
      prestation: null,
      horsGrille: false,
    },
  ],
}));
vi.mock("@/features/apporteurs-reseau/challenge-donnees", () => ({
  lireEncartChallenge: async () => null,
  lireAnnonceChallenge: async () => null,
}));
vi.mock("@/features/apporteurs-reseau/carte-code", () => ({ lireCodeCarte: async () => null }));
vi.mock("@/features/apporteurs-reseau/changement-iban-espace-lecture", () => ({
  lireSectionCompte: async () => ({ fin4: null, demandeId: null, etat: { etat: "absente" } }),
}));
vi.mock("../../demandes/lecture", () => ({
  lireAccueilDemandes: async () => ({ fenetreOuverte: false, lien: false }),
  fenetreRappelAllumee: async () => false,
}));
vi.mock("../../DepotPiece", () => ({ DepotPiece: () => null }));
vi.mock("../../DossierEnLigne", () => ({ DossierEnLigne: () => null }));
vi.mock("../../ContratLisible", () => ({ ContratLisible: () => null }));
vi.mock("../../MonCompteBancaire", () => ({ MonCompteBancaire: () => null }));

// ── Console : les gestes et les lectures hors argent ──
vi.mock("@/server/auth/garde-page", () => ({
  gardePage: async () => ({ autorise: true, role: "super_admin" }),
}));
vi.mock("@/features/apporteurs-reseau/actions-commissions", () => {
  const f = async () => undefined;
  return {
    ajusterCommissionAction: f,
    annulerRealisationAction: f,
    classerActiviteAction: f,
    constaterNonCommissionneAction: f,
    leverSuspensionAction: f,
    marquerHorsGrilleAction: f,
    marquerRealiseeAction: f,
    suspendreCommissionAction: f,
    ouvrirRibAVirerAction: f,
    qualifierCommissionAction: f,
    marquerVerseAction: f,
  };
});
vi.mock("@/features/apporteurs-reseau/actions-commission-test", () => ({
  creerCommissionTestAction: async () => undefined,
}));
vi.mock("@/features/apporteurs-reseau/actions-etablissement", () => ({
  deciderAttributionAction: async () => undefined,
}));
vi.mock("@/features/apporteurs-reseau/commandes-a-attribuer", () => ({
  lireCommandesAAttribuer: async () => [],
}));
vi.mock("@/features/apporteurs-reseau/virement-compte", () => ({
  enrichirVirements: async () => new Map(),
  gelDe: async () => null,
}));
vi.mock("@/features/apporteurs-reseau/paiement-telegram/suivi", () => ({
  lirePayesViaTelegram: async () => new Set<string>(),
}));
vi.mock("@/features/apporteurs-reseau/interrupteur-changement-iban", () => ({
  changementIbanActif: () => false,
}));

import PageCommissionsConsole from "@/app/[locale]/(admin)/[adminPrefix]/apporteurs/commissions/page";
import { OngletActiviteV10 } from "@/components/admin/apporteurs/v10/fiche/OngletActiviteV10";
import { lireMontantsPieces } from "@/features/apporteurs-reseau/design-v10/montants-pieces";
import { lireEspaceCommissions } from "@/features/apporteurs-reseau/espace-commissions";
import { relevesDeLEspace } from "@/features/apporteurs-reseau/releve-mensuel/espace";
import type { FicheApporteur } from "@/features/apporteurs-reseau/requetes-console";
import { lireStatsEspace } from "@/features/apporteurs-reseau/stats-espace-lecture";
import { totauxCommissions } from "@/features/apporteurs-reseau/totaux-commissions";

import type { ContexteEspace } from "../../_vues/contexte";
import { VueFactures } from "../../_vues/VueFactures";
import { VueMesCommissions } from "../../_vues/VueMesCommissions";
import { VueStats } from "../../_vues/VueStats";
import { VueAccueilV10 } from "../VueAccueilV10";
import { VueActiviteV10 } from "../VueActiviteV10";
import { VueFacturesV10 } from "../VueFacturesV10";
import { VueMesCommissionsV10 } from "../VueMesCommissionsV10";
import {
  AUTRE_HT,
  AUTRE_TTC,
  CAS_ARGENT,
  ID,
  JETON,
  PRIX_CLIENT,
  type CasArgent,
  type NomCasArgent,
} from "./commissions-jeux";
import { ECARTS_ARGENT_ATTENDUS } from "./ecarts-argent-attendus";

const MAINTENANT = new Date("2026-12-10T09:00:00Z");
const BASE = `/apporteur/dossier/${ID}/${JETON}`;
const CONTEXTE: ContexteEspace = { mode: "apporteur", id: ID, jeton: JETON, base: BASE };
const DOSSIER = { id: ID, prenom: "Marie" };

// ── Lire un écran ──
const texte = (html: string) =>
  html
    .replace(/<[^>]+>/g, " | ")
    .replace(/&#x27;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ");
/** Tous les montants en euros d'un morceau de page, en centimes, dans l'ordre. */
const montants = (html: string): number[] =>
  [...texte(html).matchAll(/(\d{1,3}(?: \d{3})*(?:,\d{1,2})?) ?(?:\| )*€/g)].map((m) =>
    Math.round(Number(m[1]!.replace(/ /g, "").replace(",", ".")) * 100),
  );
const tries = (xs: number[]) => [...xs].sort((a, b) => a - b);
const uniques = (xs: number[]) => tries([...new Set(xs)]);
const section = (html: string, attribut: string) =>
  new RegExp(`<section[^>]*${attribut}[\\s\\S]*?</section>`).exec(html)?.[0] ?? "";
const sans = (html: string, ...morceaux: string[]) =>
  morceaux.reduce((h2, m) => (m ? h2.replace(m, "") : h2), html);
const PIECE = /(?:\/factures\/|\/releves\/)([A-Z0-9-]+)(?:\?dl=1)?"/g;
const pieces = (...pages: string[]) =>
  [...new Set(pages.flatMap((p) => [...p.matchAll(PIECE)].map((m) => m[1]!)))].sort();

/** « Montant montré » de chaque facture de la page « Factures et relevés » du nouvel espace. */
const montantsDesFactures = (html: string): Record<string, number> =>
  Object.fromEntries(
    [...html.matchAll(/<li>[\s\S]*?<\/li>/g)].flatMap((li) => {
      const numero = /AXI-APP-\d{4}-\d{4}/.exec(li[0])?.[0];
      // La carte d'un avoir porte aussi un numéro : seule la carte d'une facture compte.
      if (!numero || !li[0].includes(`Télécharger la facture ${numero}`)) return [];
      // Le dernier montant est le net : la carte montre le total, puis l'avoir, puis le net.
      const m = montants(li[0]);
      return m.length ? [[numero, m.at(-1)!]] : [];
    }),
  );

// ── Les trois écrans d'un cas ──
interface Releve {
  /** « critère » → ce qui est montré ; à comparer à « ce qui est attendu ». */
  constats: Map<string, { montre: unknown; attendu: unknown }>;
  apporteur: string[];
}

async function relever(nom: NomCasArgent): Promise<Releve> {
  const c: CasArgent = CAS_ARGENT[nom];
  h.monde = c.monde;
  if (c.challenges) process.env.APPORTEUR_CHALLENGES_ESPACE_ENABLED = "true";
  else delete process.env.APPORTEUR_CHALLENGES_ESPACE_ENABLED;

  const constats = new Map<string, { montre: unknown; attendu: unknown }>();
  const note = (ecran: string, critere: string, montre: unknown, attendu: unknown) =>
    constats.set(`${nom}|${ecran}|${critere}`, { montre, attendu });
  const sousContrat = c.statutDossier === "signe";

  const vue = await lireEspaceCommissions({ id: ID, regimeTva: c.regime }, MAINTENANT);
  const releves = await relevesDeLEspace(ID);
  const commun = { dossier: DOSSIER, contexte: CONTEXTE, vue, releves };
  const ancien = renderToStaticMarkup(<VueMesCommissions {...commun} sousContrat={sousContrat} />);
  const nouveau = renderToStaticMarkup(
    <VueMesCommissionsV10 {...commun} sousContrat={sousContrat} />,
  );
  // La page « Factures » est fermée aux résiliés (404), dans les deux espaces.
  const anciennesFactures = sousContrat ? renderToStaticMarkup(<VueFactures {...commun} />) : "";
  const nouvellesFactures = sousContrat
    ? renderToStaticMarkup(
        <VueFacturesV10 {...commun} montants={await lireMontantsPieces(ID, vue.pieces)} />,
      )
    : "";

  // Virement à venir : hors taxes, TVA, toutes taxes comprises.
  const attenduVirement = c.virement
    ? uniques([c.virement.ht, ...(c.virement.tva ? [c.virement.tva, c.virement.ttc] : [])])
    : [];
  const virementAncien = section(ancien, 'aria-labelledby="virement"');
  // Le bloc de tête (montant du mois) précède les onglets ; ce qu'il contient suit, dans sa propre section.
  const teteNouveau = section(nouveau, 'aria-label="Prochain versement"');
  const contenuNouveau = section(nouveau, `aria-label="${V.contenu}"`);
  const virementNouveau = teteNouveau + contenuNouveau;
  note("ancien", "virement", uniques(montants(virementAncien)), attenduVirement);
  note("nouveau", "virement", uniques(montants(virementNouveau)), attenduVirement);

  // Lignes de commission : tout montant hors virement, explication et détail « pourquoi ».
  if (c.lignes) {
    note("ancien", "lignes", tries(montants(sans(ancien, virementAncien))), tries(c.lignes));
    note(
      "nouveau",
      "lignes",
      tries(
        montants(
          sans(
            nouveau,
            teteNouveau,
            contenuNouveau,
            section(nouveau, 'aria-labelledby="comment"'),
          ).replace(/<details[\s\S]*?<\/details>/g, ""),
        ),
      ),
      tries(c.lignes),
    );
  }

  // Pièces que l'apporteur peut ouvrir.
  const attendues = [...c.piecesLisibles].sort();
  if (attendues.length) {
    note("ancien", "pieces", pieces(ancien, anciennesFactures), attendues);
    note("nouveau", "pieces", pieces(nouveau, nouvellesFactures), attendues);
  }

  // Montant de chaque facture (nouvel espace seulement) : toute facture au total figé le montre, juste.
  if (sousContrat) {
    const parNumero = (o: Record<string, number>) =>
      Object.fromEntries(Object.entries(o).sort(([a], [b]) => a.localeCompare(b)));
    const montres = parNumero(montantsDesFactures(nouvellesFactures));
    note(
      "nouveau",
      "montant-facture",
      montres,
      Object.fromEntries(
        [
          ...new Set([
            ...Object.keys(montres),
            ...c.monde.pieces
              .filter((p) => p.genre === "facture" && p.totalHtCents !== null)
              .map((p) => p.numero as string),
          ]),
        ]
          .sort()
          .map((n) => [n, c.factures[n] ?? "aucun total attendu"]),
      ),
    );
  }

  // Liste coupée : le dire.
  if (vue.tronque) {
    const dit = (html: string) => /ne sont pas affich/.test(texte(html));
    note("ancien", "liste-coupee-annoncee", dit(ancien), true);
    note("nouveau", "liste-coupee-annoncee", dit(nouveau), true);
  }

  // Ce qui ne sera pas versé ne se range pas sous « À venir ».
  if (["annulee", "retenue", "sans_commission"].includes(nom)) {
    const aVenir = section(nouveau, 'aria-labelledby="a-venir"');
    // Le cas « retenue » garde une ligne due à côté : une seule ligne est attendue sous « À venir ».
    const attendues = nom === "retenue" ? 1 : 0;
    const range = (aVenir.match(/<li/g)?.length ?? 0) > attendues;
    note("nouveau", "rien-sous-a-venir", range, false);
  }

  // Toute la section « À venir », détails « Pourquoi ce montant ? » compris : la ligne elle-même peut
  // promettre ce que le détail ne dit plus.
  // La phrase d'examen est la MÊME dans l'espace actuel (`TEXTES_VERIFICATION`) : sa date borne l'examen, pas le virement.
  const aVenirDit = texte(section(nouveau, 'aria-labelledby="a-venir"')).replace(
    /Votre virement attend la fin d'un examen, au plus tard le [^.]+\./g,
    "",
  );
  // Ligne contestée ou en examen : ni délai, ni échéance de versement annoncés.
  if (nom === "litige" || nom === "examen")
    note("nouveau", "aucun-delai-promis", /au plus tard|échéance/i.test(aVenirDit), false);
  if (nom === "prime")
    note(
      "nouveau",
      "prime-dite-prime",
      /parrainage|prévoit votre contrat|Commission due/i.test(aVenirDit),
      false,
    );
  // La règle du contrat (art. 4.5) : une commission est ajustée quand le client est remboursé.
  if (nom === "avoir") {
    const regle = (html: string) =>
      texte(section(html, 'aria-labelledby="comment"'))
        .split(".")
        .some((p) => /commission/i.test(p) && /rembours/i.test(p));
    note("ancien", "regle-remboursement", regle(ancien), true);
    note("nouveau", "regle-remboursement", regle(nouveau), true);
  }

  // Accueil du nouvel espace : le prochain versement.
  if (sousContrat) {
    const accueil = texte(
      renderToStaticMarkup(
        await VueAccueilV10({
          dossier: {
            ...DOSSIER,
            nom: "Essai",
            statut: "signe",
            restreint: false,
            regimeTva: c.regime,
            ibanSaisi: true,
            aContratSigne: true,
            pieces: [],
            declarations: [],
          } as unknown as Parameters<typeof VueAccueilV10>[0]["dossier"],
          contexte: CONTEXTE,
        }),
      ),
    );
    if (vue.virementsIndisponibles)
      note("nouveau", "accueil-ne-dit-pas-aucun", /Aucun virement/i.test(accueil), false);
    else if (c.virement)
      note("nouveau", "accueil-versement", montants(accueil).includes(c.virement.ht), true);
  }

  // « Versé » sur douze mois.
  const stats = await lireStatsEspace(ID, MAINTENANT, 12);
  const statsAncien = renderToStaticMarkup(
    <VueStats dossier={DOSSIER} contexte={CONTEXTE} vue={stats} periode={12} />,
  );
  const statsNouveau = renderToStaticMarkup(
    <VueActiviteV10
      dossier={DOSSIER}
      contexte={CONTEXTE}
      vue={stats}
      periode="12"
      arriveeLe={null}
    />,
  );
  // ── Console ──
  const lignesA = c.monde.commissions.filter((l) => l.apporteurId === ID);
  const fiche = renderToStaticMarkup(
    <OngletActiviteV10
      maintenant={MAINTENANT}
      fiche={
        {
          creeAt: null,
          entreprises: [],
          commissions: lignesA,
          ...totauxCommissions(lignesA as never),
        } as unknown as FicheApporteur
      }
    >
      {null}
    </OngletActiviteV10>,
  );
  const apres = (html: string, libelle: string, cote: "avant" | "apres") => {
    const t = texte(html);
    const i = t.indexOf(libelle);
    // Libellé introuvable : un échec, pas un zéro (sauf page de statistiques vide, qui n'a aucun chiffre).
    if (i < 0) return html !== fiche && stats.vide ? 0 : null;
    const m = montants(cote === "apres" ? t.slice(i, i + 80) : t.slice(Math.max(0, i - 60), i));
    return (cote === "apres" ? m[0] : m.at(-1)) ?? 0;
  };
  note("ancien", "verse", apres(statsAncien, "Versé sur la période", "apres"), c.verse);
  note("nouveau", "verse", apres(statsNouveau, "Versé sur 12 mois", "apres"), c.verse);

  note("console", "verse", apres(fiche, "Versé (HT)", "apres"), c.verse);

  let virements: number[] = [];
  const lignesConsole: number[] = [];
  const statuts = [...new Set(c.monde.commissions.map((l) => l.statut as string))];
  for (const statut of statuts) {
    const page = renderToStaticMarkup(
      await PageCommissionsConsole({
        params: Promise.resolve({ adminPrefix: "admin-x" }),
        searchParams: Promise.resolve({ statut }),
      }),
    );
    virements = [...texte(page).matchAll(/(\d[\d ]*(?:,\d\d)?) € · \d+ ligne/g)]
      .map((m) => Math.round(Number(m[1]!.replace(/ /g, "").replace(",", ".")) * 100))
      .filter((v) => v !== AUTRE_TTC);
    // La liste commence après les onglets de statut.
    const liste = page.slice(page.lastIndexOf("?statut=retenue"));
    lignesConsole.push(...montants(liste).filter((v) => v !== AUTRE_HT && v !== PRIX_CLIENT));
  }
  const ttc = c.virementConsole === undefined ? (c.virement?.ttc ?? null) : c.virementConsole;
  note("console", "virement", virements, ttc === null ? [] : [ttc]);
  if (c.lignes) {
    note(
      "console",
      "lignes",
      tries(lignesConsole),
      tries(lignesA.slice(0, 100).map((l) => Math.abs(l.montantCents as number))),
    );
  }

  return { constats, apporteur: [ancien, nouveau, nouvellesFactures, statsNouveau] };
}

const NOMS = Object.keys(CAS_ARGENT) as NomCasArgent[];
const releves = new Map<NomCasArgent, Releve>();

beforeAll(async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(MAINTENANT);
  process.env.APPORTEUR_ESPACE_V10_ENABLED = "true";
  process.env.APPORTEUR_MES_COMMISSIONS_ENABLED = "true";
  for (const nom of NOMS) releves.set(nom, await relever(nom));
}, 120_000);
afterAll(() => {
  vi.useRealTimers();
  delete process.env.APPORTEUR_ESPACE_V10_ENABLED;
  delete process.env.APPORTEUR_MES_COMMISSIONS_ENABLED;
  delete process.env.APPORTEUR_CHALLENGES_ESPACE_ENABLED;
});

const differences = () =>
  [...releves.values()].flatMap((r) =>
    [...r.constats]
      .filter(([, v]) => JSON.stringify(v.montre) !== JSON.stringify(v.attendu))
      .map(([cle, v]) => ({ cle, ...v })),
  );

describe("argent : espace actuel, nouvel espace et console sur le même jeu", () => {
  it("aucun cas obligatoire ne manque", () => {
    const obligatoires = [
      "avoir",
      "facture_en_partie_contestee",
      "litige",
      "examen",
      "prime",
      "prime_challenges_eteints",
      "parrainage",
      "resilie",
      "simple", // avec TVA
      "sans_tva",
      "annulee",
      "retenue",
      "sans_commission",
      "liste_coupee",
      "reprise_apres_versement",
      "avoir_verse", // l'avoir sur la facture elle-même, tout versé ensemble
    ];
    expect(obligatoires.filter((n) => !(n in CAS_ARGENT))).toEqual([]);
    const l = CAS_ARGENT.liste_coupee.monde.commissions.filter((x) => x.apporteurId === ID);
    expect(l.length).toBeGreaterThan(300);
  });

  it("les différences sont exactement celles de la liste datée", () => {
    const attendues = ECARTS_ARGENT_ATTENDUS.map((e) => `${e.cas}|${e.ecran}|${e.critere}`);
    expect(new Set(attendues).size).toBe(attendues.length);
    const vues = differences();
    const nouveaux = vues.filter((d) => !attendues.includes(d.cle));
    const disparus = attendues.filter((a) => !vues.some((d) => d.cle === a));
    expect({ nouveaux, disparus }).toEqual({ nouveaux: [], disparus: [] });
  });

  it("chaque écart listé a sa référence, son lot et sa date", () => {
    for (const e of ECARTS_ARGENT_ATTENDUS) {
      expect(e.ref).toMatch(/^(A-(0[1-8]|10)|X-06)$/);
      expect(e.lot).toMatch(/^\d-[A-Z]\d?$/);
      expect(e.depuis).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    }
  });

  it("jamais le montant d'un autre apporteur dans l'espace", () => {
    for (const r of releves.values())
      for (const page of r.apporteur) {
        expect(montants(page)).not.toContain(AUTRE_HT);
        expect(page).not.toContain("AXI-APP-2026-9999");
        expect(page).not.toContain("AUTRE ENTREPRISE");
      }
  });

  it("le test ne passe pas à vide : chaque écran montre des montants à comparer", () => {
    const montre = (cas: NomCasArgent, ecran: string, critere: string) =>
      JSON.stringify(releves.get(cas)!.constats.get(`${cas}|${ecran}|${critere}`)!.montre);
    for (const ecran of ["ancien", "nouveau", "console"]) {
      expect(montre("simple", ecran, "virement")).toContain("60000");
      expect(montre("simple", ecran, "lignes")).toContain("50000");
      expect(montre("parrainage", ecran, "verse")).toBe("12500");
    }
  });
});

// ── Un seul calculateur de commission ──
function sources(dossier: string): string[] {
  return readdirSync(dossier).flatMap((n) => {
    const p = path.join(dossier, n);
    if (statSync(p).isDirectory()) return n === "__tests__" ? [] : sources(p);
    return /\.tsx?$/.test(n) && !/\.spec\./.test(n) ? [p] : [];
  });
}

describe("un seul calculateur de commission", () => {
  const RESEAU = "src/features/apporteurs-reseau";
  const lire = (f: string) => readFileSync(f, "utf8").replace(/\/\*[\s\S]*?\*\/|^\s*\/\/.*$/gm, "");

  it("les fonctions de calcul ne sont définies que dans `regles.ts`", () => {
    const definit = sources(RESEAU).filter((f) =>
      /(?:function|const)\s+calculerCommission\w*/.test(lire(f)),
    );
    expect(definit).toEqual([path.join(RESEAU, "regles.ts")]);
  });

  it("aucun écran (espaces, console) ne calcule une commission", () => {
    const ecrans = [
      "src/app/apporteur",
      "src/app/[locale]/(admin)/[adminPrefix]/apporteurs",
      "src/components/admin/apporteurs",
    ].flatMap(sources);
    expect(ecrans.length).toBeGreaterThan(100);
    expect(ecrans.filter((f) => /\bcalculerCommission\w*/.test(lire(f)))).toEqual([]);
  });
});
