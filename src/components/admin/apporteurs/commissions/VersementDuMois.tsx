/**
 * Console › Commissions › « Versement du mois » (réglage allumé). Composant SERVEUR : une ligne par
 * personne, un montant, un geste. Lecture passée en propriété ; `null` : la lecture a échoué.
 */
import Link from "next/link";
import { Fragment } from "react";

import { CopiesVersement } from "@/components/admin/apporteurs/commissions/CopiesVersement";
import {
  VerserForm,
  ZoneVirements,
} from "@/components/admin/apporteurs/commissions/FormulairesCommission";
import { TiroirVerse } from "@/components/admin/apporteurs/v10/argent/TiroirVerse";
import { AdminBadge } from "@/components/admin/ui";
import { AdminBloc } from "@/components/admin/ui/AdminBloc";
import { ouvrirRibAVirerAction } from "@/features/apporteurs-reseau/actions-commissions";
import { dateFr } from "@/features/apporteurs-reseau/autofacture-donnees";
import { estFactureRecue } from "@/features/apporteurs-reseau/facture-recue-regles";
import { euros } from "@/features/apporteurs-reseau/regles";
import { moisSuivant } from "@/features/apporteurs-reseau/versement-mensuel-regles";
import type {
  CompteDuVirement,
  PersonneDuMois,
  PieceDuMois,
  VersementDuMoisLu,
} from "@/features/apporteurs-reseau/versement-du-mois";

const DISCRET = "text-[length:var(--text-admin-sm)] text-[color:var(--color-admin-fg-muted)]";
const LIGNE = "flex flex-col gap-[var(--space-admin-2)] py-[var(--space-admin-3)]";
const LISTE = "flex flex-col divide-y divide-[color:var(--color-admin-border)]";

const format = (d: Date, o: Intl.DateTimeFormatOptions): string =>
  d.toLocaleDateString("fr-FR", { ...o, timeZone: "Europe/Paris" });
const midi = (jour: string): Date => new Date(`${jour}T12:00:00Z`);
export const nomDuMois = (mois: string): string => format(midi(`${mois}-15`), { month: "long" });
export const deMois = (mois: string): string =>
  /^[aeiouyéè]/i.test(nomDuMois(mois)) ? `d'${nomDuMois(mois)}` : `de ${nomDuMois(mois)}`;
export const jourLong = (jour: string): string => {
  const s = format(midi(jour), { weekday: "long", day: "numeric", month: "long" });
  return jour.endsWith("-01") ? s.replace(" 1 ", " 1er ") : s;
};
/** Le montant à coller dans la banque, sans symbole. */
const montantACopier = (cents: number): string => (cents / 100).toFixed(2).replace(".", ",");

export interface Commun {
  adminPrefix: string;
  peutPayer: boolean;
  v10: boolean;
  controleFin4: boolean;
  reference: string;
  /** Numéro de facture client → fiche, pour mener à l'encaissement manquant. Absent : numéros seuls. */
  fichesFactures?: ReadonlyMap<string, string> | undefined;
}

export function Numero({ piece, c }: { piece: PieceDuMois; c: Commun }) {
  const libelle = piece.numeroPersonne
    ? `facture n° ${piece.numeroPersonne} de la personne`
    : piece.numero;
  if (!c.peutPayer || estFactureRecue(piece.numero)) return <span>{libelle}</span>;
  return (
    <a
      href={`/fr/${c.adminPrefix}/apporteurs/commissions/autofacture?numero=${encodeURIComponent(piece.numero)}`}
      target="_blank"
      rel="noopener noreferrer"
      className="underline"
    >
      {libelle} (PDF)
    </a>
  );
}

export function Nom({ id, nom, c }: { id: string; nom: string; c: Commun }) {
  return (
    <Link href={`/fr/${c.adminPrefix}/apporteurs/${id}`} className="font-medium">
      {nom}
    </Link>
  );
}

/** La référence du virement porte le mois des paiements. */
const referenceDe = (mois: string): string => `Axion-IA.com ${mois.slice(5)}/${mois.slice(0, 4)}`;

