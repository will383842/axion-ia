/**
 * Carte d'une offre d'emploi v2027 (liste des carrières, offres suggérées) : vignette du métier, intitulé, faits clés.
 * Mêmes données et même adresse que l'ancienne carte. Serveur, aucun JavaScript.
 */
import Link from "next/link";

import { WORKMODE_LABELS, isNew, salaryLabel } from "@/lib/careers/format";
import { estOffreVivier } from "@/lib/careers/offre-ouverte";

import type { JobOffer } from "../../../../../prisma/generated/client";
import { Picto, VignetteMetier } from "./pictos";

export function CarteOffre({
  offre,
  niveau = 4,
  resume = true,
}: {
  offre: JobOffer;
  niveau?: 3 | 4;
  resume?: boolean;
}) {
  const Titre = `h${niveau}` as "h3" | "h4";
  const salaire = salaryLabel(offre, true);
  return (
    <Link className="car-carte" href={`/fr/carrieres/${offre.slug}`} prefetch={false}>
      <VignetteMetier categorie={offre.category} />
      {isNew(offre.datePosted) ? <span className="car-neuf">Nouveau</span> : null}
      <span className="car-carte-c">
        <Titre className="car-carte-t">{offre.titleFr}</Titre>
        {estOffreVivier(offre) ? <span className="car-vivier">Vivier</span> : null}
        {resume ? <span className="car-carte-r">{offre.summaryFr}</span> : null}
        <span className="car-faits">
          <span>
            <Picto nom="lieu" />
            {offre.city ?? WORKMODE_LABELS[offre.workMode]?.fr}
          </span>
          {offre.contractLabel ? (
            <span>
              <Picto nom="contrat" />
              {offre.contractLabel}
            </span>
          ) : null}
          {salaire ? (
            <span>
              <Picto nom="euro" />
              {salaire}
            </span>
          ) : null}
        </span>
      </span>
    </Link>
  );
}
