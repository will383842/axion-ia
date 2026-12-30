/**
 * Envoi au CRM des PROSPECTS et RENDEZ-VOUS : les personnes pas encore sous contrat
 * (ADR 0051 § m). ÉTEINT par défaut.
 *
 * Une personne = une ligne (`crm_reseau_candidat_synchro`), référence tirée au hasard. Ses
 * demandes et son dossier sont réunis par l'empreinte de l'adresse, la demande d'origine et les
 * changements d'adresse confirmés ; jamais par un nom ou un téléphone. Dès qu'un contrat est
 * parti, ou que la fiche apporteur est accusée, ce passage n'en dit plus rien, sauf une clôture.
 *
 * Seul écrit la table des candidats. Lecture en échec : rien ne part. Ne lève JAMAIS. Journal et
 * alertes : compteurs et codes seulement.
 */

import { lireSuiviInvitationListe } from "@/features/commercial-application/invitation-apporteur";
import { lireResumesDossiers } from "@/features/commercial-application/etape-apporteur-liste";
import { idsDossiersEssai } from "@/features/apporteurs-reseau/dossiers-essai-lecture";
import { separerNom } from "@/features/apporteurs-reseau/separer-nom";
import { FILTRE_APPORTEUR_PRISMA } from "@/lib/commercial-application/est-apporteur";
import {
  contratDemandeLeDe,
  etapeDuSuivi,
  type DossierApporteurResume,
} from "@/lib/commercial-application/etape-suivi-apporteur";
import {
  etapePourCrm,
  statutPourCrm,
  type EtapeCrm,
} from "@/lib/commercial-application/etapes-crm";
import { ficheDeTestProbable } from "@/lib/commercial-application/fiche-de-test-probable";
import type { SuiviInvitation } from "@/lib/commercial-application/relance-invitation";
import {
  ORIGINE_INTERDITE,
  ORIGINES_ACCORD_REQUIS,
} from "@/lib/commercial-application/saisie-manuelle";
import { ORIGINE_CANDIDATURE_OFFRE, ORIGINE_SAISIE_MANUELLE } from "@/lib/contact/accuse-attendu";
import { prisma } from "@/lib/prisma";
import { empreinteFiche } from "@/lib/security/empreinte-fiche";
import { empreinteSha256 } from "@/server/newsletter/exports";

import { alertCrmSync } from "./alerts";
import {
  configReseau,
  dateInformesDepuis,
  isCrmSyncReseauCandidatsEnabled,
  isCrmSyncReseauNomsEnabled,
  isCrmSyncReseauNomsRetraitEnabled,
} from "./config";
import { corpsEtape, empreinteSuiviEtape, type FicheEtape } from "./instantane-etape";
import {
  aEnvoyer,
  emiseDepuis,
  envoyer,
  OppositionsIllisibles,
  PLAFOND_ENVOIS,
  type BilanReseau,
} from "./reseau-apporteur";
import {
  EMPREINTES_MAX,
  jourParis,
  jourPasse,
  lire,
  ORIGINES_SANS_INFORMATION,
  typeDe,
} from "./reseau-avant-contrat";
import { referenceCandidat } from "./reseau-remplacement";

const PAGE = 500;
const LOT_IN = 5_000;

/** Une clôture ne porte ni empreinte ni nom : elle se construit à partir de la seule référence. */
function ficheCloture(id: string): FicheEtape {
  return {
    reference_externe: referenceCandidat(id),
    type: "inconnu",
    statut: "termine",
    contrat_signe_le: null,
    contrat_fin_le: null,
    etape: "sans_suite",
    etape_le: null,
    prenom: null,
    nom: null,
  };
}

// ── Lecture ──────────────────────────────────────────────────────────────

const SELECT_DEMANDE = {
  id: true,
  contactEmailHash: true,
  contactEmail: true,
  contactName: true,
  details: true,
  submittedAt: true,
  deletedAt: true,
} as const;

const SELECT_DOSSIER = {
  id: true,
  emailHash: true,
  email: true,
  prenom: true,
  nom: true,
  submissionId: true,
  statut: true,
  signeParApporteurAt: true,
  signeParSocieteAt: true,
  statutJuridique: true,
  effaceLe: true,
  refuseAt: true,
} as const;

