// La liste « Candidats apporteurs » PAR ÉTAPE (2026-12-07, demande de Will).
//
// Will se perdait : une seule file de personnes, où un « Retenu » sans contrat
// se noyait parmi les autres. Ici, on lit TOUTES les personnes du périmètre,
// on calcule l'étape de chacune (la même règle que le bandeau de la fiche :
// `etapeDuSuivi`), on COMPTE par groupe d'étapes, puis on filtre et on découpe
// en pages. Le filtre passe donc AVANT le découpage : un onglet « À envoyer »
// montre tous ses retenus, pas ceux de la page 1 de la liste entière.
//
// Module serveur NON `"use server"` (aucune garde de session ici : l'appelant
// l'a établie, comme pour `admin-submissions/reads.ts`).
//
// Les lectures accessoires (invitations, dossiers, motifs) ne font jamais tomber
// la liste : si l'une échoue, on le DIT (`compteursIncomplets`), on ne masque pas.

import * as Sentry from "@sentry/nextjs";

import {
  listSubmissionsSchema,
  type ListSubmissionsInput,
} from "@/features/admin-submissions/query";
import {
  clesPersonnesApporteurs,
  compterPersonnesApporteurs,
  listerPersonnesApporteurs,
  type SubmissionListItem,
} from "@/features/admin-submissions/reads";
import { canalPartnersOuvert } from "@/server/partners-sync/config";
import { estApporteur } from "@/lib/commercial-application/est-apporteur";
import {
  etapeDuSuivi,
  groupeEtape,
  GROUPES_ETAPE,
  type DossierApporteurResume,
  type EtapeSuivi,
  type GroupeEtape,
  type MotifSansLien,
} from "@/lib/commercial-application/etape-suivi-apporteur";
import type { SuiviInvitation } from "@/lib/commercial-application/relance-invitation";

import {
  appartientALOnglet,
  comparerAFaire,
  dateUtile,
  ongletDeLEtape,
  ONGLETS_CANDIDATS,
  type OngletCandidat,
  type OngletEtape,
} from "@/lib/commercial-application/onglets-candidats-apporteurs";
import { ficheDeTestProbable } from "@/lib/commercial-application/fiche-de-test-probable";

import { lireDossiersApporteurListe, lireMotifsSansLien } from "./etape-apporteur-liste";
import { lireSuiviInvitationListe } from "./invitation-apporteur";
import { lireRetenusSansFiche, type RetenuSansFiche } from "./retenus-sans-fiche";

export type CompteursParGroupe = Readonly<Record<GroupeEtape, number>>;

export interface ListeApporteursParEtape {
  readonly items: SubmissionListItem[];
  readonly total: number;
  readonly page: number;
  readonly pageSize: number;
  readonly totalPages: number;
  readonly transmissionPartnersOuverte: boolean;
  /** Combien de personnes par groupe, dans la vue courante (onglet En cours / Archivés…). */
  readonly compteurs: CompteursParGroupe;
  /** Une lecture accessoire a échoué : les compteurs peuvent être faux, on le dit. */
  readonly compteursIncomplets: boolean;
  /** Les données de la PAGE (clé = id de la ligne affichée), pour la colonne « Étape ». */
  readonly invitations: ReadonlyMap<string, SuiviInvitation>;
  readonly dossiers: ReadonlyMap<string, DossierApporteurResume>;
  readonly motifs: ReadonlyMap<string, MotifSansLien>;
  /**
   * Rendez-vous « Retenu » sans fiche candidat : absents de la liste (qui ne lit que les fiches),
   * donc montrés à part, et COMPTÉS dans « À envoyer ».
   */
  readonly retenusSansFiche: readonly RetenuSansFiche[];
}

function compteursVides(): Record<GroupeEtape, number> {
  return Object.fromEntries(GROUPES_ETAPE.map((g) => [g.groupe, 0])) as Record<GroupeEtape, number>;
}

/** Depuis quand le contrat attend : la date de la décision « Retenu », sinon l'arrivée de la fiche. */
function depuisLe(p: SubmissionListItem, suivi: SuiviInvitation | undefined): Date {
  const d = suivi?.decision;
  return d?.type === "retenu" ? d.le : p.submittedAt;
}

