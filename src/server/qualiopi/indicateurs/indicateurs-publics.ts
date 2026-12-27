/**
 * Synthèse annuelle PUBLIQUE des indicateurs (page `/certification-qualiopi`).
 *
 * `getIndicateurs` sert la console : son taux de satisfaction porte sur TOUTES
 * les réponses. Publié tel quel, il permettait de déduire la note d'une personne
 * au passage de 5 à 6 réponses. La page publique lit donc cette fonction-ci, qui
 * remplace ce seul taux par la règle de la fiche formation (`groupesPubliables`,
 * ADR 0087) : groupes complets de `SEUIL_FIABILITE` réponses, valeur tronquée.
 *
 * Les groupes sont EXACTEMENT ceux des fiches : formés formation par formation,
 * toutes années confondues. La synthèse garde ceux dont les cinq réponses sont
 * dans l'année. D'autres groupes se compareraient à ceux des fiches, et la
 * différence donnerait la note d'une personne.
 *
 * Les trois autres indicateurs sont rendus sans changement, et la valeur
 * publique n'est jamais écrite dans le cache de la console.
 */

import { prisma } from "@/lib/prisma";
import { HORS_ESSAI, SESSION_REELLE } from "@/server/qualiopi/essai/perimetre";
import { SEUIL_FIABILITE } from "./calcul";
import { buildMethodesCalcul } from "./methodes";
import { groupesPubliables, tronquerAuDixieme } from "./resultats-publics";
import { getIndicateurs, type IndicateursResult } from "./service";

export async function getIndicateursPublics(annee: number): Promise<IndicateursResult> {
  const base = await getIndicateurs(annee);

  // Contrat build ADR 0026 : aucune requête, rien n'est connu.
  const horsBase = process.env["DATABASE_URL"]?.includes("stub.invalid") === true;
  const reponses = horsBase
    ? []
    : await prisma.questionnaire.findMany({
        // Mêmes prédicats que la fiche formation : l'année se lit plus bas, une
        // fois les groupes formés.
        where: {
          type: "satisfaction_chaud",
          reponduAt: { not: null },
          noteGlobale: { not: null },
          enrollment: {
            ...HORS_ESSAI,
            session: { ...SESSION_REELLE, statut: "realisee" },
          },
        },
        select: {
          id: true,
          reponduAt: true,
          noteGlobale: true,
          enrollment: {
            select: { session: { select: { formationId: true, dateDebut: true } } },
          },
        },
        orderBy: [{ reponduAt: "asc" }, { id: "asc" }],
      });

  const debut = Date.parse(`${annee}-01-01T00:00:00.000Z`);
  const fin = Date.parse(`${annee + 1}-01-01T00:00:00.000Z`);
  const parFormation = new Map<string, typeof reponses>();
  for (const r of reponses) {
    const cle = r.enrollment.session.formationId;
    const liste = parFormation.get(cle);
    if (liste) liste.push(r);
    else parFormation.set(cle, [r]);
  }
  const notes = [...parFormation.values()]
    .flatMap((liste) => groupesPubliables(liste))
    .filter((groupe) =>
      groupe.every(({ reponse }) => {
        const instant = reponse.enrollment.session.dateDebut.getTime();
        return instant >= debut && instant < fin;
      }),
    )
    .flatMap((groupe) => groupe.map((r) => r.note));

  const publiable = notes.length > 0;
  const tauxPct = publiable
    ? tronquerAuDixieme((notes.reduce((a, n) => a + n, 0) / (notes.length * 5)) * 100)
    : 0;

  return {
    ...base,
    tauxSatisfaction: {
      tauxPct,
      nb: notes.length,
      fiable: publiable,
      libelle: publiable ? `${tauxPct} %` : "En cours de constitution",
    },
    methodes: {
      ...base.methodes,
      satisfaction: buildMethodesCalcul({
        annee,
        seuilPresencePct: null,
        // Sous un groupe complet, « 0 évaluation » serait faux : l'effectif est tu.
        nbSatisfaction: publiable ? notes.length : null,
        groupesDe: SEUIL_FIABILITE,
      }).satisfaction,
    },
  };
}
