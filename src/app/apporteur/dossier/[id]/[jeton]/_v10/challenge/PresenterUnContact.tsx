import type { ContactPresente, EtatPresente } from "@/features/apporteurs-reseau/presentation-lien";

import { Carte } from "../blocs/Carte";
import { EnTeteSection } from "../blocs/EnTeteSection";
import { EtatErreur } from "../blocs/EtatErreur";
import { EtatVide } from "../blocs/EtatVide";

const TITRE = "Présenter un contact";
const PHRASE = "Une personne veut rejoindre le réseau ? Donnez-lui votre lien personnel.";
const ETATS: Readonly<Record<EtatPresente, string>> = {
  en_signature: "En signature",
  signe: "Signé",
};
/**
 * Lien personnel et liste des contacts présentés (prénom, initiale, état). Serveur, sans JavaScript.
 * Les données viennent de `presentation-lien.ts`, lues pour le SEUL apporteur de la page. `erreur` : la lecture
 * a échoué. Pas encore branché dans l'espace.
 */
export function PresenterUnContact(
  props:
    | { erreur: true; hrefReessayer: string }
    | { erreur?: false; lien: string | null; presentes: readonly ContactPresente[] },
): React.JSX.Element {
  return (
    <section id="presenter-un-contact" className="flex flex-col gap-4">
      <EnTeteSection titre={TITRE} phrase={PHRASE} />
      {props.erreur ? (
        <EtatErreur href={props.hrefReessayer} />
      ) : (
        <>
          <Carte>
            <h3 className="text-fg text-[20px] font-extrabold">Votre lien personnel</h3>
            {props.lien ? (
              <>
                <p
                  data-lien-presentation=""
                  className="bg-sand text-fg mt-3 rounded-xl p-4 text-[18px] leading-relaxed break-all select-all"
                >
                  {props.lien}
                </p>
                <p className="text-fg-soft mt-3 text-[18px] leading-relaxed">
                  Copiez-le et envoyez-le vous-même à la personne. Il compte seulement si elle n’a
                  encore ni candidature ni contrat chez Axion-IA.com. Si plusieurs apporteurs la
                  présentent, c’est le premier lien enregistré qui compte.
                </p>
              </>
            ) : (
              <p className="text-fg mt-3 text-[18px] leading-relaxed">
                Votre lien n’est pas disponible. Écrivez-nous à contact@axion-ia.com.
              </p>
            )}
          </Carte>
          {props.presentes.length === 0 ? (
            <EtatVide
              icone="partager"
              phrase="Aucun contact présenté pour le moment. Une personne apparaît ici quand son dossier est ouvert."
            />
          ) : (
            <Carte>
              <h3 className="text-fg text-[20px] font-extrabold">Vos contacts présentés</h3>
              <p className="text-fg-soft mt-1 text-[18px] leading-relaxed">
                Une personne apparaît ici quand son dossier est ouvert.
              </p>
              <ul className="divide-border mt-2 divide-y">
                {props.presentes.map((c, i) => (
                  <li
                    key={i}
                    className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 py-3"
                  >
                    <span className="text-fg min-w-0 text-[19px] font-bold break-words">
                      {c.prenom} {c.initiale}
                    </span>
                    <span className="text-fg-soft text-[18px]">{ETATS[c.etat]}</span>
                  </li>
                ))}
              </ul>
            </Carte>
          )}
        </>
      )}
    </section>
  );
}
