// Sources des actualités (lot A2) : voir, ajouter, couper, modifier, retirer.
import { Cadre } from "@/features/console-contenus/contrat-serveur";
import { lienConsole } from "@/features/console-contenus/liens";
import { peutLancerCampagne } from "@/features/console-contenus/campagnes/droit-lancer";
import { peutSupprimer, roleCourant } from "@/features/console-contenus/reglages/sources/commun";
import { Sources } from "@/features/console-contenus/reglages/sources/Sources";
import { listRssSourcesFromDb } from "@/server/actions/content-gen/rss-sources";
import "@/features/console-contenus/reglages/sources/page-reglage.css";

export const dynamic = "force-dynamic";

export default async function PageSources({
  params,
}: {
  params: Promise<{ adminPrefix: string }>;
}) {
  const { adminPrefix } = await params;
  const role = await roleCourant();
  const peutVoir = peutLancerCampagne(role);
  const sources = peutVoir ? await listRssSourcesFromDb().catch(() => null) : null;

  return (
    <Cadre adminPrefix={adminPrefix} actif="reglages">
      <a className="cc-rg-retour" href={lienConsole(adminPrefix, "reglages")}>
        ← Réglages
      </a>
      <h1>
        Les <em>sources</em>
      </h1>
      <p className="cc-date">Les sites qu’on surveille pour écrire les actualités.</p>
      {peutVoir ? (
        <Sources sources={sources} peutRetirer={peutSupprimer(role)} />
      ) : (
        <p role="status">Votre accès ne permet pas de voir les sources.</p>
      )}
    </Cadre>
  );
}
