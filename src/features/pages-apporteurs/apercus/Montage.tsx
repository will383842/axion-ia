/**
 * Le montage du haut de page : pur décor, sans légende. L'espace personnel, un flyer à remettre et la page web d'une
 * collaboratrice fictive. Le flyer est celui de toutes les offres : aucun montant n'y figure.
 */
import { DOSSIER_COMMUN } from "./Ecrans";

const PIECES = [
  { nom: "espace", fichier: "espace-telephone", l: 848, h: 526 },
  { nom: "fiche", fichier: "flyer-services", l: 600, h: 849 },
  { nom: "page", fichier: "page-web-telephone", l: 926, h: 401 },
] as const;

export function Montage() {
  return (
    <div className="aa-montage" aria-hidden="true">
      {PIECES.map((p) => (
        // eslint-disable-next-line @next/next/no-img-element -- pages sans module client : une image simple, déjà légère
        <img
          key={p.nom}
          className={`aa-montage-${p.nom}`}
          src={`${DOSSIER_COMMUN}/${p.fichier}.webp`}
          alt=""
          width={p.l}
          height={p.h}
          fetchPriority="low"
          decoding="async"
        />
      ))}
    </div>
  );
}
