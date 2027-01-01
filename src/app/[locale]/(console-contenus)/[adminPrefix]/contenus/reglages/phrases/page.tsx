// Phrases interdites (lot A2) : ajouter, activer ou désactiver, supprimer.
import { Cadre } from "@/features/console-contenus/contrat-serveur";
import { lienConsole } from "@/features/console-contenus/liens";
import { peutLancerCampagne } from "@/features/console-contenus/campagnes/droit-lancer";
import { Phrases } from "@/features/console-contenus/reglages/phrases/Phrases";
import { peutSupprimer, roleCourant } from "@/features/console-contenus/reglages/sources/commun";
import { listBannedPhrases } from "@/server/actions/content-gen/banned-phrases";
import "@/features/console-contenus/reglages/sources/page-reglage.css";

export const dynamic = "force-dynamic";

export default async function PagePhrases({
  params,
}: {
  params: Promise<{ adminPrefix: string }>;
}) {
  const { adminPrefix } = await params;
  const role = await roleCourant();
  const peutVoir = peutLancerCampagne(role);
  const phrases = peutVoir ? await listBannedPhrases().catch(() => null) : null;

  return (
    <Cadre adminPrefix={adminPrefix} actif="reglages">
      <a className="cc-rg-retour" href={lienConsole(adminPrefix, "reglages")}>
        ← Réglages
      </a>
      <h1>
        Les phrases <em>interdites</em>
      </h1>
      <p className="cc-date">Les formules qu’aucun article ne doit écrire.</p>
      {peutVoir ? (
        <Phrases phrases={phrases} peutRetirer={peutSupprimer(role)} />
      ) : (
        <p role="status">Votre accès ne permet pas de voir les phrases.</p>
      )}
    </Cadre>
  );
}
