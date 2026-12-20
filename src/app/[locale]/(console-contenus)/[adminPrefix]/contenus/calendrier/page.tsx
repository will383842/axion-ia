// Page provisoire (lot L0) : le lot L3 la remplace. Le cadre (menu + garde) vient du layout et de `Cadre`.
import { Cadre } from "@/features/console-contenus/contrat-serveur";

export default async function PageCalendrier({
  params,
}: {
  params: Promise<{ adminPrefix: string }>;
}) {
  const { adminPrefix } = await params;
  return (
    <Cadre adminPrefix={adminPrefix} actif="calendrier">
      <h1>Calendrier</h1>
    </Cadre>
  );
}
