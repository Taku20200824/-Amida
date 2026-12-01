import { useCallback, useEffect, useMemo, useState } from 'react';
import { makeT } from '../lib/i18n';
import { KEYS, readJSON, sanitizeSettings, writeJSON } from '../lib/storage';
import type { Settings } from '../lib/types';

export function useSettings() {
  const [settings, setSettings] = useState<Settings>(() => sanitizeSettings(readJSON(KEYS.settings)));

  useEffect(() => writeJSON(KEYS.settings, settings), [settings]);

  // Theme application (with live system-preference tracking).
  useEffect(() => {
    const mq = matchMedia('(prefers-color-scheme: dark)');
    const apply = () => {
      const dark = settings.theme === 'dark' || (settings.theme === 'system' && mq.matches);
      document.documentElement.classList.toggle('dark', dark);
      document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#0b0b14' : '#f8fafc');
    };
    apply();
    mq.addEventListener('change', apply);
    return () => mq.removeEventListener('change', apply);
  }, [settings.theme]);

  useEffect(() => {
    document.documentElement.lang = settings.lang;
  }, [settings.lang]);

  const update = useCallback((patch: Partial<Settings>) => setSettings((s) => ({ ...s, ...patch })), []);
  const t = useMemo(() => makeT(settings.lang), [settings.lang]);

  return { settings, update, t };
}

export const isDarkNow = () => document.documentElement.classList.contains('dark');
