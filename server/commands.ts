import type { Command, DocumentationExcerpt, DocumentSource } from '../src/model.ts';
import { normalize } from './search.ts';

type SectionKind = DocumentationExcerpt['kind'] | 'quickstart';
type CodeBlock = { language: string; text: string };
type Section = { heading?: string; kind?: SectionKind; lines: string[]; blocks: CodeBlock[] };

const headings: [SectionKind, RegExp][] = [
  ['usage', /\b(usage|examples?|tutorials?|how to (?:use|run)|running|using|su dung|vi du|cach (?:chay|dung))\b|^run\b/],
  ['installation', /\b(install(?:ation|ing)?|set[ -]?up|prerequisites?|requirements?|environment variables|configur(?:ation|ing|e)|cai dat|cau hinh|yeu cau)\b/],
  ['quickstart', /\b(getting ?started|quick ?start|first steps|bat dau)\b/],
  ['overview', /\b(overview|introduction|what is|about|tong quan|gioi thieu)\b/],
  ['features', /\b(features|capabilities|highlights|tinh nang)\b/],
  ['architecture', /\b(architecture|project structure|how it works|kien truc|cau truc)\b/],
  ['warnings', /\b(warnings?|limitations?|known issues|compatibility|security|caution|canh bao|luu y|han che)\b/],
];

function sectionKind(heading: string) {
  const normalized = normalize(heading).replace(/[-_]+/g, ' ');
  return headings.find(([, pattern]) => pattern.test(normalized))?.[0];
}

const readme = /(?:^|\/)readme(?:\.[^.]+)?$/i;
const fileName = (file: string) => file.split('/').at(-1)!.replace(/\.[^.]+$/, '');

