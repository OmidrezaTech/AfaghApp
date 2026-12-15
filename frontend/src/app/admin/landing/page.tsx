import type { Metadata } from "next";
import LandingEditor from "@/components/marketing/LandingEditor";
import {
  getAnnouncements,
  getLanding,
  getPosts,
  getServices,
  getSite,
} from "@/lib/publicApi";
import { landingDefault } from "@/lib/landingContent";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "ویرایش لندینگ آفاق",
  robots: { index: false, follow: false },
};

export default async function LandingEditorPage() {
  const [site, categories, posts, notices, saved] = await Promise.all([
    getSite(),
    getServices(),
    getPosts(3),
    getAnnouncements(),
    getLanding(),
  ]);
  return (
    <LandingEditor
      data={saved ?? landingDefault}
      context={{ site, categories, posts, notices }}
    />
  );
}
