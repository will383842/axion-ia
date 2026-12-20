// Campagnes (lot L4 de F156) : trois groupes de cartes. Le cadre (menu + garde) vient du layout.
// « + Nouvelle campagne » renvoie à l'assistant existant ; le formulaire simple viendra avec F159.
import { auth } from "@/auth";
import { Cadre } from "@/features/console-contenus/Cadre";
import { Cartes, type Campagne } from "@/features/console-contenus/campagnes/Cartes";
import { peutEcrire } from "@/server/auth/habilitations";
import { listCampaigns } from "@/server/actions/content-gen/coverage";

export const dynamic = "force-dynamic";

async function lireCampagnes(): Promise<Campagne[]> {
  try {
    const [actives, finies] = await Promise.all([
      listCampaigns({ view: "active", pageSize: 200 }),
      listCampaigns({ view: "terminated", pageSize: 200 }),
    ]);
    return [...actives.rows, ...finies.rows];
  } catch {
    return []; // bases factices du build, ou lecture refusée : page vide plutôt qu'erreur
  }
}

export default async function PageCampagnes({
  params,
}: {
  params: Promise<{ adminPrefix: string }>;
}) {
  const { adminPrefix } = await params;
  const maintenant = new Date();
  const session = (await auth().catch(() => null)) as {
    user?: { role?: string | null } | null;
  } | null;
  const ecriture = peutEcrire(session?.user?.role ?? null);
  const campagnes = await lireCampagnes();
  return (
    <Cadre adminPrefix={adminPrefix} actif="campagnes">
      <div className="cc-tete">
        <h1>Campagnes</h1>
        <a
          id="nouvelle"
          className="cc-btn cc-btn-p"
          href={`/fr/${adminPrefix}/content-gen/campaigns/new`}
        >
          + Nouvelle campagne
        </a>
      </div>
      <Cartes
        campagnes={campagnes}
        adminPrefix={adminPrefix}
        ecriture={ecriture}
        maintenant={maintenant}
      />
    </Cadre>
  );
}
