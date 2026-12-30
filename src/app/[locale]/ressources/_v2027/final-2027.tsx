import Link from "next/link";
import { BandeauNuit } from "@/components/pages-2027/socle/BandeauNuit";
import { BoutonAppel } from "@/components/pages-2027/socle/BoutonAppel";
import type { TexteAccent } from "@/components/pages-2027/socle/texte";

/**
 * Dernier écran des ressources (maquette du 19/12) : titre, phrase d'appui facultative, UN seul « Réserver un appel »
 * (adresse du registre) et le lien d'écriture. La micro-ligne « Un échange, en visio ou par téléphone… » vient de
 * `PREMIER_CONTACT` via `BoutonAppel`.
 */
export function FinalRessources2027({
  titre,
  appui,
  depuis,
}: {
  titre: TexteAccent;
  appui?: string;
  depuis: string;
}) {
  return (
    <BandeauNuit titre={titre} appui={appui}>
      <BoutonAppel depuis={depuis} micro />
      <Link href="/fr/contact" prefetch={false}>
        Une question ? Nous écrire
      </Link>
    </BandeauNuit>
  );
}
