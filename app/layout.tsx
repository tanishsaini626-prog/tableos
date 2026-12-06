import type { Metadata } from "next";
import { AuthProvider } from "@/lib/auth";
import "./globals.css";

export const metadata: Metadata = {
  title: "TableOS — Multi-Tenant Restaurant Operating System",
  description:
    "Production multi-tenant SaaS for QR dining, live floor management, kitchen display systems, and guest engagement.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" data-theme="light">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@500;600;700;800&family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap"
          rel="stylesheet"
        />
      </head>
      <body
        style={
          {
            "--font-sans": "'Plus Jakarta Sans', system-ui, -apple-system, sans-serif",
            "--font-mono": "'JetBrains Mono', ui-monospace, SFMono-Regular, monospace",
          } as React.CSSProperties
        }
        className="min-h-screen bg-surface-canvas text-ink-primary antialiased"
      >
        <AuthProvider>{children}</AuthProvider>
      </body>
    </html>
  );
}
