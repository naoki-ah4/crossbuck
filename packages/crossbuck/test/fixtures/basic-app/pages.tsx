import type { DocumentProps } from "crossbuck";

export const root = "/pages";
export const pages = import.meta.glob(["/pages/**/*.tsx", "/errors/*.tsx"]);

export const Document = ({ children }: DocumentProps) => (
  <html lang="en">
    <head>
      <meta charSet="utf-8" />
    </head>
    <body>{children}</body>
  </html>
);
