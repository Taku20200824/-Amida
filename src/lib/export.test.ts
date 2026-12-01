import { describe, expect, it } from 'vitest';
import { buildBoardSvg, csvField, toCsv } from './export';
import { computeOutcome, createConfig, createState, gameReducer } from './game';

describe('CSV', () => {
  it('escapes quotes, commas and newlines', () => {
    expect(csvField('a,b')).toBe('"a,b"');
    expect(csvField('say "hi"')).toBe('"say ""hi"""');
    expect(csvField('line\nbreak')).toBe('"line\nbreak"');
    expect(csvField('当たり')).toBe('当たり');
  });
  it('neutralises spreadsheet formulas', () => {
    expect(csvField('=1+1')).toBe("'=1+1");
    expect(csvField('@cmd')).toBe("'@cmd");
  });
  it('joins rows with CRLF', () => {
    expect(toCsv([['a', 'b'], ['c', 'd']])).toBe('a,b\r\nc,d');
  });
});

describe('board image SVG', () => {
  const theme = { bg: '#fff', fg: '#000', muted: '#888', line: '#ccc', card: '#eee' };
  it('escapes user text and hides unrevealed results', () => {
    const cfg = createConfig(3, 'ja', (i) => `P${i}`);
    cfg.participants[0].name = '<script>';
    let s = createState(cfg);
    const { resultOf } = computeOutcome(s);
    const hidden = buildBoardSvg(s, resultOf, true, 'T', theme).svg;
    expect(hidden).not.toContain('<script>');
    expect(hidden).toContain('&lt;script&gt;');
    expect(hidden).toContain('>?<');
    s = gameReducer(s, { type: 'startAll' });
    for (let i = 0; i < 3; i++) s = gameReducer(s, { type: 'finish', index: i });
    const shown = buildBoardSvg(s, resultOf, true, 'T', theme).svg;
    expect(shown).not.toContain('>?<');
    expect(shown.match(/<polyline/g)).toHaveLength(3);
  });
});
