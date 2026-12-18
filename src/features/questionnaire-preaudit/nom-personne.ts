/** Le même nom, sans casse, accents ni espaces superflus. PUR. (Sorti de `completer-fiche.ts` : V8.) */
export function memeNom(a: string, b: string): boolean {
  const n = (x: string) =>
    x.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
  return n(a) !== "" && n(a) === n(b);
}
