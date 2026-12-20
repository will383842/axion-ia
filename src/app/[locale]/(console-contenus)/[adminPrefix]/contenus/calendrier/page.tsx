// Calendrier du mois (lot L3) : Server Component, mois choisi par `?mois=AAAA-MM`.
import { Cadre } from "@/features/console-contenus/Cadre";
import { lireCalendrier, type JourCalendrier } from "@/features/console-contenus/contrat";
import { Mois, bornesDuMois, moisDemande } from "@/features/console-contenus/calendrier/Mois";
import { jourParis } from "@/server/content-gen/plan-365/jour";

export default async function PageCalendrier({
  params,
  searchParams,
}: {
  params: Promise<{ adminPrefix: string }>;
  searchParams: Promise<{ mois?: string | string[] }>;
}) {
  const [{ adminPrefix }, { mois: moisBrut }] = await Promise.all([params, searchParams]);
  // Un seul instant par requête.
  const maintenant = new Date();
  const aujourdhui = jourParis(maintenant);
  const mois = moisDemande(moisBrut, aujourdhui);
  const { debut, fin } = bornesDuMois(mois);
  const jours: ReadonlyArray<JourCalendrier> = await lireCalendrier(debut, fin, maintenant).catch(
    () => [],
  );
  return (
    <Cadre adminPrefix={adminPrefix} actif="calendrier">
      <Mois adminPrefix={adminPrefix} mois={mois} aujourdhui={aujourdhui} jours={jours} />
    </Cadre>
  );
}
