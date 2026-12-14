import { Link } from "@/i18n/navigation";
import { PRESTATIONS_NAV } from "@/components/nav/prestations-nav";
import {
  CHEMIN_JOURNEE_IA,
  CONDITION_GARANTIE,
  DELAI_RAPPORT_JOURS_OUVRES,
  GARANTIE_PHRASE,
} from "@/content/journee-ia-commun";
import { aVille, enRegion } from "@/content/villes/journee-ia-locale";
import type { ContenuV2 } from "@/lib/equipe/contenu";
import { BasculeMobile, Fleche, Ill, SectionPersonne } from "./SectionPersonne";
import { avecMarque } from "./marque";

/** Phrase de la carte « La Journée IA » : le résultat d'abord. */
const PHRASE_JOURNEE =
  "Une journée dans votre entreprise pour repérer, avec vous, les tâches que l'IA peut alléger, et repartir avec un plan d'action.";

/** Les quatre temps de la Journée IA, sans heure affichée (le rapport chiffré vient après la journée). */
const PASTILLES_JOURNEE: ReadonlyArray<{ moment: string; texte: string }> = [
  { moment: "Matin", texte: "Audit de vos tâches" },
  { moment: "Après-midi", texte: "Formation de vos équipes" },
  { moment: "Soir", texte: "Priorités classées avec le dirigeant" },
  { moment: "Ensuite", texte: `Rapport chiffré sous ${DELAI_RAPPORT_JOURS_OUVRES} jours ouvrés` },
];

/** Attestation remise à chaque personne formée. */
const ATTESTATION_JOURNEE = "Une attestation de formation nominative par personne formée.";

/**
 * Le Bras droit IA, en dur : `src/content/bras-droit-ia.ts` parle encore de gratuité et de durée,
 * ce que les pages publiques n'affichent pas. Ne pas importer ce texte ici.
 */
const LIGNE_BRAS_DROIT =
  "Le Bras droit IA, votre assistant intelligent, est mis à votre disposition dès que vous êtes client : des heures gagnées chaque semaine, plus de productivité, plus de rentabilité.";

/**
 * Cartes de service, dans l'ordre d'affichage : intégrer, transformer, coacher, et la formation en
 * dernier (une brique parmi d'autres). Les adresses viennent de la navigation du site.
 */
const COPIE_SERVICES: Readonly<
  Record<string, { titre: string; texte: string; lien: string; ill: string }>
> = {
  implementation: {
    titre: "Intégrer l'IA dans vos outils",
    texte: "Automatisations et assistants, installés chez vous.",
    lien: "L'intégration",
    ill: "ill-integrer",
  },
  transformation: {
    titre: "Transformer l'entreprise",
    texte: "Plus de rentabilité, plus de productivité, plus de chiffre d'affaires.",
    lien: "La transformation",
    ill: "ill-mesure",
  },
  unAUn: {
    titre: "Coaching du dirigeant",
    texte: "Un accompagnement en tête-à-tête pour décider vite.",
    lien: "Le coaching",
    ill: "ill-coach",
  },
  formations: {
    titre: "Former vos équipes",
    texte: "Pratique, sur vos tâches réelles.",
    lien: "Les formations",
    ill: "ill-former",
  },
};

const IDS_SERVICES = ["implementation", "transformation", "unAUn", "formations"] as const;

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
  // « Transformer l'entreprise » n'a pas d'entrée propre dans la navigation : elle mène à la même adresse
  // que « Intégrer l'IA dans vos outils ». Deux cartes, un seul lien : voulu, à confirmer avec Will.
  const services = IDS_SERVICES.map((id) => {
    const entree = PRESTATIONS_NAV.find(
      (p) => p.id === (id === "transformation" ? "implementation" : id),
    );
    return entree ? { ...entree, id } : undefined;
  }).filter((p): p is NonNullable<typeof p> => p !== undefined);
  const indexee = v2?.villeIndexee ?? null;
  const region =
    v2?.regionSlug && v2.regionNom ? { slug: v2.regionSlug, nameFr: v2.regionNom } : null;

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
      classe="rpl"
    >
      <div className="vg">
        <article className="vedette rv" data-service-vedette="">
          <div className="vh">
            <span className="bdg">La porte d&apos;entrée</span>
            <Ill id="ill-journee" taille={88} classe="big" />
          </div>
          <h3>La Journée IA</h3>
          <p>{PHRASE_JOURNEE}</p>
          <ol className="pj sup" aria-label="Le déroulé de la Journée IA">
            {PASTILLES_JOURNEE.map((x) => (
              <li key={x.moment}>
                <b>{x.moment}</b> {x.texte}
              </li>
            ))}
          </ol>
          <p className="att sup">{ATTESTATION_JOURNEE}</p>
          <p className="bd-ia sup">{LIGNE_BRAS_DROIT}</p>
          <div className="lk">
            <Link href={CHEMIN_JOURNEE_IA as never} className="lt">
              Découvrir la Journée IA
              <Fleche />
            </Link>
            {lienLocal}
          </div>
          <BasculeMobile libelle="Voir le déroulé et le remboursement" />
          <div className="gar sup">
            <p className="gt">Le remboursement de la Journée IA</p>
            <blockquote>{GARANTIE_PHRASE}</blockquote>
            <p className="cond">{CONDITION_GARANTIE}</p>
          </div>
        </article>
        {services.map((s, i) => (
          <article key={s.id} className={`sv sv${(i % 3) + 1} hv rv`}>
            <Ill id={COPIE_SERVICES[s.id]?.ill ?? "ill-integrer"} taille={88} />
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
