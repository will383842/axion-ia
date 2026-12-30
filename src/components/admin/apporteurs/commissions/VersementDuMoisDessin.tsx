/**
 * Console › Argent › « Versement du mois », au nouveau dessin (lot 6-H8). Composant SERVEUR : mêmes
 * données, mêmes montants et mêmes gestes que « VersementDuMois » ; aucun calcul ici, sauf le
 * comptage des personnes déjà virées (anneau).
 */
import { Banknote, ScrollText, TriangleAlert } from "lucide-react";
import Link from "next/link";

import { BoutonVirer } from "@/components/admin/apporteurs/commissions/BoutonVirer";
import { ZoneVirements } from "@/components/admin/apporteurs/commissions/FormulairesCommission";
import {
  Compte,
  Nom,
  Numero,
  NumerosNonCouverts,
  deMois,
  jourLong,
  nomDuMois,
  preparerGeste,
  type Commun,
} from "@/components/admin/apporteurs/commissions/VersementDuMois";
import { AdminBadge } from "@/components/admin/ui";
import { Anneau } from "@/components/admin/ui/console/Anneau";
import { Avatar } from "@/components/admin/ui/console/Avatar";
import { Bandeau } from "@/components/admin/ui/console/Bandeau";
import { Carte } from "@/components/admin/ui/console/Carte";
import { Chemin } from "@/components/admin/ui/console/Chemin";
import { EtatErreur, EtatVide } from "@/components/admin/ui/console/Etats";
import { FeuilleDate } from "@/components/admin/ui/console/FeuilleDate";
import { Repli } from "@/components/admin/ui/console/Repli";
import { dateFr } from "@/features/apporteurs-reseau/autofacture-donnees";
import { euros } from "@/features/apporteurs-reseau/regles";
import { moisSuivant } from "@/features/apporteurs-reseau/versement-mensuel-regles";
import type {
  CompteDuVirement,
  PersonneDuMois,
  PieceDuMois,
  VersementDuMoisLu,
} from "@/features/apporteurs-reseau/versement-du-mois";

const PLEIN = "flex flex-col gap-[var(--space-admin-3)]";
const ALERTE = "font-semibold text-[color:var(--cd-brique-fonce)]";

const feuille = (d: Date) => {
  const f = (o: Intl.DateTimeFormatOptions) =>
    d.toLocaleDateString("fr-FR", { ...o, timeZone: "Europe/Paris" });
  return { mois: f({ month: "short" }), jour: f({ day: "numeric" }) };
};

/** Le bouton « Virer » et son panneau, quand un virement peut partir ; sinon rien. */
function Geste(props: {
  c: Commun;
  apporteurId: string;
  apporteur: string;
  siren: string | null;
  compte: CompteDuVirement;
  pieces: readonly PieceDuMois[];
  groupe: boolean;
  principal?: boolean;
  libelle?: string;
}) {
  const g = preparerGeste(props);
  if (!g) return null;
  const montant = euros(g.total);
  return (
    <BoutonVirer
      nom={`Virer ${montant} à ${props.apporteur}`}
      principal={props.principal ?? false}
      libelle={props.libelle}
      titre={
        <>
          <Avatar nom={props.apporteur} />
          {props.apporteur}
        </>
      }
    >
      <p className="grand text-[32px]">{montant}</p>
      {g.copies}
      {g.forme}
    </BoutonVirer>
  );
}

