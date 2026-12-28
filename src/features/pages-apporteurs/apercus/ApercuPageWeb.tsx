/** La page web au nom de la personne fictive, dans un téléphone. Initiales à la place d'une photo. */
import { Apercu, mot, type ProprietesApercu } from "./Apercu";
import { ECRIRE, MENTION_EXEMPLE, PERSONNE_FICTIVE, TITRE_PAGE_WEB } from "./mots";

export function ApercuPageWeb({ idLegende, compact = false }: ProprietesApercu) {
  return (
    <Apercu genre="page" compact={compact} {...(idLegende ? { idLegende } : {})}>
      <div className="aa-ap-tel">
        <p className="aa-ap-adresse">{mot(compact, PERSONNE_FICTIVE.adresse)}</p>
        <p className="aa-ap-rond">{mot(compact, PERSONNE_FICTIVE.initiales)}</p>
        <p className="aa-ap-titre">{mot(compact, TITRE_PAGE_WEB)}</p>
        <div className="aa-ap-lignes">
          <span className="aa-ap-barre" />
          <span className="aa-ap-barre" />
          <span className="aa-ap-barre" />
        </div>
        <p className="aa-ap-bouton">{mot(compact, ECRIRE)}</p>
      </div>
      {compact ? null : <p className="aa-ap-fictif">{MENTION_EXEMPLE}</p>}
    </Apercu>
  );
}
