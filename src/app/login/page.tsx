import { LoginClient } from "./LoginClient";
import { getCompanySettings } from "@/app/actions/settings";

export default async function LoginPage() {
  const settingsRes = await getCompanySettings();
  const companyName = settingsRes.success ? settingsRes.settings?.name : null;

  return <LoginClient companyName={companyName} />;
}
