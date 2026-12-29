// Un virement qui attend la fin d'un examen d'appel (page des commissions et versement du mois).
import Link from "next/link";

import {
  phraseLimite,
  TEXTES_VERSEMENT_EN_EXAMEN as T_EXAMEN,
  type VersementEnExamen,
} from "@/features/apporteurs-reseau/versements-en-examen";

/**
 * Un virement qui attend la fin d'un examen d'appel : la phrase, le lien vers la demande, et, à 7 jours ou moins de
 * la date limite de virement, le rappel daté. Lecture seule : ni alerte ni e-mail.
 */
export function AttenteExamen({ x, base }: { x: VersementEnExamen | undefined; base: string }) {
  if (!x) return null;
  const limite = phraseLimite(x);
  const cheminDemande = base.replace(/\/apporteurs\/commissions$/, "/collaborateurs/demandes");
  return (
    <div className="text-[length:var(--text-admin-sm)]">
      <p>{T_EXAMEN.ligne}</p>
      {x.demandeIds.map((id, i) => (
        <p key={id}>
          <Link href={`${cheminDemande}/${id}`} className="font-medium underline">
            {T_EXAMEN.lien(i + 1, x.demandeIds.length)}
          </Link>
        </p>
      ))}
      {limite ? <p className="font-semibold">{limite}</p> : null}
    </div>
  );
}
