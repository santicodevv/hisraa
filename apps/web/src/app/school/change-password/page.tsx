import { PasswordPage, passwordPageMetadata } from "@/features/auth/components/password-page";
export const metadata = passwordPageMetadata;
export default function Page() {
  return <PasswordPage action="change" />;
}
