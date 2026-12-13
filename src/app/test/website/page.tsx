import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { BackButton } from "@/components/BackButton";
import { Screen, ScreenHeader } from "@/components/Screen";
import { brand } from "@/config/brand";
import { WebsiteTest } from "./WebsiteTest";

export const metadata: Metadata = {
  title: `Website reading test · ${brand.displayName}`,
};

/**
 * A test page for pattern websites (M3b, decision 0018): paste a pattern's
 * web address and see everything the app reads from the page and its chart
 * PDFs. Nothing is saved. Previews and local runs only, never the live app.
 */
export default async function WebsiteTestPage({ searchParams }: PageProps<"/test/website">) {
  if (process.env.NEXT_PUBLIC_VERCEL_ENV === "production") notFound();
  // From the website search test: the page it found, ready to read.
  const url = (await searchParams).url;
  return (
    <Screen width="wide">
      <ScreenHeader leading={<BackButton fallbackHref="/" />} />
      <h1 className="-mt-2 text-title">Website reading test</h1>
      <p className="text-small text-subtle">
        Paste a pattern&apos;s web address. The app shows what it reads from the page and any size or fabric chart it
        links to, so you can compare it with the website. Nothing is saved. This page is only on previews.
      </p>
      <WebsiteTest initialUrl={typeof url === "string" ? url : ""} />
    </Screen>
  );
}
