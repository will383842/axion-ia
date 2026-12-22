/**
 * Carte du hub Implantations v2027 (maquette 37) : fond SVG unique (tracé IGN, 6 Ko) et treize repères-liens posés
 * par pourcentage (aucun JavaScript, aucune mesure : CLS 0). Le fond est décoratif (`alt=""`) ; chaque repère est un
 * vrai lien vers la page de sa région, au nom accessible. Les étiquettes sont visibles à l'ordinateur, au survol ou au
 * focus sur téléphone (cible ≥ 44 px dans les deux cas).
 */
import Link from "next/link";

import { REGIONS } from "@/content/regions";

import { adresse } from "./commun";

/** Position (en % du fond), côté de l'étiquette ; relevées sur la maquette. */
const REPERES: ReadonlyArray<{ slug: string; x: number; y: number; cote: "g" | "d" }> = [
  { slug: "ile-de-france", x: 47.1, y: 19.18, cote: "g" },
  { slug: "hauts-de-france", x: 52.2, y: 5.51, cote: "d" },
  { slug: "normandie", x: 39.9, y: 14.73, cote: "g" },
  { slug: "bretagne", x: 23.3, y: 25.51, cote: "g" },
  { slug: "pays-de-la-loire", x: 23.0, y: 32.84, cote: "g" },
  { slug: "centre-val-de-loire", x: 43.8, y: 26.75, cote: "d" },
  { slug: "grand-est", x: 84.0, y: 20.16, cote: "g" },
  { slug: "bourgogne-franche-comte", x: 64.4, y: 30.78, cote: "d" },
  { slug: "nouvelle-aquitaine", x: 25.7, y: 52.59, cote: "g" },
  { slug: "auvergne-rhone-alpes", x: 62.3, y: 43.37, cote: "d" },
  { slug: "occitanie", x: 37.1, y: 62.55, cote: "g" },
  { slug: "provence-alpes-cote-d-azur", x: 65.0, y: 63.79, cote: "d" },
  { slug: "corse", x: 92.1, y: 73.99, cote: "g" },
];

export function CarteHub() {
  return (
    <div className="imh-carte">
      <div className="imh-carte-box">
        {/* eslint-disable-next-line @next/next/no-img-element -- SVG décoratif de 6 Ko, dimensions réservées */}
        <img
          className="imh-carte-fond"
          src="/refonte/pages/implantations/carte-france-fond.svg"
          alt=""
          width="1000"
          height="1215"
          decoding="async"
        />
        {REPERES.flatMap((p) => {
          const r = REGIONS.find((x) => x.slug === p.slug);
          if (!r) return [];
          return [
            <Link
              key={p.slug}
              className={`imh-pin imh-pin--${p.cote}`}
              href={adresse(`/implantations/${p.slug}`)}
              prefetch={false}
              style={{ left: `${p.x}%`, top: `${p.y}%` }}
              aria-label={r.nameFr}
            >
              <i aria-hidden="true" />
              <span>{r.nameFr}</span>
            </Link>,
          ];
        })}
      </div>
    </div>
  );
}