interface SuivisCharges {
  readonly incomplets: boolean;
  readonly invitations: Map<string, SuiviInvitation>;
  readonly dossiers: Map<string, DossierApporteurResume>;
  readonly motifs: Map<string, MotifSansLien>;
}

/** Les lectures accessoires : si l'une échoue, on le DIT (`incomplets`), la liste tient. */
async function chargerSuivis(ids: readonly string[]): Promise<SuivisCharges> {
  let incomplets = false;
  let invitations = new Map<string, SuiviInvitation>();
  let dossiers = new Map<string, DossierApporteurResume>();
  let motifs = new Map<string, MotifSansLien>();
  if (ids.length > 0) {
    try {
      invitations = await lireSuiviInvitationListe(ids);
    } catch (err) {
      incomplets = true;
      Sentry.captureException(err, { tags: { ecran: "apporteurs", etape: "invitations" } });
    }
    try {
      dossiers = await lireDossiersApporteurListe(ids);
    } catch (err) {
      incomplets = true;
      Sentry.captureException(err, { tags: { ecran: "apporteurs", etape: "dossiers" } });
    }
    const sansLien = ids.filter((id) => !invitations.get(id)?.invitation);
    if (sansLien.length > 0) {
      try {
        motifs = await lireMotifsSansLien(sansLien);
      } catch (err) {
        incomplets = true;
        Sentry.captureException(err, { tags: { ecran: "apporteurs", etape: "motifs" } });
      }
    }
  }
  return { incomplets, invitations, dossiers, motifs };
}

export async function listerApporteursParEtape(
  input: Partial<ListSubmissionsInput>,
  groupe: GroupeEtape | null,
  maintenant: Date = new Date(),
): Promise<ListeApporteursParEtape> {
  const parsed = listSubmissionsSchema.parse({ ...input, perimetre: "apporteurs" });
  const personnes = await listerPersonnesApporteurs(parsed);

  const ids = personnes
    .filter((p) => estApporteur({ unifiedType: p.unifiedType, subType: p.subType }))
    .map((p) => p.id);

  const { incomplets: incompletsSuivis, invitations, dossiers, motifs } = await chargerSuivis(ids);
  let incomplets = incompletsSuivis;

  let retenusSansFiche: RetenuSansFiche[] = [];
  try {
    retenusSansFiche = await lireRetenusSansFiche();
  } catch (err) {
    incomplets = true;
    Sentry.captureException(err, { tags: { ecran: "apporteurs", etape: "retenus-sans-fiche" } });
  }

  const compteurs = compteursVides();
  compteurs["a-envoyer"] += retenusSansFiche.length;
  const etiquetees = personnes.map((p) => {
    const etape: EtapeSuivi = etapeDuSuivi(
      {
        suivi: invitations.get(p.id) ?? null,
        dossier: dossiers.get(p.id) ?? null,
        sansSuite: p.sansSuiteAt !== null,
        motifSansLien: motifs.get(p.id) ?? null,
      },
      maintenant,
    );
    const g = groupeEtape(etape);
    compteurs[g] += 1;
    return { p, g };
  });

  let retenues = etiquetees.filter((e) => groupe === null || e.g === groupe).map((e) => e.p);
  // « À envoyer » : le plus ancien d'abord — c'est celui qui attend le plus longtemps.
  if (groupe === "a-envoyer") {
    retenues = [...retenues].sort(
      (a, b) =>
        depuisLe(a, invitations.get(a.id)).getTime() - depuisLe(b, invitations.get(b.id)).getTime(),
    );
  }

  const debut = (parsed.page - 1) * parsed.pageSize;
  return {
    items: retenues.slice(debut, debut + parsed.pageSize),
    total: retenues.length,
    page: parsed.page,
    pageSize: parsed.pageSize,
    totalPages: Math.max(1, Math.ceil(retenues.length / parsed.pageSize)),
    transmissionPartnersOuverte: canalPartnersOuvert(),
    compteurs,
    compteursIncomplets: incomplets,
    invitations,
    dossiers,
    motifs,
    retenusSansFiche,
  };
}

// ── La liste par ONGLET (maquette du 2026-12-07) ───────────────────────────

export type CompteursParOnglet = Readonly<Record<OngletCandidat, number>>;

