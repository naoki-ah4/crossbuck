import type { DocumentProps } from "crossbuck";

export const root = "/pages";
export const pages = import.meta.glob("/pages/**/*.tsx");

export const Document = ({ children }: DocumentProps) => (
  <html lang="en">
    <head>
      <meta charSet="utf-8" />
      <meta name="viewport" content="width=device-width, initial-scale=1" />
    </head>
    <body>{children}</body>
  </html>
);
