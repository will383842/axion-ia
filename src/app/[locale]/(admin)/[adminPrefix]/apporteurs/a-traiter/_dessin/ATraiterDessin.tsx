/**
 * « À traiter » au nouveau dessin (lot 6-H2). Composant SERVEUR, zéro JavaScript. Mêmes lignes et
 * mêmes liens que `ListeATraiter` (`lignesATraiter`) : d'abord ce qui est en retard, puis le reste,
 * puis ce qui n'attend rien. Aucun nom ni montant : le code n'en lit pas ici.
 */
import Link from "next/link";
import {
  CalendarCheck2,
  CalendarX2,
  Check,
  ChevronRight,
  Coins,
  FileCheck2,
  FileText,
  Globe,
  HelpCircle,
  Image as ImageIcon,
  Inbox,
  Landmark,
  MessageCircle,
  PenLine,
  Phone,
  Receipt,
  Snowflake,
  TriangleAlert,
  Trophy,
  Users,
  type LucideIcon,
} from "lucide-react";

import {
  anciennete,
  joursDepuis,
  lignesATraiter,
  JOURS_AVANT_RETARD,
  type LigneATraiter,
} from "@/components/admin/apporteurs/v10/ListeATraiter";
import { AdminButton, AdminPageHeader } from "@/components/admin/ui";
import { Anciennete, Bandeau, Carte, EtatVide, Repli } from "@/components/admin/ui/console";
import type { AjoutATraiter } from "@/server/admin/apporteurs-complement-a-traiter";
import type {
  CleFileATraiter,
  CompteursATraiter,
} from "@/server/admin/apporteurs-compteurs-a-traiter";

const ICONES: Readonly<Record<string, LucideIcon>> = {
  "a-qualifier": Coins,
  "a-verser": Coins,
  "demandes-non-rappelees": Phone,
  "pages-web-a-valider": Globe,
  "photos-a-valider": ImageIcon,
  "dossiers-a-contresigner": PenLine,
  "pieces-a-juger": FileCheck2,
  "presentations-a-repondre": Users,
  "annulations-a-qualifier": CalendarX2,
  "changements-de-compte": Landmark,
  "messages-sans-reponse": MessageCircle,
  contestations: MessageCircle,
  "rendez-vous-proposes": CalendarCheck2,
  "primes-a-valider": Trophy,
  "candidats-a-appeler": Phone,
  "virements-geles": Snowflake,
  "factures-a-controler": Receipt,
  "releves-prepares": FileText,
};

/** Le nombre de cases de la pièce `Anciennete`. */
const CASES = 7;

/** En retard : la même règle que l'écran actuel (`anciennete`). */
function enRetard(l: LigneATraiter, maintenant: Date): boolean {
  if (!l.nombre) return false;
  if (l.enRetard !== undefined) return l.enRetard;
  if (!l.plusAncien) return false;
  return joursDepuis(l.plusAncien, maintenant) > (l.delaiJours ?? JOURS_AVANT_RETARD);
}

/**
 * L'ancienneté : les sept cases quand elles disent vrai, sinon la phrase de l'écran actuel (échéance
 * lue ailleurs, ou délai plus long que les sept cases).
 */
function Depuis({ l, maintenant }: { l: LigneATraiter; maintenant: Date }) {
  if (!l.nombre || !l.plusAncien) {
    return null;
  }
  if (l.enRetard !== undefined || (l.delaiJours ?? JOURS_AVANT_RETARD) >= CASES) {
    return (
      <span className="block text-[15px] font-bold">
        {anciennete(l.plusAncien, maintenant, l.delaiJours, l.enRetard)}
      </span>
    );
  }
  return (
    <Anciennete
      jours={joursDepuis(l.plusAncien, maintenant)}
      delai={l.delaiJours ?? JOURS_AVANT_RETARD}
    />
  );
}

const nombreLu = (l: LigneATraiter): string =>
  l.nombre === null ? "indisponible" : `${l.nombre}${l.ouPlus ? " ou plus" : ""} à traiter`;

const nombreEcrit = (l: LigneATraiter): string =>
  l.nombre === null ? "—" : `${l.nombre}${l.ouPlus ? " ou plus" : ""}`;

const pluriel = (n: number, mot: string): string => `${mot}${n > 1 ? "s" : ""}`;

