/**
 * État de publication d'une fiche approuvée (PUB-VIS) — LECTURE SEULE.
 *
 * Le worker `content-publish` peut reporter un job (plafond du jour, fenêtre, porte) :
 * la fiche quitte alors la liste « en attente » sans rien dire. Cette fonction lit le
 * job BullMQ `publish-<id>` et dit où il en est. Aucune écriture, ni file ni base.
 *
 * Module SANS « use server » : l'appelant (écran admin) garde l'accès réservé aux admins.
 */
import { avecDelai, getPublishQueue } from "@/server/content-gen/publication/enfiler-publication";

export type EtatPublicationCode =
  "en_file" | "reportee" | "en_cours" | "echouee" | "absente" | "inconnu";

export interface EtatPublication {
  readonly etat: EtatPublicationCode;
  readonly reporteeJusqua?: Date;
  readonly motif?: string;
}

const MOTIF_REPORT_COURT = "nouvelle tentative ou pause d'urgence, reprise sous une heure";
const MOTIF_REPORT =
  "plafond du jour atteint ou hors plage de publication (reprise au prochain 8 h, heure de Paris)";

function heureParis(d: Date): number {
  const h = new Intl.DateTimeFormat("fr-FR", {
    timeZone: "Europe/Paris",
    hour: "numeric",
    hour12: false,
  })
    .formatToParts(d)
    .find((p) => p.type === "hour")?.value;
  return parseInt(h ?? "0", 10) % 24;
}

/** Prochain 8 h Paris, même calcul que le worker (par heures pleines). */
export function prochain8hParis(now: Date = new Date()): Date {
  const h = heureParis(now);
  const heures = h < 8 ? 8 - h : 24 - h + 8;
  return new Date(now.getTime() + heures * 3_600_000);
}

interface JobLu {
  readonly processedOn?: number;
  readonly delay?: number;
  readonly failedReason?: string;
  getState(): Promise<string>;
}

export async function etatPublication(
  reviewQueueIds: ReadonlyArray<string>,
): Promise<Map<string, EtatPublication>> {
  const sortie = new Map<string, EtatPublication>();
  const queue = getPublishQueue();
  if (!queue) {
    for (const id of reviewQueueIds) sortie.set(id, { etat: "inconnu" });
    return sortie;
  }
  await Promise.all(
    reviewQueueIds.map(async (id) => {
      try {
        const job = (await avecDelai(queue.getJob(`publish-${id}`), "getJob")) as JobLu | undefined;
        if (!job) {
          sortie.set(id, { etat: "absente" });
          return;
        }
        const state = await avecDelai(job.getState(), "getState");
        if (state === "delayed") {
          const delaiConnu = !!job.processedOn && !!job.delay && job.delay > 0;
          const fin = delaiConnu ? new Date(job.processedOn! + job.delay!) : prochain8hParis();
          // Le plafond et la fenêtre reportent jusqu'à un 8 h (au moins une heure) ;
          // la pause d'urgence (15 min) et les nouvelles tentatives sont plus courtes.
          const court = delaiConnu && job.delay! < 3_600_000;
          sortie.set(id, {
            etat: "reportee",
            reporteeJusqua: fin,
            motif: court ? MOTIF_REPORT_COURT : MOTIF_REPORT,
          });
        } else if (state === "active") {
          sortie.set(id, { etat: "en_cours" });
        } else if (state === "waiting" || state === "prioritized" || state === "waiting-children") {
          sortie.set(id, { etat: "en_file" });
        } else if (state === "failed") {
          sortie.set(id, { etat: "echouee", motif: job.failedReason || "motif non enregistré" });
        } else if (state === "completed") {
          sortie.set(id, { etat: "absente" });
        } else {
          sortie.set(id, { etat: "inconnu" });
        }
      } catch {
        sortie.set(id, { etat: "inconnu" });
      }
    }),
  );
  return sortie;
}

const FORMAT_JOUR_HEURE = new Intl.DateTimeFormat("fr-FR", {
  timeZone: "Europe/Paris",
  day: "2-digit",
  month: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
});

/** Phrase en français simple, ou null quand il n'y a rien à dire. */
export function phraseEtatPublication(e: EtatPublication): string | null {
  switch (e.etat) {
    case "reportee": {
      if (!e.reporteeJusqua) return "Publication reportée";
      const p = Object.fromEntries(
        FORMAT_JOUR_HEURE.formatToParts(e.reporteeJusqua).map((x) => [x.type, x.value]),
      );
      const quand = `${p.day}/${p.month} à ${p.hour}:${p.minute}`;
      return `Publication reportée au ${quand} (${e.motif ?? "report du worker"})`;
    }
    case "en_file":
      return "En file de publication";
    case "en_cours":
      return "Publication en cours";
    case "echouee":
      return `Échec : ${e.motif ?? "motif non enregistré"}`;
    case "absente":
      return "Aucun travail de publication en file (déjà publiée, ou à relancer)";
    case "inconnu":
      return "État de publication indisponible (file injoignable)";
  }
}
