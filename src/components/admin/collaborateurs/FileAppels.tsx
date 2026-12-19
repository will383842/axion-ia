/**
 * Écran « À appeler maintenant » (interrupteur `equipe.console_appels`).
 * Composants serveur, aucun formulaire, aucun JavaScript client : les gestes sont des liens vers la fiche
 * (`#appel`) et un lien `tel:`. Couleur ET pictogramme (jamais la couleur seule). Aucun total, tri ni filtre par apporteur.
 */
import Link from "next/link";
import type { ReactNode } from "react";
import { AlertTriangle, Clock, Phone } from "lucide-react";

import { AdminBadge } from "@/components/admin/ui/AdminBadge";
import { AdminButton } from "@/components/admin/ui/AdminButton";
import { AdminCard } from "@/components/admin/ui/AdminCard";
import { AdminPageHeader } from "@/components/admin/ui/AdminPageHeader";
import { AdminPageShell } from "@/components/admin/ui/AdminPageShell";
import {
  lireFileAppels,
  MESSAGE_TRONQUEE,
  type CarteAppel,
  type FileAppels as Donnees,
} from "@/server/equipe/demandes/file-appels";

export const TEXTE_VIDE = "Aucun client à appeler. Les nouvelles demandes arriveront ici.";
export const TEXTE_ERREUR = "La liste n'a pas pu être chargée. Ce n'est pas une liste vide.";

function Delai({ c }: { c: CarteAppel }) {
  if (!c.delai) return null;
  const Icone = c.delai.depasse ? AlertTriangle : Clock;
  return (
    <p
      className={
        c.delai.depasse
          ? "flex items-center gap-2 font-semibold text-[color:var(--color-admin-destructive-fg)]"
          : "flex items-center gap-2 font-semibold"
      }
    >
      <Icone aria-hidden className="size-4 shrink-0" />
      {c.delai.texte}
    </p>
  );
}

function Entete({ c }: { c: CarteAppel }) {
  return (
    <>
      <h3 className="mt-1 flex flex-wrap items-center gap-2 font-semibold break-words">
        {c.ville ? `${c.entreprise} · ${c.ville}` : c.entreprise}
        {c.test ? <AdminBadge tone="outline">Test</AdminBadge> : null}
      </h3>
      <p className="text-sm">Reçue le {c.recueLe}</p>
      {c.demandes > 1 ? <p className="text-sm">{c.demandes} demandes de cette entreprise</p> : null}
    </>
  );
}

function CarteAAppeler({ c, base }: { c: CarteAppel; base: string }) {
  return (
    <AdminCard as="article" variant="compact">
      <Delai c={c} />
      <Entete c={c} />
      {c.cause ? <p className="mt-1 text-sm">Pourquoi nous : {c.cause}</p> : null}
      {c.souhait ? <p className="mt-1 text-sm">{c.souhait}</p> : null}
      {c.essais > 0 ? <p className="mt-1 text-sm">Essais : {c.essais}</p> : null}
      <div className="mt-3 flex flex-wrap items-center gap-2">
        {c.telephone ? (
          <AdminButton
            href={`tel:${c.telephone.replace(/[^+\d]/g, "")}`}
            variant="secondary"
            icon={Phone}
            aria-label={`Appeler ${c.entreprise}`}
          >
            Appeler
          </AdminButton>
        ) : c.telephoneIllisible ? (
          <span className="inline-flex min-h-11 items-center text-sm">Téléphone illisible</span>
        ) : null}
        <AdminButton href={`${base}/demandes/${c.id}#appel`} variant="primary" size="lg">
          Noter l&apos;appel
        </AdminButton>
        <Link
          className="inline-flex min-h-11 min-w-11 items-center underline"
          href={`${base}/demandes/${c.id}`}
        >
          Voir la fiche
        </Link>
      </div>
    </AdminCard>
  );
}

function CarteChezApporteur({ c, base }: { c: CarteAppel; base: string }) {
  return (
    <AdminCard as="article" variant="compact">
      {c.chez ? (
        <p className="flex items-center gap-2 font-semibold">
          <Clock aria-hidden className="size-4 shrink-0" />
          {c.chez}
        </p>
      ) : null}
      <Entete c={c} />
      {c.essais > 0 ? <p className="mt-1 text-sm">Essais : {c.essais}</p> : null}
      <div className="mt-3">
        <Link
          className="inline-flex min-h-11 min-w-11 items-center underline"
          href={`${base}/demandes/${c.id}`}
        >
          Voir la fiche
        </Link>
      </div>
    </AdminCard>
  );
}

function Section({
  id,
  titre,
  vide,
  children,
}: {
  id: string;
  titre: string;
  vide?: string | undefined;
  children: ReactNode;
}) {
  return (
    <section aria-labelledby={id} className="mt-6">
      <h2 id={id} className="mb-3 text-sm font-semibold tracking-wide uppercase">
        {titre}
      </h2>
      {vide ? <p>{vide}</p> : <ul className="space-y-3">{children}</ul>}
    </section>
  );
}

/** La file elle-même (présentation pure). `base` = `/{locale}/{adminPrefix}/collaborateurs`. */
export function FileAppels({ file, base }: { file: Donnees; base: string }) {
  if (file.aAppeler.length === 0 && file.chezApporteur.length === 0) return <p>{TEXTE_VIDE}</p>;
  return (
    <>
      {file.tronquee ? <p className="font-medium">{MESSAGE_TRONQUEE}</p> : null}
      <Section
        id="section-a-appeler"
        titre="À appeler maintenant"
        vide={file.aAppeler.length === 0 ? TEXTE_VIDE : undefined}
      >
        {file.aAppeler.map((c) => (
          <li key={c.id}>
            <CarteAAppeler c={c} base={base} />
          </li>
        ))}
      </Section>
      {file.chezApporteur.length > 0 ? (
        <Section id="section-chez-apporteur" titre="Chez un apporteur">
          {file.chezApporteur.map((c) => (
            <li key={c.id}>
              <CarteChezApporteur c={c} base={base} />
            </li>
          ))}
        </Section>
      ) : null}
    </>
  );
}

/** Erreur de lecture : jamais confondue avec une liste vide. « Réessayer » recharge la page (aucun JavaScript). */
export function ErreurAppels({ base }: { base: string }) {
  return (
    <div role="alert">
      <p>{TEXTE_ERREUR}</p>
      <p className="mt-2">
        <AdminButton href={`${base}/demandes`} variant="secondary">
          Réessayer
        </AdminButton>
      </p>
    </div>
  );
}

/** L'écran entier, choisi par `page.tsx` quand l'interrupteur est allumé. `base` = `/{locale}/{adminPrefix}/collaborateurs`. */
export async function EcranAppels({ base, lienSuivi }: { base: string; lienSuivi?: ReactNode }) {
  let file: Donnees | null = null;
  try {
    file = await lireFileAppels(new Date());
  } catch {
    file = null;
  }
  return (
    <AdminPageShell width="wide">
      <AdminPageHeader
        title="Demandes reçues"
        description="Les clients que nous devons appeler, les plus urgents en haut."
      />
      <p className="mb-4">
        <Link className="inline-flex min-h-11 items-center underline" href={base}>
          ← Retour aux collaborateurs
        </Link>
      </p>
      {lienSuivi}
      {file === null ? <ErreurAppels base={base} /> : <FileAppels file={file} base={base} />}
    </AdminPageShell>
  );
}