const SELECT_LIGNE = {
  id: true,
  clePersonne: true,
  submissionId: true,
  empreinte: true,
  emisLe: true,
  acquitteLe: true,
  empreinteRefusee: true,
  refuseLe: true,
  dernierCode: true,
  dernierEssaiLe: true,
  remplaceLe: true,
} as const;

const lireDemandes = (where: object[], apres: string | null) =>
  prisma.submission.findMany({
    where: {
      AND: [...FILTRE_APPORTEUR_PRISMA.AND, ...where, ...(apres ? [{ id: { gt: apres } }] : [])],
    },
    select: SELECT_DEMANDE,
    orderBy: { id: "asc" },
    take: PAGE,
  });
type Demande = Awaited<ReturnType<typeof lireDemandes>>[number];
const lireDossiers = (where: object) =>
  prisma.apporteurReseau.findMany({ where, select: SELECT_DOSSIER });
type Dossier = Awaited<ReturnType<typeof lireDossiers>>[number];
const lireLignes = (where: object) =>
  prisma.crmReseauCandidatSynchro.findMany({ where, select: SELECT_LIGNE });
type LigneSuivi = Awaited<ReturnType<typeof lireLignes>>[number];

/** Ce qu'une relecture juste avant l'envoi doit rouvrir. Absent : tout le monde. */
interface Perimetre {
  demandes: string[];
  dossiers: string[];
  lignes: string[];
  hashs: string[];
}

interface Personne {
  demandes: Demande[];
  dossiers: Dossier[];
  anciens: string[];
}

async function parLots<T>(
  valeurs: readonly string[],
  lecture: (lot: string[]) => Promise<T[]>,
): Promise<T[]> {
  const resultat: T[] = [];
  for (let i = 0; i < valeurs.length; i += LOT_IN)
    resultat.push(...(await lecture(valeurs.slice(i, i + LOT_IN))));
  return resultat;
}

/** Toutes les demandes d'apporteur, archivées et corbeille comprises : aucun plafond. */
async function toutesLesDemandes(p: Perimetre | undefined): Promise<Demande[]> {
  const ou = p ? [{ OR: [{ id: { in: p.demandes } }, { contactEmailHash: { in: p.hashs } }] }] : [];
  const resultat: Demande[] = [];
  for (let apres: string | null = null; ;) {
    const page: Demande[] = await lireDemandes(ou, apres);
    resultat.push(...page);
    if (page.length < PAGE) return resultat;
    apres = page[page.length - 1]!.id;
  }
}

/** Réunion des demandes et dossiers d'une même personne. */
function reunir(
  demandes: readonly Demande[],
  dossiers: readonly Dossier[],
  anciens: ReadonlyMap<string, readonly string[]>,
): { personnes: Personne[]; parNoeud: Map<string, Personne> } {
  const parent = new Map<string, string>();
  const racine = (x: string): string => {
    let r = x;
    while (parent.has(r)) r = parent.get(r)!;
    if (r !== x) parent.set(x, r);
    return r;
  };
  const unir = (a: string, b: string) => {
    const [x, y] = [racine(a), racine(b)];
    if (x !== y) parent.set(x, y);
  };
  for (const d of demandes) if (d.contactEmailHash) unir(`s:${d.id}`, `h:${d.contactEmailHash}`);
  for (const d of dossiers) {
    unir(`d:${d.id}`, `h:${d.emailHash}`);
    for (const h of anciens.get(d.id) ?? []) unir(`d:${d.id}`, `h:${h}`);
    if (d.submissionId) unir(`d:${d.id}`, `s:${d.submissionId}`);
  }
  const groupes = new Map<string, Personne>();
  const de = (noeud: string): Personne => {
    const r = racine(noeud);
    let p = groupes.get(r);
    if (!p) groupes.set(r, (p = { demandes: [], dossiers: [], anciens: [] }));
    return p;
  };
  const parNoeud = new Map<string, Personne>();
  for (const d of demandes) {
    const p = de(`s:${d.id}`);
    p.demandes.push(d);
    parNoeud.set(`s:${d.id}`, p);
    if (d.contactEmailHash) parNoeud.set(`h:${d.contactEmailHash}`, p);
  }
  for (const d of dossiers) {
    const p = de(`d:${d.id}`);
    p.dossiers.push(d);
    p.anciens.push(...(anciens.get(d.id) ?? []));
    for (const h of [d.emailHash, ...(anciens.get(d.id) ?? [])]) parNoeud.set(`h:${h}`, p);
  }
  for (const p of groupes.values())
    p.demandes.sort((a, b) => a.submittedAt.getTime() - b.submittedAt.getTime());
  return { personnes: [...groupes.values()], parNoeud };
}

