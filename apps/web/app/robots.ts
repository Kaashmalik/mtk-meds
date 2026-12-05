import type { MetadataRoute } from "next";
import { SITE } from "@/lib/site";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{ userAgent: "*", allow: "/", disallow: ["/api/", "/hadi-medical-hall"] }],
    sitemap: `${SITE.url}/sitemap.xml`,
  };
}
