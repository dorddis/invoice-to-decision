import type { PDFDocumentProxy } from 'pdfjs-dist';
import { useEffect, useRef, useState } from 'react';
import { renderPage } from '../core/read';
import { fieldLabel } from './Fields';
import type { Field, FieldKey, Invoice } from '../core/types';

interface Props {
  pdf: PDFDocumentProxy;
  angles: number[];
  invoice: Invoice | null;
  marked: FieldKey[];
  onPick?: (key: FieldKey) => void;
}

export function PageView({ pdf, angles, invoice, marked, onPick }: Props) {
  return (
    <div className="pages">
      {Array.from({ length: pdf.numPages }, (_, i) => (
        <PdfPage key={i} pdf={pdf} number={i + 1} angle={angles[i] ?? 0} invoice={invoice} marked={marked} onPick={onPick} />
      ))}
    </div>
  );
}

function PdfPage({ pdf, number, angle, invoice, marked, onPick }: Omit<Props, 'angles'> & { number: number; angle: number }) {
  const holder = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);

  useEffect(() => {
    let current = true;
    void pdf
      .getPage(number)
      .then(async (page) => {
        const { width, height } = page.getViewport({ scale: 1 });
        const canvas = await renderPage(page, 2, angle);
        if (!current) return;
        setSize({ w: width, h: height });
        canvas.setAttribute('role', 'img');
        canvas.setAttribute('aria-label', `Page ${number} of the invoice`);
        holder.current?.replaceChildren(canvas);
      })
      .catch(() => undefined);
    return () => {
      current = false;
    };
  }, [pdf, number, angle]);

  const fields = (Object.entries(invoice?.fields ?? {}) as [FieldKey, Field | undefined][]).flatMap(([key, field]) => (field ? [{ key, field }] : []));
  return (
    <div className="page" style={size ? { aspectRatio: `${size.w} / ${size.h}` } : undefined}>
      <div ref={holder} />
      <div>
        {size &&
          fields.flatMap(({ key, field }) =>
            field.boxes
              .filter((b) => b.page === number)
              .map((b, i) => (
                <button
                  key={`${key}${i}`}
                  type="button"
                  className="mark"
                  data-marked={marked.includes(key)}
                  data-sure={field.sure}
                  aria-label={`${fieldLabel(key)}: ${field.value}`}
                  title={fieldLabel(key)}
                  onClick={() => onPick?.(key)}
                  style={{
                    left: `${((b.x - 3) / size.w) * 100}%`,
                    top: `${((b.y - 2) / size.h) * 100}%`,
                    width: `${((b.w + 6) / size.w) * 100}%`,
                    height: `${((b.h + 4) / size.h) * 100}%`,
                  }}
                />
              )),
          )}
      </div>
    </div>
  );
}
