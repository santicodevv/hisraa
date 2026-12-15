const WORDMARK_COLORS = { light: "#FFFFFF", dark: "#0F172A" };

export interface HisraaLogoProps {
  /** `light` para fondos oscuros; `dark` para fondos claros. */
  tone?: keyof typeof WORDMARK_COLORS;
  className?: string;
}

export function HisraaLogo({ tone = "dark", className }: HisraaLogoProps) {
  return (
    <svg
      className={className}
      viewBox="0 0 212 52"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      role="img"
      aria-label="Hisraa"
    >
      <path
        d="M4 14C4 8.47715 8.47715 4 14 4H16V23.5L32 16.5V14C32 8.47715 36.4772 4 42 4H44V40C44 45.5228 39.5228 50 34 50H32V29.5L16 36.5V40C16 45.5228 11.5228 50 6 50H4V14Z"
        fill="#2563EB"
      />
      <path d="M32 14C32 8.47715 36.4772 4 42 4H44V11.2L32 16.5V14Z" fill="#38BDF8" />
      <circle cx="57.5" cy="8.5" r="5.5" fill="#38BDF8" />
      <rect x="52" y="18" width="11" height="32" fill={WORDMARK_COLORS[tone]} />
      <path
        d="M84.5 50.8C75.2 50.8 69.2 46.8 67.6 41.2L76.6 37.8C77.8 40.8 80.6 42.4 84.8 42.4C88.7 42.4 91 41.1 91 39.1C91 37.2 89.2 36.3 84.4 35.4L79.6 34.5C72.2 33.1 68.5 29.4 68.5 23.8C68.5 17.3 74.5 13 83.4 13C91.5 13 96.9 16.5 98.8 21.8L90.2 25.1C89.1 22.5 86.7 21.1 83.2 21.1C79.8 21.1 77.8 22.3 77.8 24.1C77.8 25.9 79.5 26.8 84 27.6L88.8 28.5C96.7 29.9 100.4 33.4 100.4 39.2C100.4 46.2 94.1 50.8 84.5 50.8Z"
        fill={WORDMARK_COLORS[tone]}
      />
      <path
        d="M105.5 34C105.5 21.3 113.8 13.6 126.4 13.6H129.5V23.4H126.2C119.5 23.4 116.5 27.2 116.5 34.4V50H105.5V34Z"
        fill={WORDMARK_COLORS[tone]}
      />
      <path
        d="M148.5 50.8C138.3 50.8 131.5 42.8 131.5 31.9C131.5 21 138.3 13 148.5 13C153.4 13 157.2 14.8 159.5 17.8V13.8H170V50H159.5V46C157.2 49 153.4 50.8 148.5 50.8ZM150.8 41.3C156.2 41.3 159.7 37.5 159.7 31.9C159.7 26.3 156.2 22.5 150.8 22.5C145.4 22.5 142 26.3 142 31.9C142 37.5 145.4 41.3 150.8 41.3Z"
        fill={WORDMARK_COLORS[tone]}
      />
      <path
        d="M192.5 50.8C182.3 50.8 175.5 42.8 175.5 31.9C175.5 21 182.3 13 192.5 13C197.4 13 201.2 14.8 203.5 17.8V13.8H212V50H203.5V46C201.2 49 197.4 50.8 192.5 50.8ZM194.8 41.3C200.2 41.3 203.7 37.5 203.7 31.9C203.7 26.3 200.2 22.5 194.8 22.5C189.4 22.5 186 26.3 186 31.9C186 37.5 189.4 41.3 194.8 41.3Z"
        fill={WORDMARK_COLORS[tone]}
      />
    </svg>
  );
}
