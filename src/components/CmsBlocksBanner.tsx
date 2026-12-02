import { AlertTriangle, CheckCircle2, Info } from 'lucide-react';
import type { CmsBlockPage } from '../lib/cms-catalog';
import { useCms } from '../context/CmsContext';

interface CmsBlocksBannerProps {
  page: CmsBlockPage;
}

export function CmsBlocksBanner({ page }: CmsBlocksBannerProps) {
  const { blocksForPage } = useCms();
  const pageBlocks = blocksForPage(page);

  if (pageBlocks.length === 0) return null;

  return (
    <div className="space-y-3">
      {pageBlocks.map((block) => {
        const style =
          block.tone === 'success'
            ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-100'
            : block.tone === 'warning'
              ? 'border-amber-500/35 bg-amber-500/10 text-amber-100'
              : 'border-sky-500/35 bg-sky-500/10 text-sky-100';

        const titleColor =
          block.tone === 'success'
            ? 'text-emerald-300'
            : block.tone === 'warning'
              ? 'text-amber-300'
              : 'text-sky-300';

        return (
          <div
            key={block.id}
            className={`flex items-start gap-3 rounded-xl border p-4 ${style}`}
          >
            {block.tone === 'success' ? (
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
            ) : block.tone === 'warning' ? (
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
            ) : (
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-sky-400" />
            )}
            <div className="min-w-0 text-xs leading-relaxed">
              <div className={`font-semibold ${titleColor}`}>{block.title}</div>
              <p className="mt-0.5 whitespace-pre-line opacity-90">{block.body}</p>
            </div>
          </div>
        );
      })}
    </div>
  );
}
