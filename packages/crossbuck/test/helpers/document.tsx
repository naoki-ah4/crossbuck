import type { DocumentProps } from "crossbuck";

export const TestDocument = ({ children }: DocumentProps) => (
  <html>
    <head>
      <meta charSet="utf-8" />
    </head>
    <body>{children}</body>
  </html>
);

export const LangDocument = ({ lang, children }: DocumentProps & { lang: string }) => (
  <html lang={lang}>
    <head>
      <meta charSet="utf-8" />
    </head>
    <body data-lang={lang}>{children}</body>
  </html>
);
