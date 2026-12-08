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

export interface ListeCandidatsParOnglet {
  readonly items: SubmissionListItem[];
  readonly total: number;
  readonly page: number;
  readonly pageSize: number;
  readonly totalPages: number;
  readonly transmissionPartnersOuverte: boolean;
  readonly compteurs: CompteursParOnglet;
  /** Combien de fiches de test probables (filtre « Tests (n) »), dans la vue courante. */
  readonly nombreTests: number;
  readonly compteursIncomplets: boolean;
  readonly invitations: ReadonlyMap<string, SuiviInvitation>;
  readonly dossiers: ReadonlyMap<string, DossierApporteurResume>;
  readonly motifs: ReadonlyMap<string, MotifSansLien>;
  /** L'onglet de chaque ligne de la PAGE (clé = id), pour l'étape et l'action. */
  readonly ongletDe: ReadonlyMap<string, OngletEtape>;
}

function compteursOngletsVides(): Record<OngletCandidat, number> {
  return Object.fromEntries(ONGLETS_CANDIDATS.map((o) => [o.onglet, 0])) as Record<
    OngletCandidat,
    number
  >;
}

/**
 * Les candidats d'un onglet. Les compteurs sont ceux de la vue entière (avant
 * le filtre « Tests »), comme avant : on ne cache rien. « À faire » se trie par
 * urgence puis le plus ancien d'abord ; les autres onglets gardent l'ordre du
 * serveur (le plus récent d'abord).
 */
export async function listerCandidatsParOnglet(
  input: Partial<ListSubmissionsInput>,
  onglet: OngletCandidat,
  options: { readonly seulementTests?: boolean } = {},
  maintenant: Date = new Date(),
): Promise<ListeCandidatsParOnglet> {
  const parsed = listSubmissionsSchema.parse({ ...input, perimetre: "apporteurs" });
  const personnes = await listerPersonnesApporteurs(parsed);
  const ids = personnes
    .filter((p) => estApporteur({ unifiedType: p.unifiedType, subType: p.subType }))
    .map((p) => p.id);
  const { incomplets, invitations, dossiers, motifs } = await chargerSuivis(ids);

  const compteurs = compteursOngletsVides();
  const ongletDe = new Map<string, OngletEtape>();
  const depuisDe = new Map<string, Date>();
  let nombreTests = 0;
  for (const p of personnes) {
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
    const o = ongletDeLEtape(etape, ctx);
    ongletDe.set(p.id, o);
    depuisDe.set(p.id, dateUtile(etape, ctx).depuis);
    compteurs[o] += 1;
    if (appartientALOnglet("a-faire", o)) compteurs["a-faire"] += 1;
    if (ficheDeTestProbable({ nom: p.contactName, email: p.contactEmail })) nombreTests += 1;
  }

  let retenues = personnes.filter((p) =>
    appartientALOnglet(onglet, ongletDe.get(p.id) as OngletEtape),
  );
  if (options.seulementTests) {
    retenues = retenues.filter((p) =>
      ficheDeTestProbable({ nom: p.contactName, email: p.contactEmail }),
    );
  }
  if (onglet === "a-faire") {
    retenues = [...retenues].sort((a, b) =>
      comparerAFaire(
        { onglet: ongletDe.get(a.id) as OngletEtape, depuis: depuisDe.get(a.id) as Date },
        { onglet: ongletDe.get(b.id) as OngletEtape, depuis: depuisDe.get(b.id) as Date },
      ),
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
    nombreTests,
    compteursIncomplets: incomplets,
    invitations,
    dossiers,
    motifs,
    ongletDe,
  };
}
