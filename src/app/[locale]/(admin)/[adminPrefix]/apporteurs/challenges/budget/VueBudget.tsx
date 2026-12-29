// Le budget des primes au nouveau dessin (lot 6-H11) : mise en page seule. Chiffres, droits et
// formulaire d'enveloppe sont ceux de la page.

import Link from "next/link";
import { Coins, Trophy } from "lucide-react";

import { BoutonTiroir } from "@/components/admin/apporteurs/releves/dessin/BoutonTiroir";
import { AdminPageHeader } from "@/components/admin/ui";
import { Bandeau } from "@/components/admin/ui/console/Bandeau";
import { Carte } from "@/components/admin/ui/console/Carte";
import {
  auDessus,
  BLOCS_ENVELOPPE,
  LIBELLES_BLOCS,
  MOTIF_ENVELOPPE_MAX,
  type BudgetChallenges,
} from "@/features/apporteurs-reseau/challenge-budget";
import { montantEnLettres } from "@/features/apporteurs-reseau/challenge-regles";

import { Jauge, Retour } from "../primes/pieces";

const euros = (c: number): string => `${montantEnLettres(c)} HT`;
const pct = (v: number | null): string =>
  v === null ? "—" : `${v.toLocaleString("fr-FR", { maximumFractionDigits: 1 })} %`;

function Taux({
  titre,
  valeur,
  seuil,
  children,
}: {
  titre: string;
  valeur: number | null;
  seuil: number | null;
  children: React.ReactNode;
}) {
  const depasse = seuil !== null && auDessus(valeur, seuil);
  const echelle = Math.max(100, valeur ?? 0, seuil ?? 0);
  return (
    <Carte aria-label={titre} className="flex flex-col gap-3">
      <h2>{titre}</h2>
      <p className="grand text-[34px]">{pct(valeur)}</p>
      <Jauge
        valeur={valeur ?? 0}
        max={echelle}
        seuil={seuil}
        couleur={depasse ? "var(--cd-brique)" : "var(--cd-vert)"}
      />
      {seuil === null ? (
        <p>Aucun seuil réglé.</p>
      ) : depasse ? (
        <p role="alert" className="admin-alert admin-alert-error">
          Au-dessus du seuil réglé ({seuil} %). Aucune prime gagnée n&apos;est bloquée.
        </p>
      ) : (
        <p>Seuil réglé : {seuil} %.</p>
      )}
      <div className="doux">{children}</div>
    </Carte>
  );
}

