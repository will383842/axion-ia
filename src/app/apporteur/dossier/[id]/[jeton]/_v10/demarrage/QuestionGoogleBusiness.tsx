import { TEXTES_DEMARRAGE as T } from "../textes-v10/demarrage";

/**
 * La question qui précède Google Business : « Non » = « Pas pour moi » (retire l'étape du total) ;
 * « Oui » ouvre le pas à pas. Deux boutons de formulaire (aucun JavaScript) liés à la Server Action
 * `repondreGoogleBusiness(apporteurId, jeton)`. Sans `action` (vue administrateur) : la question seule.
 */
export function QuestionGoogleBusiness({
  action,
  note,
}: {
  action: ((formData: FormData) => Promise<void>) | null;
  note: string;
}) {
  return (
    <div className="bg-sand rounded-2xl p-4" data-question-google="">
      <h3 className="text-fg text-[20px] leading-snug font-bold">{T.googleQuestion}</h3>
      <p className="text-fg-soft mt-2 text-[18px] leading-relaxed">{note}</p>
      {action ? (
        <form action={action} className="mt-3 flex flex-wrap gap-3">
          <button
            type="submit"
            name="reponse"
            value="oui"
            className="bg-terracotta focus-visible:outline-terracotta min-h-[56px] min-w-[120px] cursor-pointer rounded-xl px-6 text-[18px] font-bold text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-solid"
          >
            {T.googleOui}
          </button>
          <button
            type="submit"
            name="reponse"
            value="non"
            className="border-terracotta text-terracotta-deep focus-visible:outline-terracotta min-h-[56px] min-w-[120px] cursor-pointer rounded-xl border-2 px-6 text-[18px] font-bold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-solid"
          >
            {T.googleNon}
          </button>
        </form>
      ) : null}
    </div>
  );
}