const hashsDe = (p: Personne): string[] => [
  ...new Set([
    ...p.demandes.flatMap((d) => (d.contactEmailHash ? [d.contactEmailHash] : [])),
    ...p.dossiers.map((d) => d.emailHash),
    ...p.anciens,
  ]),
];

// ── Jugement ─────────────────────────────────────────────────────────────

export type MotifNonEnvoye =
  | "non_informe"
  | "sans_adresse"
  | "illisible"
  | "anomalie"
  | "essai"
  | "opposition"
  | "offre"
  | "corbeille"
  | "sans_suite_jamais"
  | "contrat"
  | "hors";

/** Pour le bilan : les dossiers de la personne et l'étape où la console la range. */
interface Personnage {
  dossiers: readonly string[];
  etape: EtapeCrm;
}

export type VerdictCandidat =
  | {
      genre: "envoi";
      ligne: LigneSuivi | undefined;
      /** `null` sur une clôture : la référence suffit. */
      fiche: Omit<FicheEtape, "reference_externe"> | null;
      cle: string | null;
      submissionId: string | null;
      perimetre: Perimetre;
      /** Clôture d'une ligne en trop : pas une personne de plus. */
      doublon?: boolean;
      etape: EtapeCrm;
    }
  /** La fiche apporteur a pris le relais, sans que le CRM ait jamais reçu le candidat. */
  | { genre: "repris"; ligne: LigneSuivi; apporteurId: string }
  | ({ genre: "rien"; motif: MotifNonEnvoye } & Personnage);

/** Le CRM a accusé, a pu recevoir (envoi resté sans réponse), ou garde sa fiche (« ignoré »). */
const peutAvoirRecu = (l: LigneSuivi | undefined): boolean =>
  !!l && (l.acquitteLe !== null || (l.dernierEssaiLe !== null && l.dernierCode !== "422"));

const detailsDe = (d: Demande): Record<string, unknown> =>
  d.details && typeof d.details === "object" && !Array.isArray(d.details)
    ? (d.details as Record<string, unknown>)
    : {};

const texte = (v: unknown): string | null => (typeof v === "string" ? v : null);

function fusionnerSuivis(suivis: readonly SuiviInvitation[]): SuiviInvitation | null {
  if (suivis.length === 0) return null;
  const plusRecente = (dates: (Date | null | undefined)[]): Date | null =>
    dates.reduce<Date | null>((m, d) => (d && (!m || d > m) ? d : m), null);
  const echangeLe = plusRecente(suivis.map((s) => s.echangeLe));
  const reservationLe = plusRecente(suivis.map((s) => s.reservationLe));
  const decision = suivis.find((s) => s.decision)?.decision;
  return {
    invitation: plusRecente(suivis.map((s) => s.invitation)),
    relances: [],
    echange: suivis.some((s) => s.echange === "reserve")
      ? "reserve"
      : suivis.some((s) => s.echange === "annule")
        ? "annule"
        : null,
    reponse: null,
    ...(echangeLe ? { echangeLe } : {}),
    ...(reservationLe ? { reservationLe } : {}),
    ...(decision ? { decision } : {}),
  };
}

/** Adresse relevée sur l'annonce d'un tiers, accord absent, ou fiche née d'une offre d'emploi. */
function demandeBloquee(d: Demande, aAgi: boolean): boolean {
  const x = detailsDe(d);
  if (x["origine"] === ORIGINE_CANDIDATURE_OFFRE) return !aAgi;
  if (x["origine"] !== ORIGINE_SAISIE_MANUELLE) return false;
  const saisie = texte(x["origineSaisie"]) ?? "";
  if (saisie === ORIGINE_INTERDITE) return true;
  return ORIGINES_ACCORD_REQUIS.includes(saisie) && typeof x["accordContactAt"] !== "string";
}

/**
 * Le verdict de chaque personne et de chaque ligne déjà connue. N'écrit rien. `perimetre` :
 * relecture d'une seule personne juste avant son envoi. Une lecture en échec LÈVE.
 */
