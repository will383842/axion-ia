import { Link } from "@/i18n/navigation";
import { PRESTATIONS_NAV } from "@/components/nav/prestations-nav";
import {
  CHEMIN_JOURNEE_IA,
  CONDITION_GARANTIE,
  GARANTIE_PHRASE,
} from "@/content/journee-ia-commun";
import { aVille, enRegion } from "@/content/villes/journee-ia-locale";
import type { ContenuV2 } from "@/lib/equipe/contenu";
import { Fleche, Ill, SectionPersonne } from "./SectionPersonne";
import { avecMarque } from "./marque";

/** Phrase de la carte « La Journée IA » (maquettes de la fiche). */
const PHRASE_JOURNEE =
  "Une journée dans votre entreprise pour repérer, avec vous, les tâches que l'IA peut alléger, et repartir avec un plan d'action.";

/** Textes courts des trois cartes de service (maquettes de la fiche) ; les adresses viennent de la navigation du site. */
const COPIE_SERVICES: Readonly<Record<string, { titre: string; texte: string; lien: string }>> = {
  formations: {
    titre: "Former vos équipes",
    texte: "Des formations pratiques, sur vos tâches réelles.",
    lien: "Les formations",
  },
  implementation: {
    titre: "Intégrer l'IA dans vos outils",
    texte: "Automatisations et assistants, installés chez vous.",
    lien: "L'intégration",
  },
  unAUn: {
    titre: "Coaching du dirigeant",
    texte: "Un accompagnement en tête-à-tête pour décider vite.",
    lien: "Le coaching",
  },
};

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
          <p>{PHRASE_JOURNEE}</p>
          <div className="lk">
            <Link href={CHEMIN_JOURNEE_IA as never} className="lt">
              Découvrir la Journée IA
              <Fleche />
            </Link>
            {lienLocal}
          </div>
          <div className="gar">
            <p className="gt">Le remboursement de la Journée IA</p>
            <blockquote>{GARANTIE_PHRASE}</blockquote>
            <p className="cond">{CONDITION_GARANTIE}</p>
          </div>
        </article>
        {services.map((s, i) => (
          <article key={s.id} className={`sv sv${i + 1} hv rv`}>
            <Ill id={ILLS[s.id] ?? "ill-integrer"} taille={88} />
            <h3>{COPIE_SERVICES[s.id]?.titre ?? s.labelFr}</h3>
            <p>{COPIE_SERVICES[s.id]?.texte ?? s.descriptionFr}</p>
            <Link href={s.href as never} className="lt">
              {COPIE_SERVICES[s.id]?.lien ?? s.labelFr}
              <Fleche />
            </Link>
          </article>
        ))}
      </div>
      {region ? (
        <p className="rgn">
          <Link
            className="lt"
            href={{ pathname: "/implantations/[region]", params: { region: region.slug } }}
          >
            <span>{avecMarque(`Tous les services d'Axion-IA.com ${enRegion(region)}`)}</span>
            <Fleche />
          </Link>
        </p>
      ) : null}
    </SectionPersonne>
  );
}
