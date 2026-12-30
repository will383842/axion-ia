/**
 * Lot 6-H9 — « Comptes bancaires » au nouveau dessin. Même lecture que la page actuelle ; les
 * demandes à décider passent en tête. Le nom n'arrive que pour les rôles qui ouvrent les dossiers ; aucun montant.
 */
import { Landmark, Lock, ShieldAlert } from "lucide-react";

import { AdminBadge, AdminButton, AdminPageHeader } from "@/components/admin/ui";
import { Bandeau } from "@/components/admin/ui/console/Bandeau";
import { Carte } from "@/components/admin/ui/console/Carte";
import { Chemin } from "@/components/admin/ui/console/Chemin";
import { EtatVide } from "@/components/admin/ui/console/Etats";
import { Ligne, ListeLignes } from "@/components/admin/ui/console/Listes";
import { dateLisible } from "@/features/apporteurs-reseau/changement-email-regles";
import type {
  DemandeConsole,
  EtatConsole,
} from "@/features/apporteurs-reseau/requetes-changements-iban";

import { etapes } from "./etapes";
import { LIBELLE, TON } from "./libelles";

function Demandes({
  base,
  nom,
  lignes,
  noms,
}: {
  base: string;
  nom: string;
  lignes: ReadonlyArray<DemandeConsole>;
  noms: ReadonlyMap<string, string>;
}): React.ReactElement {
  return (
    <section className="flex flex-col gap-2">
      <h2>{nom}</h2>
      <ListeLignes nom={nom}>
        {lignes.map((d) => (
          <Ligne
            key={d.id}
            href={`${base}/${d.id}`}
            titre={`Demande du ${dateLisible(d.demandeeAt)}`}
            sous={[noms.get(d.apporteurId), `compte se terminant par ${d.fin4}`]
              .filter(Boolean)
              .join(" · ")}
            bout={
              <span className="flex flex-wrap justify-end gap-2">
                <AdminBadge plein tone={TON[d.statut] ?? "neutral"}>
                  {LIBELLE[d.statut] ?? d.statut}
                </AdminBadge>
              </span>
            }
          />
        ))}
      </ListeLignes>
    </section>
  );
}

/** Une demande qui attend une décision : ses étapes et le geste, comme sur la maquette. */
function ADecider({
  base,
  d,
  qui,
}: {
  base: string;
  d: DemandeConsole;
  qui: string | undefined;
}): React.ReactElement {
  const pas = etapes(d);
  return (
    <Carte comme="li" lisere="brique" className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center gap-4">
        <span
          aria-hidden="true"
          className="flex h-[52px] w-[52px] shrink-0 items-center justify-center rounded-full bg-[color:var(--cd-brique)] text-white"
        >
          <Landmark size={24} />
        </span>
        <h3 className="flex-1 basis-[180px] text-[18px] leading-tight font-bold">
          Demande du {dateLisible(d.demandeeAt)}
          {qui ? <span className="block [overflow-wrap:anywhere]">{qui}</span> : null}
          <span className="block text-[16px] font-normal text-[color:var(--cd-doux)]">
            {d.ancienFin4 ? `…${d.ancienFin4} → …${d.fin4}` : `compte se terminant par ${d.fin4}`}
          </span>
        </h3>
        <AdminBadge plein tone="warning">
          À décider
        </AdminBadge>
      </div>
      {pas ? <Chemin nom="Étapes du changement" etapes={pas} /> : null}
      <div>
        <AdminButton
          href={`${base}/${d.id}`}
          size="lg"
          aria-label={`Ouvrir la demande du ${dateLisible(d.demandeeAt)}`}
          className="max-sm:w-full!"
        >
          Ouvrir
        </AdminButton>
      </div>
    </Carte>
  );
}

export function ComptesDessin({
  adminPrefix,
  lignes,
  etat,
  noms = new Map(),
}: {
  noms?: ReadonlyMap<string, string>;
  adminPrefix: string;
  lignes: ReadonlyArray<DemandeConsole>;
  etat: EtatConsole;
}): React.ReactElement {
  const base = `/fr/${adminPrefix}/apporteurs/changements-de-compte`;
  const aDecider = lignes.filter((d) => d.decidable);
  const autres = lignes.filter((d) => !d.decidable);
  return (
    <div className="flex flex-col gap-[var(--space-admin-5)]">
      <AdminPageHeader
        title="Comptes bancaires"
        titreSurPlusieursLignes
        description="L'apporteur confirme sa demande, puis seul le super administrateur décide. Les numéros de compte ne s'affichent jamais en entier : seules les empreintes sont comparées."
        actions={
          <AdminButton
            href={`/fr/${adminPrefix}/apporteurs/reprise-empreintes-iban`}
            variant="secondary"
          >
            Reprise des empreintes IBAN
          </AdminButton>
        }
      />
      {etat.secretAbsent ? (
        <Bandeau ton="alerte" annonce="alert" icone={ShieldAlert} titre="Secret d'empreinte absent">
          Le secret d&apos;empreinte n&apos;est pas posé sur l&apos;application : aucune demande ne
          peut s&apos;enregistrer ni se valider.
        </Bandeau>
      ) : null}
      {!etat.interrupteurAllume ? (
        <Bandeau annonce="status" icone={Lock} titre="Service éteint">
          Le service est éteint : les demandes déjà reçues restent visibles, aucune ne se valide.
        </Bandeau>
      ) : null}
      {lignes.length === 0 ? (
        <EtatVide
          icone={Landmark}
          mot="Aucune demande. Les demandes des apporteurs arrivent ici."
        />
      ) : (
        <>
          {aDecider.length > 0 ? (
            <section className="flex flex-col gap-2">
              <h2>À décider</h2>
              <ul className="flex flex-col gap-4">
                {aDecider.map((d) => (
                  <ADecider key={d.id} base={base} d={d} qui={noms.get(d.apporteurId)} />
                ))}
              </ul>
            </section>
          ) : null}
          {autres.length > 0 ? (
            <Demandes
              base={base}
              nom="Demandes de changement de compte"
              lignes={autres}
              noms={noms}
            />
          ) : null}
        </>
      )}
    </div>
  );
}
