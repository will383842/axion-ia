// @vitest-environment node
/**
 * Une vraie alerte n'est jamais oubliée parce que d'autres lignes ont pris sa place.
 *
 * Pour CHAQUE règle qui lit par pages : plus d'une page de lignes écartées en mémoire
 * (essais, ou cas sans objet), puis UNE ligne qui doit alerter, la dernière lue. La
 * doublure respecte `take`, `orderBy` et `id > …` comme la base : une lecture arrêtée
 * au premier lot ne voit que les lignes écartées, et le test rougit.
 */

import { beforeEach, describe, expect, it, vi } from "vitest";

type Ligne = Record<string, unknown> & { id: string };
type Args = {
  where?: Record<string, unknown> & { id?: { gt?: string; in?: string[] } };
  take?: number;
};

const h = vi.hoisted(() => ({
  table: "",
  lignes: [] as unknown[],
  concerne: (_where: Record<string, unknown>): boolean => false,
  essais: new Set<string>(),
  releves: [] as unknown[],
  pages: 0,
  wheres: [] as Record<string, unknown>[],
  kits: 0,
}));

vi.mock("@/lib/prisma", () => {
  const lot = (lignes: Ligne[], args: Args) =>
    lignes
      .filter((l) => args.where?.id?.gt === undefined || l.id > args.where.id.gt)
      .sort((x, y) => (x.id < y.id ? -1 : 1))
      .slice(0, args.take);
  const modele = (nom: string) => ({
    findMany: async (args: Args = {}) => {
      const ids = args.where?.id?.in;
      // `ciblesDEssai` relit les cibles par identifiant.
      if (ids && args.take === undefined) {
        return ids.map((id) => ({
          id,
          estTestInterne: h.essais.has(id),
          session: { estTestInterne: h.essais.has(id) },
        }));
      }
      if (nom === "etatFondsOpco") return lot(h.releves as Ligne[], args);
      if (nom !== h.table || !h.concerne(args.where ?? {})) return [];
      h.pages += 1;
      // Seules les lectures par pages : d'autres règles lisent la même table sans borne.
      if (args.take === 500) h.wheres.push(args.where ?? {});
      return lot(h.lignes as Ligne[], args);
    },
    findUnique: async () => null,
    findFirst: async () => null,
    groupBy: async () => [],
    count: async () => {
      if (nom === "supportFormation") h.kits += 1;
      return nom === "supportFormation" ? 1 : 0;
    },
  });
  const modeles = new Map<string, unknown>();
  return {
    prisma: new Proxy(
      {},
      {
        get: (_c, nom: string) => {
          if (!modeles.has(nom)) modeles.set(nom, modele(nom));
          return modeles.get(nom);
        },
      },
    ),
  };
});
vi.mock("@/server/qualiopi/formateurs-independants/interrupteurs-envoi", () => ({
  envoiAllume: async () => true,
}));
vi.mock("@/server/qualiopi/formateurs-independants/paiement/lecture-passage", async (original) => ({
  ...(await original<object>()),
  lireDateBascule: async () => "2026-01-01",
}));
vi.mock("@/server/qualiopi/formateurs-independants/paiement/virement-mission-base", () => ({
  relevesMissionEnAttenteAttestation: async () => new Set<string>(),
}));
// Leurs modules réels chargent `next-auth`, hors sujet ici.
vi.mock("@/server/qualiopi/trainers/documents", () => ({ listTrainerDocuments: async () => [] }));
vi.mock("@/server/qualiopi/financements/bareme-opco", () => ({
  listBaremesEnVigueur: async () => [],
  resolveBaremeOpco: async () => null,
}));
vi.mock("@/server/qualiopi/config/site-settings", () => ({ getQualiopiConfig: async () => "" }));
vi.mock("@/server/qualiopi/documents/organisme", () => ({
  getOrganismeIdentite: async () => ({}),
}));
vi.mock("@/server/qualiopi/financements/suivi-entreprise/tables", () => ({
  tablesSuiviDisponibles: async () => true,
}));
vi.mock("../socle/interrupteurs", async (original) => ({
  ...(await original<object>()),
  lireInterrupteurQualiopi: async () => "allume",
  estActifPour: () => true,
}));
vi.mock("@/server/qualiopi/emargement/demi-journee/activation", async (original) => ({
  ...(await original<object>()),
  lireInterrupteurEmargement: async () => "eteint",
}));
vi.mock("../parcours/charger-traces-voyants", () => ({
  chargerTracesVoyants: async (ids: string[]) => new Map(ids.map((id) => [id, { id }])),
}));
vi.mock("../parcours/voyants-indicateurs", async (original) => ({
  ...(await original<object>()),
  // Seule la ligne visée a un voyant rouge.
  construireVoyants: (t: { id: string }) =>
    t.id.endsWith("ffff") ? [{ indicateur: 4, etat: "rouge", libelle: "Besoin", manque: "—" }] : [],
}));

