// Console — « Interdits » (console V10, éteinte sans `APPORTEUR_CONSOLE_V10_ENABLED`).
//
// Deux onglets. « Personnes » : la liste EXISTANTE des adresses interdites de réservation, avec ses
// gestes et ses gardes (aucune copie, aucune règle nouvelle). « Entreprises » : la console ne tient
// pas de liste d'entreprises ; l'écran dit seulement les refus que le code applique.

import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { auth } from "@/auth";
import { FormulaireInterdireAdresse } from "@/components/admin/contacts/FormulaireInterdireAdresse";
import { TableauInterdictions } from "@/components/admin/contacts/TableauInterdictions";
import {
  AdminCard,
  AdminEmptyState,
  AdminFilterTabs,
  AdminPageHeader,
  AdminPageShell,
} from "@/components/admin/ui";
import { AccesRefuse } from "@/components/admin/ui/AccesRefuse";
import { peutInterdireReservation } from "@/features/admin-calendly/acces";
import { listerInterdictionsAction } from "@/features/admin-calendly/interdictions-actions";
import { Ban, Building2 } from "lucide-react";

import { Repli } from "@/components/admin/ui/console/Repli";
import { consoleDessinActif } from "@/features/apporteurs-reseau/design-v10/interrupteur-console-dessin";
import { consoleV10Active } from "@/features/apporteurs-reseau/design-v10/interrupteur-console-v10";
import { gardePage } from "@/server/auth/garde-page";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Interdits | Axion-IA.com Admin",
  robots: { index: false, follow: false },
};

interface PageProps {
  params: Promise<{ adminPrefix: string }>;
  searchParams?: Promise<{ onglet?: string; vue?: string }>;
}

export default async function InterditsApporteursPage({
  params,
  searchParams,
}: PageProps): Promise<React.ReactElement> {
  if (!consoleV10Active()) notFound();
  const { adminPrefix } = await params;
  const acces = await gardePage("apporteurs_consultation", `/fr/${adminPrefix}/login`);
  if (!acces.autorise) return <AccesRefuse motif={acces.motif} retourHref={`/fr/${adminPrefix}`} />;

  const sp = (await searchParams) ?? {};
  const onglet = sp.onglet === "entreprises" ? "entreprises" : "personnes";
  const base = `/fr/${adminPrefix}/apporteurs/interdits`;

  return (
    <AdminPageShell width="wide">
      <AdminPageHeader
        title="Interdits"
        description="Les personnes écartées, et les cas où une entreprise n'est pas disponible."
      />
      <AdminFilterTabs
        current={onglet}
        options={[
          { value: "personnes", label: "Personnes", href: base },
          { value: "entreprises", label: "Entreprises", href: `${base}?onglet=entreprises` },
        ]}
      />
      <div className="mt-[var(--space-admin-4)]">
        {onglet === "entreprises" ? (
          consoleDessinActif() ? (
            <EntreprisesDessin />
          ) : (
            <Entreprises />
          )
        ) : (
          <Personnes base={base} vue={sp.vue === "levees" ? "levees" : "actives"} />
        )}
      </div>
    </AdminPageShell>
  );
}

function Entreprises(): React.ReactElement {
  return (
    <AdminCard as="section">
      <h2 className="admin-h2">Aucune liste d&apos;entreprises n&apos;est tenue ici</h2>
      <p>Une déclaration est refusée tout de suite, notamment quand :</p>
      <ul className="list-disc pl-5">
        <li>l&apos;entreprise est celle de l&apos;apporteur ;</li>
        <li>l&apos;apporteur l&apos;a déjà déclarée et sa réservation court encore.</li>
      </ul>
      <p>
        Une déclaration est enregistrée, mais l&apos;entreprise n&apos;est pas disponible, quand :
      </p>
      <ul className="list-disc pl-5">
        <li>un autre apporteur la suit déjà ;</li>
        <li>Axion-IA.com la suit déjà ;</li>
        <li>la réservation d&apos;un autre apporteur vient de se terminer (30 jours de repos).</li>
      </ul>
      <p>L&apos;apporteur n&apos;apprend jamais qui suit l&apos;entreprise.</p>
    </AdminCard>
  );
}

