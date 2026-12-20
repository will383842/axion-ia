// Accueil de la console contenus (lot L1 de F156) : quatre tuiles, campagnes en cours,
// ce qui sort cette semaine. Server Component, lectures seules, aucune écriture.
// Une panne de base remonte à `error.tsx` : jamais de faux « Tout est à jour ».
import Link from "next/link";
import { CampagnesEnCours } from "@/features/console-contenus/accueil/CampagnesEnCours";
import { lireAccueil } from "@/features/console-contenus/accueil/lire-accueil";
import { Semaine } from "@/features/console-contenus/accueil/Semaine";
import { LigneEtat, Tuiles } from "@/features/console-contenus/accueil/Tuiles";
import { Cadre } from "@/features/console-contenus/contrat-serveur";
import { lienConsole } from "@/features/console-contenus/liens";

export const dynamic = "force-dynamic";

export default async function PageAccueil({
  params,
}: {
  params: Promise<{ adminPrefix: string }>;
}) {
  const { adminPrefix } = await params;
  // UN instant figé pour toute la requête.
  const d = await lireAccueil(new Date());
  return (
    <Cadre adminPrefix={adminPrefix} actif="accueil">
      <div className="cc-tete">
        <h1>Accueil</h1>
        <LigneEtat enPause={d.enPause} />
      </div>
      <Tuiles
        adminPrefix={adminPrefix}
        aRelire={d.aRelire}
        campagnesEnCours={d.campagnesEnCours}
        publiesSemaine={d.publiesSemaine}
        bloques={d.bloques}
      />
      <div className="cc-tete" style={{ marginTop: 28 }}>
        <h2>Campagnes en cours</h2>
        <Link
          href={lienConsole(adminPrefix, "campagnes", undefined, "nouvelle")}
          className="cc-btn cc-btn-p"
        >
          + Nouvelle campagne
        </Link>
      </div>
      <CampagnesEnCours adminPrefix={adminPrefix} campagnes={d.campagnes} />
      <h2 style={{ marginTop: 28 }}>Ce qui sort cette semaine</h2>
      <Semaine adminPrefix={adminPrefix} jours={d.semaine} aujourdhui={d.aujourdhui} />
    </Cadre>
  );
}
