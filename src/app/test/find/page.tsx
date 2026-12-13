import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { BackButton } from "@/components/BackButton";
import { Screen, ScreenHeader } from "@/components/Screen";
import { brand } from "@/config/brand";
import { FindTest } from "./FindTest";

export const metadata: Metadata = {
  title: `Website search test · ${brand.displayName}`,
};

/**
 * A test page for finding a pattern's website (M3b, CAP-11, decision 0018):
 * type a pattern's brand, name, and number and see which pages the app
 * proposes. A proposed page can then be read on the website test page.
 * Nothing is saved. Previews and local runs only, never the live app.
 */
export default function FindTestPage() {
  if (process.env.NEXT_PUBLIC_VERCEL_ENV === "production") notFound();
  return (
    <Screen width="wide">
      <ScreenHeader leading={<BackButton fallbackHref="/" />} />
      <h1 className="-mt-2 text-title">Website search test</h1>
      <p className="text-small text-subtle">
        Type a pattern&apos;s brand and its name or number, as a photo read would find them. The app proposes the
        pattern&apos;s page on the publisher&apos;s website. Nothing is saved. This page is only on previews.
      </p>
      <FindTest />
    </Screen>
  );
}
