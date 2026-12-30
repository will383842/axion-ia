// DS-18 : la feuille photo porte les DEUX champs de fichier : « Choisir » (photo) et « Prendre une photo » (photo_prise).
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("../actions-photo", () => ({ changerPhotoAction: async () => undefined }));

import { TEXTES_PHOTO_V10 as T } from "../../textes-v10/photo";
import { FeuillePhoto } from "../FeuillePhoto";

describe("feuille photo", () => {
  const html = renderToStaticMarkup(<FeuillePhoto id="i" jeton="j" aPhoto={false} />);
  it("champ « photo » (galerie) et champ « photo_prise » (appareil avant)", () => {
    expect(html).toContain('name="photo"');
    const prise = html.match(/<input[^>]*name="photo_prise"[^>]*>/)?.[0] ?? "";
    expect(prise).toContain('type="file"');
    expect(prise).toContain('capture="user"');
    expect(html).toContain(T.prendre);
  });
  it("l'examen par une IA est dit avant le premier champ de fichier", () => {
    expect(T.examen).toMatch(/intelligence artificielle/);
    expect(T.examen).toMatch(/personne/);
    const phrase = html.indexOf(T.examen.slice(0, 40));
    expect(phrase).toBeGreaterThan(-1);
    expect(phrase).toBeLessThan(html.indexOf('type="file"'));
  });
});
