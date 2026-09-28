import type { NextConfig } from "next";

/**
 * Security headers. The hub is a public read-only surface today, so it is also
 * the easiest thing on the internet to try to frame, embed or fingerprint.
 */
const securityHeaders = [
  // The hub must not be embeddable by others (clickjacking). This is about
  // OTHER sites framing US. It does not stop us framing Instagram in an
  // iframe — that is `frame-src` below, and confusing the two cost a whole
  // round of "the preview does not load".
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  {
    key: "Content-Security-Policy",
    value: [
      "default-src 'self'",
      // Next.js injects inline bootstrap scripts; the app itself ships no eval.
      // platform.instagram.com is Meta's own embed script: it arrives from the
      // `<script>` the InstagramEmbed component adds, so it must be allowed
      // here or the preview silently never renders.
      "script-src 'self' 'unsafe-inline' https://platform.instagram.com",
      // The embed injects inline styles into our document.
      "style-src 'self' 'unsafe-inline' https://platform.instagram.com",
      // Reference embeds and delivered media come from Supabase and Drive.
      "img-src 'self' data: blob: https:",
      "media-src 'self' blob: https:",
      "connect-src 'self' https://*.supabase.co wss://*.supabase.co",
      // Video previews are iframed, not pictured. Without these the embed is
      // refused and the piece looks broken: the `frame-src` list was Drive and
      // Supabase only, so no social platform could ever load here.
      "frame-src 'self' https://www.instagram.com https://instagram.com https://www.tiktok.com https://www.youtube.com https://www.youtube-nocookie.com https://player.vimeo.com https://www.facebook.com https://drive.google.com https://*.supabase.co",
      "object-src 'none'",
      "base-uri 'self'",
      "form-action 'self'",
      // Nobody frames the hub from OUTSIDE, but the hub frames ITSELF: the ad
      // library is embedded in the new-piece form as an <iframe> to its own
      // route `/[projectSlug]/biblioteca?embed=1`. With `frame-ancestors 'none'`
      // the browser blocked it with a console error and an empty frame — the
      // request went out and nothing rendered (measured 2026-09-28, and it is
      // the kind of failure that looks like a broken component, not a policy).
      //
      // `self` does not weaken the clickjacking defence: the frame still may
      // not come from a third-party origin, only from the hub itself. A
      // malicious page embedding the hub is still refused, which is the whole
      // point of the header. `X-Frame-Options: DENY` above has the same rule and
      // stays, because it is the one older user agents honour.
      "frame-ancestors 'self'",
    ].join("; "),
  },
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  images: {
    remotePatterns: [
      { protocol: "https", hostname: "**.supabase.co" },
      { protocol: "https", hostname: "drive.google.com" },
      { protocol: "https", hostname: "**.googleusercontent.com" },
    ],
  },
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
};

export default nextConfig;
