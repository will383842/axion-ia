// Page provisoire (lot L0) : le lot L4 la remplace. Le cadre (menu + garde) vient du layout et de `Cadre`.
import { Cadre } from "@/features/console-contenus/contrat-serveur";

export default async function PageCampagnes({
  params,
}: {
  params: Promise<{ adminPrefix: string }>;
}) {
  const { adminPrefix } = await params;
  return (
    <Cadre adminPrefix={adminPrefix} actif="campagnes">
      <h1>Campagnes</h1>
    </Cadre>
  );
}
