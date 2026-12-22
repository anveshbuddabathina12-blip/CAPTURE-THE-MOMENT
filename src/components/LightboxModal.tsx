import { useEffect } from 'react';
import { ChevronLeft, ChevronRight, Download, Link2, Trash2, X } from 'lucide-react';
import { SmartImage } from './SmartImage';

export interface LightboxSlide {
  id: string;
  title: string;
  subtitle: string;
  src: string;
  metaLine: string;
  caption?: string;
  s3Key?: string;
  downloadUrl?: string;
  expiresAt?: string;
  canManage?: boolean;
}

interface LightboxModalProps {
  slides: LightboxSlide[];
  activeIndex: number;
  onClose: () => void;
  onNavigate: (nextIndex: number) => void;
  onRefreshLink?: (id: string) => void;
  onDelete?: (id: string) => void;
}

export function LightboxModal({
  slides,
  activeIndex,
  onClose,
  onNavigate,
  onRefreshLink,
  onDelete,
}: LightboxModalProps) {
  const slide = slides[activeIndex];

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowRight' && slides.length > 1) {
        onNavigate((activeIndex + 1) % slides.length);
      }
      if (e.key === 'ArrowLeft' && slides.length > 1) {
        onNavigate((activeIndex - 1 + slides.length) % slides.length);
      }
    };
    window.addEventListener('keydown', handleKey);
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', handleKey);
      document.body.style.overflow = '';
    };
  }, [activeIndex, slides.length, onClose, onNavigate]);

  if (!slide) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={slide.title}
      className="fixed inset-0 z-50 bg-[#0D0D0F]/95 text-white flex flex-col"
    >
      {/* Top toolbar */}
      <div className="flex items-center justify-between px-6 py-4 border-b border-white/10">
        <div className="min-w-0 pr-4">
          <h3 className="text-base font-medium truncate">{slide.title}</h3>
          <p className="text-xs text-white/65 truncate">{slide.subtitle}</p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {slide.downloadUrl && (
            <a
              href={slide.downloadUrl}
              download
              className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-[#0D0D0F] bg-white rounded-md hover:bg-white/90 transition-colors whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              Download
            </a>
          )}
          {slide.canManage && onRefreshLink && (
            <button
              type="button"
              onClick={() => onRefreshLink(slide.id)}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-white/90 border border-white/20 rounded-md hover:bg-white/10 transition-colors whitespace-nowrap"
            >
              <Link2 className="w-3.5 h-3.5" aria-hidden="true" />
              Renew Link
            </button>
          )}
          {slide.canManage && onDelete && (
            <button
              type="button"
              onClick={() => onDelete(slide.id)}
              aria-label="Delete photo"
              className="inline-flex items-center justify-center w-9 h-9 text-white/80 border border-white/20 rounded-md hover:bg-red-500/20 hover:border-red-400/50 hover:text-red-200 transition-colors"
            >
              <Trash2 className="w-4 h-4" aria-hidden="true" />
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="Close viewer"
            className="inline-flex items-center justify-center w-9 h-9 text-white/90 border border-white/20 rounded-md hover:bg-white/10 transition-colors"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Main image stage */}
      <div className="relative flex-1 min-h-0 flex items-center justify-center p-4 md:p-8">
        {slides.length > 1 && (
          <button
            type="button"
            onClick={() => onNavigate((activeIndex - 1 + slides.length) % slides.length)}
            aria-label="Previous photo"
            className="absolute left-4 md:left-6 z-10 w-11 h-11 rounded-full bg-black/50 border border-white/15 flex items-center justify-center text-white hover:bg-black/80 transition-colors"
          >
            <ChevronLeft className="w-5 h-5" aria-hidden="true" />
          </button>
        )}

        <SmartImage
          src={slide.src}
          alt={slide.title}
          loading="eager"
          className="max-h-full max-w-full object-contain rounded-sm shadow-2xl"
        />

        {slides.length > 1 && (
          <button
            type="button"
            onClick={() => onNavigate((activeIndex + 1) % slides.length)}
            aria-label="Next photo"
            className="absolute right-4 md:right-6 z-10 w-11 h-11 rounded-full bg-black/50 border border-white/15 flex items-center justify-center text-white hover:bg-black/80 transition-colors"
          >
            <ChevronRight className="w-5 h-5" aria-hidden="true" />
          </button>
        )}
      </div>

      {/* Footer metadata */}
      <div className="px-6 py-4 border-t border-white/10 flex flex-col md:flex-row md:items-center md:justify-between gap-2 text-xs text-white/70">
        <div className="space-y-1 min-w-0">
          {slide.caption && <p className="text-white/90">{slide.caption}</p>}
          <p className="font-mono tabular-nums">{slide.metaLine}</p>
        </div>
        <div className="flex flex-col md:items-end gap-1 shrink-0 font-mono text-[11px] text-white/55">
          {slide.s3Key && <span className="truncate max-w-md">s3://{slide.s3Key}</span>}
          {slide.expiresAt && (
            <span>
              Signed URL valid until {new Date(slide.expiresAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
            </span>
          )}
          {slides.length > 1 && (
            <span className="tabular-nums">
              {activeIndex + 1} / {slides.length}
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
