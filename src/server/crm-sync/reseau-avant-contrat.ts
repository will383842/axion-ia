/**
 * Ce que dit la fiche de suivi d'un apporteur au CRM (ADR 0051 § m) : contrat envoyé, contrat
 * signé, contresigné, clôture. Lecture seule. Seul fichier du canal autorisé à lire les étapes du
 * tunnel apporteur ; appelé par le seul émetteur (`reseau-apporteur.ts`), à la préparation puis
 * JUSTE AVANT chaque envoi. Une lecture en échec LÈVE : rien ne part.
 *
 * - « Informé » : contrat signé par lui, formulaire rempli, ou page de son espace ouverte (journal
 *   des visites), à partir de la date de publication de la mention.
 * - Jamais envoyé : part seulement « contrat envoyé » ou « contrat signé » (le contresigné, lui,
 *   toujours), informé, non opposé (hors contrat en cours), pas un essai, avec une adresse.
 * - Opposé sous contrat en cours : la fiche part, jamais avec son nom.
 * - Clôture (opposition avant contrat, effacement, essai) : seulement si le CRM a déjà accusé une
 *   empreinte ; noms à `null`, jamais la clé `empreintes`.
 */

import { idsDossiersEssai } from "@/features/apporteurs-reseau/dossiers-essai-lecture";
import { lireResumesDossiers } from "@/features/commercial-application/etape-apporteur-liste";
import { estApporteur } from "@/lib/commercial-application/est-apporteur";
import {
  etapeDuSuivi,
  type DossierApporteurResume,
} from "@/lib/commercial-application/etape-suivi-apporteur";
import {
  etapePourCrm,
  statutPourCrm,
  type EtapeCrm,
} from "@/lib/commercial-application/etapes-crm";
import { ORIGINE_CANDIDATURE_OFFRE, ORIGINE_SAISIE_MANUELLE } from "@/lib/contact/accuse-attendu";
import { decryptPii, PII_DECRYPT_PLACEHOLDER } from "@/lib/pii-crypto";
import { prisma } from "@/lib/prisma";
import { empreinteFiche } from "@/lib/security/empreinte-fiche";
import { estStatutJuridique } from "@/lib/statut-juridique";
import { empreinteSha256 } from "@/server/newsletter/exports";

import {
  dateInformesDepuis,
  isCrmSyncReseauEtapesEnabled,
  isCrmSyncReseauNomsEnabled,
  isCrmSyncReseauNomsRetraitEnabled,
} from "./config";
import type { FicheEtape } from "./instantane-etape";

/** Une fiche que nous avons créée nous-mêmes ne prouve pas que la personne a lu la mention. */
export const ORIGINES_SANS_INFORMATION: ReadonlySet<string> = new Set([
  ORIGINE_SAISIE_MANUELLE,
  ORIGINE_CANDIDATURE_OFFRE,
  "rendez-vous-apporteur",
]);
export const EMPREINTES_MAX = 5;

export type MotifContrat =
  "non_informe" | "sans_adresse" | "illisible" | "anomalie" | "essai" | "opposition" | "hors";

/** `etape` : celle où la console range la personne (lue par le bilan, pas par l'envoi). */
export type Verdict = { etape: EtapeCrm } &
  /** Corps élargi à envoyer ; `cloture` : jamais renvoyé périodiquement. */
  (
    | { genre: "etape"; fiche: FicheEtape; cloture: boolean }
    /** Contresigné déjà connu du CRM sans empreinte : la photo à six clés continue, inchangée. */
    | { genre: "photo" }
    | { genre: "rien"; motif: MotifContrat; clotureDue?: boolean }
  );

export interface Connu {
  /** Un envoi a déjà été tenté, accusé ou non. La photo, elle, exige un accusé (l'émetteur). */
  tente: boolean;
  /** Le CRM a accusé un message portant une empreinte d'adresse. */
  empreinte: boolean;
}

export const etapesActives = (): boolean => isCrmSyncReseauEtapesEnabled();

/** Une page de dossiers NON contresignés (identifiants seulement). */
export async function pageAvantContrat(apres: string | null, taille: number): Promise<string[]> {
  const lignes = await prisma.apporteurReseau.findMany({
    where: { signeParSocieteAt: null, ...(apres ? { id: { gt: apres } } : {}) },
    select: { id: true },
    orderBy: { id: "asc" },
    take: taille,
  });
  return lignes.map((l) => l.id);
}

