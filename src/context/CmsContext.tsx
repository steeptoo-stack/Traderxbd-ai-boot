import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { buildDefaultCmsMap, type CmsBlockPage } from '../lib/cms-catalog';

export interface CmsBlockItem {
  id: number;
  title: string;
  body: string;
  page: string;
  tone: 'info' | 'success' | 'warning';
}

interface CmsContextValue {
  content: Record<string, string>;
  blocks: CmsBlockItem[];
  version: number;
  t: (key: string, vars?: Record<string, string | number>) => string;
  blocksForPage: (page: CmsBlockPage) => CmsBlockItem[];
  refreshCms: () => Promise<void>;
}

const DEFAULT_MAP = buildDefaultCmsMap();

const CmsContext = createContext<CmsContextValue>({
  content: DEFAULT_MAP,
  blocks: [],
  version: 0,
  t: (key, vars) => interpolate(DEFAULT_MAP[key] ?? '', vars),
  blocksForPage: () => [],
  refreshCms: async () => {},
});

function interpolate(
  template: string,
  vars?: Record<string, string | number>
): string {
  if (!vars) return template;
  let result = template;
  for (const [k, v] of Object.entries(vars)) {
    result = result.split(`{${k}}`).join(String(v));
  }
  return result;
}

export function CmsProvider({ children }: { children: ReactNode }) {
  const [content, setContent] = useState<Record<string, string>>(DEFAULT_MAP);
  const [blocks, setBlocks] = useState<CmsBlockItem[]>([]);
  const [version, setVersion] = useState<number>(0);

  const refreshCms = useCallback(async () => {
    try {
      const res = await fetch('/api/cms/published', { cache: 'no-store' });
      if (!res.ok) return;
      const json = await res.json();
      if (json && typeof json.content === 'object' && json.content !== null) {
        setContent({ ...DEFAULT_MAP, ...json.content });
      }
      if (Array.isArray(json?.blocks)) {
        setBlocks(json.blocks);
      }
      if (typeof json?.version === 'number') {
        setVersion(json.version);
      }
    } catch {
      // Safe fallback to existing content/defaults
    }
  }, []);

  useEffect(() => {
    refreshCms();
    const onLocalCmsUpdate = () => {
      refreshCms();
    };
    window.addEventListener('traderxbd:cms-updated', onLocalCmsUpdate);
    return () => {
      window.removeEventListener('traderxbd:cms-updated', onLocalCmsUpdate);
    };
  }, [refreshCms]);

  useEffect(() => {
    const title = content['brand.pageTitle'] || DEFAULT_MAP['brand.pageTitle'];
    if (typeof document !== 'undefined' && title) {
      document.title = title;
    }
  }, [content]);

  const t = useCallback(
    (key: string, vars?: Record<string, string | number>) => {
      const raw = content[key] ?? DEFAULT_MAP[key] ?? '';
      return interpolate(raw, vars);
    },
    [content]
  );

  const blocksForPage = useCallback(
    (page: CmsBlockPage) => blocks.filter((b) => b.page === page),
    [blocks]
  );

  const value = useMemo<CmsContextValue>(
    () => ({
      content,
      blocks,
      version,
      t,
      blocksForPage,
      refreshCms,
    }),
    [content, blocks, version, t, blocksForPage, refreshCms]
  );

  return <CmsContext.Provider value={value}>{children}</CmsContext.Provider>;
}

export function useCms(): CmsContextValue {
  return useContext(CmsContext);
}
