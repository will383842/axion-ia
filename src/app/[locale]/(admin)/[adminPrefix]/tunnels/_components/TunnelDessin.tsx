// Nouveau dessin (lot 6-H3) du tunnel apporteurs : la période, deux chiffres, les marches en
// barres ; les tableaux complets et la saisie des dépenses restent dans un repli (`VueApporteurs`).

import Link from "next/link";

import { AdminPageHeader } from "@/components/admin/ui/AdminPageHeader";
import { Bandeau } from "@/components/admin/ui/console/Bandeau";
import { Repli } from "@/components/admin/ui/console/Repli";
import {
  CalendarClock,
  CircleCheck,
  Eye,
  FileCheck2,
  Handshake,
  Mail,
  MousePointerClick,
  PenLine,
  Phone,
  Play,
  TriangleAlert,
  UserCheck,
  Video,
  type LucideIcon,
} from "lucide-react";
import { coutParMarche, partDepuisPrecedente } from "@/features/admin-tunnels/apporteurs-entonnoir";
import { PERIODES, type TableauApporteurs } from "@/features/admin-tunnels/apporteurs";
import { VueApporteurs } from "./VueApporteurs";

const ICONES: Readonly<Record<string, LucideIcon>> = {
  visites: Eye,
  film: Play,
  clic: MousePointerClick,
  etape1: Mail,
  etape2: Phone,
  merci: CircleCheck,
  reserve: CalendarClock,
  tenu: Video,
  retenu: UserCheck,
  dossier: FileCheck2,
  contrat: PenLine,
  presente: Handshake,
};

/** La couleur suit la maquette : les visites en clair, le contrat signé en vert. */
const FONDS: Readonly<Record<string, string>> = {
  visites: "var(--cd-brique-clair)",
  contrat: "var(--cd-vert)",
};

const euros = (centimes: number): string =>
  new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" }).format(centimes / 100);

export function TunnelDessin({
  t,
  adminPrefix,
  peutEcrire,
  message,
  erreur,
  aujourdhui,
}: {
  t: TableauApporteurs;
  adminPrefix: string;
  peutEcrire: boolean;
  message?: string | undefined;
  erreur?: string | undefined;
  aujourdhui: string;
}): React.ReactElement {
  const base = `/fr/${adminPrefix}/tunnels/apporteurs`;
  const { marches, depenseTotale } = t.entonnoir;
  const max = Math.max(1, ...marches.map((m) => m.total ?? 0));
  const contrats = marches.find((m) => m.cle === "contrat")?.total ?? null;
  const parContrat = coutParMarche(depenseTotale, contrats);
  return (
    <div className="grid gap-4">
      <AdminPageHeader title="Tunnel apporteurs" />
      <nav aria-label="Période" className="carte flex flex-wrap gap-1 justify-self-start p-1">
        {PERIODES.map((p) => (
          <Link
            key={p.cle}
            href={`${base}?periode=${p.cle}`}
            aria-current={p.cle === t.periode ? "page" : undefined}
            className={`flex min-h-[44px] items-center rounded-[var(--radius-admin-md)] px-4 font-semibold ${
              p.cle === t.periode ? "bg-[color:var(--cd-mocha)] text-white" : ""
            }`}
          >
            {p.libelle}
          </Link>
        ))}
      </nav>
      {message ? <Bandeau ton="ok" icone={CircleCheck} titre={message} annonce="status" /> : null}
      {erreur ? (
        <Bandeau ton="alerte" icone={TriangleAlert} titre={erreur} annonce="alert" />
      ) : null}
      {t.tronquee ? (
        <Bandeau icone={TriangleAlert} titre="Lecture plafonnée : réduisez la période." />
      ) : null}
      <section aria-label="Entonnoir" className="carte p-4 sm:p-5">
        <div className="mb-4 flex flex-wrap gap-x-8 gap-y-2">
          <p>
            <span className="block text-[16px] font-semibold">Dépensé</span>
            <span className="grand block text-[34px]">
              {depenseTotale > 0 ? euros(depenseTotale) : "—"}
            </span>
          </p>
          <p>
            <span className="block text-[16px] font-semibold">Par contrat signé</span>
            <span className="grand block text-[34px] text-[color:var(--cd-brique)]">
              {parContrat === null ? "—" : euros(parContrat)}
            </span>
          </p>
        </div>
        <ol className="grid gap-2">
          {marches.map((m, i) => {
            const part = i > 0 ? partDepuisPrecedente(m.total, marches[i - 1]!.total) : null;
            const cout = coutParMarche(depenseTotale, m.total);
            const Icone = ICONES[m.cle] ?? CircleCheck;
            return (
              <li key={m.cle} className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <Icone
                  size={20}
                  aria-hidden="true"
                  className="shrink-0 text-[color:var(--cd-brique-fonce)] max-sm:hidden"
                />
                <span className="basis-[230px] text-[16px] font-semibold max-sm:basis-full">
                  {m.libelle}
                  <span className="block text-[14px] font-normal text-[color:var(--cd-doux)]">
                    {m.unite}
                  </span>
                </span>
                <span className="flex flex-1 items-center gap-2 max-sm:basis-[60%]">
                  <span
                    aria-hidden="true"
                    className="h-8 rounded-[var(--radius-admin-md)]"
                    style={{
                      width: `${(80 * (m.total ?? 0)) / max}%`,
                      minWidth: m.total ? 6 : 0,
                      background: FONDS[m.cle] ?? "var(--cd-brique)",
                    }}
                  />
                  <span className="font-bold whitespace-nowrap">
                    {m.total === null ? "non mesuré" : m.total.toLocaleString("fr-FR")}
                  </span>
                </span>
                <span
                  className={`ml-auto w-[70px] text-right font-semibold ${part === null ? "max-sm:hidden" : ""}`}
                >
                  {part === null ? "" : `${part} %`}
                </span>
                <span className="w-[90px] text-right text-[color:var(--cd-doux)] max-sm:ml-auto">
                  {cout === null ? "—" : euros(cout)}
                </span>
              </li>
            );
          })}
        </ol>
        <p className="doux mt-3">
          % : part de l’étape d’avant. € : coût par unité. Les marches en sessions et en personnes
          ne se comparent pas d’un bloc à l’autre.
        </p>
      </section>
      <Repli titre="Détails et dépenses saisies" ouvert={Boolean(message || erreur)}>
        <VueApporteurs
          t={{ ...t, tronquee: false }}
          adminPrefix={adminPrefix}
          peutEcrire={peutEcrire}
          aujourdhui={aujourdhui}
          sansEntete
        />
      </Repli>
    </div>
  );
}
