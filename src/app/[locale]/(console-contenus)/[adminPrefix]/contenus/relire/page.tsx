// Page provisoire (lot L0) : le lot L2 la remplace. Le cadre (menu + garde) vient du layout et de `Cadre`.
import { Cadre } from "@/features/console-contenus/contrat-serveur";

export default async function PageARelire({
  params,
}: {
  params: Promise<{ adminPrefix: string }>;
}) {
  const { adminPrefix } = await params;
  return (
    <Cadre adminPrefix={adminPrefix} actif="relire">
      <h1>À relire</h1>
    </Cadre>
  );
}