import { TAILLE_PAGE } from "@/server/qualiopi/socle/lire-par-pages";
import { evaluerAlertesDetaille, PLAFOND_CANDIDATES_PAR_REGLE } from "./evaluateur";
import { regleFondsOpcoSuspendusSession } from "./regle-fonds-opco-suspendus-session";
import { sessionsOpcoAVenir } from "./sessions-opco-a-venir";

const JOUR = 86_400_000;
const T0 = Date.now();
const dans = (jours: number) => new Date(T0 + jours * JOUR);
const uuid = (n: number) => `00000000-0000-4000-8000-${n.toString(16).padStart(12, "0")}`;
const CIBLE = "ffffffff-ffff-4fff-bfff-ffffffffffff";

const personne = { nom: "Fictif", prenom: "Alex", email: null };
const session = (id: string, plus: Record<string, unknown> = {}) => ({
  id,
  numero: "SESS-TEST",
  titreSession: "Titre",
  statut: "planifiee",
  modalite: "presentiel",
  dateDebut: dans(1),
  dateFin: dans(2),
  formationId: "f-1",
  formateurPrincipalId: null,
  client: { raisonSociale: "Client de test", type: "entreprise", opco: "atlas", effectif: 10 },
  dossiersFinancement: [],
  missionsFormateur: [],
  incidents: [],
  kitSorties: null,
  nbParticipantsPrevus: 1,
  montantHtCents: 100_000,
  facturesFormation: [],
  _count: { enrollments: 2, jours: 1 },
  ...plus,
});
const inscrit = (trace: boolean) => ({
  id: "e",
  emargementSigneAt: trace ? dans(0) : null,
  tauxPresencePct: null,
  trainee: personne,
  presences: [],
});
const releve = (plus: Record<string, unknown>) => ({
  trainerId: "t-1",
  origine: "mensuel",
  statut: "valide",
  tvaRegime: "exonere",
  totalTtcCents: 10_000,
  numeroFacture: null,
  autofactureAt: null,
  dateFacture: null,
  echeanceAt: null,
  payeAt: null,
  periodeYear: 2026,
  periodeMonth: 11,
  trainer: {
    ...personne,
    siret: null,
    numeroTvaIntracom: null,
    adresseProfessionnelle: null,
    mandatAutofacturationSigneAt: null,
    mandatAutofacturationRevoqueAt: null,
  },
  ...plus,
});

interface Cas {
  readonly code: string;
  readonly table: string;
  /** Reconnaît la requête de CETTE règle parmi celles qui lisent la même table. */
  readonly concerne: (where: Record<string, unknown>) => boolean;
  /** La ligne qui doit alerter. */
  readonly vraie: Record<string, unknown>;
  /** Ce qui l'écarte en mémoire ; `essai` : la cible est une session d'essai. */
  readonly ecartee: Record<string, unknown> | "essai";
  /** La cible de l'alerte est la session portée par la ligne. */
  readonly parSession?: boolean;
  /** Cible attendue, quand ce n'est ni la ligne ni sa session (`null` : aucune). */
  readonly cible?: string | null;
}

