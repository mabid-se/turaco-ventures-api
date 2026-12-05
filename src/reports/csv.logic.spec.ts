import { CSV_BOM, toCsv } from './csv.logic.js';

describe('toCsv (M6-06 AC-8)', () => {
  it('writes plain cells and numbers, lines ending in CRLF', () => {
    expect(
      toCsv([
        ['Trip run', 'Spent'],
        ['Hunza Valley', 35_000],
        ['Skardu', -12_000],
      ]),
    ).toBe('Trip run,Spent\r\nHunza Valley,35000\r\nSkardu,-12000\r\n');
  });

  it('quotes commas and quotes; blocks formulas', () => {
    expect(toCsv([['Khan, Ali "Sons"', 'Line one\nLine two']])).toBe(
      '"Khan, Ali ""Sons""","Line one\nLine two"\r\n',
    );
    expect(toCsv([['=HYPERLINK("x")', '+92 300', '-trip', '@sum', '\tTab']])).toBe(
      `"'=HYPERLINK(""x"")",'+92 300,'-trip,'@sum,'\tTab\r\n`,
    );
  });

  it('writes null as an empty cell', () => {
    expect(toCsv([['Swat', null, 0]])).toBe('Swat,,0\r\n');
  });

  it('starts files with a byte order mark for Excel', () => {
    expect(CSV_BOM).toBe('﻿');
  });
});
