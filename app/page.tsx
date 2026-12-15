import AuthGate from "@/components/AuthGate";
import { AuthProvider } from "@/components/AuthProvider";
import WeekView from "@/components/WeekView";
import { ListsProvider } from "@/lib/lists";
import { SettingsProvider } from "@/lib/settings";

export default function Home() {
  return (
    <AuthProvider>
      <AuthGate>
        <SettingsProvider>
          <ListsProvider>
            <WeekView />
          </ListsProvider>
        </SettingsProvider>
      </AuthGate>
    </AuthProvider>
  );
}