const a = (where: object, ...cles: string[]) => cles.every((c) => c in where);
const texte = (where: object) => JSON.stringify(where);
/** Les critères de la règle, hors curseur et hors filtre d'essai. */
const criteres = (where: object) =>
  Object.keys(where).filter((c) => c !== "id" && c !== "estTestInterne" && c !== "NOT");

const CAS: readonly Cas[] = [
  {
    code: "session_bloquee_en_cours",
    table: "trainingSession",
    concerne: (w) => w["statut"] === "en_cours" && a(w, "enrollments"),
    vraie: session(""),
    ecartee: { _count: { enrollments: 0, jours: 0 } },
  },
  {
    code: "emargement_aucune_signature",
    table: "trainingSession",
    concerne: (w) =>
      texte(w).includes('"some":{"emargementTokens"') && a(w, "dateFin") && a(w, "AND"),
    vraie: session(""),
    ecartee: "essai",
  },
  {
    code: "session_sans_dispositif_emargement",
    table: "trainingSession",
    concerne: (w) => texte(w).includes('"none":{"emargementTokens"'),
    vraie: session(""),
    ecartee: "essai",
  },
  {
    code: "kit_sorties_non_pretes",
    table: "trainingSession",
    concerne: (w) =>
      a(w, "statut", "dateDebut") &&
      criteres(w).length === 2 &&
      "lte" in (w["dateDebut"] as object),
    vraie: session(""),
    ecartee: { kitSorties: { sorties: [1], valideLe: dans(-1) } },
  },
  {
    code: "journee_sans_creneaux",
    table: "trainingSession",
    concerne: (w) => a(w, "enrollments", "dateDebut") && texte(w).includes('"realisee"'),
    vraie: session("", {
      jours: [{ date: dans(1), heureDebut: "09:00", heureFin: "17:00" }],
      enrollments: [inscrit(false)],
    }),
    ecartee: { jours: [] },
  },
  {
    code: "session_distanciel_sans_lien",
    table: "trainingSession",
    concerne: (w) => w["lieuType"] === "distanciel",
    vraie: session("", { lieuType: "distanciel", lieuVisioUrl: null }),
    ecartee: { lieuVisioUrl: "https://visio.example" },
  },
  {
    code: "emargement_partiel",
    table: "trainingSession",
    concerne: (w) => a(w, "AND", "dateFin") && !texte(w).includes("emargementTokens"),
    vraie: session("", { enrollments: [inscrit(true), inscrit(false)] }),
    ecartee: { enrollments: [inscrit(true)] },
  },
  {
    code: "effectif_depasse",
    table: "trainingSession",
    concerne: (w) => a(w, "statut", "dateDebut", "dateFin") && criteres(w).length === 3,
    vraie: session("", { enrollments: [inscrit(false), inscrit(false)] }),
    ecartee: { enrollments: [inscrit(false)] },
  },
  {
    code: "session_realisee_non_facturee",
    table: "trainingSession",
    concerne: (w) => a(w, "montantHtCents"),
    vraie: session(""),
    ecartee: {
      facturesFormation: [{ statut: "emise", montantHtCents: 100_000, avoirs: [] }],
    },
  },
  {
    code: "convocation_stagiaire_manquante",
    table: "enrollment",
    concerne: (w) => w["convocationEnvoyeeAt"] === null,
    vraie: { convocationEnvoyeeAt: null, trainee: personne, session: session("s") },
    ecartee: "essai",
  },
  {
    code: "formateur_desiste_session",
    table: "incident",
    concerne: (w) => a(w, "faitIntervenant"),
    vraie: {
      dateIncident: dans(-1),
      faitIntervenant: "desistement",
      trainerId: "t-1",
      trainer: personne,
      sousTraitant: null,
      session: session(CIBLE),
    },
    ecartee: { session: session(uuid(1), { formateurPrincipalId: "t-2" }) },
    parSession: true,
  },
  {
    code: "formateur_desactive_encore_affecte",
    table: "sessionFormateur",
    concerne: (w) => texte(w).includes('"actif":false'),
    vraie: { role: "principal", trainer: { id: "t-1", ...personne }, session: session(CIBLE) },
    ecartee: "essai",
    parSession: true,
  },
  {
    code: "stagiaires_non_prevenus_changement_formateur",
    table: "sessionFormateurRetire",
    concerne: () => true,
    vraie: {
      retireAt: dans(-20),
      trainer: personne,
      session: session(CIBLE, { formateurPrincipalId: "t-2" }),
    },
    ecartee: { retireAt: dans(-1), session: session(uuid(1)) },
    parSession: true,
  },
  {
    code: "autofacture_a_emettre",
    table: "trainerStatement",
    concerne: (w) => w["statut"] === "valide",
    vraie: releve({}),
    // Fiche complète et aucun échec du rattrapage : rien à dire.
    ecartee: {
      trainer: {
        ...personne,
        siret: "00000000000000",
        numeroTvaIntracom: null,
        adresseProfessionnelle: "1 rue du Test",
        mandatAutofacturationSigneAt: dans(-90),
        mandatAutofacturationRevoqueAt: null,
      },
    },
  },
  {
    code: "releve_formateur_echu",
    table: "trainerStatement",
    concerne: (w) => typeof w["statut"] === "object" && w["payeAt"] === null,
    vraie: releve({ statut: "facture_recue", dateFacture: dans(-90), echeanceAt: dans(-30) }),
    ecartee: { echeanceAt: dans(30), dateFacture: dans(-1) },
  },
  {
    code: "contrat_cdd_non_remis",
    table: "trainer",
    concerne: (w) => w["contratType"] === "cdd",
    vraie: {
      ...personne,
      statut: "salarie",
      contratType: "cdd",
      dateEmbauche: dans(-10),
      contratRemisAt: null,
      documentsGeneres: [{ id: "d" }],
    },
    ecartee: { documentsGeneres: [] },
  },
  {
    code: "honoraires_organisme_a_traiter",
    table: "trainer",
    concerne: (w) => a(w, "organismeSousTraitantId", "emargementContresignatures"),
    vraie: {
      organismeSousTraitant: { nom: "Organisme de test" },
      emargementContresignatures: [{ sessionId: CIBLE, session: null }],
      revendicationsPaiement: [],
      missionsFormateur: [],
    },
    ecartee: { emargementContresignatures: [] },
    parSession: true,
  },
  {
    code: "formateur_desistement_lettre_signee",
    table: "missionFormateur",
    concerne: (w) => w["statut"] === "desistee" && a(w, "lettreMission"),
    vraie: { trainerId: "t-1", desisteAt: dans(-20), session: session(CIBLE) },
    ecartee: {
      desisteAt: dans(-1),
      session: session(uuid(1), { incidents: [{ trainerId: "t-1" }] }),
    },
    parSession: true,
  },
  {
    code: "voyant_ind_04_sans_trace",
    table: "trainingSession",
    concerne: (w) =>
      w["estTestInterne"] === false && a(w, "statut", "dateFin") && criteres(w).length === 2,
    vraie: session(""),
    ecartee: {},
  },
  {
    code: "condition_suspensive_opco",
    table: "documentGenere",
    concerne: (w) => w["conditionSuspensiveOpco"] === true,
    vraie: {
      numero: "CONV-TEST",
      clientId: null,
      seuilConditionBps: 10_000,
      seuilConditionCents: null,
      dateLimiteCondition: dans(1),
      metadata: { conditionSuspensiveOpco: { prixHtCents: 100_000 } },
      session: session(CIBLE),
    },
    ecartee: { metadata: null, session: session(uuid(1)) },
    parSession: true,
  },
  {
    code: "depot_opco_a_faire",
    table: "trainingSession",
    concerne: (w) => a(w, "financementType") && w["statut"] === "planifiee",
    vraie: session("", { dateDebut: dans(-1) }),
    ecartee: { client: { opco: null, opcoIdentifie: null } },
  },
  {
    code: "delai_facturation_opco",
    table: "trainingSession",
    concerne: (w) => a(w, "financementType", "opcoSubrogation"),
    vraie: session("", { dateFin: dans(-900) }),
    ecartee: { client: { opco: null, opcoIdentifie: null } },
  },
  {
    code: "subrogation_incompatible_regime",
    table: "trainingSession",
    concerne: (w) => w["opcoSubrogation"] === true && !a(w, "financementType"),
    vraie: session("", {
      dateDebut: new Date("2026-12-01T08:00:00Z"),
      client: { opco: "atlas", opcoIdentifie: null, effectif: 80 },
    }),
    ecartee: { dateDebut: new Date("2026-02-01T08:00:00Z") },
  },
  {
    code: "donnees_opco_incompletes",
    cible: "c-1",
    table: "trainingSession",
    concerne: (w) => a(w, "OR") && w["statut"] === "planifiee",
    vraie: session("", {
      client: {
        id: "c-1",
        type: "entreprise",
        opco: null,
        opcoIdentifie: null,
        idcc: null,
        effectif: null,
      },
    }),
    ecartee: {
      client: { id: "c-2", type: "particulier", opco: null, opcoIdentifie: null, idcc: null },
    },
  },
  {
    code: "etat_fonds_perime",
    cible: null,
    table: "trainingSession",
    concerne: (w) => a(w, "OR") && w["statut"] === "planifiee",
    vraie: session("", { client: { type: "entreprise", opco: "atlas", opcoIdentifie: null } }),
    ecartee: { client: { type: "particulier", opco: null, opcoIdentifie: null } },
  },
  {
    code: "opco_refus_a_traiter",
    table: "dossierFinancement",
    concerne: (w) => a(w, "suiviEntreprise"),
    vraie: {
      type: "opco",
      statut: "envoye",
      createdAt: dans(-3),
      depotFaitLe: null,
      accordEcritLe: null,
      accordAt: null,
      envoyeAt: null,
      trainingSessionId: CIBLE,
      client: null,
      trainingSession: session(CIBLE),
      suiviEntreprise: {
        id: "suivi",
        envoyeLe: dans(-3),
        relancesArreteesLe: null,
        refusDeclareLe: dans(-1),
        accordFichierKey: null,
        messages: [],
      },
    },
    ecartee: { trainingSession: null },
    parSession: true,
  },
];