function CarteEnRetard({
  l,
  maintenant,
  premiere,
  actif,
}: {
  l: LigneATraiter;
  maintenant: Date;
  premiere: boolean;
  actif: boolean;
}) {
  const Icone = ICONES[l.cle] ?? Inbox;
  return (
    <li
      data-ligne={l.cle}
      aria-current={actif ? "true" : undefined}
      className="flex [&[aria-current]>*]:outline-3 [&[aria-current]>*]:outline-[color:var(--cd-brique)]"
    >
      <Carte comme="div" lisere="brique" className="flex w-full flex-col gap-4">
        <div className="flex items-start justify-between gap-3">
          <p className="flex min-w-0 flex-col items-start gap-1">
            <span
              className="grand text-[48px] text-[color:var(--cd-brique)] sm:text-[56px]"
              aria-label={nombreLu(l)}
            >
              {nombreEcrit(l)}
            </span>
            <span className="text-[18px] leading-tight font-bold">{l.libelle}</span>
          </p>
          <span
            aria-hidden="true"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[var(--radius-admin-md)] bg-[color:var(--cd-brique-doux)] text-[color:var(--cd-brique-fonce)]"
          >
            <Icone size={22} />
          </span>
        </div>
        <div className="mt-auto">
          <Depuis l={l} maintenant={maintenant} />
        </div>
        {l.href ? (
          <AdminButton
            href={l.href}
            block
            size="lg"
            variant={premiere ? "primary" : "secondary"}
            aria-label={`Ouvrir : ${l.libelle}`}
          >
            Ouvrir
          </AdminButton>
        ) : null}
      </Carte>
    </li>
  );
}

function Tuile({ l, maintenant, actif }: { l: LigneATraiter; maintenant: Date; actif: boolean }) {
  const Icone = ICONES[l.cle] ?? Inbox;
  const corps = (
    <>
      <span className="flex items-center gap-3">
        <span
          aria-hidden="true"
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[var(--radius-admin-md)] bg-[color:var(--cd-ambre-doux)]"
        >
          <Icone size={22} />
        </span>
        <span className="grand text-[34px]">{nombreEcrit(l)}</span>
        {l.href ? (
          <ChevronRight
            size={20}
            aria-hidden="true"
            className="ml-auto shrink-0 text-[color:var(--cd-controle)]"
          />
        ) : null}
      </span>
      <span className="text-[16px] leading-tight font-semibold [overflow-wrap:anywhere]">
        {l.libelle}
      </span>
      <span className="mt-auto">
        {l.nombre === null ? (
          <span className="text-[15px] font-semibold text-[color:var(--cd-brique-fonce)]">
            Nombre indisponible pour le moment.
          </span>
        ) : (
          <Depuis l={l} maintenant={maintenant} />
        )}
      </span>
    </>
  );
  const classe = "carte flex w-full flex-col gap-3 p-4 text-left";
  const cadre = actif ? " outline-3 outline-[color:var(--cd-brique)]" : "";
  return (
    <li
      data-ligne={l.cle}
      aria-current={actif ? "true" : undefined}
      className="flex max-md:last:odd:col-span-2"
    >
      {l.href ? (
        <Link
          href={l.href}
          aria-label={`Ouvrir : ${l.libelle}, ${nombreLu(l)}`}
          className={`${classe} touche${cadre}`}
        >
          {corps}
        </Link>
      ) : (
        <div className={`${classe}${cadre}`}>{corps}</div>
      )}
    </li>
  );
}

