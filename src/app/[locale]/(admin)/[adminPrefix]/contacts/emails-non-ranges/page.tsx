// E-mails non rangés : les messages reçus dans la boîte de l'entreprise et absents de toutes les fiches.
//
// La page garde l'accès et charge la donnée ; la lecture (`features/emails-non-ranges/lecture.ts`)
// refait le contrôle du rôle. Ni « Répondre » ni « Créer une fiche » : on répond dans Zoho.

import type { Metadata } from "next";

import {
  AdminEmptyState,
  AdminFilterTabs,
  AdminPageHeader,
  AdminPagination,
} from "@/components/admin/ui";
import { AccesRefuse } from "@/components/admin/ui/AccesRefuse";
import {
  lireCategorie,
  peutVoirCategorieReservee,
  peutVoirEmailsNonRanges,
} from "@/features/emails-non-ranges/acces";
import { lireEmailsNonRanges } from "@/features/emails-non-ranges/lecture";
import { ONGLETS, lireOnglet, type Onglet } from "@/features/emails-non-ranges/onglets";
import { LIBELLE_ROLE, gardePage } from "@/server/auth/garde-page";
import { EtatDuReleve } from "./_composants/EtatDuReleve";
import { ListeEmails } from "./_composants/ListeEmails";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "E-mails non rangés",
  robots: { index: false, follow: false },
};

interface PageProps {
  params: Promise<{ adminPrefix: string }>;
  searchParams: Promise<Record<string, string | undefined>>;
}

const VIDE: Readonly<Record<Onglet, string>> = {
  "a-traiter": "Aucun message à traiter.",
  traites: "Aucun message traité pour l'instant.",
  ranges: "Aucun message rangé automatiquement pour l'instant.",
  spam: "Aucun message du spam à vérifier.",
};

export default async function EmailsNonRangesPage({
  params,
  searchParams,
}: PageProps): Promise<React.ReactElement> {
  const { adminPrefix } = await params;
  const acces = await gardePage("consultation", `/fr/${adminPrefix}/login`);
  const retour = `/fr/${adminPrefix}`;
  if (!acces.autorise) return <AccesRefuse motif={acces.motif} retourHref={retour} />;
  const refus = (
    <AccesRefuse
      motif={`Les e-mails reçus ne sont pas ouverts à votre rôle (${LIBELLE_ROLE[acces.role]}).`}
      retourHref={retour}
    />
  );
  if (!peutVoirEmailsNonRanges(acces.role)) return refus;

  const sp = await searchParams;
  const onglet = lireOnglet(sp.onglet);
  const categorie = lireCategorie(sp.categorie, acces.role);
  const base = `/fr/${adminPrefix}/contacts/emails-non-ranges`;
  const lien = (o: Onglet, c: string | null): string =>
    `${base}?onglet=${o}${c !== null ? `&categorie=${c}` : ""}`;

  const donnees = await lireEmailsNonRanges(
    { onglet, categorie, page: Math.max(1, Number.parseInt(sp.page ?? "1", 10) || 1) },
    acces.role,
  );
  if (donnees.etat === "refuse") return refus;

  const entete = (
    <AdminPageHeader
      title="E-mails non rangés"
      description="Les messages reçus dans la boîte de l'entreprise qui ne sont dans aucune fiche. Pour répondre, ouvrez le message dans Zoho."
    />
  );
  if (donnees.etat === "indisponible") {
    return (
      <>
        {entete}
        <AdminEmptyState
          title="Pas encore disponible"
          description="Cet écran sera prêt après la prochaine mise à jour de la console. Vous n'avez rien à faire."
        />
      </>
    );
  }

  return (
    <>
      {entete}
      <EtatDuReleve
        compteRendu={donnees.releve}
        dossier={onglet === "spam" ? "spam" : "reception"}
        maintenant={new Date()}
        boitesReservees={peutVoirCategorieReservee(acces.role)}
      />
      <nav aria-label="État des messages" className="mb-[var(--space-admin-5)]">
        <AdminFilterTabs
          current={onglet}
          options={(Object.keys(ONGLETS) as Onglet[]).map((o) => ({
            value: o,
            label: ONGLETS[o],
            href: lien(o, null),
            count: donnees.parOnglet[o],
          }))}
        />
      </nav>
      <nav aria-label="Catégorie des messages" className="mb-[var(--space-admin-6)]">
        <AdminFilterTabs
          label="Catégorie"
          current={categorie ?? "toutes"}
          options={[
            { value: "toutes", label: "Toutes", href: lien(onglet, null) },
            ...donnees.parCategorie.map((c) => ({
              value: c.valeur,
              label: c.libelle,
              href: lien(onglet, c.valeur),
              count: c.nombre,
              grise: c.nombre === 0,
            })),
          ]}
        />
      </nav>
      <ListeEmails
        // Une autre vue repart sans sélection ni message ; un geste, lui, garde les deux.
        key={`${onglet}|${categorie ?? ""}|${sp.page ?? ""}`}
        lignes={donnees.lignes}
        onglet={onglet}
        base={base}
        titre={ONGLETS[onglet]}
        vide={
          categorie !== null ? "Aucun message de cette catégorie dans cet onglet." : VIDE[onglet]
        }
      />
      <AdminPagination
        page={donnees.page}
        totalPages={donnees.pages}
        baseHref={base}
        preservedParams={{ onglet, categorie: categorie ?? undefined }}
      />
    </>
  );
}
