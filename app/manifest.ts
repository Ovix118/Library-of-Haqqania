import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "Darul Uloom Haqqania Digital Library",
    short_name: "Haqqania Library",
    description:
      "Search the Darul Uloom Haqqania Central Library catalogue (Akora Khattak) and check live book availability.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#FDFBF7",
    theme_color: "#134E3A",
    icons: [
      {
        src: "/icons/icon-192x192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/icon-512x512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/icon-maskable-512x512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}
