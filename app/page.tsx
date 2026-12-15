import AuthGate from "@/components/AuthGate";
import { AuthProvider } from "@/components/AuthProvider";
import WeekView from "@/components/WeekView";

export default function Home() {
  return (
    <AuthProvider>
      <AuthGate>
        <WeekView />
      </AuthGate>
    </AuthProvider>
  );
}
