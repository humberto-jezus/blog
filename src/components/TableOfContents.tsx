import React, { useEffect, useState } from 'react';
import { useI18n } from '../contexts/I18nContext';

interface TocItem {
  id: string;
  text: string;
  level: number;
}

interface TableOfContentsProps {
  contentKey: string;
}

export const TableOfContents: React.FC<TableOfContentsProps> = ({ contentKey }) => {
  const { language } = useI18n();
  const [items, setItems] = useState<TocItem[]>([]);
  const [activeId, setActiveId] = useState<string>('');

  useEffect(() => {
    const timer = setTimeout(() => {
      const container = document.getElementById('article-body-content');
      if (!container) return;
      const headings = Array.from(container.querySelectorAll('h2, h3')) as HTMLElement[];
      const toc: TocItem[] = headings.map((el, idx) => {
        if (!el.id) {
          el.id = `section-${idx}-${(el.textContent || '')
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, '-')
            .replace(/(^-|-$)/g, '')
            .slice(0, 40)}`;
        }
        return {
          id: el.id,
          text: el.textContent || '',
          level: el.tagName === 'H3' ? 3 : 2,
        };
      });
      setItems(toc);
      if (toc.length > 0) setActiveId(toc[0].id);
    }, 100);

    return () => clearTimeout(timer);
  }, [contentKey]);

  useEffect(() => {
    if (items.length === 0) return;
    const handleScroll = () => {
      let current = items[0].id;
      for (const item of items) {
        const el = document.getElementById(item.id);
        if (el) {
          const rect = el.getBoundingClientRect();
          if (rect.top <= 140) {
            current = item.id;
          }
        }
      }
      setActiveId(current);
    };
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, [items]);

  if (items.length < 2) return null;

  return (
    <aside className="hidden xl:block fixed left-6 top-28 w-60 max-h-[calc(100vh-9rem)] overflow-y-auto pr-2 z-20">
      <div className="text-xs font-bold uppercase tracking-wider text-gray-400 mb-3 pl-3">
        {language === 'en' ? 'On this page' : 'Neste artigo'}
      </div>
      <nav className="relative border-l-2 border-gray-200 ml-3 space-y-1">
        {items.map((item) => {
          const isActive = activeId === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                const el = document.getElementById(item.id);
                if (el) {
                  el.scrollIntoView({ behavior: 'smooth', block: 'start' });
                  setActiveId(item.id);
                }
              }}
              className={`relative block w-full text-left py-1.5 transition-all cursor-pointer ${
                item.level === 3 ? 'pl-6 text-xs' : 'pl-4 text-[13px]'
              } ${
                isActive
                  ? 'text-[#0067b8] font-bold'
                  : 'text-gray-500 hover:text-gray-900 font-medium'
              }`}
            >
              <span
                className={`absolute -left-[5px] top-1/2 -translate-y-1/2 w-2 h-2 rounded-full transition-all ${
                  isActive ? 'bg-[#0067b8] scale-125 ring-4 ring-blue-100' : 'bg-gray-300'
                }`}
              />
              <span className="line-clamp-2 leading-snug">{item.text}</span>
            </button>
          );
        })}
      </nav>
    </aside>
  );
};
