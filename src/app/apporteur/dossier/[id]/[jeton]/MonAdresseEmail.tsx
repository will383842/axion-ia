// « Mon adresse e-mail » : composant SERVEUR (aucun JavaScript envoyé). Deux formulaires natifs qui appellent des
// Server Actions ; le résultat revient par `?email=<code>#email` (code fermé, jamais l'adresse).
// Console : lecture seule, sans bouton. L'interrupteur éteint est géré en amont (la vue est alors `null`).
import { LienInerte } from "./_vues/LienInerte";
import { demanderChangementEmailAction, annulerChangementEmailAction } from "./actions-email";
import type { VueEmail } from "./changement-email-lecture";
import { TEXTES_EMAIL as T, texteDuCode } from "./textes-email";

const champ =
  "border-border-strong bg-paper focus:border-terracotta mt-1 block min-h-[52px] w-full rounded-xl border px-3.5 text-[17px]";
const bouton =
  "bg-terracotta hover:bg-terracotta-deep inline-flex min-h-[56px] w-full items-center justify-center rounded-2xl px-6 text-[18px] font-bold text-white";

export function MonAdresseEmail({
  id,
  jeton,
  vue,
  code,
  console: estConsole = false,
}: {
  id: string;
  jeton: string | null;
  vue: VueEmail;
  /** La valeur de `?email=` (non fiable : seul un code connu affiche un texte). */
  code?: string;
  console?: boolean;
}) {
  const message = texteDuCode(code);
  return (
    <section id="email" aria-labelledby="email-titre" className="mt-8 scroll-mt-20">
      <h2 id="email-titre" className="font-display text-[24px]">
        {vue.enAttente ? T.attenteTitre : T.titre}
      </h2>
      <p className="mt-2 text-[17px]">{T.actuelle(vue.adresseMasquee)}</p>
      {message ? (
        <p role="status" className="mt-3 text-[17px] font-semibold">
          {message}
        </p>
      ) : null}
      {estConsole || jeton === null ? (
        <>
          {/* Console : une demande en attente reste visible (texte seul, aucun bouton). */}
          {vue.enAttente ? (
            <p className="mt-3 text-[17px]">
              {T.attenteLigne(vue.enAttente.nouveauMasque, vue.enAttente.jusqua)}
            </p>
          ) : null}
          <p className="mt-3 text-[17px] font-bold">
            <LienInerte texte={T.consoleEtat} />
          </p>
        </>
      ) : vue.enAttente ? (
        <>
          <p className="mt-3 text-[17px]">
            {T.attenteLigne(vue.enAttente.nouveauMasque, vue.enAttente.jusqua)}
          </p>
          <form action={annulerChangementEmailAction} className="mt-4">
            <input type="hidden" name="id" value={id} />
            <input type="hidden" name="jeton" value={jeton} />
            <input type="hidden" name="demandeId" value={vue.enAttente.demandeId} />
            <button type="submit" className={bouton}>
              {T.annuler}
            </button>
          </form>
        </>
      ) : (
        <form action={demanderChangementEmailAction} className="mt-4">
          <input type="hidden" name="id" value={id} />
          <input type="hidden" name="jeton" value={jeton} />
          <label className="block text-[17px] font-semibold">
            {T.champ}
            <input
              type="email"
              name="email"
              autoComplete="email"
              required
              maxLength={254}
              className={champ}
            />
          </label>
          <button type="submit" className={`${bouton} mt-4`}>
            {T.changer}
          </button>
        </form>
      )}
    </section>
  );
}