/** Les numéros des factures sans encaissement, avec le lien vers leur fiche quand elle est connue. */
export function NumerosNonCouverts({
  numeros,
  c,
}: {
  numeros: readonly string[];
  c: Pick<Commun, "adminPrefix" | "fichesFactures">;
}) {
  return (
    <>
      {numeros.map((n, i) => {
        const id = c.fichesFactures?.get(n);
        return (
          <Fragment key={n}>
            {i > 0 ? ", " : ""}
            {id ? (
              <Link href={`/fr/${c.adminPrefix}/qualiopi/facturation/${id}`} className="underline">
                {n}
              </Link>
            ) : (
              n
            )}
          </Fragment>
        );
      })}
    </>
  );
}

export function Compte({ compte }: { compte: CompteDuVirement }) {
  return (
    <>
      <EtatDuCompte compte={compte} />
      {compte.repriseEnAttenteCents > 0 ? (
        <p className="font-semibold" style={{ color: "var(--color-admin-warning)" }}>
          Reprise en attente : {euros(compte.repriseEnAttenteCents)} HT, pas encore déduite. Ne
          virez pas nos factures à cette personne tant que cette ligne est affichée.
        </p>
      ) : null}
    </>
  );
}

function EtatDuCompte({ compte }: { compte: CompteDuVirement }) {
  if (compte.gelee)
    return (
      <p role="status" className="font-semibold">
        Virements gelés : un changement de compte est en cours. Aucun virement ne part pour cette
        personne.
      </p>
    );
  return compte.compteFin4 ? (
    <p className={DISCRET}>Compte de la fiche : se termine par {compte.compteFin4}</p>
  ) : null;
}

export function OuvrirRib({ apporteurId }: { apporteurId: string }) {
  return (
    <form action={ouvrirRibAVirerAction}>
      <input type="hidden" name="apporteurId" value={apporteurId} />
      <button type="submit" className="admin-button-secondary">
        Ouvrir le RIB à virer
      </button>
    </form>
  );
}

interface GesteProps {
  c: Commun;
  apporteurId: string;
  siren: string | null;
  compte: CompteDuVirement;
  pieces: readonly PieceDuMois[];
  groupe: boolean;
}

/** Les pièces d'un geste « Virement fait », ou `null` quand aucun virement ne doit partir. */
export function preparerGeste(props: GesteProps) {
  const { c, compte, pieces, groupe } = props;
  if (!c.peutPayer || compte.gelee) return null;
  // Le montant n'est pas le bon tant qu'une reprise attend (la facture de la personne n'en porte pas).
  if (compte.repriseEnAttenteCents > 0 && pieces.some((p) => !p.recue && !p.sousAccord))
    return null;
  const total = pieces.reduce((t, p) => t + p.totalCents, 0);
  const premiere = [...pieces].sort((a, b) => a.echeance.getTime() - b.echeance.getTime())[0]!;
  const forme = (
    <VerserForm
      apporteurId={props.apporteurId}
      numero={groupe ? "" : premiere.numero}
      montant={euros(total)}
      attenduCents={total}
      echeance={dateFr(premiere.echeance)}
      echeanceDepassee={premiere.echeanceDepassee}
      origineEcheance={groupe && pieces.length > 1 ? "la plus proche des factures" : "échéance"}
      siren={props.siren}
      fin4Exigee={c.controleFin4 || compte.precedentFin4 != null}
      compteFin4={compte.compteFin4}
      precedentFin4={compte.precedentFin4}
      {...(groupe
        ? {
            groupe: {
              numeros: pieces.map((p) => p.numero),
              avoirs: pieces.flatMap((p) => p.avoirs),
            },
          }
        : {})}
    />
  );
  const copies = (
    <>
      <OuvrirRib apporteurId={props.apporteurId} />
      <CopiesVersement
        montant={montantACopier(total)}
        reference={groupe ? c.reference : referenceDe(premiere.mois)}
      />
    </>
  );
  return { total, forme, copies };
}

