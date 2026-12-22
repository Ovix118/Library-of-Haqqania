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
    dir: "rtl",
    lang: "ur",
    display: "standalone",
    orientation: "portrait-primary",
    categories: ["books", "education"],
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
    screenshots: [
      {
        src: "/screenshots/desktop-catalog.png",
        sizes: "1280x720",
        type: "image/png",
        form_factor: "wide",
        label: "Darul Uloom Haqqania Digital Library desktop catalogue",
      },
      {
        src: "/screenshots/mobile-catalog.png",
        sizes: "720x1280",
        type: "image/png",
        form_factor: "narrow",
        label: "Darul Uloom Haqqania Digital Library mobile catalogue",
      },
    ],
  };
}
