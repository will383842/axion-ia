import { TEXTES_ACCES } from "../textes-v10/acces";

import { LienDiscret, MAILTO_CONTACT } from "./EcranAcces";

/** « Pas de message ? » : un <details> (aucun JavaScript). Le même pour toute adresse. Serveur. */
export function PasDeMessage() {
  const t = TEXTES_ACCES.pasDeMessage;
  return (
    <details className="bg-sand mt-4 rounded-2xl p-5">
      <summary className="text-fg min-h-[48px] cursor-pointer text-[18px] font-bold">
        {t.titre}
      </summary>
      <p className="text-fg-soft mt-3 text-[18px] leading-relaxed">{t.phrase}</p>
      <div className="mt-3 flex flex-col items-start">
        <LienDiscret href="/apporteur/dossier/retrouver">{t.renvoyer}</LienDiscret>
        <LienDiscret href={MAILTO_CONTACT}>{TEXTES_ACCES.nousEcrire}</LienDiscret>
      </div>
    </details>
  );
}