beforeEach(() => {
  h.essais.clear();
  h.releves = [];
  h.pages = 0;
  h.kits = 0;
  h.wheres = [];
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.spyOn(console, "warn").mockImplementation(() => {});
});

function poser(c: Cas, nbEcartees: number) {
  h.table = c.table;
  h.concerne = c.concerne;
  const ecartees = Array.from({ length: nbEcartees }, (_, i) => {
    const id = uuid(i + 1);
    if (c.ecartee !== "essai") return { ...c.vraie, ...c.ecartee, id };
    h.essais.add(id);
    return { ...c.vraie, ...(c.parSession ? { session: session(id) } : {}), id };
  });
  h.lignes = [...ecartees, { ...c.vraie, id: CIBLE }];
}

const cibles = async (code: string) => {
  const r = await evaluerAlertesDetaille();
  return r.candidates.filter((x) => x.code === code).map((x) => x.cibleId ?? null);
};

describe.each(CAS)("$code", (c) => {
  it("sort seule, comme avant (aucune ligne écartée)", async () => {
    poser(c, 0);
    expect(await cibles(c.code)).toEqual([c.cible === undefined ? CIBLE : c.cible]);
  });

  it("sort encore derrière plus d'une page de lignes écartées", async () => {
    poser(c, TAILLE_PAGE + 1);
    expect(await cibles(c.code)).toEqual([c.cible === undefined ? CIBLE : c.cible]);
    expect(h.pages).toBeGreaterThanOrEqual(2);
  });
});