export const jourParis = (d: Date): string | null =>
  Number.isNaN(d.getTime())
    ? null
    : new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris" }).format(d);

/** Jamais de date inventée : inconnue ou future, `null`. */
export function jourPasse(d: Date | null | undefined, maintenant: Date): string | null {
  return d && d.getTime() <= maintenant.getTime() ? jourParis(d) : null;
}

export function lire(valeur: string | null, aad?: string): string | null {
  if (!valeur) return null;
  try {
    const clair = decryptPii(valeur, aad ? { aad } : undefined);
    return clair && clair !== PII_DECRYPT_PLACEHOLDER ? clair : null;
  } catch {
    return null;
  }
}

export function typeDe(forme: string | null): FicheEtape["type"] | null {
  if (!forme) return "inconnu";
  if (!estStatutJuridique(forme)) return null;
  return forme !== "micro_entrepreneur" && forme !== "entrepreneur_individuel"
    ? "societe"
    : "particulier";
}

/** La personne a-t-elle pu lire la mention, depuis la date de publication ? */
async function informes(
  fiches: ReadonlyArray<{ id: string; emailHash: string; signeParApporteurAt: Date | null }>,
  adresses: ReadonlyMap<string, readonly string[]>,
): Promise<Set<string>> {
  const depuis = dateInformesDepuis();
  const resultat = new Set<string>();
  if (!depuis) return resultat;
  const restants = fiches.filter((f) => {
    if (f.signeParApporteurAt && f.signeParApporteurAt >= depuis) resultat.add(f.id);
    return !resultat.has(f.id);
  });
  if (restants.length === 0) return resultat;
  // Son espace ouvert : chaque page dont l'ouverture est notée montre l'information (layout de
  // l'espace). Le journal n'écrit rien pour la vue console ; échecs, demandes de lien et
  // déconnexions sont d'autres événements. Strict : robot, aperçu de lien ou appareil non reconnu
  // (dont le détail retiré après 12 mois) ne comptent pas. Ni une visite d'une SEULE page : un
  // filtre de messagerie qui ouvre le lien reçu n'en ouvre qu'une (`nombre` : pages vues).
  const visites = await prisma.apporteurConnexion.findMany({
    where: {
      apporteurId: { in: restants.map((f) => f.id) },
      evenement: "ouverture",
      automatique: false,
      appareil: { in: ["telephone", "tablette", "ordinateur"] },
      debutAt: { gte: depuis },
      nombre: { gte: 2 },
    },
    select: { apporteurId: true },
    distinct: ["apporteurId"],
  });
  for (const v of visites) resultat.add(v.apporteurId);
  const hashs = restants.flatMap((f) => adresses.get(f.id) ?? []);
  if (hashs.length === 0) return resultat;
  const formulaires = await prisma.submission.findMany({
    where: { contactEmailHash: { in: hashs }, submittedAt: { gte: depuis } },
    select: { contactEmailHash: true, details: true },
  });
  const informees = new Set(
    formulaires
      .filter((s) => {
        const origine = (s.details as Record<string, unknown> | null)?.["origine"];
        return (
          estApporteur(s.details) &&
          !(typeof origine === "string" && ORIGINES_SANS_INFORMATION.has(origine))
        );
      })
      .map((s) => s.contactEmailHash),
  );
  for (const f of restants)
    if ((adresses.get(f.id) ?? []).some((h) => informees.has(h))) resultat.add(f.id);
  return resultat;
}

/**
 * Le verdict de chaque apporteur de `connus`. N'écrit rien. `aBlanc` : le bilan de la console juge
 * comme si les étapes étaient allumées ; l'envoi ne le passe jamais.
 */
