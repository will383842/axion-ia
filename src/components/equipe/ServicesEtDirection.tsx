import { Link } from "@/i18n/navigation";
import { PRESTATIONS_NAV } from "@/components/nav/prestations-nav";
import {
  CHEMIN_JOURNEE_IA,
  CONDITION_GARANTIE,
  EN_BREF_JOURNEE_IA_PARAGRAPHES,
  GARANTIE_PHRASE,
} from "@/content/journee-ia-commun";
import { aVille, enRegion } from "@/content/villes/journee-ia-locale";
import type { ContenuV2 } from "@/lib/equipe/contenu";
import { Fleche, Ill, SectionPersonne } from "./SectionPersonne";

const IDS_SERVICES = ["formations", "implementation", "unAUn"] as const;

/**
 * Services de la fiche v2 (fond vif, maquette v4) : la Journée IA en carte vedette avec sa garantie,
 * trois services en cartes colorées. La carte « Qui dirige Axion-IA.com » est posée au pied de l'appel
 * final (`QuiDirigeFiche`).
 * Composant serveur. Tous les textes sont importés des sources du site (aucun prix, aucun montant).
 * Le seul paragraphe repris de « En bref » est le déroulé (`[1]`) : `[0]` nomme une taille
 * d'entreprise et `[2]` porte le prix.
 */
export function ServicesEtDirection({
  v2,
  ville,
}: {
  v2?: Pick<ContenuV2, "regionNom" | "regionSlug" | "villeIndexee"> | undefined;
  /** Nom de la ville, seulement si la personne a choisi de l'afficher. */
  ville?: string | undefined;
}) {
  const services = IDS_SERVICES.map((id) => PRESTATIONS_NAV.find((p) => p.id === id)).filter(
    (p): p is NonNullable<typeof p> => p !== undefined,
  );
  const indexee = v2?.villeIndexee ?? null;
  const region =
    v2?.regionSlug && v2.regionNom ? { slug: v2.regionSlug, nameFr: v2.regionNom } : null;

  const ILLS: Readonly<Record<string, string>> = {
    formations: "ill-former",
    implementation: "ill-integrer",
    unAUn: "ill-coach",
  };
  const lienLocal =
    indexee && ville ? (
      <Link
        className="lt"
        href={{
          pathname: "/implantations/[region]/[ville]",
          params: { region: indexee.regionSlug, ville: indexee.slug },
        }}
      >
        {`La Journée IA ${aVille(ville)}`}
        <Fleche />
      </Link>
    ) : region ? (
      <Link
        className="lt"
        href={{ pathname: "/implantations/[region]", params: { region: region.slug } }}
      >
        {`La Journée IA ${enRegion(region)}`}
        <Fleche />
      </Link>
    ) : null;
  return (
    <SectionPersonne
      id="services"
      titre="Ce qu'Axion-IA.com réalise pour les entreprises"
      fond="vif"
    >
      <div className="vg">
        <article className="vedette rv" data-service-vedette="">
          <div className="vh">
            <span className="bdg">La porte d&apos;entrée</span>
            <Ill id="ill-journee" taille={88} classe="big" />
          </div>
          <h3>La Journée IA</h3>
          <p>{EN_BREF_JOURNEE_IA_PARAGRAPHES[1]}</p>
          <div className="lk">
            <Link href={CHEMIN_JOURNEE_IA as never} className="lt">
              Découvrir la Journée IA
              <Fleche />
            </Link>
            {lienLocal}
          </div>
          <div className="gar">
            <p className="gt">Le remboursement de la Journée IA</p>
            <blockquote>
              {GARANTIE_PHRASE} {CONDITION_GARANTIE}
            </blockquote>
          </div>
        </article>
        {services.map((s, i) => (
          <article key={s.id} className={`sv sv${i + 1} hv rv`}>
            <Ill id={ILLS[s.id] ?? "ill-integrer"} taille={88} />
            <h3>{s.labelFr}</h3>
            <p>{s.descriptionFr}</p>
            <Link href={s.href as never} className="lt">
              {s.labelFr}
              <Fleche />
            </Link>
          </article>
        ))}
      </div>
    </SectionPersonne>
  );
}
