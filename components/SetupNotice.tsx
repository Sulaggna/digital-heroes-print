export function SetupNotice() {
  return (
    <div className="wrap py-24">
      <div className="panel max-w-xl p-8">
        <h1 className="text-2xl font-bold">Connect a Supabase project</h1>
        <p className="mt-3 text-ink-soft">Set NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY and SUPABASE_SERVICE_ROLE_KEY, then run supabase/schema.sql and supabase/seed.sql. DEPLOY.md walks through it.</p>
      </div>
    </div>
  );
}
