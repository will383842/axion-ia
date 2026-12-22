/**
 * Lot 7 (audit 22/12/2026) — quelques images de la galerie sous une page de service.
 * Composant serveur, aucun JavaScript client. Images différées, largeur et hauteur déclarées
 * (CLS = 0). Rien tant qu'aucune fiche indexable n'existe. Le texte vient de la base (alt) ;
 * aucun slogan ni titre ajouté ici.
 */
import Image from "next/image";
import { Link } from "@/i18n/navigation";
import { Container } from "@/components/layout/Container";
import { fichesGaleriePourService, type FicheService } from "@/server/image-bank/liens-croises";

interface Props {
  readonly fiches: ReadonlyArray<FicheService>;
}

export async function ImagesGalerieService({ fiches }: Props) {
  if (fiches.length === 0) return null;
  return (
    <Container>
      <ul className="grid grid-cols-2 gap-4 py-6 md:grid-cols-4">
        {fiches.map((f) => (
          <li key={f.slug}>
            <Link href={{ pathname: "/galerie/[slug]", params: { slug: f.slug } }}>
              <Image
                src={f.src}
                alt={f.alt}
                width={f.width}
                height={f.height}
                loading="lazy"
                sizes="(min-width: 768px) 25vw, 50vw"
                className="h-auto w-full rounded-lg"
              />
            </Link>
          </li>
        ))}
      </ul>
    </Container>
  );
}

/** Ligne unique posée en bas d'une page de service : lit la base puis rend les images. */
export async function ImagesGalerieServiceBloc({
  modules,
}: {
  readonly modules: ReadonlyArray<string>;
}) {
  return <ImagesGalerieService fiches={await fichesGaleriePourService(modules)} />;
}