/** Le formulaire « Virement fait », pour le groupe d'une personne ou pour une pièce seule. */
function Geste(props: GesteProps & { resume: string }) {
  const g = preparerGeste(props);
  if (!g) return null;
  return (
    <div className="flex flex-col gap-[var(--space-admin-2)]">
      {g.copies}
      {props.c.v10 ? (
        <TiroirVerse montant={euros(g.total)}>{g.forme}</TiroirVerse>
      ) : (
        <details>
          <summary className="flex min-h-[44px] cursor-pointer items-center font-medium">
            {props.resume}
          </summary>
          {g.forme}
        </details>
      )}
    </div>
  );
}

function Personne({ p, c }: { p: PersonneDuMois; c: Commun }) {
  const avoirs = p.groupees.reduce((t, x) => t + x.avoirs.length, 0);
  const pressees = p.groupees.filter((x) => x.echeanceAvantFinDePeriode || x.echeanceDepassee);
  return (
    <li className={LIGNE} data-personne={p.apporteurId}>
      <p>
        <Nom id={p.apporteurId} nom={p.apporteur} c={c} />{" "}
        {p.gelee ? <AdminBadge tone="warning">Gelée</AdminBadge> : null}
        {p.groupees.length > 0 ? (
          <>
            {" · "}
            <strong>{euros(p.totalGroupeCents)}</strong>
            {` · ${p.groupees.length} facture(s)`}
            {avoirs > 0 ? `, ${avoirs} avoir(s) déduit(s)` : ""}
          </>
        ) : null}
      </p>
      <Compte compte={p} />
      {p.groupees.length > 0 ? (
        <details>
          <summary className="cursor-pointer">Détail</summary>
          <ul className={DISCRET}>
            {p.groupees.map((x) => (
              <li key={x.numero}>
                <Numero piece={x} c={c} /> : {euros(x.totalCents)}, {x.lignes} ligne(s), échéance{" "}
                {dateFr(x.echeance)}
                {x.avoirs.length > 0 ? `, avoir ${x.avoirs.join(", ")} déduit` : ""}
              </li>
            ))}
          </ul>
        </details>
      ) : null}
      {pressees.map((x) => (
        <div key={x.numero} className="flex flex-col gap-[var(--space-admin-2)]">
          <p className="font-semibold" style={{ color: "var(--color-admin-warning)" }}>
            {x.echeanceDepassee
              ? `La facture ${x.numero} a dépassé sa date (due le ${dateFr(x.echeance)}).`
              : `La facture ${x.numero} est à virer avant le ${dateFr(x.echeance)}.`}
          </p>
          {p.groupees.length > 1 ? (
            <Geste
              c={c}
              apporteurId={p.apporteurId}
              siren={p.siren}
              compte={p}
              pieces={[x]}
              groupe={false}
              resume="Virer cette facture à part"
            />
          ) : null}
        </div>
      ))}
      {p.groupees.length > 0 ? (
        <Geste
          c={c}
          apporteurId={p.apporteurId}
          siren={p.siren}
          compte={p}
          pieces={p.groupees}
          groupe
          resume="Virement fait"
        />
      ) : null}
      {p.autres.map((x) =>
        x.facturesNonCouvertes ? (
          <p key={x.numero} role="alert" className="font-semibold">
            Ne pas virer {x.numero} : encaissement non enregistré (n°{" "}
            <NumerosNonCouverts numeros={x.facturesNonCouvertes} c={c} />
            ).
          </p>
        ) : (
          <div key={x.numero} className="flex flex-col gap-[var(--space-admin-2)]">
            <p>
              <Numero piece={x} c={c} /> : <strong>{euros(x.totalCents)}</strong>, se marque à part
              {x.recue ? (
                <span
                  style={
                    x.echeanceDepassee ? { color: "var(--color-admin-destructive)" } : undefined
                  }
                >
                  {" "}
                  · due le {dateFr(x.echeance)}
                  {x.echeanceDepassee ? " (dépassée)" : ""}
                </span>
              ) : null}
            </p>
            <Geste
              c={c}
              apporteurId={p.apporteurId}
              siren={p.siren}
              compte={p}
              pieces={[x]}
              groupe={false}
              resume="Virement fait"
            />
          </div>
        ),
      )}
    </li>
  );
}

