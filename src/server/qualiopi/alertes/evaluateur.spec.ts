/**
 * Tests — alertes/evaluateur.ts (T15 AGENT A).
 *
 * Stratégie : mock @/lib/prisma + @/server/qualiopi/config/site-settings.
 * Vérifie les règles clés : stub-aware early-exit, referent_handicap_absent,
 * reclamation_sans_reponse_j15, emargement_manquant, qualiopi expiration,
 * bpf, veille_inactive, factures impayées, OPCO, fail-soft par règle.
 */

import { pasSigneParLeClient } from "@/server/qualiopi/devis/pas-signe-par-le-client";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

import { readFileSync } from "node:fs";
import { join } from "node:path";

// ─────────────────────────────────────────────────────────────────────────────
// Mocks
// ─────────────────────────────────────────────────────────────────────────────

vi.mock("@/lib/prisma", () => ({
  prisma: {
    reclamation: { findMany: vi.fn() },
    // QNC L06 : rappels de demi-journée, lus seulement interrupteur allumé.
    relanceJournal: { count: vi.fn() },
    enrollment: { findMany: vi.fn() },
    trainingSession: { findMany: vi.fn() },
    trainer: { findMany: vi.fn() },
    // Vigilance sous-traitance : la règle couvre les DEUX natures. [2026-08-03]
    sousTraitant: { findMany: vi.fn() },
    factureFormation: { findMany: vi.fn() },
    dossierFinancement: { findMany: vi.fn() },
    veille: { findFirst: vi.fn() },
    revueDirection: { findUnique: vi.fn(), findFirst: vi.fn() },
    rgpdDemande: { findMany: vi.fn() },
    // Refonte console phase 1 (2026-08-01) : devis dormants + signatures qui traînent.
    devis: { findMany: vi.fn() },
    documentGenere: { findMany: vi.fn() },
    // Recouvrement 2026-08-02 : relances envoyées restées sans effet.
    relanceProposee: { findMany: vi.fn() },
    // Art. 8 sous-traitance : incidents répétés d'un intervenant. [2026-08-03]
    // 🔴 `findMany` ajouté le 2026-09-05 : `formateur_desiste_session` lit le
    // registre ligne à ligne (le désistement d'AUJOURD'HUI, pas le cumul sur 24
    // mois). Sans ce mock, la règle lirait un mock non configuré, lèverait, et
    // le fail-soft PAR RÈGLE avalerait l'exception — elle serait INERTE partout,
    // tests verts compris. C'est le piège déjà payé trois fois dans ce fichier.
    incident: { groupBy: vi.fn(), findMany: vi.fn() },
    // Fraîcheur du référentiel des offres (SPEC_PART5 §A.2). [2026-08-05]
    offreSite: { findMany: vi.fn() },
    // Diaporama du kit non déposé pour une session imminente. [2026-08-05]
    interventionDocument: { findMany: vi.fn() },
    // Déblocage : cycle moteur terminé, publication en attente. [2026-08-05]
    // `count` sert R01e (catalogue_certifiant_incoherent). ⚠️ Sans lui, la règle
    // lèverait sur `undefined` et le fail-soft PAR RÈGLE l'avalerait : elle serait
    // inerte partout, tests verts compris. Même famille que `mockIdentite` ci-dessous.
    formation: { findMany: vi.fn(), count: vi.fn() },
    // 2026-09-09 — `releve_formateur_echu`, la première règle qui surveille
    // l'argent qu'on DOIT. Même piège que les six mocks ci-dessus : sans lui,
    // la règle lirait un mock non configuré, lèverait, et le fail-soft PAR
    // RÈGLE avalerait l'exception — inerte partout, tests verts compris.
    trainerStatement: { findMany: vi.fn() },
    // 🔴 2026-09-10 — LES TROIS MODÈLES QUI RENDAIENT SIX RÈGLES INERTES.
    //
    // Absents du mock, ils faisaient LEVER leurs règles ; le fail-soft PAR RÈGLE
    // avalait l'exception, et 178 tests restaient verts pendant que stderr
    // répétait « erreur règle … ». Ces six règles n'étaient pas mesurées : elles
    // étaient ABSOUTES. Le cliquet posé le 2026-09-09 mesurait la dette ;
    // celui-ci la referme.
    sessionFormateur: { findMany: vi.fn() },
    missionFormateur: { findMany: vi.fn() },
    sessionFormateurRetire: { findMany: vi.fn() },
    // 🔴 2026-09-13 — LE QUATRIEME DU MEME PIEGE, et le cliquet d'a-cote ne
    // pouvait PAS le voir. `kit_sorties_non_pretes` lit `supportFormation.count`
    // a l'INTERIEUR de la boucle sur les sessions : sur un balayage a vide,
    // `trainingSession.findMany` rend [], la boucle ne tourne jamais, et rien ne
    // leve. Le temoin « aucune regle ne doit etre INERTE » restait donc vert sur
    // un modele absent — il ne mesure que ce qu'un balayage a vide ATTEINT.
    // D'ou le cliquet STATIQUE en fin de fichier, qui LIT les deux sources au
    // lieu de les executer.
    supportFormation: { count: vi.fn() },
    // 2026-09-15 — `facture_auto_non_emise` lit le journal des factures générées
    // automatiquement (famille « e-mail non préparé »).
    activityLog: { findMany: vi.fn() },
    // Lot OPCO A7c — `etat_fonds_perime` (OPCO sans relevé) et
    // `fonds_opco_suspendus_session` lisent les relevés d'état des fonds.
    etatFondsOpco: { findMany: vi.fn() },
    // Lot 8B — `certificat_realisation_manquant` lit l'interrupteur (et LÈVE si la
    // lecture échoue) ; `avis_financeur_manquant` lit les appréciations.
    setting: { findUnique: vi.fn() },
    appreciation: { findMany: vi.fn() },
    // L5h — `convention_non_validee_avant_session` lit les e-mails garés et leurs pièces.
    emailOutbox: { findMany: vi.fn() },
  },
}));

vi.mock("@/server/qualiopi/config/site-settings", () => ({
  getQualiopiConfig: vi.fn(),
}));

// Référentiel OPCO versionné (Lot 5) — mock de la lecture (estBaremePerime reste réel).
// 🔴 2026-08-20 (`D9-3-02`) — `getOrganismeIdentite` est mocké EXPRÈS.
// Sans ce mock, la règle des mentions de facture tomberait dans le `fail-soft`
// par règle : elle ne rougirait jamais, et son alerte ne partirait jamais non
// plus. Une règle qui échoue en silence est indiscernable d'une règle qui n'a
// rien à signaler — c'est le défaut que cet audit poursuit depuis le début.
vi.mock("@/server/qualiopi/documents/organisme", () => ({
  getOrganismeIdentite: vi.fn(),
}));

vi.mock("@/server/qualiopi/financements/bareme-opco", () => ({
  listBaremesEnVigueur: vi.fn(),
  resolveBaremeOpco: vi.fn(),
}));

vi.mock("@/server/qualiopi/financements/etat-fonds-opco-lecture", () => ({
  dernierReleveEtatFonds: vi.fn(),
}));

// Vigilance URSSAF — on mocke les LECTURES (pièces + cumul annuel) ; les
// fonctions d'évaluation (seuil, sélection, péremption) restent RÉELLES : ce
// sont les mêmes que la carte conformité, et c'est précisément ce que la règle
// promet de ne pas réimplémenter.
vi.mock("@/server/qualiopi/trainers/documents", () => ({
  listTrainerDocuments: vi.fn(),
  cumulAnnuelFormateurCents: vi.fn(),
}));
// Lot G1 — le cumul retenu est celui des honoraires HT FACTURÉS, et l'alerte
// d'approche dépend des interrupteurs des relances de pièces.
vi.mock("@/server/qualiopi/formateurs-independants/vigilance-seuil-lecture", () => ({
  lireCumulsHonorairesHtCents: vi.fn(),
}));
const mockInterrupteurReclamations = vi.hoisted(() => vi.fn(async () => "eteint" as string));
vi.mock("@/server/qualiopi/reclamations/interrupteur", () => ({
  lireInterrupteurReclamations: mockInterrupteurReclamations,
}));
vi.mock("@/server/qualiopi/formateurs-independants/interrupteurs-etat", () => ({
  lireEtatsInterrupteurs: vi.fn(),
}));
// Vérification 2 — V2-A-6 : les relevés de mission dont le virement attend
// l'attestation URSSAF (la règle de la garde, lue telle quelle) ; V2-A-2 : la date de
// bascule du paiement par mission. Par défaut : aucun, et pas de bascule.
const mockEnAttenteAttestation = vi.hoisted(() => vi.fn(async () => new Set<string>()));
const mockBascule = vi.hoisted(() => vi.fn(async () => null as string | null));
vi.mock("@/server/qualiopi/formateurs-independants/paiement/virement-mission-base", () => ({
  relevesMissionEnAttenteAttestation: (...a: unknown[]) => mockEnAttenteAttestation(...(a as [])),
}));
vi.mock("@/server/qualiopi/formateurs-independants/paiement/lecture-passage", async (orig) => ({
  ...(await orig<
    typeof import("@/server/qualiopi/formateurs-independants/paiement/lecture-passage")
  >()),
  lireDateBascule: (...a: unknown[]) => mockBascule(...(a as [])),
}));

// ─────────────────────────────────────────────────────────────────────────────
// Imports
// ─────────────────────────────────────────────────────────────────────────────

import { prisma } from "@/lib/prisma";
import { getQualiopiConfig } from "@/server/qualiopi/config/site-settings";
import { getOrganismeIdentite } from "@/server/qualiopi/documents/organisme";
import { dernierReleveEtatFonds } from "@/server/qualiopi/financements/etat-fonds-opco-lecture";
import {
  listBaremesEnVigueur,
  resolveBaremeOpco,
} from "@/server/qualiopi/financements/bareme-opco";
import { listTrainerDocuments } from "@/server/qualiopi/trainers/documents";
import { lireCumulsHonorairesHtCents } from "@/server/qualiopi/formateurs-independants/vigilance-seuil-lecture";
import { lireEtatsInterrupteurs } from "@/server/qualiopi/formateurs-independants/interrupteurs-etat";
import { etatsParDefaut } from "@/server/qualiopi/formateurs-independants/interrupteurs";
import { evaluerAlertes, evaluerAlertesDetaille, PLAFOND_CANDIDATES_PAR_REGLE } from "./evaluateur";
import { ALERTE_CATALOGUE } from "./catalogue";
import { refusEmissionLieu } from "@/server/qualiopi/lieu/resolve-lieu-document";
// Catalogue des kits (module pur, non mocké) : fournit un slug RÉEL aux tests
// de diaporama_manquant_session.
import { getInterventionsByFamille } from "@/content/intervention-documents-catalog";

// ─────────────────────────────────────────────────────────────────────────────
// Helpers typed
// ─────────────────────────────────────────────────────────────────────────────

const mp = prisma as unknown as {
  activityLog: { findMany: ReturnType<typeof vi.fn> };
  etatFondsOpco: { findMany: ReturnType<typeof vi.fn> };
  reclamation: { findMany: ReturnType<typeof vi.fn> };
  relanceJournal: { count: ReturnType<typeof vi.fn> };
  enrollment: { findMany: ReturnType<typeof vi.fn> };
  trainingSession: { findMany: ReturnType<typeof vi.fn> };
  trainer: { findMany: ReturnType<typeof vi.fn> };
  sousTraitant: { findMany: ReturnType<typeof vi.fn> };
  incident: { groupBy: ReturnType<typeof vi.fn>; findMany: ReturnType<typeof vi.fn> };
  factureFormation: { findMany: ReturnType<typeof vi.fn> };
  dossierFinancement: { findMany: ReturnType<typeof vi.fn> };
  veille: { findFirst: ReturnType<typeof vi.fn> };
  revueDirection: {
    findUnique: ReturnType<typeof vi.fn>;
    findFirst: ReturnType<typeof vi.fn>;
  };
  rgpdDemande: { findMany: ReturnType<typeof vi.fn> };
  devis: { findMany: ReturnType<typeof vi.fn> };
  documentGenere: { findMany: ReturnType<typeof vi.fn> };
  emailOutbox: { findMany: ReturnType<typeof vi.fn> };
  relanceProposee: { findMany: ReturnType<typeof vi.fn> };
  offreSite: { findMany: ReturnType<typeof vi.fn> };
  interventionDocument: { findMany: ReturnType<typeof vi.fn> };
  formation: { findMany: ReturnType<typeof vi.fn>; count: ReturnType<typeof vi.fn> };
  // 🔑 CE CAST EST TENU À LA MAIN, et il ne suit PAS la fabrique de `vi.mock`
  // ci-dessus. Ajouter le modèle à la fabrique sans l'ajouter ici laisse Vitest
  // parfaitement vert — il n'exécute pas `tsc` — et ne rougit qu'en CI, à
  // l'étape « TypeScript strict ». C'est arrivé le 2026-09-09.
  trainerStatement: { findMany: ReturnType<typeof vi.fn> };
  sessionFormateur: { findMany: ReturnType<typeof vi.fn> };
  missionFormateur: { findMany: ReturnType<typeof vi.fn> };
  sessionFormateurRetire: { findMany: ReturnType<typeof vi.fn> };
  supportFormation: { count: ReturnType<typeof vi.fn> };
};

const mockGetConfig = getQualiopiConfig as ReturnType<typeof vi.fn>;
const mockIdentite = getOrganismeIdentite as ReturnType<typeof vi.fn>;
const mockListBaremes = listBaremesEnVigueur as ReturnType<typeof vi.fn>;
const mockDernierReleveFonds = dernierReleveEtatFonds as ReturnType<typeof vi.fn>;
const mockResolveBareme = resolveBaremeOpco as ReturnType<typeof vi.fn>;
const mockListTrainerDocs = listTrainerDocuments as ReturnType<typeof vi.fn>;
const mockCumuls = lireCumulsHonorairesHtCents as ReturnType<typeof vi.fn>;
const mockInterrupteurs = lireEtatsInterrupteurs as ReturnType<typeof vi.fn>;
/** Le même cumul HT facturé pour chaque formateur lu (`null` = illisible). */
const mockCumulAnnuel = {
  mockResolvedValue: (c: number | null) =>
    mockCumuls.mockImplementation(async (ids: string[]) => new Map(ids.map((id) => [id, c]))),
};

/** Configure tous les mocks prisma pour retourner des résultats vides (aucune alerte). */
function setupEmptyMocks() {
  mockListBaremes.mockResolvedValue([]); // aucun barème OPCO → pas d'alerte de péremption
  mockDernierReleveFonds.mockResolvedValue(null); // aucun relevé d'état des fonds
  mockResolveBareme.mockResolvedValue({ id: "bareme-applicable" }); // lot A4 : barème trouvé
  mockListTrainerDocs.mockResolvedValue([]); // aucune pièce formateur
  mockCumulAnnuel.mockResolvedValue(0); // sous le seuil de vigilance
  mockInterrupteurs.mockResolvedValue(etatsParDefaut()); // tout éteint
  mp.reclamation.findMany.mockResolvedValue([]);
  mp.relanceJournal.count.mockResolvedValue(0);
  mp.enrollment.findMany.mockResolvedValue([]);
  mp.trainingSession.findMany.mockResolvedValue([]);
  mp.trainer.findMany.mockResolvedValue([]);
  mp.factureFormation.findMany.mockResolvedValue([]);
  mp.dossierFinancement.findMany.mockResolvedValue([]);
  mp.veille.findFirst.mockResolvedValue({ dateVeille: new Date() }); // veille récente
  mp.revueDirection.findUnique.mockResolvedValue({ statut: "valide" }); // BPF déposé
  mp.revueDirection.findFirst.mockResolvedValue({ id: "revue-001" }); // revue récente (cadence OK)
  mp.rgpdDemande.findMany.mockResolvedValue([]);
  mp.devis.findMany.mockResolvedValue([]);
  mp.documentGenere.findMany.mockResolvedValue([]);
  mp.emailOutbox.findMany.mockResolvedValue([]);
  mp.relanceProposee.findMany.mockResolvedValue([]);
  // 🔴 [2026-08-03] Ces deux-là manquaient : `regleVigilanceSousTraitance` lisait
  // un mock non configuré, levait, et le fail-soft par règle avalait l'exception.
  // La règle était donc INERTE dans tous les tests hors de son propre bloc — une
  // régression y serait passée inaperçue.
  mp.sousTraitant.findMany.mockResolvedValue([]);
  mp.incident.groupBy.mockResolvedValue([]);
  // Même piège : sans ce mock, `formateur_desiste_session` lèverait et le
  // fail-soft par règle l'avalerait — inerte dans tous les blocs sauf le sien.
  mp.incident.findMany.mockResolvedValue([]);
  // Même piège que sousTraitant/incident ci-dessus : sans ce mock, la règle
  // offres_site_non_verifiees lirait un mock non configuré, lèverait, et le
  // fail-soft par règle l'avalerait — règle INERTE dans tous les autres blocs.
  mp.offreSite.findMany.mockResolvedValue([]);
  // Idem pour diaporama_manquant_session (lecture du kit documentaire).
  mp.interventionDocument.findMany.mockResolvedValue([]);
  // Idem pour moteur_assemble_a_publier (formations assemblées en attente).
  mp.formation.findMany.mockResolvedValue([]);
  // R01e : aucune formation ne porte de code RNCP/RS par défaut → règle muette.
  mp.formation.count.mockResolvedValue(0);
  // Aucun relevé d'honoraires en attente de paiement par défaut.
  mp.trainerStatement.findMany.mockResolvedValue([]);
  // Les six règles du cycle de vie du formateur : aucune affectation, aucune
  // mission, aucun retrait par défaut → elles s'exécutent et se taisent, au lieu
  // de lever et d'être absoutes.
  mp.sessionFormateur.findMany.mockResolvedValue([]);
  mp.missionFormateur.findMany.mockResolvedValue([]);
  mp.sessionFormateurRetire.findMany.mockResolvedValue([]);
  // `facture_auto_non_emise` : aucune facture générée automatiquement par défaut.
  mp.activityLog.findMany.mockResolvedValue([]);
  // Lot OPCO A7c : aucun relevé d'état des fonds par défaut.
  mp.etatFondsOpco.findMany.mockResolvedValue([]);
  // 🔴 2026-09-13 — `kit_sorties_non_pretes`. Zero kit imprime publie = la regle
  // ne regarde aucune session. C'est le defaut le moins contraignant, donc le bon
  // pour les autres blocs : un test qui veut la regle pose son propre `count`.
  mp.supportFormation.count.mockResolvedValue(0);
  // Idem pour facture_mentions_legales_absentes : identité légale COMPLÈTE par
  // défaut → pas d'alerte. Sans ce mock, la règle lirait `undefined.formeJuridique`,
  // lèverait, et le fail-soft l'avalerait : elle serait INERTE partout ailleurs.
  mockIdentite.mockResolvedValue({
    formeJuridique: "Société par actions simplifiée (SAS)",
    capitalSocial: "1 000 €",
    rcsVille: "Grenoble",
    siren: "938123456",
    tvaIntracom: "FR12938123456",
  });
  // Config : référent handicap et responsable qualité JOIGNABLES, qualiopi_validite dans >90j.
  //
  // ⚠️ 2026-08-23 — les e-mails ont été ajoutés ici, et ce n'est pas cosmétique.
  // R01 et R01b gardaient sur les clés `*_nom`, qui portent au registre le
  // défaut `str("Williams Jullin")` : `getQualiopiConfig` rendant ce défaut
  // quand la ligne n'existe pas, ces deux alertes ne pouvaient JAMAIS partir en
  // production. Le mock ci-dessous, en rendant `""` pour tout le reste, était le
  // seul endroit de l'univers où elles se déclenchaient. Elles gardent
  // désormais sur les clés `*_email`, qui n'ont aucun défaut.
  const now = new Date();
  const futur90 = new Date(now.getTime() + 100 * 24 * 60 * 60 * 1000);
  mockGetConfig.mockImplementation((key: string) => {
    if (key === "referent_handicap_nom") return Promise.resolve("Williams Jullin");
    if (key === "referent_handicap_email") return Promise.resolve("referent@axion-ia.com");
    if (key === "responsable_qualite_nom") return Promise.resolve("Williams Jullin");
    if (key === "responsable_qualite_email") return Promise.resolve("qualite@axion-ia.com");
    if (key === "qualiopi_validite") return Promise.resolve(futur90.toISOString().slice(0, 10));
    // BPF de l'année N-1 considéré déposé (marqueur config) → pas d'alerte BPF par défaut.
    if (key === "bpf_annee_deposee") return Promise.resolve(now.getFullYear());
    // Régime par défaut = assujetti : c'est le régime SOUS LEQUEL le n° de TVA
    // intracommunautaire est exigible. Le défaut d'un test doit être le cas le
    // plus contraignant, sinon la garde se relâche sans que personne ne l'ait
    // décidé.
    if (key === "regime_tva") return Promise.resolve("assujetti");
    return Promise.resolve("");
  });
}

// ─────────────────────────────────────────────────────────────────────────────
// Tests stub-aware
// ─────────────────────────────────────────────────────────────────────────────

