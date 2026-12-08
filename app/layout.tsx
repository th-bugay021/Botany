import type { Metadata } from "next";
import "./styles/tokens.css";
import "./styles/glass.css";
import "./globals.css";
import { getMessages } from "./i18n/messages";

const messages = getMessages("en");

export const metadata: Metadata = {
  title: messages.meta.title,
  description: messages.meta.description,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body>
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[60] focus:inline-flex focus:min-h-[44px] focus:items-center focus:rounded-full focus:bg-brand focus:px-4 focus:text-base focus:font-semibold focus:text-on-brand"
        >
          {messages.a11y.skipToContent}
        </a>
        {children}
      </body>
    </html>
  );
}
