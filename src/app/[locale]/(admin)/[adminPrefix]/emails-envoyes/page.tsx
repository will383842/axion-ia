// E-mails envoyés — le journal qui n'était affiché nulle part.
//
// La table `email_logs` est écrite depuis le premier jour par le worker
// d'envoi, et indexée sur template, statut, destinataire et date. Rien ne la
// lisait : aucune page, aucun composant, aucune requête. Les 61 gabarits qui
// partent en automatique étaient invisibles.
//
// La page ne fait que garder l'accès et charger la donnée ; le rendu vit dans
// `VueEmails`, affichable sans session — c'est ce qui rend le contrôle visuel
// possible sans identifiants.
//
// FR uniquement (CLAUDE.md §14 admin FR).

import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { AdminPageShell } from "@/components/admin/ui";
import {
  chargerEmails,
  lireFenetreEmails,
  lirePage,
  lireStatutEmail,
  lireIssueRenvoi,
  resumerEchecsRenvoyables,
} from "@/features/admin-emails/query";
import { listerReponsesManuelles } from "@/features/admin-emails/reponses-manuelles";
import { adressesEnRebondDur } from "@/server/email/rebond-dur";
import { VueEmails } from "./_components/VueEmails";
import { lireStatutReponse, VueReponsesManuelles } from "./_components/VueReponsesManuelles";
import { EtatWebhookRebonds } from "./_components/EtatWebhookRebonds";
import { EtatSondeLivraison } from "./_components/EtatSondeLivraison";
import { lireDerniereSonde } from "@/server/email/sonde-livraison-etat";
import { lireDernierAppelRecu, lireDernierAppelWebhook } from "@/server/email/webhook-battement";
import { NOMS_GABARITS } from "@/server/email/apercu/catalogue";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "E-mails envoyés",
  robots: { index: false, follow: false },
};

interface PageProps {
  params: Promise<{ adminPrefix: string }>;
  searchParams: Promise<Record<string, string | undefined>>;
}

/** Début de la période choisie (l'onglet « Écrits à la main » la passe au chargeur). */
function debutDeFenetre(jours: number): Date {
  return new Date(Date.now() - jours * 24 * 60 * 60 * 1000);
}

export default async function EmailsEnvoyesPage({
  params,
  searchParams,
}: PageProps): Promise<React.ReactElement> {
  const { adminPrefix } = await params;
  const session = await auth();
  if (!session?.user) redirect(`/fr/${adminPrefix}/login`);

  const sp = await searchParams;
  // Le rôle décide des sources lisibles (`reponses-manuelles.ts`), avant toute lecture.
  const role = (session.user as { role?: string | null }).role ?? null;
  const jours = lireFenetreEmails(sp.fenetre);
  const depuis = debutDeFenetre(jours);

  if (sp.origine === "manuelles") {
    const recherche = sp.destinataire?.slice(0, 120) ?? null;
    const statut = lireStatutReponse(sp.statut);
    const liste = await listerReponsesManuelles(
      { recherche: recherche ?? undefined, statut, depuis, page: lirePage(sp.page) },
      role,
    );
    return (
      <AdminPageShell width="wide">
        <VueReponsesManuelles
          liste={liste}
          filtres={{ jours, statut, recherche }}
          adminPrefix={adminPrefix}
        />
      </AdminPageShell>
    );
  }

  const filtres = {
    jours,
    statut: lireStatutEmail(sp.statut),
    gabarit: sp.gabarit?.slice(0, 60) ?? null,
    destinataire: sp.destinataire?.slice(0, 120) ?? null,
    // Filtre par session — l'entrée de l'auditeur (« montrez-moi cette
    // formation »). Un UUID ne dépasse pas 36 caractères ; au-delà c'est du
    // bruit, et `chargerEmails` rendra zéro ligne plutôt que le journal entier.
    sessionId: sp.session?.slice(0, 40) ?? null,
    // Filtre par fiche client (lien « [filtrer] » d'une ligne rattachée, lot 1 fiche client). Même garde que
    // la session : un identifiant erroné rend zéro ligne, jamais le journal entier.
    clientId: sp.client?.slice(0, 40) ?? null,
    // Filtre par dossier apporteur (lien « Voir tout » de sa fiche). Même garde que le client.
    apporteurId: sp.apporteur?.slice(0, 40) ?? null,
    page: lirePage(sp.page),
  };

  // Le résumé des échecs ne dépend d'AUCUN filtre de l'écran, et c'est
  // délibéré : un bandeau « 18 personnes attendent depuis 43 h » qui
  // disparaîtrait parce qu'on regarde les envois réussis serait pire qu'absent.
  const [donnees, echecs] = await Promise.all([chargerEmails(filtres), resumerEchecsRenvoyables()]);

  // Deux lectures Redis bornees a 1,5 s, fail-soft : elles rendent `null`
  // plutot que de lever. Le bloc affiche alors « jamais », ce qui est le bon
  // defaut prudent — et non une page en erreur.
  const [appelRecu, appelAuthentifie] = await Promise.all([
    lireDernierAppelRecu(),
    lireDernierAppelWebhook(),
  ]);

  // Dernier verdict de la sonde de livraison (lecture seule, fail-soft : `null` si illisible).
  const derniereSonde = await lireDerniereSonde();

  // Le seul NOMBRE de l'autre onglet. Illisible : l'onglet reste, sans nombre.
  const nbReponsesManuelles = await listerReponsesManuelles({ depuis }, role)
    .then((l) => l.total)
    .catch(() => null);

  // Adresses du lot affiché déjà revenues en erreur définitive (une seule lecture, fail-soft).
  const adressesEnErreur = await adressesEnRebondDur(donnees.lignes.map((l) => l.recipient));

  return (
    <AdminPageShell width="wide">
      <EtatWebhookRebonds recu={appelRecu} authentifie={appelAuthentifie} />
      <EtatSondeLivraison dernier={derniereSonde} />
      <VueEmails
        donnees={donnees}
        echecs={echecs}
        issueRenvoi={lireIssueRenvoi(sp)}
        filtres={filtres}
        adminPrefix={adminPrefix}
        nbGabaritsDeclares={NOMS_GABARITS.length}
        adressesEnErreur={adressesEnErreur}
        nbReponsesManuelles={nbReponsesManuelles}
      />
    </AdminPageShell>
  );
}
