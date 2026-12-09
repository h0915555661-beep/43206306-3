import { useState } from 'react';
import { Check, Copy, Download, X } from 'lucide-react';

interface KmlPreviewModalProps {
  open: boolean;
  filename: string;
  xml: string;
  placemarkCount: number;
  byteSize: number;
  onClose: () => void;
  onDownload: () => void;
}

export function KmlPreviewModal({
  open,
  filename,
  xml,
  placemarkCount,
  byteSize,
  onClose,
  onDownload,
}: KmlPreviewModalProps) {
  const [copied, setCopied] = useState(false);

  if (!open) return null;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(xml);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Fallback ignored if clipboard blocked
    }
  };

  const sizeKb = (byteSize / 1024).toFixed(1);
  // Display up to 420 lines directly in preview to keep DOM snappy while full XML is copied/downloaded
  const lines = xml.split('\n');
  const isTruncated = lines.length > 420;
  const previewText = isTruncated
    ? `${lines.slice(0, 420).join('\n')}\n\n<!-- ... 共 ${lines.length} 行，下載或複製取得完整 KML 2.2 檔案 ... -->`
    : xml;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="kml-modal-title"
      onClick={onClose}
    >
      <div
        className="flex h-[min(82vh,760px)] w-[min(920px,95vw)] flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-4 border-b border-slate-200 px-5 py-3.5">
          <div className="min-w-0">
            <h2 id="kml-modal-title" className="text-sm font-semibold text-slate-900 truncate">
              {filename}
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 font-mono-tabular">
              OGC KML 2.2 · {placemarkCount} Placemarks · {sizeKb} KB · {lines.length} 行
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap"
            >
              {copied ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
              {copied ? '已複製' : '複製 XML'}
            </button>
            <button
              type="button"
              onClick={onDownload}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-blue-800 transition-colors whitespace-nowrap"
            >
              <Download className="h-3.5 w-3.5" />
              下載 KML
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="關閉預覽"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-800 transition-colors"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-auto bg-slate-950 p-4">
          <pre className="text-[12px] leading-relaxed text-slate-200 font-mono-tabular whitespace-pre">
            {previewText}
          </pre>
        </div>
      </div>
    </div>
  );
}
