// Lot 6 : le détail d'une demande de changement de compte, et la décision (super_admin seul).
// L'IBAN n'est jamais affiché : l'administrateur le lit sur le RIB (document) et le recopie ; le
// serveur compare l'empreinte, sans rien rendre.

import {
  FichiersAControler,
  lireFichiersMarques,
} from "@/components/admin/securite/FichiersAControler";
import { BoutonEnvoi } from "@/components/admin/apporteurs/BoutonEnvoi";
import { messageScelle, requeteScellee } from "@/features/apporteurs-reseau/message-scelle";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";

import {
  AdminBadge,
  AdminButton,
  AdminCard,
  AdminPageHeader,
  AdminPageShell,
} from "@/components/admin/ui";
import { AccesRefuse } from "@/components/admin/ui/AccesRefuse";
import {
  refuserChangementCompteAction,
  validerChangementCompteAction,
} from "@/features/apporteurs-reseau/actions-changement-iban";
import { dateLisible } from "@/features/apporteurs-reseau/changement-email-regles";
import { lireDetailDemande } from "@/features/apporteurs-reseau/requetes-changements-iban";
import { consoleDessinActif } from "@/features/apporteurs-reseau/design-v10/interrupteur-console-dessin";
import { peutEngager } from "@/server/auth/habilitations";
import { gardePage } from "@/server/auth/garde-page";

import { DetailDessin } from "../_dessin/DetailDessin";

export const metadata: Metadata = { title: "Changement de compte bancaire | Axion-IA.com Admin" };

export const dynamic = "force-dynamic";

