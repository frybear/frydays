import AuthGate from "@/components/AuthGate";
import { AuthProvider } from "@/components/AuthProvider";
import WeekView from "@/components/WeekView";
import { SettingsProvider } from "@/lib/settings";

export default function Home() {
  return (
    <AuthProvider>
      <AuthGate>
        <SettingsProvider>
          <WeekView />
        </SettingsProvider>
      </AuthGate>
    </AuthProvider>
  );
}
