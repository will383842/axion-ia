import type { DeclarationVue } from "@/features/apporteurs-reseau/declaration-entreprise";
import {
  LIBELLE_ETAT_DECLARATION,
  type EtatDeclaration,
} from "@/features/apporteurs-reseau/declaration-regles";
import type { CommissionDeLaPresentation } from "@/features/apporteurs-reseau/prestation-presentation";

import { TEXTES_DECLARATION, texteEtat } from "../../textes-declaration";
import { PastilleInitiales } from "../blocs/PastilleInitiales";
import { Icone, type NomIcone } from "../icones";
import { TEXTES_ENTREPRISES as T } from "../textes-v10/entreprises";

/** La forme de l'état (icône) : le mot est toujours écrit à côté, la couleur ne porte jamais seule. */
const FORME: Record<EtatDeclaration, NomIcone | null> = {
  a_l_etude: "horloge",
  sans_reponse: "horloge",
  en_attente: "horloge",
  reservee: "cadenas",
  confirmee: "cadenas",
  expiree: "coche",
  terminee: "coche",
  validee: "cadenas",
  non_disponible: null,
};

const date = (d: Date) =>
  d.toLocaleDateString("fr-FR", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Europe/Paris",
  });

/** Un montant ENREGISTRÉ (en centimes) écrit en euros : une mise en forme, jamais un calcul. */
const euros = (cents: number) =>
  `${(cents / 100).toLocaleString("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €`;

/**
 * La phrase d'état datée, UNE seule, la MÊME que « Vos déclarations » (`texteEtat`, PR 3435 et 3506) :
 * « Réservée jusqu'au … », « Terminée le … », « Validée, à vous jusqu'au … », « Expirée le … » ; jamais
 * « Expirée jusqu'au », jamais de date future sans réservation (la date vient de la lecture serveur,
 * `jusquAu` vaut `null` alors). Jamais un décompte.
 *
 * Seule « Confirmée » garde sa double ligne du design V10 : le mot, puis « Protégée jusqu'au … ».
 */
function phraseEtat(d: DeclarationVue): { etat: string; fin: string | null } {
  if (d.etat === "confirmee")
    return {
      etat: LIBELLE_ETAT_DECLARATION[d.etat],
      fin: d.jusquAu ? T.protegeeJusquau(date(d.jusquAu)) : null,
    };
  // TODO(PR 3495, ouverte) : compte à rebours « Il reste N jours pour un rendez-vous » et pastille orange à
  // 10 jours ou moins du terme pour « Réservée » (exception validée par Will, 09/12) : à brancher ici, sur
  // la logique de `ListeDeclarations.tsx`, dès la fusion de la PR 3495.
  // TODO(PR 3489, ouverte) : le bloc « lien de réservation personnel » (`BlocLienReservation.tsx`, trois
  // messages et « Copier ») s'ajoutera dans le détail de la carte « Réservée » dès qu'il est sur main.
  return { etat: texteEtat(d.etat, d.jusquAu, date), fin: null };
}

/**
 * Une carte de « Mes entreprises » : pastille d'initiales, nom, état en mot et en forme, repère de fin,
 * puis le détail dans un `<details>` (aucun JavaScript). « Terminées » : les commissions enregistrées,
 * telles quelles ; « Pas disponible » : grisée, sans cause. Serveur.
 */
export function CarteEntreprise({
  declaration: d,
  contratDepuis2_8,
  commissions,
}: {
  declaration: DeclarationVue;
  contratDepuis2_8: boolean;
  /** Les commissions ENREGISTRÉES de cette déclaration (groupe « Terminées » seulement). */
  commissions?: ReadonlyArray<Pick<CommissionDeLaPresentation, "montantCents" | "statut">>;
}) {
  const indisponible = d.etat === "non_disponible";
  const forme = FORME[d.etat];
  const { etat: phrase, fin } = phraseEtat(d);
  // Un montant n'est écrit que pour « due » et « versée », distinguées ; tout autre statut est écrit
  // en toutes lettres, sans montant.
  const lignesCommission = (commissions ?? []).flatMap((c) => {
    if (c.statut === "due" || c.statut === "versee") {
      if (c.montantCents === null) return [];
      const m = euros(c.montantCents);
      return [
        { texte: c.statut === "due" ? T.commissionDue(m) : T.commissionVersee(m), montant: true },
      ];
    }
    const t = T.commissionSansMontant[c.statut];
    return t ? [{ texte: t, montant: false }] : [];
  });
  return (
    <li data-carte={d.id} className="list-none">
      <details
        className={`group border-border rounded-2xl border ${indisponible ? "bg-bg text-fg-soft" : "bg-paper text-fg"}`}
      >
        <summary className="focus-visible:outline-terracotta flex min-h-[48px] cursor-pointer list-none items-start gap-3 rounded-2xl p-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-solid [&::-webkit-details-marker]:hidden">
          <PastilleInitiales nom={d.denomination} />
          <span className="min-w-0 flex-1">
            <span className="block text-[18px] font-bold break-words">{d.denomination}</span>
            <span className="text-fg-soft mt-1 flex items-start gap-2 text-[18px] font-semibold">
              {forme ? <Icone nom={forme} taille={18} /> : null}
              <span className="min-w-0">{phrase}</span>
            </span>
            {fin ? <span className="text-fg-soft mt-1 block text-[18px]">{fin}</span> : null}
            {lignesCommission.map((l, i) => (
              <span
                key={i}
                className={`${l.montant ? "text-sage" : "text-fg-soft"} mt-1 flex items-center gap-2 text-[18px] font-bold`}
              >
                {l.montant ? <Icone nom="coche" taille={18} /> : null}
                <span className={l.montant ? "whitespace-nowrap" : undefined}>{l.texte}</span>
              </span>
            ))}
          </span>
          <span className="text-terracotta-deep inline-flex min-h-[48px] shrink-0 items-center text-[18px] font-bold underline underline-offset-4">
            {T.voirDetail}
          </span>
        </summary>
        <div className="text-fg-soft border-border space-y-1 border-t px-4 py-3 text-[18px]">
          <p>{T.declareeLe(date(d.recueAt))}</p>
          {d.prestation && !contratDepuis2_8 ? (
            <p>
              {d.prestation.etat === "realisee"
                ? TEXTES_DECLARATION.prestationRealisee(date(d.prestation.le))
                : TEXTES_DECLARATION.prestationEnAttente}
            </p>
          ) : null}
          {d.horsGrille ? <p>{TEXTES_DECLARATION.horsGrille}</p> : null}
        </div>
      </details>
    </li>
  );
}
