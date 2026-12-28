/** L'espace personnel dessiné : fenêtre de navigateur, menu, quatre tuiles. Aucun montant, aucune photo. */
import { PictoTrait, type NomPictoTrait } from "@/components/pages-2027/socle/PictoTrait";

import { Apercu, mot, type ProprietesApercu } from "./Apercu";
import {
  APERCU_CARTE_AFFICHE,
  MARQUE,
  MENTION_EXEMPLE,
  MENU_ESPACE,
  PERSONNE_FICTIVE,
  QUESTION_ESPACE,
  SALUT,
  TUILES,
} from "./mots";

export function ApercuEspace({ idLegende, compact = false }: ProprietesApercu) {
  const tuiles: ReadonlyArray<[NomPictoTrait, string]> = [
    ["stylo", TUILES.declarer],
    ["courrier", TUILES.fiche],
    ...(APERCU_CARTE_AFFICHE ? [["livre", TUILES.commander] as [NomPictoTrait, string]] : []),
    ["courbe", TUILES.commissions],
  ];
  return (
    <Apercu genre="espace" compact={compact} {...(idLegende ? { idLegende } : {})}>
      <div className="aa-ap-fen">
        <div className="aa-ap-haut">
          <i />
          <i />
          <i />
          <span className="aa-ap-url" />
        </div>
        <div className="aa-ap-corps">
          <div className="aa-ap-menu">
            <b>{MARQUE}</b>
            {MENU_ESPACE.map((m, i) => (
              <span key={m} className={i === 0 ? "aa-ap-ici" : undefined}>
                <span className="aa-ap-mot">{mot(compact, m)}</span>
              </span>
            ))}
          </div>
          <div className="aa-ap-zone">
            <p className="aa-ap-salut">
              {mot(
                compact,
                <>
                  {SALUT} <em>{PERSONNE_FICTIVE.prenom}</em>
                </>,
              )}
            </p>
            <p className="aa-ap-etq">{mot(compact, QUESTION_ESPACE)}</p>
            <div className="aa-ap-tuiles">
              {tuiles.map(([picto, texte]) => (
                <p key={texte}>
                  <PictoTrait nom={picto} classe="aa-ap-ic" />
                  <span>{mot(compact, texte)}</span>
                </p>
              ))}
            </div>
          </div>
        </div>
      </div>
      {compact ? null : <p className="aa-ap-fictif">{MENTION_EXEMPLE}</p>}
    </Apercu>
  );
}