const LIBELLE: Record<string, string> = {
  a_confirmer: "À confirmer par l'apporteur",
  confirmee: "Confirmée",
  validee: "Validée",
  refusee: "Refusée",
  opposee: "Contestée par l'apporteur",
  annulee: "Annulée",
  expiree: "Expirée",
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function DetailChangementPage({
  params,
  searchParams,
}: {
  params: Promise<{ adminPrefix: string; demandeId: string }>;
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const { adminPrefix, demandeId } = await params;
  const acces = await gardePage("apporteurs_consultation", `/fr/${adminPrefix}/login`);
  if (!acces.autorise) return <AccesRefuse motif={acces.motif} retourHref={`/fr/${adminPrefix}`} />;
  if (!UUID.test(demandeId)) notFound();
  const detail = await lireDetailDemande(demandeId.toLowerCase());
  if (!detail) notFound();
  const { demande: d, alertes, adresseChangeeLe, accesCoupeApresContestation } = detail;
  const peutDecider = peutEngager(acces.role, "valider_changement_iban");
  const base = `/fr/${adminPrefix}/apporteurs/changements-de-compte/${d.id}`;
  const sp = await searchParams;
  const erreur = messageScelle("erreur", sp.erreur, sp.sceau);

  async function valider(fd: FormData) {
    "use server";
    const r = await validerChangementCompteAction(fd);
    redirect(`${base}?${r.ok ? "retour=validee" : requeteScellee("erreur", r.message)}`);
  }
  async function refuser(fd: FormData) {
    "use server";
    const r = await refuserChangementCompteAction(fd);
    redirect(`${base}?${r.ok ? "retour=refusee" : requeteScellee("erreur", r.message)}`);
  }

  // RIB reçu pendant une panne d'antivirus : la marque se voit avant de décider.
  const marquees = await lireFichiersMarques("ApporteurChangementIbanRib", [
    { id: d.id, libelle: "RIB de la demande" },
  ]);

  if (consoleDessinActif()) {
    return (
      <>
        <FichiersAControler fichiers={marquees} />
        <DetailDessin
          adminPrefix={adminPrefix}
          detail={detail}
          peutDecider={peutDecider}
          decidee={Boolean(sp.retour)}
          erreur={erreur}
          valider={valider}
          refuser={refuser}
        />
      </>
    );
  }

  return (
    <AdminPageShell width="wide">
      <Link
        href={`/fr/${adminPrefix}/apporteurs/changements-de-compte`}
        className="text-sm font-semibold underline"
      >
        ← Comptes bancaires
      </Link>
      <AdminPageHeader
        title="Changement de compte bancaire"
        description={`Demande du ${dateLisible(d.demandeeAt)}, compte demandé se terminant par ${d.fin4}.`}
        meta={<AdminBadge>{LIBELLE[d.statut] ?? d.statut}</AdminBadge>}
        actions={
          <AdminButton href={`/fr/${adminPrefix}/apporteurs/${d.apporteurId}`} variant="secondary">
            Fiche de l&apos;apporteur
          </AdminButton>
        }
      />
      {sp.retour ? (
        <p role="status" className="admin-alert admin-alert-success">
          Décision enregistrée.
        </p>
      ) : null}
      {erreur ? (
        <p role="alert" className="admin-alert admin-alert-error">
          {erreur.slice(0, 200)}
        </p>
      ) : null}
      {accesCoupeApresContestation ? (
        <p role="alert" className="admin-alert admin-alert-error">
          <strong>
            Accès à l&apos;espace coupé après contestation : à vérifier avant de valider.
          </strong>{" "}
          L&apos;apporteur a contesté un changement d&apos;adresse e-mail et l&apos;adresse de sa
          fiche n&apos;a pas été revérifiée depuis : rappelez-le au numéro de sa fiche, puis
          utilisez « Adresse vérifiée par appel » sur sa fiche.
        </p>
      ) : null}
      {adresseChangeeLe ? (
        <p role="alert" className="admin-alert admin-alert-warning">
          <strong>Adresse e-mail changée le {dateLisible(adresseChangeeLe)}</strong> (il y a moins
          de 30 jours). La confirmation de cette demande est partie à une adresse récente : rappelez
          l&apos;apporteur au numéro de sa fiche, et pas à celui d&apos;un message reçu, avant de
          valider.
        </p>
      ) : null}
      {alertes.map((a) => (
        <p
          key={`${a.code}-${a.apporteurId}`}
          role="alert"
          className="admin-alert admin-alert-error"
        >
          {a.code === "deja-connu"
            ? "Ce compte est déjà celui d'un autre apporteur : "
            : "Ce compte a déjà fait l'objet d'une demande contestée : "}
          <Link href={`/fr/${adminPrefix}/apporteurs/${a.apporteurId}`} className="underline">
            voir la fiche
          </Link>
        </p>
      ))}
      <AdminCard as="section">
        <p>
          Compte actuel : se termine par {d.ancienFin4 ?? "—"}. Compte demandé : se termine par{" "}
          {d.fin4}.
        </p>
        <p>
          <AdminBadge>{LIBELLE[d.statut] ?? d.statut}</AdminBadge>
          {d.confirmeeAt ? ` Confirmée le ${dateLisible(d.confirmeeAt)}.` : null}
        </p>
        {d.motifRefus ? <p>Motif du refus : {d.motifRefus}</p> : null}
        <FichiersAControler fichiers={marquees} />
        {peutDecider ? (
          <p>
            <a href={`${base}/rib`} target="_blank" rel="noopener" className="underline">
              Ouvrir le RIB de la demande
            </a>
          </p>
        ) : null}
      </AdminCard>
      {peutDecider && d.statut === "confirmee" ? (
        <>
          <AdminCard as="section">
            <h2 className="font-semibold">Valider</h2>
            <form action={valider} className="flex flex-col gap-[var(--space-admin-3)]">
              <input type="hidden" name="demandeId" value={d.id} />
              <label>
                <input type="checkbox" name="titulaire" /> Le compte est au nom de l&apos;apporteur
                ou de son entreprise.
              </label>
              <label>
                <input type="checkbox" name="iban" /> L&apos;IBAN du RIB est lisible et complet.
              </label>
              <label>
                <input type="checkbox" name="rappel" /> J&apos;ai rappelé l&apos;apporteur au numéro
                de sa fiche.
              </label>
              <label>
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
          </AdminCard>
          <AdminCard as="section">
            <h2 className="font-semibold">Refuser</h2>
            <form action={refuser} className="flex flex-col gap-[var(--space-admin-3)]">
              <input type="hidden" name="demandeId" value={d.id} />
              <label>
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
          </AdminCard>
        </>
      ) : null}
    </AdminPageShell>
  );
}
