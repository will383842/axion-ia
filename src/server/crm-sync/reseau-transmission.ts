/**
 * Envoi au CRM des CONTACTS TRANSMIS par les apporteurs (lot 10-E2). ÉTEINT par défaut.
 *
 * Une ligne de `apporteur_transmissions` = une copie figée = un envoi. Le corps repart à l'octet près
 * avec la même `Idempotency-Key` ; horodatage et signature sont neufs à chaque essai. Un apporteur
 * inconnu ou inactif au CRM n'est pas un refus : réessai espacé, puis équipe prévenue. Au CRM, le
 * contact attend la validation d'une personne (page « À valider ») : aucune fiche n'est créée ici ni là.
 *
 * Ne part rien si un réglage est éteint ou si les retours du CRM ne peuvent pas être reçus. Juste
 * avant chaque envoi : ligne réservée, puis opposition ou demande d'effacement (fiche bloquée ou
 * effacée, registre du site, par adresse et par numéro) relue ; dans ce cas la ligne est close sans
 * envoi, et l'apporteur lit le même texte que pour un envoi. Contrat de l'apporteur terminé : close
 * aussi (`fige_contrat_termine`), copie gardée.
 * Les tables ne sont lues que par `features/apporteurs-reseau/carnet/transmission`.
 *
 * Ne lève JAMAIS. Journal et alertes : compteurs et codes seulement.
 *
 * ⚠️ Destiné au WORKER : aucun `server-only`, même indirect.
 */

import { personneRetenue } from "@/features/apporteurs-reseau/carnet/retours-crm";
import {
  APPORTEUR_ABSENT,
  APPORTEUR_TERMINE,
  clorePourContratTermine,
  corpsDe,
  FIGEE,
  marquerEnvoyee,
  noterEssai,
  reserverEnvoi,
  RETENUE,
  SATURE,
  transmissionsAEnvoyer,
  type TransmissionAEnvoyer,
} from "@/features/apporteurs-reseau/carnet/transmission";

import { alertCrmSync } from "./alerts";
import {
  configReseauTransmission,
  isCrmSyncReseauTransmissionsEnabled,
  type ConfigReseau,
} from "./config";
import { lireBorne, lireEcartes } from "./reseau-apporteur";
import { CHEMIN_RESEAU_TRANSMISSION, entetesReseau } from "./reseau-signature";

export const PLAFOND_TRANSMISSIONS = 20;
export const DELAI_TRANSMISSION_MS = 10_000;
export const BUDGET_TRANSMISSIONS_MS = 60_000;
/** Seuls 200 que le CRM rend pour cette route. */
const REPONSES = ["queued", "noop_idempotent", "opposee"];
const REFUS_DEFINITIFS = [409, 413, 422];
/** 422 qui ne disent rien du contact : l'apporteur manque au CRM, ou n'y est pas actif. */
const MOTIFS_APPORTEUR: Readonly<Record<string, string>> = {
  apporteur_inconnu: `${APPORTEUR_ABSENT}inconnu`,
  apporteur_inactif: `${APPORTEUR_ABSENT}inactif`,
};
/** Au-delà, sans succès, l'équipe est prévenue à chaque essai (une alerte par jour au plus). */
export const DELAI_SIGNALEMENT_MS = 3 * 24 * 60 * 60 * 1000;
const STATUTS_CONNUS = [400, 401, 403, 404, 429, 500, 502, 503, 504];

export interface BilanTransmissions {
  envoyes: number;
  acquittes: number;
  /** Closes sans envoi : opposition ou effacement. */
  retenues: number;
  /** Closes sans envoi : contrat de l'apporteur terminé. */
  terminees: number;
  refus: number;
  /** Code de l'arrêt du passage, ou `null`. */
  arret: string | null;
}

type Issue =
  | { genre: "recu"; status: string }
  | { genre: "fige"; code: string }
  | { genre: "plafond" }
  | { genre: "apporteur_absent"; code: string }
  | { genre: "canal"; code: string };

async function envoyer(config: ConfigReseau, id: string, corps: string): Promise<Issue> {
  try {
    const reponse = await fetch(config.url, {
      method: "POST",
      redirect: "error",
      signal: AbortSignal.timeout(DELAI_TRANSMISSION_MS),
      headers: {
        "Content-Type": "application/json",
        ...entetesReseau({
          secret: config.secret,
          kid: config.kid,
          cle: `site-re:${id}`,
          corps,
          maintenant: new Date(),
          chemin: CHEMIN_RESEAU_TRANSMISSION,
        }),
      },
      body: corps,
    });
    let lu: { status?: unknown; erreur?: unknown } = {};
    if ([200, 422, 429].includes(reponse.status)) {
      try {
        lu = (JSON.parse((await lireBorne(reponse)) ?? "") as typeof lu | null) ?? {};
      } catch {
        lu = {};
      }
    } else await reponse.body?.cancel().catch(() => undefined);

    if (reponse.status === 200) {
      const status = REPONSES.find((r) => r === lu.status);
      return status ? { genre: "recu", status } : { genre: "canal", code: "200_non_conforme" };
    }
    // `plafond` : celui de CET apporteur. Un 429 sans motif vise tout le canal.
    if (reponse.status === 429 && lu.erreur === "plafond") return { genre: "plafond" };
    const motif = reponse.status === 422 ? String(lu.erreur) : "";
    if (Object.hasOwn(MOTIFS_APPORTEUR, motif))
      return { genre: "apporteur_absent", code: MOTIFS_APPORTEUR[motif]! };
    if (REFUS_DEFINITIFS.includes(reponse.status))
      return { genre: "fige", code: String(reponse.status) };
    const code = STATUTS_CONNUS.includes(reponse.status) ? String(reponse.status) : "http_autre";
    return { genre: "canal", code };
  } catch (e) {
    const nom = (e as { name?: unknown } | null)?.name;
    return { genre: "canal", code: nom === "TimeoutError" ? "delai" : "reseau" };
  }
}

