export const trustedAssociations = new Set(["OWNER", "MEMBER", "COLLABORATOR"]);

export const loopBotLogin = "github-actions[bot]";

export const removeHtmlComments = (text: string | null | undefined): string =>
  (text ?? "").replace(/<!--[\s\S]*?-->/g, "").trim();
