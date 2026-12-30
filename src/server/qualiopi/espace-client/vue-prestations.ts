/**
 * Espace client : la vue « prestation », assemblée en lecture (ADR 0086). PURE, rien n'est stocké.
 *
 * Regroupement : le projet s'il existe, sinon le devis, sinon l'objet lui-même. Un rattachement
 * n'est suivi que si sa cible est elle aussi visible : une session inter peut porter le devis ou
 * le projet d'une AUTRE entreprise.
 *
 * Chaque ligne reçue est revérifiée contre le périmètre, même si la requête l'a déjà bornée.
 *
 * Jamais rendus : titre du projet (il peut nommer une personne), montants, probabilité, étape
 * forcée à la main, nombre total d'inscrits d'une session inter, avancement d'un coaching.
 */

import {
  estTypePrestation,
  etapeCalculee,
  type EtapePrestation,
  type TypePrestation,
} from "@/features/dossier-client/prestations";

import type { RoleEspaceClient } from "./acces-membre";
import {
  restituerPresence,
  restituerSatisfaction,
  type LigneFigee,
  type MesureFigee,
  type PresenceRestituee,
} from "./agregats";
import {
  appartientAuPerimetre,
  devisEstVisible,
  inscriptionEstVisible,
  sessionAuxNomsOuverts,
  type InscriptionLue,
  type PerimetreClient,
} from "./perimetre-espace-client";
import { peutVoir } from "./pieces-visibles";

export type TypePrestationClient = TypePrestation | "journee_ia";

/** Les noms de l'offre publique, jamais ceux de la console. */
export const LIBELLE_PRESTATION_CLIENT: Readonly<Record<TypePrestationClient, string>> = {
  journee_ia: "La Journée IA",
  formation: "Formations IA",
  audit: "Audit IA",
  coaching: "Coaching IA",
  integration_automatisation: "Mise en place de l’IA",
  site_internet: "Sites web IA",
  conference: "Conférence",
  autre: "Prestation",
};

const TYPE_PAR_ACTIVITE: Readonly<Record<string, TypePrestation>> = {
  formation: "formation",
  un_a_un: "coaching",
  audit: "audit",
  implementation: "integration_automatisation",
  site_web: "site_internet",
};

interface ObjetClient {
  readonly id: string;
  readonly numero: string;
  readonly createdAt: Date;
}

export interface ProjetLu extends ObjetClient {
  readonly clientId: string;
  readonly statut: string;
  readonly activite: string | null;
  /** `ProjetSuivi.type`. */
  readonly typeSuivi: string | null;
}

export interface DevisLu extends ObjetClient {
  readonly clientId: string;
  readonly statut: Parameters<typeof devisEstVisible>[1]["statut"];
  readonly activite: string | null;
  readonly journeeIa: boolean;
  readonly livreAt: Date | null;
  /** Par `ProjetDevis`. */
  readonly projetId: string | null;
}

interface Execution extends ObjetClient {
  readonly devisId: string | null;
  readonly statut: string;
  readonly dateDebut: Date;
  readonly dateFin: Date;
}

export interface SessionLue extends Execution {
  readonly clientId: string | null;
  readonly interEntreprises: boolean;
  readonly projetId: string | null;
  readonly inscriptions: readonly InscriptionLue[];
  /** Sa convention ne sort pas : un inscrit pas informé, effacé, ou qui paie lui-même. */
  readonly piecesNominativesFermees?: boolean;
  /** Les lignes figées de cette session. Vide : rien de publié, ou un rôle qui n'y a pas droit. */
  readonly restitutions: readonly LigneFigee[];
}

export interface MissionLue extends Execution {
  readonly clientId: string | null;
}

export interface ContratCoachingLu extends ObjetClient {
  readonly clientId: string | null;
}

export interface SourcesPrestations {
  readonly projets: readonly ProjetLu[];
  readonly devis: readonly DevisLu[];
  readonly sessions: readonly SessionLue[];
  readonly missions: readonly MissionLue[];
  readonly contratsCoaching: readonly ContratCoachingLu[];
}

