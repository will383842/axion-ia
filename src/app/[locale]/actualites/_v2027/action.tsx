/** Encarts d'action des actualités et des guides. Composants SERVEUR, aucun script. */
import Link from "next/link";
import { BoutonAppel } from "@/components/pages-2027/socle/BoutonAppel";

/** Phrases déjà employées sur le blog. */
const TITRE = "Une question sur l’IA dans votre entreprise ?";
const APPUI = "Un échange, en visio ou par téléphone, gratuit et sans engagement.";

function Action({ depuis, classe }: { depuis: string; classe: string }) {
  return (
    <div className={classe}>
      <p className="ac-action-t">{TITRE}</p>
      <p>{APPUI}</p>
      <div className="ac-action-b">
        <BoutonAppel depuis={depuis} />
        <Link className="ac-contour" href="/fr/journee-ia" prefetch={false}>
          Voir la Journée IA
        </Link>
      </div>
    </div>
  );
}

/** En tête de la colonne de droite. */
export function CarteAction2027({ depuis }: { depuis: string }) {
  return <Action depuis={depuis} classe="ac-action" />;
}

/** Au fil du texte, entre deux sections. */
export function EncartMilieu2027({ depuis }: { depuis: string }) {
  return <Action depuis={depuis} classe="ac-action ac-action--milieu" />;
}
