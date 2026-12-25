export type RootStylesheetLink = {
  rel: "stylesheet";
  href: string;
};

export function getRootStylesheetLink(
  href: string | null | undefined,
): RootStylesheetLink | null {
  const normalizedHref = href?.trim();

  if (!normalizedHref) {
    return null;
  }

  return { rel: "stylesheet", href: normalizedHref };
}
