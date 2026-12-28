import { Link } from "@/i18n/navigation";
import { Container } from "@/components/layout/Container";

/**
 * Mention de transparence (AI Act art. 50) sur la fiche de l'auteur signataire.
 * La charte éditoriale promet cette divulgation « sur la page de l'auteur » : elle doit
 * donc y figurer. Texte aligné sur /transparence : rédaction avec l'aide de l'IA,
 * contrôles automatiques, relecture humaine non systématique.
 */
export function TransparenceIaAuteur() {
  return (
    <Container className="py-6">
      <p className="border-border bg-paper text-fg-muted rounded-lg border px-4 py-3 text-[14px]">
        <strong className="text-fg">Transparence IA</strong>&nbsp;: les articles que Williams Jullin
        signe sur Axion-IA.com sont rédigés avec l&apos;aide de l&apos;IA, puis contrôlés
        automatiquement avant publication, sans relecture humaine systématique.{" "}
        <Link
          href="/transparence"
          className="text-terracotta-deep font-medium underline-offset-2 hover:underline"
        >
          Lire la politique de transparence
        </Link>
        .
      </p>
    </Container>
  );
}