describe("au-delà d'une page", () => {
  it("le plafond par règle est annoncé : les fermetures de ce code sont suspendues", async () => {
    // Avant, la lecture s'arrêtait au plafond : la troncature restait muette.
    h.table = "trainerStatement";
    h.concerne = (w) => w["autofactureTransmiseAt"] === null;
    h.lignes = Array.from({ length: TAILLE_PAGE + 1 }, (_, i) => ({
      ...releve({ autofactureAt: dans(-2), numeroFacture: "F-TEST" }),
      id: uuid(i + 1),
    }));
    const r = await evaluerAlertesDetaille();
    expect(r.reglesTronquees).toEqual([
      {
        nom: "autofacture_non_transmise",
        trouvees: TAILLE_PAGE + 1,
        retenues: PLAFOND_CANDIDATES_PAR_REGLE,
      },
    ]);
    expect(r.codesTronques).toEqual(["autofacture_non_transmise"]);
  });

  it("un relevé de fonds suspendus compte, même derrière des milliers d'autres", async () => {
    const cas = CAS.find((c) => c.code === "donnees_opco_incompletes")!;
    poser({ ...cas, vraie: session("", { client: { type: "entreprise", opco: "atlas" } }) }, 0);
    const lu = (id: string, idcc: string | null) => ({
      id,
      opco: "atlas",
      idcc,
      statut: "suspendu",
      perimetre: null,
      dateLimiteDepot: null,
      sourceUrl: "",
      releveLe: dans(-3),
      note: null,
      createdAt: dans(-3),
    });
    // Tous d'une autre branche, sauf le dernier, qui vaut pour tout l'organisme.
    h.releves = [
      ...Array.from({ length: 2001 }, (_, i) => lu(uuid(i + 1), "9999")),
      lu(CIBLE, null),
    ];
    expect(await cibles("fonds_opco_suspendus_session")).toEqual([CIBLE]);
  });

  it("le kit imprimé est lu une fois par formation, pas par session", async () => {
    const kit = CAS.find((c) => c.code === "kit_sorties_non_pretes")!;
    poser(kit, 30);
    await evaluerAlertesDetaille();
    expect(h.kits).toBe(1);
  });
});

