// Campagnes (lot L4 de F156) : trois groupes de cartes. Le cadre (menu + garde) vient du layout.
// « + Nouvelle campagne » renvoie à l'assistant existant ; le formulaire simple viendra avec F159.
import { auth } from "@/auth";
import { Cadre } from "@/features/console-contenus/contrat-serveur";
import { Cartes, type Campagne } from "@/features/console-contenus/campagnes/Cartes";
import { lienNouvelleCampagneAxion } from "@/features/console-contenus/liens";
import { peutEcrire } from "@/server/auth/habilitations";
import { listCampaigns } from "@/server/actions/content-gen/coverage";

export const dynamic = "force-dynamic";

// Pas de repli silencieux : une panne de lecture remonte à `error.tsx`.
async function lireCampagnes(): Promise<Campagne[]> {
  const [actives, finies] = await Promise.all([
    listCampaigns({ view: "active", pageSize: 200 }),
    listCampaigns({ view: "terminated", pageSize: 200 }),
  ]);
  return [...actives.rows, ...finies.rows];
}

export default async function PageCampagnes({
  params,
  searchParams,
}: {
  params: Promise<{ adminPrefix: string }>;
  searchParams?: Promise<{ erreur?: string | string[] }>;
}) {
  const { adminPrefix } = await params;
  const brut = (await searchParams)?.erreur;
  const erreur = (Array.isArray(brut) ? brut[0] : brut)?.slice(0, 300);
  const maintenant = new Date();
  const session = (await auth()) as { user?: { role?: string | null } | null } | null;
  const ecriture = peutEcrire(session?.user?.role ?? null);
  const campagnes = await lireCampagnes();
  return (
    <Cadre adminPrefix={adminPrefix} actif="campagnes">
      <div className="cc-tete">
        <h1>
          Vos <em>campagnes</em>
        </h1>
        <a id="nouvelle" className="cc-btn cc-btn-p" href={lienNouvelleCampagneAxion(adminPrefix)}>
          + Nouvelle campagne
        </a>
      </div>
      <p className="cc-date">
        Une campagne = une série d&apos;articles sur un thème, écrits et publiés au fil des jours.
      </p>
      {erreur ? (
        <p role="alert" className="cc-camp-erreur">
          <strong>Action non faite.</strong> {erreur}
        </p>
      ) : null}
      <Cartes
        campagnes={campagnes}
        adminPrefix={adminPrefix}
        ecriture={ecriture}
        maintenant={maintenant}
      />
    </Cadre>
  );
}
