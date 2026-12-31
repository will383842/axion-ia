/**
 * Suite d'accueil (lot 11-C2, W-P1-15b) : UN e-mail d'information, une semaine après la
 * contresignature. Étape du passage quotidien, éteinte par `APPORTEUR_SUITE_ACCUEIL_ENABLED`.
 *
 * Ce qui tient sans migration, dans la table `settings` (aucune donnée personnelle) :
 *   · la PÉRIODE d'allumage (`depuis`, `dernierPassage`) : seuls les contrats contresignés APRÈS le
 *     premier passage allumé sont concernés, donc rien de rétroactif. Un trou de plus de trois jours
 *     (réglage éteint, worker arrêté) fait repartir la période ;
 *   · une MARQUE par apporteur, posée AVANT l'envoi (clé unique : deux passages ne peuvent pas la
 *     prendre tous les deux) : jamais deux fois le même e-mail, même après une purge du journal.
 *
 * Rien à une personne résiliée (ou dont la résiliation est notifiée), refusée, retirée, effacée, ni
 * à un dossier d'essai ; l'opposition est lue à la mise en file et au départ du worker.
 */

import { prisma } from "@/lib/prisma";
import { decryptPii } from "@/lib/pii-crypto";

import { dejaEnvoye } from "../commissions";
import { lireAvenantEnregistre } from "../avenant/depot";
import { departDepuisDossier } from "../depart-six-mois";
import { idsApporteursHorsEssai } from "../dossiers-essai-lecture";
import { envoyer } from "../envois";
import { avenantEnVigueur, versionAuMoins } from "../regle-attribution";
import { retraitDe } from "../retrait";

const JOUR_MS = 86_400_000;
/** Envoi à partir du 7e jour, abandonné après le 14e : jamais un « accueil » des semaines après. */
export const DELAI_ACCUEIL_JOURS = 7;
export const DERNIER_JOUR_ACCUEIL = 14;
const TROU_MAXIMAL_MS = 3 * JOUR_MS;

export const CLE_PERIODE_ACCUEIL = "apporteurs.suite_accueil.periode";
export const cleMarqueAccueil = (apporteurId: string) =>
  `apporteurs.suite_accueil.envoye.${apporteurId}`;
export const jobIdAccueil = (apporteurId: string) => `apporteur-accueil-${apporteurId}`;

/** Jours de CALENDRIER à Paris entre deux instants. */
export function joursParis(de: Date, a: Date): number {
  const jour = (d: Date) => Date.parse(d.toLocaleDateString("en-CA", { timeZone: "Europe/Paris" }));
  return Math.round((jour(a) - jour(de)) / JOUR_MS);
}

/** Lit et prolonge la période d'allumage ; en ouvre une neuve après un trou. */
async function debutDePeriode(maintenant: Date): Promise<Date> {
  const ligne = await prisma.setting.findUnique({ where: { key: CLE_PERIODE_ACCUEIL } });
  const v = (ligne?.value ?? null) as { depuis?: string; dernierPassage?: string } | null;
  const depuis = Date.parse(v?.depuis ?? "");
  const dernier = Date.parse(v?.dernierPassage ?? "");
  const continue_ =
    Number.isFinite(depuis) &&
    Number.isFinite(dernier) &&
    maintenant.getTime() - dernier <= TROU_MAXIMAL_MS;
  const debut = continue_ ? new Date(depuis) : maintenant;
  const value = { depuis: debut.toISOString(), dernierPassage: maintenant.toISOString() };
  await prisma.setting.upsert({
    where: { key: CLE_PERIODE_ACCUEIL },
    create: { key: CLE_PERIODE_ACCUEIL, value },
    update: { value },
  });
  return debut;
}

/** Un e-mail, quel qu'il soit, à cette personne dans les 24 dernières heures ? */
async function dejaUnEmailAujourdhui(
  apporteurId: string,
  adresse: string,
  maintenant: Date,
): Promise<boolean> {
  const n = await prisma.emailLog.count({
    where: {
      createdAt: { gt: new Date(maintenant.getTime() - JOUR_MS) },
      status: { not: "failed" },
      OR: [{ recipient: adresse }, { entityType: "ApporteurReseau", entityId: apporteurId }],
    },
  });
  return n > 0;
}

/** Une marque « à reprendre » : rien n'était parti, le passage suivant peut la prendre. */
const A_REPRENDRE = { aReprendre: true };

