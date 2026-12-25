// Planche des e-mails 2027 — tous les gabarits d'un coup, rendus dans le châssis 2027 (lot E0).
//
// ## À quoi elle sert
//
// Williams décide famille par famille (D8). Pour décider, il lui faut VOIR les 216 e-mails dans la nouvelle
// mise en page, côte à côte, sans en envoyer un seul. Cette page les rend tous avec le châssis 2027
// (`apercu2027: true`) à partir du jeu de données fictif de l'aperçu des gabarits. Elle ne dépend PAS de
// l'interrupteur : il reste éteint, un destinataire ne voit rien changer.
//
// ## Ce qu'elle garantit
//
// - ADMINISTRATEURS SEULEMENT : session exigée (`gardePage`), puis `peutVoirPlancheEmails2027`
//   (super_admin, admin), droits lus dans le SSOT ; `noindex`, `no-store` (dynamique).
// - Données fictives (`.invalid`), et malgré cela chaque rendu passe par `masquerSecretsEmail` (aucun lien
//   personnel lisible) puis `rendreLiensOuvrables` (aucun lien à jeton ne peut être consommé d'ici).
// - COMPOSANT SERVEUR, ZÉRO JavaScript client : chaque e-mail se lit dans `LecteurEmail` (cadre isolé,
//   CSP du lecteur), jamais dans un cadre écrit à la main ici.
// - La liste vient de `EMAIL_TEMPLATE_NAMES` : jamais recopiée. Filtre par famille = des ancres.
//
// FR uniquement (admin FR).

import type { Metadata } from "next";
import Link from "next/link";
import { AdminPageShell, AdminPageHeader, AdminCard, AdminBadge } from "@/components/admin/ui";
import { LecteurEmail } from "@/components/admin/ui/LecteurEmail";
import { rendreLiensOuvrables } from "@/lib/email/apercu-lecteur";
import { masquerSecretsEmail } from "@/lib/email/masquer-secrets";
import { EMAIL_TEMPLATE_NAMES, renderEmailTemplate } from "@/lib/email/templates";
import { famille2027 } from "@/lib/email/v2027/familles";
import { FAMILLES_EMAIL_2027, type FamilleEmail2027 } from "@/lib/email/v2027/interrupteur";
import { gardePage, LIBELLE_ROLE } from "@/server/auth/garde-page";
import { peutVoirPlancheEmails2027 } from "@/server/auth/habilitations";
import { PAYLOAD_EXEMPLE } from "@/server/email/apercu/payloads-exemple";

export const dynamic = "force-dynamic";

/** Nombre de rendus menés de front : assez pour aller vite, peu pour ménager la base. */
const TAILLE_LOT = 8;

export const metadata: Metadata = {
  title: "Planche des e-mails 2027",
  robots: { index: false, follow: false },
};

interface PageProps {
  params: Promise<{ adminPrefix: string }>;
  searchParams: Promise<{ famille?: string }>;
}

type Vignette =
  | { nom: string; famille: FamilleEmail2027; objet: string; html: string }
  | { nom: string; famille: FamilleEmail2027; erreur: string };

function familleDemandee(brut: string | undefined): FamilleEmail2027 | null {
  return FAMILLES_EMAIL_2027.find((f) => f === brut) ?? null;
}

async function rendre(nom: (typeof EMAIL_TEMPLATE_NAMES)[number]): Promise<Vignette> {
  const famille = famille2027(nom) ?? "transactionnel";
  try {
    const r = await renderEmailTemplate(
      nom,
      "fr",
      { ...PAYLOAD_EXEMPLE },
      // Un destinataire fictif : le pied porte alors le lien d'opposition, comme à l'envoi (il sera masqué).
      { destinataire: "camille.dupont@exemple.invalid", apercu2027: true },
    );
    const sur = masquerSecretsEmail({ subject: r.subject, html: r.html, text: "" });
    return {
      nom,
      famille,
      objet: sur.subject,
      html: rendreLiensOuvrables(sur.html),
    };
  } catch (e) {
    return { nom, famille, erreur: e instanceof Error ? e.message : String(e) };
  }
}

