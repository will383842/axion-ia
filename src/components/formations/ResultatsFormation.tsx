// Server Component — encadré « Nos résultats » d'une fiche formation
// (indicateur 2 du Référentiel national qualité : diffusion des indicateurs de
// résultats). Aucun JS client, aucune image : du HTML rendu au serveur, présent
// dès la première peinture (ISR de la page), donc aucun décalage de mise en page.
//
// Les chiffres viennent EXCLUSIVEMENT de `getResultatsPublicsFormation` (comptes
// lus en base, cf. `src/server/qualiopi/indicateurs/resultats-publics.ts`). Ce
// composant n'en invente ni n'en arrondit aucun : il met en forme.

import type { ReactNode } from "react";

import { SEUIL_FIABILITE } from "@/server/qualiopi/indicateurs/calcul";
import {
  dateLongueFr,
  libelleEchantillon,
  libellePeriode,
  noteFr,
  type ResultatsPublicsFormation,
} from "@/server/qualiopi/indicateurs/resultats-publics";

interface Tuile {
  readonly label: string;
  readonly valeur: string;
  readonly detail: string;
}

function tuiles(r: ResultatsPublicsFormation): Tuile[] {
  const liste: Tuile[] = [
    {
      label: r.nbSessions > 1 ? "Sessions réalisées" : "Session réalisée",
      valeur: String(r.nbSessions),
      detail: "Sessions menées à leur terme.",
    },
    {
      // « Accueillis », pas « formés » : même dénominateur que la console
      // (inscrits non sortis), qui compte aussi un absent. Qui a réellement
      // suivi la formation, c'est la tuile « Assiduité » qui le dit.
      label: r.nbStagiaires > 1 ? "Stagiaires accueillis" : "Stagiaire accueilli",
      valeur: String(r.nbStagiaires),
      detail: "Inscrits aux sessions réalisées, hors abandons et exclusions.",
    },
  ];
  if (r.satisfaction) {
    liste.push({
      label: "Satisfaction moyenne",
      valeur: `${noteFr(r.satisfaction.moyenneSur5)}/5`,
      // « Premières » : d'autres réponses ont pu arriver depuis (groupes complets).
      detail: `${r.satisfaction.nbReponses} premières réponses au questionnaire de fin de formation.`,
    });
  }
  if (r.assiduite) {
    const a = r.assiduite.nbAssidus;
    liste.push({
      label: "Assiduité",
      valeur: `${a} sur ${r.nbStagiaires}`,
      detail: `${a > 1 ? "ont" : "a"} suivi au moins ${r.assiduite.seuilPct} % de la formation.`,
    });
  }
  return liste;
}

/**
 * Méthode de calcul, en une ligne, À CÔTÉ des chiffres (indicateur 2 modifié
 * par le décret n° 2026-728 : « en précisant de manière transparente leurs
 * modalités de calcul »). Chaque tuile dit ce qu'elle compte ; il manquait
 * d'où viennent les chiffres, comment la moyenne est arrondie et à partir de
 * quand l'échantillon est dit représentatif. Mêmes règles que
 * `construireResultatsPublics` : sources, troncature, seuils.
 */
export function methodeResultats(r: ResultatsPublicsFormation): string {
  const satisfaction = r.satisfaction
    ? ` Satisfaction : moyenne des notes globales sur 5, tronquée au dixième, sur des groupes complets de ${SEUIL_FIABILITE} réponses pris dans l’ordre de réception.`
    : "";
  const assiduite = r.assiduite
    ? ` Assiduité : stagiaires dont le temps de présence relevé atteint au moins ${r.assiduite.seuilPct} % de la durée prévue.`
    : "";
  return (
    "Méthode : chiffres calculés automatiquement sur les seules sessions réalisées de cette formation, à partir des relevés de présence (émargement ou connexion) et des questionnaires de fin de formation, hors abandons et exclusions." +
    satisfaction +
    assiduite +
    ` Sous ${SEUIL_FIABILITE} stagiaires, l’échantillon est signalé comme non représentatif.`
  );
}

/** Autant de colonnes que de tuiles : jamais de case vide en bout de ligne. */
const COLONNES: Readonly<Record<number, string>> = {
  2: "lg:grid-cols-2",
  3: "lg:grid-cols-3",
  4: "lg:grid-cols-4",
};

export function ResultatsFormation({
  resultats: r,
}: {
  resultats: ResultatsPublicsFormation;
}): ReactNode {
  const liste = tuiles(r);
  return (
    <section
      aria-labelledby="resultats-formation-titre"
      className="border-border bg-bg shadow-card mx-auto mt-6 max-w-5xl rounded-2xl border p-6 sm:p-8"
      data-testid="resultats-formation"
    >
      <p className="text-terracotta-deep text-[11.5px] font-bold tracking-[0.1em] uppercase">
        Indicateurs de résultats
      </p>
      <h3
        id="resultats-formation-titre"
        className="text-fg mt-2 text-lg leading-tight font-semibold tracking-tight"
      >
        Nos résultats sur cette formation
      </h3>
      <dl className={`xs:grid-cols-2 mt-5 grid grid-cols-1 gap-4 ${COLONNES[liste.length] ?? ""}`}>
        {liste.map((t, i) => (
          <div
            key={t.label}
            className={[
              "border-border flex flex-col rounded-xl border p-4",
              // Nombre impair de tuiles sur deux colonnes : la dernière prend la ligne.
              ...(liste.length % 2 === 1 && i === liste.length - 1
                ? ["xs:col-span-2 lg:col-span-1"]
                : []),
            ].join(" ")}
          >
            <dt className="text-fg-soft text-[13px] leading-snug">{t.label}</dt>
            <dd className="text-fg mt-1 text-2xl font-semibold tabular-nums">{t.valeur}</dd>
            <dd className="text-fg-soft mt-1 text-[12px] leading-snug">{t.detail}</dd>
          </div>
        ))}
      </dl>
      {r.satisfaction === null ? (
        <p className="text-fg-soft mt-5 text-[13px] leading-relaxed">
          La note moyenne s’affichera à partir de {SEUIL_FIABILITE} avis.
        </p>
      ) : null}
      <p
        className={`text-fg-soft text-[13px] leading-relaxed ${r.satisfaction === null ? "mt-2" : "mt-5"}`}
      >
        {libelleEchantillon(r)} {libellePeriode(r)} Chiffres mis à jour le{" "}
        {dateLongueFr(r.calculeLe)}.
        {r.echantillonFaible
          ? " L’échantillon est encore trop faible pour être représentatif : ces chiffres seront complétés au fil des prochaines sessions."
          : null}
      </p>
      <p className="text-fg-soft mt-2 text-[12px] leading-relaxed">{methodeResultats(r)}</p>
    </section>
  );
}
