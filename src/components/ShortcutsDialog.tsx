import type { DictKey, Translate } from '../lib/i18n';
import { Modal } from './ui';

const SHORTCUTS: [string[], DictKey][] = [
  [['←', '→'], 'kbSelect'],
  [['Enter', 'Space'], 'kbStart'],
  [['1–9', '0'], 'kbStart'],
  [['A'], 'kbRevealAll'],
  [['S'], 'kbShuffle'],
  [['N'], 'kbNew'],
  [['R'], 'kbReset'],
  [['E'], 'editRungs'],
  [['M'], 'soundOn'],
  [['F'], 'kbFull'],
  [['P'], 'kbParty'],
  [['?'], 'kbHelp'],
  [['Esc'], 'kbEsc'],
];

export function ShortcutsDialog({ open, onClose, t }: { open: boolean; onClose: () => void; t: Translate }) {
  return (
    <Modal open={open} onClose={onClose} title={t('shortcuts')} closeLabel={t('close')}>
      <dl className="divide-y divide-slate-900/5 dark:divide-white/10">
        {SHORTCUTS.map(([keys, label]) => (
          <div key={keys.join()} className="flex items-center justify-between gap-4 py-2.5">
            <dt className="text-sm text-slate-600 dark:text-slate-300">{label === 'soundOn' ? `${t('soundOn')} / ${t('soundOff')}` : t(label)}</dt>
            <dd className="flex gap-1">
              {keys.map((k) => (
                <kbd
                  key={k}
                  className="min-w-7 rounded-lg border border-slate-200 bg-white px-2 py-0.5 text-center text-xs font-semibold shadow-sm dark:border-white/15 dark:bg-white/10"
                >
                  {k}
                </kbd>
              ))}
            </dd>
          </div>
        ))}
      </dl>
    </Modal>
  );
}