function Personne({ p, c, principal }: { p: PersonneDuMois; c: Commun; principal: boolean }) {
  const avoirs = p.groupees.reduce((t, x) => t + x.avoirs.length, 0);
  const pressees = p.groupees.filter((x) => x.echeanceAvantFinDePeriode || x.echeanceDepassee);
  const depassee = [...p.groupees, ...p.autres].filter((x) => x.echeanceDepassee);
  const premiere = [...depassee].sort((a, b) => a.echeance.getTime() - b.echeance.getTime())[0];
  return (
    <Carte comme="li" lisere={premiere ? "brique" : "ambre"}>
      <div className={`${PLEIN} h-full`} data-personne={p.apporteurId}>
        <div className="flex items-center gap-[var(--space-admin-3)]">
          <Avatar nom={p.apporteur} taille={48} />
          <h2 className="flex-1 leading-tight">
            <Nom id={p.apporteurId} nom={p.apporteur} c={c} />
          </h2>
          {p.gelee ? <AdminBadge tone="warning">Gelée</AdminBadge> : null}
          {premiere ? (
            <FeuilleDate
              {...feuille(premiere.echeance)}
              retard
              dit={`Date dépassée : due le ${dateFr(premiere.echeance)}`}
            />
          ) : null}
        </div>
        {p.groupees.length > 0 ? (
          <p>
            <span className="grand text-[38px]">{euros(p.totalGroupeCents)}</span>
            <span className="doux ml-2">
              {p.groupees.length} facture(s)
              {avoirs > 0 ? `, ${avoirs} avoir(s) déduit(s)` : ""}
            </span>
          </p>
        ) : null}
        <Compte compte={p} />
        {p.groupees.length > 0 ? (
          <Repli titre="Détail">
            <ul className="doux">
              {p.groupees.map((x) => (
                <li key={x.numero}>
                  <Numero piece={x} c={c} /> : {euros(x.totalCents)}, {x.lignes} ligne(s), échéance{" "}
                  {dateFr(x.echeance)}
                  {x.avoirs.length > 0 ? `, avoir ${x.avoirs.join(", ")} déduit` : ""}
                </li>
              ))}
            </ul>
          </Repli>
        ) : null}
        {pressees.map((x) => (
          <div key={x.numero} className={PLEIN}>
            <p className={ALERTE}>
              {x.echeanceDepassee
                ? `La facture ${x.numero} a dépassé sa date (due le ${dateFr(x.echeance)}).`
                : `La facture ${x.numero} est à virer avant le ${dateFr(x.echeance)}.`}
            </p>
            {p.groupees.length > 1 ? (
              <Geste
                libelle="Virer cette facture à part"
                c={c}
                apporteurId={p.apporteurId}
                apporteur={p.apporteur}
                siren={p.siren}
                compte={p}
                pieces={[x]}
                groupe={false}
              />
            ) : null}
          </div>
        ))}
        <div className={`mt-auto ${PLEIN}`}>
          {p.groupees.length > 0 ? (
            <Geste
              c={c}
              apporteurId={p.apporteurId}
              apporteur={p.apporteur}
              siren={p.siren}
              compte={p}
              pieces={p.groupees}
              groupe
              principal={principal}
            />
          ) : null}
          {p.autres.map((x) =>
            x.facturesNonCouvertes ? (
              <p key={x.numero} role="alert" className={ALERTE}>
                Ne pas virer {x.numero} : encaissement non enregistré (n°{" "}
                <NumerosNonCouverts numeros={x.facturesNonCouvertes} c={c} />
                ).
              </p>
            ) : (
              <div key={x.numero} className={PLEIN}>
                <p>
                  <Numero piece={x} c={c} /> : <strong>{euros(x.totalCents)}</strong>, se marque à
                  part
                </p>
                <Geste
                  c={c}
                  apporteurId={p.apporteurId}
                  apporteur={p.apporteur}
                  siren={p.siren}
                  compte={p}
                  pieces={[x]}
                  groupe={false}
                />
              </div>
            ),
          )}
        </div>
      </div>
    </Carte>
  );
}

