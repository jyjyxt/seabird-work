import { useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { ChevronDown, ChevronUp, Search, X } from 'lucide-react';
import { useI18n } from './i18n';
import { findMatches, replaceMatches } from './findReplaceText';

type Props = { value: string; onChange: (value: string) => void; target: RefObject<HTMLTextAreaElement>; scope: string };

export default function FindReplace({ value, onChange, target, scope }: Props) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [replacement, setReplacement] = useState('');
  const [matchCase, setMatchCase] = useState(false);
  const [index, setIndex] = useState(0);
  const container = useRef<HTMLDivElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const matches = useMemo(() => findMatches(value, query, matchCase), [value, query, matchCase]);
  const current = matches.length ? Math.min(index, matches.length - 1) : 0;
  const show = () => { setOpen(true); requestAnimationFrame(() => { search.current?.focus(); search.current?.select(); }); };
  const close = () => { setOpen(false); target.current?.focus(); };
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && !event.altKey && event.key.toLowerCase() === 'f' && (document.activeElement === target.current || container.current?.contains(document.activeElement))) {
        event.preventDefault(); show();
      }
      if (open && event.key === 'Escape' && document.activeElement === target.current) {
        event.preventDefault(); setOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [target, open]);
  const select = (position: number, items = matches) => {
    if (!items.length) return;
    const next = (position + items.length) % items.length;
    setIndex(next);
    requestAnimationFrame(() => { target.current?.focus(); target.current?.setSelectionRange(items[next].start, items[next].end); });
  };
  const replaceOne = () => {
    const match = matches[current];
    if (!match) return;
    const updated = replaceMatches(value, [match], replacement);
    const nextMatches = findMatches(updated, query, matchCase);
    onChange(updated);
    const next = nextMatches.findIndex(item => item.start >= match.start + replacement.length);
    if (nextMatches.length) select(next === -1 ? 0 : next, nextMatches);
    else setIndex(0);
  };
  const replaceAll = () => {
    if (!matches.length) return;
    onChange(replaceMatches(value, matches, replacement));
    setIndex(0);
  };
  return <div ref={container} className="find-replace">
    <button type="button" className="find-replace-toggle" aria-expanded={open} onClick={() => open ? close() : show()}><Search size={14}/> {t('查找替换')}</button>
    {open && <div className="find-replace-panel" role="search" aria-label={t('查找替换：{0}', scope)} onKeyDown={event => { if (event.key === 'Escape') { event.preventDefault(); close(); } }}>
      <div className="find-replace-row"><input ref={search} aria-label={t('查找内容')} placeholder={t('查找内容')} value={query} onChange={event => { setQuery(event.target.value); setIndex(0); }} onKeyDown={event => { if (event.key === 'Enter') { event.preventDefault(); select(current + (event.shiftKey ? -1 : 1)); } }}/><span className="find-replace-count" role="status">{query ? matches.length ? `${current + 1} / ${matches.length}` : t('无结果') : '0 / 0'}</span><button type="button" title={t('上一个')} aria-label={t('上一个')} disabled={!matches.length} onClick={() => select(current - 1)}><ChevronUp size={15}/></button><button type="button" title={t('下一个')} aria-label={t('下一个')} disabled={!matches.length} onClick={() => select(current + 1)}><ChevronDown size={15}/></button><button type="button" title={t('关闭')} aria-label={t('关闭')} onClick={close}><X size={15}/></button></div>
      <div className="find-replace-row"><input aria-label={t('替换为')} placeholder={t('替换为')} value={replacement} onChange={event => setReplacement(event.target.value)}/><button type="button" className="find-replace-action" disabled={!matches.length} onClick={replaceOne}>{t('替换')}</button><button type="button" className="find-replace-action" disabled={!matches.length} onClick={replaceAll}>{t('全部替换')}</button></div>
      <label className="find-replace-case"><input type="checkbox" checked={matchCase} onChange={event => { setMatchCase(event.target.checked); setIndex(0); }}/>{t('区分大小写')}</label>
    </div>}
  </div>;
}
