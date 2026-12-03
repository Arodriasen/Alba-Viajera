import { coincide, fragmento, normalizar } from './buscar';

describe('buscar', () => {
  it('sin mayúsculas ni acentos y con todas las palabras', () => {
    expect(normalizar('  Atracción   ÑANDÚ ')).toBe('atraccion nandu');
    expect(coincide('yoshi', ['Mario Kart', "Yoshi's Adventure"])).toBe(true);
    expect(coincide('museo ghibli', ['Museo Ghibli (Mitaka)'])).toBe(true);
    expect(coincide('ghibli tokio', ['Museo Ghibli', 'Mitaka'])).toBe(false);
    expect(coincide('nikko onsen', ['Ryokan Nikko', 'Onsen familiar privado'])).toBe(true);
    expect(coincide('kyoto', ['Kioto'])).toBe(false);
    expect(coincide('   ', ['algo'])).toBe(false);
  });

  it('enseña el trozo donde aparece', () => {
    const f = fragmento('onsen', [undefined, 'Cena incluida (~19:00). Reservar/reconfirmar el onsen familiar privado.'])!;
    expect(f.startsWith('…')).toBe(true);
    expect(f).toContain('el onsen familiar privado.');
    expect(fragmento('nada', ['otra cosa'])).toBeUndefined();
  });
});
