/**
 * Lot 6-H9 — détail d'une demande de changement de compte au nouveau dessin. Mêmes alertes, mêmes
 * conditions, mêmes formulaires (mêmes champs, mêmes actions) que la page actuelle ; « Valider » et
 * « Refuser » s'ouvrent dans un tiroir, où un refus du serveur est répété pour rester lisible.
 */
import Link from "next/link";
import { ArrowRight, Check, Hourglass, ShieldAlert, TriangleAlert, UserX } from "lucide-react";

import { BoutonEnvoi } from "@/components/admin/apporteurs/BoutonEnvoi";
import { BoutonTiroir } from "@/components/admin/apporteurs/releves/dessin/BoutonTiroir";
import { AdminBadge, AdminButton, AdminPageHeader } from "@/components/admin/ui";
import { Bandeau } from "@/components/admin/ui/console/Bandeau";
import { Carte } from "@/components/admin/ui/console/Carte";
import { Chemin, type Etape } from "@/components/admin/ui/console/Chemin";
import { dateLisible } from "@/features/apporteurs-reseau/changement-email-regles";
import type { DetailDemande } from "@/features/apporteurs-reseau/requetes-changements-iban";

import { LIBELLE, TON } from "./libelles";

/** Les étapes d'une demande vivante ; aucune pour une demande contestée, annulée ou expirée. */
function etapes(d: DetailDemande["demande"]): Etape[] | null {
  if (!["a_confirmer", "confirmee", "validee", "refusee"].includes(d.statut)) return null;
  const decidee = d.statut === "validee" || d.statut === "refusee";
  const attend = d.statut === "confirmee" && !d.decidable;
  return [
    {
      mot: "Confirmée",
      etat: d.confirmeeAt ? "fait" : decidee ? "avenir" : "ici",
      ...(d.confirmeeAt ? { date: dateLisible(d.confirmeeAt) } : {}),
    },
    {
      mot: "72 heures",
      etat: d.decidable || (decidee && d.confirmeeAt) ? "fait" : attend ? "ici" : "avenir",
      icone: Hourglass,
    },
    { mot: "Décision", etat: decidee ? "fait" : d.decidable ? "ici" : "avenir", icone: Check },
  ];
}

function Compte({
  mot,
  fin,
  neuf,
}: {
  mot: string;
  fin: string;
  neuf?: boolean;
}): React.ReactElement {
  return (
    <p
      className="flex-1 rounded-[var(--radius-admin-md)] border-2 p-3 text-center"
      style={{
        background: neuf ? "var(--cd-ambre-doux)" : "var(--cd-ivoire)",
        borderColor: neuf ? "var(--cd-ambre)" : "var(--cd-trait)",
      }}
    >
      <span className="block text-[15px] font-semibold">{mot}</span>
      <span className="block text-[15px]">se termine par</span>
      <span className="grand text-[26px]">{fin}</span>
    </p>
  );
}

