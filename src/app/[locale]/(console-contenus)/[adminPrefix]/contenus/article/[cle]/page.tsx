// Fiche d'un contenu (page provisoire, titre seul) : le lot L5 la remplace.
// La clé est `a-<articleId>`, `j-<jobId>` ou `s-<idSujet>` (voir `contrat.ts`) ; toute autre forme : 404.
import { notFound } from "next/navigation";
import { Cadre } from "@/features/console-contenus/contrat-serveur";
import { lireCleFicheUrl } from "@/features/console-contenus/liens";

export default async function PageFiche({
  params,
}: {
  params: Promise<{ adminPrefix: string; cle: string }>;
}) {
  const { adminPrefix, cle } = await params;
  const lue = lireCleFicheUrl(cle);
  if (!lue) notFound();
  return (
    <Cadre adminPrefix={adminPrefix} actif="accueil">
      <h1>Fiche</h1>
    </Cadre>
  );
}