export async function evaluerCandidats(
  maintenant: Date,
  perimetre?: Perimetre,
): Promise<VerdictCandidat[]> {
  const demandes = await toutesLesDemandes(perimetre);
  const dossiers = await lireDossiers(
    perimetre
      ? {
          OR: [
            { id: { in: perimetre.dossiers } },
            { emailHash: { in: perimetre.hashs } },
            { submissionId: { in: perimetre.demandes } },
          ],
        }
      : {},
  );
  const lignes = await lireLignes(
    perimetre
      ? {
          OR: [
            { id: { in: perimetre.lignes } },
            { clePersonne: { in: perimetre.hashs } },
            { submissionId: { in: perimetre.demandes } },
          ],
        }
      : {},
  );
  const idsDossiers = dossiers.map((d) => d.id);
  const changements = await parLots(idsDossiers, (lot) =>
    prisma.apporteurChangementEmail.findMany({
      where: { apporteurId: { in: lot }, statut: "confirmee" },
      select: { apporteurId: true, ancienEmailHash: true },
    }),
  );
  const anciens = new Map<string, string[]>();
  for (const c of changements)
    if (c.ancienEmailHash)
      anciens.set(c.apporteurId, [...(anciens.get(c.apporteurId) ?? []), c.ancienEmailHash]);
  const { personnes, parNoeud } = reunir(demandes, dossiers, anciens);

  const tousHashs = [...new Set(personnes.flatMap(hashsDe))];
  const oppositions = await parLots(tousHashs, (lot) =>
    prisma.emailOpposition.findMany({
      where: { emailHash: { in: lot } },
      select: { emailHash: true, effacementDemandeLe: true },
    }),
  );
  const opposees = new Set(oppositions.map((o) => o.emailHash));
  const marquees = new Set(
    oppositions.filter((o) => o.effacementDemandeLe).map((o) => o.emailHash),
  );
  const empreintesDossiers = new Map(
    idsDossiers.map((id) => [id, empreinteFiche("ApporteurReseau", id)]),
  );
  const interdites = await parLots([...tousHashs, ...empreintesDossiers.values()], (lot) =>
    prisma.empreinteInterdite.findMany({
      where: { empreinte: { in: lot }, leveeLe: null },
      select: { empreinte: true, nature: true },
    }),
  );
  const interdit = new Set(interdites.map((i) => i.empreinte));
  const efface = new Set(
    interdites.filter((i) => i.nature === "effacement").map((i) => i.empreinte),
  );
  const accuses = new Set(
    (
      await parLots(idsDossiers, (lot) =>
        prisma.crmReseauSynchro.findMany({
          where: { apporteurId: { in: lot }, acquitteLe: { not: null } },
          select: { apporteurId: true },
        }),
      )
    ).map((s) => s.apporteurId),
  );
  const retraits = new Map(
    (
      await parLots(idsDossiers, (lot) =>
        prisma.apporteurReseauRetrait.findMany({
          where: { remisLe: null, apporteurId: { in: lot } },
          select: { apporteurId: true, retireAt: true },
        }),
      )
    ).map((r) => [r.apporteurId, r.retireAt]),
  );
  const resumes = new Map<string, DossierApporteurResume>();
  for (let i = 0; i < idsDossiers.length; i += PAGE)
    for (const [k, v] of await lireResumesDossiers(idsDossiers.slice(i, i + PAGE)))
      resumes.set(k, v);
  const suivisParDemande = new Map<string, SuiviInvitation>();
  for (let i = 0; i < demandes.length; i += PAGE)
    for (const [k, v] of await lireSuiviInvitationListe(
      demandes.slice(i, i + PAGE).map((d) => d.id),
    ))
      suivisParDemande.set(k, v);
  const essais = await idsDossiersEssai(idsDossiers);

  // Chaque ligne à sa personne : par la clé, sinon par la demande d'origine (adresse corrigée).
  const lignesDe = new Map<Personne, LigneSuivi[]>();
  const orphelines: LigneSuivi[] = [];
  for (const l of lignes) {
    if (l.remplaceLe) continue;
    const p =
      l.clePersonne === null
        ? undefined
        : (parNoeud.get(`h:${l.clePersonne}`) ??
          (l.submissionId ? parNoeud.get(`s:${l.submissionId}`) : undefined));
    if (p) lignesDe.set(p, [...(lignesDe.get(p) ?? []), l]);
    else orphelines.push(l);
  }

  const verdicts: VerdictCandidat[] = [];
  const clore = (l: LigneSuivi, q: Perimetre, doublon = false): void => {
    if (peutAvoirRecu(l))
      verdicts.push({
        genre: "envoi",
        ligne: l,
        fiche: null,
        cle: l.clePersonne,
        submissionId: l.submissionId,
        perimetre: q,
        etape: "sans_suite",
        ...(doublon ? { doublon: true } : {}),
      });
  };

  for (const l of orphelines)
    clore(
      l,
      {
        demandes: l.submissionId ? [l.submissionId] : [],
        dossiers: [],
        lignes: [l.id],
        hashs: l.clePersonne ? [l.clePersonne] : [],
      },
      true,
    );

  const depuis = dateInformesDepuis();
  for (const p of personnes) {
    const siennes = lignesDe.get(p) ?? [];
    const hashs = hashsDe(p);
    const vivantes = p.demandes.filter((d) => d.deletedAt === null);
    const parRang = (d: Dossier): number =>
      d.signeParSocieteAt
        ? 3
        : d.signeParApporteurAt
          ? 2
          : resumes.get(d.id)?.contratEnvoyeLe
            ? 1
            : 0;
    const dossier = [...p.dossiers].sort((a, b) => parRang(b) - parRang(a))[0];
    const recente = [...(vivantes.length > 0 ? vivantes : p.demandes)].reverse();
    const cle =
      dossier && !dossier.effaceLe
        ? dossier.emailHash
        : (recente.find((d) => d.contactEmailHash)?.contactEmailHash ?? null);
    const principale = siennes.find((l) => l.clePersonne === cle) ?? siennes[0];
    const q: Perimetre = {
      demandes: p.demandes.map((d) => d.id),
      dossiers: p.dossiers.map((d) => d.id),
      lignes: siennes.map((l) => l.id),
      hashs,
    };
    // Deux lignes reliées depuis : les autres sont closes.
    for (const l of siennes) if (l !== principale) clore(l, q, true);

    const accuse = p.dossiers.find((d) => accuses.has(d.id));
    if (accuse) {
      if (principale) {
        if (peutAvoirRecu(principale)) clore(principale, q, true);
        else verdicts.push({ genre: "repris", ligne: principale, apporteurId: accuse.id });
      }
      continue;
    }

    const effacement =
      p.dossiers.some((d) => d.effaceLe !== null || efface.has(empreintesDossiers.get(d.id)!)) ||
      hashs.some((h) => marquees.has(h) || efface.has(h));
    const oppose =
      hashs.some((h) => opposees.has(h) || interdit.has(h)) ||
      p.dossiers.some((d) => interdit.has(empreintesDossiers.get(d.id)!));
    const essai =
      p.dossiers.some((d) => essais.has(d.id)) ||
      p.demandes.some((d) =>
        ficheDeTestProbable({ nom: lire(d.contactName), email: lire(d.contactEmail) }),
      );
    // Même règle que les étapes du contrat : un contrat terminé n'est pas « en cours ».
    const enCours = p.dossiers.some((d) => d.signeParSocieteAt !== null && d.statut === "signe");
    const suivi = fusionnerSuivis(
      p.demandes.flatMap((d) => {
        const s = suivisParDemande.get(d.id);
        return s ? [s] : [];
      }),
    );
    const aAgi = suivi?.echange === "reserve" || !!suivi?.decision || p.dossiers.length > 0;
    const corbeille = p.demandes.length > 0 && vivantes.length === 0 && p.dossiers.length === 0;
    const bloquee =
      p.dossiers.length === 0 &&
      vivantes.length > 0 &&
      vivantes.every((d) => demandeBloquee(d, aAgi));

    const derniere = recente[0];
    const contratDemandeLe = p.demandes.reduce<Date | null>((m, d) => {
      const x = contratDemandeLeDe(d.details);
      return x && (!m || x > m) ? x : m;
    }, null);
    const sansSuiteAt = derniere ? texte(detailsDe(derniere)["sansSuiteAt"]) : null;
    const suiteDe = (d: Dossier | undefined): EtapeCrm =>
      etapePourCrm(
        etapeDuSuivi(
          {
            suivi,
            dossier: d ? (resumes.get(d.id) ?? null) : null,
            sansSuite: sansSuiteAt !== null,
            contratDemandeLe,
          },
          maintenant,
        ),
        suivi?.echange === "reserve" || !!suivi?.decision,
      );
    const etape = suiteDe(dossier);
    const etapeConsole: EtapeCrm = effacement && enCours ? "suspendu" : etape;
    const rien = (motif: MotifNonEnvoye) =>
      verdicts.push({ genre: "rien", motif, dossiers: q.dossiers, etape: etapeConsole });

    if (effacement || essai || corbeille || bloquee || (oppose && !enCours)) {
      if (principale) clore(principale, q);
      if (!principale || !peutAvoirRecu(principale))
        rien(
          essai ? "essai" : effacement || oppose ? "opposition" : corbeille ? "corbeille" : "offre",
        );
      continue;
    }

    // Contrat parti : la voie des étapes du contrat s'en charge.
    if (
      p.dossiers.some((d) => d.signeParSocieteAt !== null) ||
      (etape !== "prospect" && etape !== "rendez_vous" && etape !== "sans_suite")
    ) {
      rien("contrat");
      continue;
    }

    if (cle === null) {
      rien("sans_adresse");
      continue;
    }
    const source = dossier && !dossier.effaceLe ? dossier : undefined;
    const porteuse = recente.find((d) => d.contactEmailHash === cle);
    const email = source ? lire(source.email) : porteuse ? lire(porteuse.contactEmail) : null;
    if (email === null) {
      rien("illisible");
      continue;
    }
    if (!email.includes("@") || email.endsWith("@erased.local")) {
      rien("sans_adresse");
      continue;
    }

    const informee =
      depuis !== null &&
      (p.demandes.some((d) => {
        const origine = texte(detailsDe(d)["origine"]);
        return d.submittedAt >= depuis && !(origine && ORIGINES_SANS_INFORMATION.has(origine));
      }) ||
        p.dossiers.some((d) => !!d.signeParApporteurAt && d.signeParApporteurAt >= depuis));
    if (!principale?.acquitteLe && !informee) {
      rien("non_informe");
      continue;
    }
    // Jamais envoyé et déjà « sans suite » : le CRM n'a rien à en faire.
    if (etape === "sans_suite" && !peutAvoirRecu(principale)) {
      rien("sans_suite_jamais");
      continue;
    }

    const type = typeDe(dossier?.statutJuridique ?? null);
    if (type === null) {
      rien("anomalie");
      continue;
    }

    const premiere = p.demandes[0];
    const etapeLe: Record<"prospect" | "rendez_vous" | "sans_suite", () => string | null> = {
      prospect: () => jourPasse(premiere?.submittedAt, maintenant),
      rendez_vous: () => jourPasse(suivi?.reservationLe ?? contratDemandeLe, maintenant),
      sans_suite: () =>
        jourPasse(
          sansSuiteAt && jourParis(new Date(sansSuiteAt))
            ? new Date(sansSuiteAt)
            : (dossier?.refuseAt ?? (dossier ? retraits.get(dossier.id) : null)),
          maintenant,
        ),
    };
    const autres = p.dossiers.length > 0 ? p.anciens : [];
    const fiche: Omit<FicheEtape, "reference_externe"> = {
      type,
      statut: statutPourCrm(etape),
      contrat_signe_le: null,
      contrat_fin_le: null,
      etape,
      etape_le: etapeLe[etape as keyof typeof etapeLe](),
      empreintes: [empreinteSha256(email), ...(await adressesQuittees(autres))].slice(
        0,
        EMPREINTES_MAX,
      ),
    };
    if (isCrmSyncReseauNomsRetraitEnabled()) {
      fiche.prenom = null;
      fiche.nom = null;
    } else if (isCrmSyncReseauNomsEnabled() && informee && !oppose) {
      const identite = nomDe(recente, source);
      if (identite) {
        fiche.prenom = identite.prenom || null;
        fiche.nom = identite.nom || null;
      }
    }
    verdicts.push({
      genre: "envoi",
      ligne: principale,
      fiche,
      cle,
      submissionId: (porteuse ?? derniere)?.id ?? source?.submissionId ?? null,
      perimetre: q,
      etape,
    });
  }
  return verdicts;
}

