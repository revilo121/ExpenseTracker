import { useEffect, useState } from 'react';
import { configured, supabase } from './supabase.js';
import Auth from './Auth.jsx';
import Tracker from './Tracker.jsx';

export default function App() {
  const [session, setSession] = useState(undefined); // undefined = still checking

  useEffect(() => {
    if (!configured) return;
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = supabase.auth.onAuthStateChange((_event, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, []);

  if (!configured) {
    return (
      <main className="center">
        <div className="card narrow">
          <h2>Almost ready</h2>
          <p>
            This app needs a Supabase project. Copy <code>.env.example</code> to <code>.env.local</code>, fill in
            your project URL and anon key, then restart <code>npm run dev</code>. See the README for the steps.
          </p>
        </div>
      </main>
    );
  }
  if (session === undefined) return <main className="center muted">Loading…</main>;
  if (!session) return <Auth />;
  return <Tracker user={session.user} />;
}
