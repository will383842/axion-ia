/** La carte de visite, recto et verso. Le carré du verso est un motif fixe, pas un code lisible. */
import { Apercu, mot, type ProprietesApercu } from "./Apercu";
import {
  APERCU_CARTE_AFFICHE,
  MARQUE,
  MENTION_EXEMPLE,
  NOM_CARTE,
  PASTILLE_CARTE,
  ROLE_CARTE,
  SIGNATURE_CARTE,
} from "./mots";

/** Sept rangées de sept cases : 1 = case pleine. */
const MOTIF = "1110111101010111101010001010101110110101011101011";

export function ApercuCarte({ idLegende, compact = false }: ProprietesApercu) {
  if (!APERCU_CARTE_AFFICHE) return null;
  return (
    <Apercu genre="carte" compact={compact} {...(idLegende ? { idLegende } : {})}>
      <div className="aa-ap-recto">
        <p className="aa-ap-marque">{MARQUE}</p>
        <p>
          <b>{mot(compact, NOM_CARTE)}</b>
          <span>{mot(compact, ROLE_CARTE)}</span>
        </p>
        <p>
          {mot(
            compact,
            <>
              {SIGNATURE_CARTE.debut} <em>{SIGNATURE_CARTE.accent}</em>
            </>,
          )}
        </p>
      </div>
      {compact ? null : (
        <div className="aa-ap-verso">
          <span className="aa-ap-qr">
            {[...MOTIF].map((v, i) => (
              <i key={i} className={v === "1" ? "aa-ap-plein" : undefined} />
            ))}
          </span>
          <p>{PASTILLE_CARTE}</p>
        </div>
      )}
      {compact ? null : <p className="aa-ap-fictif">{MENTION_EXEMPLE}</p>}
    </Apercu>
  );
}
