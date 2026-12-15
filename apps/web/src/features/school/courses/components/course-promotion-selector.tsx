import { PROMOTION_OPTION_LABELS, type PromotionOption } from "../schemas/course-promotion-schemas";
import styles from "./courses.module.css";

/** Selector segmentado con indicador deslizante; el segmento elegido toma el color del resultado. */
export function CoursePromotionSelector({
  name,
  label,
  options,
  value,
  disabled,
  onChange,
}: {
  name: string;
  label: string;
  options: ReadonlyArray<{ value: PromotionOption }>;
  value: PromotionOption | null;
  disabled: boolean;
  onChange: (value: PromotionOption) => void;
}) {
  const index = options.findIndex((option) => option.value === value);
  return (
    <fieldset
      className={styles.pSeg}
      disabled={disabled}
      data-tone={value ?? "none"}
      data-empty={index < 0}
      style={
        { "--seg-count": options.length, "--seg-index": Math.max(index, 0) } as React.CSSProperties
      }
    >
      <legend className="sr-only">{label}</legend>
      <span className={styles.pSegIndicator} aria-hidden="true" />
      {options.map((option) => {
        const text = PROMOTION_OPTION_LABELS[option.value];
        return (
          <label
            key={option.value}
            className={styles.pSegItem}
            data-selected={option.value === value}
          >
            <input
              type="radio"
              name={name}
              value={option.value}
              checked={option.value === value}
              onChange={() => onChange(option.value)}
              className="sr-only"
            />
            <span className={styles.pLongLabel}>{text.long}</span>
            <span className={styles.pShortLabel}>{text.short}</span>
          </label>
        );
      })}
    </fieldset>
  );
}
