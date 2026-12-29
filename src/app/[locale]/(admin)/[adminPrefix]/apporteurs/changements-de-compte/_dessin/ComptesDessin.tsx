/**
 * Lot 6-H9 — « Comptes bancaires » au nouveau dessin. Même lecture que la page actuelle ; les
 * demandes à décider passent en tête. Aucun nom ni montant : la lecture n'en porte pas.
 */
import { Landmark, Lock, ShieldAlert } from "lucide-react";

import { AdminBadge, AdminButton, AdminPageHeader } from "@/components/admin/ui";
import { Bandeau } from "@/components/admin/ui/console/Bandeau";
import { EtatVide } from "@/components/admin/ui/console/Etats";
import { Ligne, ListeLignes } from "@/components/admin/ui/console/Listes";
import { dateLisible } from "@/features/apporteurs-reseau/changement-email-regles";
import type {
  DemandeConsole,
  EtatConsole,
} from "@/features/apporteurs-reseau/requetes-changements-iban";

import { LIBELLE, TON } from "./libelles";

function Demandes({
  base,
  nom,
  lignes,
}: {
  base: string;
  nom: string;
  lignes: ReadonlyArray<DemandeConsole>;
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
            sous={`compte se terminant par ${d.fin4}`}
            bout={
              <span className="flex flex-wrap justify-end gap-2">
                <AdminBadge tone={TON[d.statut] ?? "neutral"}>
                  {LIBELLE[d.statut] ?? d.statut}
                </AdminBadge>
                {d.decidable ? <AdminBadge tone="warning">À décider</AdminBadge> : null}
              </span>
            }
          />
        ))}
      </ListeLignes>
    </section>
  );
}

export function ComptesDessin({
  adminPrefix,
  lignes,
  etat,
}: {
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
          {aDecider.length > 0 ? <Demandes base={base} nom="À décider" lignes={aDecider} /> : null}
          {autres.length > 0 ? (
            <Demandes base={base} nom="Demandes de changement de compte" lignes={autres} />
          ) : null}
        </>
      )}
    </div>
  );
}