function readSections(doc: DocumentSource): Section[] {
  const kind = sectionKind(fileName(doc.file));
  const isReadme = readme.test(doc.file);
  const sections: Section[] = [{ kind: kind ?? (isReadme ? 'overview' : undefined), lines: [], blocks: [] }];
  const ancestors: { depth: number; kind?: SectionKind }[] = [];
  const lines = doc.text.split(/\r?\n/);
  let fence: { marker: string; language: string; lines: string[] } | undefined;
  for (let index = 0; index < lines.length; index++) {
    const line = lines[index];
    const section = sections.at(-1)!;
    const marker = line.match(/^[ \t]*(\x60{3,}|~{3,})(.*)$/);
    if (fence) {
      if (marker && marker[1][0] === fence.marker[0] && marker[1].length >= fence.marker.length && !marker[2].trim()) {
        section.blocks.push({ language: fence.language, text: fence.lines.join('\n').trim() });
        fence = undefined;
      } else {
        fence.lines.push(line);
      }
      continue;
    }
    if (marker) {
      const language = marker[2].trim().match(/^[\w+.#-]+/)?.[0].toLowerCase() ?? '';
      fence = { marker: marker[1], language, lines: [] };
      continue;
    }

    const markdown = line.match(/^ {0,3}(#{1,6})[ \t]+(.+?)(?:[ \t]+#+)?[ \t]*$/);
    const underline = !markdown && /^[\p{L}\d][^<>]*$/u.test(line.trim()) && lines[index + 1]?.match(/^ {0,3}(={2,}|-{2,})\s*$/);
    if (markdown || underline) {
      const heading = markdown ? markdown[2] : line.trim();
      const depth = markdown ? markdown[1].length : underline && underline[1][0] === '=' ? 1 : 2;
      if (underline) index++;
      while (ancestors.length && ancestors.at(-1)!.depth >= depth) ancestors.pop();
      const explicitKind = sectionKind(heading);
      const current = explicitKind ?? ancestors.at(-1)?.kind ?? kind;
      ancestors.push({ depth, kind: current });
      sections.push({ heading, kind: current ?? (isReadme && depth === 1 ? 'overview' : undefined), lines: [], blocks: [] });
    } else {
      section.lines.push(line);
    }
  }
  return sections;
}

const terminal = /^(bash|sh|shell|zsh|fish|console|terminal|powershell|pwsh|cmd|bat|shell-session|shellsession|ps1)$/;
const nonExample = /^(?:json|text|plain|plaintext|output|log|diff)$/;
const command = /^(?:\$\s*|>\s*|PS[^>]*>\s*)?(?:git|npm|npx|yarn|pnpm|bun|pip3?|uv|python3?|conda|docker(?:-compose)?|cargo|go|make|cmake|brew|sudo|apt(?:-get)?|composer|dotnet|ruby|gem|node|curl|wget|cd|chmod|\.\/[\w.-]+)\b/m;
const installCommand = /^(?:\$\s*|>\s*|PS[^>]*>\s*)?(?:git clone\b|(?:npm|pnpm|yarn|bun|pip3?|uv(?: pip)?|conda|cargo|go|brew|apt(?:-get)?|composer|gem)\s+(?:install|add|ci|sync|get)\b|docker pull\b)/m;

export function extractCommands(documents: DocumentSource[]): Command[] {
  const output = new Map<string, Command>();
  for (const doc of documents) {
    for (const section of readSections(doc)) {
      if (section.kind === 'features' || section.kind === 'architecture' || section.kind === 'warnings') continue;
      for (const { language, text } of section.blocks) {
        if (!text || text.length > 3500) continue;
        const shell = terminal.test(language) || (!language && command.test(text));
        const kind = section.kind === 'installation' || section.kind !== 'usage' && shell && installCommand.test(text)
          ? 'installation' : 'usage';
        const example = section.kind === 'usage' || section.kind === 'quickstart';
        if (!shell && (!example || nonExample.test(language))) continue;
        const key = kind + ':' + text;
        if (!output.has(key)) output.set(key, { text, source: doc.url, kind, ...(!shell ? { language: language || 'text' } : {}) });
      }
    }
  }
  const blocks = [...output.values()];
  return [...blocks.filter(block => block.kind === 'installation').slice(0, 5),
    ...blocks.filter(block => block.kind === 'usage').slice(0, 5)];
}

function excerptText(lines: string[], overview: boolean) {
  const blocks = lines.join('\n')
    .replace(/<!--[\s\S]*?(?:-->|$)/g, '')
    .replace(/<(?:div|p|picture|table|details)\b[^>]*>[\s\S]*?<\/(?:div|p|picture|table|details)>/gi, '\n')
    .split(/\n[ \t]*\n/);
  for (const block of blocks) {
    const text = block.split('\n').filter(line =>
      !/^(?:\s{4,}|\t|\s*(?:<|!?\[!\[|!\[|\||\[[^\]]+\]:|[-=*_]{3,}\s*$))/.test(line)).join('\n').trim();
    const readable = text.replace(/\[([^\]]+)\]\([^)]+\)/g, '$1');
    if (!/\p{L}/u.test(readable) || (overview && (readable.length < 24 || /^(?:[-*>]|\d+[.)])\s/.test(readable)))) continue;
    if (text.length <= 450) return text;
    const boundary = text.lastIndexOf(' ', 450);
    return text.slice(0, boundary >= 300 ? boundary : 450).trimEnd() + '…';
  }
}

export function extractExcerpts(documents: DocumentSource[]): DocumentationExcerpt[] {
  const result: DocumentationExcerpt[] = [];
  for (const doc of documents) {
    for (const section of readSections(doc)) {
      const kind = section.kind === 'quickstart' ? 'usage' : section.kind;
      if (!kind || result.filter(item => item.kind === kind).length >= (kind === 'overview' ? 1 : 3)) continue;
      const text = excerptText(section.lines, kind === 'overview');
      if (text && !result.some(item => item.kind === kind && item.text === text)) {
        result.push({ heading: section.heading, text, kind, source: doc.url });
      }
    }
  }
  return result;
}
