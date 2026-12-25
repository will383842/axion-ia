/**
 * Courrier à l'APPORTEUR quand un examen d'appel est clos « non retenu » (gabarit propre `apporteur-examen-appel-non-retenu`, SANS `gabaritRepli`,
 * motif `appel-non-retenu`) : les faits, son droit de contester par écrit, la réponse sous trente jours.
 *
 * - JAMAIS de courrier à l'entreprise ; le motif interne n'est jamais lu ici : seuls les FAITS, champ séparé écrit pour
 *   l'apporteur et relu dans l'écran avant l'envoi, partent.
 * - Les faits sont gardés (chiffrés) dans la trace `demande.appel_examen_courrier`, écrite DANS la transaction de
 *   clôture : si le processus meurt après elle, `rejouerCourriersExamen` (appelé par le passage des e-mails d'appel)
 *   envoie ce qui n'est jamais parti. Une clé d'envoi par ligne du journal : aucun doublon, quel que soit le nombre de
 *   rejeux.
 * - Une opposition de l'apporteur retient l'envoi : rien ne part, rien n'est signalé.
 * - Un envoi en échec est signalé une fois à l'équipe (sans donnée personnelle) ; le rejeu continue.
 * Sans `server-only` : tourne dans le worker.
 */
import { decryptPii } from "@/lib/pii-crypto";
import { dechiffrerParole } from "@/lib/chiffrer-parole";
import { prisma } from "@/lib/prisma";
import { alerteInterne } from "@/features/apporteurs-reseau/alerte-interne";
import { dejaEnvoye } from "@/features/apporteurs-reseau/commissions";
import { envoyer } from "@/features/apporteurs-reseau/envois";
import { nomErreurNeutre } from "@/features/apporteurs-reseau/nom-erreur-neutre";

import { ACTION_COURRIER_EXAMEN } from "./courrier-examen-defavorable-pur";

export { ACTION_COURRIER_EXAMEN };
export { FAITS_MAX, FAITS_MIN } from "./courrier-examen-defavorable-pur";
/** Fenêtre du rejeu : au-delà, l'équipe a été signalée depuis longtemps. */
const FENETRE_REJEU_MS = 3 * 86_400_000;
const LOT_REJEU = 50;

export const jobIdCourrierExamen = (ligneId: string): string =>
  `apporteur-examen-non-retenu-${ligneId}`;

export type IssueCourrier = "envoye" | "deja" | "retenu" | "echec";

/** Envoie le courrier. Ne lève jamais : « echec » dit qu'il faut rejouer et signaler. */
export async function envoyerCourrierExamen(e: {
  demandeId: string;
  ligneId: string;
  faits: string;
}): Promise<IssueCourrier> {
  try {
    const jobId = jobIdCourrierExamen(e.ligneId);
    if (await dejaEnvoye(jobId)) return "deja";
    const d = await prisma.teamMemberDemande.findUnique({
      where: { id: e.demandeId },
      select: { apporteurId: true, submissionId: true },
    });
    if (!d?.apporteurId) return "echec";
    const a = await prisma.apporteurReseau.findUnique({
      where: { id: d.apporteurId },
      select: { prenom: true, nom: true, email: true },
    });
    const adresse = a ? (decryptPii(a.email) ?? "").trim() : "";
    if (!a || !adresse) return "echec";
    const s = d.submissionId
      ? await prisma.submission.findUnique({
          where: { id: d.submissionId },
          select: { companyName: true },
        })
      : null;
    const r = await envoyer({
      gabarit: "apporteur-examen-appel-non-retenu",
      destinataire: adresse,
      payload: {
        contactName: [decryptPii(a.prenom), decryptPii(a.nom)].filter(Boolean).join(" "),
        entreprise: s?.companyName?.trim() || "",
        motif: "appel-non-retenu",
        faits: e.faits,
      },
      entityType: "ApporteurReseau",
      entityId: d.apporteurId,
      jobId,
    });
    if (r === "envoye" || r === "en-validation") return "envoye";
    // Opposition ou fiche retirée : le courrier ne part pas, et ce n'est pas une panne.
    return r === "retenu" || r === "fiche-retiree" ? "retenu" : "echec";
  } catch {
    return "echec";
  }
}

