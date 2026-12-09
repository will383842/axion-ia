// Annuler les rendez-vous ACTIFS À VENIR d'une adresse que l'on vient d'interdire.
//
// Appelé APRÈS l'enregistrement de l'interdiction : un échec ici n'annule jamais l'interdiction,
// il se rapporte (`echec`). Aucun motif n'est envoyé à Calendly (il fait échouer l'annulation,
// cf. `annulation.ts`) et aucun e-mail ne part de chez nous : seul l'avis de Calendly existe.
// Ne lève jamais. Le résultat ne porte aucune adresse.

import { prisma } from "@/lib/prisma";
import { capturerException } from "@/lib/observability/sentry-capture";
import { hashEmailForLookup } from "@/lib/security/email-hash";
import { annulerRendezVous, type ResultatAnnulation } from "./annulation";
import { normaliserEmail } from "./emails-bloques";

export interface ResultatAnnulationsAVenir {
  readonly trouves: number;
  readonly annules: number;
  readonly echec: string | null;
  /** Rendez-vous annulables qui restent après le plafond par appel (à relancer). */
  readonly restants: number;
  /** Rendez-vous à plusieurs, non annulés (une autre personne y est invitée). */
  readonly partages: number;
}

/** Plafond d'annulations par appel (chaque annulation est un appel à Calendly). */
const MAX = 10;
/** Plafond de lecture des rendez-vous à venir parcourus pour trouver ceux de l'adresse. */
const LECTURE_MAX = 5000;

/** Une raison lisible, jamais l'adresse. */
export function raisonEchec(r: Extract<ResultatAnnulation, { ok: false }>): string {
  switch (r.raison) {
    case "silence":
      return "Calendly ne répond pas";
    case "non_confirme":
      return "Calendly n'a pas confirmé l'annulation";
    case "portee_manquante":
      return "le jeton Calendly n'a pas le droit d'annuler";
    case "non_configure":
      return "Calendly n'est pas configuré";
    case "refus":
      return r.detail;
  }
}

export async function annulerRendezVousAVenir(
  empreinte: string,
  maintenant: Date = new Date(),
): Promise<ResultatAnnulationsAVenir> {
  try {
    // Une seule lecture : les rendez-vous actifs à venir, puis le filtre par empreinte de
    // l'adresse NORMALISÉE (mêmes équivalences que l'interdiction : points gmail, +étiquette).
    // `take` borne la lecture ; il est large car le filtre par empreinte se fait en mémoire (on ne
    // peut pas filtrer la base sur l'adresse normalisée). Les plus proches d'abord.
    const candidats = await prisma.calendlyEvent.findMany({
      where: {
        status: "scheduled",
        startTime: { gte: maintenant },
        inviteeEmail: { not: null },
        eventUri: { not: null },
      },
      orderBy: { startTime: "asc" },
      take: LECTURE_MAX,
      select: { id: true, eventUri: true, inviteeEmail: true, notes: true },
    });
    const trouvees = candidats.filter(
      (c) => c.inviteeEmail && hashEmailForLookup(normaliserEmail(c.inviteeEmail)) === empreinte,
    );

    // `eventUri` n'est pas unique (une ligne par invité) : un rendez-vous porté aussi par une
    // AUTRE personne ne s'annule pas (l'annuler le retirerait à tout le monde).
    let partages = 0;
    let cibles = trouvees;
    if (trouvees.length > 0) {
      const uris = [...new Set(trouvees.map((c) => c.eventUri as string))];
      const memes = await prisma.calendlyEvent.findMany({
        where: { eventUri: { in: uris }, status: "scheduled" },
        select: { eventUri: true, inviteeEmail: true },
      });
      const partagees = new Set(
        memes
          .filter(
            (l) =>
              !l.inviteeEmail || hashEmailForLookup(normaliserEmail(l.inviteeEmail)) !== empreinte,
          )
          .map((l) => l.eventUri),
      );
      cibles = trouvees.filter((c) => !partagees.has(c.eventUri));
      partages = trouvees.length - cibles.length;
    }

    const restants = Math.max(0, cibles.length - MAX);
    cibles = cibles.slice(0, MAX);

    let annules = 0;
    let echec: string | null = null;
    for (const c of cibles) {
      const r = await annulerRendezVous(c.eventUri as string);
      if (!r.ok) {
        echec = raisonEchec(r);
        break;
      }
      annules += 1;
      const mention = "Annulé : adresse interdite de réservation";
      await prisma.calendlyEvent.update({
        where: { id: c.id },
        data: { status: "canceled", notes: c.notes ? `${c.notes}\n${mention}` : mention },
      });
    }
    return { trouves: trouvees.length, annules, echec, restants, partages };
  } catch (e) {
    capturerException(e, { tags: { service: "interdiction-annulation-a-venir" } });
    return {
      trouves: 0,
      annules: 0,
      echec: "lecture ou écriture impossible",
      restants: 0,
      partages: 0,
    };
  }
}
