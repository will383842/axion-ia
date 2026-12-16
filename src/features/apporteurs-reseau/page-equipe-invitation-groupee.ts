/**
 * [CON-2c] Envoi groupé des invitations à créer sa page : cases cochées dans la liste, au plus 50 par envoi,
 * étalés d'un message toutes les 6 minutes (10 par heure) pour ne pas retarder les autres e-mails du site.
 *
 * Sans `server-only` ni `next/*` : logique pure autour de `envoyerInvitationPage` (qui reste l'unique chemin d'envoi).
 */
import {
  eligibiliteInvitationPage,
  envoyerInvitationPage,
  noterInvitationRang0,
} from "./page-equipe-invitation";

import type { MotifSansInvitation } from "./page-equipe-invitation-motifs";

export const MAX_SELECTION = 50;
/** Écart entre deux envois : 6 minutes = 10 par heure. */
export const ECART_GROUPE_MS = 6 * 60 * 1000;

export type MotifEcarte = "refus" | "resiliation" | "page_demandee" | "opposition" | "autre";

/** Lettres des motifs, dans l'ordre d'affichage. */
const MOTIFS: ReadonlyArray<{ cle: MotifEcarte; lettre: string; phrase: string }> = [
  { cle: "refus", lettre: "a", phrase: "ne souhaite pas de page" },
  { cle: "resiliation", lettre: "b", phrase: "résiliation notifiée" },
  { cle: "page_demandee", lettre: "c", phrase: "page déjà demandée" },
  { cle: "opposition", lettre: "d", phrase: "opposition aux e-mails" },
  { cle: "autre", lettre: "e", phrase: "dossier non invitable" },
];

export function motifEcarte(m: MotifSansInvitation | "opposition"): MotifEcarte {
  switch (m) {
    case "refus":
      return "refus";
    case "preavis":
    case "retire":
      return "resiliation";
    case "page_demandee":
    case "brouillon":
      return "page_demandee";
    case "opposition":
      return "opposition";
    default:
      return "autre";
  }
}

export interface BilanSelection {
  readonly programmees: number;
  readonly derniereAt: Date | null;
  readonly ecartes: Readonly<Record<MotifEcarte, number>>;
}

export type ResultatSelection = { ok: true; bilan: BilanSelection } | { ok: false; erreur: string };

function heureParis(d: Date): string {
  const p = new Intl.DateTimeFormat("fr-FR", {
    timeZone: "Europe/Paris",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(d);
  const get = (t: string) => p.find((x) => x.type === t)?.value ?? "00";
  return `${get("hour")}h${get("minute")}`;
}

export function messageSelection(b: BilanSelection): string {
  const n = b.programmees;
  const tete =
    n === 0
      ? "Aucune invitation programmée."
      : `${n} invitation${n > 1 ? "s" : ""} programmée${n > 1 ? "s" : ""}. La dernière partira vers ${heureParis(b.derniereAt!)}.`;
  const total = Object.values(b.ecartes).reduce((s, v) => s + v, 0);
  if (total === 0) return tete;
  const details = MOTIFS.filter((m) => b.ecartes[m.cle] > 0)
    .map((m) => `${m.phrase} (${m.lettre})`)
    .join(", ");
  return `${tete} ${total} personne${total > 1 ? "s" : ""} écartée${total > 1 ? "s" : ""} : ${details}.`;
}

/**
 * Invite chaque personne éligible de la sélection ; la n-ième part avec n × 6 minutes de retard.
 * Seule une invitation réellement mise en file prend un rang : une personne écartée ne retarde personne.
 */
export async function inviterSelection(
  ids: readonly string[],
  admin: { userId: string },
  maintenant: Date,
): Promise<ResultatSelection> {
  const uniques = [...new Set(ids)];
  if (uniques.length === 0) return { ok: false, erreur: "Aucune personne cochée." };
  if (uniques.length > MAX_SELECTION) {
    return { ok: false, erreur: `${MAX_SELECTION} au plus.` };
  }
  const ecartes: Record<MotifEcarte, number> = {
    refus: 0,
    resiliation: 0,
    page_demandee: 0,
    opposition: 0,
    autre: 0,
  };
  const ecarter = (m: MotifSansInvitation | "opposition") => {
    ecartes[motifEcarte(m)] += 1;
  };
  let rang = 0;
  let derniereAt: Date | null = null;
  for (const apporteurId of uniques) {
    const eligible = await eligibiliteInvitationPage(apporteurId);
    if (!eligible.ok) {
      ecarter(eligible.motif);
      continue;
    }
    const delaiMs = rang * ECART_GROUPE_MS;
    const r = await envoyerInvitationPage({
      apporteurId,
      variante: "invitation",
      rappel: 0,
      maintenant,
      delaiMs,
    });
    if (typeof r === "string") {
      ecarter(r);
      continue;
    }
    await noterInvitationRang0({
      apporteurId,
      variante: "invitation",
      source: "groupe",
      jobId: r.jobId,
      resultat: r.resultat,
      enfileeAt: maintenant,
      parId: admin.userId,
    }).catch(() => undefined);
    if (r.resultat === "envoye") {
      derniereAt = new Date(maintenant.getTime() + delaiMs);
      rang += 1;
    } else if (r.resultat === "retenu") ecarter("opposition");
    else ecarter("non_signe");
  }
  return { ok: true, bilan: { programmees: rang, derniereAt, ecartes } };
}