/** Prévient l'équipe, une seule fois par ligne : un code et un identifiant, jamais un texte. */
export async function signalerCourrierExamenNonParti(
  demandeId: string,
  ligneId: string,
): Promise<boolean> {
  try {
    const partie = await alerteInterne({
      jobId: `apporteur-examen-courrier-echec-${ligneId}`,
      code: "apporteur_examen_courrier_echec",
      titre: "Courrier d'examen d'appel à envoyer",
      message:
        "Le courrier à l'apporteur après un examen d'appel clos « non retenu » n'est pas parti. Il sera rejoué au passage suivant ; à vérifier dans la console si l'alerte revient.",
      cibleType: "TeamMemberDemande",
      cibleId: demandeId,
      niveau: "important",
      chemin: "apporteurs/commissions",
      maintenant: new Date(),
    });
    return partie || (await dejaEnvoye(`apporteur-examen-courrier-echec-${ligneId}`));
  } catch {
    return false;
  }
}

export interface ResultatRejeuCourriers {
  envoyes: number;
  signales: number;
  /** Noms d'erreurs seulement. */
  echecs: Error[];
}

type DbRejeu = Pick<typeof prisma, "teamMemberEvent">;

/**
 * Rejeu : les traces de la fenêtre dont le courrier n'est jamais parti (ni journal, ni corbeille de validation via
 * `dejaEnvoye`). Au plus `LOT_REJEU` par passage, les plus récentes d'abord.
 */
export async function rejouerCourriersExamen(
  maintenant: Date = new Date(),
  db: DbRejeu = prisma,
  deps: {
    envoyer?: typeof envoyerCourrierExamen;
    signaler?: typeof signalerCourrierExamenNonParti;
  } = {},
): Promise<ResultatRejeuCourriers> {
  const res: ResultatRejeuCourriers = { envoyes: 0, signales: 0, echecs: [] };
  const envoi = deps.envoyer ?? envoyerCourrierExamen;
  const signal = deps.signaler ?? signalerCourrierExamenNonParti;
  let traces: { details: unknown }[];
  try {
    traces = await db.teamMemberEvent.findMany({
      where: {
        action: ACTION_COURRIER_EXAMEN,
        createdAt: {
          gte: new Date(maintenant.getTime() - FENETRE_REJEU_MS),
          // Laisse à l'envoi d'origine le temps d'aboutir.
          lte: new Date(maintenant.getTime() - 5 * 60_000),
        },
      },
      orderBy: { createdAt: "desc" },
      take: LOT_REJEU,
      select: { details: true },
    });
  } catch (e) {
    const n = new Error(`[courrier-examen] rejeu non lu ${nomErreurNeutre(e)}`);
    n.name = nomErreurNeutre(e);
    res.echecs.push(n);
    return res;
  }
  for (const t of traces) {
    const d = (t.details ?? {}) as { demandeId?: unknown; ligneId?: unknown; faits?: unknown };
    if (typeof d.demandeId !== "string" || typeof d.ligneId !== "string") continue;
    if (typeof d.faits !== "string") continue;
    try {
      if (await dejaEnvoye(jobIdCourrierExamen(d.ligneId))) continue;
      const faits = dechiffrerParole(d.faits);
      const issue = await envoi({ demandeId: d.demandeId, ligneId: d.ligneId, faits });
      if (issue === "envoye") res.envoyes += 1;
      else if (issue === "echec") {
        if (await signal(d.demandeId, d.ligneId)) res.signales += 1;
      }
    } catch (e) {
      const n = new Error(`[courrier-examen] rejeu ${nomErreurNeutre(e)}`);
      n.name = nomErreurNeutre(e);
      res.echecs.push(n);
    }
  }
  return res;
}