export function VersementDuMois({
  lu,
  examens,
  ...c
}: Omit<Commun, "reference"> & { lu: VersementDuMoisLu | null; examens: number }) {
  if (!lu) {
    return (
      <AdminBloc teinte="terracotta" titre="Versement du mois">
        <p role="alert" className="admin-alert admin-alert-error">
          La liste n&apos;a pas pu être lue. Rien n&apos;a été modifié.
        </p>
      </AdminBloc>
    );
  }
  const commun: Commun = { ...c, reference: lu.reference };
  const aDecider = [
    examens > 0 ? `${examens} examen(s)` : null,
    lu.primesAValider > 0 ? `${lu.primesAValider} prime(s) à valider` : null,
  ].filter((x) => x !== null);
  return (
    // E-M5 : la réussite d'un virement se dit au-dessus de la liste, la ligne virée la quitte.
    <ZoneVirements>
      <AdminBloc
        teinte="terracotta"
        titre={`Versement ${deMois(lu.moisVersement)} : clients payés en ${nomDuMois(lu.mois)}`}
      >
        <p>
          À virer entre le {jourLong(lu.fenetre.premier)} et le {jourLong(lu.fenetre.dernier)} ·{" "}
          {lu.personnes.length} personne(s) · <strong>{euros(lu.totalCents)}</strong>
        </p>

        {lu.aPart.length > 0 ? (
          <section data-section="a-part">
            <h3 className="font-semibold">À régler à part</h3>
            <ul className={LISTE}>
              {lu.aPart.map(({ piece: x, ...compte }) => (
                <li key={x.numero} className={LIGNE}>
                  <p>
                    <Nom id={x.apporteurId} nom={x.apporteur} c={commun} /> ·{" "}
                    <strong>{euros(x.totalCents)}</strong> · <Numero piece={x} c={commun} /> ·
                    paiement du client en {nomDuMois(x.mois)} ·{" "}
                    <span
                      style={
                        x.echeanceDepassee ? { color: "var(--color-admin-destructive)" } : undefined
                      }
                    >
                      due le {dateFr(x.echeance)}
                      {x.echeanceDepassee ? " (dépassée)" : ""}
                    </span>
                  </p>
                  <Compte compte={compte} />
                  {x.facturesNonCouvertes ? (
                    <p role="alert" className="font-semibold">
                      Ne pas virer : encaissement non enregistré (n°{" "}
                      <NumerosNonCouverts numeros={x.facturesNonCouvertes} c={commun} />
                      ).
                    </p>
                  ) : (
                    <Geste
                      c={commun}
                      apporteurId={x.apporteurId}
                      siren={x.siren}
                      compte={compte}
                      pieces={[x]}
                      groupe={false}
                      resume="Virement fait"
                    />
                  )}
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        {aDecider.length > 0 ? <p>À décider avant : {aDecider.join(", ")}.</p> : null}

        <section data-section="a-virer">
          <h3 className="font-semibold">À virer</h3>
          {lu.personnes.length === 0 ? (
            <p className={DISCRET}>Rien à virer pour les paiements {deMois(lu.mois)}.</p>
          ) : (
            <ul className={LISTE}>
              {lu.personnes.map((p) => (
                <Personne key={p.apporteurId} p={p} c={commun} />
              ))}
            </ul>
          )}
        </section>

        {lu.dejaVire.length > 0 ? (
          <p className={DISCRET}>
            Déjà viré ce mois-ci : {lu.dejaVire.length} personne(s) ·{" "}
            {euros(lu.dejaVire.reduce((t, x) => t + x.totalCents, 0))}
          </p>
        ) : null}

        {lu.arrive.length > 0 ? (
          <section data-section="arrive">
            <p className={DISCRET}>
              Arrive en {nomDuMois(moisSuivant(lu.moisVersement))} (clients payés en{" "}
              {nomDuMois(lu.moisVersement)}) :{" "}
              {euros(lu.arrive.reduce((t, x) => t + x.totalCents, 0))} · pour information
            </p>
            <ul className={DISCRET}>
              {lu.arrive.map((x) => (
                <li key={x.apporteurId}>
                  {x.apporteur} : {euros(x.totalCents)}
                </li>
              ))}
            </ul>
          </section>
        ) : null}
      </AdminBloc>
    </ZoneVirements>
  );
}