/** Nouveau dessin : les mêmes cas de refus, en deux cartes. */
function EntreprisesDessin(): React.ReactElement {
  const cas: ReadonlyArray<readonly [string, ReadonlyArray<string>]> = [
    [
      "Une déclaration est refusée tout de suite, notamment quand :",
      [
        "l'entreprise est celle de l'apporteur ;",
        "l'apporteur l'a déjà déclarée et sa réservation court encore.",
      ],
    ],
    [
      "Une déclaration est enregistrée, mais l'entreprise n'est pas disponible, quand :",
      [
        "un autre apporteur la suit déjà ;",
        "Axion-IA.com la suit déjà ;",
        "la réservation d'un autre apporteur vient de se terminer (30 jours de repos).",
      ],
    ],
  ];
  return (
    <section className="flex flex-col gap-4">
      <h2>Aucune liste d&apos;entreprises n&apos;est tenue ici</h2>
      <div className="grid gap-4 lg:grid-cols-2">
        {cas.map(([titre, points]) => (
          <div key={titre} className="carte flex gap-4 p-5">
            <Building2
              size={24}
              aria-hidden="true"
              className="shrink-0 text-[color:var(--cd-brique-fonce)]"
            />
            <div>
              <p className="font-bold">{titre}</p>
              <ul className="list-disc pl-5">
                {points.map((p) => (
                  <li key={p}>{p}</li>
                ))}
              </ul>
            </div>
          </div>
        ))}
      </div>
      <p>L&apos;apporteur n&apos;apprend jamais qui suit l&apos;entreprise.</p>
    </section>
  );
}

async function Personnes({
  base,
  vue,
}: {
  base: string;
  vue: "actives" | "levees";
}): Promise<React.ReactElement> {
  // La lecture porte sa propre garde de rôle : elle refuse avec une phrase, sans aucune ligne.
  const liste = await listerInterdictionsAction(vue);
  if (!liste.ok) {
    return <AdminEmptyState title="Liste indisponible" description={liste.error} />;
  }
  const session = await auth();
  const peutEcrire = peutInterdireReservation(
    (session?.user as { role?: string } | undefined)?.role,
  );
  return (
    <>
      <p>
        Une adresse de cette liste ne peut plus réserver d&apos;appel et ne reçoit plus
        l&apos;e-mail d&apos;après échange avec le lien de candidature.
      </p>
      <div className="mt-[var(--space-admin-4)]">
        <AdminFilterTabs
          current={vue}
          options={[
            { value: "actives", label: "Actives", href: base, count: liste.actives },
            { value: "levees", label: "Levées", href: `${base}?vue=levees`, count: liste.levees },
          ]}
        />
      </div>
      <div className="mt-[var(--space-admin-4)]">
        {liste.lignes.length === 0 ? (
          <AdminEmptyState
            title={vue === "actives" ? "Aucune adresse interdite" : "Aucune interdiction levée"}
            description="Rien à afficher pour le moment."
          />
        ) : (
          <div className={consoleDessinActif() ? "" : "relative overflow-hidden"}>
            <TableauInterdictions
              lignes={liste.lignes}
              peutEcrire={peutEcrire}
              vue={vue}
              dessin={consoleDessinActif()}
            />
          </div>
        )}
      </div>
      {peutEcrire ? (
        <div className="mt-[var(--space-admin-4)]">
          {consoleDessinActif() ? (
            <Repli icone={Ban} titre="Interdire une adresse">
              <FormulaireInterdireAdresse />
            </Repli>
          ) : (
            <FormulaireInterdireAdresse />
          )}
        </div>
      ) : null}
    </>
  );
}