/** Les règles dont la cible est une session ou une inscription : l'essai s'y écarte en base. */
const ESSAIS_NON_CHARGES = [
  "session_bloquee_en_cours",
  "emargement_aucune_signature",
  "session_sans_dispositif_emargement",
  "kit_sorties_non_pretes",
  "journee_sans_creneaux",
  "session_distanciel_sans_lien",
  "emargement_partiel",
  "effectif_depasse",
  "session_realisee_non_facturee",
  "convocation_stagiaire_manquante",
  "formateur_desiste_session",
  "formateur_desactive_encore_affecte",
  "stagiaires_non_prevenus_changement_formateur",
  "honoraires_organisme_a_traiter",
  "formateur_desistement_lettre_signee",
  "voyant_ind_04_sans_trace",
  "condition_suspensive_opco",
  "depot_opco_a_faire",
  "delai_facturation_opco",
  "subrogation_incompatible_regime",
  "opco_refus_a_traiter",
];

const ECARTE_L_ESSAI = /"estTestInterne":(false|true)/;

describe("les essais ne sont pas chargés puis jetés : la requête les écarte", () => {
  it.each(ESSAIS_NON_CHARGES)("%s", async (code) => {
    poser(
      CAS.find((c) => c.code === code)!,
      0,
    );
    await evaluerAlertesDetaille();
    expect(h.wheres.length).toBeGreaterThan(0);
    for (const w of h.wheres) expect(texte(w)).toMatch(ECARTE_L_ESSAI);
  });

  it("les sessions des fonds suspendus aussi", async () => {
    poser(
      CAS.find((c) => c.code === "donnees_opco_incompletes")!,
      0,
    );
    await regleFondsOpcoSuspendusSession(new Date());
    expect(h.wheres).toHaveLength(1);
    expect(texte(h.wheres[0]!)).toMatch(ECARTE_L_ESSAI);
  });

  it("le lecteur partagé ne filtre pas pour les règles qui visent un client", async () => {
    poser(
      CAS.find((c) => c.code === "donnees_opco_incompletes")!,
      0,
    );
    await sessionsOpcoAVenir(new Date(), 60);
    expect(texte(h.wheres[0]!)).not.toMatch(ECARTE_L_ESSAI);
  });
});