interface ExecutionVue {
  readonly id: string;
  readonly numero: string;
  readonly statut: string;
  readonly dateDebut: Date;
  readonly dateFin: Date;
}

export interface SessionVue extends ExecutionVue {
  /**
   * Ses pièces au nom des stagiaires peuvent sortir : elle a commencé depuis leur information. Sinon, ni
   * pièce, ni effectif, ni chiffre.
   */
  readonly nomsOuverts: boolean;
  /** Au moins une de ses pièces nommant les inscrits est remise autrement. */
  readonly piecesFermees?: boolean;
  /** Les inscrits de l'entreprise seulement. `null` : session fermée. */
  readonly nbInscrits: number | null;
  readonly presence: PresenceRestituee | null;
  /** Sur 5. Absente : rien de publié. `null` : publiée, mais masquée sous 5 personnes. */
  readonly satisfaction?: MesureFigee | null | undefined;
}

export interface PrestationVue {
  readonly cle: string;
  readonly type: TypePrestationClient;
  readonly libelle: string;
  readonly etape: EtapePrestation;
  readonly projet: { readonly id: string; readonly numero: string } | null;
  /** Vide pour un rôle qui ne voit pas les devis. */
  readonly devis: readonly {
    readonly id: string;
    readonly numero: string;
    readonly statut: string;
  }[];
  readonly sessions: readonly SessionVue[];
  readonly missions: readonly ExecutionVue[];
  readonly contratsCoaching: readonly { readonly id: string; readonly numero: string }[];
}

interface Groupe {
  projet: ProjetLu | null;
  devis: DevisLu[];
  sessions: SessionLue[];
  missions: MissionLue[];
  coaching: ContratCoachingLu[];
}

function typeDuGroupe(g: Groupe): TypePrestationClient {
  if (g.devis.length > 0 && g.devis.every((d) => d.journeeIa)) return "journee_ia";
  if (estTypePrestation(g.projet?.typeSuivi) && g.projet.typeSuivi !== "autre") {
    return g.projet.typeSuivi;
  }
  const activite = g.projet?.activite ?? g.devis.find((d) => d.activite !== null)?.activite;
  if (activite && Object.hasOwn(TYPE_PAR_ACTIVITE, activite)) return TYPE_PAR_ACTIVITE[activite]!;
  if (g.sessions.length > 0) return "formation";
  if (g.missions.length > 0) return "audit";
  if (g.coaching.length > 0) return "coaching";
  return "autre";
}

function etapeDuGroupe(g: Groupe): EtapePrestation {
  const depuisProjet = etapeCalculee(
    g.projet?.statut ?? "ouvert",
    g.devis.map((d) => d.statut),
  );
  if (["en_pause", "perdue", "terminee"].includes(depuisProjet)) return depuisProjet;
  const executions = [...g.sessions, ...g.missions].filter(
    (x) => x.statut !== "annulee" && x.statut !== "reportee",
  );
  if (executions.length > 0) {
    return executions.every((x) => x.statut === "realisee") ? "terminee" : "accepte";
  }
  if (g.coaching.length > 0) return "accepte";
  return g.devis.length > 0 && g.devis.every((d) => d.livreAt !== null) ? "terminee" : depuisProjet;
}

const executionVue = (x: Execution): ExecutionVue => ({
  id: x.id,
  numero: x.numero,
  statut: x.statut,
  dateDebut: x.dateDebut,
  dateFin: x.dateFin,
});

const derniereActivite = (g: Groupe): number =>
  Math.max(
    ...[...g.sessions, ...g.missions].map((x) => x.dateDebut.getTime()),
    ...[...g.devis, ...g.coaching].map((x) => x.createdAt.getTime()),
  );

/**
 * La ligne à montrer. Deux lignes pour une session (fiches fusionnées depuis) : aucune, car les additionner ou
 * en choisir une dirait quelque chose de l'autre. Une ligne publiée avant que la fiche soit cette entreprise
 * n'est pas à elle.
 */
