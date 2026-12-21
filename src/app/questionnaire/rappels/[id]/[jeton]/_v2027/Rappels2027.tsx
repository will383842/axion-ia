/**
 * « Ne plus recevoir de rappel » v2027 (maquette-questionnaires-clients, écrans rappels). Même action serveur, mêmes
 * champs cachés, mêmes textes : le GET n'écrit rien, seul le clic sur le bouton arrête les rappels. SERVEUR seulement.
 */
import { Icone } from "@/components/espace-ressources/v2027/Icone";

import { Coquille2027 } from "../../../../[id]/[jeton]/_v2027/Coquille2027";
import { arreterRappelsAction } from "../actions";
import { TEXTES_RAPPELS } from "../textes";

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
      <Coquille2027>
        <section className="etat ok" role="status" aria-labelledby="rappels-titre">
          <span className="ico">
            <Icone nom="ok" />
          </span>
          <h1 id="rappels-titre" className="et-t">
            {TEXTES_RAPPELS.fait}
          </h1>
          <p className="et-l">{TEXTES_RAPPELS.faitLigne}</p>
          {essai ? <p className="micro">{TEXTES_RAPPELS.essai}</p> : null}
        </section>
      </Coquille2027>
    );
  }
  return (
    <Coquille2027>
      <p className="surt">Questionnaire</p>
      <header className="pt">
        <h1 id="rappels-titre">{TEXTES_RAPPELS.question}</h1>
        <p>{TEXTES_RAPPELS.explication}</p>
      </header>
      <div className="card">
        {erreur === "trop" || erreur === "panne" ? (
          <p role="alert" className="msg err" style={{ marginTop: 0, marginBottom: 14 }}>
            <Icone nom="alert" />
            {TEXTES_RAPPELS[erreur]}
          </p>
        ) : null}
        <form action={arreterRappelsAction}>
          <input type="hidden" name="questionnaireId" value={id.toLowerCase()} />
          <input type="hidden" name="jeton" value={jeton} />
          {essai ? <input type="hidden" name="essai" value="1" /> : null}
          <button type="submit" className="btn full">
            <Icone nom="bell" />
            {TEXTES_RAPPELS.bouton}
          </button>
        </form>
        {essai ? <p className="micro">{TEXTES_RAPPELS.essai}</p> : null}
      </div>
    </Coquille2027>
  );
}
