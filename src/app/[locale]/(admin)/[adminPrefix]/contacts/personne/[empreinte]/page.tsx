/**
 * Admin — La fiche d'une personne.
 *
 * ## Ce qu'elle montre
 *
 * Tout ce que le site sait d'un humain, rassemblé par l'empreinte de son
 * adresse e-mail : premier contact apporteur, dossier, candidature à une offre,
 * message reçu. Chacun de ces objets vit dans son propre écran ; ici on les
 * voit ENSEMBLE, pour la première fois.
 *
 * ## Ce qu'elle ne fait pas, et pourquoi
 *
 * Elle RAPPROCHE, elle ne FUSIONNE pas. « A candidaté en mars » et « est
 * apporteur depuis juin » restent deux faits distincts, dans leur vocabulaire
 * respectif.
 *
 * 🔴 Contrainte de droit, pas d'architecture : la boîte recrutement impose un
 * vocabulaire de sélection — présélectionné, écarté, embauché — dont l'emploi
 * sur un apporteur d'affaires écrirait dans la base la preuve d'un lien de
 * subordination. Cette fiche est donc une VUE, en lecture seule : aucun statut
 * commun, aucune file commune, aucune alerte de dormance commune.
 */

import type { Metadata } from "next";

import { AdminCard } from "@/components/admin/ui/AdminCard";
import { AdminEmptyState } from "@/components/admin/ui/AdminEmptyState";
import { AdminPageHeader } from "@/components/admin/ui/AdminPageHeader";
import { AdminPageShell } from "@/components/admin/ui/AdminPageShell";
import { EmailsEnvoyesDeLaFiche } from "@/components/admin/emails/EmailsEnvoyesDeLaFiche";
import { formatDateFr } from "@/lib/format-date-fr";
import { adminPath } from "@/lib/admin-path";
import {
  lireEmailsAdressesA,
  peutVoirEmailsDesFiches,
} from "@/features/admin-emails/emails-de-la-personne";
import { lireFichePersonne, type MondeTrace } from "@/features/personne/fiche-personne";
import * as Sentry from "@sentry/nextjs";
import { FilConversation } from "@/components/admin/echanges/FilConversation";
import {
  EtatCommercialFiche,
  type FicheEtat,
} from "@/components/admin/contacts/EtatCommercialFiche";
import { lireFilPersonne } from "@/features/echanges/fil-personne";
import { fichesDeLAdresse, findClientById } from "@/server/qualiopi/crm/entrees";
import { gardePage } from "@/server/auth/garde-page";
import { peutOuvrirRubriqueApporteurs } from "@/server/auth/habilitations";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Fiche personne | Axion-IA Admin",
  robots: { index: false, follow: false },
};

interface PageProps {
  params: Promise<{ adminPrefix: string; empreinte: string }>;
}

/** Libellé du monde. Deux mots distincts pour deux réalités distinctes. */
const LIBELLE_MONDE: Record<MondeTrace, string> = {
  apporteur: "Apporteur d'affaires",
  emploi: "Candidature emploi",
  autre: "Autre",
};

