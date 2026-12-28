// Calendrier du mois (lot L3) : Server Component, mois choisi par `?mois=AAAA-MM`.
// Une panne de lecture remonte à `error.tsx` : jamais « Rien de prévu » à sa place.
import { auth } from "@/auth";
import { peutLancerCampagne } from "@/features/console-contenus/campagnes/droit-lancer";
import {
  aujourdhuiParis,
  bornesMois,
  type JourCalendrier,
} from "@/features/console-contenus/contrat";
import { Cadre, lireCalendrier } from "@/features/console-contenus/contrat-serveur";
import { Mois, moisDemande } from "@/features/console-contenus/calendrier/Mois";
import { CampagnesDuMois } from "@/features/console-contenus/calendrier/CampagnesDuMois";
import {
  lireCampagnesDuMois,
  type DonneesCampagnesMois,
} from "@/features/console-contenus/calendrier/lire-campagnes-mois";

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
  const aujourdhui = aujourdhuiParis(maintenant);
  const mois = moisDemande(moisBrut, aujourdhui);
  const [annee, numero] = mois.split("-").map(Number) as [number, number];
  const { debut, fin } = bornesMois(annee, numero);
  const session = (await auth()) as { user?: { role?: string | null } | null } | null;
  const ecriture = peutLancerCampagne(session?.user?.role);
  const [jours, campagnes]: [ReadonlyArray<JourCalendrier>, DonneesCampagnesMois] =
    await Promise.all([lireCalendrier(debut, fin), lireCampagnesDuMois(debut, fin, maintenant)]);
  return (
    <Cadre adminPrefix={adminPrefix} actif="calendrier">
      <Mois adminPrefix={adminPrefix} mois={mois} aujourdhui={aujourdhui} jours={jours} />
      <CampagnesDuMois adminPrefix={adminPrefix} donnees={campagnes} ecriture={ecriture} />
    </Cadre>
  );
}