export default async function PlancheEmails2027Page({
  params,
  searchParams,
}: PageProps): Promise<React.ReactElement> {
  const { adminPrefix } = await params;
  const { famille: familleBrute } = await searchParams;
  // Droits lus dans le SSOT : redirection vers la connexion sans session, refus nommé sans rôle de console.
  const acces = await gardePage("consultation", `/fr/${adminPrefix}/login`);
  if (!acces.autorise) {
    return (
      <AdminPageShell width="wide">
        <AdminPageHeader title="Planche des e-mails 2027" description={acces.motif} />
      </AdminPageShell>
    );
  }
  // Administrateurs seulement (lot E0) : la règle vit dans le SSOT, pas dans la page.
  if (!peutVoirPlancheEmails2027(acces.role)) {
    return (
      <AdminPageShell width="wide">
        <AdminPageHeader
          title="Planche des e-mails 2027"
          description={`Cette planche est réservée aux administrateurs ; votre rôle (${LIBELLE_ROLE[acces.role]}) ne l'ouvre pas.`}
        />
      </AdminPageShell>
    );
  }

  const filtre = familleDemandee(familleBrute);
  const noms = EMAIL_TEMPLATE_NAMES.filter((n) => filtre === null || famille2027(n) === filtre);
  // Par lots : 216 rendus d'un coup saturaient le pool de la base (stats d'avis, jetons) pour rien.
  const vignettes: Vignette[] = [];
  for (let i = 0; i < noms.length; i += TAILLE_LOT) {
    vignettes.push(...(await Promise.all(noms.slice(i, i + TAILLE_LOT).map(rendre))));
  }
  const base = `/fr/${adminPrefix}/emails/planche-2027`;

  return (
    <AdminPageShell width="wide">
      <AdminPageHeader
        title="Planche des e-mails 2027"
        description={`${vignettes.length} e-mail${vignettes.length > 1 ? "s" : ""} rendu${
          vignettes.length > 1 ? "s" : ""
        } dans le nouveau châssis, avec des données fictives. Rien n'est envoyé ; l'interrupteur reste éteint.`}
        actions={
          <Link
            href={`/fr/${adminPrefix}/emails/gabarits`}
            className="text-primary text-sm hover:underline"
          >
            ← Tous les gabarits
          </Link>
        }
      />

      <nav aria-label="Familles" className="mb-6 flex flex-wrap gap-2 text-sm">
        <Link
          href={base}
          className="text-primary hover:underline"
          aria-current={filtre === null ? "page" : undefined}
        >
          Toutes
        </Link>
        {FAMILLES_EMAIL_2027.map((f) => (
          <Link
            key={f}
            href={`${base}?famille=${f}`}
            className="text-primary hover:underline"
            aria-current={filtre === f ? "page" : undefined}
          >
            {f}
          </Link>
        ))}
      </nav>

      <ul className="grid gap-4 lg:grid-cols-2">
        {vignettes.map((v) => (
          <li key={v.nom}>
            <AdminCard>
              <div className="mb-2 flex flex-wrap items-center gap-2">
                <Link
                  href={`/fr/${adminPrefix}/emails/gabarits/${encodeURIComponent(v.nom)}`}
                  className="text-primary text-sm font-medium break-all hover:underline"
                >
                  {v.nom}
                </Link>
                <AdminBadge tone="neutral">{v.famille}</AdminBadge>
              </div>
              {"erreur" in v ? (
                <p className="text-destructive text-sm">Ne rend pas : {v.erreur}</p>
              ) : (
                <>
                  <p className="text-fg-soft mb-2 text-xs">{v.objet}</p>
                  <LecteurEmail html={v.html} titre={`Aperçu 2027 de ${v.nom}`} liensOuvrables />
                </>
              )}
            </AdminCard>
          </li>
        ))}
      </ul>
    </AdminPageShell>
  );
}
