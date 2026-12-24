/**
 * Players pick a nickname from this list instead of typing one, so children can
 * never show their real name (or anything rude) to strangers online.
 */
export const NICKNAMES = [
  'Ahtapot', 'Astronot', 'Baykuş', 'Bıdık', 'Boncuk', 'Bulut', 'Çıtır', 'Çilek', 'Dinozor', 'Domates',
  'Fındık', 'Fıstık', 'Gezegen', 'Gümbürtü', 'Karpuz', 'Kıvılcım', 'Kirpi', 'Korsan', 'Köfte', 'Kurabiye',
  'Lokum', 'Makarna', 'Mırmır', 'Pamuk', 'Patpat', 'Penguen', 'Pırpır', 'Pofuduk', 'Roket', 'Simit',
  'Şıpşıp', 'Şimşek', 'Tombik', 'Tosbağa', 'Turşu', 'Uçurtma', 'Vızvız', 'Yumak', 'Zıpzıp', 'Zürafa',
] as const;

export function isNickname(name: unknown): name is string {
  return typeof name === 'string' && (NICKNAMES as readonly string[]).includes(name);
}

/** A nickname different from `not`. */
export function randomNickname(not?: string, rand: () => number = Math.random): string {
  const choices = NICKNAMES.filter((n) => n !== not);
  return choices[Math.floor(rand() * choices.length)];
}
