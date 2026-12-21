// Calendrier du mois (lot L3) : Server Component, mois choisi par `?mois=AAAA-MM`.
// Une panne de lecture remonte à `error.tsx` : jamais « Rien de prévu » à sa place.
import {
  aujourdhuiParis,
  bornesMois,
  type JourCalendrier,
} from "@/features/console-contenus/contrat";
import { Cadre, lireCalendrier } from "@/features/console-contenus/contrat-serveur";
import { Mois, moisDemande } from "@/features/console-contenus/calendrier/Mois";

export default async function PageCalendrier({
  params,
  searchParams,
}: {
  params: Promise<{ adminPrefix: string }>;
  searchParams: Promise<{ mois?: string | string[] }>;
}) {
  const [{ adminPrefix }, { mois: moisBrut }] = await Promise.all([params, searchParams]);
  // Un seul instant par requête.
  const aujourdhui = aujourdhuiParis(new Date());
  const mois = moisDemande(moisBrut, aujourdhui);
  const [annee, numero] = mois.split("-").map(Number) as [number, number];
  const { debut, fin } = bornesMois(annee, numero);
  const jours: ReadonlyArray<JourCalendrier> = await lireCalendrier(debut, fin);
  return (
    <Cadre adminPrefix={adminPrefix} actif="calendrier">
      <Mois adminPrefix={adminPrefix} mois={mois} aujourdhui={aujourdhui} jours={jours} />
    </Cadre>
  );
}
