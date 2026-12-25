import Link from "next/link";
import { BoutonAppel } from "@/components/pages-2027/socle/BoutonAppel";
import { Section } from "@/components/pages-2027/socle/Section";
import { Titre } from "@/components/pages-2027/socle/Titre";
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
    <Section fond="mocha" id="appel-final" etiquette="t-final">
      <Titre niveau={2} texte={titre} id="t-final" large />
      {appui ? <p className="rs-appui">{appui}</p> : null}
      <div className="gr-act">
        <BoutonAppel depuis={depuis} micro />
        <Link className="gr-lien" href="/fr/contact" prefetch={false}>
          Une question ? Nous écrire
        </Link>
      </div>
    </Section>
  );
}
