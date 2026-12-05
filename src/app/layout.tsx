import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "JobSync AI",
  description: "Get your ATS score, missing keywords, CV improvements and a tailored cover letter for any job.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}