import {
  AlignmentType,
  Document,
  HeadingLevel,
  Packer,
  Paragraph,
  TextRun,
} from 'docx';

function escapeHtml(raw: string): string {
  return String(raw || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function parseInlineRuns(line: string): TextRun[] {
  const runs: TextRun[] = [];
  const regex = /(\*\*[^*]+\*\*|\*[^*]+\*|__[^_]+__|`[^`]+`)/g;
  let lastIdx = 0;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(line)) !== null) {
    if (match.index > lastIdx) {
      runs.push(new TextRun({ text: line.slice(lastIdx, match.index) }));
    }
    const token = match[0];
    if (token.startsWith('**') && token.endsWith('**')) {
      runs.push(new TextRun({ text: token.slice(2, -2), bold: true }));
    } else if (token.startsWith('__') && token.endsWith('__')) {
      runs.push(new TextRun({ text: token.slice(2, -2), underline: {} }));
    } else if (token.startsWith('*') && token.endsWith('*')) {
      runs.push(new TextRun({ text: token.slice(1, -1), italics: true }));
    } else if (token.startsWith('`') && token.endsWith('`')) {
      runs.push(new TextRun({ text: token.slice(1, -1), font: 'Courier New' }));
    }
    lastIdx = regex.lastIndex;
  }

  if (lastIdx < line.length) {
    runs.push(new TextRun({ text: line.slice(lastIdx) }));
  }

  return runs.length > 0 ? runs : [new TextRun({ text: line })];
}

export async function exportWritingToDocx(
  title: string,
  content: string,
  isRtl = false
): Promise<void> {
  const cleanTitle = (title || 'INDIA-AI-Document').trim();
  const lines = String(content || '').replace(/\r\n/g, '\n').split('\n');

  const paragraphs: Paragraph[] = [
    new Paragraph({
      text: cleanTitle,
      heading: HeadingLevel.TITLE,
      bidirectional: isRtl,
      alignment: isRtl ? AlignmentType.RIGHT : AlignmentType.LEFT,
      spacing: { after: 240 },
    }),
  ];

  for (const rawLine of lines) {
    const line = rawLine.trimEnd();
    if (!line.trim()) {
      paragraphs.push(new Paragraph({ text: '', spacing: { after: 120 } }));
      continue;
    }

    if (/^###\s+/.test(line)) {
      paragraphs.push(
        new Paragraph({
          children: parseInlineRuns(line.replace(/^###\s+/, '')),
          heading: HeadingLevel.HEADING_3,
          bidirectional: isRtl,
          spacing: { before: 160, after: 80 },
        })
      );
    } else if (/^##\s+/.test(line)) {
      paragraphs.push(
        new Paragraph({
          children: parseInlineRuns(line.replace(/^##\s+/, '')),
          heading: HeadingLevel.HEADING_2,
          bidirectional: isRtl,
          spacing: { before: 200, after: 100 },
        })
      );
    } else if (/^#\s+/.test(line)) {
      paragraphs.push(
        new Paragraph({
          children: parseInlineRuns(line.replace(/^#\s+/, '')),
          heading: HeadingLevel.HEADING_1,
          bidirectional: isRtl,
          spacing: { before: 240, after: 120 },
        })
      );
    } else if (/^[-*]\s+/.test(line)) {
      paragraphs.push(
        new Paragraph({
          children: parseInlineRuns(line.replace(/^[-*]\s+/, '')),
          bullet: { level: 0 },
          bidirectional: isRtl,
          spacing: { after: 80 },
        })
      );
    } else if (/^\d+\.\s+/.test(line)) {
      paragraphs.push(
        new Paragraph({
          children: parseInlineRuns(line),
          bidirectional: isRtl,
          spacing: { after: 80 },
          indent: { left: 360 },
        })
      );
    } else {
      paragraphs.push(
        new Paragraph({
          children: parseInlineRuns(line),
          bidirectional: isRtl,
          alignment: isRtl ? AlignmentType.RIGHT : AlignmentType.LEFT,
          spacing: { after: 140, line: 340 },
        })
      );
    }
  }

  const doc = new Document({
    sections: [{ properties: {}, children: paragraphs }],
  });

  const blob = await Packer.toBlob(doc);
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${cleanTitle.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'document'}.docx`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

function renderSafePrintHtmlBody(content: string): string {
  const lines = String(content || '').replace(/\r\n/g, '\n').split('\n');
  const htmlParts: string[] = [];
  let inUl = false;
  let inOl = false;

  const closeLists = () => {
    if (inUl) {
      htmlParts.push('</ul>');
      inUl = false;
    }
    if (inOl) {
      htmlParts.push('</ol>');
      inOl = false;
    }
  };

  const formatInline = (text: string) => {
    let safe = escapeHtml(text);
    safe = safe.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
    safe = safe.replace(/__([^_]+)__/g, '<u>$1</u>');
    safe = safe.replace(/\*([^*]+)\*/g, '<em>$1</em>');
    safe = safe.replace(/`([^`]+)`/g, '<code>$1</code>');
    return safe;
  };

  for (const raw of lines) {
    const line = raw.trimEnd();
    if (!line.trim()) {
      closeLists();
      continue;
    }
    if (/^###\s+/.test(line)) {
      closeLists();
      htmlParts.push(`<h3>${formatInline(line.replace(/^###\s+/, ''))}</h3>`);
    } else if (/^##\s+/.test(line)) {
      closeLists();
      htmlParts.push(`<h2>${formatInline(line.replace(/^##\s+/, ''))}</h2>`);
    } else if (/^#\s+/.test(line)) {
      closeLists();
      htmlParts.push(`<h1>${formatInline(line.replace(/^#\s+/, ''))}</h1>`);
    } else if (/^[-*]\s+/.test(line)) {
      if (inOl) {
        htmlParts.push('</ol>');
        inOl = false;
      }
      if (!inUl) {
        htmlParts.push('<ul>');
        inUl = true;
      }
      htmlParts.push(`<li>${formatInline(line.replace(/^[-*]\s+/, ''))}</li>`);
    } else if (/^\d+\.\s+/.test(line)) {
      if (inUl) {
        htmlParts.push('</ul>');
        inUl = false;
      }
      if (!inOl) {
        htmlParts.push('<ol>');
        inOl = true;
      }
      htmlParts.push(`<li>${formatInline(line.replace(/^\d+\.\s+/, ''))}</li>`);
    } else {
      closeLists();
      htmlParts.push(`<p>${formatInline(line)}</p>`);
    }
  }
  closeLists();
  return htmlParts.join('\n');
}

export function exportWritingToPdfPrint(title: string, content: string, isRtl = false): void {
  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  iframe.setAttribute('aria-hidden', 'true');
  document.body.appendChild(iframe);

  const doc = iframe.contentWindow?.document;
  if (!doc || !iframe.contentWindow) {
    document.body.removeChild(iframe);
    window.print();
    return;
  }

  const safeTitle = escapeHtml(title || 'INDIA AI Document');
  const safeBody = renderSafePrintHtmlBody(content);

  doc.open();
  doc.write(`<!DOCTYPE html>
<html dir="${isRtl ? 'rtl' : 'ltr'}">
<head>
  <meta charset="utf-8" />
  <title>${safeTitle}</title>
  <style>
    @page { margin: 20mm; }
    body {
      font-family: Georgia, 'Times New Roman', serif;
      color: #0f172a;
      line-height: 1.65;
      max-width: 720px;
      margin: 0 auto;
      padding: 12px;
    }
    h1.doc-title { font-family: system-ui, sans-serif; font-size: 24px; margin-bottom: 18px; border-bottom: 1px solid #cbd5e1; padding-bottom: 10px; }
    h1, h2, h3 { font-family: system-ui, sans-serif; margin-top: 20px; margin-bottom: 8px; color: #0f172a; }
    p { margin: 0 0 12px 0; font-size: 14px; }
    ul, ol { margin: 0 0 14px 20px; font-size: 14px; }
    li { margin-bottom: 6px; }
    code { background: #f1f5f9; padding: 2px 5px; border-radius: 4px; font-size: 13px; }
  </style>
</head>
<body>
  <h1 class="doc-title">${safeTitle}</h1>
  ${safeBody}
</body>
</html>`);
  doc.close();

  setTimeout(() => {
    try {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
    } finally {
      setTimeout(() => {
        if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
      }, 1000);
    }
  }, 150);
}
