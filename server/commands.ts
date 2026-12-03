import type { Command, DocumentSource, GuideExcerpt } from '../src/model.ts';
import { normalize } from './search.ts';

const installation = /install|setup|getting.started|quick.start|scaffold|prerequisite|requirement|environment variables|configur|cai.dat|cau.hinh/;
const usage = /usage|example|running|verify|su.dung|vi.du/;

export function extractCommands(documents: DocumentSource[]): Command[] {
  const output = new Map<string, Command>();
  for (const doc of documents) {
    let heading = normalize(doc.file);
    let fence: { marker: string; language: string; lines: string[] } | null = null;
    for (const line of doc.text.split(/\r?\n/)) {
      const marker = line.match(/^\s*(\x60{3,}|~{3,})\s*([\w+-]*)\s*$/);
      if (fence) {
        if (!marker || marker[1][0] !== fence.marker[0] || marker[1].length < fence.marker.length) {
          fence.lines.push(line);
          continue;
        }
        const code = fence.lines.join('\n').trim();
        const language = fence.language;
        fence = null;
        const terminal = /^(bash|sh|shell|zsh|fish|console|terminal|powershell|pwsh|cmd|bat|shell-session)$/i.test(language);
        const documented = installation.test(heading) || usage.test(heading);
        const command = /^(?:\$\s*|>\s*|PS[^>]*>\s*)?(?:git|npm|npx|yarn|pnpm|bun|pip3?|uv|python3?|conda|docker(?:-compose)?|cargo|go|make|cmake|brew|sudo|apt(?:-get)?|composer|dotnet|ruby|gem|node|curl|wget|cd|chmod|\.\/[\w.-]+)\b/m.test(code);
        if (code && code.length <= 3500 && (terminal || (!language && documented && command))) {
          const kind = installation.test(heading) ? 'installation' : 'usage';
          if (!output.has(code)) output.set(code, { text: code, source: doc.url, kind });
        }
      } else if (marker) {
        fence = { marker: marker[1], language: marker[2], lines: [] };
      } else {
        const title = line.match(/^#{1,6}\s+(.+)/);
        if (title) heading = normalize(title[1]);
      }
    }
  }
  return [...output.values()].slice(0, 10);
}

export function extractExcerpts(documents: DocumentSource[]): GuideExcerpt[] {
  const result: GuideExcerpt[] = [];
  for (const doc of documents) {
    const withoutCode = doc.text.replace(/^(\x60{3,}|~{3,})[^\n]*\n[\s\S]*?^\1[ \t]*$/gm, '');
    const sections = withoutCode.split(/^(?=#{1,6}\s+)/m);
    for (const section of sections) {
      const [header, ...lines] = section.trim().split('\n');
      const heading = header.match(/^#{1,6}\s+(.+)/)?.[1];
      if (!heading) continue;
      const normalized = normalize(heading);
      const kind = installation.test(normalized) ? 'installation' : usage.test(normalized) ? 'usage' : null;
      if (!kind || result.filter(item => item.kind === kind).length === 3) continue;
      const text = lines.join('\n').split(/\n\s*\n/).map(block => block.trim())
        .find(block => block.length >= 24 && block.length <= 450 && /^[\p{L}\d`]/u.test(block));
      if (text) result.push({ heading, text, kind, source: doc.url });
    }
  }
  return result;
}
