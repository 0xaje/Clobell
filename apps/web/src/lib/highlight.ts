import { codeToHtml } from 'shiki';

export type CodeLang = 'ts' | 'tsx' | 'solidity' | 'bash' | 'json';

/** Server-side syntax highlighting with light/dark themes switched by CSS variables. */
export async function highlight(code: string, lang: CodeLang): Promise<string> {
  return codeToHtml(code.trim(), {
    lang,
    themes: { light: 'github-light', dark: 'vesper' },
    defaultColor: 'light',
  });
}
