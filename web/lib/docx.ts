// Turns a Markdown document into a Word (.docx) file, in the browser.
import {
  AlignmentType, BorderStyle, Document, ExternalHyperlink, HeadingLevel, LevelFormat, Packer, Paragraph,
  ShadingType, Table, TableCell, TableRow, TextRun, WidthType,
} from "docx";
import { unified } from "unified";
import remarkParse from "remark-parse";
import remarkGfm from "remark-gfm";

type Node = { type: string; value?: string; depth?: number; ordered?: boolean; url?: string; children?: Node[]; align?: (string | null)[] };
type Style = { bold?: boolean; italics?: boolean; code?: boolean; strike?: boolean };

const FONT = "Calibri";
const HEADINGS = [HeadingLevel.HEADING_1, HeadingLevel.HEADING_2, HeadingLevel.HEADING_3, HeadingLevel.HEADING_4, HeadingLevel.HEADING_5, HeadingLevel.HEADING_6];

function runs(nodes: Node[] = [], st: Style = {}): (TextRun | ExternalHyperlink)[] {
  const out: (TextRun | ExternalHyperlink)[] = [];
  for (const n of nodes) {
    if (n.type === "text") out.push(new TextRun({ text: n.value ?? "", bold: st.bold, italics: st.italics, strike: st.strike, font: st.code ? "Consolas" : undefined }));
    else if (n.type === "inlineCode") out.push(new TextRun({ text: n.value ?? "", font: "Consolas", shading: { type: ShadingType.CLEAR, fill: "F1F1F1", color: "auto" } }));
    else if (n.type === "strong") out.push(...runs(n.children, { ...st, bold: true }));
    else if (n.type === "emphasis") out.push(...runs(n.children, { ...st, italics: true }));
    else if (n.type === "delete") out.push(...runs(n.children, { ...st, strike: true }));
    else if (n.type === "break") out.push(new TextRun({ text: "", break: 1 }));
    else if (n.type === "link" && n.url && /^https?:\/\//.test(n.url)) {
      const inner = runs(n.children, st).filter((r): r is TextRun => r instanceof TextRun);
      out.push(new ExternalHyperlink({ link: n.url, children: inner.length ? inner : [new TextRun(n.url)] }));
    } else if (n.children) out.push(...runs(n.children, st));
  }
  return out;
}

function blocks(nodes: Node[] = [], list?: { ordered: boolean; level: number }): (Paragraph | Table)[] {
  const out: (Paragraph | Table)[] = [];
  for (const n of nodes) {
    switch (n.type) {
      case "heading":
        out.push(new Paragraph({ heading: HEADINGS[(n.depth ?? 1) - 1], children: runs(n.children) }));
        break;
      case "paragraph":
        out.push(new Paragraph({
          children: runs(n.children),
          spacing: { after: 120 },
          ...(list ? (list.ordered ? { numbering: { reference: "num", level: list.level } } : { bullet: { level: list.level } }) : {}),
        }));
        break;
      case "list":
        for (const item of n.children ?? []) {
          const [first, ...rest] = item.children ?? [];
          if (first) out.push(...blocks([first], { ordered: !!n.ordered, level: list ? Math.min(list.level + 1, 5) : 0 }));
          out.push(...blocks(rest.filter((c) => c.type === "list"), list ? { ordered: !!n.ordered, level: Math.min(list.level + 1, 5) } : { ordered: !!n.ordered, level: 0 }));
          out.push(...blocks(rest.filter((c) => c.type !== "list")));
        }
        break;
      case "blockquote":
        for (const c of n.children ?? []) {
          if (c.type === "paragraph") out.push(new Paragraph({ children: runs(c.children, { italics: true }), indent: { left: 480 }, spacing: { after: 120 } }));
          else out.push(...blocks([c]));
        }
        break;
      case "code":
        for (const line of (n.value ?? "").split("\n")) {
          out.push(new Paragraph({ children: [new TextRun({ text: line || " ", font: "Consolas", size: 19 })], shading: { type: ShadingType.CLEAR, fill: "F4F4F5", color: "auto" }, spacing: { after: 0 } }));
        }
        out.push(new Paragraph({ children: [] }));
        break;
      case "thematicBreak":
        out.push(new Paragraph({ children: [], border: { bottom: { style: BorderStyle.SINGLE, size: 6, color: "CCCCCC", space: 1 } } }));
        break;
      case "table": {
        const rows = (n.children ?? []).map((row, ri) => new TableRow({
          tableHeader: ri === 0,
          children: (row.children ?? []).map((cell) => new TableCell({
            children: [new Paragraph({ children: runs(cell.children, ri === 0 ? { bold: true } : {}) })],
            shading: ri === 0 ? { type: ShadingType.CLEAR, fill: "EEEEEE", color: "auto" } : undefined,
            margins: { top: 60, bottom: 60, left: 100, right: 100 },
          })),
        }));
        out.push(new Table({ rows, width: { size: 100, type: WidthType.PERCENTAGE } }));
        out.push(new Paragraph({ children: [] }));
        break;
      }
      default:
        if (n.children) out.push(...blocks(n.children, list));
    }
  }
  return out;
}

export async function markdownToDocx(markdown: string): Promise<Blob> {
  const tree = unified().use(remarkParse).use(remarkGfm).parse(markdown) as unknown as Node;
  const doc = new Document({
    styles: { default: { document: { run: { font: FONT, size: 23 } } } },
    numbering: {
      config: [{
        reference: "num",
        levels: [0, 1, 2, 3, 4, 5].map((level) => ({
          level, format: LevelFormat.DECIMAL, text: `%${level + 1}.`, alignment: AlignmentType.START,
          style: { paragraph: { indent: { left: 720 * (level + 1), hanging: 360 } } },
        })),
      }],
    },
    sections: [{ children: blocks(tree.children) }],
  });
  return Packer.toBlob(doc);
}

export function titleOf(markdown: string): string {
  const h = /^#{1,3}\s+(.+)$/m.exec(markdown)?.[1] ?? markdown.split("\n").find((l) => l.trim())?.slice(0, 60) ?? "TAIZU document";
  return h.replace(/[*_`#]/g, "").trim();
}

export function fileName(title: string, ext: string): string {
  return `${title.toLowerCase().replace(/[^a-z0-9\u0600-\u06ff]+/g, "-").replace(/^-|-$/g, "").slice(0, 50) || "taizu-document"}.${ext}`;
}