export function DetailDessin({
  adminPrefix,
  detail,
  peutDecider,
  decidee,
  erreur,
  valider,
  refuser,
}: {
  adminPrefix: string;
  detail: DetailDemande;
  peutDecider: boolean;
  /** Retour d'une décision enregistrée. */
  decidee: boolean;
  erreur: string | undefined;
  valider: (fd: FormData) => Promise<void>;
  refuser: (fd: FormData) => Promise<void>;
}): React.ReactElement {
  const { demande: d, alertes, adresseChangeeLe, accesCoupeApresContestation } = detail;
  const base = `/fr/${adminPrefix}/apporteurs/changements-de-compte/${d.id}`;
  const pas = etapes(d);
  const messageErreur = erreur ? (
    <p role="alert" className="admin-alert admin-alert-error">
      {erreur.slice(0, 200)}
    </p>
  ) : null;
  return (
    <div className="flex flex-col gap-[var(--space-admin-5)]">
      <Link
        href={`/fr/${adminPrefix}/apporteurs/changements-de-compte`}
        className="inline-flex min-h-[44px] items-center font-semibold underline"
      >
        ← Comptes bancaires
      </Link>
      <AdminPageHeader
        title="Changement de compte bancaire"
        titreSurPlusieursLignes
        description={`Demande du ${dateLisible(d.demandeeAt)}, compte demandé se terminant par ${d.fin4}.`}
        meta={
          <AdminBadge tone={TON[d.statut] ?? "neutral"}>{LIBELLE[d.statut] ?? d.statut}</AdminBadge>
        }
        actions={
          <AdminButton href={`/fr/${adminPrefix}/apporteurs/${d.apporteurId}`} variant="secondary">
            Fiche de l&apos;apporteur
          </AdminButton>
        }
      />
      {decidee ? (
        <Bandeau ton="ok" annonce="status" icone={Check} titre="Décision enregistrée." />
      ) : null}
      {messageErreur}
      {accesCoupeApresContestation ? (
        <Bandeau
          ton="alerte"
          annonce="alert"
          icone={ShieldAlert}
          titre="Accès à l'espace coupé après contestation : à vérifier avant de valider."
        >
          L&apos;apporteur a contesté un changement d&apos;adresse e-mail et l&apos;adresse de sa
          fiche n&apos;a pas été revérifiée depuis : rappelez-le au numéro de sa fiche, puis
          utilisez « Adresse vérifiée par appel » sur sa fiche.
        </Bandeau>
      ) : null}
      {adresseChangeeLe ? (
        <Bandeau
          annonce="alert"
          icone={TriangleAlert}
          titre={`Adresse e-mail changée le ${dateLisible(adresseChangeeLe)}`}
        >
          Il y a moins de 30 jours. La confirmation de cette demande est partie à une adresse
          récente : rappelez l&apos;apporteur au numéro de sa fiche, et pas à celui d&apos;un
          message reçu, avant de valider.
        </Bandeau>
      ) : null}
      {alertes.map((a) => (
        <Bandeau
          key={`${a.code}-${a.apporteurId}`}
          ton="alerte"
          annonce="alert"
          icone={UserX}
          titre={
            a.code === "deja-connu"
              ? "Ce compte est déjà celui d'un autre apporteur"
              : "Ce compte a déjà fait l'objet d'une demande contestée"
          }
          geste={
            <Link
              href={`/fr/${adminPrefix}/apporteurs/${a.apporteurId}`}
              className="admin-button-secondary"
            >
              Voir la fiche
            </Link>
          }
        />
      ))}
      <Carte aria-label="Comptes" className="flex flex-col gap-4">
        <div className="flex items-center gap-3">
          <Compte mot="Compte actuel" fin={d.ancienFin4 ?? "—"} />
          <ArrowRight aria-hidden="true" className="shrink-0" />
          <Compte mot="Compte demandé" fin={d.fin4} neuf />
        </div>
        {pas ? <Chemin nom="Étapes du changement" etapes={pas} /> : null}
        {d.confirmeeAt ? <p>Confirmée le {dateLisible(d.confirmeeAt)}.</p> : null}
        {d.motifRefus ? <p>Motif du refus : {d.motifRefus}</p> : null}
        {peutDecider ? (
          <p>
            <a
              href={`${base}/rib`}
              target="_blank"
              rel="noopener"
              className="admin-button-secondary"
            >
              Ouvrir le RIB de la demande
            </a>
          </p>
        ) : null}
      </Carte>
      {peutDecider && d.statut === "confirmee" ? (
        <>
          {!d.decidable ? (
            <p className="font-semibold">
              Le délai d&apos;opposition de 72 heures n&apos;est pas écoulé.
            </p>
          ) : null}
          <div className="flex flex-wrap gap-3">
            <BoutonTiroir libelle="Valider…" titre="Valider" classe="admin-button">
              {messageErreur}
              <form action={valider} className="flex flex-col gap-[var(--space-admin-3)]">
                <input type="hidden" name="demandeId" value={d.id} />
                <p>
                  <a href={`${base}/rib`} target="_blank" rel="noopener" className="underline">
                    Ouvrir le RIB
                  </a>
                </p>
                <label className="flex min-h-[44px] items-center gap-3">
                  <input type="checkbox" name="titulaire" className="h-6 w-6 shrink-0" /> Le compte
                  est au nom de l&apos;apporteur ou de son entreprise.
                </label>
                <label className="flex min-h-[44px] items-center gap-3">
                  <input type="checkbox" name="iban" className="h-6 w-6 shrink-0" /> L&apos;IBAN du
                  RIB est lisible et complet.
                </label>
                <label className="flex min-h-[44px] items-center gap-3">
                  <input type="checkbox" name="rappel" className="h-6 w-6 shrink-0" /> J&apos;ai
                  rappelé l&apos;apporteur au numéro de sa fiche.
                </label>
                <label className="flex flex-col gap-1">
                  IBAN lu sur le RIB (recopié, pour contrôle)
                  <input
                    name="ibanRecopie"
                    autoComplete="off"
                    maxLength={60}
                    required
                    className="admin-input"
                  />
                </label>
                <div>
                  <BoutonEnvoi
                    className="admin-button"
                    disabled={!d.decidable}
                    {...(!d.decidable ? { "aria-describedby": "valider-raison" } : {})}
                  >
                    Valider le changement
                  </BoutonEnvoi>
                  {!d.decidable ? (
                    <p id="valider-raison" className="mt-2">
                      Le délai d&apos;opposition de 72 heures n&apos;est pas écoulé.
                    </p>
                  ) : null}
                </div>
              </form>
            </BoutonTiroir>
            <BoutonTiroir
              libelle="Refuser…"
              titre="Refuser"
              classe="admin-button-ghost admin-button-ghost-danger"
            >
              {messageErreur}
              <form action={refuser} className="flex flex-col gap-[var(--space-admin-3)]">
                <input type="hidden" name="demandeId" value={d.id} />
                <label className="flex flex-col gap-1">
                  Motif (envoyé à l&apos;apporteur)
                  <textarea
                    name="motif"
                    required
                    minLength={3}
                    maxLength={500}
                    className="admin-input"
                  />
                </label>
                <div>
                  <BoutonEnvoi className="admin-button-danger">Refuser la demande</BoutonEnvoi>
                </div>
              </form>
            </BoutonTiroir>
          </div>
        </>
      ) : null}
    </div>
  );
}