export default async function FichePersonnePage({ params }: PageProps) {
  const { adminPrefix, empreinte } = await params;
  // Même garde que les pages sœurs : sans session, elle redirige vers la connexion.
  // Rôle non reconnu : rien n'est lu ni rendu ici, le refus est déjà affiché par le
  // layout admin (pas de `<AccesRefuse>` : il alourdirait le bundle, cf. `contacts/page.tsx`).
  const acces = await gardePage("consultation", `/fr/${adminPrefix}/login`);
  if (!acces.autorise) return null;

  const fiche = await lireFichePersonne(empreinte, peutOuvrirRubriqueApporteurs(acces.role));
  const base = `/fr/${adminPrefix}`;

  // Les e-mails envoyés à cette personne, relus PAR ADRESSE (les siennes, que la
  // fiche vient de déchiffrer) — le journal les rattache à des entités
  // différentes selon le formulaire par lequel elle est passée, et une lecture
  // par entité en manquerait la moitié.
  //
  // Réservé aux administrateurs : les objets citent des montants et des noms de
  // tiers (`peutVoirEmailsDesFiches`, le prédicat partagé — jamais une liste de
  // rôles réécrite ici).
  const voitEmails = peutVoirEmailsDesFiches(acces.role);
  // 🔴 Une panne de lecture du journal se DIT, elle ne fait pas tomber la fiche :
  // les traces ci-dessus sont déjà lues et restent affichables. `null` = panne.
  const historique = voitEmails
    ? await lireEmailsAdressesA(fiche.adresses).catch(() => null)
    : null;

  // ── LES ÉCHANGES (lot L6) ────────────────────────────────────────────────
  // Les fils de toutes ses demandes ordinaires, au-dessus des traces. Pas de demande ordinaire
  // (apporteur, candidature seule) : AUCUN bloc, plutôt qu'un bloc vide qui laisserait croire à
  // un silence. Information accessoire : une panne se dit, elle ne fait pas tomber la fiche.
  const aDesDemandes = fiche.submissionIds.length > 0;
  const fil = aDesDemandes
    ? await lireFilPersonne(fiche.submissionIds, { voitCorps: voitEmails }, (source, err) => {
        Sentry.captureException(err, { tags: { ecran: "fiche-personne", etape: `fil-${source}` } });
      }).catch((err: unknown) => {
        Sentry.captureException(err, { tags: { ecran: "fiche-personne", etape: "fil" } });
        return null;
      })
    : null;
  // L'état commercial vaut pour la PERSONNE, lu sur sa demande ordinaire : jamais posé sur une
  // trace apporteur ou candidature (`fiche-personne.ts`, vocabulaire de sélection interdit).
  // `null` : lecture impossible, on ne dit ni « prospect » ni « pas de fiche ».
  let etatFiche: FicheEtat | null = null;
  if (aDesDemandes) {
    try {
      const liee = fiche.ficheClientId ? await findClientById(fiche.ficheClientId) : null;
      if (liee) etatFiche = { type: "fiche", ...liee };
      else if (fiche.adresseDemande) {
        const fiches = await fichesDeLAdresse(fiche.adresseDemande);
        etatFiche =
          fiches.length === 1 && fiches[0]
            ? { type: "fiche", ...fiches[0] }
            : fiches.length > 1
              ? { type: "a-trancher", nombre: fiches.length }
              : { type: "aucune" };
      } else etatFiche = { type: "aucune" };
    } catch (err) {
      Sentry.captureException(err, { tags: { ecran: "fiche-personne", etape: "etat-commercial" } });
    }
  }
  const derniereDemande = fiche.submissionIds[0];
  // Le téléphone suit la règle des fiches : réservé au rôle qui voit les coordonnées.
  const telephone = voitEmails ? fiche.telephone : null;

  return (
    <AdminPageShell>
      <AdminPageHeader
        title={fiche.nom ?? "Personne sans nom connu"}
        description="Tout ce que le site sait de cette personne, rassemblé par son adresse e-mail. Lecture seule."
      />

      {fiche.desDeuxCotes ? (
        <AdminCard>
          <h2 className="admin-h2">Cette personne existe des deux côtés</h2>
          <p className="admin-help">
            Elle a <strong>{fiche.compte.emploi}</strong> trace(s) côté candidature emploi et{" "}
            <strong>{fiche.compte.apporteur}</strong> côté apporteur d&apos;affaires.
          </p>
          <p className="admin-help mt-[var(--space-admin-2)]">
            ⛔ Les deux restent <strong>distincts</strong>. Un apporteur d&apos;affaires n&apos;est
            pas un candidat à un poste : lui appliquer un statut de sélection — présélectionné,
            écarté, embauché — écrirait dans la base la preuve d&apos;un lien de subordination.
            Cette fiche les montre côte à côte ; elle ne les confond jamais.
          </p>
        </AdminCard>
      ) : null}

      {aDesDemandes ? (
        <>
          <AdminCard>
            <h2 className="admin-h2">Où on en est</h2>
            <div className="flex flex-wrap items-center gap-[var(--space-admin-3)]">
              {telephone ? (
                <a className="admin-link" href={`tel:${telephone.replace(/[^\d+]/g, "")}`}>
                  Appeler · {telephone}
                </a>
              ) : null}
              {derniereDemande ? (
                <a
                  className="admin-button"
                  href={`${base}/contacts/messages/${derniereDemande}#echanges`}
                >
                  Répondre
                </a>
              ) : null}
            </div>
            {etatFiche ? (
              <div className="mt-[var(--space-admin-3)]">
                <EtatCommercialFiche etat={etatFiche} adminPrefix={adminPrefix} />
              </div>
            ) : aDesDemandes ? (
              <p className="admin-help mt-[var(--space-admin-3)]">
                État commercial illisible pour l&apos;instant : réessayez dans un moment.
              </p>
            ) : null}
          </AdminCard>
          {fil ? (
            <FilConversation fil={fil} />
          ) : (
            <AdminCard>
              <h2 className="admin-h2" id="echanges">
                Échanges
              </h2>
              <p className="admin-help">
                Illisibles pour l&apos;instant : réessayez dans un moment.
              </p>
            </AdminCard>
          )}
        </>
      ) : null}

      <AdminCard>
        <h2 className="admin-h2">Ses traces, de la plus récente à la plus ancienne</h2>
        <p className="admin-help mb-[var(--space-admin-3)]">
          Chaque ligne s&apos;ouvre dans son écran d&apos;origine, avec ses propres outils. Rien ne
          se modifie ici.
        </p>

        {fiche.traces.length === 0 ? (
          <AdminEmptyState
            title="Aucune trace pour cette empreinte"
            description="Soit cette personne n'a jamais rien envoyé, soit ses lignes ont été effacées à sa demande — l'effacement remet l'empreinte à zéro, volontairement — ou son dossier n'est pas ouvert à votre rôle."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="admin-table w-full min-w-[42rem]">
              <thead>
                <tr>
                  <th scope="col">Monde</th>
                  <th scope="col">Ce que c&apos;est</th>
                  <th scope="col">Précision</th>
                  <th scope="col">Quand</th>
                  <th scope="col">
                    <span className="sr-only">Ouvrir</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {fiche.traces.map((t) => (
                  <tr key={`${t.monde}-${t.id}`}>
                    <td className="whitespace-nowrap">{LIBELLE_MONDE[t.monde]}</td>
                    <td className="font-medium">{t.intitule}</td>
                    <td>{t.detail ?? <span className="admin-help">—</span>}</td>
                    <td className="whitespace-nowrap">{formatDateFr(t.quand)}</td>
                    <td>
                      <a className="admin-link" href={`${adminPath("fr", t.chemin)}`}>
                        Ouvrir
                      </a>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </AdminCard>

      {/* Le tableau est celui de TOUTES les fiches d'une personne
          (`EmailsEnvoyesDeLaFiche`) : ici on ne fait que lui donner ses lignes et
          ses adresses. Aucun `libelleGabarit` : cette fiche traverse les deux
          mondes, et lui imposer la façon de nommer les gabarits d'un seul
          couplerait l'écran à ce monde-là. */}
      {voitEmails ? (
        <EmailsEnvoyesDeLaFiche
          titre="E-mails envoyés"
          emails={historique?.emails ?? []}
          base={base}
          tronque={historique?.tronque ?? false}
          adresses={fiche.adresses}
          panne={historique === null}
        />
      ) : null}
    </AdminPageShell>
  );
}
