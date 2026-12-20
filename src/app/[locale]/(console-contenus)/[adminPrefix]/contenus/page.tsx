// Page provisoire (lot L0) : le lot L1 la remplace. Le cadre (menu + garde) vient du layout et de `Cadre`.
import { Cadre } from "@/features/console-contenus/contrat-serveur";

export default async function PageAccueil({
  params,
}: {
  params: Promise<{ adminPrefix: string }>;
}) {
  const { adminPrefix } = await params;
  return (
    <Cadre adminPrefix={adminPrefix} actif="accueil">
      <h1>Accueil</h1>
    </Cadre>
  );
}