async function dejaMarque(apporteurId: string): Promise<boolean> {
  const l = await prisma.setting.findUnique({ where: { key: cleMarqueAccueil(apporteurId) } });
  return l !== null && (l.value as { aReprendre?: boolean } | null)?.aReprendre !== true;
}

/** Prend la marque ; `false` si un autre passage l'a prise. */
async function marquer(apporteurId: string, maintenant: Date): Promise<boolean> {
  const key = cleMarqueAccueil(apporteurId);
  const value = { le: maintenant.toISOString() };
  const reprise = await prisma.setting.updateMany({
    where: { key, value: { equals: A_REPRENDRE } },
    data: { value },
  });
  if (reprise.count === 1) return true;
  try {
    await prisma.setting.create({ data: { key, value } });
    return true;
  } catch (err) {
    if ((err as { code?: unknown } | null)?.code === "P2002") return false;
    throw err;
  }
}

/** Rend le nombre d'e-mails mis en file (ou gardés pour validation). */
export async function etapeSuiteAccueil(maintenant: Date): Promise<number> {
  const debut = await debutDePeriode(maintenant);
  const candidats = await prisma.apporteurReseau.findMany({
    where: {
      statut: "signe",
      refuseAt: null,
      resilieAt: null,
      effaceLe: null,
      signeParSocieteAt: {
        gt: new Date(
          Math.max(debut.getTime(), maintenant.getTime() - (DERNIER_JOUR_ACCUEIL + 1) * JOUR_MS),
        ),
      },
    },
    select: {
      id: true,
      prenom: true,
      email: true,
      signeParSocieteAt: true,
      signatureApporteur: true,
    },
    orderBy: { signeParSocieteAt: "asc" },
  });
  const horsEssai = await idsApporteursHorsEssai(candidats.map((c) => c.id));
  let envoyes = 0;
  for (const a of candidats) {
    const signe = a.signeParSocieteAt;
    if (!signe || !horsEssai.has(a.id)) continue;
    const jours = joursParis(signe, maintenant);
    if (jours < DELAI_ACCUEIL_JOURS || jours > DERNIER_JOUR_ACCUEIL) continue;
    const jobId = jobIdAccueil(a.id);
    if (await dejaEnvoye(jobId)) continue;
    // Marque déjà posée (envoyé, gardé ou retenu) : la personne n'est plus jamais reprise.
    if (await dejaMarque(a.id)) continue;
    if (await retraitDe(a.id)) continue;
    if (await prisma.apporteurResiliation.findUnique({ where: { apporteurId: a.id } })) continue;
    const adresse = decryptPii(a.email)?.trim();
    if (!adresse || adresse.toLowerCase().endsWith("@erased.local")) continue;
    // Déjà écrit aujourd'hui : on revient demain (la fenêtre court jusqu'au 14e jour).
    if (await dejaUnEmailAujourdhui(a.id, adresse, maintenant)) continue;
    // Le contrat en vigueur décide de la phrase sur la réservation (`donnees.ts` n'est pas importable
    // par le worker : même calcul, avec les mêmes fonctions).
    const avenant = avenantEnVigueur(await lireAvenantEnregistre(a.id), maintenant);
    if (!(await marquer(a.id, maintenant))) continue;
    const r = await envoyer({
      gabarit: "apporteur-accueil",
      destinataire: adresse,
      payload: {
        contactName: decryptPii(a.prenom) ?? "",
        dateContreSignature: signe.toLocaleDateString("fr-FR", {
          day: "numeric",
          month: "long",
          year: "numeric",
          timeZone: "Europe/Paris",
        }),
        departSixMois: departDepuisDossier({
          contratDepuis2_8: versionAuMoins(a.signatureApporteur, "2.8"),
          contratSigne2_11: versionAuMoins(a.signatureApporteur, "2.11", avenant),
        }),
      },
      entityType: "ApporteurReseau",
      entityId: a.id,
      jobId,
    });
    if (r === "indisponible") {
      // Rien n'est parti : la marque est rendue, le passage de demain réessaie.
      await prisma.setting.update({
        where: { key: cleMarqueAccueil(a.id) },
        data: { value: A_REPRENDRE },
      });
    } else if (r === "envoye" || r === "en-validation") {
      envoyes += 1;
    }
  }
  return envoyes;
}
