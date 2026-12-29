/**
 * La fiche d'un challenge au nouveau dessin (lot 6-H10). Composant SERVEUR : la page garde les
 * droits et construit les formulaires (les mêmes qu'à l'écran actuel) ; ceci les range.
 */
import Link from "next/link";
import { FileText, Gift, Mail, Printer, Trophy } from "lucide-react";

import { BoutonTiroir } from "@/components/admin/apporteurs/releves/dessin/BoutonTiroir";
import { AdminBadge, AdminPageHeader } from "@/components/admin/ui";
import { Bandeau, Carte, Repli } from "@/components/admin/ui/console";

import { FriseDates } from "./FriseDates";
import { MOTS_MOMENT, type Moment } from "./mots";
import { Paliers, type NiveauDessin } from "./Paliers";

export interface Panneau {
  libelle: string;
  titre: string;
  classe?: string;
  contenu: React.ReactNode;
}

export function FicheDessin({
  retourHref,
  titre,
  description,
  moment,
  messageOk,
  messageErreur,
  etat,
  niveaux,
  dates,
  pdfHref,
  reglementHref,
  pageA4Href,
  emails,
  primes,
  lienPrimes,
  panneaux,
  replis,
  motifRefus,
}: {
  retourHref: string;
  titre: string;
  description: string;
  moment: Moment;
  messageOk: string | null | undefined;
  messageErreur: string | null | undefined;
  /** La phrase d'état de l'écran actuel (absente réglage des niveaux éteint). */
  etat: string | null;
  niveaux: readonly NiveauDessin[];
  dates: React.ComponentProps<typeof FriseDates>;
  /** Absents quand l'affiche est tue. */
  pdfHref: string | null;
  reglementHref: string;
  pageA4Href: string | null;
  /** Annonces envoyées ; `null` : pas de chiffre à montrer. */
  emails: number | null;
  /** Primes à valider ; `undefined` : ce rôle ne les voit pas, `null` : panne. */
  primes: number | null | undefined;
  lienPrimes: string | null;
  panneaux: readonly Panneau[];
  replis: ReadonlyArray<{ titre: string; ouvert?: boolean; contenu: React.ReactNode }>;
  motifRefus: string | null;
}): React.ReactElement {
  const m = MOTS_MOMENT[moment];
  const icone = (href: string, nom: string, Icone: typeof FileText, neuf: boolean) => (
    <a
      href={href}
      aria-label={nom}
      title={nom}
      {...(neuf ? { target: "_blank", rel: "noopener" } : {})}
      className="inline-flex h-[46px] w-[46px] items-center justify-center rounded-[var(--radius-admin-md)] border border-[color:var(--cd-controle)] bg-white hover:bg-[color:var(--cd-sable)]"
    >
      <Icone size={20} aria-hidden="true" />
    </a>
  );
  return (
    <div className="flex flex-col gap-5 pt-3">
      <Link href={retourHref} className="inline-flex min-h-[44px] items-center underline">
        ← Challenges
      </Link>
      <AdminPageHeader
        title={titre}
        titreSurPlusieursLignes
        description={description}
        meta={
          <AdminBadge tone={m.ton} plein>
            {m.mot}
          </AdminBadge>
        }
        actions={
          <>
            {pdfHref ? icone(pdfHref, "Ouvrir le PDF de l'affiche", Printer, true) : null}
            {icone(reglementHref, "Lire le règlement", FileText, false)}
            {pageA4Href ? icone(pageA4Href, "Version page web (A4)", Gift, true) : null}
          </>
        }
      />
      {messageOk ? <Bandeau ton="ok" icone={Trophy} annonce="status" titre={messageOk} /> : null}
      {messageErreur ? (
        <Bandeau ton="alerte" icone={Trophy} annonce="alert" titre={messageErreur} />
      ) : null}
      <Carte aria-label="Niveaux du challenge">
        <h2 className="mb-4 flex items-center gap-2">
          <Trophy size={22} aria-hidden="true" className="text-[color:var(--cd-brique-fonce)]" />
          Journées IA payées, primes HT
        </h2>
        <Paliers niveaux={niveaux} grand />
        {etat ? (
          <p data-testid="etat-challenge" className="doux mt-4 break-words">
            {etat}
          </p>
        ) : null}
      </Carte>
      <div className="grid gap-4 lg:grid-cols-[2fr_1fr]">
        <FriseDates {...dates} />
        {emails !== null || primes !== undefined ? (
          <Carte aria-label="En chiffres" className="flex justify-around gap-4 text-center">
            {emails !== null ? <Chiffre icone={Mail} n={emails} mot="E-mails" /> : null}
            {primes !== undefined ? (
              <Chiffre icone={Gift} n={primes ?? "?"} mot="Primes à valider" />
            ) : null}
          </Carte>
        ) : null}
      </div>
      {lienPrimes || panneaux.length > 0 ? (
        <div className="flex flex-wrap gap-3">
          {lienPrimes ? (
            <Link href={lienPrimes} className="admin-button min-h-[46px]">
              {primes === null
                ? "Primes (nombre indisponible)"
                : primes
                  ? `Primes à valider (${primes})`
                  : "Primes"}
            </Link>
          ) : null}
          {panneaux.map((p) => (
            <BoutonTiroir
              key={p.libelle}
              libelle={p.libelle}
              titre={p.titre}
              classe={`${p.classe ?? "admin-button-secondary"} min-h-[46px]`}
            >
              {p.contenu}
            </BoutonTiroir>
          ))}
        </div>
      ) : null}
      {motifRefus ? <p>{motifRefus}</p> : null}
      {replis.map((r) => (
        <Repli key={r.titre} titre={r.titre} {...(r.ouvert ? { ouvert: true } : {})}>
          {r.contenu}
        </Repli>
      ))}
    </div>
  );
}

function Chiffre({
  icone: Icone,
  n,
  mot,
}: {
  icone: typeof Mail;
  n: number | string;
  mot: string;
}): React.ReactElement {
  return (
    <p className="flex flex-col items-center gap-1">
      <Icone size={24} aria-hidden="true" className="text-[color:var(--cd-brique-fonce)]" />
      <span className="grand text-[34px]">{n}</span>
      <span className="text-[15px] font-semibold">{mot}</span>
    </p>
  );
}
