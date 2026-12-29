/**
 * Les deux écrans du nouvel espace personnel (captures de la maquette retenue), et les notes fléchées qui les
 * expliquent. Les captures sont coupées avant tout montant et tout délai. Au téléphone, un détail lisible remplace
 * l'écran entier.
 */
import { ECRANS, type NomEcran } from "./mots";

export const DOSSIER_COMMUN = "/images/apporteurs/guide-communs";

const TAILLES = {
  espace: { l: 1400, h: 484, telephone: { fichier: "espace-telephone", l: 848, h: 820 } },
  "page-web": {
    l: 1068,
    h: 505,
    telephone: { fichier: "page-web-telephone", l: 926, h: 758 },
  },
} as const;

/** Flèche dessinée à la main, de la note vers l'écran ; la feuille retourne celle de la dernière note. */
function Fleche() {
  return (
    <svg className="aa-ecr-f" viewBox="0 0 60 44" aria-hidden="true" focusable="false">
      <path d="M8 3c0 15 8 26 28 33M22 38l15-1-8-12" />
    </svg>
  );
}

export function Ecran({
  nom,
  idLegende,
  legende,
}: {
  nom: NomEcran;
  idLegende: string;
  legende: string;
}) {
  const t = TAILLES[nom];
  const e = ECRANS[nom];
  return (
    <figure className={`aa-ecr aa-ecr--${nom}`}>
      <ul className="aa-ecr-n">
        {e.notes.map((n) => (
          <li key={n.titre}>
            <b>{n.titre}</b>
            <span>{n.texte}</span>
            <Fleche />
          </li>
        ))}
      </ul>
      <picture>
        <source
          media="(max-width: 759px)"
          srcSet={`${DOSSIER_COMMUN}/${t.telephone.fichier}.webp`}
          width={t.telephone.l}
          height={t.telephone.h}
          type="image/webp"
        />
        { }
        <img
          src={`${DOSSIER_COMMUN}/${nom}.webp`}
          alt={e.alt}
          width={t.l}
          height={t.h}
          loading="lazy"
          decoding="async"
        />
      </picture>
      <figcaption id={idLegende} className="aa-ap-leg">
        {legende}
      </figcaption>
    </figure>
  );
}
