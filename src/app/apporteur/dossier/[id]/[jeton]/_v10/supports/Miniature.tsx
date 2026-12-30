import type { SupportCatalogue } from "@/features/apporteurs-reseau/supports/catalogue";
import {
  HAUTEUR_MINIATURE,
  LARGEUR_MINIATURE,
  cheminMiniature,
} from "@/features/apporteurs-reseau/supports/miniatures";

/** Une famille de fiches = une couleur vive de la charte (jeton `--color-pep-*`), jamais de couleur en dur. */
const FAMILLES: Record<SupportCatalogue["categorie"], string> = {
  "Me présenter": "var(--color-pep-prune)",
  "Parler d'un sujet": "var(--color-pep-vert)",
  "Après un échange": "var(--color-pep-mandarine-deep)",
  "Pour moi": "var(--color-pep-or)",
};

/**
 * La vraie première page d'une fiche (fichier statique, identité d'exemple), dimensions fixes : CLS nul. Le filet
 * du bas prend la couleur de la famille. Serveur.
 */
export function Miniature({
  fiche,
  prioritaire = false,
}: {
  fiche: SupportCatalogue;
  prioritaire?: boolean;
}): React.JSX.Element {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={cheminMiniature(fiche.cle)}
      alt={`Première page : ${fiche.titre}`}
      width={LARGEUR_MINIATURE}
      height={HAUTEUR_MINIATURE}
      loading={prioritaire ? "eager" : "lazy"}
      decoding="async"
      data-miniature={fiche.cle}
      className="sb-miniature block h-auto w-full max-w-full rounded-xl border-b-[6px] object-cover object-top"
      style={{
        aspectRatio: `${LARGEUR_MINIATURE} / ${HAUTEUR_MINIATURE}`,
        borderColor: FAMILLES[fiche.categorie],
      }}
    />
  );
}