/** Les empreintes des adresses quittées par un changement confirmé. */
async function adressesQuittees(anciens: readonly string[]): Promise<string[]> {
  if (anciens.length === 0) return [];
  const lignes = await prisma.apporteurChangementEmail.findMany({
    where: { ancienEmailHash: { in: [...anciens] }, statut: "confirmee" },
    select: { id: true, ancienEmail: true },
  });
  return lignes
    .map((c) => lire(c.ancienEmail, `changement-email:${c.id}:ancien`))
    .filter((a): a is string => !!a && a.includes("@"))
    .map(empreinteSha256);
}

/** Le nom de la demande la plus récente, sinon celui du dossier. */
function nomDe(
  recentes: readonly Demande[],
  dossier: Dossier | undefined,
): { prenom: string; nom: string } | null {
  for (const d of recentes) {
    const complet = lire(d.contactName)?.trim();
    if (complet && !complet.startsWith("[")) return separerNom(complet);
  }
  const prenom = lire(dossier?.prenom ?? null);
  const nom = lire(dossier?.nom ?? null);
  return prenom !== null && nom !== null ? { prenom, nom } : null;
}

// ── Envoi ────────────────────────────────────────────────────────────────

export type Envoi = Extract<VerdictCandidat, { genre: "envoi" }>;