/** Quelle population on lit : les actifs, les archivés (à part), la corbeille. */
export type VueCandidats = "actifs" | "archives" | "corbeille";

export interface OptionsCandidats {
  readonly onglet: OngletCandidat;
  /** « actifs » par défaut. Hors « actifs », l'onglet d'étape ne filtre pas. */
  readonly vue?: VueCandidats;
  readonly seulementTests?: boolean;
  readonly seulementDoublons?: boolean;
}

export interface ListeCandidatsParOnglet {
  readonly items: SubmissionListItem[];
  readonly total: number;
  readonly page: number;
  readonly pageSize: number;
  readonly totalPages: number;
  readonly transmissionPartnersOuverte: boolean;
  /** Les compteurs des onglets : toujours ceux des ACTIFS (la vue « À faire » ne bouge pas en corbeille). */
  readonly compteurs: CompteursParOnglet;
  readonly nombreArchives: number;
  readonly nombreCorbeille: number;
  /** Fiches de test probables / doublons, dans la vue et l'onglet courants (avant ces filtres). */
  readonly nombreTests: number;
  readonly nombreDoublons: number;
  readonly compteursIncomplets: boolean;
  readonly invitations: ReadonlyMap<string, SuiviInvitation>;
  readonly dossiers: ReadonlyMap<string, DossierApporteurResume>;
  readonly motifs: ReadonlyMap<string, MotifSansLien>;
  /** L'étape et l'onglet de chaque ligne (clé = id). */
  readonly etapeDe: ReadonlyMap<string, EtapeSuivi>;
  readonly ongletDe: ReadonlyMap<string, OngletEtape>;
  /** Retenus sans fiche candidat : montrés à part, et COMPTÉS dans « Contrat à envoyer ». */
  readonly retenusSansFiche: readonly RetenuSansFiche[];
}

function compteursOngletsVides(): Record<OngletCandidat, number> {
  return Object.fromEntries(ONGLETS_CANDIDATS.map((o) => [o.onglet, 0])) as Record<
    OngletCandidat,
    number
  >;
}

const estUnApporteur = (p: SubmissionListItem): boolean =>
  estApporteur({ unifiedType: p.unifiedType, subType: p.subType });

/**
 * Les candidats d'un onglet. Les compteurs des onglets sont ceux des ACTIFS ;
 * les archivés et la corbeille se lisent à part (compteurs à droite). « À faire »
 * se trie par urgence puis le plus ancien d'abord ; les autres onglets gardent
 * l'ordre du serveur (le plus récent d'abord).
 */
