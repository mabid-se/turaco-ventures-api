import { describe, expect, it } from 'vitest';
import {
  cleanRichText,
  countImages,
  convertRichTextValue,
  isRichTextHtml,
  markdownToHtml,
  readableLength,
} from './rich-text.logic.js';

const PHOTO = 'https://images.turacoventures.com/destination/2026/naran.jpg';

describe('cleanRichText (spec M7-11)', () => {
  it('keeps the allowed blocks, marks, tables and photos as they are (AC-1)', () => {
    const html = [
      '<h2>Getting there</h2><h3>By road</h3>',
      '<p><strong>Bold</strong> <em>italic</em> <u>under</u> <s>struck</s><br></p>',
      '<blockquote><p>Note</p></blockquote><hr>',
      '<ul><li>One</li></ul><ol><li>Two</li></ol>',
      '<table><thead><tr><th>Day</th></tr></thead><tbody><tr><td colspan="2">Naran</td></tr></tbody></table>',
      `<img src="${PHOTO}" alt="Saif-ul-Malook">`,
    ].join('');

    expect(cleanRichText(html)).toEqual({ html, removed: 0 });
  });

  it('removes scripts, styles, handlers, iframes and unknown tags, keeping their text (AC-1)', () => {
    const { html, removed } = cleanRichText(
      '<p style="color:red" onclick="steal()">Hi <font>there</font></p><script>alert(1)</script>' +
        '<iframe src="https://evil.example"></iframe><form><input></form>',
    );

    expect(html).toBe('<p>Hi there</p>');
    expect(removed).toBeGreaterThan(0);
  });

  it('keeps http, https, mailto and tel links, opened safely, and drops other addresses (AC-2)', () => {
    expect(cleanRichText('<p><a href="https://naran.pk">Naran</a></p>').html).toBe(
      '<p><a href="https://naran.pk" target="_blank" rel="noopener noreferrer">Naran</a></p>',
    );
    expect(cleanRichText('<p><a href="tel:+923001234567">Call</a></p>').html).toContain(
      'href="tel:+923001234567"',
    );
    expect(cleanRichText('<p><a href="javascript:alert(1)">Click</a></p>').html).toBe(
      '<p><a target="_blank" rel="noopener noreferrer">Click</a></p>',
    );
  });

  it('keeps only https photos (AC-3)', () => {
    expect(cleanRichText('<p>A</p><img src="http://example.com/a.jpg" alt="x">').html).toBe(
      '<p>A</p>',
    );
    expect(cleanRichText('<img src="data:image/png;base64,AAAA">').html).toBe('');
  });

  it('keeps only the listed alignment, color and highlight classes (AC-4)', () => {
    expect(
      cleanRichText(
        '<p class="text-center evil"><span class="text-info bg-red-500">Blue</span> ' +
          '<mark class="bg-primary/30">Mark</mark></p>',
      ).html,
    ).toBe(
      '<p class="text-center"><span class="text-info">Blue</span> <mark class="bg-primary/30">Mark</mark></p>',
    );
  });

  it('drops text colors too faint to read on a card (amber, glacier, ember)', () => {
    expect(
      cleanRichText(
        '<p><span class="text-primary">a</span><span class="text-accent">b</span><span class="text-warning">c</span></p>',
      ).html,
    ).toBe('<p><span>a</span><span>b</span><span>c</span></p>');
  });

  it('answers an empty string for markup with no text and no photo (AC-8)', () => {
    expect(cleanRichText('<p></p><p> <br></p>').html).toBe('');
    expect(cleanRichText(`<p><img src="${PHOTO}" alt=""></p>`).html).not.toBe('');
  });
});

describe('readableLength and countImages (spec M7-11 AC-3, AC-5)', () => {
  it('counts the characters a reader sees, not the tags', () => {
    expect(readableLength('<p><strong>Tea &amp; snacks</strong></p><p>at Naran</p>')).toBe(
      'Tea & snacks'.length + 'at Naran'.length,
    );
  });

  it('counts the photos', () => {
    expect(countImages(`<p>A</p><img src="${PHOTO}" alt=""><img src="${PHOTO}" alt="">`)).toBe(2);
  });
});

describe('markdownToHtml and isRichTextHtml (spec M7-11 AC-7)', () => {
  it('turns the old editor Markdown into the same HTML', () => {
    expect(
      markdownToHtml(
        '## Getting there\n\nTake the **N-15** via *Balakot*.\n\n- Jeep\n- [Map](https://maps.example.com)',
      ),
    ).toBe(
      '<h2>Getting there</h2><p>Take the <strong>N-15</strong> via <em>Balakot</em>.</p>' +
        '<ul><li>Jeep</li><li><a href="https://maps.example.com" target="_blank" rel="noopener noreferrer">Map</a></li></ul>',
    );
  });

  it('turns plain text into paragraphs, and headings outside 2 and 3 into 2 or 3', () => {
    expect(markdownToHtml('First line.\n\nSecond line.')).toBe(
      '<p>First line.</p><p>Second line.</p>',
    );
    expect(markdownToHtml('# Top\n\n#### Small')).toBe('<h2>Top</h2><h3>Small</h3>');
  });

  it('knows a value that is already HTML, so a second run changes nothing', () => {
    expect(isRichTextHtml('<p>Hi</p>')).toBe(true);
    expect(isRichTextHtml('  <h2>Hi</h2>')).toBe(true);
    expect(isRichTextHtml('## Hi')).toBe(false);
    expect(isRichTextHtml('Plain words')).toBe(false);
    expect(isRichTextHtml('')).toBe(false);
  });
});

describe('convertRichTextValue (spec M7-11 AC-7)', () => {
  it('converts Markdown and plain text, and leaves HTML and empty values alone', () => {
    expect(convertRichTextValue('Take the **N-15**.')).toBe(
      '<p>Take the <strong>N-15</strong>.</p>',
    );
    expect(convertRichTextValue('<p>Already HTML</p>')).toBeNull();
    expect(convertRichTextValue('')).toBeNull();
    expect(convertRichTextValue('   ')).toBeNull();
  });

  it('changes nothing on a second run', () => {
    const once = convertRichTextValue('## Plan\n\n- Day one')!;
    expect(convertRichTextValue(once)).toBeNull();
  });
});