describe("evaluerAlertes — stub-aware", () => {
  it("retourne [] si DATABASE_URL contient stub.invalid", async () => {
    const orig = process.env["DATABASE_URL"];
    process.env["DATABASE_URL"] = "postgresql://stub:stub@stub.invalid:5432/stub";
    const result = await evaluerAlertes();
    expect(result).toEqual([]);
    process.env["DATABASE_URL"] = orig;
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// Tests règle referent_handicap_absent
// ─────────────────────────────────────────────────────────────────────────────

describe("evaluerAlertes — referent_handicap_absent", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setupEmptyMocks();
  });

  it("crée une alerte critique si l'e-mail du référent handicap est vide", async () => {
    mockGetConfig.mockImplementation((key: string) => {
      if (key === "referent_handicap_email") return Promise.resolve("");
      if (key === "qualiopi_validite") {
        const futur = new Date(Date.now() + 100 * 24 * 60 * 60 * 1000);
        return Promise.resolve(futur.toISOString().slice(0, 10));
      }
      return Promise.resolve("");
    });

    const alertes = await evaluerAlertes();
    const a = alertes.find((x) => x.code === "referent_handicap_absent");
    expect(a).toBeDefined();
    expect(a?.niveau).toBe("critique");
    expect(a?.cibleType).toBeUndefined();
  });

  it("🔴 alerte MÊME si le nom est renseigné, dès que l'e-mail manque", async () => {
    // C'est le cas que l'ancienne règle laissait passer, et c'est le cas RÉEL :
    // sur une base vierge le nom vaut « Williams Jullin » par défaut de registre
    // alors que personne n'a rien saisi. L'auditeur attend un référent nommé ET
    // joignable ; un nom sans moyen de contact ne prouve pas la désignation.
    mockGetConfig.mockImplementation((key: string) => {
      if (key === "referent_handicap_nom") return Promise.resolve("Williams Jullin");
      if (key === "referent_handicap_email") return Promise.resolve("");
      return Promise.resolve("");
    });

    const alertes = await evaluerAlertes();
    const a = alertes.find((x) => x.code === "referent_handicap_absent");
    expect(a, "Le nom seul ne prouve rien : il a une valeur par défaut au registre.").toBeDefined();
    expect(a?.niveau).toBe("critique");
  });

  it("ne crée PAS d'alerte si l'e-mail du référent handicap est renseigné", async () => {
    const alertes = await evaluerAlertes();
    const a = alertes.find((x) => x.code === "referent_handicap_absent");
    expect(a).toBeUndefined();
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// Tests règle categories_certifiees_non_renseignees
// ─────────────────────────────────────────────────────────────────────────────
//
// 🔴 2026-08-20. La page publique affiche « La certification qualité a été
// délivrée au titre de la ou des catégories d'actions suivantes : … » — mention
// obligatoire de la marque Qualiopi. Sa valeur venait d'un DÉFAUT CODÉ EN DUR,
// à deux endroits : le site affirmait au titre du certificat une catégorie que
// personne n'avait lue dessus.
//
// Aucun `curl` ne pouvait le voir : « la config porte cette valeur » et « la
// config est vide et le défaut a parlé » rendent exactement la même page. Seule
// une alerte console peut le dire.

describe("evaluerAlertes — categories_certifiees_non_renseignees", () => {
  const CERT_ORIGINE = process.env["QUALIOPI_CERTIFICATION_OBTENUE"];

  beforeEach(() => {
    vi.clearAllMocks();
    setupEmptyMocks();
    process.env["QUALIOPI_CERTIFICATION_OBTENUE"] = "true";
  });

  afterEach(() => {
    if (CERT_ORIGINE === undefined) delete process.env["QUALIOPI_CERTIFICATION_OBTENUE"];
    else process.env["QUALIOPI_CERTIFICATION_OBTENUE"] = CERT_ORIGINE;
  });

  it("🔴 alerte quand la catégorie est vide — le site sert alors un repli", async () => {
    mockGetConfig.mockImplementation((key: string) => {
      if (key === "qualiopi_categories_certifiees") return Promise.resolve("");
      return Promise.resolve("");
    });

    const alertes = await evaluerAlertes();
    const a = alertes.find((x) => x.code === "categories_certifiees_non_renseignees");
    expect(a).toBeDefined();
    expect(a?.niveau).toBe("important");
  });

  it("se tait dès que la catégorie est renseignée", async () => {
    // Témoin de non-vacuité : sans lui, une règle qui alerterait TOUJOURS
    // passerait le cas précédent sans rien prouver de sa condition.
    mockGetConfig.mockImplementation((key: string) => {
      if (key === "qualiopi_categories_certifiees") return Promise.resolve("Bilans de compétences");
      return Promise.resolve("");
    });

    const alertes = await evaluerAlertes();
    expect(alertes.find((x) => x.code === "categories_certifiees_non_renseignees")).toBeUndefined();
  });

  it("🔴 se tait tant que la certification n'est PAS affirmée", async () => {
    // Sans revendication publique, il n'y a aucune mention à accompagner :
    // alerter là-dessus polluerait /qualiopi/a-traiter d'un devoir qui n'existe
    // pas encore — et une console qui crie pour rien apprend à être ignorée.
    process.env["QUALIOPI_CERTIFICATION_OBTENUE"] = "false";
    mockGetConfig.mockImplementation(() => Promise.resolve(""));

    const alertes = await evaluerAlertes();
    expect(alertes.find((x) => x.code === "categories_certifiees_non_renseignees")).toBeUndefined();
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// Tests règle responsable_qualite_absent
// ─────────────────────────────────────────────────────────────────────────────

describe("evaluerAlertes — responsable_qualite_absent", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setupEmptyMocks();
  });

  it("crée une alerte importante si l'e-mail du responsable qualité est vide", async () => {
    mockGetConfig.mockImplementation((key: string) => {
      if (key === "referent_handicap_email") return Promise.resolve("referent@axion-ia.com");
      if (key === "responsable_qualite_nom") return Promise.resolve("Williams Jullin");
      if (key === "responsable_qualite_email") return Promise.resolve("");
      if (key === "qualiopi_validite") {
        const futur = new Date(Date.now() + 100 * 24 * 60 * 60 * 1000);
        return Promise.resolve(futur.toISOString().slice(0, 10));
      }
      if (key === "bpf_annee_deposee") return Promise.resolve(new Date().getFullYear());
      return Promise.resolve("");
    });

    const alertes = await evaluerAlertes();
    const a = alertes.find((x) => x.code === "responsable_qualite_absent");
    expect(a).toBeDefined();
    expect(a?.niveau).toBe("important");
    expect(a?.cibleType).toBeUndefined();
  });

  it("ne crée PAS d'alerte si l'e-mail du responsable qualité est renseigné", async () => {
    const alertes = await evaluerAlertes();
    const a = alertes.find((x) => x.code === "responsable_qualite_absent");
    expect(a).toBeUndefined();
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// Tests règle reclamation_sans_reponse_j15
// ─────────────────────────────────────────────────────────────────────────────

describe("evaluerAlertes — reclamation_sans_reponse_j15", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setupEmptyMocks();
  });

  it("crée une alerte critique par réclamation en retard", async () => {
    mp.reclamation.findMany.mockResolvedValue([
      {
        id: "rec-001",
        numero: "AXI-REC-2026-001",
        reclamantNom: "Jean Dupont",
        dateReception: new Date(Date.now() - 20 * 24 * 60 * 60 * 1000),
      },
    ]);

    const alertes = await evaluerAlertes();
    const recs = alertes.filter((x) => x.code === "reclamation_sans_reponse_j15");
    expect(recs).toHaveLength(1);
    expect(recs[0]?.niveau).toBe("critique");
    expect(recs[0]?.cibleType).toBe("Reclamation");
    expect(recs[0]?.cibleId).toBe("rec-001");
  });

  it("interrupteur éteint : les réclamations qui ont des étapes retombent sur le J+15", async () => {
    mockInterrupteurReclamations.mockResolvedValue("eteint");
    await evaluerAlertes();
    const where = mp.reclamation.findMany.mock.calls[0]?.[0]?.where;
    expect(where).not.toHaveProperty("etapes");
  });

  it("interrupteur allumé : le J+15 laisse le cycle daté à ses échéances", async () => {
    mockInterrupteurReclamations.mockResolvedValue("actif");
    await evaluerAlertes();
    const where = mp.reclamation.findMany.mock.calls[0]?.[0]?.where;
    expect(where).toHaveProperty("etapes", { none: {} });
    mockInterrupteurReclamations.mockResolvedValue("eteint");
  });

  it("lecture de l'interrupteur en erreur : traité comme éteint", async () => {
    mockInterrupteurReclamations.mockRejectedValueOnce(new Error("DB"));
    await evaluerAlertes();
    const where = mp.reclamation.findMany.mock.calls[0]?.[0]?.where;
    expect(where).not.toHaveProperty("etapes");
  });

  it("ne crée PAS d'alerte si aucune réclamation en retard", async () => {
    const alertes = await evaluerAlertes();
    const recs = alertes.filter((x) => x.code === "reclamation_sans_reponse_j15");
    expect(recs).toHaveLength(0);
  });

  it("crée plusieurs alertes si plusieurs réclamations en retard", async () => {
    mp.reclamation.findMany.mockResolvedValue([
      {
        id: "rec-001",
        numero: "AXI-REC-001",
        reclamantNom: "Alice",
        dateReception: new Date(Date.now() - 20 * 24 * 60 * 60 * 1000),
      },
      {
        id: "rec-002",
        numero: "AXI-REC-002",
        reclamantNom: "Bob",
        dateReception: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000),
      },
    ]);

    const alertes = await evaluerAlertes();
    const recs = alertes.filter((x) => x.code === "reclamation_sans_reponse_j15");
    expect(recs).toHaveLength(2);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// Tests règle emargement_manquant
// ─────────────────────────────────────────────────────────────────────────────

describe("evaluerAlertes — emargement_manquant", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setupEmptyMocks();
  });

  it("crée une alerte critique par enrollment sans émargement >48h", async () => {
    mp.enrollment.findMany.mockImplementation(
      ({ where }: { where?: { emargementSigneAt?: unknown } }) => {
        // Retourne des enrollments pour la première requête (emargement_manquant)
        if (where && "emargementSigneAt" in where && where.emargementSigneAt === null) {
          return Promise.resolve([
            {
              id: "enr-001",
              trainee: { nom: "Martin", prenom: "Claire" },
              session: { id: "ses-001", numero: "SES-2026-001" },
            },
          ]);
        }
        return Promise.resolve([]);
      },
    );

    const alertes = await evaluerAlertes();
    const emarg = alertes.filter((x) => x.code === "emargement_manquant");
    expect(emarg.length).toBeGreaterThanOrEqual(1);
    if (emarg.length > 0) {
      expect(emarg[0]?.niveau).toBe("critique");
      expect(emarg[0]?.cibleType).toBe("Enrollment");
    }
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// Tests règle session_sans_formateur
// ─────────────────────────────────────────────────────────────────────────────

describe("evaluerAlertes — session_sans_formateur", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setupEmptyMocks();
  });

  it("crée une alerte importante par session à J-7 sans formateur principal", async () => {
    mp.trainingSession.findMany.mockImplementation(
      ({ where }: { where?: { formateurPrincipalId?: unknown } }) => {
        if (where && "formateurPrincipalId" in where && where.formateurPrincipalId === null) {
          return Promise.resolve([
            {
              id: "ses-042",
              numero: "SES-2026-042",
              titreSession: "IA Express — Entreprise Exemple",
              dateDebut: new Date(Date.now() + 3 * 24 * 60 * 60 * 1000),
            },
          ]);
        }
        return Promise.resolve([]);
      },
    );

    const alertes = await evaluerAlertes();
    const a = alertes.find((x) => x.code === "session_sans_formateur");
    expect(a).toBeDefined();
    expect(a?.niveau).toBe("important");
    expect(a?.cibleType).toBe("TrainingSession");
    expect(a?.cibleId).toBe("ses-042");
    expect(a?.message).toContain("SES-2026-042");
  });

  it("aucune alerte quand toutes les sessions proches ont un formateur", async () => {
    const alertes = await evaluerAlertes();
    expect(alertes.find((x) => x.code === "session_sans_formateur")).toBeUndefined();
  });

  // 🔴 La borne basse de 365 jours est VOULUE (une non-conformité réelle ne doit
  // pas disparaître en silence), mais le titre et le verbe restaient au futur :
  // « Session à J-7 … démarre le 08/07/2026 » sur une session commencée depuis
  // 25 jours. Une alerte qui annonce au futur un fait accompli se lit comme un
  // bug du système, et on cesse de la lire.
  it("parle au PASSÉ quand la session a déjà démarré", async () => {
    mp.trainingSession.findMany.mockImplementation(
      ({ where }: { where?: { formateurPrincipalId?: unknown } }) => {
        if (where && "formateurPrincipalId" in where && where.formateurPrincipalId === null) {
          return Promise.resolve([
            {
              id: "ses-001",
              numero: "SES-2026-001",
              titreSession: "Découverte de l'IA générative",
              dateDebut: new Date(Date.now() - 25 * 24 * 60 * 60 * 1000),
              client: null,
            },
          ]);
        }
        return Promise.resolve([]);
      },
    );

    const alertes = await evaluerAlertes();
    const a = alertes.find((x) => x.code === "session_sans_formateur");
    expect(a?.titre).toBe("Session démarrée sans formateur principal");
    expect(a?.message).toContain("a démarré le");
    expect(a?.message).not.toContain("démarre le 0");
    // Sans client rattaché, on le DIT : c'est souvent l'anomalie elle-même.
    expect(a?.message).toContain("aucun client rattaché");
  });

  // 🔴 Les alertes ne nommaient que le numéro de session. Il fallait ouvrir la
  // fiche pour savoir de QUI il s'agit — impraticable dès quelques sessions.
  it("nomme le client dans le message", async () => {
    mp.trainingSession.findMany.mockImplementation(
      ({ where }: { where?: { formateurPrincipalId?: unknown } }) => {
        if (where && "formateurPrincipalId" in where && where.formateurPrincipalId === null) {
          return Promise.resolve([
            {
              id: "ses-003",
              numero: "SES-2026-003",
              titreSession: "IA pour l'immobilier",
              dateDebut: new Date(Date.now() + 3 * 24 * 60 * 60 * 1000),
              client: { raisonSociale: "INVEST SUN" },
            },
          ]);
        }
        return Promise.resolve([]);
      },
    );

    const alertes = await evaluerAlertes();
    const a = alertes.find((x) => x.code === "session_sans_formateur");
    expect(a?.message).toContain("INVEST SUN");
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// Tests règle diaporama_manquant_session
// ─────────────────────────────────────────────────────────────────────────────

/**
 * R03quater — le slot `diaporama` du kit (LE .pptx projeté) n'est pas déposé
 * pour une session imminente. Jointure PAR CONVENTION Formation.slug ===
 * interventionSlug, résolue strictement — jamais devinée : les tests couvrent
 * le slug non résolvable (sur-mesure/dupliquée → silence VOULU).
 *
 * Discriminant du mock : cette règle est la SEULE à sélectionner `formation`
 * dans trainingSession.findMany — c'est sur le `select` qu'on la reconnaît.
 */
describe("evaluerAlertes — diaporama_manquant_session", () => {
  // Slug RÉEL du catalogue (la règle résout contre la famille formation) :
  // un slug inventé ferait passer le test « slug non résolvable » par vacuité.
  const KIT_SLUG = getInterventionsByFamille("formation")[0]!.slug;

  function mockSessionAvecFormation(slug: string, dateDebut: Date) {
    mp.trainingSession.findMany.mockImplementation(
      ({ select }: { select?: { formation?: unknown } }) => {
        if (select && "formation" in select) {
          return Promise.resolve([
            {
              id: "ses-200",
              numero: "SES-2026-200",
              titreSession: "IA Express — Entreprise Exemple",
              statut: "planifiee",
              dateDebut,
              client: { raisonSociale: "INVEST SUN" },
              formation: { slug },
            },
          ]);
        }
        return Promise.resolve([]);
      },
    );
  }

  beforeEach(() => {
    vi.clearAllMocks();
    setupEmptyMocks();
  });

  it("lève l'alerte quand le slot diaporama n'est pas déposé (session à J-3)", async () => {
    mockSessionAvecFormation(KIT_SLUG, new Date(Date.now() + 3 * 24 * 60 * 60 * 1000));
    mp.interventionDocument.findMany.mockResolvedValue([]);

    const alertes = await evaluerAlertes();
    const a = alertes.find((x) => x.code === "diaporama_manquant_session");
    expect(a).toBeDefined();
    expect(a?.niveau).toBe("important");
    expect(a?.cibleType).toBe("TrainingSession");
    expect(a?.cibleId).toBe("ses-200");
    expect(a?.message).toContain("SES-2026-200");
    // Le message dit OÙ déposer : le slug du kit dans Documents interventions.
    expect(a?.message).toContain(KIT_SLUG);
    expect(a?.message).toContain("Documents interventions");
  });

  it("PAS d'alerte quand le diaporama est déposé (version courante publiée)", async () => {
    mockSessionAvecFormation(KIT_SLUG, new Date(Date.now() + 3 * 24 * 60 * 60 * 1000));
    // Le `slot` fait partie du select depuis 2026-08-05 : une lecture unique
    // sert à la fois « ce slug a un kit » et « le diaporama y est ».
    mp.interventionDocument.findMany.mockResolvedValue([
      { interventionSlug: KIT_SLUG, slot: "diaporama" },
    ]);

    const alertes = await evaluerAlertes();
    expect(alertes.find((x) => x.code === "diaporama_manquant_session")).toBeUndefined();
  });

  it("un kit présent SANS diaporama lève bien l'alerte (autres slots déposés)", async () => {
    mockSessionAvecFormation(KIT_SLUG, new Date(Date.now() + 3 * 24 * 60 * 60 * 1000));
    mp.interventionDocument.findMany.mockResolvedValue([
      { interventionSlug: KIT_SLUG, slot: "guide_animation" },
    ]);

    const alertes = await evaluerAlertes();
    expect(alertes.find((x) => x.code === "diaporama_manquant_session")).toBeDefined();
  });

  // 🔴 Le contrat a changé le 2026-08-05 : la règle lit maintenant les dépôts
  // AVANT de résoudre, parce qu'un kit réellement déposé prime sur le
  // catalogue (34 formations en prod avaient un kit invisible). Ce qui doit
  // rester garanti n'est donc plus « on ne lit pas », mais « une formation
  // sans kit ne produit AUCUNE alerte » — le silence voulu.
  it("PAS d'alerte pour un slug sans kit ni catalogue (sur-mesure/dupliquée)", async () => {
    mockSessionAvecFormation("ia-express-copie", new Date(Date.now() + 3 * 24 * 60 * 60 * 1000));
    mp.interventionDocument.findMany.mockResolvedValue([]);

    const alertes = await evaluerAlertes();
    expect(alertes.find((x) => x.code === "diaporama_manquant_session")).toBeUndefined();
  });

  it("un slug HORS catalogue mais avec kit déposé redevient surveillé", async () => {
    // Le cas prod : slug hérité de l'offre d'avant juillet, kit bien déposé,
    // diaporama absent → l'alerte doit se lever (elle était muette avant).
    mockSessionAvecFormation("agents-automatisations", new Date(Date.now() + 3 * 86_400_000));
    mp.interventionDocument.findMany.mockResolvedValue([
      { interventionSlug: "agents-automatisations", slot: "guide_animation" },
    ]);

    const alertes = await evaluerAlertes();
    expect(alertes.find((x) => x.code === "diaporama_manquant_session")).toBeDefined();
  });

  it("parle au PASSÉ quand la session a déjà démarré", async () => {
    mockSessionAvecFormation(KIT_SLUG, new Date(Date.now() - 5 * 24 * 60 * 60 * 1000));
    mp.interventionDocument.findMany.mockResolvedValue([]);

    const alertes = await evaluerAlertes();
    const a = alertes.find((x) => x.code === "diaporama_manquant_session");
    expect(a?.message).toContain("a démarré le");
  });

  it("émet un WHERE borné (statuts actifs, fenêtre J-7 / -365 j) et cible le slot diaporama déposé", async () => {
    mockSessionAvecFormation(KIT_SLUG, new Date(Date.now() + 3 * 24 * 60 * 60 * 1000));
    mp.interventionDocument.findMany.mockResolvedValue([]);

    await evaluerAlertes();

    // La requête sessions de CETTE règle (la seule à sélectionner `formation`).
    const call = mp.trainingSession.findMany.mock.calls.find(
      (c: Array<{ select?: { formation?: unknown } }>) => c[0]?.select?.formation !== undefined,
    ) as
      | [
          {
            where: {
              statut: { in: string[] };
              dateDebut: { lte: Date; gte: Date };
            };
          },
        ]
      | undefined;
    expect(call).toBeDefined();
    expect(call![0].where.statut).toEqual({ in: ["planifiee", "en_cours"] });
    expect(call![0].where.dateDebut.lte).toBeInstanceOf(Date);
    expect(call![0].where.dateDebut.gte).toBeInstanceOf(Date);
    // Borne basse ~365 j : garde anti-salve du premier passage.
    const fenetreJours =
      (call![0].where.dateDebut.lte.getTime() - call![0].where.dateDebut.gte.getTime()) /
      (24 * 60 * 60 * 1000);
    expect(Math.round(fenetreJours)).toBe(372);

    // La lecture du kit ne compte que les dépôts RÉELS (version courante
    // publiée). Depuis 2026-08-05 elle ne filtre plus sur le slot : le `slot`
    // est SÉLECTIONNÉ et trié en mémoire, car la même lecture doit dire à la
    // fois « ce slug a un kit » et « le diaporama y est ».
    const docCall = mp.interventionDocument.findMany.mock.calls[0] as [
      { where: { currentVersionId: { not: null } }; select: Record<string, boolean> },
    ];
    expect(docCall[0].where.currentVersionId).toEqual({ not: null });
    expect(docCall[0].select.slot).toBe(true);
    expect(docCall[0].select.interventionSlug).toBe(true);
  });
});

/**
 * R03ter — session bloquée en `en_cours`.
 *
 * Angle mort comblé : R03 (`emargement_manquant`) exige `statut: "realisee"`,
 * que la clôture automatique refuse de poser sans trace de présence. Une session
 * non émargée n'était donc signalée par AUCUNE règle.
 */
describe("regleSessionBloqueeEnCours", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setupEmptyMocks();
  });

  it("crée une alerte critique par session en_cours terminée depuis +72 h", async () => {
    mp.trainingSession.findMany.mockImplementation(
      ({ where }: { where?: { statut?: unknown } }) => {
        if (where && where.statut === "en_cours") {
          return Promise.resolve([
            {
              id: "ses-099",
              numero: "SES-2026-099",
              dateFin: new Date(Date.now() - 5 * 24 * 60 * 60 * 1000),
              _count: { enrollments: 12 },
            },
          ]);
        }
        return Promise.resolve([]);
      },
    );

    const alertes = await evaluerAlertes();
    const a = alertes.find((x) => x.code === "session_bloquee_en_cours");
    expect(a).toBeDefined();
    expect(a?.niveau).toBe("critique");
    expect(a?.cibleType).toBe("TrainingSession");
    expect(a?.cibleId).toBe("ses-099");
    expect(a?.message).toContain("SES-2026-099");
    // Le message doit dire POURQUOI c'est grave, pas seulement constater.
    expect(a?.message).toContain("12");
    expect(a?.message).toContain("BPF");
  });

  it("aucune alerte quand aucune session n'est bloquée", async () => {
    const alertes = await evaluerAlertes();
    expect(alertes.find((x) => x.code === "session_bloquee_en_cours")).toBeUndefined();
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// Tests règle qualiopi_expiration
// ─────────────────────────────────────────────────────────────────────────────

describe("evaluerAlertes — qualiopi expiration", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setupEmptyMocks();
  });

  it("crée qualiopi_expire si la date est dépassée", async () => {
    const passe = new Date(Date.now() - 5 * 24 * 60 * 60 * 1000);
    mockGetConfig.mockImplementation((key: string) => {
      if (key === "referent_handicap_nom") return Promise.resolve("Will");
      if (key === "qualiopi_validite") return Promise.resolve(passe.toISOString().slice(0, 10));
      return Promise.resolve("");
    });

    const alertes = await evaluerAlertes();
    const a = alertes.find((x) => x.code === "qualiopi_expire");
    expect(a).toBeDefined();
    expect(a?.niveau).toBe("critique");
  });

  it("crée qualiopi_expire_j30 si la date est dans ≤30 jours", async () => {
    const j20 = new Date(Date.now() + 20 * 24 * 60 * 60 * 1000);
    mockGetConfig.mockImplementation((key: string) => {
      if (key === "referent_handicap_nom") return Promise.resolve("Will");
      if (key === "qualiopi_validite") return Promise.resolve(j20.toISOString().slice(0, 10));
      return Promise.resolve("");
    });

    const alertes = await evaluerAlertes();
    const a = alertes.find((x) => x.code === "qualiopi_expire_j30");
    expect(a).toBeDefined();
    expect(a?.niveau).toBe("critique");
  });

  it("crée qualiopi_expire_j90 si la date est dans ≤90 jours", async () => {
    const j60 = new Date(Date.now() + 60 * 24 * 60 * 60 * 1000);
    mockGetConfig.mockImplementation((key: string) => {
      if (key === "referent_handicap_nom") return Promise.resolve("Will");
      if (key === "qualiopi_validite") return Promise.resolve(j60.toISOString().slice(0, 10));
      return Promise.resolve("");
    });

    const alertes = await evaluerAlertes();
    const a = alertes.find((x) => x.code === "qualiopi_expire_j90");
    expect(a).toBeDefined();
    expect(a?.niveau).toBe("important");
  });

  it("ne crée aucune alerte Qualiopi si la date est dans >90 jours", async () => {
    const alertes = await evaluerAlertes(); // setupEmptyMocks a >90 jours
    const qualiopi = alertes.filter((x) => x.code.startsWith("qualiopi_expire"));
    expect(qualiopi).toHaveLength(0);
  });

  it("ne crée PAS d'alerte si qualiopi_validite est vide", async () => {
    mockGetConfig.mockImplementation((key: string) => {
      if (key === "referent_handicap_nom") return Promise.resolve("Will");
      if (key === "qualiopi_validite") return Promise.resolve("");
      return Promise.resolve("");
    });

    const alertes = await evaluerAlertes();
    const qualiopi = alertes.filter((x) => x.code.startsWith("qualiopi_expire"));
    expect(qualiopi).toHaveLength(0);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// Tests règle BPF
// ─────────────────────────────────────────────────────────────────────────────

describe("evaluerAlertes — BPF", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setupEmptyMocks();
  });

  it("ne crée PAS d'alerte BPF si le BPF de l'année est déposé (bpf_annee_deposee)", async () => {
    // setupEmptyMocks règle déjà bpf_annee_deposee = année courante (≥ N-1) → déposé.
    const alertes = await evaluerAlertes();
    const bpf = alertes.filter((x) => x.code.startsWith("bpf_"));
    expect(bpf).toHaveLength(0);
  });

  it("crée bpf_a_deposer si BPF non déposé + date > 1er avril + ORGANISME DÉCLARÉ", async () => {
    const now = new Date();
    const futur90 = new Date(now.getTime() + 100 * 24 * 60 * 60 * 1000);
    // BPF non déposé (année 0) → l'alerte BPF dépend de la date courante.
    // 🔴 F56 — le NDA est désormais INDISPENSABLE : sans déclaration d'activité,
    // aucun BPF n'est dû et la règle ne doit rien lever (cf. cas suivant).
    mockGetConfig.mockImplementation((key: string) => {
      if (key === "referent_handicap_nom") return Promise.resolve("Williams Jullin");
      if (key === "qualiopi_validite") return Promise.resolve(futur90.toISOString().slice(0, 10));
      if (key === "bpf_annee_deposee") return Promise.resolve(0);
      if (key === "nda_numero") return Promise.resolve("84691234567");
      return Promise.resolve("");
    });

    const alertes = await evaluerAlertes();
    const bpf = alertes.filter((x) => x.code.startsWith("bpf_"));

    // Si on est avant le 1er avril, aucune alerte BPF
    const annee = now.getFullYear();
    const avrilThreshold = new Date(`${annee}-04-01`);
    if (now < avrilThreshold) {
      expect(bpf).toHaveLength(0);
    } else {
      expect(bpf.length).toBeGreaterThanOrEqual(1);
    }
  });

  // 🔴 F56 — l'obligation de déposer un BPF (art. L6352-11) ne naît qu'avec la
  // DÉCLARATION D'ACTIVITÉ. Sans NDA, l'organisme n'en est pas un au sens du code
  // du travail : il ne doit aucun bilan. La règle affichait pourtant « BPF en
  // retard — régularisation urgente auprès de la DREETS » en CRITIQUE, sur un
  // écran qu'un certificateur peut ouvrir. Constaté en production le 2026-07-26.
  it("F56 : ne crée AUCUNE alerte BPF si l'organisme n'a pas de NDA", async () => {
    mockGetConfig.mockImplementation((key: string) => {
      if (key === "referent_handicap_nom") return Promise.resolve("Williams Jullin");
      if (key === "bpf_annee_deposee") return Promise.resolve(0);
      if (key === "nda_numero") return Promise.resolve("");
      return Promise.resolve("");
    });

    const alertes = await evaluerAlertes();

    expect(alertes.filter((x) => x.code.startsWith("bpf_"))).toHaveLength(0);
  });

  // 🔴 2026-09-07 — LE GARDE-FOU F56 S'ARRÊTAIT UNE QUESTION TROP TÔT.
  //
  // Il demandait « y a-t-il un NDA ? ». Il manquait « DEPUIS QUAND ? ». Un NDA
  // obtenu en 2026 ne crée aucune obligation pour 2025 : l'organisme n'existait
  // pas. Constaté en production ce jour-là — société constituée en juillet 2026,
  // activité ouverte le 1er septembre 2026, et le tableau de bord affichait en
  // CRITIQUE « Le BPF 2025 aurait dû être déposé avant le 31 mai ».
  //
  // C'est le cas de TOUT organisme nouvellement déclaré, donc le plus fréquent
  // au démarrage — et le premier qu'un certificateur voit.
  it("ne crée AUCUNE alerte BPF pour une année ANTÉRIEURE à la déclaration", async () => {
    const anneeCourante = new Date().getFullYear();
    mockGetConfig.mockImplementation((key: string) => {
      if (key === "referent_handicap_nom") return Promise.resolve("Williams Jullin");
      if (key === "bpf_annee_deposee") return Promise.resolve(0);
      if (key === "nda_numero") return Promise.resolve("84691234567");
      // Déclaré CETTE année : le bilan de l'année précédente n'est pas dû.
      if (key === "nda_annee_declaration") return Promise.resolve(anneeCourante);
      return Promise.resolve("");
    });

    const alertes = await evaluerAlertes();

    expect(alertes.filter((x) => x.code.startsWith("bpf_"))).toHaveLength(0);
  });

  // 🔑 TÉMOIN POSITIF, indispensable : sans lui, une règle qui ne lèverait PLUS
  // JAMAIS d'alerte BPF passerait le test ci-dessus au vert. « Aucune alerte »
  // est le rendu attendu du cas correct ET celui d'une règle morte.
  it("TÉMOIN POSITIF : un organisme déclaré AVANT l'année du bilan le doit bien", async () => {
    const anneeBpf = new Date().getFullYear() - 1;
    mockGetConfig.mockImplementation((key: string) => {
      if (key === "referent_handicap_nom") return Promise.resolve("Williams Jullin");
      if (key === "bpf_annee_deposee") return Promise.resolve(0);
      if (key === "nda_numero") return Promise.resolve("84691234567");
      // Déclaré l'année du bilan : l'obligation existe (même à zéro d'activité).
      if (key === "nda_annee_declaration") return Promise.resolve(anneeBpf);
      return Promise.resolve("");
    });

    const alertes = await evaluerAlertes();
    const bpf = alertes.filter((x) => x.code.startsWith("bpf_"));

    // Les seuils BPF sont des dates légales : avant le 1er avril, rien n'est dû
    // encore. On n'exige donc l'alerte que dans la fenêtre où elle existe.
    const now = new Date();
    if (now >= new Date(`${now.getFullYear()}-04-01`)) {
      expect(
        bpf.length,
        "la règle BPF ne lève plus rien : le test d'antériorité l'a peut-être rendue muette",
      ).toBeGreaterThanOrEqual(1);
    }
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// Tests règle veille_inactive_j45
// ─────────────────────────────────────────────────────────────────────────────

describe("evaluerAlertes — veille_inactive_j45", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setupEmptyMocks();
  });

  it("crée une alerte si aucune entrée de veille", async () => {
    mp.veille.findFirst.mockResolvedValue(null);

    const alertes = await evaluerAlertes();
    const a = alertes.find((x) => x.code === "veille_inactive_j45");
    expect(a).toBeDefined();
    expect(a?.niveau).toBe("important");
  });

  it("crée une alerte si dernière veille il y a >45 jours", async () => {
    mp.veille.findFirst.mockResolvedValue({
      dateVeille: new Date(Date.now() - 50 * 24 * 60 * 60 * 1000),
    });

    const alertes = await evaluerAlertes();
    const a = alertes.find((x) => x.code === "veille_inactive_j45");
    expect(a).toBeDefined();
  });

  it("ne crée PAS d'alerte si dernière veille il y a <45 jours", async () => {
    mp.veille.findFirst.mockResolvedValue({
      dateVeille: new Date(Date.now() - 10 * 24 * 60 * 60 * 1000),
    });

    const alertes = await evaluerAlertes();
    const a = alertes.find((x) => x.code === "veille_inactive_j45");
    expect(a).toBeUndefined();
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// Tests règle factures_impayees
// ─────────────────────────────────────────────────────────────────────────────

describe("evaluerAlertes — factures impayées", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setupEmptyMocks();
  });

  /** Récupère l'argument du `findMany` de la règle des impayés (par son select). */
  function whereDesImpayes(): Record<string, unknown> | null {
    for (const call of mp.factureFormation.findMany.mock.calls) {
      const arg = call[0] as {
        where?: Record<string, unknown>;
        select?: Record<string, unknown>;
      };
      // La règle des impayés est la seule à sélectionner `statut` avec un
      // `echeanceAt` NON nul dans son filtre.
      const w = arg.where as { echeanceAt?: unknown } | undefined;
      const ech = w?.echeanceAt as { not?: unknown } | undefined;
      if (arg.select?.["statut"] === true && ech?.not === null) {
        return arg.where ?? null;
      }
    }
    return null;
  }

  // 🔴 LE test qui manquait. L'ancien spec mockait `findMany` sans jamais
  // regarder le `where` : il passait au vert sur du CODE MORT. Le filtre
  // omettait `en_retard`, alors que le cron de 06:30 UTC y bascule toute facture
  // échue AVANT que le cron d'alertes de 07:00 UTC ne s'exécute. La requête ne
  // pouvait donc plus ramener une seule ligne — et le test ne le voyait pas.
  it("le WHERE inclut « en_retard » (sans quoi la règle est du code mort)", async () => {
    mp.factureFormation.findMany.mockResolvedValue([]);
    await evaluerAlertes();

    const where = whereDesImpayes();
    expect(where, "aucun findMany reconnaissable pour la règle des impayés").not.toBeNull();
    const statut = where?.["statut"] as { in?: string[] } | undefined;
    expect(statut?.in).toContain("en_retard");
    expect(statut?.in).toContain("emise");
    expect(statut?.in).toContain("partiellement_payee");
    // Un avoir n'est pas une créance.
    expect(where?.["avoirDeId"]).toBeNull();
  });

  it("crée facture_impayee_j60 pour une facture impayée >60j", async () => {
    mp.factureFormation.findMany.mockResolvedValue([
      {
        id: "fac-002",
        numero: "AXI-FAC-2026-002",
        statut: "en_retard",
        echeanceAt: new Date(Date.now() - 65 * 24 * 60 * 60 * 1000),
        montantHtCents: 100_000,
        montantTvaCents: 20_000,
        montantTtcCents: 120_000,
        payments: [],
        avoirs: [],
      },
    ]);

    const alertes = await evaluerAlertes();
    const f60 = alertes.find((x) => x.code === "facture_impayee_j60");
    expect(f60).toBeDefined();
    expect(f60?.niveau).toBe("critique");
    expect(f60?.cibleType).toBe("FactureFormation");
    expect(f60?.cibleId).toBe("fac-002");
  });

  /** Facture échue depuis 65 jours, avec ses avoirs (montants négatifs) et paiements. */
  const echueAvec = (
    avoirs: Array<[ht: number, tva: number, ttc: number | null]>,
    paiements: number[] = [],
  ) => [
    {
      id: "fac-av",
      numero: "AXI-FAC-TEST-AV",
      statut: "en_retard",
      echeanceAt: new Date(Date.now() - 65 * 24 * 60 * 60 * 1000),
      montantHtCents: 100_000,
      montantTvaCents: 20_000,
      montantTtcCents: 120_000,
      payments: paiements.map((amountCents) => ({ amountCents })),
      avoirs: avoirs.map(([montantHtCents, montantTvaCents, montantTtcCents]) => ({
        montantHtCents,
        montantTvaCents,
        montantTtcCents,
      })),
    },
  ];
  const alerteJ60 = async () =>
    (await evaluerAlertes()).find((x) => x.code === "facture_impayee_j60");

  it.each([
    ["TTC annulé", echueAvec([[-100_000, -20_000, -120_000]])],
    ["HT annulé, 1 centime de TTC", echueAvec([[-100_000, -20_000, -119_999]])],
    ["avoir + paiement couvrent tout", echueAvec([[-50_000, -10_000, -60_000]], [60_000])],
  ])("aucune alerte J60 quand il ne reste rien à payer (%s)", async (_cas, factures) => {
    mp.factureFormation.findMany.mockResolvedValue(factures);
    expect(await alerteJ60()).toBeUndefined();
  });

  it("avoir partiel : l'alerte J60 reste, avec le reste à payer (TTC absent compris)", async () => {
    mp.factureFormation.findMany.mockResolvedValue(echueAvec([[-50_000, -10_000, null]], [10_000]));
    expect((await alerteJ60())?.message.replace(/\s/g, " ")).toContain("500,00 € TTC");
  });

  it("lit les avoirs avec les factures, sans requête par facture", async () => {
    mp.factureFormation.findMany.mockResolvedValue(echueAvec([]));
    await evaluerAlertes();
    const lectures = mp.factureFormation.findMany.mock.calls
      .map((c) => c[0] as { where?: { echeanceAt?: { not?: unknown } }; select?: object })
      .filter((a) => a.where?.echeanceAt?.not === null);
    expect(lectures).toHaveLength(1);
    expect(lectures[0]?.select).toHaveProperty("avoirs");
    expect(lectures[0]?.select).toHaveProperty("payments");
  });

  // 🔴 Anti-doublon, arbitrage 2026-08-02 : le palier J30 est déjà couvert par
  // une `RelanceProposee` ACTIONNABLE dans le hub facturation. Faire tomber les
  // deux pour le même fait créait deux signaux concurrents, avec deux cycles de
  // vie — l'admin envoyait la relance, la proposition passait `envoyee`, et
  // l'alerte restait ouverte à côté sans plus rien signifier.
  it("n'émet PLUS facture_impayee_j30 : ce palier est couvert par une relance proposée", async () => {
    mp.factureFormation.findMany.mockResolvedValue([
      {
        id: "fac-001",
        numero: "AXI-FAC-2026-001",
        statut: "en_retard",
        echeanceAt: new Date(Date.now() - 35 * 24 * 60 * 60 * 1000),
      },
    ]);

    const alertes = await evaluerAlertes();
    expect(alertes.find((x) => x.code === "facture_impayee_j30")).toBeUndefined();
    // …et rien ne tombe non plus à J35 : seule l'escalade J60 alerte.
    expect(alertes.find((x) => x.code === "facture_impayee_j60")).toBeUndefined();
  });

  it("le code facture_impayee_j30 reste au CATALOGUE (résolution auto des alertes en base)", () => {
    // Le retirer figerait à vie les alertes déjà créées : `synchroniserAlertes`
    // ne résout que les codes présents avec `resolutionAuto: true`.
    expect(ALERTE_CATALOGUE["facture_impayee_j30"]).toBeDefined();
    expect(ALERTE_CATALOGUE["facture_impayee_j30"]?.resolutionAuto).toBe(true);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// Tests règle facture SANS ÉCHÉANCE (filet de sécurité du recouvrement)
// ─────────────────────────────────────────────────────────────────────────────

describe("evaluerAlertes — facture émise sans échéance", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setupEmptyMocks();
  });

  it("alerte sur une facture ouverte dont l'échéance est nulle", async () => {
    mp.factureFormation.findMany.mockResolvedValue([
      {
        id: "fac-sans-echeance",
        montantHtCents: 100_000,
        montantTvaCents: 20_000,
        montantTtcCents: 120_000,
        avoirs: [],
        payments: [],
        numero: "AXI-FACT-2026-001",
        statut: "emise",
        emiseAt: new Date("2026-08-01T09:00:00Z"),
        echeanceAt: null,
      },
    ]);

    const alertes = await evaluerAlertes();
    const a = alertes.find((x) => x.code === "facture_sans_echeance");
    expect(a).toBeDefined();
    expect(a?.niveau).toBe("important");
    expect(a?.cibleType).toBe("FactureFormation");
    expect(a?.cibleId).toBe("fac-sans-echeance");
    // Le message doit DIRE la conséquence, pas seulement constater le manque.
    expect(a?.message).toContain("AXI-FACT-2026-001");
    expect(a?.message).toContain("INVISIBLE");
  });

  it("n'alerte PAS quand l'échéance est renseignée", async () => {
    mp.factureFormation.findMany.mockResolvedValue([
      {
        id: "fac-ok",
        montantHtCents: 100_000,
        montantTvaCents: 20_000,
        montantTtcCents: 120_000,
        avoirs: [],
        payments: [],
        numero: "AXI-FACT-2026-002",
        statut: "en_retard",
        emiseAt: new Date("2026-06-01T09:00:00Z"),
        echeanceAt: new Date("2026-07-01T09:00:00Z"),
      },
    ]);

    const alertes = await evaluerAlertes();
    expect(alertes.find((x) => x.code === "facture_sans_echeance")).toBeUndefined();
  });

  it("le code est au catalogue, en résolution automatique", () => {
    expect(ALERTE_CATALOGUE["facture_sans_echeance"]).toBeDefined();
    expect(ALERTE_CATALOGUE["facture_sans_echeance"]?.resolutionAuto).toBe(true);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// Tests règle RELANCE SANS EFFET (« des alertes pour les relances passées »)
// ─────────────────────────────────────────────────────────────────────────────

describe("evaluerAlertes — relance envoyée sans effet", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setupEmptyMocks();
  });

  const ilYA = (jours: number) => new Date(Date.now() - jours * 24 * 60 * 60 * 1000);

  it("alerte quand une relance envoyée il y a +15 j n'a produit aucun encaissement", async () => {
    mp.relanceProposee.findMany.mockResolvedValue([
      {
        palier: "j30",
        traiteeAt: ilYA(20),
        factureFormationId: "fac-010",
        factureFormation: {
          id: "fac-010",
          numero: "AXI-FACT-2026-010",
          montantHtCents: 100_000,
          montantTvaCents: 20_000,
          montantTtcCents: 120_000,
          avoirs: [],
          payments: [],
        },
      },
    ]);

    const alertes = await evaluerAlertes();
    const a = alertes.find((x) => x.code === "relance_sans_effet");
    expect(a).toBeDefined();
    expect(a?.niveau).toBe("important");
    expect(a?.cibleType).toBe("FactureFormation");
    expect(a?.cibleId).toBe("fac-010");
    expect(a?.message).toContain("AXI-FACT-2026-010");
  });

  // 🔴 Un versement partiel arrivé APRÈS la relance prouve qu'elle a porté,
  // même si le solde reste dû. Alerter alors ignorerait la réponse du client.
  it("n'alerte PAS si un encaissement est arrivé depuis l'envoi", async () => {
    mp.relanceProposee.findMany.mockResolvedValue([
      {
        palier: "j30",
        traiteeAt: ilYA(20),
        factureFormationId: "fac-011",
        factureFormation: {
          id: "fac-011",
          numero: "AXI-FACT-2026-011",
          montantHtCents: 100_000,
          montantTvaCents: 20_000,
          montantTtcCents: 120_000,
          avoirs: [],
          payments: [{ paidAt: ilYA(5), amountCents: 40_000 }],
        },
      },
    ]);

    const alertes = await evaluerAlertes();
    expect(alertes.find((x) => x.code === "relance_sans_effet")).toBeUndefined();
  });

  it("un encaissement ANTÉRIEUR à la relance ne compte pas comme une réponse", async () => {
    mp.relanceProposee.findMany.mockResolvedValue([
      {
        palier: "j15",
        traiteeAt: ilYA(20),
        factureFormationId: "fac-012",
        factureFormation: {
          id: "fac-012",
          numero: "AXI-FACT-2026-012",
          montantHtCents: 100_000,
          montantTvaCents: 20_000,
          montantTtcCents: 120_000,
          avoirs: [],
          payments: [{ paidAt: ilYA(40), amountCents: 40_000 }],
        },
      },
    ]);

    const alertes = await evaluerAlertes();
    expect(alertes.find((x) => x.code === "relance_sans_effet")).toBeDefined();
  });

  it("une seule alerte par FACTURE, même si plusieurs paliers sont restés sans effet", async () => {
    mp.relanceProposee.findMany.mockResolvedValue([
      {
        palier: "j30",
        traiteeAt: ilYA(18),
        factureFormationId: "fac-013",
        factureFormation: {
          id: "fac-013",
          numero: "AXI-FACT-2026-013",
          montantHtCents: 100_000,
          montantTvaCents: 20_000,
          montantTtcCents: 120_000,
          avoirs: [],
          payments: [],
        },
      },
      {
        palier: "j15",
        traiteeAt: ilYA(40),
        factureFormationId: "fac-013",
        factureFormation: {
          id: "fac-013",
          numero: "AXI-FACT-2026-013",
          montantHtCents: 100_000,
          montantTvaCents: 20_000,
          montantTtcCents: 120_000,
          avoirs: [],
          payments: [],
        },
      },
    ]);

    const alertes = await evaluerAlertes();
    const relanceAlertes = alertes.filter((x) => x.code === "relance_sans_effet");
    expect(relanceAlertes).toHaveLength(1);
    // La PLUS RÉCENTE est retenue (le findMany est trié `traiteeAt` desc).
    expect(relanceAlertes[0]?.message).toContain("J+30");
  });

  it("n'alerte pas sur une relance envoyée il y a moins de 15 jours", async () => {
    mp.relanceProposee.findMany.mockResolvedValue([
      {
        palier: "j1",
        traiteeAt: ilYA(3),
        factureFormationId: "fac-014",
        factureFormation: {
          id: "fac-014",
          numero: "AXI-FACT-2026-014",
          montantHtCents: 100_000,
          montantTvaCents: 20_000,
          montantTtcCents: 120_000,
          avoirs: [],
          payments: [],
        },
      },
    ]);

    const alertes = await evaluerAlertes();
    expect(alertes.find((x) => x.code === "relance_sans_effet")).toBeUndefined();
  });

  it("le code est au catalogue, en résolution automatique", () => {
    expect(ALERTE_CATALOGUE["relance_sans_effet"]).toBeDefined();
    expect(ALERTE_CATALOGUE["relance_sans_effet"]?.resolutionAuto).toBe(true);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// Tests règle dossiers de financement (suivi OPCO / France Travail)
// ─────────────────────────────────────────────────────────────────────────────

describe("evaluerAlertes — dossiers de financement", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setupEmptyMocks();
  });

  it("dossier envoyé +30 j sans réponse → alerte importante avec le n° externe", async () => {
    // La règle fait DEUX findMany (sans réponse, puis retard de paiement) :
    // répondre dans l'ordre des appels, pas une valeur unique.
    mp.dossierFinancement.findMany
      .mockResolvedValueOnce([
        {
          id: "dos-00000001",
          financeurNom: "OPCO Atlas",
          numeroDossierExterne: "ATL-2026-0042",
          envoyeAt: new Date(Date.now() - 35 * 24 * 60 * 60 * 1000),
        },
      ])
      .mockResolvedValueOnce([]);

    const alertes = await evaluerAlertes();
    const a = alertes.find((x) => x.code === "dossier_financement_sans_reponse");
    expect(a).toBeDefined();
    expect(a?.niveau).toBe("important");
    expect(a?.message).toContain("ATL-2026-0042");
    expect(a?.message).toContain("OPCO Atlas");
    expect(a?.cibleType).toBe("DossierFinancement");
  });

  it("échéance financeur dépassée sans paiement → alerte CRITIQUE (trésorerie due)", async () => {
    mp.dossierFinancement.findMany.mockResolvedValueOnce([]).mockResolvedValueOnce([
      {
        id: "dos-00000002",
        financeurNom: "OPCO EP",
        numeroDossierExterne: null,
        echeanceFinanceurAt: new Date(Date.now() - 5 * 24 * 60 * 60 * 1000),
      },
    ]);

    const alertes = await evaluerAlertes();
    const a = alertes.find((x) => x.code === "financeur_paiement_en_retard");
    expect(a).toBeDefined();
    expect(a?.niveau).toBe("critique");
    expect(a?.message).toContain("OPCO EP");
  });

  it("🔴 hors subrogation : « il ne nous verse rien » (L11-S2)", async () => {
    mp.dossierFinancement.findMany.mockResolvedValueOnce([]).mockResolvedValueOnce([
      {
        id: "dos-00000003",
        financeurNom: "OPCO EP",
        numeroDossierExterne: null,
        echeanceFinanceurAt: new Date(Date.now() - 5 * 24 * 60 * 60 * 1000),
        subrogation: false,
      },
    ]);
    const alertes = await evaluerAlertes();
    const a = alertes.find((x) => x.code === "financeur_paiement_en_retard");
    expect(a?.message).toContain("rembourse le client, il ne nous verse rien.");
    expect(a?.message).not.toContain("à l'organisme.");
  });

  it("aucun dossier en souffrance → aucune alerte de financement", async () => {
    const alertes = await evaluerAlertes();
    expect(alertes.filter((x) => x.code === "dossier_financement_sans_reponse")).toHaveLength(0);
    expect(alertes.filter((x) => x.code === "financeur_paiement_en_retard")).toHaveLength(0);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// Tests fail-soft (erreur d'une règle n'interrompt pas les autres)
// ─────────────────────────────────────────────────────────────────────────────

describe("evaluerAlertes — fail-soft", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setupEmptyMocks();
  });

  it("continue les autres règles si une règle échoue", async () => {
    // La règle réclamation va échouer
    mp.reclamation.findMany.mockRejectedValue(new Error("DB error"));

    // Les autres règles doivent continuer
    mp.veille.findFirst.mockResolvedValue(null); // déclenche veille_inactive_j45

    const alertes = await evaluerAlertes();
    // Doit trouver l'alerte veille malgré l'erreur réclamation
    const a = alertes.find((x) => x.code === "veille_inactive_j45");
    expect(a).toBeDefined();
    // Pas d'alerte réclamation (règle en erreur)
    const recs = alertes.filter((x) => x.code === "reclamation_sans_reponse_j15");
    expect(recs).toHaveLength(0);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// Tests OPCO
// ─────────────────────────────────────────────────────────────────────────────

describe("evaluerAlertes — OPCO", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setupEmptyMocks();
  });

  it("crée opco_sans_accord si session planifiée J-7 sans accord", async () => {
    mp.trainingSession.findMany.mockImplementation(
      // 🔑 Ce mock aiguillait sur `where.opcoStatut === "non_demande"` — la FORME
      // exacte du filtre. Quand M8 l'a élargi en `{ in: [...] }` pour couvrir le
      // dossier ENVOYÉ sans réponse, le mock a cessé de reconnaître la requête
      // et le test a rougi : il verrouillait la forme, pas la règle.
      // On aiguille désormais sur le SENS — « ce filtre couvre-t-il
      // `non_demande` ? » — quelle que soit son écriture.
      ({ where }: { where?: { statut?: string; opcoStatut?: unknown } }) => {
        const o = where?.opcoStatut;
        const couvreNonDemande =
          o === "non_demande" ||
          (typeof o === "object" &&
            o !== null &&
            Array.isArray((o as { in?: unknown[] }).in) &&
            (o as { in: unknown[] }).in.includes("non_demande"));
        if (where?.statut === "planifiee" && couvreNonDemande) {
          return Promise.resolve([
            {
              id: "ses-001",
              numero: "SES-2026-001",
              dateDebut: new Date(Date.now() + 3 * 24 * 60 * 60 * 1000),
              enrollments: [],
            },
          ]);
        }
        return Promise.resolve([]);
      },
    );

    const alertes = await evaluerAlertes();
    const a = alertes.find((x) => x.code === "opco_sans_accord");
    expect(a).toBeDefined();
    expect(a?.niveau).toBe("important");
    expect(a?.cibleType).toBe("TrainingSession");
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// Tests RGPD suppression
// ─────────────────────────────────────────────────────────────────────────────

describe("evaluerAlertes — suppression_rgpd_j30", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setupEmptyMocks();
  });

  // 🔴 2026-09-05 — ce témoin attendait `info`, et il GARDAIT donc le défaut
  // relevé par l'audit du moteur : l'article 12.3 du RGPD donne UN MOIS pour
  // répondre à une demande d'effacement. Quand cette règle lève, le délai n'est
  // pas proche, il est DÉPASSÉ — le manquement est constitué et opposable
  // devant la CNIL. `info` le rangeait à côté d'un devis expiré.
  it("alerte en IMPORTANT si demande de suppression RGPD >30j non traitée", async () => {
    mp.rgpdDemande.findMany.mockResolvedValue([
      {
        id: "rgpd-001",
        traineeId: "trainee-001",
        demandeAt: new Date(Date.now() - 35 * 24 * 60 * 60 * 1000),
      },
    ]);

    const alertes = await evaluerAlertes();
    const a = alertes.find((x) => x.code === "suppression_rgpd_j30");
    expect(a).toBeDefined();
    expect(a?.niveau).toBe("important");
    expect(a?.cibleType).toBe("RgpdDemande");
    expect(a?.cibleId).toBe("rgpd-001");
  });

  it("ne crée PAS d'alerte si aucune demande en attente >30j", async () => {
    const alertes = await evaluerAlertes();
    const a = alertes.find((x) => x.code === "suppression_rgpd_j30");
    expect(a).toBeUndefined();
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// Tests revue trimestrielle (LOT 4)
// ─────────────────────────────────────────────────────────────────────────────

describe("evaluerAlertes — revue_trimestrielle_a_faire", () => {
  /** Config par défaut + flag revue_trimestrielle_activee contrôlable. */
  function setupConfigAvecCadence(activee: boolean) {
    const now = new Date();
    const futur90 = new Date(now.getTime() + 100 * 24 * 60 * 60 * 1000);
    mockGetConfig.mockImplementation((key: string) => {
      if (key === "referent_handicap_nom") return Promise.resolve("Williams Jullin");
      if (key === "responsable_qualite_nom") return Promise.resolve("Williams Jullin");
      if (key === "qualiopi_validite") return Promise.resolve(futur90.toISOString().slice(0, 10));
      if (key === "bpf_annee_deposee") return Promise.resolve(now.getFullYear());
      if (key === "revue_trimestrielle_activee") return Promise.resolve(activee);
      return Promise.resolve("");
    });
  }

  beforeEach(() => {
    vi.clearAllMocks();
    setupEmptyMocks();
  });

  it("crée une alerte info si activée et aucune revue depuis le trimestre précédent", async () => {
    setupConfigAvecCadence(true);
    mp.revueDirection.findFirst.mockResolvedValue(null);

    const alertes = await evaluerAlertes();
    const a = alertes.find((x) => x.code === "revue_trimestrielle_a_faire");
    expect(a).toBeDefined();
    expect(a?.niveau).toBe("info");
    expect(a?.message).toContain("revue de direction");
  });

  it("ne crée PAS d'alerte si une revue couvre le trimestre précédent (dateRevue récente)", async () => {
    setupConfigAvecCadence(true);
    mp.revueDirection.findFirst.mockResolvedValue({ id: "revue-001" });

    const alertes = await evaluerAlertes();
    expect(alertes.find((x) => x.code === "revue_trimestrielle_a_faire")).toBeUndefined();
    // La requête filtre bien sur dateRevue >= début du trimestre précédent
    const arg = mp.revueDirection.findFirst.mock.calls[0]?.[0] as {
      where: { dateRevue: { gte: Date } };
    };
    expect(arg.where.dateRevue.gte).toBeInstanceOf(Date);
  });

  it("ne crée PAS d'alerte si la cadence est désactivée (config false)", async () => {
    setupConfigAvecCadence(false);
    mp.revueDirection.findFirst.mockResolvedValue(null);

    const alertes = await evaluerAlertes();
    expect(alertes.find((x) => x.code === "revue_trimestrielle_a_faire")).toBeUndefined();
    expect(mp.revueDirection.findFirst).not.toHaveBeenCalled();
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// Tests bareme_opco_perime (Lot 5)
// ─────────────────────────────────────────────────────────────────────────────

describe("evaluerAlertes — bareme_opco_perime", () => {
  beforeEach(() => setupEmptyMocks());

  it("lève une alerte par barème en vigueur au relevé périmé (> 12 mois)", async () => {
    const vieux = new Date();
    vieux.setFullYear(vieux.getFullYear() - 2);
    mockListBaremes.mockResolvedValue([
      { id: "b1", opco: "atlas", releveLe: vieux },
      { id: "b2", opco: "akto", releveLe: new Date() }, // récent → pas d'alerte
    ]);
    const alertes = await evaluerAlertes();
    const perimes = alertes.filter((a) => a.code === "bareme_opco_perime");
    expect(perimes).toHaveLength(1);
    expect(perimes[0]?.cibleId).toBe("b1");
    expect(perimes[0]?.cibleType).toBe("BaremeOpco");
  });

  it("traite un relevé absent comme périmé", async () => {
    mockListBaremes.mockResolvedValue([{ id: "b3", opco: "afdas", releveLe: null }]);
    const alertes = await evaluerAlertes();
    expect(alertes.filter((a) => a.code === "bareme_opco_perime")).toHaveLength(1);
  });

  it("aucune alerte si tous les relevés sont récents", async () => {
    mockListBaremes.mockResolvedValue([{ id: "b2", opco: "akto", releveLe: new Date() }]);
    const alertes = await evaluerAlertes();
    expect(alertes.filter((a) => a.code === "bareme_opco_perime")).toHaveLength(0);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// Tests etat_fonds_perime (lot OPCO A5)
// ─────────────────────────────────────────────────────────────────────────────

describe("evaluerAlertes — etat_fonds_perime", () => {
  beforeEach(() => setupEmptyMocks());
  const ilYA = (jours: number) => new Date(Date.now() - jours * 86_400_000);

  it("lève UNE alerte quand le relevé le plus récent a plus de 31 jours", async () => {
    mockDernierReleveFonds.mockResolvedValue({ id: "f1", releveLe: ilYA(40) });
    const alertes = (await evaluerAlertes()).filter((a) => a.code === "etat_fonds_perime");
    expect(alertes).toHaveLength(1);
    expect(alertes[0]?.cibleType).toBe("EtatFondsOpco");
    expect(alertes[0]?.cibleId).toBe("f1");
  });

  it("aucune alerte pour un relevé récent, ni sans aucun relevé", async () => {
    mockDernierReleveFonds.mockResolvedValue({ id: "f2", releveLe: ilYA(20) });
    expect((await evaluerAlertes()).filter((a) => a.code === "etat_fonds_perime")).toHaveLength(0);
    mockDernierReleveFonds.mockResolvedValue(null);
    expect((await evaluerAlertes()).filter((a) => a.code === "etat_fonds_perime")).toHaveLength(0);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// Tests aucun_bareme_opco (lot A4)
// ─────────────────────────────────────────────────────────────────────────────

describe("evaluerAlertes — aucun_bareme_opco", () => {
  beforeEach(() => setupEmptyMocks());

  const sessionOpco = (client: Record<string, unknown> | null) => ({
    id: "s-a4",
    numero: "S-2026-042",
    dateDebut: new Date(Date.now() + 10 * 86_400_000),
    client,
  });

  it("lève l'alerte pour une session OPCO à venir sans barème applicable (IDCC transmis)", async () => {
    mp.trainingSession.findMany.mockResolvedValue([
      sessionOpco({ opcoIdentifie: "akto", idcc: "1516" }),
    ]);
    mockResolveBareme.mockResolvedValue(null);
    const alertes = (await evaluerAlertes()).filter((a) => a.code === "aucun_bareme_opco");
    expect(alertes).toHaveLength(1);
    expect(alertes[0]?.cibleType).toBe("TrainingSession");
    expect(alertes[0]?.cibleId).toBe("s-a4");
    expect(mockResolveBareme).toHaveBeenCalledWith("akto", expect.any(Date), { idcc: "1516" });
  });

  it("pas d'alerte si un barème s'applique, ni si le client a 50 salariés ou plus", async () => {
    mp.trainingSession.findMany.mockResolvedValue([sessionOpco({ opcoIdentifie: "akto" })]);
    expect((await evaluerAlertes()).filter((a) => a.code === "aucun_bareme_opco")).toHaveLength(0);

    mockResolveBareme.mockResolvedValue(null);
    mp.trainingSession.findMany.mockResolvedValue([
      sessionOpco({ opcoIdentifie: "akto", effectif: 50 }),
    ]);
    expect((await evaluerAlertes()).filter((a) => a.code === "aucun_bareme_opco")).toHaveLength(0);
  });

  it("🔴 A7a : un client qui n'a QUE l'OPCO typé est vu (barème cherché pour cet OPCO)", async () => {
    mp.trainingSession.findMany.mockResolvedValue([
      sessionOpco({ opco: "akto", opcoIdentifie: null }),
    ]);
    mockResolveBareme.mockResolvedValue(null);
    const alertes = (await evaluerAlertes()).filter((a) => a.code === "aucun_bareme_opco");
    expect(alertes).toHaveLength(1);
    expect(alertes[0]?.message).toContain("Akto");
    expect(mockResolveBareme).toHaveBeenCalledWith("akto", expect.any(Date), {});
  });

  it("A7a : l'OPCO typé prime sur l'ancien texte libre", async () => {
    mp.trainingSession.findMany.mockResolvedValue([
      sessionOpco({ opco: "atlas", opcoIdentifie: "akto" }),
    ]);
    mockResolveBareme.mockResolvedValue(null);
    await evaluerAlertes();
    expect(mockResolveBareme).toHaveBeenCalledWith("atlas", expect.any(Date), {});
  });

  it("lève l'alerte pour un devis OPCO ouvert estimé sur les réglages par défaut", async () => {
    mp.devis.findMany.mockResolvedValue([
      { id: "d-a4", numero: "D-2026-007", opcoEstimationOrigine: "reglage_par_defaut" },
      { id: "d-ok", numero: "D-2026-008", opcoEstimationOrigine: "bareme" },
    ]);
    const alertes = (await evaluerAlertes()).filter((a) => a.code === "aucun_bareme_opco");
    expect(alertes.map((a) => a.cibleId)).toEqual(["d-a4"]);
    expect(alertes[0]?.cibleType).toBe("Devis");
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// Faux positifs corrigés — vérification E2E 2026-07-26
//
// Quatre règles concluaient au manquement sans vérifier quelle obligation
// s'applique. Sur un tableau de bord d'audit, une alerte CRITIQUE fausse coûte
// plus cher qu'une alerte manquante : elle envoie Will corriger un problème qui
// n'existe pas, et décrédibilise les vraies.
//
// Le harnais de mock ne rejoue pas le filtrage Prisma : pour les règles dont le
// tri est fait EN BASE, on assère donc la forme du `where` émis — c'est lui qui
// porte le correctif. Pour R12, dont la logique est en JS après la lecture, on
// assère le comportement.
// ─────────────────────────────────────────────────────────────────────────────

describe("Faux positifs — gardes sur le where émis", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setupEmptyMocks();
  });

  function whereEmis(predicat: (w: Record<string, unknown>) => boolean): Record<string, unknown> {
    const appels = mp.trainingSession.findMany.mock.calls as Array<
      [{ where?: Record<string, unknown> }]
    >;
    const trouve = appels.map((c) => c[0]?.where ?? {}).find(predicat);
    expect(trouve).toBeDefined();
    return trouve!;
  }

  it("R13 J-7 — n'interroge que les sessions qu'un OPCO finance réellement", async () => {
    await evaluerAlertes();
    // `opcoStatut: "non_demande"` est la valeur PAR DÉFAUT du schéma : filtrer
    // dessus seul faisait lever l'alerte sur toute session sans financement.
    // Même correction que ci-dessus : on reconnaît le filtre à ce qu'il COUVRE.
    const couvre = (o: unknown): boolean =>
      o === "non_demande" ||
      (typeof o === "object" &&
        o !== null &&
        Array.isArray((o as { in?: unknown[] }).in) &&
        (o as { in: unknown[] }).in.includes("non_demande"));
    const w = whereEmis((x) => couvre(x["opcoStatut"]) && x["statut"] === "planifiee");
    expect(w["OR"]).toEqual([{ opcoSubrogation: true }, { dossiersFinancement: { some: {} } }]);
  });

  it("R03bis — borne basse d'un an, sinon « démarre le » affiche une date passée", async () => {
    await evaluerAlertes();
    const w = whereEmis((x) => x["formateurPrincipalId"] === null);
    const d = w["dateDebut"] as { lte?: Date; gte?: Date };
    expect(d.gte).toBeInstanceOf(Date);
    expect(d.gte!.getTime()).toBeLessThan(Date.now());
    expect(d.lte!.getTime()).toBeGreaterThan(d.gte!.getTime());
  });

  it("R17 — un contrat de formation (particulier, L6353-3) satisfait l'obligation", async () => {
    await evaluerAlertes();
    const w = whereEmis((x) => x["documents"] !== undefined);
    const docs = w["documents"] as { none: { type: { in: string[] } } };
    expect(docs.none.type.in).toContain("contrat");
    expect(docs.none.type.in).toContain("convention");
  });
});

describe("R12 — vérification Qualiopi d'un sous-traitant", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setupEmptyMocks();
  });

  function sousTraitantVerifieIlYA(jours: number) {
    mp.trainer.findMany.mockImplementation(({ where }: { where?: { statut?: string } }) => {
      if (where?.statut === "sous_traitant") {
        return Promise.resolve([
          {
            id: "tr-001",
            nom: "Durand",
            prenom: "Paul",
            sousTraitantVerifieAt: new Date(Date.now() - jours * 24 * 60 * 60 * 1000),
          },
        ]);
      }
      return Promise.resolve([]);
    });
  }

  // 🔴 Le faux positif d'origine. `sousTraitantVerifieAt` est la date à laquelle
  // la vérification a été FAITE : la règle la comparait à `now + 60 j`, donc
  // toute date passée déclenchait « expiré » en CRITIQUE. La preuve de
  // conformité servait à conclure au manquement.
  it("vérifié hier → aucune alerte", async () => {
    sousTraitantVerifieIlYA(1);
    const alertes = await evaluerAlertes();
    expect(alertes.filter((a) => a.code.startsWith("sous_traitant_qualiopi"))).toHaveLength(0);
  });

  it("vérifié il y a 13 mois → expiré, critique", async () => {
    sousTraitantVerifieIlYA(400);
    const alertes = await evaluerAlertes();
    const a = alertes.find((x) => x.code === "sous_traitant_qualiopi_expire");
    expect(a).toBeDefined();
    expect(a?.niveau).toBe("critique");
  });

  it("vérifié il y a 11 mois → préavis 60 jours, important", async () => {
    sousTraitantVerifieIlYA(330);
    const alertes = await evaluerAlertes();
    const a = alertes.find((x) => x.code === "sous_traitant_qualiopi_expire_j60");
    expect(a).toBeDefined();
    expect(a?.niveau).toBe("important");
    expect(a?.message).toMatch(/dans \d+ jours/);
  });

  it("jamais vérifié → critique (comportement conservé)", async () => {
    mp.trainer.findMany.mockImplementation(({ where }: { where?: { statut?: string } }) => {
      if (where?.statut === "sous_traitant") {
        return Promise.resolve([
          { id: "tr-002", nom: "Leroy", prenom: "Anne", sousTraitantVerifieAt: null },
        ]);
      }
      return Promise.resolve([]);
    });
    const alertes = await evaluerAlertes();
    const a = alertes.find((x) => x.code === "sous_traitant_qualiopi_expire");
    expect(a?.niveau).toBe("critique");
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// Tests règle vigilance_urssaf (2026-08-01)
// ─────────────────────────────────────────────────────────────────────────────

describe("evaluerAlertes — vigilance_urssaf", () => {
  const JOUR = 24 * 60 * 60 * 1000;

  /** Un sous-traitant actif, vérifié récemment (pour taire la règle NDA voisine). */
  function armerSousTraitant() {
    mp.trainer.findMany.mockImplementation((args: { where?: { statut?: string } }) => {
      if (args?.where?.statut === "sous_traitant") {
        return Promise.resolve([
          {
            id: "tr-010",
            nom: "Blanc",
            prenom: "Marie",
            sousTraitantVerifieAt: new Date(Date.now() - 2 * JOUR),
          },
        ]);
      }
      return Promise.resolve([]);
    });
  }

  /** Une attestation de vigilance émise il y a `jours` jours, validée. */
  function attestation(jours: number) {
    return {
      type: "attestation_vigilance_urssaf",
      statutValidation: "valide",
      dateEmission: new Date(Date.now() - jours * JOUR),
      dateExpiration: null,
    };
  }

  beforeEach(() => {
    vi.clearAllMocks();
    setupEmptyMocks();
    armerSousTraitant();
  });

  it("sous le seuil de 5 000 € : aucune obligation, aucune alerte — même sans attestation", async () => {
    mockCumulAnnuel.mockResolvedValue(4000_00);
    const alertes = await evaluerAlertes();
    expect(alertes.filter((a) => a.code.startsWith("vigilance_urssaf"))).toHaveLength(0);
    // Interrupteurs éteints : pas d'alerte d'approche non plus.
    expect(alertes.filter((a) => a.code === "vigilance_seuil_approche")).toHaveLength(0);
  });

  it("lot G1 : à l'approche, relances de pièces allumées → alerte interne, pas de critique", async () => {
    mockInterrupteurs.mockResolvedValue({
      ...etatsParDefaut(),
      dossier_en_ligne: true,
      pieces_cron: true,
    });
    mockCumulAnnuel.mockResolvedValue(4200_00);
    const alertes = await evaluerAlertes();
    const a = alertes.find((x) => x.code === "vigilance_seuil_approche");
    expect(a?.niveau).toBe("important");
    expect(a?.cibleId).toBe("tr-010");
    expect(alertes.filter((x) => x.code.startsWith("vigilance_urssaf"))).toHaveLength(0);
  });

  it("lot G1 : à l'approche AVEC une attestation valable → rien", async () => {
    mockInterrupteurs.mockResolvedValue({
      ...etatsParDefaut(),
      dossier_en_ligne: true,
      pieces_cron: true,
    });
    mockCumulAnnuel.mockResolvedValue(4200_00);
    mockListTrainerDocs.mockResolvedValue([attestation(30)]);
    const alertes = await evaluerAlertes();
    expect(alertes.filter((x) => x.code.startsWith("vigilance_"))).toHaveLength(0);
  });

  it("lot G1 : sous l'approche, rien, même allumé", async () => {
    mockInterrupteurs.mockResolvedValue({
      ...etatsParDefaut(),
      dossier_en_ligne: true,
      pieces_cron: true,
    });
    mockCumulAnnuel.mockResolvedValue(3999_99);
    const alertes = await evaluerAlertes();
    expect(alertes.filter((x) => x.code.startsWith("vigilance_"))).toHaveLength(0);
  });

  it("lot G1 : cumul illisible → seuil réputé atteint (garde fermée)", async () => {
    mockCumulAnnuel.mockResolvedValue(null);
    const alertes = await evaluerAlertes();
    expect(alertes.find((x) => x.code === "vigilance_urssaf_absente")?.niveau).toBe("critique");
  });

  it("🔴 seuil atteint SANS attestation → critique (responsabilité solidaire)", async () => {
    mockCumulAnnuel.mockResolvedValue(6000_00);
    const alertes = await evaluerAlertes();
    const a = alertes.find((x) => x.code === "vigilance_urssaf_absente");
    expect(a).toBeDefined();
    expect(a?.niveau).toBe("critique");
    expect(a?.message).toContain("Marie Blanc");
    expect(a?.cibleId).toBe("tr-010");
  });

  it("attestation de plus de 6 mois → périmée, critique", async () => {
    mockCumulAnnuel.mockResolvedValue(6000_00);
    mockListTrainerDocs.mockResolvedValue([attestation(200)]);
    const alertes = await evaluerAlertes();
    const a = alertes.find((x) => x.code === "vigilance_urssaf_perimee");
    expect(a).toBeDefined();
    expect(a?.niveau).toBe("critique");
  });

  it("attestation qui atteint 6 mois sous 30 jours → préavis, important", async () => {
    mockCumulAnnuel.mockResolvedValue(6000_00);
    // Émise il y a ~5 mois et 15 jours → expire dans ~15 jours.
    mockListTrainerDocs.mockResolvedValue([attestation(168)]);
    const alertes = await evaluerAlertes();
    const a = alertes.find((x) => x.code === "vigilance_urssaf_expire_j30");
    expect(a).toBeDefined();
    expect(a?.niveau).toBe("important");
    expect(a?.message).toMatch(/dans \d+ jours/);
  });

  it("attestation fraîche (1 mois) → aucune alerte", async () => {
    mockCumulAnnuel.mockResolvedValue(6000_00);
    mockListTrainerDocs.mockResolvedValue([attestation(30)]);
    const alertes = await evaluerAlertes();
    expect(alertes.filter((a) => a.code.startsWith("vigilance_urssaf"))).toHaveLength(0);
  });

  it("🔴 une attestation REJETÉE ne compte pas — même fraîche", async () => {
    // `estValide` exige statutValidation = valide : une pièce refusée par
    // l'admin ne protège de rien, la règle doit crier quand même.
    mockCumulAnnuel.mockResolvedValue(6000_00);
    mockListTrainerDocs.mockResolvedValue([{ ...attestation(30), statutValidation: "rejete" }]);
    const alertes = await evaluerAlertes();
    const a = alertes.find((x) => x.code === "vigilance_urssaf_absente");
    expect(a).toBeDefined();
    expect(a?.niveau).toBe("critique");
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// Tests règles devis_sans_reponse + signatures_en_attente (refonte phase 1)
// ─────────────────────────────────────────────────────────────────────────────

describe("evaluerAlertes — devis_sans_reponse", () => {
  const JOUR = 24 * 60 * 60 * 1000;

  beforeEach(() => {
    vi.clearAllMocks();
    setupEmptyMocks();
  });

  it("🔴 un devis envoyé depuis +7 jours sans réponse → relance, important", async () => {
    mp.devis.findMany.mockResolvedValue([
      {
        id: "d1",
        numero: "AXI-DEV-2026-012",
        sentAt: new Date(Date.now() - 9 * JOUR),
        client: { raisonSociale: "ACME SAS" },
      },
    ]);
    const alertes = await evaluerAlertes();
    const a = alertes.find((x) => x.code === "devis_sans_reponse");
    expect(a).toBeDefined();
    expect(a?.niveau).toBe("important");
    expect(a?.message).toContain("AXI-DEV-2026-012");
    expect(a?.message).toContain("ACME SAS");
    expect(a?.cibleId).toBe("d1");
  });

  it("le filtre SQL ne vise que les devis `envoye` de +7 jours", async () => {
    await evaluerAlertes();
    const arg = mp.devis.findMany.mock.calls[0]?.[0] as {
      where: { statut: string; sentAt: Record<string, unknown> };
    };
    expect(arg.where.statut).toBe("envoye");
    expect(arg.where.sentAt["not"]).toBeNull();
  });
});

describe("evaluerAlertes — devis signé par le client : pas de relance", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setupEmptyMocks();
  });

  it("devis_sans_reponse et devis_expire_j7 posent le filtre « pas signé par le client » dans leur requête", async () => {
    await evaluerAlertes();
    type Appel = {
      where: { statut?: string; sentAt?: unknown; dateValidite?: unknown; OR?: unknown };
    };
    const appels = mp.devis.findMany.mock.calls.map((c) => c[0] as Appel);
    const sansReponse = appels.find((a) => a.where.statut === "envoye" && a.where.sentAt);
    const expireJ7 = appels.find((a) => a.where.statut === "envoye" && a.where.dateValidite);
    expect(sansReponse?.where.OR).toEqual(pasSigneParLeClient.OR);
    expect(expireJ7?.where.OR).toEqual(pasSigneParLeClient.OR);
  });

  it("devis non signé : les alertes restent émises", async () => {
    mp.devis.findMany.mockResolvedValue([
      {
        id: "d-ns",
        numero: "AXI-DEV-2026-077",
        sentAt: new Date(Date.now() - 9 * 86400000),
        dateValidite: new Date(Date.now() + 3 * 86400000),
        client: { raisonSociale: "ACME SAS" },
      },
    ]);
    const alertes = await evaluerAlertes();
    expect(alertes.some((a) => a.code === "devis_sans_reponse" && a.cibleId === "d-ns")).toBe(true);
    expect(alertes.some((a) => a.code === "devis_expire_j7" && a.cibleId === "d-ns")).toBe(true);
  });
});

describe("evaluerAlertes — délai demandé par le client", () => {
  const JOUR = 24 * 60 * 60 * 1000;
  const devis = (id: string) => ({
    id,
    numero: `AXI-DEV-${id}`,
    sentAt: new Date(Date.now() - 9 * JOUR),
    dateValidite: new Date(Date.now() + 3 * JOUR),
    client: { raisonSociale: "ACME SAS" },
  });

  beforeEach(() => {
    vi.clearAllMocks();
    setupEmptyMocks();
    mp.devis.findMany.mockResolvedValue([devis("d-delai"), devis("d-autre")]);
  });

  it("devis en délai : ni devis_sans_reponse ni devis_expire_j7 pour lui, les autres gardent leurs alertes", async () => {
    mp.activityLog.findMany.mockResolvedValue([
      {
        targetId: "d-delai",
        action: "qualiopi.devis.delai_client.demande",
        changes: { finDelai: new Date(Date.now() + 5 * JOUR).toISOString() },
        createdAt: new Date(),
        id: "e1",
      },
    ]);
    const alertes = await evaluerAlertes();
    for (const code of ["devis_sans_reponse", "devis_expire_j7"]) {
      expect(alertes.some((a) => a.code === code && a.cibleId === "d-delai")).toBe(false);
      expect(alertes.some((a) => a.code === code && a.cibleId === "d-autre")).toBe(true);
    }
  });

  it("lecture du journal qui rejette : alertes émises ET règles absentes des règles en échec", async () => {
    mp.activityLog.findMany.mockRejectedValue(new Error("journal indisponible"));
    const { candidates, reglesEnEchec } = await evaluerAlertesDetaille();
    for (const code of ["devis_sans_reponse", "devis_expire_j7"]) {
      expect(candidates.some((a) => a.code === code && a.cibleId === "d-delai")).toBe(true);
      expect(reglesEnEchec).not.toContain(code);
    }
  });
});

describe("evaluerAlertes — signatures_en_attente", () => {
  const JOUR = 24 * 60 * 60 * 1000;

  beforeEach(() => {
    vi.clearAllMocks();
    setupEmptyMocks();
  });

  it("🔴 la requête ÉCARTE les pièces annulées — elles ne se signent plus", async () => {
    // Constat `D3-4-06` (audit E2E 2026-08-19). La requête de cette règle
    // filtrait `statutSignature` SANS `annuleeAt: null`, alors que le SSOT
    // `pieces-en-attente.ts:47` le porte — avec, en commentaire, la description
    // exacte du défaut : « annuler une pièce erronée la laissait […] à réclamer
    // indéfiniment la signature d'un document qu'on vient précisément de
    // déclarer sans valeur ».
    //
    // Le correctif avait été appliqué à la liste « À traiter » de la console et
    // JAMAIS au moteur d'alertes. Conséquence : chaque nuit, une pièce annulée
    // ressortait en CRITIQUE (« Pièce sans aucune signature — la session a DÉJÀ
    // commencé ») et déclenchait un e-mail. Tous les jours, sur une pièce sans
    // valeur — jusqu'à ce que l'administrateur apprenne à ignorer les alertes
    // critiques de signature, c'est-à-dire le pire résultat possible.
    //
    // ⚠️ On assertionne la REQUÊTE, pas le résultat : le mock rend ce qu'on lui
    // dit, donc filtrer en mémoire passerait un test sur les alertes rendues.
    // C'est le `where` envoyé à la base qui décide, et lui seul.
    await evaluerAlertes();
    const appels = mp.documentGenere.findMany.mock.calls as Array<
      [{ where?: { statutSignature?: unknown; annuleeAt?: unknown } }]
    >;
    const requetesSignature = appels
      .map((c) => c[0]?.where)
      .filter((w) => w?.statutSignature !== undefined);

    // Témoin de non-vacuité : si la règle cessait d'interroger `documentGenere`
    // sur `statutSignature`, ce test passerait en ne vérifiant plus rien.
    expect(requetesSignature.length).toBeGreaterThan(0);
    for (const where of requetesSignature) {
      expect(where?.annuleeAt).toBeNull();
    }
  });

  it("🔴 pièce signée d'UN SEUL côté depuis +7 jours → contreseing dû", async () => {
    // Le cas INVEST SUN : le client signe, puis la pièce attend le contreseing
    // de l'organisme — invisible sans ouvrir la fiche session.
    mp.documentGenere.findMany.mockResolvedValue([
      {
        id: "p1",
        type: "convention",
        numero: "AXI-DOC-2026-009",
        statutSignature: "partielle",
        updatedAt: new Date(Date.now() - 8 * JOUR),
      },
    ]);
    const alertes = await evaluerAlertes();
    const a = alertes.find((x) => x.code === "signature_contreseing_du");
    expect(a).toBeDefined();
    expect(a?.niveau).toBe("important");
    expect(a?.message).toContain("AXI-DOC-2026-009");
    expect(a?.message).toContain("contresigner");
  });

  it("lien émis jamais signé depuis +7 jours → relancer le signataire", async () => {
    mp.documentGenere.findMany.mockResolvedValue([
      {
        id: "p2",
        type: "lettre_mission",
        numero: "AXI-LM-2026-004",
        statutSignature: "en_attente",
        updatedAt: new Date(Date.now() - 10 * JOUR),
      },
    ]);
    const alertes = await evaluerAlertes();
    const a = alertes.find((x) => x.code === "signature_en_attente");
    expect(a).toBeDefined();
    expect(a?.message).toContain("relancer");
  });

  it("le filtre SQL ramène les DEUX causes : attente écoulée OU session proche", async () => {
    // 🔴 Ce test gardait `where.updatedAt.lte` — un seuil ABSOLU, aveugle à la
    // date de début. Il avait raison de rougir le 2026-08-17 : le filtre a
    // changé de forme parce que le seuil était faux, pas parce qu'on l'a
    // contourné.
    //
    // ⚠️ Les deux branches comptent. Ne garder que « session proche » ferait
    // disparaître de la surveillance les devis, sous-traitances et lettres de
    // mission — qui n'ont aucune session. Un défaut silencieux, donc pire.
    await evaluerAlertes();
    const arg = mp.documentGenere.findMany.mock.calls[0]?.[0] as {
      where: {
        statutSignature: { in: string[] };
        OR: Array<{
          updatedAt?: Record<string, unknown>;
          session?: { dateDebut?: Record<string, unknown> };
        }>;
      };
    };
    // ⚠️ Comparaison TRIÉE depuis le 2026-08-19. Le prédicat vient désormais du
    // SSOT `enAttente()` (constat `D3-4-06`), qui déclare `["partielle",
    // "en_attente"]` — l'ordre inverse. Or l'ordre d'un `IN` SQL n'a aucune
    // signification : verrouiller l'ordre ferait rougir la garde sur un
    // changement qui ne change rien, et pousserait à recopier le filtre plutôt
    // qu'à l'importer. C'est exactement la recopie qui a produit le défaut.
    expect([...arg.where.statutSignature.in].sort()).toStrictEqual(
      ["en_attente", "partielle"].sort(),
    );
    expect(arg.where.OR).toHaveLength(2);

    const parAttente = arg.where.OR.find((c) => c.updatedAt !== undefined);
    expect(parAttente?.updatedAt?.["lte"]).toBeInstanceOf(Date);

    const parSession = arg.where.OR.find((c) => c.session !== undefined);
    expect(parSession?.session?.dateDebut?.["lte"]).toBeInstanceOf(Date);
  });
});

// ── Vigilance sous-traitance (R12 bis) ────────────────────────────────────
//
// Ces tests portent sur le NIVEAU des alertes, pas seulement sur leur
// existence : c'est le niveau qui décide si Will réagit ou pas, et l'arbitrage
// RC pro absente ≠ RC pro expirée est une décision métier (procédure § 4.2)
// qu'une régression silencieuse effacerait.
describe("vigilance sous-traitance", () => {
  const CONFORME = {
    id: "st-1",
    nom: "Organisme X",
    contratSigneAt: new Date("2026-01-10"),
    rcProEcheanceAt: new Date("2028-01-10"),
    rcProAttestationUrl: "https://r2/rc.pdf",
    prochaineVerifAt: new Date("2028-01-10"),
  };

  beforeEach(() => {
    mp.sousTraitant.findMany.mockResolvedValue([]);
    mp.trainer.findMany.mockResolvedValue([]);
  });

  it("ne lève RIEN pour un sous-traitant à jour", async () => {
    mp.sousTraitant.findMany.mockResolvedValue([CONFORME]);
    const a = await evaluerAlertes();
    expect(a.filter((x) => x.code.startsWith("sous_traitant_rc_pro"))).toHaveLength(0);
    expect(a.filter((x) => x.code === "sous_traitant_contrat_cadre_manquant")).toHaveLength(0);
  });

  it("contrat-cadre manquant = CRITIQUE — il bloque l'indicateur 27", async () => {
    mp.sousTraitant.findMany.mockResolvedValue([{ ...CONFORME, contratSigneAt: null }]);
    const a = await evaluerAlertes();
    const alerte = a.find((x) => x.code === "sous_traitant_contrat_cadre_manquant");
    expect(alerte?.niveau).toBe("critique");
  });

  it("RC pro ABSENTE = important, jamais critique (état délibérément accepté)", async () => {
    mp.sousTraitant.findMany.mockResolvedValue([
      { ...CONFORME, rcProAttestationUrl: null, rcProEcheanceAt: null },
    ]);
    const a = await evaluerAlertes();
    const alerte = a.find((x) => x.code === "sous_traitant_rc_pro_absente");
    expect(alerte?.niveau).toBe("important");
    expect(alerte?.niveau).not.toBe("critique");
  });

  it("RC pro EXPIRÉE = critique — elle existait et elle est tombée", async () => {
    mp.sousTraitant.findMany.mockResolvedValue([
      { ...CONFORME, rcProEcheanceAt: new Date("2026-07-01") },
    ]);
    const a = await evaluerAlertes();
    expect(a.find((x) => x.code === "sous_traitant_rc_pro_expiree")?.niveau).toBe("critique");
  });

  it("couvre AUSSI le formateur indépendant, pas seulement l'organisme", async () => {
    mp.trainer.findMany.mockResolvedValue([
      {
        id: "tr-1",
        nom: "Dupont",
        prenom: "Marie",
        sousTraitantContratSigneAt: null,
        rcProEcheanceAt: null,
        rcProAttestationUrl: null,
        sousTraitantProchaineVerifAt: null,
      },
    ]);
    const a = await evaluerAlertes();
    const alerte = a.find((x) => x.code === "sous_traitant_contrat_cadre_manquant");
    expect(alerte?.cibleType).toBe("Trainer");
    expect(alerte?.message).toContain("Marie Dupont");
  });

  // ── Art. 8 : incidents répétés ──────────────────────────────────────────
  //
  // Le point sensible n'est pas que l'alerte existe, c'est qu'elle reste
  // NON BLOQUANTE. Un futur « durcissons un peu » qui la passerait en critique
  // la transformerait en interdiction d'affecter, contre la décision de Will.
  describe("incidents répétés (art. 8)", () => {
    const FORMATEUR_ACTIF = {
      id: "tr-1",
      nom: "Dupont",
      prenom: "Marie",
      sousTraitantContratSigneAt: new Date("2026-01-10"),
      rcProEcheanceAt: new Date("2028-01-10"),
      rcProAttestationUrl: "https://r2/rc.pdf",
      sousTraitantProchaineVerifAt: new Date("2028-01-10"),
    };

    it("un seul incident bloquant ne lève RIEN — un accident n'est pas un motif", async () => {
      mp.trainer.findMany.mockResolvedValue([FORMATEUR_ACTIF]);
      mp.incident.groupBy.mockResolvedValue([
        { trainerId: "tr-1", sousTraitantId: null, _count: { _all: 1 } },
      ]);
      const a = await evaluerAlertes();
      expect(a.filter((x) => x.code === "sous_traitant_incidents_repetes")).toHaveLength(0);
    });

    it("deux incidents bloquants = IMPORTANT, jamais critique (l'alerte informe, elle n'interdit pas)", async () => {
      mp.trainer.findMany.mockResolvedValue([FORMATEUR_ACTIF]);
      mp.incident.groupBy.mockResolvedValue([
        { trainerId: "tr-1", sousTraitantId: null, _count: { _all: 2 } },
      ]);
      const a = await evaluerAlertes();
      const alerte = a.find((x) => x.code === "sous_traitant_incidents_repetes");
      expect(alerte?.niveau).toBe("important");
      expect(alerte?.niveau).not.toBe("critique");
      expect(alerte?.cibleType).toBe("Trainer");
      expect(alerte?.message).toContain("Marie Dupont");
    });

    it("n'alerte pas sur un intervenant devenu inactif — on ne peut plus l'affecter", async () => {
      mp.trainer.findMany.mockResolvedValue([]); // aucun formateur actif
      mp.incident.groupBy.mockResolvedValue([
        { trainerId: "tr-parti", sousTraitantId: null, _count: { _all: 5 } },
      ]);
      const a = await evaluerAlertes();
      expect(a.filter((x) => x.code === "sous_traitant_incidents_repetes")).toHaveLength(0);
    });

    it("vise l'ORGANISME quand c'est lui qui est mis en cause", async () => {
      mp.sousTraitant.findMany.mockResolvedValue([CONFORME]);
      mp.incident.groupBy.mockResolvedValue([
        { trainerId: null, sousTraitantId: "st-1", _count: { _all: 3 } },
      ]);
      const a = await evaluerAlertes();
      const alerte = a.find((x) => x.code === "sous_traitant_incidents_repetes");
      expect(alerte?.cibleType).toBe("SousTraitant");
      expect(alerte?.cibleId).toBe("st-1");
    });

    it("ne compte QUE les faits qui font tomber une session", async () => {
      mp.trainer.findMany.mockResolvedValue([FORMATEUR_ACTIF]);
      mp.incident.groupBy.mockResolvedValue([]);
      await evaluerAlertes();
      const arg = mp.incident.groupBy.mock.calls[0]?.[0] as {
        where: { faitIntervenant: { in: string[] } };
      };
      expect(arg.where.faitIntervenant.in).toStrictEqual(["annulation_tardive", "desistement"]);
    });
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// Tests règle offres_site_non_verifiees (SPEC_PART5 §A.2) [2026-08-05]
// ─────────────────────────────────────────────────────────────────────────────

describe("evaluerAlertes — offres_site_non_verifiees", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setupEmptyMocks();
  });

  it("🔴 UNE seule alerte pour toutes les offres à vérifier, qui les nomme toutes", async () => {
    mp.offreSite.findMany.mockResolvedValue(
      ["A-1", "A-2", "A-3"].map((code, i) => ({
        id: `off-${i}`,
        code,
        titreFr: `Offre ${i}`,
        derniereVerifCoherenceAt: i === 0 ? null : new Date("2026-01-05T10:00:00Z"),
      })),
    );
    const trouvees = (await evaluerAlertes()).filter((a) => a.code === "offres_site_non_verifiees");
    expect(trouvees).toHaveLength(1);
    expect(trouvees[0]?.titre).toContain("3 offres");
    for (const code of ["A-1", "A-2", "A-3"]) expect(trouvees[0]?.message).toContain(code);
  });

  it("offre active jamais vérifiée (null) : alerte info, sans cible propre", async () => {
    mp.offreSite.findMany.mockResolvedValue([
      {
        id: "off-1",
        code: "AXI-OFF-012",
        titreFr: "IA pour bien commencer",
        derniereVerifCoherenceAt: null,
      },
    ]);
    const alertes = await evaluerAlertes();
    const alerte = alertes.find((a) => a.code === "offres_site_non_verifiees");
    expect(alerte).toBeDefined();
    expect(alerte?.niveau).toBe("info");
    expect(alerte?.cibleId).toBeUndefined();
    expect(alerte?.message).toContain("jamais vérifiée");
    expect(alerte?.message).toContain("AXI-OFF-012");
  });

  it("mentionne la date pour une offre vérifiée il y a plus de 30 jours", async () => {
    const ilYa45Jours = new Date(Date.now() - 45 * 24 * 60 * 60 * 1000);
    mp.offreSite.findMany.mockResolvedValue([
      {
        id: "off-2",
        code: "AXI-OFF-013",
        titreFr: "Agents & automatisations",
        derniereVerifCoherenceAt: ilYa45Jours,
      },
    ]);
    const alertes = await evaluerAlertes();
    const alerte = alertes.find((a) => a.code === "offres_site_non_verifiees");
    expect(alerte?.message).toContain("vérifiée pour la dernière fois");
  });

  it("ne filtre QUE les offres actives, périmées ou jamais vérifiées (garde le where)", async () => {
    // La garde ne vaut que si elle rougit : on vérifie le WHERE réellement émis,
    // pas seulement le résultat — un `findMany({})` retournant [] passerait
    // sinon tous les tests en ne surveillant rien.
    mp.offreSite.findMany.mockResolvedValue([]);
    await evaluerAlertes();
    const arg = mp.offreSite.findMany.mock.calls[0]?.[0] as {
      where: { actif: boolean; OR: unknown[] };
    };
    expect(arg.where.actif).toBe(true);
    expect(arg.where.OR).toHaveLength(2);
  });

  it("aucune alerte quand toutes les offres sont fraîches", async () => {
    mp.offreSite.findMany.mockResolvedValue([]);
    const alertes = await evaluerAlertes();
    expect(alertes.find((a) => a.code === "offres_site_non_verifiees")).toBeUndefined();
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// Tests règles devis_expire_j7 / devis_expire (SPEC_PART5 §D.10) [2026-08-05]
// ─────────────────────────────────────────────────────────────────────────────

describe("evaluerAlertes — échéance des devis", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setupEmptyMocks();
  });

  // Le mock `devis.findMany` sert les TROIS règles devis (sans_reponse,
  // expire_j7, expire) : chaque ligne mockée porte donc tous les champs lus
  // par chacune, et on filtre par code.
  const dansCinqJours = () => new Date(Date.now() + 5 * 24 * 60 * 60 * 1000);
  const ilYaDixJours = () => new Date(Date.now() - 10 * 24 * 60 * 60 * 1000);

  it("devis_expire_j7 : devis envoyé dont l'échéance tombe sous 7 jours", async () => {
    mp.devis.findMany.mockResolvedValue([
      {
        id: "dev-1",
        numero: "AXI-DEV-2026-042",
        sentAt: ilYaDixJours(),
        dateValidite: dansCinqJours(),
        client: { raisonSociale: "INVEST SUN" },
      },
    ]);
    const alertes = await evaluerAlertes();
    const alerte = alertes.find((a) => a.code === "devis_expire_j7");
    expect(alerte).toBeDefined();
    expect(alerte?.niveau).toBe("important");
    expect(alerte?.cibleType).toBe("Devis");
    expect(alerte?.cibleId).toBe("dev-1");
    expect(alerte?.message).toContain("AXI-DEV-2026-042");
    expect(alerte?.message).toContain("INVEST SUN");
  });

  it("devis_expire : devis expiré sans révision → info avec consigne", async () => {
    mp.devis.findMany.mockResolvedValue([
      {
        id: "dev-2",
        numero: "AXI-DEV-2026-041",
        sentAt: ilYaDixJours(),
        dateValidite: ilYaDixJours(),
        client: { raisonSociale: "INVEST SUN" },
      },
    ]);
    const alertes = await evaluerAlertes();
    const alerte = alertes.find((a) => a.code === "devis_expire");
    expect(alerte).toBeDefined();
    expect(alerte?.niveau).toBe("info");
    expect(alerte?.message).toContain("nouveau devis");
  });

  it("les WHERE émis portent bien l'échéance et l'absence de révision (garde)", async () => {
    // La garde ne vaut que si elle rougit : on vérifie les requêtes réellement
    // émises. Trois règles appellent devis.findMany — on identifie les deux
    // nouvelles par la présence de `dateValidite` dans leur where.
    mp.devis.findMany.mockResolvedValue([]);
    await evaluerAlertes();
    const wheres = mp.devis.findMany.mock.calls.map(
      (c) => (c[0] as { where: Record<string, unknown> }).where,
    );
    const avecEcheance = wheres.filter((w) => w["dateValidite"] !== undefined);
    expect(avecEcheance).toHaveLength(2);
    const surExpire = wheres.find((w) => w["statut"] === "expire");
    expect(surExpire).toBeDefined();
    expect(surExpire?.["revisions"]).toEqual({ none: {} });
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// Tests déblocages du parcours vente (2026-08-05)
// ─────────────────────────────────────────────────────────────────────────────

describe("evaluerAlertes — devis_signe_convention", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setupEmptyMocks();
  });

  it("🔴 un devis signé sans session ni parcours → déblocage, important", async () => {
    mp.devis.findMany.mockImplementation((args: { where: { statut: string } }) =>
      Promise.resolve(
        args.where.statut === "accepte"
          ? [
              {
                id: "d-signe",
                numero: "AXI-DEV-2026-021",
                acceptedAt: new Date("2026-08-01T10:00:00Z"),
                client: { raisonSociale: "INVEST SUN" },
              },
            ]
          : [],
      ),
    );

    const alertes = await evaluerAlertes();
    const a = alertes.find((x) => x.code === "devis_signe_convention");
    expect(a).toBeDefined();
    expect(a?.niveau).toBe("important");
    expect(a?.message).toContain("AXI-DEV-2026-021");
    expect(a?.message).toContain("convention");
    expect(a?.cibleId).toBe("d-signe");
  });

  it("le filtre SQL exclut les devis DÉJÀ construits (session ou parcours 1-to-1)", async () => {
    // Un devis de coaching reste légitimement `accepte` sans convention :
    // sans les `none`, l'alerte harcèlerait chaque vente 1-to-1 planifiée.
    await evaluerAlertes();
    const call = mp.devis.findMany.mock.calls.find(
      (c) => (c[0] as { where: { statut?: string } }).where.statut === "accepte",
    );
    expect(call).toBeDefined();
    const where = (call![0] as { where: Record<string, unknown> }).where;
    expect(where["sessions"]).toEqual({ none: {} });
    expect(where["coachingSessions"]).toEqual({ none: {} });
  });
});

describe("evaluerAlertes — moteur_assemble_a_publier", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setupEmptyMocks();
  });

  it("🔴 une formation assemblée (fin de cycle moteur) → à relire et publier", async () => {
    mp.formation.findMany.mockResolvedValue([
      {
        id: "f-adapt",
        numero: "AXI-FORM-2026-031",
        titre: "IA générative — adaptation INVEST SUN",
      },
    ]);

    const alertes = await evaluerAlertes();
    const a = alertes.find((x) => x.code === "moteur_assemble_a_publier");
    expect(a).toBeDefined();
    expect(a?.niveau).toBe("important");
    expect(a?.message).toContain("AXI-FORM-2026-031");
    expect(a?.message).toContain("publier");
    expect(a?.cibleType).toBe("Formation");
    expect(a?.cibleId).toBe("f-adapt");
  });

  it("le filtre SQL ne vise que `assemble`, hors archives", async () => {
    await evaluerAlertes();

    // 🔴 2026-08-23 — ce test lisait `mock.calls[0]`, c'est-à-dire la PREMIÈRE
    // interrogation de `formation.findMany`, quelle qu'elle soit. Il s'est cassé
    // le jour où une autre règle (R01e, cohérence du catalogue certifiant) a lu
    // la même table : elle est simplement passée avant, et le rouge a accusé une
    // règle qui n'avait pas bougé.
    //
    // Un mock positionnel transforme tout ajout voisin en faux rouge. On
    // sélectionne désormais l'appel par sa FORME — celui qui filtre sur
    // `statutGeneration` —, ce qui est aussi ce que le test voulait dire.
    const appels = mp.formation.findMany.mock.calls
      .map((c) => c[0] as { where?: { statutGeneration?: string; statut?: { not: string } } })
      .filter((a) => a?.where?.statutGeneration !== undefined);

    expect(
      appels.length,
      "Aucune interrogation de `formation` ne filtre sur `statutGeneration` : " +
        "la règle moteur_assemble_a_publier n'a pas interrogé la base, ou son " +
        "filtre a changé de forme.",
    ).toBe(1);

    const arg = appels[0] as { where: { statutGeneration: string; statut: { not: string } } };
    expect(arg.where.statutGeneration).toBe("assemble");
    expect(arg.where.statut).toEqual({ not: "archive" });
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// T3a — la troncature est DÉCLARÉE, jamais silencieuse
// ─────────────────────────────────────────────────────────────────────────────

describe("🔴 une règle qui dégénère est bornée ET le dit", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setupEmptyMocks();
  });

  /** N réclamations sans réponse — la règle la plus simple à faire déborder. */
  function reclamations(n: number) {
    return Array.from({ length: n }, (_, i) => ({
      id: `rec-${i}`,
      numero: `AXI-REC-${i}`,
      reclamantNom: `Personne ${i}`,
      dateReception: new Date("2026-01-01T00:00:00Z"),
    }));
  }

  it("sous le plafond, rien n'est tronqué et rien n'est déclaré", async () => {
    mp.reclamation.findMany.mockResolvedValue(reclamations(PLAFOND_CANDIDATES_PAR_REGLE));
    const { candidates, reglesTronquees } = await evaluerAlertesDetaille();
    expect(reglesTronquees).toEqual([]);
    expect(candidates.filter((c) => c.code === "reclamation_sans_reponse_j15")).toHaveLength(
      PLAFOND_CANDIDATES_PAR_REGLE,
    );
  });

  it("🔴 au-dessus du plafond, la moisson est bornée", async () => {
    // Sans borne, une condition trop large sur 8 000 inscriptions inonderait la
    // table d'alertes — et la console deviendrait illisible au moment précis où
    // elle sert le plus.
    mp.reclamation.findMany.mockResolvedValue(reclamations(PLAFOND_CANDIDATES_PAR_REGLE + 57));
    const { candidates } = await evaluerAlertesDetaille();
    expect(candidates.filter((c) => c.code === "reclamation_sans_reponse_j15")).toHaveLength(
      PLAFOND_CANDIDATES_PAR_REGLE,
    );
  });

  it("🔴 et elle DIT combien elle a laissé de côté", async () => {
    // Un moteur qui remonte les N premières en silence fabrique la certitude
    // qu'il n'y a rien d'autre. C'est le pire des trois états possibles.
    mp.reclamation.findMany.mockResolvedValue(reclamations(PLAFOND_CANDIDATES_PAR_REGLE + 57));
    const { reglesTronquees } = await evaluerAlertesDetaille();
    expect(reglesTronquees).toEqual([
      {
        nom: "reclamations_sans_reponse",
        trouvees: PLAFOND_CANDIDATES_PAR_REGLE + 57,
        retenues: PLAFOND_CANDIDATES_PAR_REGLE,
      },
    ]);
  });

  it("🔴 et elle NOMME les codes tronqués — sans quoi la résolution fermerait la 201e", async () => {
    // Le nom de la règle ne suffit pas : la résolution raisonne par CODE, et
    // une règle peut en émettre plusieurs. Les codes viennent de la moisson
    // COMPLÈTE, pas des candidates retenues.
    mp.reclamation.findMany.mockResolvedValue(reclamations(PLAFOND_CANDIDATES_PAR_REGLE + 57));
    const { codesTronques } = await evaluerAlertesDetaille();
    expect(codesTronques).toEqual(["reclamation_sans_reponse_j15"]);
  });

  it("sous le plafond, aucun code n'est déclaré tronqué", async () => {
    mp.reclamation.findMany.mockResolvedValue(reclamations(PLAFOND_CANDIDATES_PAR_REGLE));
    const { codesTronques } = await evaluerAlertesDetaille();
    expect(codesTronques).toEqual([]);
  });

  it("la troncature d'une règle n'affecte pas les autres", async () => {
    mp.reclamation.findMany.mockResolvedValue(reclamations(PLAFOND_CANDIDATES_PAR_REGLE + 1));
    const { reglesTronquees } = await evaluerAlertesDetaille();
    expect(reglesTronquees).toHaveLength(1);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// R03quater — la session a commencé et personne ne peut signer
// ─────────────────────────────────────────────────────────────────────────────

describe("🔴 session_sans_dispositif_emargement — l'alerte qui se lève PENDANT", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setupEmptyMocks();
  });

  function sessionSansLien(patch: Record<string, unknown> = {}) {
    return {
      id: "s-005",
      numero: "AXI-SESS-2026-005",
      titreSession: "IA pour la finance",
      dateDebut: new Date("2026-08-16T07:00:00Z"),
      client: { raisonSociale: "INVEST SUN" },
      _count: { enrollments: 1, jours: 0 },
      ...patch,
    };
  }

  it("lève une alerte CRITIQUE — personne ne peut émarger", async () => {
    mp.trainingSession.findMany.mockResolvedValue([sessionSansLien()]);
    const alertes = await evaluerAlertes();
    const a = alertes.find((x) => x.code === "session_sans_dispositif_emargement");
    expect(a, "aucune alerte : le trou du dossier réel est toujours ouvert").toBeDefined();
    expect(a?.niveau).toBe("critique");
    expect(a?.cibleType).toBe("TrainingSession");
    expect(a?.cibleId).toBe("s-005");
  });

  it("🔴 le message NOMME la cause première quand aucune journée n'est déclarée", async () => {
    // Dire « aucun lien émis » sans dire pourquoi enverrait chercher au mauvais
    // endroit : l'émission est refusée À LA RACINE tant que les journées
    // manquent.
    mp.trainingSession.findMany.mockResolvedValue([sessionSansLien()]);
    const a = (await evaluerAlertes()).find((x) => x.code === "session_sans_dispositif_emargement");
    expect(a?.message).toContain("Aucune journée n'est déclarée");
  });

  it("et dit autre chose quand elles le sont", async () => {
    mp.trainingSession.findMany.mockResolvedValue([
      sessionSansLien({ _count: { enrollments: 1, jours: 1 } }),
    ]);
    const a = (await evaluerAlertes()).find((x) => x.code === "session_sans_dispositif_emargement");
    expect(a?.message).toContain("Les journées sont déclarées");
    expect(a?.message).not.toContain("Aucune journée");
  });

  it("le message dit l'ÉCHÉANCE — 48 h, après quoi la feuille reste vierge", async () => {
    mp.trainingSession.findMany.mockResolvedValue([sessionSansLien()]);
    const a = (await evaluerAlertes()).find((x) => x.code === "session_sans_dispositif_emargement");
    expect(a?.message).toContain("48 h");
  });

  it("🔴 exige des inscrits ET l'absence de jeton vivant — le diagnostic est vérifié", async () => {
    // Une alerte qui ment sur son diagnostic envoie chercher un émargement qui
    // existe. Le filtre est en base : on le vérifie sur le `where`.
    await evaluerAlertes();
    const appels = mp.trainingSession.findMany.mock.calls.map(
      (c) => (c[0] as { where: Record<string, unknown> }).where,
    );
    const w = appels.find((x) => Array.isArray(x["AND"])) as
      { AND: Array<Record<string, unknown>>; statut: unknown; dateDebut: unknown } | undefined;
    expect(w, "la règle n'interroge pas la base comme prévu").toBeDefined();
    if (w === undefined) return;
    expect(w.AND[0]).toHaveProperty("enrollments.some");
    expect(w.AND[1]).toHaveProperty("enrollments.none");
    // Fenêtre glissante : sans borne haute, le premier passage remonterait tout
    // l'historique d'un coup.
    expect(w.dateDebut).toHaveProperty("gte");
    expect(w.dateDebut).toHaveProperty("lte");
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// Lot 1 §1.4 — les DEUX codes qui manquaient au parcours d'un dossier
//
// Sur les quatorze étapes de la checklist, douze avaient déjà leur code. Ces
// deux-là, non — d'où le refus d'ajouter une alerte « échéance dépassée »
// globale, qui aurait signalé les douze autres une seconde fois.
// ─────────────────────────────────────────────────────────────────────────────

/** Discrimine les deux règles, qui lisent toutes deux `enrollment.findMany`. */
function mockEnrollmentParType(
  positionnement: unknown[],
  froid: unknown[],
  autres: unknown[] = [],
): void {
  mp.enrollment.findMany.mockImplementation(
    ({ where }: { where?: { questionnaires?: { none?: { type?: string } } } }) => {
      const type = where?.questionnaires?.none?.type;
      if (type === "positionnement") return Promise.resolve(positionnement);
      if (type === "satisfaction_froid") return Promise.resolve(froid);
      return Promise.resolve(autres);
    },
  );
}

describe("🔴 evaluerAlertes — positionnement_sans_reponse (indicateur 8)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setupEmptyMocks();
  });

  it("lève l'alerte à moins de 2 jours du début", async () => {
    mockEnrollmentParType(
      [
        {
          id: "enr-1",
          trainee: { nom: "Blanc", prenom: "Simone" },
          session: { numero: "AXI-SESS-2026-011", dateDebut: new Date() },
          questionnaires: [{ envoyeAt: new Date() }],
        },
      ],
      [],
    );
    const alertes = await evaluerAlertes();
    const a = alertes.find((x) => x.code === "positionnement_sans_reponse");
    expect(a).toBeDefined();
    expect(a!.cibleId).toBe("enr-1");
    expect(a!.message).toContain("Simone");
    expect(a!.message).toContain("AXI-SESS-2026-011");
  });

  it("« jamais envoyé » et « envoyé sans réponse » ne disent PAS la même chose", async () => {
    // 🔴 Les confondre ferait relancer un stagiaire qui n'a jamais rien reçu.
    // Le premier est un manquement de l'organisme (ind. 8), le second appelle
    // une relance — deux gestes différents.
    mockEnrollmentParType(
      [
        {
          id: "jamais",
          trainee: { nom: "Doe", prenom: "Jane" },
          session: { numero: "S-1", dateDebut: new Date() },
          questionnaires: [],
        },
        {
          id: "envoye",
          trainee: { nom: "Roe", prenom: "John" },
          session: { numero: "S-2", dateDebut: new Date() },
          questionnaires: [{ envoyeAt: new Date() }],
        },
      ],
      [],
    );
    const alertes = await evaluerAlertes();
    const jamais = alertes.find((x) => x.cibleId === "jamais")!;
    const envoye = alertes.find((x) => x.cibleId === "envoye")!;
    expect(jamais.message).toContain("JAMAIS");
    expect(jamais.message).toContain("indicateur 8");
    expect(envoye.message).toContain("Relancer");
    expect(envoye.message).not.toContain("JAMAIS");
  });

  it("ne regarde QUE les sessions encore planifiées", async () => {
    // ⚠️ Un positionnement se recueille AVANT la séance. Le signaler une fois
    // la session commencée n'apporterait plus qu'un constat — et le plan est
    // explicite : une alerte doit GARDER, pas CONSTATER.
    await evaluerAlertes();
    const appels = (
      mp.enrollment.findMany.mock.calls as { where?: Record<string, unknown> }[][]
    ).map((c) => c[0]?.where);
    const appel = appels.find(
      (w: Record<string, unknown> | undefined) =>
        (w?.["questionnaires"] as { none?: { type?: string } } | undefined)?.none?.type ===
        "positionnement",
    ) as { session?: { statut?: string } } | undefined;
    expect(appel?.session?.statut).toBe("planifiee");
  });
});

describe("🔴 evaluerAlertes — satisfaction_manquante ne se relève pas après la réponse", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setupEmptyMocks();
  });

  it("une inscription dont le questionnaire à chaud est RÉPONDU n'est jamais candidate", async () => {
    // Depuis le 2026-09-15 l'alerte se referme seule quand la règle cesse de la
    // produire. Si ce filtre disparaissait, elle se relèverait chaque matin sur
    // un questionnaire déjà rempli — et se refermerait pour de mauvaises raisons.
    await evaluerAlertes();
    const appels = (
      mp.enrollment.findMany.mock.calls as { where?: Record<string, unknown> }[][]
    ).map((c) => c[0]?.where);
    const appel = appels.find(
      (w: Record<string, unknown> | undefined) =>
        (w?.["questionnaires"] as { none?: { type?: string } } | undefined)?.none?.type ===
        "satisfaction_chaud",
    ) as { questionnaires?: { none?: { reponduAt?: unknown } } } | undefined;
    expect(appel, "la règle satisfaction_manquante ne lit plus les questionnaires").toBeDefined();
    expect(appel?.questionnaires?.none?.reponduAt).toEqual({ not: null });
  });
});

describe("🔴 evaluerAlertes — suivi_froid_manquant (indicateur 30)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setupEmptyMocks();
  });

  it("lève l'alerte au-delà de J+37", async () => {
    mockEnrollmentParType(
      [],
      [
        {
          id: "enr-froid",
          trainee: { nom: "Blanc", prenom: "Simone" },
          session: { numero: "AXI-SESS-2026-003" },
        },
      ],
    );
    const alertes = await evaluerAlertes();
    const a = alertes.find((x) => x.code === "suivi_froid_manquant");
    expect(a).toBeDefined();
    expect(a!.cibleId).toBe("enr-froid");
    expect(a!.message).toContain("indicateur 30");
  });

  it("🔴 porte une borne ARRIÈRE — sinon la liste devient un inventaire des regrets", async () => {
    // Sans `gte`, chaque session réalisée depuis l'ouverture de l'organisme
    // resterait candidate pour toujours. L'alerte cesserait de dire « fais-le
    // maintenant » et se remplirait de lignes que personne ne peut solder.
    await evaluerAlertes();
    const appels = (
      mp.enrollment.findMany.mock.calls as { where?: Record<string, unknown> }[][]
    ).map((c) => c[0]?.where);
    const appel = appels.find(
      (w: Record<string, unknown> | undefined) =>
        (w?.["questionnaires"] as { none?: { type?: string } } | undefined)?.none?.type ===
        "satisfaction_froid",
    ) as { session?: { dateFin?: { lte?: Date; gte?: Date } } } | undefined;
    expect(appel?.session?.dateFin?.lte).toBeInstanceOf(Date);
    expect(
      appel?.session?.dateFin?.gte,
      "Une fenêtre sans borne arrière ne se solde jamais.",
    ).toBeInstanceOf(Date);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// facture_mentions_legales_absentes (`D9-3-02`, 2026-08-20)
// ─────────────────────────────────────────────────────────────────────────────

describe("evaluerAlertes — mentions légales de facture", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setupEmptyMocks();
  });

  it("ne crée AUCUNE alerte quand les quatre mentions sont renseignées", async () => {
    const alertes = await evaluerAlertes();
    // 🔑 Le témoin négatif du bloc. Sans lui, les trois tests suivants
    // passeraient même avec une règle qui alerte TOUJOURS.
    expect(alertes.find((a) => a.code === "facture_mentions_legales_absentes")).toBeUndefined();
  });

  it("🔴 alerte quand le capital social manque — la facture part avec « Non renseigné »", async () => {
    mockIdentite.mockResolvedValue({
      formeJuridique: "Société par actions simplifiée (SAS)",
      capitalSocial: null,
      rcsVille: "Grenoble",
      siren: "938123456",
      tvaIntracom: "FR12938123456",
    });
    const alerte = (await evaluerAlertes()).find(
      (a) => a.code === "facture_mentions_legales_absentes",
    );
    expect(alerte, "une mention obligatoire absente doit être signalée").toBeDefined();
    expect(alerte?.niveau).toBe("critique");
    expect(alerte?.message).toContain("capital social");
    // Au singulier : une seule mention manque. Un message qui accorde mal
    // n'est pas un détail — il fait douter du décompte.
    expect(alerte?.message).toContain("1 mention obligatoire de facture est absente");
  });

  it("🔴 alerte au PLURIEL et énumère les quatre quand rien n'est renseigné", async () => {
    mockIdentite.mockResolvedValue({
      formeJuridique: null,
      capitalSocial: null,
      rcsVille: null,
      siren: null,
      tvaIntracom: null,
    });
    const alerte = (await evaluerAlertes()).find(
      (a) => a.code === "facture_mentions_legales_absentes",
    );
    expect(alerte?.message).toContain("4 mentions obligatoires de facture sont absentes");
    for (const attendu of [
      "forme juridique",
      "capital social",
      "RCS",
      "n° de TVA intracommunautaire",
    ]) {
      expect(alerte?.message, `« ${attendu} » doit être nommée`).toContain(attendu);
    }
  });

  it("🔴 n'exige PAS le n° de TVA sous le régime d'exonération 261-4-4°", async () => {
    // ⚠️ Le cas qui rendrait la règle nuisible : sous exonération, l'organisme
    // n'a pas de numéro à porter. Alerter quand même produirait un critique
    // permanent et impossible à résoudre — c'est ainsi qu'on apprend à ignorer
    // une catégorie d'alertes.
    mockGetConfig.mockImplementation((key: string) => {
      if (key === "regime_tva") return Promise.resolve("exoneration_261");
      if (key === "referent_handicap_nom") return Promise.resolve("Williams Jullin");
      if (key === "responsable_qualite_nom") return Promise.resolve("Williams Jullin");
      if (key === "bpf_annee_deposee") return Promise.resolve(new Date().getFullYear());
      if (key === "qualiopi_validite") {
        return Promise.resolve(new Date(Date.now() + 200 * 86_400_000).toISOString().slice(0, 10));
      }
      return Promise.resolve("");
    });
    mockIdentite.mockResolvedValue({
      formeJuridique: "Société par actions simplifiée (SAS)",
      capitalSocial: "1 000 €",
      rcsVille: "Grenoble",
      siren: "938123456",
      tvaIntracom: null,
    });
    expect(
      (await evaluerAlertes()).find((a) => a.code === "facture_mentions_legales_absentes"),
      "un organisme exonéré n'a pas de n° de TVA à porter",
    ).toBeUndefined();
  });

  it("🔴 une chaîne d'espaces ne vaut pas une mention renseignée", async () => {
    mockIdentite.mockResolvedValue({
      formeJuridique: "   ",
      capitalSocial: "1 000 €",
      rcsVille: "Grenoble",
      siren: "938123456",
      tvaIntracom: "FR12938123456",
    });
    const alerte = (await evaluerAlertes()).find(
      (a) => a.code === "facture_mentions_legales_absentes",
    );
    expect(alerte?.message).toContain("forme juridique");
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// Tests règle R01e — catalogue_certifiant_incoherent
//
// Née d'une observation À L'ÉCRAN le 2026-08-23, pas d'une lecture de code :
// `/qualiopi/mode-auditeur` affichait « 1 formation certifiante avec code RS/RNCP
// renseigné » comme preuve de l'indicateur 1, et déclarait dans la MÊME page les
// indicateurs 3, 7 ⭐ et 16 ⭐ « non applicables ».
//
// Les quatre combinaisons des deux signaux sont couvertes, parce que le piège de
// cette famille n'est pas de rater le cas incohérent — c'est d'alerter à tort sur
// les trois autres. Une console qui crie pour rien apprend à être ignorée, et le
// jour J une alerte ignorée vaut une alerte absente.
// ─────────────────────────────────────────────────────────────────────────────

describe("evaluerAlertes — catalogue_certifiant_incoherent", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setupEmptyMocks();
  });

  /** Pose les DEUX signaux indépendamment l'un de l'autre. */
  function poserCatalogue(nbAvecCode: number, typesParFormation: unknown[]): void {
    // Le double typé du fichier est déclaré une seule fois, en tête (`mp`, l.97).
    // En redéclarer un ici sur un type `MockPrisma` inexistant ne cassait aucun
    // test — Vitest ne type-checke pas — mais rougissait `tsc`.
    mp.formation.count.mockResolvedValue(nbAvecCode);
    mp.formation.findMany.mockResolvedValue(
      typesParFormation.map((types) => ({ typesActionQualiopi: types })),
    );
  }

  it("🔴 alerte quand un code RNCP/RS existe mais qu'aucune formation n'est déclarée certifiante", async () => {
    // L'état RÉEL mesuré le 2026-08-23 : la formation de démonstration porte
    // `RS6203-DEMO`, et l'import du catalogue écrit `["classique"]` en dur.
    poserCatalogue(1, [["classique"], ["classique"]]);

    const alertes = await evaluerAlertes();
    const a = alertes.find((x) => x.code === "catalogue_certifiant_incoherent");
    expect(
      a,
      "La contradiction que l'auditeur voit à l'écran doit remonter dans la console.",
    ).toBeDefined();
    expect(a?.niveau).toBe("important");
  });

  it("se tait quand le catalogue est cohérent : code RNCP ET type « certifiante » déclaré", async () => {
    poserCatalogue(1, [["classique"], ["certifiante"]]);

    const alertes = await evaluerAlertes();
    expect(alertes.find((x) => x.code === "catalogue_certifiant_incoherent")).toBeUndefined();
  });

  it("se tait quand aucune formation ne porte de code RNCP/RS", async () => {
    // Le cas nominal d'un organisme non certifiant — celui de Will, confirmé le
    // 2026-08-23. Rien à signaler.
    poserCatalogue(0, [["classique"], ["classique"]]);

    const alertes = await evaluerAlertes();
    expect(alertes.find((x) => x.code === "catalogue_certifiant_incoherent")).toBeUndefined();
  });

  it("se tait quand le type est déclaré « certifiante » SANS qu'aucun code n'existe", async () => {
    // Situation inverse, volontairement hors du périmètre de CETTE règle : un
    // type déclaré sans code est un défaut de complétude, pas une contradiction
    // entre deux affirmations. Les confondre ferait crier la règle sur un
    // organisme qui prépare simplement son catalogue.
    poserCatalogue(0, [["certifiante"]]);

    const alertes = await evaluerAlertes();
    expect(alertes.find((x) => x.code === "catalogue_certifiant_incoherent")).toBeUndefined();
  });

  it("survit à un `typesActionQualiopi` nul ou non tableau", async () => {
    // La colonne est un JSON : elle vaut `null` sur les lignes antérieures au
    // champ. Une règle qui lève ici serait avalée par le fail-soft et deviendrait
    // muette sans que rien ne le dise.
    poserCatalogue(1, [null, "classique"]);

    const alertes = await evaluerAlertes();
    expect(alertes.find((x) => x.code === "catalogue_certifiant_incoherent")).toBeDefined();
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// LES ONZE TROUS DE L'AUDIT DU 2026-09-04 — témoins des règles qui les ferment
// ─────────────────────────────────────────────────────────────────────────────
//
// 🔴 Chaque bloc porte DEUX cas au minimum : un qui DÉCLENCHE et un qui NE
// déclenche PAS. Dix zéros ne distinguent pas « aucune alerte » de « la sonde
// ne mesure rien » — c'est le mode d'échec que ce fichier documente déjà trois
// fois (`sousTraitant`, `offreSite`, `formation.count` : des mocks absents
// rendaient des règles INERTES, tests verts compris).

const JOUR_MS = 24 * 60 * 60 * 1000;
const dans = (j: number) => new Date(Date.now() + j * JOUR_MS);
const ilYA = (j: number) => new Date(Date.now() - j * JOUR_MS);

// ─────────────────────────────────────────────────────────────────────────────
// Trou n°1 — formateur_desiste_session
// ─────────────────────────────────────────────────────────────────────────────

describe("evaluerAlertes — formateur_desiste_session (le seul risque 100 % muet)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setupEmptyMocks();
  });

  /** Un désistement au registre, sur une session qui n'a pas encore eu lieu. */
  function desistementSurSession(session: Record<string, unknown> = {}) {
    mp.incident.findMany.mockResolvedValue([
      {
        id: "inc-001",
        dateIncident: ilYA(1),
        faitIntervenant: "desistement",
        trainerId: "tr-100",
        trainer: { prenom: "Paul", nom: "Durand" },
        sousTraitant: null,
        session: {
          id: "ses-900",
          numero: "SES-2026-900",
          titreSession: "IA pour dirigeants",
          statut: "planifiee",
          dateDebut: dans(2),
          dateFin: dans(3),
          formateurPrincipalId: null,
          client: { raisonSociale: "BEE EDITIONS" },
          missionsFormateur: [],
          ...session,
        },
      },
    ]);
  }

  it("🔴 déclenche en CRITIQUE : il a dit oui, puis s'est désisté, et personne ne l'a remplacé", async () => {
    desistementSurSession();
    const alertes = await evaluerAlertes();
    const a = alertes.find((x) => x.code === "formateur_desiste_session");
    expect(a, "Aucun des sept codes du cycle formateur ne voyait ce cas.").toBeDefined();
    expect(a?.niveau).toBe("critique");
    expect(a?.cibleType).toBe("TrainingSession");
    expect(a?.cibleId).toBe("ses-900");
    // Le lecteur doit savoir QUI, QUAND et pour QUELLE session sans rouvrir le
    // dossier — c'est la leçon de `designerSession`.
    expect(a?.message).toContain("Paul Durand");
    expect(a?.message).toContain("s'est désisté");
    expect(a?.message).toContain("BEE EDITIONS");
  });

  it("la règle n'est PAS en échec silencieux — elle a bien tourné", async () => {
    // 🔴 Sans le mock `incident.findMany`, la règle lèverait et le fail-soft PAR
    // RÈGLE avalerait l'exception : « aucune alerte » et « la règle n'a jamais
    // tourné » sont alors indiscernables. Ce témoin les sépare.
    desistementSurSession();
    const { reglesEnEchec } = await evaluerAlertesDetaille();
    expect(reglesEnEchec).not.toContain("formateur_desiste_session");
  });

  it("se tait quand un AUTRE formateur a accepté la session", async () => {
    // Co-animation, ou remplaçant trouvé dans la journée : le trou est bouché,
    // et crier ici viderait l'alerte de son sens.
    desistementSurSession({ missionsFormateur: [{ trainerId: "tr-200" }] });
    const alertes = await evaluerAlertes();
    expect(alertes.find((x) => x.code === "formateur_desiste_session")).toBeUndefined();
  });

  it("se tait quand un remplaçant a été affecté ET a confirmé", async () => {
    // ⚠️ Les DEUX signaux ensemble, délibérément. Un principal affecté qui n'a
    // rien confirmé n'est pas une session sauvée — voir le `todo` D1 ci-dessous.
    // Poser ici la seule affectation ferait de ce témoin une fixture qui ÉVITE
    // le trou au lieu de le mesurer.
    desistementSurSession({
      formateurPrincipalId: "tr-200",
      missionsFormateur: [{ trainerId: "tr-200" }],
    });
    const alertes = await evaluerAlertes();
    expect(alertes.find((x) => x.code === "formateur_desiste_session")).toBeUndefined();
  });

  // ───────────────────────────────────────────────────────────────────────────
  // 🔴🔴🔴 EN ATTENTE DU CORRECTIF **D1** — NE PAS ACTIVER CE TÉMOIN AVANT.
  //
  // Ce que la règle ci-dessus NE COUVRE PAS, et pourquoi ce n'est pas réparable
  // depuis ce fichier.
  //
  // Séquence réelle, vérifiée dans le code le 2026-09-05 :
  //   1. le formateur A accepte la mission (`MissionFormateur.statut = acceptee`) ;
  //   2. A se désiste — un incident est consigné ;
  //   3. l'organisme affecte B : `assignerFormateurPrincipal`
  //      (`src/server/actions/qualiopi/trainers.ts`) pose `formateurPrincipalId = B`,
  //      SUPPRIME la ligne `SessionFormateur` de A… et ne touche pas à la
  //      mission de A. `retirerMissionsEnAttente` ne bascule en `retiree` que
  //      les missions `en_attente` (`mission-formateur.ts`) : celle de A est
  //      `acceptee`, elle SURVIT ;
  //   4. B ne répond jamais.
  //
  // Résultat : la session part sans personne de confirmé, et TROIS alertes se
  // taisent — `formateur_mission_sans_reponse_delai` et
  // `formateur_mission_expiree`, aveuglées par la mission fantôme de A qui
  // affirme que la place est tenue ; et celle-ci, qui lit `formateurPrincipalId`
  // et voit bien quelqu'un d'affecté.
  //
  // ⚠️ Le trou ne se ferme PAS ici. Faire dépendre cette règle d'une mission
  // acceptée du remplaçant la ferait crier pour toujours sur les formateurs
  // internes, à qui `proposerMission` ne crée AUCUNE mission (`accordRequis`
  // rend `false` : « un formateur interne n'a rien à accepter »). Le correctif
  // appartient à `mission-formateur.ts` / `trainers.ts` : la mission `acceptee`
  // d'un formateur écarté doit cesser d'être `acceptee`.
  //
  // Une fois D1 fermé, transformer ce `todo` en `it` et vérifier qu'il PASSE.
  // ───────────────────────────────────────────────────────────────────────────
  it.todo(
    "🔴 D1 — A accepte, se désiste, B est affecté sans jamais confirmer : la session est " +
      "sans intervenant confirmé et rien ne le dit (mission fantôme `acceptee` de A)",
  );

  it("🔴 déclenche quand le principal affiché est le désistant LUI-MÊME", async () => {
    // Cas réel : l'affectation n'est pas retirée par le désistement. Traiter
    // « il y a un principal » comme « c'est réglé » rendrait la règle aveugle
    // au cas le plus fréquent — c'est exactement le défaut de
    // `session_sans_formateur`, qui exige `formateurPrincipalId: null`.
    desistementSurSession({ formateurPrincipalId: "tr-100" });
    const alertes = await evaluerAlertes();
    expect(alertes.find((x) => x.code === "formateur_desiste_session")).toBeDefined();
  });

  it("se tait sur une session terminée depuis plus de deux jours", async () => {
    // Passé ce délai il n'y a plus de remplaçant à trouver : le fait relève du
    // registre des incidents et de la reconduction (art. 8), pas de l'urgence.
    desistementSurSession({ dateDebut: ilYA(10), dateFin: ilYA(9) });
    const alertes = await evaluerAlertes();
    expect(alertes.find((x) => x.code === "formateur_desiste_session")).toBeUndefined();
  });

  it("nomme l'ORGANISME sous-traitant quand l'incident ne vise pas une personne", async () => {
    mp.incident.findMany.mockResolvedValue([
      {
        id: "inc-002",
        dateIncident: ilYA(1),
        faitIntervenant: "annulation_tardive",
        trainerId: null,
        trainer: null,
        sousTraitant: { nom: "FORMA PARTNERS" },
        session: {
          id: "ses-901",
          numero: "SES-2026-901",
          titreSession: null,
          statut: "en_cours",
          dateDebut: ilYA(1),
          dateFin: dans(1),
          formateurPrincipalId: null,
          client: null,
          missionsFormateur: [],
        },
      },
    ]);
    const alertes = await evaluerAlertes();
    const a = alertes.find((x) => x.code === "formateur_desiste_session");
    expect(a?.message).toContain("FORMA PARTNERS");
    expect(a?.message).toContain("a annulé tardivement");
    expect(a?.titre).toContain("en cours");
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// Trou n°2 — convocation_stagiaire_manquante
// ─────────────────────────────────────────────────────────────────────────────

describe("evaluerAlertes — convocation_stagiaire_manquante", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setupEmptyMocks();
  });

  function inscriptionSansConvocation(convocationEnvoyeeAt: Date | null) {
    mp.enrollment.findMany.mockImplementation((args: { where?: Record<string, unknown> }) => {
      if (args?.where && "convocationEnvoyeeAt" in args.where) {
        return Promise.resolve([
          {
            id: "enr-500",
            convocationEnvoyeeAt,
            trainee: { prenom: "Léa", nom: "Martin" },
            session: { numero: "SES-2026-500", dateDebut: dans(1) },
          },
        ]);
      }
      return Promise.resolve([]);
    });
  }

  it("🔴 déclenche en CRITIQUE quand la convocation n'est jamais partie", async () => {
    // La colonne existe depuis le 15/08/2026, date à laquelle on a découvert EN
    // PRODUCTION qu'aucune convocation n'était jamais partie. Elle n'était lue
    // que par le cron qui l'écrit : personne ne surveillait la mesure.
    inscriptionSansConvocation(null);
    const alertes = await evaluerAlertes();
    const a = alertes.find((x) => x.code === "convocation_stagiaire_manquante");
    expect(a).toBeDefined();
    expect(a?.niveau).toBe("critique");
    expect(a?.cibleType).toBe("Enrollment");
    expect(a?.cibleId).toBe("enr-500");
    expect(a?.message).toContain("Léa Martin");
    expect(a?.message).toContain("SES-2026-500");
  });

  it("se tait dès que la convocation est partie", async () => {
    // Témoin de non-vacuité : sans lui, une règle qui alerterait TOUJOURS
    // passerait le cas précédent sans rien prouver de sa condition.
    inscriptionSansConvocation(ilYA(3));
    const alertes = await evaluerAlertes();
    expect(alertes.find((x) => x.code === "convocation_stagiaire_manquante")).toBeUndefined();
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// Trou n°3 — session_distanciel_sans_lien
// ─────────────────────────────────────────────────────────────────────────────

describe("evaluerAlertes — session_distanciel_sans_lien", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setupEmptyMocks();
  });

  function sessionDistancielle(over: Record<string, unknown> = {}) {
    mp.trainingSession.findMany.mockImplementation((args: { where?: { lieuType?: unknown } }) => {
      if (args?.where?.lieuType === "distanciel") {
        return Promise.resolve([
          {
            id: "ses-700",
            numero: "SES-2026-700",
            titreSession: "IA générative à distance",
            dateDebut: dans(1),
            lieuType: "distanciel",
            lieuVisioUrl: null,
            client: { raisonSociale: "INVEST SUN" },
            ...over,
          },
        ]);
      }
      return Promise.resolve([]);
    });
  }

  it("🔴 déclenche en CRITIQUE : `lieuVisioUrl` n'était lu NULLE PART dans l'évaluateur", async () => {
    sessionDistancielle();
    const alertes = await evaluerAlertes();
    const a = alertes.find((x) => x.code === "session_distanciel_sans_lien");
    expect(a).toBeDefined();
    expect(a?.niveau).toBe("critique");
    expect(a?.cibleId).toBe("ses-700");
    expect(a?.message).toContain("INVEST SUN");
  });

  it("se tait dès qu'un lien est enregistré", async () => {
    sessionDistancielle({ lieuVisioUrl: "https://meet.google.com/abc-defg-hij" });
    const alertes = await evaluerAlertes();
    expect(alertes.find((x) => x.code === "session_distanciel_sans_lien")).toBeUndefined();
  });

  it("se tait sur un lien fait d'espaces — une chaîne blanche n'est pas un lien", async () => {
    sessionDistancielle({ lieuVisioUrl: "   " });
    const alertes = await evaluerAlertes();
    expect(alertes.find((x) => x.code === "session_distanciel_sans_lien")).toBeDefined();
  });

  it("se tait si la session n'est pas à distance (garde applicative)", async () => {
    // Les mocks ignorent le SQL : sans la garde en mémoire, la règle
    // annoncerait « session à distance » sur une session en salle et enverrait
    // chercher un lien qui n'a pas lieu d'être.
    sessionDistancielle({ lieuType: "sur_site" });
    const alertes = await evaluerAlertes();
    expect(alertes.find((x) => x.code === "session_distanciel_sans_lien")).toBeUndefined();
  });

  it("🔴 continue de crier une fois la session DÉMARRÉE, avec un autre titre", async () => {
    // C'est le point du trou n°4 appliqué d'avance : une session à distance
    // commencée sans lien n'a personne dans la salle. C'est l'instant où il faut
    // crier le plus fort, pas se taire.
    sessionDistancielle({ dateDebut: ilYA(1) });
    const alertes = await evaluerAlertes();
    const a = alertes.find((x) => x.code === "session_distanciel_sans_lien");
    expect(a?.titre).toContain("démarrée");
    expect(a?.message).toContain("Personne ne peut se connecter");
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// I17-01 — session_sans_lieu
// ─────────────────────────────────────────────────────────────────────────────

describe("evaluerAlertes — session_sans_lieu (I17-01)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setupEmptyMocks();
  });

  const SANS_LIEU = {
    lieuType: null,
    lieuIntitule: null,
    lieuAdresse: null,
    lieuCodePostal: null,
    lieuVille: null,
    lieuSalle: null,
    lieuVisioUrl: null,
  };

  /** Identité de l'organisme telle que FIGÉE dans l'instantané d'une pièce. */
  const IDENTITE_FIGEE = {
    raisonSociale: "Axion-IA OÜ",
    adresseExercice: "9 rue de la Domiciliation, 75009 Paris",
  };

  const LIEU_REEL = {
    lieuType: "sur_site",
    lieuAdresse: "5 rue des Docks",
    lieuCodePostal: "42000",
    lieuVille: "Saint-Étienne",
  };

  function fixtureSession(over: Record<string, unknown> = {}) {
    return {
      id: "ses-900",
      numero: "SES-2026-900",
      titreSession: "IA pour bien commencer",
      statut: "planifiee",
      dateDebut: dans(10),
      dateFin: dans(11),
      modalite: "presentiel",
      ...SANS_LIEU,
      client: { raisonSociale: "INVEST SUN" },
      ...over,
    };
  }

  /** Répond à la seule requête qui cherche les sessions sans lieu. */
  function sessionSansLieu(over: Record<string, unknown> = {}) {
    mp.trainingSession.findMany.mockImplementation((args: { where?: unknown }) => {
      if (JSON.stringify(args?.where ?? {}).includes('"lieuType":null')) {
        return Promise.resolve([fixtureSession(over)]);
      }
      return Promise.resolve([]);
    });
  }

  /** Répond à la seule requête qui cherche les pièces VIVANTES qui impriment un lieu. */
  function piecesEmises(pieces: Array<Record<string, unknown>>) {
    mp.documentGenere.findMany.mockImplementation((args: { where?: unknown }) => {
      const w = JSON.stringify(args?.where ?? {});
      if (w.includes('"autorisation_captation"') && w.includes('"organisation_action"')) {
        return Promise.resolve(pieces);
      }
      return Promise.resolve([]);
    });
  }

  /** Une convention émise quand la session n'avait pas de lieu : elle a imprimé le repli. */
  function pieceSurLeRepli(
    over: Record<string, unknown> = {},
    session: Record<string, unknown> = {},
  ) {
    return {
      id: "doc-050",
      numero: "AXI-DOC-2026-050",
      type: "convention",
      annuleeAt: null,
      sessionId: "ses-900",
      metadata: {
        renderData: {
          data: { numero: "AXI-DOC-2026-050", lieu: IDENTITE_FIGEE.adresseExercice },
          identite: IDENTITE_FIGEE,
        },
      },
      session: fixtureSession(session),
      ...over,
    };
  }

  const trouver = async () => (await evaluerAlertes()).find((x) => x.code === "session_sans_lieu");
  const toutes = async () => (await evaluerAlertes()).filter((x) => x.code === "session_sans_lieu");

  /** Le `where` de la requête des sessions sans lieu, sérialisé. */
  async function whereDesSessions(): Promise<string> {
    sessionSansLieu();
    await evaluerAlertes();
    const args = mp.trainingSession.findMany.mock.calls
      .map((c) => c[0] as { where?: unknown })
      .find((a) => JSON.stringify(a?.where ?? {}).includes('"lieuType":null'));
    expect(args, "la règle n'interroge pas les sessions sans lieu").toBeDefined();
    return JSON.stringify(args?.where);
  }

  it("🔴 présentiel sans lieu : l'adresse de l'organisme s'imprimerait EN SILENCE", async () => {
    sessionSansLieu();
    const a = await trouver();
    expect(a, "aucune alerte : le repli sur la domiciliation reste muet").toBeDefined();
    expect(a?.niveau).toBe("important");
    expect(a?.cibleType).toBe("TrainingSession");
    expect(a?.cibleId).toBe("ses-900");
    expect(a?.message).toContain("INVEST SUN");
    expect(a?.message).toContain("adresse de l'organisme");
  });

  it("🔴 hybride sans lieu : même défaut", async () => {
    sessionSansLieu({ modalite: "hybride" });
    expect(await trouver()).toBeDefined();
  });

  it("sur site sans adresse ni ville : alerte, avec un titre qui dit ce qui manque", async () => {
    sessionSansLieu({ lieuType: "sur_site", lieuIntitule: "Siège du client" });
    const a = await trouver();
    expect(a).toBeDefined();
    expect(a?.titre).toContain("sans adresse");
  });

  it("🔴 continue de lever une fois la session démarrée — l'émargement se tire encore", async () => {
    sessionSansLieu({ dateDebut: ilYA(1), statut: "en_cours" });
    expect(await trouver()).toBeDefined();
  });

  it("témoin de non-vacuité : se tait dès qu'une adresse est saisie", async () => {
    sessionSansLieu({
      lieuType: "sur_site",
      lieuAdresse: "5 rue des Docks",
      lieuCodePostal: "42000",
      lieuVille: "Saint-Étienne",
    });
    expect(await trouver()).toBeUndefined();
  });

  it("se tait sur « nos locaux » — l'adresse de l'organisme y est la bonne", async () => {
    sessionSansLieu({ lieuType: "nos_locaux" });
    expect(await trouver()).toBeUndefined();
  });

  it("se tait sur un lieu partiel qui prime déjà sur le repli (ville seule)", async () => {
    sessionSansLieu({ lieuVille: "Saint-Étienne" });
    expect(await trouver()).toBeUndefined();
  });

  it("🔴 SANS type, une salle seule ne dit pas où : alerte (relecture #1086, constat 3)", async () => {
    sessionSansLieu({ lieuSalle: "B2" });
    const a = await trouver();
    expect(a, "« Salle B2 » imprimée sans adresse, et rien ne lève").toBeDefined();
    expect(a?.titre).toContain("sans adresse");
  });

  it("se tait sur un lieu distanciel sans lien — c'est `session_distanciel_sans_lien`", async () => {
    sessionSansLieu({ modalite: "distanciel", lieuType: "distanciel" });
    expect(await trouver()).toBeUndefined();
  });

  // ── Décision de Will (2026-09-14) : la règle ne vise QUE le présentiel et
  // l'hybride. Une session 100 % distancielle n'est ni bloquée ni alertée. ──

  it("🔴 distanciel pur → émission autorisée, pas d'alerte (même sans AUCUN champ de lieu)", async () => {
    expect(refusEmissionLieu({ modalite: "distanciel" }), "émission bloquée").toBeNull();
    sessionSansLieu({ modalite: "distanciel" });
    expect(await trouver(), "une session 100 % distancielle a levé l'alerte").toBeUndefined();
  });

  it("🔴 distanciel pur avec une pièce émise sur le repli : pas d'alerte non plus", async () => {
    piecesEmises([pieceSurLeRepli({}, { modalite: "distanciel" })]);
    expect(await trouver()).toBeUndefined();
  });

  it("témoin de la frontière : la MÊME session en hybride lève", async () => {
    sessionSansLieu({ modalite: "hybride" });
    expect(await trouver()).toBeDefined();
    piecesEmises([pieceSurLeRepli({}, { ...LIEU_REEL, modalite: "hybride" })]);
    expect(await trouver()).toBeDefined();
  });

  // ── Fenêtre de statuts (relecture #1086, constats 2 et 4) ─────────────────

  it("🔴 la requête FILTRE les statuts : planifiée, en cours, réalisée — jamais annulée ni reportée", async () => {
    // Un `where` sans filtre de statut ramènerait tout : ce test rougirait.
    const w = await whereDesSessions();
    expect(w).toContain('{"statut":{"in":["planifiee","en_cours"]}}');
    expect(w).toContain('"realisee"');
    expect(w).not.toContain("annulee");
    expect(w).not.toContain("reportee");
  });

  it("🔴 une session réalisée ne l'éteint pas : la feuille d'émargement se re-tire pour le dossier", async () => {
    sessionSansLieu({ statut: "realisee", dateDebut: ilYA(10), dateFin: ilYA(9) });
    expect(await trouver()).toBeDefined();
  });

  it("🔴 une session restée « planifiée » au-delà de sa fin reste dans la fenêtre", async () => {
    sessionSansLieu({ statut: "planifiee", dateDebut: ilYA(6), dateFin: ilYA(5) });
    expect(await trouver()).toBeDefined();
  });

  it("🔴 négatif : une session ANNULÉE ne lève pas", async () => {
    sessionSansLieu({ statut: "annulee" });
    expect(await trouver()).toBeUndefined();
  });

  it("🔴 négatif : une session REPORTÉE ne lève pas", async () => {
    sessionSansLieu({ statut: "reportee" });
    expect(await trouver()).toBeUndefined();
  });

  it("négatif : une session réalisée il y a plus de 90 jours, sans pièce fausse, sort de la fenêtre", async () => {
    sessionSansLieu({ statut: "realisee", dateDebut: ilYA(121), dateFin: ilYA(120) });
    expect(await trouver()).toBeUndefined();
  });

  // ── Pièces DÉJÀ émises (relecture #1086, constat 1) ───────────────────────

  it("🔴 le lieu est saisi, mais une pièce VIVANTE imprime encore l'adresse de l'organisme : l'alerte RESTE", async () => {
    piecesEmises([pieceSurLeRepli({}, LIEU_REEL)]);
    const a = await trouver();
    expect(a, "l'alerte s'est refermée à la moitié du geste qu'elle prescrit").toBeDefined();
    expect(a?.cibleType).toBe("TrainingSession");
    expect(a?.cibleId).toBe("ses-900");
    expect(a?.message).toContain("AXI-DOC-2026-050");
    expect(a?.message).toContain("annul");
  });

  it("session toujours sans lieu ET pièce fausse : UNE alerte, qui nomme la pièce", async () => {
    sessionSansLieu();
    piecesEmises([pieceSurLeRepli()]);
    const alertes = await toutes();
    expect(alertes).toHaveLength(1);
    expect(alertes[0]?.message).toContain("AXI-DOC-2026-050");
  });

  it("témoin : la pièce annulée au registre ne compte plus — l'alerte se referme", async () => {
    piecesEmises([pieceSurLeRepli({ annuleeAt: ilYA(1) }, LIEU_REEL)]);
    expect(await trouver()).toBeUndefined();
  });

  it("témoin : la pièce réémise avec le vrai lieu ne fait rien lever", async () => {
    piecesEmises([
      pieceSurLeRepli(
        {
          metadata: {
            renderData: {
              data: { lieu: "Sur site — 5 rue des Docks, 42000 Saint-Étienne" },
              identite: IDENTITE_FIGEE,
            },
          },
        },
        LIEU_REEL,
      ),
    ]);
    expect(await trouver()).toBeUndefined();
  });

  it("témoin : la session est désormais « nos locaux » — l'adresse imprimée était la bonne", async () => {
    piecesEmises([pieceSurLeRepli({}, { lieuType: "nos_locaux" })]);
    expect(await trouver()).toBeUndefined();
  });

  it("témoin : pièce d'une session annulée ou reportée — hors périmètre", async () => {
    piecesEmises([
      pieceSurLeRepli({}, { ...LIEU_REEL, statut: "annulee" }),
      pieceSurLeRepli(
        { id: "doc-051", numero: "AXI-DOC-2026-051" },
        { ...LIEU_REEL, statut: "reportee" },
      ),
    ]);
    expect(await trouver()).toBeUndefined();
  });

  it("⚠️ limite assumée : une pièce SANS instantané (antérieure au 2026-07-30) est indétectable", async () => {
    piecesEmises([pieceSurLeRepli({ metadata: {} }, LIEU_REEL)]);
    expect(await trouver()).toBeUndefined();
  });

  it("la requête des pièces ne lit que les pièces vivantes", async () => {
    piecesEmises([]);
    await evaluerAlertes();
    const args = mp.documentGenere.findMany.mock.calls
      .map((c) => c[0] as { where?: unknown })
      .find((a) => JSON.stringify(a?.where ?? {}).includes('"autorisation_captation"'));
    expect(args, "la règle ne lit pas les pièces déjà émises").toBeDefined();
    expect(JSON.stringify(args?.where)).toContain('"annuleeAt":null');
  });

  it("le catalogue la laisse se refermer d'elle-même, au guichet administratif", () => {
    expect(ALERTE_CATALOGUE["session_sans_lieu"]?.resolutionAuto).toBe(true);
    expect(ALERTE_CATALOGUE["session_sans_lieu"]?.guichet).toBe("administratif");
    expect(ALERTE_CATALOGUE["session_sans_lieu"]?.niveau).toBe("important");
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// Trou n°4 — les bornes élargies, vues depuis l'évaluateur
// ─────────────────────────────────────────────────────────────────────────────

describe("evaluerAlertes — les alertes ne s'éteignent plus au démarrage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setupEmptyMocks();
  });

  it("🔴 convention_tripartite_manquante survit au passage en `en_cours`", async () => {
    // Le défaut : `statut: "planifiee"` seul + `resolutionAuto: true`. Au
    // démarrage, la candidate disparaît et l'alerte CRITIQUE se referme toute
    // seule — au moment exact où la subrogation OPCO devient irrécupérable.
    mp.trainingSession.findMany.mockImplementation(
      (args: { where?: { opcoSubrogation?: unknown } }) => {
        if (args?.where?.opcoSubrogation === true) {
          return Promise.resolve([{ id: "ses-800", numero: "SES-2026-800", dateDebut: ilYA(2) }]);
        }
        return Promise.resolve([]);
      },
    );
    const alertes = await evaluerAlertes();
    const a = alertes.find((x) => x.code === "convention_tripartite_manquante");
    expect(
      a,
      "Une session DÉMARRÉE en subrogation sans convention doit rester visible.",
    ).toBeDefined();
    expect(a?.niveau).toBe("critique");
    expect(a?.titre).toContain("démarrée");
    expect(a?.message).toContain("subrogation n'est plus opposable");
  });

  it("convention_tripartite_manquante garde son message d'AVANT le démarrage", async () => {
    // Témoin discriminant : sans lui, un message figé au passé passerait le
    // test précédent en mentant sur toutes les sessions à venir.
    mp.trainingSession.findMany.mockImplementation(
      (args: { where?: { opcoSubrogation?: unknown } }) => {
        if (args?.where?.opcoSubrogation === true) {
          return Promise.resolve([{ id: "ses-801", numero: "SES-2026-801", dateDebut: dans(2) }]);
        }
        return Promise.resolve([]);
      },
    );
    const alertes = await evaluerAlertes();
    const a = alertes.find((x) => x.code === "convention_tripartite_manquante");
    expect(a?.titre).not.toContain("démarrée");
    expect(a?.message).toContain("n'est pas signée");
  });

  it("🔴 formateur_non_habilite_assigne ESCALADE en critique le jour où il anime", async () => {
    mp.trainingSession.findMany.mockImplementation(
      (args: { where?: { formateurPrincipalId?: { not?: unknown } } }) => {
        if (args?.where?.formateurPrincipalId?.not === null) {
          return Promise.resolve([
            {
              id: "ses-810",
              numero: "SES-2026-810",
              titreSession: "IA et conformité",
              formationId: "for-1",
              formateurPrincipalId: "tr-1",
              dateDebut: ilYA(1),
              client: { raisonSociale: "DELIFRANCE" },
              formateurPrincipal: { prenom: "Anne", nom: "Leroy", habilitations: [] },
            },
          ]);
        }
        return Promise.resolve([]);
      },
    );
    const alertes = await evaluerAlertes();
    const a = alertes.find((x) => x.code === "formateur_non_habilite_assigne");
    expect(a, "L'alerte se fermait le jour où le formateur non habilité anime.").toBeDefined();
    expect(a?.niveau).toBe("critique");
    expect(a?.titre).toContain("animée");
  });

  it("formateur_non_habilite_assigne reste `important` AVANT le démarrage", async () => {
    // Témoin discriminant de l'escalade : sans lui, un niveau figé à `critique`
    // passerait le test précédent et ferait crier la garde tous les jours.
    mp.trainingSession.findMany.mockImplementation(
      (args: { where?: { formateurPrincipalId?: { not?: unknown } } }) => {
        if (args?.where?.formateurPrincipalId?.not === null) {
          return Promise.resolve([
            {
              id: "ses-811",
              numero: "SES-2026-811",
              titreSession: "IA et conformité",
              formationId: "for-1",
              formateurPrincipalId: "tr-1",
              dateDebut: dans(5),
              client: { raisonSociale: "DELIFRANCE" },
              formateurPrincipal: { prenom: "Anne", nom: "Leroy", habilitations: [] },
            },
          ]);
        }
        return Promise.resolve([]);
      },
    );
    const alertes = await evaluerAlertes();
    const a = alertes.find((x) => x.code === "formateur_non_habilite_assigne");
    expect(a?.niveau).toBe("important");
  });

  it("formateur_non_habilite_assigne se tait dès que l'habilitation existe", async () => {
    mp.trainingSession.findMany.mockImplementation(
      (args: { where?: { formateurPrincipalId?: { not?: unknown } } }) => {
        if (args?.where?.formateurPrincipalId?.not === null) {
          return Promise.resolve([
            {
              id: "ses-812",
              numero: "SES-2026-812",
              titreSession: "IA et conformité",
              formationId: "for-1",
              formateurPrincipalId: "tr-1",
              dateDebut: ilYA(1),
              client: null,
              formateurPrincipal: {
                prenom: "Anne",
                nom: "Leroy",
                habilitations: [{ formationId: "for-1" }],
              },
            },
          ]);
        }
        return Promise.resolve([]);
      },
    );
    const alertes = await evaluerAlertes();
    expect(alertes.find((x) => x.code === "formateur_non_habilite_assigne")).toBeUndefined();
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// Trou n°6 — emargement_partiel
// ─────────────────────────────────────────────────────────────────────────────

describe("evaluerAlertes — emargement_partiel (les quatre règles ne comptaient que le ZÉRO)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setupEmptyMocks();
  });

  function sessionAvecTraces(enrollments: Array<Record<string, unknown>>) {
    mp.trainingSession.findMany.mockImplementation(
      (args: { select?: { enrollments?: { select?: { tauxPresencePct?: unknown } } } }) => {
        if (args?.select?.enrollments?.select?.tauxPresencePct === true) {
          return Promise.resolve([
            {
              id: "ses-600",
              numero: "SES-2026-600",
              titreSession: "Prompt engineering",
              dateFin: dans(1),
              client: { raisonSociale: "TIIME" },
              enrollments,
            },
          ]);
        }
        return Promise.resolve([]);
      },
    );
  }

  const signe = (prenom: string, nom: string) => ({
    emargementSigneAt: ilYA(1),
    tauxPresencePct: null,
    trainee: { prenom, nom },
  });
  const vide = (prenom: string, nom: string) => ({
    emargementSigneAt: null,
    tauxPresencePct: null,
    trainee: { prenom, nom },
  });

  it("🔴 déclenche quand 1 inscrit sur 3 n'a aucune trace — et le NOMME", async () => {
    sessionAvecTraces([signe("Léa", "Martin"), signe("Paul", "Durand"), vide("Marc", "Petit")]);
    const alertes = await evaluerAlertes();
    const a = alertes.find((x) => x.code === "emargement_partiel");
    expect(
      a,
      "Onze signatures sur douze répondaient « non » à « pas UNE seule trace ? ».",
    ).toBeDefined();
    expect(a?.niveau).toBe("important");
    expect(a?.message).toContain("1 inscrit(s) sur 3");
    // Nommer, pas seulement compter : sur une session de douze, personne ne
    // rouvre la fiche pour savoir qui relancer.
    expect(a?.message).toContain("Marc Petit");
  });

  it("se tait quand TOUT LE MONDE porte une trace", async () => {
    sessionAvecTraces([signe("Léa", "Martin"), signe("Paul", "Durand")]);
    const alertes = await evaluerAlertes();
    expect(alertes.find((x) => x.code === "emargement_partiel")).toBeUndefined();
  });

  it("🔴 se tait quand PERSONNE n'a de trace — c'est le domaine des trois règles du zéro", async () => {
    // Sinon deux alertes pour le même fait, deux cycles de vie à tenir, et un
    // lecteur qui ne sait plus laquelle fermer.
    sessionAvecTraces([vide("Léa", "Martin"), vide("Paul", "Durand")]);
    const alertes = await evaluerAlertes();
    expect(alertes.find((x) => x.code === "emargement_partiel")).toBeUndefined();
  });

  it("compte le relevé de connexion comme une trace, pas seulement la signature", async () => {
    // `D2-3-C2` : `emargementSigneAt` n'est posé que par la grille
    // présentielle. Le lire seul accusait toute session distancielle bien menée.
    sessionAvecTraces([
      { emargementSigneAt: null, tauxPresencePct: 0, trainee: { prenom: "Léa", nom: "Martin" } },
      vide("Marc", "Petit"),
    ]);
    const alertes = await evaluerAlertes();
    const a = alertes.find((x) => x.code === "emargement_partiel");
    expect(a?.message).toContain("1 inscrit(s) sur 2");
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// Trou n°7 — RC pro d'un formateur hors sous-traitance
// ─────────────────────────────────────────────────────────────────────────────

describe("evaluerAlertes — formateur_rc_pro_* hors sous-traitance", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setupEmptyMocks();
  });

  function formateurAvecRcPro(over: Record<string, unknown>) {
    mp.trainer.findMany.mockImplementation((args: { where?: { statut?: { not?: unknown } } }) => {
      if (args?.where?.statut?.not === "sous_traitant") {
        return Promise.resolve([
          {
            id: "tr-900",
            nom: "Blanc",
            prenom: "Marie",
            statut: "salarie",
            rcProEcheanceAt: null,
            ...over,
          },
        ]);
      }
      return Promise.resolve([]);
    });
  }

  it("🔴 déclenche en CRITIQUE sur une RC pro EXPIRÉE d'un formateur salarié", async () => {
    // Elle avait été fournie et versée à la fiche ; elle est tombée. Seul
    // `statut: "sous_traitant"` était surveillé.
    formateurAvecRcPro({ rcProEcheanceAt: ilYA(2) });
    const alertes = await evaluerAlertes();
    const a = alertes.find((x) => x.code === "formateur_rc_pro_expiree");
    expect(a).toBeDefined();
    expect(a?.niveau).toBe("critique");
    expect(a?.cibleType).toBe("Trainer");
    expect(a?.message).toContain("Marie Blanc");
  });

  it("préavis à 60 jours, en `important`", async () => {
    formateurAvecRcPro({ rcProEcheanceAt: dans(30) });
    const alertes = await evaluerAlertes();
    const a = alertes.find((x) => x.code === "formateur_rc_pro_expire_j60");
    expect(a?.niveau).toBe("important");
    expect(alertes.find((x) => x.code === "formateur_rc_pro_expiree")).toBeUndefined();
  });

  it("se tait sur une attestation encore valable plusieurs mois", async () => {
    formateurAvecRcPro({ rcProEcheanceAt: dans(200) });
    const alertes = await evaluerAlertes();
    expect(alertes.find((x) => x.code === "formateur_rc_pro_expire_j60")).toBeUndefined();
    expect(alertes.find((x) => x.code === "formateur_rc_pro_expiree")).toBeUndefined();
  });

  it("🔴 ne double PAS l'alerte d'un sous-traitant (garde applicative)", async () => {
    // Les mocks ignorent le SQL. Sans la garde en mémoire, le même fait
    // produirait `sous_traitant_rc_pro_expiree` ET `formateur_rc_pro_expiree` :
    // deux cycles de vie à tenir pour une seule pièce.
    formateurAvecRcPro({ statut: "sous_traitant", rcProEcheanceAt: ilYA(2) });
    const alertes = await evaluerAlertes();
    expect(alertes.find((x) => x.code === "formateur_rc_pro_expiree")).toBeUndefined();
  });

  it("🔴 ne réclame JAMAIS une RC pro ABSENTE — aucun statut ne l'exige", async () => {
    // `requisPourStatut` est la source de vérité des pièces exigées : elle
    // n'exige la RC pro d'aucun statut. Une alerte qu'aucun geste ne ferme
    // apprend à ignorer les alertes.
    formateurAvecRcPro({ rcProEcheanceAt: null });
    const alertes = await evaluerAlertes();
    expect(alertes.filter((x) => x.code.startsWith("formateur_rc_pro_"))).toEqual([]);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// Trou n°8 — effectif_depasse
// ─────────────────────────────────────────────────────────────────────────────

describe("evaluerAlertes — effectif_depasse", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setupEmptyMocks();
  });

  function sessionAvecEffectif(prevus: number, inscrits: number) {
    mp.trainingSession.findMany.mockImplementation(
      (args: { select?: { nbParticipantsPrevus?: unknown } }) => {
        if (args?.select?.nbParticipantsPrevus === true) {
          return Promise.resolve([
            {
              id: "ses-400",
              numero: "SES-2026-400",
              titreSession: "IA pour les RH",
              dateDebut: dans(10),
              nbParticipantsPrevus: prevus,
              client: { raisonSociale: "DELIFRANCE" },
              enrollments: Array.from({ length: inscrits }, (_, i) => ({ id: `enr-${i}` })),
            },
          ]);
        }
        return Promise.resolve([]);
      },
    );
  }

  it("🔴 déclenche quand 9 inscrits occupent 8 places vendues", async () => {
    // `nbParticipantsPrevus` n'était lu que par les écrans et les devis :
    // le dépassement se découvrait dans la salle, ou sur la facture.
    sessionAvecEffectif(8, 9);
    const alertes = await evaluerAlertes();
    const a = alertes.find((x) => x.code === "effectif_depasse");
    expect(a).toBeDefined();
    expect(a?.niveau).toBe("important");
    expect(a?.message).toContain("9 inscrits actifs pour 8 prévus");
  });

  it("se tait quand l'effectif est exactement atteint", async () => {
    sessionAvecEffectif(8, 8);
    const alertes = await evaluerAlertes();
    expect(alertes.find((x) => x.code === "effectif_depasse")).toBeUndefined();
  });

  it("se tait quand aucun effectif n'est prévu — on ne dépasse pas zéro", async () => {
    // Une session à `nbParticipantsPrevus: 0` n'a pas d'engagement à trahir ;
    // alerter dessus ferait crier sur toutes les sessions mal saisies.
    sessionAvecEffectif(0, 3);
    const alertes = await evaluerAlertes();
    expect(alertes.find((x) => x.code === "effectif_depasse")).toBeUndefined();
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// Trou n°9 — session_realisee_non_facturee
// ─────────────────────────────────────────────────────────────────────────────

describe("evaluerAlertes — session_realisee_non_facturee", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setupEmptyMocks();
  });

  function sessionRealisee(
    factures: Array<{
      statut: string;
      montantHtCents?: number;
      avoirs?: Array<{ statut: string; montantHtCents: number }>;
    }>,
    montantHtCents = 250_000,
  ) {
    mp.trainingSession.findMany.mockImplementation(
      (args: { select?: { facturesFormation?: unknown } }) => {
        if (args?.select?.facturesFormation !== undefined) {
          return Promise.resolve([
            {
              id: "ses-300",
              numero: "SES-2026-300",
              titreSession: "IA et productivité",
              dateFin: ilYA(20),
              montantHtCents,
              client: { raisonSociale: "BEE EDITIONS" },
              facturesFormation: factures,
            },
          ]);
        }
        return Promise.resolve([]);
      },
    );
  }

  it("🔴 déclenche quand la prestation est livrée et qu'aucune facture n'existe", async () => {
    // Les quatre règles de recouvrement partent toutes d'une facture qui
    // EXISTE : sans ligne, rien ne vieillit dans la balance âgée.
    sessionRealisee([]);
    const alertes = await evaluerAlertes();
    const a = alertes.find((x) => x.code === "session_realisee_non_facturee");
    expect(a).toBeDefined();
    expect(a?.niveau).toBe("important");
    expect(a?.message).toContain("aucune facture n'a été émise");
  });

  it("se tait dès qu'une facture est émise", async () => {
    sessionRealisee([{ statut: "emise" }]);
    const alertes = await evaluerAlertes();
    expect(alertes.find((x) => x.code === "session_realisee_non_facturee")).toBeUndefined();
  });

  it("se tait aussi quand la facture est déjà PAYÉE", async () => {
    // « La session est-elle facturée ? » n'est pas « la facture est-elle
    // ouverte ? » — `statuts-facture.ts` le dit en toutes lettres.
    sessionRealisee([{ statut: "payee" }]);
    const alertes = await evaluerAlertes();
    expect(alertes.find((x) => x.code === "session_realisee_non_facturee")).toBeUndefined();
  });

  it("🔴 déclenche quand la seule facture est ANNULÉE", async () => {
    // C'est précisément le cas où il faut en réémettre une.
    sessionRealisee([{ statut: "annulee" }]);
    const alertes = await evaluerAlertes();
    expect(alertes.find((x) => x.code === "session_realisee_non_facturee")).toBeDefined();
  });

  it("🔴 distingue le BROUILLON de l'absence totale — le geste n'est pas le même", async () => {
    sessionRealisee([{ statut: "brouillon" }]);
    const alertes = await evaluerAlertes();
    const a = alertes.find((x) => x.code === "session_realisee_non_facturee");
    expect(a?.message).toContain("BROUILLON");
    expect(a?.message).not.toContain("aucune facture n'a été émise");
  });

  it("🔴 déclenche quand la seule facture est ENTIÈREMENT annulée par avoir — et le dit", async () => {
    // Relecture A09 de la PR 1097 : une facture couverte par un avoir total
    // garde le statut « émise ». Comptée comme émise, la session n'était plus
    // signalée par AUCUNE règle au-delà de la fenêtre de l'automate.
    sessionRealisee([
      {
        statut: "emise",
        montantHtCents: 250_000,
        avoirs: [{ statut: "emise", montantHtCents: -250_000 }],
      },
    ]);
    const alertes = await evaluerAlertes();
    const a = alertes.find((x) => x.code === "session_realisee_non_facturee");
    expect(a).toBeDefined();
    expect(a?.message).toContain("avoir");
  });

  it("un avoir PARTIEL laisse la session facturée : silence", async () => {
    sessionRealisee([
      {
        statut: "emise",
        montantHtCents: 250_000,
        avoirs: [{ statut: "emise", montantHtCents: -50_000 }],
      },
    ]);
    const alertes = await evaluerAlertes();
    expect(alertes.find((x) => x.code === "session_realisee_non_facturee")).toBeUndefined();
  });

  it("se tait sur une session à 0 € — il n'y a rien à émettre", async () => {
    // Une action interne ou offerte ; l'alerte serait insoluble.
    sessionRealisee([], 0);
    const alertes = await evaluerAlertes();
    expect(alertes.find((x) => x.code === "session_realisee_non_facturee")).toBeUndefined();
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// Trou n°10 — recalibrages
// ─────────────────────────────────────────────────────────────────────────────

describe("evaluerAlertes — les deux niveaux recalibrés", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setupEmptyMocks();
  });

  it("🔴 session_sans_formateur passe en CRITIQUE quand la session a démarré", async () => {
    // Les quatre alertes critiques du cycle formateur s'éteignent au démarrage
    // et celle-ci reprend — elle était `important` : la console DESCENDAIT d'un
    // cran au pire moment.
    mp.trainingSession.findMany.mockImplementation(
      ({ where }: { where?: { formateurPrincipalId?: unknown } }) => {
        if (where && "formateurPrincipalId" in where && where.formateurPrincipalId === null) {
          return Promise.resolve([
            {
              id: "ses-200",
              numero: "SES-2026-200",
              titreSession: "IA générative",
              dateDebut: ilYA(3),
              client: { raisonSociale: "TIIME" },
            },
          ]);
        }
        return Promise.resolve([]);
      },
    );
    const alertes = await evaluerAlertes();
    const a = alertes.find((x) => x.code === "session_sans_formateur");
    expect(a?.niveau).toBe("critique");
    expect(a?.titre).toBe("Session démarrée sans formateur principal");
  });

  it("session_sans_formateur reste `important` en garde à J-7", async () => {
    // Témoin discriminant de l'escalade : la garde AVANT le démarrage est le cas
    // fréquent, et la passer en critique ferait crier tous les jours.
    mp.trainingSession.findMany.mockImplementation(
      ({ where }: { where?: { formateurPrincipalId?: unknown } }) => {
        if (where && "formateurPrincipalId" in where && where.formateurPrincipalId === null) {
          return Promise.resolve([
            {
              id: "ses-201",
              numero: "SES-2026-201",
              titreSession: "IA générative",
              dateDebut: dans(3),
              client: { raisonSociale: "TIIME" },
            },
          ]);
        }
        return Promise.resolve([]);
      },
    );
    const alertes = await evaluerAlertes();
    expect(alertes.find((x) => x.code === "session_sans_formateur")?.niveau).toBe("important");
  });

  it("🔴 suppression_rgpd_j30 n'est plus `info` — le délai légal est DÉJÀ dépassé", async () => {
    // Art. 12.3 RGPD : un mois pour répondre. Quand la règle lève, le
    // manquement est constitué et opposable devant la CNIL. `info` le rangeait
    // à côté d'un devis expiré, dans la colonne qu'on parcourt en diagonale.
    mp.rgpdDemande.findMany.mockResolvedValue([
      { id: "rgpd-1", traineeId: "trn-1", demandeAt: ilYA(45) },
    ]);
    const alertes = await evaluerAlertes();
    const a = alertes.find((x) => x.code === "suppression_rgpd_j30");
    expect(a?.niveau).toBe("important");
    // Le catalogue et l'émission disent la MÊME chose : l'audit a relevé trois
    // codes où ils divergeaient en silence.
    expect(ALERTE_CATALOGUE["suppression_rgpd_j30"]?.niveau).toBe("important");
  });
});

describe("🔴 attestation_non_parvenue — produite N'EST PAS parvenue", () => {
  // Le défaut : la règle testait `attestationGenereeAt: null`, donc n'attrapait
  // QUE « jamais produite ». Or cette colonne est posée à la GÉNÉRATION du PDF ;
  // la notification du stagiaire vient après, en fail-soft, et son échec ne
  // laissait qu'un `console.error`. L'alerte ne pouvait pas se lever dans le
  // seul cas que son titre nommait.

  it("🔴 se lève quand la pièce EXISTE mais que le stagiaire n'a pas été prévenu", async () => {
    mp.enrollment.findMany.mockImplementation(async (args: { where?: Record<string, unknown> }) => {
      // On ne répond QUE si la règle interroge bien les deux colonnes : sans ce
      // filtre, le témoin passerait aussi sur l'ancienne requête, et il ne
      // mesurerait donc rien de ce qu'il prétend garder.
      const ou = args?.where?.["OR"] as ReadonlyArray<Record<string, unknown>> | undefined;
      if (ou === undefined) return [];
      const clefs = ou.flatMap((c) => Object.keys(c));
      if (!clefs.includes("attestationNotifieeAt")) return [];
      return [
        {
          id: "enr-produite-non-notifiee",
          attestationGenereeAt: new Date("2026-08-01T00:00:00.000Z"),
          trainee: { nom: "Blanc", prenom: "Simone" },
          session: { numero: "AXI-SESS-2026-001" },
        },
      ];
    });

    const alertes = await evaluerAlertes();
    const a = alertes.find((x) => x.code === "attestation_non_envoyee");
    expect(a).toBeDefined();
    // Le message doit envoyer PRÉVENIR, pas RÉGÉNÉRER : une régénération non
    // motivée ressort filigranée « COPIE », et la pièce existe déjà.
    expect(a!.message).toMatch(/EXISTE/);
    expect(a!.message).toMatch(/Ne la régénérez pas/);
  });

  it("dit un geste DIFFÉRENT quand la pièce n'a jamais été produite", async () => {
    // Contre-témoin : les deux branches ne doivent pas rendre le même texte,
    // sinon le code aurait deux conditions et un seul conseil — et le conseil
    // serait faux pour la moitié des cas.
    mp.enrollment.findMany.mockImplementation(async (args: { where?: Record<string, unknown> }) => {
      const ou = args?.where?.["OR"] as ReadonlyArray<Record<string, unknown>> | undefined;
      if (ou === undefined) return [];
      return [
        {
          id: "enr-jamais-produite",
          attestationGenereeAt: null,
          trainee: { nom: "Blanc", prenom: "Simone" },
          session: { numero: "AXI-SESS-2026-001" },
        },
      ];
    });

    const alertes = await evaluerAlertes();
    const a = alertes.find((x) => x.code === "attestation_non_envoyee");
    expect(a).toBeDefined();
    expect(a!.message).toMatch(/n'a pas été produite/);
    expect(a!.message).not.toMatch(/Ne la régénérez pas/);
  });

  it("🔴 ancienne ligne « aucune » (produite SANS pièce) : consigne cohérente avec les boutons", async () => {
    // 2e relecture A09 : `attestationGenereeAt` posé sans document. R06 disait
    // « EXISTE… Ne la régénérez pas » pendant que les boutons disaient
    // « régénérez si besoin ».
    mp.enrollment.findMany.mockImplementation(async (args: { where?: Record<string, unknown> }) => {
      const ou = args?.where?.["OR"] as ReadonlyArray<Record<string, unknown>> | undefined;
      if (ou === undefined) return [];
      return [
        {
          id: "enr-aucune-ancienne",
          attestationGenereeAt: new Date("2026-08-01T00:00:00.000Z"),
          attestationDocumentId: null,
          trainee: { nom: "Blanc", prenom: "Simone" },
          session: { numero: "AXI-SESS-2026-001" },
        },
      ];
    });

    const alertes = await evaluerAlertes();
    const a = alertes.find((x) => x.code === "attestation_non_envoyee");
    expect(a).toBeDefined();
    expect(a!.message).not.toMatch(/Ne la régénérez pas/);
    expect(a!.message).toMatch(/Regénérer \(forcer\)/);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// 2e relecture A09 (audit initial 2026-09-14) — ce que le cron n'émet pas se VOIT
// ─────────────────────────────────────────────────────────────────────────────

// `JOUR_MS` est déjà déclaré plus haut dans ce fichier (24 h).
const FIN_RECENTE = new Date(Date.now() - 10 * JOUR_MS);
const FIN_ANCIENNE = new Date(Date.now() - 120 * JOUR_MS);

/** Filtre des doubles : n'honore la borne basse que si la règle la pose. */
function dansBorne(where: Record<string, unknown>, ligne: Record<string, unknown>): boolean {
  const gte = (where["session"] as { dateFin?: { gte?: Date } } | undefined)?.dateFin?.gte;
  const fin = (ligne["session"] as { dateFin?: Date }).dateFin;
  return gte === undefined || fin === undefined || fin.getTime() >= gte.getTime();
}

describe("🔴 attestation_non_emise_automatiquement", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setupEmptyMocks();
    mockGetConfig.mockResolvedValue("");
  });

  const creneau = (realisees: number) => ({
    dureePrevueMinutes: 4200,
    dureeRealiseeMinutes: realisees,
    date: new Date("2026-06-01"),
    demiJournee: "journee",
  });

  const inscrit = (extra: Record<string, unknown>) => ({
    id: "enr-x",
    statut: "presente",
    tauxPresencePct: 0,
    presences: [creneau(0)],
    trainee: { nom: "Blanc", prenom: "Simone" },
    session: { numero: "AXI-SESS-2026-001", dateFin: FIN_RECENTE },
    ...extra,
  });

  function repondre(
    sortiesSansTaux: ReadonlyArray<Record<string, unknown>>,
    tauxMesures: ReadonlyArray<Record<string, unknown>>,
  ) {
    mp.enrollment.findMany.mockImplementation(async (args: { where?: Record<string, unknown> }) => {
      const w = args?.where ?? {};
      const statut = w["statut"] as { in?: string[] } | undefined;
      if (w["tauxPresencePct"] === null && statut?.in?.includes("exclu") === true) {
        return sortiesSansTaux.filter((l) => dansBorne(w, l));
      }
      // 4e relecture A09 : la règle lit TOUS les taux mesurés, et juge le « 0 h »
      // sur les créneaux — pas sur un taux enregistré à 0.
      const taux = w["tauxPresencePct"] as { not?: unknown } | null | undefined;
      if (
        typeof taux === "object" &&
        taux !== null &&
        "not" in taux &&
        taux.not === null &&
        w["attestationGenereeAt"] === null
      ) {
        return tauxMesures.filter((l) => dansBorne(w, l));
      }
      return [];
    });
  }

  it("se lève pour un exclu/abandon SANS taux mesuré, et dit honnêtement jusqu'à quand", async () => {
    repondre([inscrit({ id: "enr-sortie", statut: "abandon", tauxPresencePct: null })], []);

    const alertes = await evaluerAlertes();
    const a = alertes.find((x) => x.code === "attestation_non_emise_automatiquement");
    expect(a).toBeDefined();
    expect(a!.cibleId).toBe("enr-sortie");
    expect(a!.message).toMatch(/créneaux/);
    expect(a!.message).toMatch(/hors logiciel/);
    // 4e relecture A09 : aucun geste en base ne la solde — elle le dit.
    expect(a!.message).toMatch(/restera visible jusqu'à 90 jours après la fin de la session/);
    expect(a!.message).toMatch(/versez/i);
  });

  it("🔴 même définition que le cron : durée suivie nulle SUR LES CRÉNEAUX, pas un taux enregistré à 0", async () => {
    repondre(
      [],
      [
        inscrit({ id: "enr-0h", tauxPresencePct: 0 }),
        // Taux arrondi à 0 % mais 20 minutes réalisées sur 70 h : pas 0 h.
        inscrit({ id: "enr-20min", tauxPresencePct: 0, presences: [creneau(20)] }),
        // Taux enregistré non recalculé (40 %) mais aucune minute réalisée : 0 h.
        inscrit({ id: "enr-taux-perime", tauxPresencePct: 40, presences: [creneau(0)] }),
      ],
    );

    const alertes = await evaluerAlertes();
    const leves = alertes.filter((x) => x.code === "attestation_non_emise_automatiquement");
    expect(leves.map((a) => a.cibleId)).toEqual(["enr-0h", "enr-taux-perime"]);
    expect(leves[0]!.message).toMatch(/aucune heure/);
    expect(leves[0]!.message).toMatch(
      /restera visible jusqu'à 90 jours après la fin de la session/,
    );
  });

  it("🔴 une situation qui revient se relève d'elle-même : 0 h → > 0 → 0 h", async () => {
    const ligne = inscrit({ id: "enr-va-et-vient" });
    repondre([], [ligne]);
    const leves = async () =>
      (await evaluerAlertes()).filter((x) => x.code === "attestation_non_emise_automatiquement")
        .length;

    expect(await leves()).toBe(1);
    ligne.presences = [creneau(30)];
    expect(await leves()).toBe(0);
    ligne.presences = [creneau(0)];
    expect(await leves()).toBe(1);
  });

  it("🔴 hors borne basse (session terminée depuis plus de 90 jours) : pas levée", async () => {
    repondre(
      [
        inscrit({
          id: "enr-sortie-ancienne",
          statut: "exclu",
          tauxPresencePct: null,
          session: { numero: "AXI-SESS-2025-001", dateFin: FIN_ANCIENNE },
        }),
      ],
      [
        inscrit({
          id: "enr-0h-ancien",
          session: { numero: "AXI-SESS-2025-002", dateFin: FIN_ANCIENNE },
        }),
      ],
    );

    const alertes = await evaluerAlertes();
    expect(alertes.find((x) => x.code === "attestation_non_emise_automatiquement")).toBeUndefined();
  });

  it("témoin négatif : rien à signaler, rien de levé", async () => {
    const alertes = await evaluerAlertes();
    expect(alertes.find((x) => x.code === "attestation_non_emise_automatiquement")).toBeUndefined();
  });

  it("🔴 se referme SEULE quand la situation disparaît (pièce générée, présence mesurée)", () => {
    // 4e relecture A09 : la fermeture manuelle « avec motif » n'avait pas de
    // motif en base, et le geste console (générer la pièce) ne la fermait plus.
    expect(ALERTE_CATALOGUE["attestation_non_emise_automatiquement"]?.resolutionAuto).toBe(true);
  });
});

describe("🔴 attestation_sans_evaluation_evaluee_depuis", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setupEmptyMocks();
    mockGetConfig.mockResolvedValue("");
  });

  const emise = (id: string, extra: Record<string, unknown> = {}) => ({
    id,
    attestationGenereeAt: new Date("2026-08-01T09:00:00.000Z"),
    evaluations: [{ createdAt: new Date("2026-08-05T10:00:00.000Z") }],
    trainee: { nom: "Blanc", prenom: "Simone" },
    session: { numero: "AXI-SESS-2026-001", dateFin: FIN_RECENTE },
    annulee: false,
    ...extra,
  });

  function repondre(lignes: ReadonlyArray<Record<string, unknown>>) {
    mp.enrollment.findMany.mockImplementation(async (args: { where?: Record<string, unknown> }) => {
      const w = args?.where ?? {};
      const doc = w["attestationDocumentId"] as { not?: unknown } | undefined;
      if (doc === undefined || doc.not !== null) return [];
      const sansAnnulees =
        (w["attestationDocument"] as { annuleeAt?: unknown } | undefined)?.annuleeAt === null;
      return lignes.filter((l) => (!sansAnnulees || l["annulee"] !== true) && dansBorne(w, l));
    });
  }

  it("se lève quand l'évaluation finale a été saisie APRÈS l'attestation — pas avant", async () => {
    repondre([
      emise("enr-evaluee-apres"),
      emise("enr-evaluee-avant", { attestationGenereeAt: new Date("2026-08-10T09:00:00.000Z") }),
    ]);

    const alertes = await evaluerAlertes();
    const leves = alertes.filter((x) => x.code === "attestation_sans_evaluation_evaluee_depuis");
    expect(leves.map((a) => a.cibleId)).toEqual(["enr-evaluee-apres"]);
    expect(leves[0]!.message).toMatch(/annul/i);
    expect(leves[0]!.message).toMatch(/Regénérer \(forcer\)/);
    expect(leves[0]!.message).toMatch(/aucune réémission automatique/i);
  });

  it("🔴 pièce ANNULÉE : pas levée", async () => {
    repondre([emise("enr-annulee", { annulee: true })]);

    const alertes = await evaluerAlertes();
    expect(
      alertes.find((x) => x.code === "attestation_sans_evaluation_evaluee_depuis"),
    ).toBeUndefined();
  });

  it("🔴 hors borne basse (session terminée depuis plus de 90 jours) : pas levée", async () => {
    repondre([
      emise("enr-ancienne", { session: { numero: "AXI-SESS-2025-003", dateFin: FIN_ANCIENNE } }),
    ]);

    const alertes = await evaluerAlertes();
    expect(
      alertes.find((x) => x.code === "attestation_sans_evaluation_evaluee_depuis"),
    ).toBeUndefined();
  });

  it("témoin négatif : aucune attestation émise, rien de levé", async () => {
    const alertes = await evaluerAlertes();
    expect(
      alertes.find((x) => x.code === "attestation_sans_evaluation_evaluee_depuis"),
    ).toBeUndefined();
  });

  it("🔴 se referme SEULE après la réémission (le candidat disparaît)", () => {
    expect(ALERTE_CATALOGUE["attestation_sans_evaluation_evaluee_depuis"]?.resolutionAuto).toBe(
      true,
    );
  });
});

describe("🔴 R06 ne double pas l'alerte « non émise automatiquement »", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setupEmptyMocks();
    mockGetConfig.mockResolvedValue("");
  });

  it("🔴 un inscrit à 0 h n'a jamais AUSSI « n'a pas été produite » — ni au 91e jour", async () => {
    mp.enrollment.findMany.mockImplementation(async (args: { where?: Record<string, unknown> }) => {
      const ou = args?.where?.["OR"] as ReadonlyArray<Record<string, unknown>> | undefined;
      if (ou === undefined) return [];
      const ligne = (id: string, taux: number, dateFin: Date) => ({
        id,
        attestationGenereeAt: null,
        attestationDocumentId: null,
        tauxPresencePct: taux,
        presences: [],
        trainee: { nom: "Blanc", prenom: "Simone" },
        session: { numero: "AXI-SESS-2026-001", dateFin },
      });
      return [
        ligne("enr-0h-couvert", 0, FIN_RECENTE),
        // 4e relecture A09 : au-delà de 90 jours non plus — sinon la même
        // situation réapparaissait au 91e jour sous un autre code.
        ligne("enr-0h-ancien", 0, FIN_ANCIENNE),
        ligne("enr-actif", 50, FIN_RECENTE),
      ];
    });

    const alertes = await evaluerAlertes();
    const r06 = alertes.filter((x) => x.code === "attestation_non_envoyee").map((a) => a.cibleId);
    expect(r06).toEqual(["enr-actif"]);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// contrat_cdd_non_remis — le dernier maillon était un humain qu'on supposait
// ─────────────────────────────────────────────────────────────────────────────

describe("contrat_cdd_non_remis", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setupEmptyMocks();
    mockGetConfig.mockResolvedValue("");
  });

  /** Un salarié en CDD, embauché il y a `jours`, dont le contrat est établi. */
  function salarieCdd(jours: number, extra: Record<string, unknown> = {}) {
    return {
      id: "trn-001",
      nom: "Martin",
      prenom: "Camille",
      statut: "salarie",
      contratType: "cdd",
      dateEmbauche: new Date(Date.now() - jours * 86_400_000),
      contratRemisAt: null,
      documentsGeneres: [{ id: "doc-1" }],
      ...extra,
    };
  }

  it("🔴 lève une alerte CRITIQUE, et nomme la requalification", async () => {
    // Le niveau n'est pas d'humeur : passé le délai, c'est la NATURE du contrat
    // qui bascule. Une alerte qui dirait seulement « à faire » se rangerait
    // derrière les retards de paiement, qui eux se rattrapent en payant.
    mp.trainer.findMany.mockResolvedValue([salarieCdd(3)]);

    const alertes = await evaluerAlertes();
    const a = alertes.find((x) => x.code === "contrat_cdd_non_remis");
    expect(a).toBeDefined();
    expect(a!.niveau).toBe("critique");
    expect(a!.cibleType).toBe("Trainer");
    expect(a!.cibleId).toBe("trn-001");
    expect(a!.message).toMatch(/Camille Martin/);
    expect(a!.message).toMatch(/requalifiable/i);
    expect(a!.message).toMatch(/L\.1242-13/);
    // Le geste qui l'éteint doit être NOMMÉ : une alerte sans geste est un
    // reproche.
    expect(a!.message).toMatch(/consignez la date/i);
  });

  it("🔴 s'arme DÈS LE JOUR de l'embauche, pas à J+2", async () => {
    // Le décompte des jours ouvrables suppose les fériés, dont deux mobiles.
    // Une alerte n'a pas à prononcer un verdict après coup : elle rappelle
    // pendant qu'il est encore temps de remettre la pièce dans les délais.
    mp.trainer.findMany.mockResolvedValue([salarieCdd(0)]);
    const alertes = await evaluerAlertes();
    expect(alertes.some((x) => x.code === "contrat_cdd_non_remis")).toBe(true);
  });

  it("🔑 se tait dès que la remise est CONSIGNÉE", async () => {
    // Témoin de la résolution automatique : c'est la date qui ferme l'alerte,
    // et rien d'autre.
    mp.trainer.findMany.mockResolvedValue([
      salarieCdd(3, { contratRemisAt: new Date(Date.now() - 86_400_000) }),
    ]);
    const alertes = await evaluerAlertes();
    expect(alertes.some((x) => x.code === "contrat_cdd_non_remis")).toBe(false);
  });

  it("🔴 se tait quand AUCUN contrat n'a été établi", async () => {
    // Sans pièce produite il n'y a rien à remettre. Réclamer la remise d'un
    // document inexistant enverrait chercher une erreur là où il n'y a qu'une
    // étape non faite.
    mp.trainer.findMany.mockResolvedValue([salarieCdd(3, { documentsGeneres: [] })]);
    const alertes = await evaluerAlertes();
    expect(alertes.some((x) => x.code === "contrat_cdd_non_remis")).toBe(false);
  });

  it("⚠️ ne vise PAS un CDI : son retard ne requalifie rien", async () => {
    // Une alerte sans conséquence attachée apprend à ignorer la famille
    // entière — et c'est la vraie qu'on rate ensuite.
    mp.trainer.findMany.mockResolvedValue([salarieCdd(3, { contratType: "cdi" })]);
    const alertes = await evaluerAlertes();
    expect(alertes.some((x) => x.code === "contrat_cdd_non_remis")).toBe(false);
  });

  it("🔑 le filtre SQL nomme bien le CDD, l'absence de remise et l'embauche", async () => {
    // Avec un mock, la seule façon d'éprouver un filtre est de LIRE l'argument
    // passé : le mock rend ce qu'on lui dit quel que soit le `where`. Un
    // « simplifions la requête » emporterait ces bornes sans bruit, et la règle
    // balaierait tout le vivier à chaque passage.
    mp.trainer.findMany.mockResolvedValue([]);
    await evaluerAlertes();

    const appel = mp.trainer.findMany.mock.calls.find((c: unknown[]) => {
      const w = (c[0] as { where?: Record<string, unknown> })?.where;
      return w !== undefined && w["contratType"] === "cdd";
    });
    expect(appel, "la règle n'a pas interrogé les CDD").toBeDefined();
    const where = (appel![0] as { where: Record<string, unknown> }).where;
    expect(where["statut"]).toBe("salarie");
    expect(where["contratRemisAt"]).toBeNull();
    expect(where["actif"]).toBe(true);
  });

  it("🔴 ne lève pas pour une embauche À VENIR", async () => {
    // Un CDD signé trois semaines à l'avance n'est en retard de rien : c'est
    // l'entrée en fonction qui arme le délai, pas la date du contrat.
    mp.trainer.findMany.mockResolvedValue([salarieCdd(-20)]);
    const alertes = await evaluerAlertes();
    expect(alertes.some((x) => x.code === "contrat_cdd_non_remis")).toBe(false);
  });

  it("🔑 la règle ne LÈVE pas — sans quoi elle serait muette en production", async () => {
    mp.trainer.findMany.mockResolvedValue([salarieCdd(3)]);
    const { reglesEnEchec } = await evaluerAlertesDetaille();
    expect(reglesEnEchec).not.toContain("contrat_cdd_non_remis");
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// releve_formateur_echu — la première règle qui surveille l'argent qu'on DOIT
// ─────────────────────────────────────────────────────────────────────────────

describe("releve_formateur_echu", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setupEmptyMocks();
    mockGetConfig.mockResolvedValue("");
  });

  /** Un relevé facturé, non payé, dont l'échéance est dépassée de `retard` jours. */
  function releveEchu(retard: number, extra: Record<string, unknown> = {}) {
    const dateFacture = new Date(Date.now() - (30 + retard) * 86_400_000);
    return {
      id: "st-001",
      statut: "facture_recue",
      dateFacture,
      echeanceAt: null,
      payeAt: null,
      numeroFacture: "F-2026-014",
      periodeYear: 2026,
      periodeMonth: 7,
      totalTtcCents: 144_000,
      trainer: { nom: "Roux", prenom: "Camille" },
      ...extra,
    };
  }

  it("lève l'alerte sur un relevé échu, et la chiffre", async () => {
    mp.trainerStatement.findMany.mockResolvedValue([releveEchu(10)]);

    const alertes = await evaluerAlertes();
    const a = alertes.find((x) => x.code === "releve_formateur_echu");
    expect(a).toBeDefined();
    expect(a!.niveau).toBe("important");
    expect(a!.cibleType).toBe("TrainerStatement");
    expect(a!.cibleId).toBe("st-001");
    // Qui, combien, depuis quand : les trois choses qu'un opérateur doit lire
    // sans ouvrir la fiche.
    expect(a!.message).toMatch(/Camille Roux/);
    expect(a!.message).toMatch(/1\s?440,00/);
    expect(a!.message).toMatch(/dépassée de 10 jours/);
  });

  it("🔴 voit le retard SANS la colonne `echeanceAt` — c'est tout l'enjeu", async () => {
    // `TrainerStatement.echeanceAt` a existé, INDEXÉE, sans qu'une seule ligne
    // de code ne l'écrive. Une règle qui filtrerait en SQL sur `echeanceAt < now`
    // serait verte, muette et vide pour toujours : aucune comparaison SQL n'est
    // vraie pour NULL. Ce test EST le contre-témoin de ce défaut.
    mp.trainerStatement.findMany.mockResolvedValue([releveEchu(3, { echeanceAt: null })]);

    const alertes = await evaluerAlertes();
    expect(alertes.some((x) => x.code === "releve_formateur_echu")).toBe(true);

    // Et la règle n'a pas demandé à SQL de filtrer sur l'échéance : le `where`
    // ne porte que le statut et l'absence de paiement.
    const where = mp.trainerStatement.findMany.mock.calls[0]?.[0]?.where as Record<string, unknown>;
    expect(where).toBeDefined();
    expect(
      Object.keys(where),
      "la règle filtre sur echeanceAt en SQL : elle redeviendrait muette sur tout le stock",
    ).not.toContain("echeanceAt");
  });

  it("se tait avant l'échéance", async () => {
    mp.trainerStatement.findMany.mockResolvedValue([releveEchu(-5)]);
    const alertes = await evaluerAlertes();
    expect(alertes.some((x) => x.code === "releve_formateur_echu")).toBe(false);
  });

  it("🔴 se tait sur un relevé VALIDÉ mais jamais facturé", async () => {
    // Sans facture, pas d'échéance. Lui en inventer une lui donnerait une
    // ancienneté de dette devinée — et l'alerte serait insoluble tant que le
    // formateur n'a pas facturé. Ce trou-là est celui de l'autofacturation.
    mp.trainerStatement.findMany.mockResolvedValue([
      releveEchu(90, { statut: "valide", dateFacture: null, numeroFacture: null }),
    ]);
    const alertes = await evaluerAlertes();
    expect(alertes.some((x) => x.code === "releve_formateur_echu")).toBe(false);
  });

  it("se tait sur un relevé payé, même payé en retard", async () => {
    mp.trainerStatement.findMany.mockResolvedValue([
      releveEchu(40, { statut: "paye", payeAt: new Date() }),
    ]);
    const alertes = await evaluerAlertes();
    expect(alertes.some((x) => x.code === "releve_formateur_echu")).toBe(false);
  });

  it("🔑 la règle n'est pas en échec silencieux", async () => {
    // Le fail-soft PAR RÈGLE avale les exceptions : une règle cassée ne rougit
    // nulle part ailleurs. Six mocks manquants ont déjà rendu six règles inertes
    // dans ce fichier, tests verts compris.
    mp.trainerStatement.findMany.mockResolvedValue([releveEchu(2)]);
    const { reglesEnEchec } = await evaluerAlertesDetaille();
    expect(reglesEnEchec).not.toContain("releve_formateur_echu");
  });

  it("🔴 V2-A-6 — virement SUSPENDU faute d'attestation URSSAF : aucune pénalité annoncée, on attend l'attestation", async () => {
    const mission = { trainerId: "t-1", origine: "passage_mission" };
    mp.trainerStatement.findMany.mockResolvedValue([releveEchu(10, mission)]);
    mockEnAttenteAttestation.mockResolvedValueOnce(new Set(["st-001"]));
    const alertes = await evaluerAlertes();
    const a = alertes.find((x) => x.code === "releve_formateur_echu");
    expect(a).toBeDefined();
    expect(a!.message).not.toMatch(/pénalités/);
    expect(a!.message).not.toMatch(/Payez/);
    expect(a!.message).toMatch(/attestation URSSAF/);
    expect(a!.message).toMatch(/suspendu/);
    expect(mockEnAttenteAttestation).toHaveBeenCalledWith(expect.anything(), "t-1");
  });

  it("🔑 V2-A-6 contre-témoin : relevé de mission NON suspendu, les pénalités sont annoncées", async () => {
    const mission = { trainerId: "t-1", origine: "passage_mission" };
    mp.trainerStatement.findMany.mockResolvedValue([releveEchu(10, mission)]);
    const alertes = await evaluerAlertes();
    const a = alertes.find((x) => x.code === "releve_formateur_echu");
    expect(a!.message).toMatch(/pénalités/);
  });
});

describe("honoraires_organisme_a_traiter (V2-A-2)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setupEmptyMocks();
    mockGetConfig.mockResolvedValue("");
  });

  function intervenant(
    id: string,
    organisme: string,
    sessions: string[],
    jours: string[] = ["2040-02-03"],
    extra: {
      revendicationsPaiement?: Array<{ sessionId: string }>;
      missionsFormateur?: Array<{
        sessionId: string;
        tarifHtCents: number | null;
        regimeTvaFige: string | null;
      }>;
    } = {},
  ) {
    return {
      id,
      organismeSousTraitant: { nom: organisme },
      emargementContresignatures: sessions.map((s) => ({
        sessionId: s,
        session: {
          numero: `AXI-${s}`,
          dateDebut: new Date(`${jours[0]}T08:00:00Z`),
          jours: jours.map((j) => ({ date: new Date(`${j}T00:00:00Z`) })),
        },
      })),
      revendicationsPaiement: extra.revendicationsPaiement ?? [],
      missionsFormateur: extra.missionsFormateur ?? [],
    };
  }

  function lesIntervenants(...liste: ReturnType<typeof intervenant>[]) {
    mp.trainer.findMany.mockImplementation(async (a: { where?: Record<string, unknown> }) =>
      a?.where && "organismeSousTraitantId" in a.where ? liste : [],
    );
  }

  it("TÉMOIN — session à cheval (20/12/2039 → 15/01/2040), bascule au 01/01/2040 : AUCUNE alerte (le relevé mensuel la paie)", async () => {
    mockBascule.mockResolvedValue("2040-01-01");
    lesIntervenants(
      intervenant("i1", "Organisme Banc", ["s1", "s1"], ["2039-12-20", "2040-01-15"]),
    );
    const alertes = (await evaluerAlertes()).filter(
      (x) => x.code === "honoraires_organisme_a_traiter",
    );
    expect(alertes).toHaveLength(0);
  });

  it("session commencée avant la bascule mais revendiquée par mission : l'alerte reste", async () => {
    mockBascule.mockResolvedValue("2040-01-01");
    lesIntervenants(
      intervenant("i1", "Organisme Banc", ["s1"], ["2039-12-20", "2040-01-15"], {
        revendicationsPaiement: [{ sessionId: "s1" }],
      }),
    );
    const alertes = (await evaluerAlertes()).filter(
      (x) => x.code === "honoraires_organisme_a_traiter",
    );
    expect(alertes).toHaveLength(1);
  });

  it("session à cheval avec une mission à prix figé : le passage la prend, l'alerte reste", async () => {
    mockBascule.mockResolvedValue("2040-01-01");
    lesIntervenants(
      intervenant("i1", "Organisme Banc", ["s1"], ["2039-12-20", "2040-01-15"], {
        missionsFormateur: [
          { sessionId: "s1", tarifHtCents: 70000, regimeTvaFige: "assujetti_20" },
        ],
      }),
    );
    const alertes = (await evaluerAlertes()).filter(
      (x) => x.code === "honoraires_organisme_a_traiter",
    );
    expect(alertes).toHaveLength(1);
  });

  it("deux intervenants du même organisme sur une session : UNE alerte, à traiter à la main", async () => {
    mockBascule.mockResolvedValue("2040-01-01");
    mp.trainer.findMany.mockImplementation(async (a: { where?: Record<string, unknown> }) =>
      a?.where && "organismeSousTraitantId" in a.where
        ? [
            intervenant("i1", "Organisme Banc", ["s1", "s1"]),
            intervenant("i2", "Organisme Banc", ["s1", "s1"]),
          ]
        : [],
    );
    const alertes = (await evaluerAlertes()).filter(
      (x) => x.code === "honoraires_organisme_a_traiter",
    );
    expect(alertes).toHaveLength(1);
    expect(alertes[0]!.cibleType).toBe("TrainingSession");
    expect(alertes[0]!.cibleId).toBe("s1");
    expect(alertes[0]!.message).toMatch(/4 demi-journée/);
    expect(alertes[0]!.message).toMatch(/Organisme Banc/);
    expect(alertes[0]!.message).toMatch(/à la main/);
    expect(alertes[0]!.message).toMatch(/aucun virement ne part automatiquement/);
  });

  it("sans date de bascule (paiement par mission éteint) : rien n'est lu", async () => {
    mockBascule.mockResolvedValue(null);
    const { candidates, reglesEnEchec } = await evaluerAlertesDetaille();
    expect(candidates.some((x) => x.code === "honoraires_organisme_a_traiter")).toBe(false);
    expect(reglesEnEchec).not.toContain("honoraires_organisme_a_traiter");
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// Cliquet — la dette de règles INERTES ne grossit pas, et ne se périme pas
// ─────────────────────────────────────────────────────────────────────────────

/**
 * 🔴 CE FICHIER A EU L'AIR DE COUVRIR L'ÉVALUATEUR SANS LE FAIRE, ET C'EST
 * MAINTENANT REFERMÉ.
 *
 * Le prisma mocké est déclaré DEUX FOIS — la fabrique passée à `vi.mock`, et le
 * cast `mp` écrit à la main. Trois modèles manquaient aux deux
 * (`sessionFormateur`, `missionFormateur`, `sessionFormateurRetire`), si bien
 * que SIX règles LEVAIENT à chaque passage. `evaluerAlertes` attrape en
 * fail-soft PAR RÈGLE, passe à la suivante, et la suite restait verte pendant
 * que stderr répétait « erreur règle … ». Ces six règles n'étaient pas
 * mesurées : elles étaient ABSOUTES.
 *
 * Le 2026-09-09, un CLIQUET a figé la dette à six pour l'empêcher de grossir.
 * Le 2026-09-10, les trois modèles sont ajoutés et la dette tombe à ZÉRO — sans
 * qu'aucun des 178 autres tests ne bouge : faire s'exécuter six règles qui ne
 * s'exécutaient pas n'a rien cassé, ce qui était le risque redouté.
 *
 * ⚠️ LE CLIQUET RESTE, ET IL GARDE MAINTENANT LE ZÉRO. Une règle ajoutée demain
 * sans son modèle rougit ici, et non plus « dans six mois quand quelqu'un lira
 * stderr ». C'est la seule forme de garde qui vaille pour ce défaut : il ne se
 * voit nulle part ailleurs.
 */
describe("aucune règle ne doit être INERTE", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setupEmptyMocks();
    mockGetConfig.mockResolvedValue("");
  });

  it("🔴 AUCUNE règle ne lève sur un balayage à vide", async () => {
    const { reglesEnEchec } = await evaluerAlertesDetaille();
    expect(
      [...reglesEnEchec].sort(),
      "Une règle LÈVE au lieu de s'exécuter. Le fail-soft PAR RÈGLE avale " +
        "l'exception : elle ne sera mesurée par RIEN, ici comme en production, et " +
        "la suite restera verte. La cause est presque toujours un modèle Prisma " +
        "absent — il doit être ajouté à la fabrique `vi.mock` ET au cast `mp`, les " +
        "deux étant tenus séparément.",
    ).toEqual([]);
  });

  /**
   * 🔑 LE CONTRE-TÉMOIN, ET IL EST INDISPENSABLE.
   *
   * Le test ci-dessus compare deux listes vides. Si `evaluerAlertesDetaille`
   * cessait de remplir `reglesEnEchec` — champ renommé, fail-soft retiré,
   * boucle qui ne tourne plus — il resterait VERT en ne mesurant plus rien.
   * C'est le motif « un témoin qui ne regarde rien rend le même vert qu'un
   * témoin satisfait », payé plusieurs fois dans ce dépôt.
   *
   * On casse donc délibérément UN modèle, et on exige que la règle qui le lit
   * apparaisse. Le témoin prouve alors qu'il SAIT voir un échec — ce qu'aucune
   * assertion sur une liste vide ne peut établir.
   */
  it("🔑 CONTRE-TÉMOIN : un modèle cassé fait bien apparaître sa règle", async () => {
    mp.missionFormateur.findMany.mockRejectedValue(new Error("modèle cassé (test)"));
    const { reglesEnEchec } = await evaluerAlertesDetaille();
    expect(
      reglesEnEchec.length,
      "le mécanisme de détection ne voit plus rien : le test ci-dessus ne mesure plus",
    ).toBeGreaterThan(0);
    expect(reglesEnEchec).toContain("formateur_mission_refusee");
  });

  it("les six règles autrefois inertes s'exécutent VRAIMENT", async () => {
    // Témoin positif nominatif : `reglesEnEchec` vide pourrait aussi vouloir
    // dire que ces règles ont disparu du tableau `REGLES`. On vérifie donc
    // qu'elles y sont ET qu'elles passent.
    const { reglesEnEchec } = await evaluerAlertesDetaille();
    for (const nom of [
      "formateur_desactive_encore_affecte",
      "stagiaires_non_prevenus_changement_formateur",
      "formateur_mission_refusee",
      "formateur_mission_sans_reponse",
      "formateur_mission_sans_reponse_delai",
      "formateur_mission_expiree",
    ]) {
      expect(reglesEnEchec, `« ${nom} » lève encore`).not.toContain(nom);
    }
    expect(mp.missionFormateur.findMany).toHaveBeenCalled();
    expect(mp.sessionFormateur.findMany).toHaveBeenCalled();
    expect(mp.sessionFormateurRetire.findMany).toHaveBeenCalled();
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// autofacture_non_transmise — la pièce que personne n'a reçue
// ─────────────────────────────────────────────────────────────────────────────

describe("autofacture_non_transmise", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setupEmptyMocks();
    mockGetConfig.mockResolvedValue("");
  });

  function piece(over: Record<string, unknown> = {}) {
    return {
      id: "st-af-1",
      numeroFacture: "AXI-AUTOF-2026-001",
      autofactureAt: new Date("2026-09-08T10:00:00.000Z"),
      totalTtcCents: 144_000,
      periodeYear: 2026,
      periodeMonth: 8,
      trainer: { nom: "Roux", prenom: "Camille", email: "camille@example.test" },
      ...over,
    };
  }

  it("🔴 lève en CRITIQUE, et dit pourquoi ça ne se rattrape pas", async () => {
    mp.trainerStatement.findMany.mockResolvedValue([piece()]);
    const alertes = await evaluerAlertes();
    const a = alertes.find((x) => x.code === "autofacture_non_transmise");
    expect(a).toBeDefined();
    // `critique` et non `important` : un retard de paiement se rattrape en
    // payant ; une pièce non transmise met en défaut la RÉGULARITÉ du document.
    expect(a!.niveau).toBe("critique");
    expect(a!.cibleType).toBe("TrainerStatement");
    expect(a!.message).toMatch(/Camille Roux/);
    expect(a!.message).toMatch(/contestation/i);
  });

  it("🔑 le geste DIFFÈRE quand le formateur n'a pas d'e-mail", async () => {
    // Contre-témoin : les deux branches ne doivent pas rendre le même conseil,
    // sinon le code aurait deux conditions et un seul remède — et le remède
    // serait faux pour la moitié des cas. « Reprenez l'envoi » ne mène nulle
    // part quand il n'y a pas d'adresse.
    mp.trainerStatement.findMany.mockResolvedValue([
      piece({ trainer: { nom: "Roux", prenom: "Camille", email: null } }),
    ]);
    const alertes = await evaluerAlertes();
    const a = alertes.find((x) => x.code === "autofacture_non_transmise");
    expect(a!.message).toMatch(/adresse e-mail/i);
    expect(a!.message).not.toMatch(/Reprenez l'envoi depuis la fiche/);
  });

  it("🔑 CONTRE-TÉMOIN : une pièce TRANSMISE ne lève rien", async () => {
    // Sans lui, la règle pourrait alerter sur toute autofacture — on mesurerait
    // « il existe une autofacture » au lieu de « elle n'est pas partie ».
    // Le filtre SQL le fait ; ce test le rend vérifiable.
    const where = { autofactureTransmiseAt: null };
    mp.trainerStatement.findMany.mockImplementation(
      async (args: { where?: Record<string, unknown> }) =>
        args?.where !== undefined && "autofactureTransmiseAt" in args.where ? [] : [piece()],
    );
    const alertes = await evaluerAlertes();
    expect(alertes.some((x) => x.code === "autofacture_non_transmise")).toBe(false);
    expect(Object.keys(where)).toContain("autofactureTransmiseAt");
  });

  it("🔑 la règle n'est pas en échec silencieux", async () => {
    mp.trainerStatement.findMany.mockResolvedValue([piece()]);
    const { reglesEnEchec } = await evaluerAlertesDetaille();
    expect(reglesEnEchec).not.toContain("autofacture_non_transmise");
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// autofacture_a_emettre — la trace que l'automatique a supprimée
// ─────────────────────────────────────────────────────────────────────────────

describe("autofacture_a_emettre", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setupEmptyMocks();
    mockGetConfig.mockResolvedValue("");
  });

  function valide(trainerOver: Record<string, unknown> = {}) {
    return {
      id: "st-ae-1",
      statut: "valide",
      tvaRegime: "assujetti_20",
      totalTtcCents: 144_000,
      numeroFacture: null,
      autofactureAt: null,
      periodeYear: 2026,
      periodeMonth: 8,
      trainer: {
        nom: "Roux",
        prenom: "Camille",
        siret: "93812345600017",
        numeroTvaIntracom: "FR55938123456",
        adresseProfessionnelle: "12 rue des Alpes, 38000 Grenoble",
        mandatAutofacturationSigneAt: new Date("2026-08-01T00:00:00.000Z"),
        mandatAutofacturationRevoqueAt: null,
        ...trainerOver,
      },
    };
  }

  it("🔴 alerte quand une donnée manque, et NOMME le geste", async () => {
    mp.trainerStatement.findMany.mockResolvedValue([valide({ siret: null })]);
    const alertes = await evaluerAlertes();
    const a = alertes.find((x) => x.code === "autofacture_a_emettre");
    expect(a).toBeDefined();
    expect(a!.niveau).toBe("important");
    expect(a!.message).toMatch(/SIRET/i);
    expect(a!.message).toMatch(/Camille Roux/);
  });

  it("🔴 rend TOUS les manques à la fois, pas le premier", async () => {
    // Corriger le SIRET, attendre le balayage du lendemain et découvrir alors
    // le numéro de TVA coûte une semaine pour quatre obstacles qu'on pouvait
    // lever en une fois.
    mp.trainerStatement.findMany.mockResolvedValue([
      valide({ siret: null, numeroTvaIntracom: null, adresseProfessionnelle: null }),
    ]);
    const alertes = await evaluerAlertes();
    const a = alertes.find((x) => x.code === "autofacture_a_emettre");
    expect(a!.message).toMatch(/SIRET/i);
    expect(a!.message).toMatch(/TVA/i);
    expect(a!.message).toMatch(/adresse/i);
    expect(a!.message).toMatch(/3 choses/);
  });

  it("🔑 se tait quand tout est en ordre", async () => {
    // Contre-témoin : sans lui, la règle pourrait alerter sur TOUT relevé
    // validé — on mesurerait « il existe un relevé » au lieu de « il lui
    // manque quelque chose ».
    mp.trainerStatement.findMany.mockResolvedValue([valide()]);
    const alertes = await evaluerAlertes();
    expect(alertes.some((x) => x.code === "autofacture_a_emettre")).toBe(false);
  });

  it("🔴 n'interroge QUE les indépendants", async () => {
    // Un salarié n'est pas payé sur facture : lui réclamer un SIRET chaque
    // jour produirait une alerte qu'aucun geste ne peut fermer.
    await evaluerAlertes();
    const where = mp.trainerStatement.findMany.mock.calls
      .map((c: unknown[]) => (c[0] as { where?: Record<string, unknown> })?.where)
      .find((w) => w !== undefined && "autofactureAt" in w && w["statut"] === "valide");
    expect(where).toBeDefined();
    expect((where as Record<string, unknown>)["trainer"]).toEqual({ statut: "sous_traitant" });
  });

  it("🔴 n'interroge pas les AVOIRS (fausse alerte : un avoir n'a pas d'autofacture)", async () => {
    // Même filtre que le rattrapage horaire (`autofacture-rattrapage.ts`).
    await evaluerAlertes();
    const where = mp.trainerStatement.findMany.mock.calls
      .map((c: unknown[]) => (c[0] as { where?: Record<string, unknown> })?.where)
      .find((w) => w !== undefined && "autofactureAt" in w && w["statut"] === "valide");
    expect((where as Record<string, unknown>)["avoirDeId"]).toBeNull();
  });

  it("🔑 la règle n'est pas en échec silencieux", async () => {
    mp.trainerStatement.findMany.mockResolvedValue([valide({ siret: null })]);
    const { reglesEnEchec } = await evaluerAlertesDetaille();
    expect(reglesEnEchec).not.toContain("autofacture_a_emettre");
  });

  // ── 2026-09-15 — l'échec RÉPÉTÉ du rattrapage horaire ──────────────────────
  //
  // Une fiche complète dont la facture ne sort pas n'était vue par rien : la
  // branche « manques » se tait, et le cron comptait « refusée » en silence.

  /** Le journal d'échec du cron, et rien d'autre (les autres règles lisent [] ). */
  function journalEchecs(lignes: Array<{ ilYaMin: number; code?: string; motif?: string }>) {
    mp.activityLog.findMany.mockImplementation(async (a: { where?: { action?: unknown } }) =>
      a?.where?.action === "qualiopi.autofacture.rattrapage.echec"
        ? lignes.map((l) => ({
            targetId: "st-ae-1",
            createdAt: new Date(Date.now() - l.ilYaMin * 60_000),
            changes: { code: l.code ?? "technique", motif: l.motif ?? "" },
          }))
        : [],
    );
  }

  it("🔴 alerte quand le rattrapage d'une fiche COMPLÈTE échoue à répétition", async () => {
    mp.trainerStatement.findMany.mockResolvedValue([valide()]);
    journalEchecs([
      { ilYaMin: 10, motif: "Erreur lors de la production du PDF de la facture." },
      { ilYaMin: 70, motif: "Erreur lors de la production du PDF de la facture." },
    ]);
    const alertes = await evaluerAlertes();
    const a = alertes.find((x) => x.code === "autofacture_a_emettre");
    expect(a, "l'échec répété du cron n'est porté par aucune alerte").toBeDefined();
    expect(a!.cibleId).toBe("st-ae-1");
    expect(a!.message).toMatch(/2 fois/);
    expect(a!.message).toMatch(/PDF/);
    expect(a!.message).toMatch(/panne/);
  });

  it("🔑 un SEUL échec ne suffit pas — un passage raté n'est pas une panne", async () => {
    mp.trainerStatement.findMany.mockResolvedValue([valide()]);
    journalEchecs([{ ilYaMin: 10 }]);
    const alertes = await evaluerAlertes();
    expect(alertes.some((x) => x.code === "autofacture_a_emettre")).toBe(false);
  });

  it("🔴 un relevé qui a échoué PUIS perdu une donnée de fiche nomme le manque, pas « fiche complète »", async () => {
    // La trace d'échec vit 24 h ; la fiche d'aujourd'hui prime sur l'échec d'hier.
    mp.trainerStatement.findMany.mockResolvedValue([valide({ siret: null })]);
    journalEchecs([{ ilYaMin: 10 }, { ilYaMin: 70 }]);
    const a = (await evaluerAlertes()).find((x) => x.code === "autofacture_a_emettre");
    expect(a!.message).toMatch(/SIRET/i);
    expect(a!.message).not.toMatch(/fiche est complète/);
  });

  it("🔑 le mandat seul absent n'efface pas l'échec répété — il peut venir du contrat signé", async () => {
    mp.trainerStatement.findMany.mockResolvedValue([
      valide({ mandatAutofacturationSigneAt: null }),
    ]);
    journalEchecs([{ ilYaMin: 10 }, { ilYaMin: 70 }]);
    const a = (await evaluerAlertes()).find((x) => x.code === "autofacture_a_emettre");
    expect(a!.message).toMatch(/a échoué 2 fois/);
  });

  it("une anomalie du relevé prescrit de CORRIGER le relevé, pas de signaler une panne", async () => {
    mp.trainerStatement.findMany.mockResolvedValue([valide()]);
    journalEchecs([
      { ilYaMin: 5, code: "sans_lignes", motif: "Aucune ligne d'honoraires rattachée." },
      { ilYaMin: 65, code: "sans_lignes", motif: "Aucune ligne d'honoraires rattachée." },
    ]);
    const a = (await evaluerAlertes()).find((x) => x.code === "autofacture_a_emettre");
    expect(a!.message).toMatch(/Corrigez le relevé/);
    expect(a!.message).not.toMatch(/panne/);
  });

  it("le journal est lu par l'ACTION du cron, bornée à la fenêtre et aux relevés candidats", async () => {
    mp.trainerStatement.findMany.mockResolvedValue([valide()]);
    await evaluerAlertes();
    const where = mp.activityLog.findMany.mock.calls
      .map((c: unknown[]) => (c[0] as { where?: Record<string, unknown> })?.where)
      .find((w) => w?.["action"] === "qualiopi.autofacture.rattrapage.echec");
    expect(where).toBeDefined();
    expect(where!["targetId"]).toEqual({ in: ["st-ae-1"] });
    expect((where!["createdAt"] as { gte: Date }).gte).toBeInstanceOf(Date);
  });
});

/**
 * 🔴 LE CLIQUET STATIQUE — celui qui aurait attrape `supportFormation`.
 *
 * Le temoin « aucune regle ne doit etre INERTE » ci-dessus EXECUTE le moteur sur
 * un balayage a vide. C'est puissant, et c'est aveugle sur un point precis :
 * une lecture Prisma faite a l'INTERIEUR d'une boucle n'est jamais atteinte
 * quand la requete qui alimente la boucle rend []. `kit_sorties_non_pretes` lit
 * `supportFormation.count` par session ; sans session, l'appel n'a pas lieu, le
 * modele manquant ne leve pas, et le cliquet rend VERT sur une regle inerte.
 *
 * Mesure du 2026-09-13 : l'evaluateur lisait 22 modeles, la fabrique en
 * declarait 21. Le quatrieme episode de la meme famille en six semaines.
 *
 * 🔑 Ce temoin-ci ne lance rien. Il LIT les deux fichiers et compare deux
 * ensembles de noms. Un modele lu par l'evaluateur et absent de la fabrique le
 * fait rougir, qu'il soit atteint par un balayage a vide ou non.
 *
 * Il porte aussi un PLANCHER : sous 15 modeles extraits, c'est le motif
 * d'extraction qui a cesse de reconnaitre le code, pas la dette qui a fondu.
 * Sans ce plancher, reecrire les appels sous une autre forme rendrait le
 * temoin vert en ne mesurant plus rien — le defaut que ce depot nomme
 * « un zero qui ressemble a rien a signaler ».
 */
describe("la fabrique de mocks couvre TOUS les modeles lus par l'evaluateur", () => {
  const racine = process.cwd();
  const srcEvaluateur = readFileSync(
    join(racine, "src/server/qualiopi/alertes/evaluateur.ts"),
    "utf8",
  );
  const srcSpec = readFileSync(
    join(racine, "src/server/qualiopi/alertes/evaluateur.spec.ts"),
    "utf8",
  );

  /** Les modeles que l'evaluateur interroge reellement. */
  const lus = new Set(
    [...srcEvaluateur.matchAll(/prisma\.([a-zA-Z][a-zA-Z0-9]*)/g)].map((m) => m[1] as string),
  );

  /** Les modeles declares dans la fabrique `vi.mock("@/lib/prisma")`. */
  const debut = srcSpec.indexOf('vi.mock("@/lib/prisma"');
  const fin = srcSpec.indexOf("}));", debut);
  const declares = new Set(
    [...srcSpec.slice(debut, fin).matchAll(/^\s{4}([a-zA-Z][a-zA-Z0-9]*):/gm)].map(
      (m) => m[1] as string,
    ),
  );

  it("🔑 le motif d'extraction reconnait encore le code (plancher)", () => {
    // TEMOIN POSITIF. Sans lui, un `prisma` renomme ou des appels reecrits
    // videraient `lus`, et la comparaison ci-dessous serait vide contre vide.
    expect(
      lus.size,
      "Moins de 15 modeles extraits de l'evaluateur : le motif ne reconnait plus " +
        "les appels Prisma. Ce n'est pas la dette qui a fondu, c'est la mesure qui " +
        "s'est eteinte. Corriger le motif, ne pas baisser le plancher.",
    ).toBeGreaterThan(15);
    expect(declares.size).toBeGreaterThan(15);
  });

  it("🔴 aucun modele lu par l'evaluateur n'est absent de la fabrique", () => {
    const manquants = [...lus].filter((m) => !declares.has(m)).sort();
    expect(
      manquants,
      "Ce(s) modele(s) Prisma sont lus par l'evaluateur mais absents du " +
        "`vi.mock`. La regle qui les lit LEVERA, le fail-soft PAR REGLE avalera " +
        "l'exception, et elle sera INERTE partout — tests verts compris. " +
        "Les ajouter aux TROIS endroits tenus a la main : la fabrique " +
        "`vi.mock`, le cast `mp`, et `setupEmptyMocks()`.",
    ).toEqual([]);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// Factures éteintes ou soldées par avoir : sans échéance et relance sans effet
// ─────────────────────────────────────────────────────────────────────────────

describe("evaluerAlertes — factures éteintes par avoir : ni relance, ni échéance", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setupEmptyMocks();
  });

  const montants = (ht: number) => ({
    montantHtCents: ht,
    montantTvaCents: ht / 5,
    montantTtcCents: ht + ht / 5,
  });
  const cas = [
    { nom: "éteinte par un avoir total", avoirs: [montants(-100_000)], paye: 0, alerte: false },
    {
      nom: "HT annulé, 1 centime de TTC laissé par l'arrondi",
      avoirs: [{ montantHtCents: -100_000, montantTvaCents: -19_999, montantTtcCents: -119_999 }],
      paye: 0,
      alerte: false,
    },
    {
      nom: "reste nul (avoir partiel + encaissement)",
      avoirs: [montants(-50_000)],
      paye: 60_000,
      alerte: false,
    },
    {
      nom: "partiellement créditée, reste positif",
      avoirs: [montants(-50_000)],
      paye: 0,
      alerte: true,
    },
    { nom: "geste commercial sans avoir", avoirs: [], paye: 0, alerte: true },
  ];
  const facture = (c: (typeof cas)[number]) => ({
    id: "fac-av",
    numero: "AXI-FACT-2026-090",
    statut: "emise",
    emiseAt: null,
    echeanceAt: null,
    ...montants(100_000),
    avoirs: c.avoirs,
    // Encaissement antérieur à la relance : il ne compte pas comme une réponse.
    payments: c.paye > 0 ? [{ amountCents: c.paye, paidAt: new Date("2020-01-01") }] : [],
  });

  it.each(cas)("sans échéance — $nom", async (c) => {
    mp.factureFormation.findMany.mockResolvedValue([facture(c)]);
    const alertes = await evaluerAlertes();
    expect(alertes.some((a) => a.code === "facture_sans_echeance")).toBe(c.alerte);
  });

  it.each(cas)("relance sans effet — $nom", async (c) => {
    mp.relanceProposee.findMany.mockResolvedValue([
      {
        palier: "j30",
        traiteeAt: new Date(Date.now() - 20 * 24 * 60 * 60 * 1000),
        factureFormationId: "fac-av",
        factureFormation: facture(c),
      },
    ]);
    const alertes = await evaluerAlertes();
    expect(alertes.some((a) => a.code === "relance_sans_effet")).toBe(c.alerte);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// Sessions d'essai : aucune alerte, et aucune session réelle masquée
// ─────────────────────────────────────────────────────────────────────────────

describe("🔴 un essai ne lève aucune alerte, une session réelle les lève toutes", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setupEmptyMocks();
  });

  const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
  const REELLE = uuid(1);
  const ESSAI = uuid(2);
  const CODE_SESSION = "session_sans_dispositif_emargement";

  type Lecture = { where?: { id?: { in?: string[] }; statut?: unknown } };
  /** Une lecture par identifiants est celle des drapeaux ; toute autre est celle d'une règle. */
  const estLectureDrapeaux = (a: Lecture) => Array.isArray(a?.where?.id?.in);

  const session = (id: string) => ({
    id,
    numero: `AXI-SESS-${id.slice(-3)}`,
    titreSession: "Session",
    dateDebut: new Date("2026-08-16T07:00:00Z"),
    client: { raisonSociale: "Client" },
    _count: { enrollments: 1, jours: 0 },
  });

  function poserSessions(ids: string[], drapeaux: (ids: string[]) => Promise<unknown[]>) {
    mp.trainingSession.findMany.mockImplementation((a: Lecture) =>
      estLectureDrapeaux(a) ? drapeaux(a.where!.id!.in!) : Promise.resolve(ids.map(session)),
    );
  }

  const cibles = (alertes: { code: string; cibleId?: string }[], code: string) =>
    alertes.filter((a) => a.code === code).map((a) => a.cibleId);

  it("cible TrainingSession : la réelle sort, l'essai non", async () => {
    poserSessions([ESSAI, REELLE], async (ids) =>
      ids.map((id) => ({ id, estTestInterne: id === ESSAI })),
    );
    expect(cibles(await evaluerAlertes(), CODE_SESSION)).toEqual([REELLE]);
  });

  it("cible Enrollment : drapeau sur l'inscription seule, puis sur la session seule", async () => {
    const lignes = [
      { id: uuid(10), estTestInterne: false, session: { estTestInterne: false } },
      { id: uuid(11), estTestInterne: true, session: { estTestInterne: false } },
      { id: uuid(12), estTestInterne: false, session: { estTestInterne: true } },
    ];
    mp.enrollment.findMany.mockImplementation((a: Lecture) =>
      Promise.resolve(
        estLectureDrapeaux(a)
          ? lignes
          : lignes.map((l) => ({
              id: l.id,
              trainee: { nom: "N", prenom: "P" },
              session: { id: REELLE, numero: "AXI-SESS-2026-001" },
            })),
      ),
    );
    expect(cibles(await evaluerAlertes(), "evaluation_acquis_manquante")).toEqual([uuid(10)]);
  });

  it("🔴 le filtre passe AVANT le plafond : 200 essais ne masquent pas la réelle", async () => {
    const essais = Array.from({ length: PLAFOND_CANDIDATES_PAR_REGLE }, (_, i) => uuid(100 + i));
    poserSessions([...essais, REELLE], async (ids) =>
      ids.map((id) => ({ id, estTestInterne: id !== REELLE })),
    );
    const r = await evaluerAlertesDetaille();
    expect(cibles(r.candidates, CODE_SESSION)).toEqual([REELLE]);
    expect(r.reglesTronquees).toEqual([]);
    expect(r.codesTronques).toEqual([]);
  });

  it("🔴 lecture du drapeau en panne : tout reste, et aucune règle n'est dite en échec", async () => {
    const attendues = async () => {
      vi.clearAllMocks();
      setupEmptyMocks();
      poserSessions([ESSAI, REELLE], async () => []);
      return (await evaluerAlertesDetaille()).reglesEnEchec;
    };
    const temoin = await attendues();
    poserSessions([ESSAI, REELLE], () => Promise.reject(new Error("base indisponible")));
    const r = await evaluerAlertesDetaille();
    expect(cibles(r.candidates, CODE_SESSION)).toEqual([ESSAI, REELLE]);
    expect(r.reglesEnEchec).toEqual(temoin);
  });

  it("devis signé : seule la fiche inscrite au banc d'essai écarte, jamais le nom", async () => {
    const [inscrite, nommee] = [uuid(20), uuid(21)];
    mp.devis.findMany.mockImplementation((a: Lecture) => {
      if (estLectureDrapeaux(a)) {
        return Promise.resolve([
          { id: inscrite, client: { testInterne: { clientId: uuid(30) } }, sessions: [] },
          { id: nommee, client: { testInterne: null }, sessions: [] },
        ]);
      }
      return Promise.resolve(
        a.where?.statut === "accepte"
          ? [inscrite, nommee].map((id) => ({
              id,
              numero: "AXI-DEV-2026-001",
              acceptedAt: null,
              client: { raisonSociale: "ESSAI technique" },
            }))
          : [],
      );
    });
    expect(cibles(await evaluerAlertes(), "devis_signe_convention")).toEqual([nommee]);
  });
});