export function VersementDuMoisDessin({
  lu,
  examens,
  hrefPrimes,
  ...c
}: Omit<Commun, "reference" | "v10"> & {
  lu: VersementDuMoisLu | null;
  examens: number;
  /** Où valider les primes ; absent : le compte est dit sans lien. */
  hrefPrimes?: string | undefined;
}) {
  if (!lu) {
    return <EtatErreur mot="La liste n'a pas pu être lue. Rien n'a été modifié." />;
  }
  const commun: Commun = { ...c, v10: true, reference: lu.reference };
  const aVirer = new Set(lu.personnes.map((p) => p.apporteurId));
  const faits = lu.dejaVire.filter((x) => !aVirer.has(x.apporteurId)).length;
  const total = faits + lu.personnes.length;
  const fini = lu.personnes.length === 0;
  const premiereAVirer = lu.personnes.find((p) => virementPossible(p, commun));
  return (
    // La réussite d'un virement se dit au-dessus de la liste, la ligne virée la quitte.
    <ZoneVirements>
      <div className="flex flex-col gap-[var(--space-admin-5)]">
        <Carte aria-label="Où en est le versement" className="flex flex-col gap-6 md:flex-row">
          <div className="flex flex-col items-start gap-5 sm:flex-row sm:items-center">
            {total > 0 ? (
              <Anneau
                valeur={faits}
                max={total}
                taille={104}
                couleur="var(--cd-vert)"
                dit={`${faits} personne(s) virée(s) sur ${total}`}
              >
                <span className="grand text-[28px]">
                  {faits}/{total}
                </span>
              </Anneau>
            ) : null}
            <p>
              <span className="block text-[16px] font-semibold">Reste à virer TTC</span>
              <span className="grand mt-1 block text-[38px] text-[color:var(--cd-brique)] sm:text-[44px]">
                {euros(lu.totalCents)}
              </span>
              <span className="doux block">
                Entre le {jourLong(lu.fenetre.premier)} et le {jourLong(lu.fenetre.dernier)} ·{" "}
                {lu.personnes.length} personne(s)
              </span>
            </p>
          </div>
          <div className="flex-1 self-center">
            <Chemin
              nom="Étapes du versement"
              etapes={[
                { mot: "Clients payés", date: nomDuMois(lu.mois), etat: "fait" },
                {
                  mot: "Virements",
                  date: nomDuMois(lu.moisVersement),
                  etat: fini ? "fait" : "ici",
                  icone: Banknote,
                },
                { mot: "Relevés", etat: fini ? "ici" : "avenir", icone: ScrollText },
              ]}
            />
          </div>
        </Carte>

        {examens > 0 ? (
          <Bandeau icone={TriangleAlert} titre={`À décider avant : ${examens} examen(s)`} />
        ) : null}
        {lu.primesAValider > 0 ? (
          <Bandeau
            icone={TriangleAlert}
            titre={`À décider avant : ${lu.primesAValider} prime(s) à valider`}
            {...(c.peutPayer && hrefPrimes
              ? {
                  geste: (
                    <Link href={hrefPrimes} className="admin-button-secondary">
                      Voir les challenges
                    </Link>
                  ),
                }
              : {})}
          />
        ) : null}

        {lu.aPart.length > 0 ? (
          <section data-section="a-part" className={PLEIN}>
            <h2>À régler à part</h2>
            <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {lu.aPart.map(({ piece: x, ...compte }) => (
                <Carte comme="li" key={x.numero} lisere={x.echeanceDepassee ? "brique" : "ambre"}>
                  <div className={PLEIN}>
                    <p className="font-semibold">
                      <Nom id={x.apporteurId} nom={x.apporteur} c={commun} />
                    </p>
                    <p className="grand text-[30px]">{euros(x.totalCents)}</p>
                    <p className="doux">
                      <Numero piece={x} c={commun} /> · paiement du client en {nomDuMois(x.mois)} ·{" "}
                      <span className={x.echeanceDepassee ? ALERTE : undefined}>
                        due le {dateFr(x.echeance)}
                        {x.echeanceDepassee ? " (dépassée)" : ""}
                      </span>
                    </p>
                    <Compte compte={compte} />
                    {x.facturesNonCouvertes ? (
                      <p role="alert" className={ALERTE}>
                        Ne pas virer : encaissement non enregistré (n°{" "}
                        <NumerosNonCouverts numeros={x.facturesNonCouvertes} c={commun} />
                        ).
                      </p>
                    ) : (
                      <Geste
                        c={commun}
                        apporteurId={x.apporteurId}
                        apporteur={x.apporteur}
                        siren={x.siren}
                        compte={compte}
                        pieces={[x]}
                        groupe={false}
                      />
                    )}
                  </div>
                </Carte>
              ))}
            </ul>
          </section>
        ) : null}

        <section data-section="a-virer" className={PLEIN}>
          <h2>À virer</h2>
          {lu.personnes.length === 0 ? (
            <EtatVide
              icone={Banknote}
              mot={`Rien à virer pour les paiements ${deMois(lu.mois)}.`}
            />
          ) : (
            <ul className="grid items-stretch gap-4 md:grid-cols-2 xl:grid-cols-3">
              {lu.personnes.map((p) => (
                <Personne key={p.apporteurId} p={p} c={commun} principal={p === premiereAVirer} />
              ))}
            </ul>
          )}
        </section>

        {lu.dejaVire.length > 0 ? (
          <Repli
            titre={`Déjà viré ce mois-ci : ${lu.dejaVire.length} personne(s) · ${euros(
              lu.dejaVire.reduce((t, x) => t + x.totalCents, 0),
            )}`}
          >
            <ul>
              {lu.dejaVire.map((x) => (
                <li key={x.apporteurId} className="flex justify-between gap-3 py-1">
                  <span>{x.apporteur}</span>
                  <strong>{euros(x.totalCents)}</strong>
                </li>
              ))}
            </ul>
          </Repli>
        ) : null}

        {lu.arrive.length > 0 ? (
          <section
            data-section="arrive"
            className="rounded-[var(--radius-admin-md)] border-2 border-dashed border-[color:var(--cd-controle)] p-4"
          >
            <p className="font-semibold">
              Arrive en {nomDuMois(moisSuivant(lu.moisVersement))} (clients payés en{" "}
              {nomDuMois(lu.moisVersement)}) :{" "}
              {euros(lu.arrive.reduce((t, x) => t + x.totalCents, 0))} · pour information
            </p>
            <ul className="doux">
              {lu.arrive.map((x) => (
                <li key={x.apporteurId}>
                  {x.apporteur} : {euros(x.totalCents)}
                </li>
              ))}
            </ul>
          </section>
        ) : null}
      </div>
    </ZoneVirements>
  );
}

/** La personne a-t-elle un virement groupé qui peut partir ? (bouton plein sur la première) */
function virementPossible(p: PersonneDuMois, c: Commun): boolean {
  return (
    p.groupees.length > 0 &&
    preparerGeste({
      c,
      apporteurId: p.apporteurId,
      siren: p.siren,
      compte: p,
      pieces: p.groupees,
      groupe: true,
    }) !== null
  );
}