function ligneMontree(
  perimetre: PerimetreClient,
  lignes: readonly LigneFigee[],
): LigneFigee | null {
  const siennes = lignes.filter((l) => perimetre.fiches.some((f) => f.clientId === l.clientId));
  const [ligne] = siennes;
  if (ligne === undefined || siennes.length > 1) return null;
  return appartientAuPerimetre(perimetre, ligne.clientId, ligne.publieLe) ? ligne : null;
}

/** Les prestations de l'entreprise, la plus récente d'abord. */
export function assemblerPrestations(
  perimetre: PerimetreClient,
  role: RoleEspaceClient,
  sources: SourcesPrestations,
): PrestationVue[] {
  const dansPerimetre = (x: { clientId: string | null; createdAt: Date }) =>
    appartientAuPerimetre(perimetre, x.clientId, x.createdAt);

  const projets = new Map(
    sources.projets
      .filter((p) => dansPerimetre(p) && !perimetre.projetsExclus.includes(p.id))
      .map((p) => [p.id, p]),
  );
  const devis = new Map(
    sources.devis.filter((d) => devisEstVisible(perimetre, d)).map((d) => [d.id, d]),
  );
  const sessions = sources.sessions
    .map((s) => ({
      ...s,
      inscriptions: s.inscriptions.filter((i) => inscriptionEstVisible(perimetre, i)),
    }))
    .filter((s) => (s.interEntreprises ? s.inscriptions.length > 0 : dansPerimetre(s)));

  const groupes = new Map<string, Groupe>();
  const groupePour = (projetId: string | null, devisId: string | null, soi: string): Groupe => {
    const devisLie = devisId === null ? undefined : devis.get(devisId);
    const projet = projets.get(projetId ?? "") ?? projets.get(devisLie?.projetId ?? "") ?? null;
    const cle = projet ? `projet:${projet.id}` : devisLie ? `devis:${devisLie.id}` : soi;
    let groupe = groupes.get(cle);
    if (groupe === undefined) {
      groupe = { projet, devis: [], sessions: [], missions: [], coaching: [] };
      groupes.set(cle, groupe);
    }
    return groupe;
  };

  // Un projet sans aucun objet visible reste interne : il ne crée pas de groupe.
  for (const d of devis.values()) groupePour(d.projetId, d.id, `devis:${d.id}`).devis.push(d);
  for (const s of sessions) {
    groupePour(s.projetId, s.devisId, `session:${s.id}`).sessions.push(s);
  }
  for (const m of sources.missions.filter(dansPerimetre)) {
    groupePour(null, m.devisId, `mission:${m.id}`).missions.push(m);
  }
  for (const c of sources.contratsCoaching.filter(dansPerimetre)) {
    groupePour(null, null, `coaching:${c.id}`).coaching.push(c);
  }

  return [...groupes.entries()]
    .sort(([a, ga], [b, gb]) => derniereActivite(gb) - derniereActivite(ga) || a.localeCompare(b))
    .map(([cle, g]) => {
      const type = typeDuGroupe(g);
      return {
        cle,
        type,
        libelle: LIBELLE_PRESTATION_CLIENT[type],
        etape: etapeDuGroupe(g),
        projet: g.projet && { id: g.projet.id, numero: g.projet.numero },
        devis: peutVoir(role, "devis_factures")
          ? g.devis.map((d) => ({ id: d.id, numero: d.numero, statut: d.statut }))
          : [],
        sessions: g.sessions.map((s) => {
          const nomsOuverts = sessionAuxNomsOuverts(s.dateDebut);
          const nbInscrits = nomsOuverts ? s.inscriptions.length : null;
          const piecesFermees = !nomsOuverts || s.piecesNominativesFermees === true;
          const vue = { ...executionVue(s), nomsOuverts, nbInscrits, piecesFermees };
          if (!peutVoir(role, "agregats")) return { ...vue, presence: null };
          const ligne = nomsOuverts ? ligneMontree(perimetre, s.restitutions) : null;
          return {
            ...vue,
            presence: restituerPresence(s.statut, ligne),
            satisfaction: restituerSatisfaction(s.statut, ligne),
          };
        }),
        missions: g.missions.map(executionVue),
        contratsCoaching: g.coaching.map((c) => ({ id: c.id, numero: c.numero })),
      };
    });
}
