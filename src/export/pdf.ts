import { PDFDocument, StandardFonts, type PDFFont, type PDFPage } from "pdf-lib";
import type { Evaluation } from "../engine/evaluate";
import type { HouseRules } from "../engine/house";
import type { Character } from "../model/character";
import type { Ruleset } from "../rules/types";
import { characterToText } from "./text";

function pdfSafe(text: string): string {
  return text
    .replace(/[–—]/g, "-")
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/[×]/g, "x")
    .replace(/[−]/g, "-")
    .replace(/[^\n\x20-\x7E]/g, "?");
}

function wrap(text: string, font: PDFFont, size: number, width: number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  if (words.length === 0) return [""];
  const lines: string[] = [];
  let current = "";
  for (const word of words) {
    const next = current ? `${current} ${word}` : word;
    if (font.widthOfTextAtSize(next, size) > width && current) {
      lines.push(current);
      current = word;
    } else {
      current = next;
    }
  }
  if (current) lines.push(current);
  return lines;
}

export async function buildPdf(
  character: Character,
  evaluation: Evaluation,
  house: HouseRules,
  rules: Ruleset,
): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const body = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const pageWidth = 612;
  const pageHeight = 792;
  const margin = 54;
  const maxWidth = pageWidth - margin * 2;
  let page = doc.addPage([pageWidth, pageHeight]);
  let y = pageHeight - margin;

  const nextPage = () => {
    page = doc.addPage([pageWidth, pageHeight]);
    y = pageHeight - margin;
  };

  const draw = (text: string, font: PDFFont, size: number, gap = 4) => {
    const safe = pdfSafe(text);
    const lines = wrap(safe, font, size, maxWidth);
    for (const line of lines) {
      if (y < margin) nextPage();
      page.drawText(line, { x: margin, y, size, font });
      y -= size + gap;
    }
  };

  const rawLines = characterToText(character, evaluation, house, rules).split("\n");
  rawLines.forEach((line, index) => {
    const heading = line.length > 0 && line === line.toUpperCase() && !line.startsWith(" ") && index > 0;
    if (line === "") {
      y -= 8;
      return;
    }
    draw(line, heading || index === 0 ? bold : body, index === 0 ? 18 : heading ? 12 : 10, heading ? 6 : 2);
  });

  const pages = doc.getPages();
  pages.forEach((item: PDFPage, index) => {
    item.drawText(pdfSafe(`${index + 1} / ${pages.length}`), {
      x: pageWidth - margin - 40,
      y: 28,
      size: 9,
      font: body,
    });
  });
  return doc.save();
}