export function ATraiterDessin({
  base,
  compteurs,
  active,
  ajouts,
  ages,
  versementEnRetard,
  sansLiensReserves,
  maintenant = new Date(),
}: {
  base: string;
  compteurs: CompteursATraiter;
  active: CleFileATraiter | null;
  ajouts?: ReadonlyArray<AjoutATraiter> | undefined;
  ages?: Partial<Record<CleFileATraiter, Date | null>> | undefined;
  versementEnRetard?: boolean | undefined;
  sansLiensReserves?: boolean | undefined;
  maintenant?: Date;
}): React.ReactElement {
  const lignes = lignesATraiter({
    base,
    compteurs,
    ajouts,
    ages,
    versementEnRetard,
    sansLiensReserves,
  });
  // Le passage quotidien en erreur est un message en tête, pas une file à ouvrir.
  const passage = lignes.find((l) => l.cle === "passage-quotidien-en-erreur" && l.nombre);
  const files = lignes.filter((l) => l !== passage);
  const retard = files.filter((l) => enRetard(l, maintenant));
  const aFaire = files.filter((l) => l.nombre !== 0 && !retard.includes(l));
  const rien = files.filter((l) => l.nombre === 0);
  const aFaireConnus = aFaire.filter((l) => l.nombre !== null).length;
  const pannes = aFaire.length - aFaireConnus;
  const barre = [
    `${retard.length} ${pluriel(retard.length, "sujet")} en retard`,
    `${aFaireConnus} ${pluriel(aFaireConnus, "sujet")} à faire`,
    ...(pannes ? [`${pannes} ${pluriel(pannes, "lecture")} en panne`] : []),
  ].join(", ");

  return (
    <div className="mx-auto flex w-full max-w-[1280px] flex-col gap-4 px-[var(--space-admin-6)]">
      <AdminPageHeader
        title="À traiter"
        description="Ce qui attend un geste. « En retard » : le délai prévu pour ce geste est dépassé."
        className="!mb-0 !border-0 !pb-0"
      />
      {passage ? (
        <div data-ligne={passage.cle} aria-current={active === passage.cle ? "true" : undefined}>
          <Bandeau ton="alerte" icone={TriangleAlert} titre={passage.libelle}>
            {passage.aide}
          </Bandeau>
        </div>
      ) : null}
      {retard.length + aFaire.length > 0 ? (
        <div
          role="img"
          aria-label={barre}
          className="flex min-h-[46px] flex-wrap overflow-hidden rounded-[var(--radius-admin-md)] text-[16px] font-bold"
        >
          {retard.length ? (
            <span
              aria-hidden="true"
              className="flex items-center gap-2 bg-[color:var(--cd-brique)] px-4 py-2 text-white"
              style={{ flex: `${retard.length} 1 auto` }}
            >
              <TriangleAlert size={18} />
              {retard.length}
              <span className="font-semibold">en retard</span>
            </span>
          ) : null}
          {aFaire.length ? (
            <span
              aria-hidden="true"
              className="flex items-center gap-2 bg-[color:var(--cd-ambre)] px-4 py-2 text-[color:var(--cd-texte)]"
              style={{ flex: `${aFaire.length} 1 auto` }}
            >
              {aFaireConnus}
              <span className="font-semibold">à faire</span>
              {pannes ? <span className="font-semibold">· {pannes} en panne</span> : null}
            </span>
          ) : null}
        </div>
      ) : (
        <EtatVide icone={Check} mot="Tout est fait." />
      )}

      {retard.length ? (
        <>
          <h2 className="sr-only">En retard</h2>
          <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {retard.map((l, i) => (
              <CarteEnRetard
                key={l.cle}
                l={l}
                maintenant={maintenant}
                premiere={i === 0}
                actif={active === l.cle}
              />
            ))}
          </ul>
        </>
      ) : null}
      {aFaire.length ? (
        <>
          <h2 className="sr-only">À faire</h2>
          <ul className="grid grid-cols-2 gap-3 md:grid-cols-3 md:gap-4">
            {aFaire.map((l) => (
              <Tuile key={l.cle} l={l} maintenant={maintenant} actif={active === l.cle} />
            ))}
          </ul>
        </>
      ) : null}
      {rien.length ? (
        <ul aria-label="Rien à traiter" className="flex flex-wrap gap-2">
          {rien.map((l) => {
            const classe = `inline-flex min-h-[44px] items-center gap-2 rounded-full bg-[color:var(--cd-vert-doux)] px-3 text-[15px] font-semibold text-[color:var(--cd-vert)]${active === l.cle ? " outline-3 outline-[color:var(--cd-brique)]" : ""}`;
            const corps = (
              <>
                <Check size={16} aria-hidden="true" />
                {l.libelle}
              </>
            );
            return (
              <li
                key={l.cle}
                data-ligne={l.cle}
                aria-current={active === l.cle ? "true" : undefined}
              >
                {l.href ? (
                  <Link
                    href={l.href}
                    className={classe}
                    aria-label={`Ouvrir : ${l.libelle}, rien à traiter`}
                  >
                    {corps}
                  </Link>
                ) : (
                  <span className={classe}>{corps}</span>
                )}
              </li>
            );
          })}
        </ul>
      ) : null}
      {lignes.some((l) => l.famille === "Challenges") ? null : (
        <p className="doux m-0">Les challenges sont éteints : rien n&apos;est compté ici.</p>
      )}
      <Repli icone={HelpCircle} titre="Ce que veut dire chaque ligne">
        <dl className="m-0 text-[16px]">
          {lignes.map((l) => (
            <div
              key={l.cle}
              className="border-t border-[color:var(--cd-trait)] py-2.5 first:border-0"
            >
              <dt className="font-semibold">{l.libelle}</dt>
              <dd className="m-0 text-[color:var(--cd-doux)]">{l.aide}</dd>
            </div>
          ))}
        </dl>
      </Repli>
    </div>
  );
}