export async function listerCandidatsParOnglet(
  input: Partial<ListSubmissionsInput>,
  options: OptionsCandidats,
  maintenant: Date = new Date(),
): Promise<ListeCandidatsParOnglet> {
  const vue = options.vue ?? "actifs";
  const base = listSubmissionsSchema.parse({ ...input, perimetre: "apporteurs" });
  const pourVue = (v: VueCandidats): ListSubmissionsInput => ({
    ...base,
    includeArchived: v === "archives",
    deleted: v === "corbeille",
  });

  // Les actifs se lisent TOUJOURS en entier : les compteurs des onglets viennent de l'étape
  // de chacun. Des deux autres vues, seule celle qui est AFFICHÉE se charge en entier ;
  // l'autre se compte sans rien déchiffrer (id + empreinte seulement).
  //
  // « Archivés » : une personne qui a une fiche active est dans les actifs, pas dans
  // les archivés (une même personne ne compte que dans une vue). On l'exclut par son
  // empreinte d'e-mail, dans la liste comme dans le compteur.
  const actifs = await listerPersonnesApporteurs(pourVue("actifs"));
  const clesActifs = await clesPersonnesApporteurs(pourVue("actifs"));
  const optionsArchives = { exclureCles: clesActifs, seulementRangees: true } as const;
  // « Corbeille » : même règle, une personne déjà active n'est pas aussi dans la corbeille.
  const optionsCorbeille = { exclureCles: clesActifs } as const;

  const lireVueAffichee = async (): Promise<SubmissionListItem[]> => {
    if (vue === "actifs") return actifs;
    if (vue === "archives") return listerPersonnesApporteurs(pourVue("archives"), optionsArchives);
    return listerPersonnesApporteurs(pourVue("corbeille"), optionsCorbeille);
  };
  const [affichees, nombreArchives, nombreCorbeille] = await Promise.all([
    lireVueAffichee(),
    vue === "archives"
      ? Promise.resolve(null)
      : compterPersonnesApporteurs(pourVue("archives"), optionsArchives),
    vue === "corbeille"
      ? Promise.resolve(null)
      : compterPersonnesApporteurs(pourVue("corbeille"), optionsCorbeille),
  ]);

  const ids = [...new Set([...actifs, ...affichees].filter(estUnApporteur).map((p) => p.id))];
  const { incomplets: incompletsSuivis, invitations, dossiers, motifs } = await chargerSuivis(ids);
  let incomplets = incompletsSuivis;

  let retenusSansFiche: RetenuSansFiche[] = [];
  try {
    retenusSansFiche = await lireRetenusSansFiche();
  } catch (err) {
    incomplets = true;
    Sentry.captureException(err, { tags: { ecran: "apporteurs", etape: "retenus-sans-fiche" } });
  }

  const etapeDe = new Map<string, EtapeSuivi>();
  const ongletDe = new Map<string, OngletEtape>();
  const depuisDe = new Map<string, Date>();
  for (const p of new Set([...actifs, ...affichees])) {
    const suivi = invitations.get(p.id) ?? null;
    const dossier = dossiers.get(p.id) ?? null;
    const etape = etapeDuSuivi(
      {
        suivi,
        dossier,
        sansSuite: p.sansSuiteAt !== null,
        motifSansLien: motifs.get(p.id) ?? null,
      },
      maintenant,
    );
    const ctx = { suivi, dossier, submittedAt: p.submittedAt, maintenant };
    etapeDe.set(p.id, etape);
    ongletDe.set(p.id, ongletDeLEtape(etape, ctx));
    depuisDe.set(p.id, dateUtile(etape, ctx).depuis);
  }

  const compteurs = compteursOngletsVides();
  for (const p of actifs) {
    const o = ongletDe.get(p.id) as OngletEtape;
    compteurs[o] += 1;
    if (appartientALOnglet("a-faire", o)) compteurs["a-faire"] += 1;
  }
  compteurs["contrat-a-envoyer"] += retenusSansFiche.length;
  if (appartientALOnglet("a-faire", "contrat-a-envoyer")) {
    compteurs["a-faire"] += retenusSansFiche.length;
  }

  // Hors « actifs », on lit tout : l'onglet d'étape ne s'applique qu'aux actifs.
  let retenues =
    vue === "actifs"
      ? affichees.filter((p) =>
          appartientALOnglet(options.onglet, ongletDe.get(p.id) as OngletEtape),
        )
      : affichees;
  const estTest = (p: SubmissionListItem): boolean =>
    ficheDeTestProbable({ nom: p.contactName, email: p.contactEmail });
  const nombreTests = retenues.filter(estTest).length;
  const nombreDoublons = retenues.filter((p) => p.lignesDeLaPersonne > 1).length;
  if (options.seulementTests) retenues = retenues.filter(estTest);
  if (options.seulementDoublons) retenues = retenues.filter((p) => p.lignesDeLaPersonne > 1);
  if (vue === "actifs" && options.onglet === "a-faire") {
    retenues = [...retenues].sort((a, b) =>
      comparerAFaire(
        { onglet: ongletDe.get(a.id) as OngletEtape, depuis: depuisDe.get(a.id) as Date },
        { onglet: ongletDe.get(b.id) as OngletEtape, depuis: depuisDe.get(b.id) as Date },
      ),
    );
  }

  const debut = (base.page - 1) * base.pageSize;
  return {
    items: retenues.slice(debut, debut + base.pageSize),
    total: retenues.length,
    page: base.page,
    pageSize: base.pageSize,
    totalPages: Math.max(1, Math.ceil(retenues.length / base.pageSize)),
    transmissionPartnersOuverte: canalPartnersOuvert(),
    compteurs,
    nombreArchives: nombreArchives ?? affichees.length,
    nombreCorbeille: nombreCorbeille ?? affichees.length,
    nombreTests,
    nombreDoublons,
    compteursIncomplets: incomplets,
    invitations,
    dossiers,
    motifs,
    etapeDe,
    ongletDe,
    retenusSansFiche,
  };
}