async function passer(maintenant: Date, bilan: BilanTransmissions): Promise<void> {
  const config = configReseauTransmission();
  if (!config) {
    bilan.arret = "configuration";
    return;
  }
  bilan.terminees += await clorePourContratTermine(maintenant);
  const lignes: TransmissionAEnvoyer[] = await transmissionsAEnvoyer(maintenant);
  if (lignes.length === 0) return;
  const ecartes = await lireEcartes([...new Set(lignes.map((l) => l.apporteurId))]);
  // Au plafond, ou absents du CRM : leurs autres lignes attendent un passage suivant.
  const enAttente = new Set<string>();
  let signales = 0;
  const debut = Date.now();
  for (const ligne of lignes) {
    if (bilan.envoyes >= PLAFOND_TRANSMISSIONS) break;
    // Pas d'envoi qui pourrait dépasser le budget : le reste part au passage suivant.
    if (Date.now() - debut + DELAI_TRANSMISSION_MS > BUDGET_TRANSMISSIONS_MS) break;
    if (ecartes.has(ligne.apporteurId) || enAttente.has(ligne.apporteurId)) continue;
    const corps = corpsDe(ligne);
    if (!corps) {
      bilan.refus += 1;
      await noterEssai(ligne.id, `${FIGEE}illisible`);
      continue;
    }
    const prise = await reserverEnvoi(ligne, new Date());
    if (!prise) continue;
    if (prise === "terminee") {
      await noterEssai(ligne.id, APPORTEUR_TERMINE);
      bilan.terminees += 1;
      continue;
    }
    const retenue =
      prise === "bloquee" ? "certaine" : await personneRetenue(corps, ligne.interlocuteurId);
    if (retenue) {
      await marquerEnvoyee(ligne.id, RETENUE, new Date(), retenue === "rapprochee");
      bilan.retenues += 1;
      continue;
    }

    const issue = await envoyer(config, ligne.id, corps);
    bilan.envoyes += 1;
    if (issue.genre === "recu") {
      await marquerEnvoyee(ligne.id, issue.status, new Date());
      bilan.acquittes += 1;
    } else if (issue.genre === "fige") {
      await noterEssai(ligne.id, `${FIGEE}${issue.code}`);
      bilan.refus += 1;
    } else if (issue.genre === "plafond") {
      await noterEssai(ligne.id, "429");
      enAttente.add(ligne.apporteurId);
    } else if (issue.genre === "apporteur_absent") {
      await noterEssai(ligne.id, issue.code);
      enAttente.add(ligne.apporteurId);
      if (maintenant.getTime() - ligne.creeLe.getTime() >= DELAI_SIGNALEMENT_MS) signales += 1;
    } else {
      // Un 429 ici est sans motif : noté à part du plafond, qui attend bien plus.
      await noterEssai(ligne.id, issue.code === "429" ? SATURE : issue.code);
      bilan.arret = issue.code;
      break;
    }
  }
  if (signales > 0) {
    await alertCrmSync({
      kind: "reseau_refus",
      nature: "transmission_apporteur_absent",
      count: signales,
      detail: `apporteurs inconnus ou inactifs au CRM, contacts en attente depuis plus de 3 jours : ${signales}`,
    });
  }
}

export async function balayerTransmissionsReseau(maintenant: Date): Promise<BilanTransmissions> {
  const bilan: BilanTransmissions = {
    envoyes: 0,
    acquittes: 0,
    retenues: 0,
    terminees: 0,
    refus: 0,
    arret: null,
  };
  // Réglages AVANT toute lecture.
  if (!isCrmSyncReseauTransmissionsEnabled()) return bilan;

  try {
    await passer(maintenant, bilan);
  } catch (e) {
    const code = (e as { code?: unknown } | null)?.code;
    // Table ou colonne pas encore migrée (fenêtre app/worker) : sortie propre.
    if (code === "P2021" || code === "P2022") bilan.arret = "table_absente";
    else bilan.arret = typeof code === "string" ? code.slice(0, 32) : "erreur_interne";
  }
  if (
    bilan.envoyes > 0 ||
    bilan.refus > 0 ||
    bilan.retenues > 0 ||
    bilan.terminees > 0 ||
    bilan.arret !== null
  ) {
    console.warn(
      `[crm-reseau] contacts transmis : ${bilan.acquittes} reçu(s) sur ${bilan.envoyes} envoi(s), ` +
        `${bilan.retenues} retenu(s), ${bilan.terminees} clos (contrat terminé), ${bilan.refus} figé(s), arrêt ${bilan.arret ?? "aucun"}`,
    );
  }
  // 404 : canal éteint côté CRM, la ligne attend sans alerte.
  if (bilan.arret !== null && bilan.arret !== "404" && bilan.arret !== "table_absente") {
    await alertCrmSync({
      kind: "reseau_canal",
      nature: "transmissions_canal",
      detail: bilan.arret,
    });
  }
  if (bilan.refus > 0) {
    await alertCrmSync({
      kind: "reseau_refus",
      nature: "transmission_figee",
      count: bilan.refus,
      detail: `contacts transmis figés (refus du CRM ou copie illisible) : ${bilan.refus}`,
    });
  }
  return bilan;
}
