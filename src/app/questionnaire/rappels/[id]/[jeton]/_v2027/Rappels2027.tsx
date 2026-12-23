/**
 * « Ne plus recevoir de rappel » v2027 (maquette-questionnaires-clients, écrans rappels). Même action serveur, mêmes
 * champs cachés, mêmes textes : le GET n'écrit rien, seul le clic sur le bouton arrête les rappels. SERVEUR seulement.
 * Idée visuelle : la cloche et son interrupteur (`visuels.tsx`). Feuille : `public/refonte/pages/questionnaire-rappels.css`.
 */
import { Icone } from "@/components/espace-ressources/v2027/Icone";

import { Coquille2027 } from "../../../../[id]/[jeton]/_v2027/Coquille2027";
import { arreterRappelsAction } from "../actions";
import { TEXTES_RAPPELS } from "../textes";
import { ClocheVisuel } from "./visuels";

/** « C'est noté : vous ne recevrez plus de rappel. » : ce qui suit les deux-points passe en accent. */
function TitreFait() {
  const [avant, ...reste] = TEXTES_RAPPELS.fait.split(" : ");
  const apres = reste.join(" : ");
  return (
    <h1 id="rappels-titre" className="qr-h">
      {apres ? (
        <>
          {avant} : <em>{apres}</em>
        </>
      ) : (
        TEXTES_RAPPELS.fait
      )}
    </h1>
  );
}

export function Rappels2027({
  id,
  jeton,
  essai,
  erreur,
  fait,
}: {
  id: string;
  jeton: string;
  essai: boolean;
  erreur: string | null;
  fait: boolean;
}) {
  if (fait) {
    return (
      <Coquille2027 feuilleEnPlus="questionnaire-rappels">
        <div className="qr qr-fait">
          <figure className="qr-fig">
            <ClocheVisuel fait />
          </figure>
          <section className="qr-t" role="status" aria-labelledby="rappels-titre">
            <p className="qr-tag">
              <Icone nom="ok" />
              Rappels arrêtés
            </p>
            <TitreFait />
            <p className="qr-l qr-lien">
              <Icone nom="link" />
              {TEXTES_RAPPELS.faitLigne}
            </p>
            {essai ? <p className="qr-micro">{TEXTES_RAPPELS.essai}</p> : null}
          </section>
        </div>
      </Coquille2027>
    );
  }
  return (
    <Coquille2027 feuilleEnPlus="questionnaire-rappels">
      <div className="qr">
        <figure className="qr-fig">
          <ClocheVisuel fait={false} />
        </figure>
        <section className="qr-t" aria-labelledby="rappels-titre">
          <h1 id="rappels-titre" className="qr-h">
            {TEXTES_RAPPELS.question}
          </h1>
          <p className="qr-l">{TEXTES_RAPPELS.explication}</p>
          {erreur === "trop" || erreur === "panne" ? (
            <p role="alert" className="qr-err">
              <Icone nom="alert" />
              {TEXTES_RAPPELS[erreur]}
            </p>
          ) : null}
          <form action={arreterRappelsAction} className="qr-form">
            <input type="hidden" name="questionnaireId" value={id.toLowerCase()} />
            <input type="hidden" name="jeton" value={jeton} />
            {essai ? <input type="hidden" name="essai" value="1" /> : null}
            <button type="submit" className="btn">
              <Icone nom="bell" />
              {TEXTES_RAPPELS.bouton}
            </button>
          </form>
          {essai ? <p className="qr-micro">{TEXTES_RAPPELS.essai}</p> : null}
        </section>
      </div>
    </Coquille2027>
  );
}