export async function evaluerEtapes(
  connus: ReadonlyMap<string, Connu>,
  maintenant: Date,
  aBlanc = false,
): Promise<Map<string, Verdict>> {
  const resultat = new Map<string, Verdict>();
  if (!(aBlanc || isCrmSyncReseauEtapesEnabled()) || connus.size === 0) return resultat;
  const ids = [...connus.keys()];

  const fiches = await prisma.apporteurReseau.findMany({
    where: { id: { in: ids } },
    select: {
      id: true,
      statut: true,
      signeParSocieteAt: true,
      signeParApporteurAt: true,
      resilieAt: true,
      effaceLe: true,
      statutJuridique: true,
      emailHash: true,
      email: true,
      prenom: true,
      nom: true,
    },
  });
  const changements = await prisma.apporteurChangementEmail.findMany({
    where: { apporteurId: { in: ids }, statut: "confirmee" },
    select: { id: true, apporteurId: true, ancienEmail: true, ancienEmailHash: true },
  });
  const hashs = new Map<string, string[]>(fiches.map((f) => [f.id, [f.emailHash]]));
  for (const c of changements)
    if (c.ancienEmailHash) hashs.get(c.apporteurId)?.push(c.ancienEmailHash);
  const tousHashs = [...hashs.values()].flat();
  const oppositions = await prisma.emailOpposition.findMany({
    where: { emailHash: { in: tousHashs } },
    select: { emailHash: true, effacementDemandeLe: true },
  });
  const empreintesFiche = new Map(ids.map((i) => [i, empreinteFiche("ApporteurReseau", i)]));
  const interdites = await prisma.empreinteInterdite.findMany({
    where: { empreinte: { in: [...tousHashs, ...empreintesFiche.values()] }, leveeLe: null },
    select: { empreinte: true, nature: true },
  });
  const interdit = new Set(interdites.map((i) => i.empreinte));
  const efface = new Set(
    interdites.filter((i) => i.nature === "effacement").map((i) => i.empreinte),
  );
  const resiliations = new Map(
    (
      await prisma.apporteurResiliation.findMany({
        where: { apporteurId: { in: ids } },
        select: { apporteurId: true, fondement: true, effetLe: true, executeeAt: true },
      })
    ).map((r) => [r.apporteurId, r]),
  );
  const retraits = new Map(
    (
      await prisma.apporteurReseauRetrait.findMany({
        where: { remisLe: null, apporteurId: { in: ids } },
        select: { apporteurId: true, retireAt: true },
      })
    ).map((r) => [r.apporteurId, r.retireAt]),
  );
  const resumes: Map<string, DossierApporteurResume> = await lireResumesDossiers(ids);
  const essais = await idsDossiersEssai(ids);
  const informesIds = await informes(fiches, hashs);

  for (const f of fiches) {
    const connu = connus.get(f.id)!;
    const resume = resumes.get(f.id);
    if (!resume) continue;
    const contresigne = f.signeParSocieteAt !== null;
    const enCours = contresigne && f.statut === "signe";
    const resilie = f.statut === "resilie";

    const miennes = oppositions.filter((o) => hashs.get(f.id)!.includes(o.emailHash));
    const marques = miennes.flatMap((o) => (o.effacementDemandeLe ? [o.effacementDemandeLe] : []));
    const effacement =
      f.effaceLe !== null ||
      marques.length > 0 ||
      efface.has(empreintesFiche.get(f.id)!) ||
      hashs.get(f.id)!.some((h) => efface.has(h));
    const oppose =
      miennes.length > 0 ||
      interdit.has(empreintesFiche.get(f.id)!) ||
      hashs.get(f.id)!.some((h) => interdit.has(h));
    const essai = essais.has(f.id);
    const cloture = effacement || essai || (oppose && !enCours && !resilie);
    let etape: EtapeCrm = etapePourCrm(etapeDuSuivi({ dossier: resume }, maintenant), false);
    const etapeConsole: EtapeCrm = effacement && enCours ? "suspendu" : etape;
    const motifHors: MotifContrat = essai ? "essai" : effacement || oppose ? "opposition" : "hors";
    // `clotureDue` : un envoi a été tenté et ce passage n'en dira pas la fin (l'émetteur n'alerte
    // que si le CRM ne l'a jamais accusé). Un contresigné passe, lui, par la photo.
    const rien = (motif: MotifContrat, clotureDue = false) =>
      resultat.set(f.id, {
        genre: "rien",
        motif,
        etape: etapeConsole,
        ...(clotureDue && connu.tente && !contresigne ? { clotureDue: true } : {}),
      });
    const photo = () => resultat.set(f.id, { genre: "photo", etape: etapeConsole });

    // Clôture ou dossier d'essai jamais porté au CRM avec une empreinte : rien à dire.
    if (cloture && !connu.empreinte) {
      // Contresigné déjà connu sans empreinte : la photo à six clés (et ses retraits) continue.
      if (contresigne && connu.tente) photo();
      else rien(motifHors, true);
      continue;
    }

    const email = lire(f.email);
    const prenom = lire(f.prenom);
    const nom = lire(f.nom);
    if (!cloture && !f.effaceLe && (email === null || prenom === null || nom === null)) {
      rien("illisible");
      continue;
    }

    if (cloture) {
      if (effacement && enCours) etape = "suspendu";
      else if (resilie) etape = "termine";
      else etape = essai && contresigne ? "termine" : "sans_suite";
    }

    // Opposée et jamais envoyée : elle ne part pas, contrat terminé compris (ADR 0051 § m). Seul
    // le contrat en cours fait exception, sans son nom. La photo à six clés déjà connue continue.
    if (!cloture && !connu.empreinte && oppose && !enCours) {
      if (contresigne && connu.tente) photo();
      else rien("opposition");
      continue;
    }

    if (!cloture && !connu.empreinte) {
      // Jamais envoyé : un non contresigné ne part que pour un contrat envoyé ou signé.
      if (!contresigne && etape !== "contrat_envoye" && etape !== "contrat_signe") {
        rien("hors", etape === "sans_suite" || etape === "termine");
        continue;
      }
      if (!informesIds.has(f.id)) {
        if (contresigne && connu.tente) photo();
        else rien("non_informe");
        continue;
      }
    }

    const type = typeDe(f.statutJuridique);
    if (type === null || (contresigne && type === "inconnu")) {
      rien("anomalie");
      continue;
    }

    // Dates du contrat : mêmes règles que la photo (préavis 11.1 : veille de l'effet).
    // Un essai clos pendant un préavis n'annonce pas une fin à venir (comme `photoRetiree`).
    const resiliation = resiliations.get(f.id);
    const effet = !contresigne
      ? null
      : resilie
        ? f.resilieAt
        : resiliation && !resiliation.executeeAt && etape !== "termine"
          ? resiliation.effetLe
          : null;
    let finLe = effet ? jourParis(effet) : null;
    if (finLe && resiliation?.fondement === "11.1") {
      finLe = new Date(Date.parse(finLe) - 86_400_000).toISOString().slice(0, 10);
    }
    const signeLe = contresigne ? jourParis(f.signeParSocieteAt!) : null;
    // Mêmes refus que `photoApporteur` : on ne devine pas qu'un contrat daté « fini » est actif.
    const incoherent =
      (enCours && (resiliation ? resiliation.executeeAt : f.resilieAt)) ||
      (resilie && !f.resilieAt) ||
      (finLe && signeLe && finLe < signeLe);
    if (!cloture && incoherent) {
      rien("anomalie");
      continue;
    }

    const marqueLe = marques.sort((a, b) => b.getTime() - a.getTime())[0] ?? f.effaceLe;
    const etapeLe: Record<EtapeCrm, () => string | null> = {
      prospect: () => null,
      rendez_vous: () => null,
      contrat_envoye: () => jourPasse(resume.contratEnvoyeLe, maintenant),
      contrat_signe: () => jourPasse(f.signeParApporteurAt, maintenant),
      actif: () => jourPasse(f.signeParSocieteAt, maintenant),
      suspendu: () => jourPasse(marqueLe, maintenant),
      termine: () => (finLe && finLe <= jourParis(maintenant)! ? finLe : null),
      sans_suite: () => jourPasse(retraits.get(f.id), maintenant),
    };

    const fiche: FicheEtape = {
      reference_externe: `site:apporteur:${f.id}`,
      type,
      statut: statutPourCrm(etape),
      contrat_signe_le: signeLe,
      contrat_fin_le: finLe,
      etape,
      etape_le: etapeLe[etape](),
    };

    if (!cloture) {
      // Aucune adresse connue : la personne ne part pas (une clôture, elle, n'en porte pas).
      const adresses = [
        email,
        ...changements
          .filter((c) => c.apporteurId === f.id)
          .map((c) => lire(c.ancienEmail, `changement-email:${c.id}:ancien`)),
      ].filter((a): a is string => !!a && a.includes("@"));
      if (email === null || !email.includes("@")) {
        rien("sans_adresse");
        continue;
      }
      fiche.empreintes = [...new Set(adresses.map(empreinteSha256))].slice(0, EMPREINTES_MAX);
    }

    if (isCrmSyncReseauNomsRetraitEnabled() || cloture) {
      fiche.prenom = null;
      fiche.nom = null;
    } else if (isCrmSyncReseauNomsEnabled() && oppose) {
      // `null` et non l'absence : la fiche candidat remplacée a pu porter son nom.
      fiche.prenom = null;
      fiche.nom = null;
    } else if (isCrmSyncReseauNomsEnabled() && informesIds.has(f.id)) {
      fiche.prenom = prenom;
      fiche.nom = nom;
    }

    resultat.set(f.id, { genre: "etape", fiche, cloture, etape });
  }
  return resultat;
}
