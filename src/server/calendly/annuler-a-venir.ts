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
}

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
    const candidats = await prisma.calendlyEvent.findMany({
      where: {
        status: "scheduled",
        startTime: { gte: maintenant },
        inviteeEmail: { not: null },
        eventUri: { not: null },
      },
      select: { id: true, eventUri: true, inviteeEmail: true, notes: true },
    });
    const cibles = candidats.filter(
      (c) => c.inviteeEmail && hashEmailForLookup(normaliserEmail(c.inviteeEmail)) === empreinte,
    );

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
    return { trouves: cibles.length, annules, echec };
  } catch (e) {
    capturerException(e, { tags: { service: "interdiction-annulation-a-venir" } });
    return { trouves: 0, annules: 0, echec: "lecture ou écriture impossible" };
  }
}
