// Accueil de la console contenus (lot L1 de F156) : quatre tuiles, campagnes en cours,
// ce qui sort cette semaine. Server Component, lectures seules, aucune écriture.
// Une panne de base remonte à `error.tsx` : jamais de faux « Tout est à jour ».
import Link from "next/link";
import { auth } from "@/auth";
import { AvertissementBrouillons } from "@/features/console-contenus/AvertissementBrouillons";
import { CampagnesEnCours } from "@/features/console-contenus/accueil/CampagnesEnCours";
import { lireAccueil } from "@/features/console-contenus/accueil/lire-accueil";
import { Semaine } from "@/features/console-contenus/accueil/Semaine";
import { LigneEtat, Tuiles } from "@/features/console-contenus/accueil/Tuiles";
import { peutLancerCampagne } from "@/features/console-contenus/campagnes/droit-lancer";
import { Cadre } from "@/features/console-contenus/contrat-serveur";
import { lienConsole } from "@/features/console-contenus/liens";

export const dynamic = "force-dynamic";

const FORMAT_DATE = new Intl.DateTimeFormat("fr-FR", {
  weekday: "long",
  day: "numeric",
  month: "long",
  timeZone: "UTC",
});

/** « Lundi 21 décembre » depuis le jour de Paris « AAAA-MM-JJ ». */
function dateLongue(jour: string): string {
  const t = FORMAT_DATE.format(new Date(`${jour}T12:00:00.000Z`));
  return t.charAt(0).toUpperCase() + t.slice(1);
}

export default async function PageAccueil({
  params,
}: {
  params: Promise<{ adminPrefix: string }>;
}) {
  const { adminPrefix } = await params;
  // UN instant figé pour toute la requête.
  const d = await lireAccueil(new Date());
  const session = (await auth()) as { user?: { role?: string | null } | null } | null;
  const peutLancer = peutLancerCampagne(session?.user?.role);
  return (
    <Cadre adminPrefix={adminPrefix} actif="accueil">
      <h1>
        Bonjour, voici votre <em>semaine</em>
      </h1>
      <p className="cc-date">
        {dateLongue(d.aujourdhui)} · <LigneEtat enPause={d.enPause} />
      </p>
      <Tuiles
        adminPrefix={adminPrefix}
        aRelire={d.aRelire}
        campagnesEnCours={d.campagnesEnCours}
        publiesSemaine={d.publiesSemaine}
        bloques={d.bloques}
      />
      <div className="cc-tete" style={{ marginTop: 28 }}>
        <h2>
          Campagnes <em>en cours</em>
        </h2>
        {peutLancer ? (
          <Link
            href={lienConsole(adminPrefix, "campagnes", { nouvelle: 1 }, "nouvelle")}
            className="cc-btn cc-btn-p"
          >
            + Nouvelle campagne
          </Link>
        ) : null}
      </div>
      <div style={{ marginTop: 12 }}>
        <AvertissementBrouillons
          adminPrefix={adminPrefix}
          brouillons={d.campagnesEnCours > 0 ? d.aRelire : null}
        />
        <CampagnesEnCours
          adminPrefix={adminPrefix}
          campagnes={d.campagnes}
          peutLancer={peutLancer}
        />
      </div>
      <h2>
        Ce qui sort <em>cette semaine</em>
      </h2>
      <Semaine adminPrefix={adminPrefix} jours={d.semaine} aujourdhui={d.aujourdhui} />
    </Cadre>
  );
}
