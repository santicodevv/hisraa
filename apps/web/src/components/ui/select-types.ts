export interface SelectOption<Value extends string = string> {
  value: Value;
  label: string;
  /** Se muestra pero no puede elegirse (p. ej. una sección sin cupos). */
  disabled?: boolean;
}

const normalizeSearch = (value: string) =>
  value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLocaleLowerCase("es")
    .trim();

export function filterSelectOptions<Value extends string>(
  options: readonly SelectOption<Value>[],
  query: string,
) {
  const terms = normalizeSearch(query).split(/\s+/).filter(Boolean);
  if (!terms.length) return options;
  return options.filter((option) => {
    const label = normalizeSearch(option.label);
    return terms.every((term) => label.includes(term));
  });
}
