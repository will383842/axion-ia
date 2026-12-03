/**
 * G3 — lien d'une page ville vers la fiche galerie de sa propre image.
 * Composant serveur, aucun JavaScript. Rien tant que la fiche n'est pas indexable.
 * Le texte n'emprunte rien à la base (pas de titre, donc ni prix ni promesse).
 */
import { Link } from "@/i18n/navigation";
import { Container } from "@/components/layout/Container";
import { ficheGalerieDeVille } from "@/server/image-bank/liens-croises";

interface Props {
  readonly villeSlug: string;
  readonly villeNom: string;
}

export async function LienImageVille({ villeSlug, villeNom }: Props) {
  const slug = await ficheGalerieDeVille(villeSlug, villeNom);
  if (!slug) return null;
  return (
    <Container>
      <p className="py-6 text-base">
        <Link
          href={{ pathname: "/galerie/[slug]", params: { slug } }}
          className="text-fg font-semibold underline-offset-4 hover:underline"
        >
          {`Voir l'image de ${villeNom} dans la galerie`}
        </Link>
      </p>
    </Container>
  );
}