export function VueBudget({
  an,
  base,
  budget,
  peutModifier,
  retour,
  erreur,
  action,
}: {
  an: number;
  base: string;
  budget: BudgetChallenges;
  peutModifier: boolean;
  retour: string | undefined;
  erreur: string | undefined;
  action: (fd: FormData) => Promise<void>;
}) {
  const { chiffres: c } = budget;
  const rien =
    c.encaisseHtCents === 0 &&
    c.primesCents === 0 &&
    c.apporteursCents === 0 &&
    budget.enveloppes.every((e) => e.consommeCents === 0);
  const sansEnveloppe = budget.enveloppes.every((e) => e.montantCents === null);
  const lienAn = "admin-button-ghost min-h-[44px]";

  return (
    <div className="flex flex-col gap-[var(--space-admin-5)]">
      <Link href={base} className="inline-flex min-h-[44px] items-center self-start underline">
        ← Challenges
      </Link>
      <AdminPageHeader
        title={`Budget des primes ${an}`}
        description="Tout le réseau, aucun nom. Le budget avertit, il ne bloque aucune prime."
      />
      <nav className="flex flex-wrap gap-3" aria-label="Année">
        {an > 2026 ? (
          <Link href={`${base}/budget?annee=${an - 1}`} className={lienAn}>
            Année {an - 1}
          </Link>
        ) : null}
        <Link href={`${base}/budget?annee=${an + 1}`} className={lienAn}>
          Année {an + 1}
        </Link>
      </nav>
      {retour ? <Retour ton="status">{retour}</Retour> : null}
      {erreur ? <Retour ton="alert">{erreur}</Retour> : null}
      {rien ? (
        <p>Aucune vente encaissée ni prime engagée sur les clients apportés en {an}.</p>
      ) : null}

      <div className="grid gap-4 md:grid-cols-3">
        <Carte aria-label="Primes validées" className="flex flex-col gap-3">
          <Trophy size={28} aria-hidden="true" className="text-[color:var(--cd-brique-fonce)]" />
          <p className="grand text-[34px]">{euros(c.primesCents)}</p>
          <p className="font-semibold">Primes validées</p>
          <p className="doux">Encaissé auprès des clients apportés : {euros(c.encaisseHtCents)}.</p>
        </Carte>
        <Taux
          titre="Primes sur chiffre d'affaires encaissé"
          valeur={budget.primesSurEncaissePct}
          seuil={budget.seuilPrimesPct}
        >
          <p>
            Primes validées : {euros(c.primesCents)}, sur {euros(c.encaisseHtCents)} encaissés.
          </p>
        </Taux>
        <Taux
          titre="Total dû ou versé sur chiffre d'affaires encaissé"
          valeur={budget.verseSurEncaissePct}
          seuil={budget.seuilVersePct}
        >
          <p>
            Commissions et primes dues ou versées, reprises déduites : {euros(c.apporteursCents)}.
          </p>
          {c.nbAQualifier > 0 ? (
            <p>
              Montant provisoire : {c.nbAQualifier} commission(s) encore sans montant, à qualifier.
            </p>
          ) : null}
        </Taux>
      </div>

      <Carte aria-label="Enveloppes" className="flex flex-col gap-3">
        <h2>Enveloppes HT</h2>
        <p className="doux">
          Primes engagées, promises comprises, l&apos;année où le seuil a été atteint. Plus haut,
          une prime compte l&apos;année de sa validation.
        </p>
        {sansEnveloppe ? <p>Aucune enveloppe posée pour {an}.</p> : null}
        <ul className="divide-y divide-[color:var(--cd-trait)]">
          {BLOCS_ENVELOPPE.map((bloc) => {
            const e = budget.enveloppes.find((x) => x.bloc === bloc)!;
            return (
              <li key={bloc} className="flex min-w-0 flex-col gap-2 py-4">
                <div className="flex flex-wrap items-center gap-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[var(--radius-admin-md)] bg-[color:var(--cd-sable)]">
                    <Coins size={20} aria-hidden="true" />
                  </span>
                  <h3 className="flex-[1_1_12rem] font-semibold">{LIBELLES_BLOCS[bloc]}</h3>
                  {e.montantCents === null ? null : (
                    <span className="block w-[180px]">
                      <Jauge
                        valeur={e.consommeCents}
                        max={e.montantCents}
                        couleur={e.palier === null ? "var(--cd-vert)" : "var(--cd-ambre)"}
                      />
                    </span>
                  )}
                  <p>
                    Engagé : {euros(e.consommeCents)} · Enveloppe :{" "}
                    {e.montantCents === null ? "non posée" : euros(e.montantCents)}
                  </p>
                  {peutModifier ? (
                    <BoutonTiroir
                      libelle={e.montantCents === null ? "Poser" : "Changer"}
                      nom={`${e.montantCents === null ? "Poser" : "Changer"} l'enveloppe « ${LIBELLES_BLOCS[bloc]} »`}
                      titre={LIBELLES_BLOCS[bloc]}
                      classe="admin-button-secondary min-h-[44px]"
                    >
                      <form
                        aria-label={`Enveloppe « ${LIBELLES_BLOCS[bloc]} »`}
                        action={action}
                        className="flex flex-wrap items-end gap-[var(--space-admin-3)]"
                      >
                        <input type="hidden" name="annee" value={an} />
                        <input type="hidden" name="bloc" value={bloc} />
                        <label className="flex min-w-0 flex-col gap-1">
                          <span>Montant HT en euros</span>
                          <input
                            name="montant"
                            type="text"
                            inputMode="decimal"
                            required
                            className="admin-input max-w-full"
                          />
                        </label>
                        <label className="flex min-w-0 grow flex-col gap-1">
                          <span>Motif (n&apos;écrivez aucun nom)</span>
                          <input
                            name="motif"
                            type="text"
                            required
                            maxLength={MOTIF_ENVELOPPE_MAX}
                            className="admin-input"
                          />
                        </label>
                        <button type="submit" className="admin-button">
                          Enregistrer
                        </button>
                      </form>
                    </BoutonTiroir>
                  ) : null}
                </div>
                {e.palier !== null ? (
                  <Bandeau
                    titre={`${e.palier} % de l’enveloppe atteint.`}
                    icone={Coins}
                    annonce="alert"
                  />
                ) : null}
              </li>
            );
          })}
        </ul>
      </Carte>

      <div className="grid gap-4 md:grid-cols-2">
        <Carte aria-label="Ventes complémentaires" className="flex flex-col gap-2">
          <h2>Ventes complémentaires des clients apportés</h2>
          <p className="grand text-[30px]">{euros(c.complementairesHtCents)}</p>
          <p className="doux">
            Prestations encaissées hors Journée IA, soit {pct(budget.complementairesSurEncaissePct)}{" "}
            de l&apos;encaissé. Une vente sans commission (conférence, accompagnement individuel,
            vente hors délai) n&apos;est pas comptée.
          </p>
        </Carte>
        <Carte aria-label="Marge par Journée" className="flex flex-col gap-2">
          <h2>Marge par Journée</h2>
          {budget.coutJourneeCents === null ? (
            <p>
              Coût de production non réglé.{" "}
              <Link
                href={`${base}/reglages`}
                className="inline-flex min-h-[44px] items-center underline"
              >
                Le régler
              </Link>
            </p>
          ) : c.margeParJourneeCents === null ? (
            <p>Aucune Journée encaissée en {an}.</p>
          ) : (
            <>
              <p className="grand text-[30px]">{euros(c.margeParJourneeCents)}</p>
              <p className="doux">
                Sur {c.nbJournees} Journée(s) encaissée(s), après les commissions de ces ventes, les
                primes et un coût de production de {euros(budget.coutJourneeCents)} par Journée.
              </p>
            </>
          )}
        </Carte>
      </div>
    </div>
  );
}
