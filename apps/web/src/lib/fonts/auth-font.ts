import { DM_Sans } from "next/font/google";

export const authFont = DM_Sans({
  subsets: ["latin"],
  axes: ["opsz"],
  display: "swap",
  variable: "--font-auth-sans",
});