export function empreinteDe(v: Envoi, secret: string): string {
  const fiche = v.fiche
    ? { reference_externe: referenceCandidat(v.ligne?.id ?? "neuve"), ...v.fiche }
    : ficheCloture(v.ligne!.id);
  return empreinteSuiviEtape(fiche, secret);
}

/** Clôtures d'abord ; puis les jamais essayés, puis le dernier essai le plus ancien. */
function ordre(a: Envoi, b: Envoi): number {
  const rang = (v: Envoi) => (v.fiche ? 1 : 0);
  const date = (v: Envoi) => v.ligne?.dernierEssaiLe?.getTime() ?? -1;
  return rang(a) - rang(b) || date(a) - date(b) || (a.cle ?? "").localeCompare(b.cle ?? "");
}

export const du = (v: Envoi, secret: string, maintenant: Date): boolean =>
  !emiseDepuis(v.ligne, maintenant) &&
  aEnvoyer(
    { empreinte: empreinteDe(v, secret), retrait: v.fiche === null, suivi: v.ligne },
    maintenant,
  );

/** La ligne de la personne, créée ou remise à jour (adresse corrigée) avant le premier envoi. */
async function ligneDe(v: Envoi): Promise<string | null> {
  try {
    if (!v.ligne) {
      const creee = await prisma.crmReseauCandidatSynchro.create({
        data: { clePersonne: v.cle, submissionId: v.submissionId },
        select: { id: true },
      });
      return creee.id;
    }
    if (v.fiche && (v.ligne.clePersonne !== v.cle || v.ligne.submissionId !== v.submissionId))
      await prisma.crmReseauCandidatSynchro.update({
        where: { id: v.ligne.id },
        data: { clePersonne: v.cle, submissionId: v.submissionId },
      });
    return v.ligne.id;
  } catch (e) {
    // Créée par un autre passage : elle sera reprise au suivant.
    if ((e as { code?: unknown } | null)?.code === "P2002") return null;
    throw e;
  }
}

