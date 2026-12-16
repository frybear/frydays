import AuthGate from "@/components/AuthGate";
import { AuthProvider } from "@/components/AuthProvider";
import WeekView from "@/components/WeekView";
import { CalendarsProvider } from "@/lib/calendars";
import { ListsProvider } from "@/lib/lists";
import { SettingsProvider } from "@/lib/settings";

export default function Home() {
  return (
    <AuthProvider>
      <AuthGate>
        <SettingsProvider>
          <ListsProvider>
            <CalendarsProvider>
              <WeekView />
            </CalendarsProvider>
          </ListsProvider>
        </SettingsProvider>
      </AuthGate>
    </AuthProvider>
  );
}
