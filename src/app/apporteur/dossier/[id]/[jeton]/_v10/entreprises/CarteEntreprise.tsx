import type { DeclarationVue } from "@/features/apporteurs-reseau/declaration-entreprise";
import {
  LIBELLE_ETAT_DECLARATION,
  type EtatDeclaration,
} from "@/features/apporteurs-reseau/declaration-regles";
import type { CommissionDeLaPresentation } from "@/features/apporteurs-reseau/prestation-presentation";

import { TEXTES_DECLARATION } from "../../textes-declaration";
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

/** La ligne de fin de réservation ou de protection, jamais un décompte. */
function reperedeFin(d: DeclarationVue): string | null {
  if (!d.jusquAu) return null;
  if (d.etat === "reservee") return T.reserveeJusquau(date(d.jusquAu));
  if (d.etat === "confirmee") return T.protegeeJusquau(date(d.jusquAu));
  return null;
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
  const fin = reperedeFin(d);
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
              <span className="min-w-0">{LIBELLE_ETAT_DECLARATION[d.etat]}</span>
            </span>
            {fin ? <span className="text-fg-soft mt-1 block text-[18px]">{fin}</span> : null}
            {lignesCommission.map((l, i) => (
              <span
                key={i}
                className={`${l.montant ? "text-sage" : "text-fg-soft"} mt-1 flex items-center gap-2 text-[18px] font-bold`}
              >
                {l.montant ? <Icone nom="coche" taille={18} /> : null}
                <span>{l.texte}</span>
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
