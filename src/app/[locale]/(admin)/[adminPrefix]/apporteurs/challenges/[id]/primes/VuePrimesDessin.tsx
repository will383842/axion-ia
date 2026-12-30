// Les primes d'un challenge au nouveau dessin (lot 6-H11) : mise en page seule. Les montants, les
// états et les formulaires sont ceux de la page, inchangés.

import { ShieldCheck } from "lucide-react";

import { Avatar } from "@/components/admin/ui/console/Avatar";
import { Carte } from "@/components/admin/ui/console/Carte";
import { Repli } from "@/components/admin/ui/console/Repli";
import { montantEnLettres } from "@/features/apporteurs-reseau/challenge-regles";

export interface CartePrime {
  id: string;
  nom: string;
  precision?: string | null;
  aValider: boolean;
  /** Part à valider de la prime elle-même ; `null` : montant inconnu. */
  aValiderCents: number | null;
  montantCents: number | null;
  /** Complément qui attend une décision, en plus de la prime. */
  complementCents: number | null;
  corrige: boolean;
  nbJournees: number;
  atteintLe: string;
  niveau: number | null;
  etat: React.ReactNode;
  enLot: React.ReactNode;
  gestes: React.ReactNode;
  /** Ce qui partirait aujourd'hui, quand c'est moins que le montant affiché. */
  verifiable?: string | null;
  ouvert: boolean;
}

function UneCarte({ c }: { c: CartePrime }) {
  return (
    <li id={`prime-${c.id}`} className="scroll-mt-32">
      <Carte
        comme="article"
        {...(c.aValider ? { lisere: "ambre" as const } : {})}
        aria-label={`Prime de ${c.nom}`}
        className="flex h-full flex-col gap-3"
      >
        <div className="flex items-center gap-3">
          <Avatar nom={c.nom} taille={48} />
          <h3 className="flex-1 text-[18px] leading-tight font-bold [overflow-wrap:anywhere]">
            {c.nom}
            {c.precision ? (
              <span className="doux block text-[16px] font-normal">{c.precision}</span>
            ) : null}
          </h3>
        </div>
        <div className="flex flex-wrap items-end justify-between gap-2">
          <p className="grand text-[34px]">
            {c.montantCents === null ? (
              <span className="text-[18px] tracking-normal">Montant inconnu</span>
            ) : (
              <>
                {montantEnLettres(c.montantCents)} <span className="text-[18px]">HT</span>
              </>
            )}
          </p>
          <p className="text-[16px] font-semibold">{c.nbJournees} Journée(s) retenue(s)</p>
        </div>
        <p className="doux">
          {c.niveau === null ? "" : `Niveau ${c.niveau}. `}Seuil atteint le {c.atteintLe}
          {c.corrige ? ". Montant corrigé à la main" : ""}.
        </p>
        {c.verifiable ? <p className="font-semibold">{c.verifiable}</p> : null}
        {c.complementCents === null ? null : (
          <p className="font-semibold">
            Complément à valider : {montantEnLettres(c.complementCents)} HT
          </p>
        )}
        <div>{c.etat}</div>
        {c.enLot ? <div className="flex min-h-[44px] items-center">{c.enLot}</div> : null}
        {c.gestes ? (
          <div className="mt-auto">
            <Repli icone={ShieldCheck} titre="Décider ou corriger" ouvert={c.ouvert}>
              <div className="relative [&_summary]:min-h-[44px] [&_summary]:content-center">
                {c.gestes}
              </div>
            </Repli>
          </div>
        ) : null}
      </Carte>
    </li>
  );
}

function Liste({ titre, cartes }: { titre: string; cartes: ReadonlyArray<CartePrime> }) {
  if (cartes.length === 0) return null;
  return (
    <section aria-label={titre} className="flex flex-col gap-3">
      <h2>
        {titre} ({cartes.length})
      </h2>
      <ul className="grid gap-4 lg:grid-cols-2">
        {cartes.map((c) => (
          <UneCarte key={c.id} c={c} />
        ))}
      </ul>
    </section>
  );
}

export function VuePrimesDessin({
  enTete,
  enBas,
  cartes,
}: {
  enTete: React.ReactNode;
  enBas: React.ReactNode;
  cartes: ReadonlyArray<CartePrime>;
}) {
  const aValider = cartes.filter((c) => c.aValider);
  // Un montant inconnu : pas de total, plutôt qu'un total faux.
  const connus = aValider.every((c) => c.aValiderCents !== null);
  const total = aValider.reduce((s, c) => s + (c.aValiderCents ?? 0), 0);
  return (
    <div className="flex flex-col gap-[var(--space-admin-5)] [&>a]:inline-flex [&>a]:min-h-[44px] [&>a]:items-center [&>a]:self-start">
      {enTete}
      {connus && total > 0 ? (
        <Carte aria-label="Total">
          <p className="text-[16px] font-semibold">Primes à valider, HT (hors compléments)</p>
          <p className="grand text-[42px] text-[color:var(--cd-brique)]">
            {montantEnLettres(total)}
          </p>
        </Carte>
      ) : null}
      {cartes.length === 0 ? <p>Aucune prime pour ce challenge.</p> : null}
      <Liste titre="À valider" cartes={aValider} />
      <Liste titre="Autres primes" cartes={cartes.filter((c) => !c.aValider)} />
      {enBas}
    </div>
  );
}
