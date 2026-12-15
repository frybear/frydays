"use client";

import { supabase } from "@/lib/supabase";
import { useAuth } from "./AuthProvider";
import LoginForm from "./LoginForm";
import styles from "./LoginForm.module.css";

/** Shows the login form until there is a signed-in session. */
export default function AuthGate({ children }: { children: React.ReactNode }) {
  const { session, loading } = useAuth();

  if (!supabase) {
    return (
      <main className={styles.screen}>
        <div className={styles.card}>
          <h1 className={styles.title}>Frydays</h1>
          <p className={styles.note}>
            Login isn&apos;t configured. Set <code>NEXT_PUBLIC_SUPABASE_URL</code> and{" "}
            <code>NEXT_PUBLIC_SUPABASE_ANON_KEY</code> (see README).
          </p>
        </div>
      </main>
    );
  }
  if (loading) return null;
  if (!session) return <LoginForm />;
  return <>{children}</>;
}
