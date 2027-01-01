// Photos (lot A2) : la banque, ses crédits, et les articles en ligne qui n'en ont pas.
import { Cadre } from "@/features/console-contenus/contrat-serveur";
import { lienConsole } from "@/features/console-contenus/liens";
import { peutLancerCampagne } from "@/features/console-contenus/campagnes/droit-lancer";
import { lirePhotos } from "@/features/console-contenus/reglages/photos/lire-photos";
import { Photos } from "@/features/console-contenus/reglages/photos/Photos";
import { roleCourant } from "@/features/console-contenus/reglages/sources/commun";
import "@/features/console-contenus/reglages/sources/page-reglage.css";
import "@/features/console-contenus/reglages/photos/photos.css";

export const dynamic = "force-dynamic";

export default async function PagePhotos({ params }: { params: Promise<{ adminPrefix: string }> }) {
  const { adminPrefix } = await params;
  const peutVoir = peutLancerCampagne(await roleCourant());
  const lecture = peutVoir ? await lirePhotos() : null;

  return (
    <Cadre adminPrefix={adminPrefix} actif="reglages">
      <a className="cc-rg-retour" href={lienConsole(adminPrefix, "reglages")}>
        ← Réglages
      </a>
      <h1>
        Les <em>photos</em>
      </h1>
      <p className="cc-date">La banque de photos et leurs crédits.</p>
      {lecture ? (
        <Photos {...lecture} />
      ) : (
        <p role="status">Votre accès ne permet pas de voir les photos.</p>
      )}
    </Cadre>
  );
}
