import { Suspense } from "react";
import { loadRegistry } from "@/app/addons";
import { Button, ButtonLink } from "@/components/Button";
import { brand } from "@/config/brand";
import { createClient } from "@/lib/supabase/server";

export default function Home() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-2 p-6 text-center">
      <h1 className="text-2xl font-semibold">{brand.displayName}</h1>
      <p className="text-muted">{brand.tagline}</p>
      <Suspense>
        <SignedInAs />
      </Suspense>
    </main>
  );
}

async function SignedInAs() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const email = data?.claims.email;
  if (!email) return null;
  // Screens add-ons add, such as People, when the add-on is on (architecture Section 4).
  const registry = await loadRegistry(supabase);

  return (
    <div className="mt-6 flex w-full max-w-sm flex-col items-center gap-3">
      <ButtonLink href="/capture" size="large" fullWidth>
        Add an item
      </ButtonLink>
      <ButtonLink href="/items" variant="secondary" size="large" fullWidth>
        Browse stash
      </ButtonLink>
      {registry.navEntries().map((entry) => (
        <ButtonLink key={entry.key} href={entry.href} variant="secondary" size="large" fullWidth>
          {entry.label}
        </ButtonLink>
      ))}
      <p className="mt-4 text-small">Signed in as {email}</p>
      <form action="/auth/sign-out" method="post">
        <Button type="submit" variant="quiet">
          Sign out
        </Button>
      </form>
    </div>
  );
}
