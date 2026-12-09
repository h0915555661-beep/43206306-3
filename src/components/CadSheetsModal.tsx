import { useMemo, useState } from 'react';
import { FileDown, X, ZoomIn, ZoomOut } from 'lucide-react';
import { CAD_REFERENCE_SHEETS, type CadSheetRef } from '../data/roadProjectData';
import { LIGHTING_PDF_PATH } from '../data/streetLightsData';
import { MARKINGS_PDF_PATH } from '../data/roadMarkingsData';
import { DEMOLITION_PDF_PATH } from '../data/demolitionData';
import { DRAINAGE_PDF_PATH } from '../data/drainageData';

interface CadSheetsModalProps {
  open: boolean;
  onClose: () => void;
}

type CategoryFilter = '全部' | CadSheetRef['category'];

export function CadSheetsModal({ open, onClose }: CadSheetsModalProps) {
  const [category, setCategory] = useState<CategoryFilter>('全部');
  const [selectedId, setSelectedId] = useState<string>(CAD_REFERENCE_SHEETS[0].id);
  const [zoomed, setZoomed] = useState(false);

  const filtered = useMemo(() => {
    if (category === '全部') return CAD_REFERENCE_SHEETS;
    return CAD_REFERENCE_SHEETS.filter((s) => s.category === category);
  }, [category]);

  const activeSheet =
    CAD_REFERENCE_SHEETS.find((s) => s.id === selectedId) ?? filtered[0] ?? CAD_REFERENCE_SHEETS[0];

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="cad-modal-title"
      onClick={onClose}
    >
      <div
        className="flex h-[min(88vh,840px)] w-[min(1180px,96vw)] flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-4 border-b border-slate-200 px-5 py-3">
          <div className="min-w-0">
            <h2 id="cad-modal-title" className="text-sm font-semibold text-slate-900 truncate">
              原始工程設計圖面參照 · {activeSheet.title}
            </h2>
            <p className="text-xs text-slate-500 font-mono-tabular">
              {activeSheet.category} · 里程範圍 {activeSheet.range} · 共 {CAD_REFERENCE_SHEETS.length} 張圖面
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
            <a
              href={DRAINAGE_PDF_PATH}
              download="排水工程設計圖說_D-1-01_D-3-14.pdf"
              className="inline-flex items-center gap-1.5 rounded-lg border border-sky-300 bg-sky-50 px-2.5 py-1.5 text-xs font-medium text-sky-800 hover:bg-sky-100 transition-colors whitespace-nowrap"
            >
              <FileDown className="h-3.5 w-3.5" />
              排水工程 PDF (D-1-01~3-14)
            </a>
            <a
              href={DEMOLITION_PDF_PATH}
              download="拆除工程平面圖說_GR-1-01_GR-1-05.pdf"
              className="inline-flex items-center gap-1.5 rounded-lg border border-rose-300 bg-rose-50 px-2.5 py-1.5 text-xs font-medium text-rose-800 hover:bg-rose-100 transition-colors whitespace-nowrap"
            >
              <FileDown className="h-3.5 w-3.5" />
              拆除 PDF
            </a>
            <a
              href={MARKINGS_PDF_PATH}
              download="交通工程標線標誌圖說_T-1-01_T-2-08.pdf"
              className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-1.5 text-xs font-medium text-emerald-800 hover:bg-emerald-100 transition-colors whitespace-nowrap"
            >
              <FileDown className="h-3.5 w-3.5" />
              標線標誌 PDF (T-1-01~T-2-08)
            </a>
            <a
              href={LIGHTING_PDF_PATH}
              download="照明工程圖說_E-1-01_E-2-07.pdf"
              className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-medium text-amber-800 hover:bg-amber-100 transition-colors whitespace-nowrap"
            >
              <FileDown className="h-3.5 w-3.5" />
              照明工程圖 PDF (E-1-01~E-2-07)
            </a>
            <button
              type="button"
              onClick={() => setZoomed((z) => !z)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors"
            >
              {zoomed ? <ZoomOut className="h-3.5 w-3.5" /> : <ZoomIn className="h-3.5 w-3.5" />}
              {zoomed ? '符合視窗' : '放大檢視'}
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="關閉圖面檢視"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="flex min-h-0 flex-1">
          {/* Sheet Index List */}
          <aside className="flex w-64 shrink-0 flex-col border-r border-slate-200 bg-slate-50">
            <div className="flex flex-wrap gap-1 border-b border-slate-200 p-2.5">
              {(['全部', '座標與超高', '平面與縱斷面', '橫斷面圖', '排水工程', '標線與標誌', '拆除工程'] as const).map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategory(cat)}
                  className={`rounded-md px-2 py-1 text-xs font-medium transition-colors ${
                    category === cat
                      ? 'bg-blue-700 text-white'
                      : 'text-slate-600 hover:bg-slate-200/70 hover:text-slate-900'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
            <div className="flex-1 overflow-y-auto p-2 space-y-1">
              {filtered.map((sheet) => {
                const isSelected = sheet.id === activeSheet.id;
                return (
                  <button
                    key={sheet.id}
                    type="button"
                    onClick={() => setSelectedId(sheet.id)}
                    className={`w-full rounded-lg px-2.5 py-2 text-left transition-colors ${
                      isSelected
                        ? 'bg-white text-blue-700 shadow-sm ring-1 ring-blue-200'
                        : 'text-slate-700 hover:bg-white/70'
                    }`}
                  >
                    <div className="text-xs font-medium truncate">{sheet.title}</div>
                    <div className="mt-0.5 text-[11px] text-slate-500 font-mono-tabular">
                      {sheet.range}
                    </div>
                  </button>
                );
              })}
            </div>
          </aside>

          {/* CAD Sheet Canvas */}
          <div className="flex-1 overflow-auto bg-slate-100 p-4">
            <img
              src={activeSheet.src}
              alt={activeSheet.title}
              referrerPolicy="no-referrer"
              className={`mx-auto rounded border border-slate-300 bg-white shadow-sm ${
                zoomed ? 'w-[175%] max-w-none' : 'max-h-full max-w-full object-contain'
              }`}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