async function relire(v: Envoi, maintenant: Date): Promise<Envoi | null> {
  try {
    const verdicts = await evaluerCandidats(maintenant, v.perimetre);
    return (
      verdicts.find(
        (x): x is Envoi =>
          x.genre === "envoi" && (v.ligne ? x.ligne?.id === v.ligne.id : x.cle === v.cle),
      ) ?? null
    );
  } catch {
    throw new OppositionsIllisibles();
  }
}

export async function balayerCandidatsReseau(maintenant: Date): Promise<BilanReseau> {
  const bilan: BilanReseau = {
    envoyes: 0,
    acquittes: 0,
    ignores: 0,
    refus: 0,
    anomalies: 0,
    arret: null,
  };
  if (!isCrmSyncReseauCandidatsEnabled()) return bilan;

  let conflits = 0;
  try {
    const config = configReseau();
    if (!config) {
      bilan.arret = "configuration";
      await alertCrmSync({ kind: "reseau_canal", detail: bilan.arret });
      return bilan;
    }

    // La table d'abord : absente, rien d'autre n'est lu.
    await prisma.crmReseauCandidatSynchro.findFirst({ select: { id: true } });
    const verdicts = await evaluerCandidats(maintenant);
    const file: Envoi[] = [];
    for (const v of verdicts) {
      if (v.genre === "envoi") {
        if (du(v, config.secret, maintenant)) file.push(v);
      } else if (v.genre === "repris") {
        await prisma.crmReseauCandidatSynchro.update({
          where: { id: v.ligne.id },
          data: { remplaceLe: new Date(), remplacePar: v.apporteurId },
        });
      } else if (v.motif === "anomalie" || v.motif === "illisible") bilan.anomalies += 1;
    }

    for (const prevu of file.sort(ordre).slice(0, PLAFOND_ENVOIS)) {
      // Opposition, effacement, essai et étape relus juste avant l'envoi.
      const v = await relire(prevu, maintenant);
      if (!v || !du(v, config.secret, maintenant)) continue;
      const id = await ligneDe(v);
      if (id === null) continue;
      const fiche = v.fiche
        ? { reference_externe: referenceCandidat(id), ...v.fiche }
        : ficheCloture(id);
      const empreinte = empreinteSuiviEtape(fiche, config.secret);
      await prisma.crmReseauCandidatSynchro.update({
        where: { id },
        data: { dernierEssaiLe: new Date(), dernierCode: null },
      });

      const issue = await envoyer(config, id, corpsEtape(fiche, maintenant));
      bilan.envoyes += 1;

      if (issue.genre === "acquitte") {
        await prisma.crmReseauCandidatSynchro.updateMany({
          where: { id, OR: [{ emisLe: null }, { emisLe: { lt: maintenant } }] },
          data: {
            empreinte,
            emisLe: maintenant,
            acquitteLe: new Date(),
            empreinteRefusee: null,
            refuseLe: null,
            dernierCode: issue.code.slice(0, 32),
          },
        });
        bilan.acquittes += 1;
        continue;
      }
      // Un 422 n'efface pas un envoi plus ancien resté sans réponse, que le CRM a peut-être.
      const peutEtreRecu = issue.genre === "refus" && peutAvoirRecu(v.ligne);
      await prisma.crmReseauCandidatSynchro.update({
        where: { id },
        data: {
          dernierCode: peutEtreRecu ? "422_apres_envoi" : issue.code.slice(0, 32),
          ...(issue.genre === "refus" || issue.genre === "ignore"
            ? { empreinteRefusee: empreinte, refuseLe: new Date() }
            : {}),
        },
      });
      if (issue.genre === "ignore") bilan.ignores += 1;
      else if (issue.genre === "conflit") conflits += 1;
      else if (issue.genre === "canal") {
        bilan.arret = issue.code;
        break;
      } else {
        bilan.refus += 1;
        if (bilan.envoyes === 3 && bilan.refus === 3) {
          bilan.arret = "422_en_serie";
          break;
        }
      }
    }
    if (bilan.arret !== null) await alertCrmSync({ kind: "reseau_canal", detail: bilan.arret });
    return bilan;
  } catch (e) {
    const code = (e as { code?: unknown } | null)?.code;
    // Table pas encore migrée (fenêtre app/worker) : sortie propre, journalisée par le worker.
    if (code === "P2021") {
      bilan.arret = "table_absente";
      return bilan;
    }
    bilan.arret =
      e instanceof OppositionsIllisibles
        ? "oppositions_illisibles"
        : typeof code === "string"
          ? code.slice(0, 32)
          : "erreur_interne";
    console.error(`[crm-reseau] prospects, passage interrompu : ${bilan.arret}`);
    await alertCrmSync({ kind: "reseau_canal", nature: "candidats", detail: bilan.arret });
    return bilan;
  } finally {
    for (const [nature, libelle, nombre] of [
      ["refus", "prospects, refus 422", bilan.refus],
      ["conflit", "prospects, conflits 409", conflits],
      ["anomalie", "prospects, anomalies", bilan.anomalies],
      ["ignore", "prospects, ignorés", bilan.ignores],
    ] as const) {
      if (nombre > 0)
        await alertCrmSync({
          kind: "reseau_refus",
          nature: `candidats_${nature}`,
          count: nombre,
          detail: `${libelle} : ${nombre}`,
        });
    }
  }
}
