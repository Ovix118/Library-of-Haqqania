import { MetadataRoute } from "next";
import { supabase } from "@/lib/supabase";

const siteUrl =
  process.env.NEXT_PUBLIC_SITE_URL?.trim() ||
  (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : "https://haqqanialibrary.edu.pk");

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const staticRoutes: MetadataRoute.Sitemap = [
    {
      url: `${siteUrl}/`,
      lastModified: new Date(),
      changeFrequency: "daily",
      priority: 1.0,
    },
    {
      url: `${siteUrl}/about/`,
      lastModified: new Date(),
      changeFrequency: "monthly",
      priority: 0.8,
    },
    {
      url: `${siteUrl}/donate/`,
      lastModified: new Date(),
      changeFrequency: "weekly",
      priority: 0.7,
    },
  ];

  const bookRoutes: MetadataRoute.Sitemap = [];

  try {
    const { data: books, error } = await supabase
      .from("books")
      .select("id,created_at")
      .order("created_at", { ascending: false })
      .limit(2000);

    if (!error && Array.isArray(books)) {
      for (const book of books) {
        if (book?.id != null) {
          bookRoutes.push({
            url: `${siteUrl}/book/${encodeURIComponent(String(book.id))}/`,
            lastModified: book.created_at ? new Date(book.created_at) : new Date(),
            changeFrequency: "weekly",
            priority: 0.6,
          });
        }
      }
    }
  } catch {
    // Return static routes gracefully if Supabase query fails during build
  }

  return [...staticRoutes, ...bookRoutes];
}
