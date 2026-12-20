// Page provisoire (lot L0) : le lot L7 la remplace. Le cadre (menu + garde) vient du layout et de `Cadre`.
import { Cadre } from "@/features/console-contenus/contrat-serveur";

export default async function PageReglages({
  params,
}: {
  params: Promise<{ adminPrefix: string }>;
}) {
  const { adminPrefix } = await params;
  return (
    <Cadre adminPrefix={adminPrefix} actif="reglages">
      <h1>Réglages</h1>
    </Cadre>
  );
}
