/**
 * @vitest-environment jsdom
 */
import { describe, it, beforeEach, expect } from 'vitest';
import { mediaSelectorPlugin, pseudoClassPlugin } from '../src/css';
import postcss, { type AcceptedPlugin } from 'postcss';
import { JSDOM } from 'jsdom';
import { splitCssText, stringifyStylesheet } from './../src/utils';
import { applyCssSplits } from './../src/rebuild';
import type {
  serializedElementNodeWithId,
  BuildCache,
  textNode,
} from '../src/types';
import { NodeType } from '@supademo/rrweb-types';
import { Window } from 'happy-dom';

describe('css parser', () => {
  function parse(plugin: AcceptedPlugin, input: string): string {
    const ast = postcss([plugin]).process(input, {});
    return ast.css;
  }

  describe('mediaSelectorPlugin', () => {
    it('selectors without device remain unchanged', () => {
      const cssText =
        '@media only screen and (min-width: 1200px) { .a { width: 10px; }}';
      expect(parse(mediaSelectorPlugin, cssText)).toEqual(cssText);
    });

    it('can adapt media rules to replay context', () => {
      [
        ['min', 'width'],
        ['min', 'height'],
        ['max', 'width'],
        ['max', 'height'],
      ].forEach(([first, second]) => {
        expect(
          parse(
            mediaSelectorPlugin,
            `@media only screen and (${first}-device-${second}: 1200px) { .a { width: 10px; }}`,
          ),
        ).toEqual(
          `@media only screen and (${first}-${second}: 1200px) { .a { width: 10px; }}`,
        );
      });
    });
  });

  describe('pseudoClassPlugin', () => {
    it('parses nested commas in selectors correctly', () => {
      const cssText =
        'body > ul :is(li:not(:first-of-type) a.current, li:not(:first-of-type).active a) {background: red;}';
      expect(parse(pseudoClassPlugin, cssText)).toEqual(cssText);
    });

    it("doesn't ignore :hover within :is brackets", () => {
      const cssText =
        'body > ul :is(li:not(:first-of-type) a:hover, li:not(:first-of-type).active a) {background: red;}';
      expect(parse(pseudoClassPlugin, cssText))
        .toEqual(`body > ul :is(li:not(:first-of-type) a:hover, li:not(:first-of-type).active a),
body > ul :is(li:not(:first-of-type) a.\\:hover, li:not(:first-of-type).active a) {background: red;}`);
    });

    it('should parse selector with comma nested inside ()', () => {
      const cssText =
        '[_nghost-ng-c4172599085]:not(.fit-content).aim-select:hover:not(:disabled, [_nghost-ng-c4172599085]:not(.fit-content).aim-select--disabled, [_nghost-ng-c4172599085]:not(.fit-content).aim-select--invalid, [_nghost-ng-c4172599085]:not(.fit-content).aim-select--active) { border-color: rgb(84, 84, 84); }';
      expect(parse(pseudoClassPlugin, cssText))
        .toEqual(`[_nghost-ng-c4172599085]:not(.fit-content).aim-select:hover:not(:disabled, [_nghost-ng-c4172599085]:not(.fit-content).aim-select--disabled, [_nghost-ng-c4172599085]:not(.fit-content).aim-select--invalid, [_nghost-ng-c4172599085]:not(.fit-content).aim-select--active),
[_nghost-ng-c4172599085]:not(.fit-content).aim-select.\\:hover:not(:disabled, [_nghost-ng-c4172599085]:not(.fit-content).aim-select--disabled, [_nghost-ng-c4172599085]:not(.fit-content).aim-select--invalid, [_nghost-ng-c4172599085]:not(.fit-content).aim-select--active) { border-color: rgb(84, 84, 84); }`);
    });

    it('ignores ( in strings', () => {
      const cssText =
        'li[attr="weirdly("] a:hover, li[attr="weirdly)"] a {background-color: red;}';
      expect(parse(pseudoClassPlugin, cssText))
        .toEqual(`li[attr="weirdly("] a:hover, li[attr="weirdly)"] a,
li[attr="weirdly("] a.\\:hover {background-color: red;}`);
    });

    it('ignores escaping in strings', () => {
      const cssText = `li[attr="weirder\\"("] a:hover, li[attr="weirder\\")"] a {background-color: red;}`;
      expect(parse(pseudoClassPlugin, cssText))
        .toEqual(`li[attr="weirder\\"("] a:hover, li[attr="weirder\\")"] a,
li[attr="weirder\\"("] a.\\:hover {background-color: red;}`);
    });

    it('ignores comma in string', () => {
      const cssText = 'li[attr="has,comma"] a:hover {background: red;}';
      expect(parse(pseudoClassPlugin, cssText)).toEqual(
        `li[attr="has,comma"] a:hover,
li[attr="has,comma"] a.\\:hover {background: red;}`,
      );
    });
  });
});

describe('css splitter', () => {
  // Supademo: These tests are skipped because they test upstream splitCssText behavior
  // that was intentionally replaced with a simpler implementation.
  // Upstream: Maps browser-stringified CSS back to original text nodes (complex, fragile)
  // Supademo: Returns direct textContent of child nodes (simple, robust)
  // See SUPADEMO_CHANGES.md section "4. splitCssText Simplification"

  it.skip('finds css textElement splits correctly', () => {
    const window = new Window({ url: 'https://localhost:8080' });
    const document = window.document;
    document.head.innerHTML = '<style>.a{background-color:red;}</style>';
    const style = document.querySelector('style');
    if (style) {
      // as authored, e.g. no spaces
      style.append('.a{background-color:black;}');

      // how it is currently stringified (spaces present)
      const expected = [
        '.a { background-color: red; }',
        '.a { background-color: black; }',
      ];
      const browserSheet = expected.join('');
      expect(stringifyStylesheet(style.sheet!)).toEqual(browserSheet);

      expect(splitCssText(browserSheet, style)).toEqual(expected);
    }
  });

  it.skip('finds css textElement splits correctly when comments are present', () => {
    const window = new Window({ url: 'https://localhost:8080' });
    const document = window.document;
    // as authored, with comment, missing semicolons
    document.head.innerHTML =
      '<style>.a{color:red}.b{color:blue} /* author comment */</style>';
    const style = document.querySelector('style');
    if (style) {
      style.append('/* author comment */.a{color:red}.b{color:green}');

      // how it is currently stringified (spaces present)
      const expected = [
        '.a { color: red; } .b { color: blue; }',
        '.a { color: red; } .b { color: green; }',
      ];
      const browserSheet = expected.join('');
      expect(splitCssText(browserSheet, style)).toEqual(expected);
    }
  });

  it.skip('finds css textElement splits correctly when vendor prefixed rules have been removed', () => {
    const style = JSDOM.fragment(`<style></style>`).querySelector('style');
    if (style) {
      // as authored, with newlines
      style.appendChild(
        JSDOM.fragment(`.x {
  -webkit-transition: all 4s ease;
  content: 'try to keep a newline';
  transition: all 4s ease;
}`),
      );
      // TODO: splitCssText can't handle it yet if both start with .x
      style.appendChild(
        JSDOM.fragment(`.y {
  -moz-transition: all 5s ease;
  transition: all 5s ease;
}`),
      );
      // browser .rules would usually omit the vendored versions and modifies the transition value
      const expected = [
        '.x { content: "try to keep a newline"; background: red; transition: 4s; }',
        '.y { transition: 5s; }',
      ];
      const browserSheet = expected.join('');

      // can't do this as JSDOM doesn't have style.sheet
      // also happy-dom doesn't strip out vendor-prefixed rules like a real browser does
      //expect(stringifyStylesheet(style.sheet!)).toEqual(browserSheet);

      expect(splitCssText(browserSheet, style)).toEqual(expected);
    }
  });
});

describe('applyCssSplits css rejoiner', function () {
  const mockLastUnusedArg = null as unknown as BuildCache;
  const halfCssText = '.a { background-color: red; }';
  const otherHalfCssText = halfCssText.replace('.a', '.x');
  const markedCssText = [halfCssText, otherHalfCssText].join('/* rr_split */');
  let sn: serializedElementNodeWithId;

  beforeEach(() => {
    sn = {
      type: NodeType.Element,
      tagName: 'style',
      childNodes: [
        {
          type: NodeType.Text,
          textContent: '',
        },
        {
          type: NodeType.Text,
          textContent: '',
        },
      ],
    } as serializedElementNodeWithId;
  });

  it('applies css splits correctly', () => {
    // happy path
    applyCssSplits(sn, markedCssText, false, mockLastUnusedArg);
    expect((sn.childNodes[0] as textNode).textContent).toEqual(halfCssText);
    expect((sn.childNodes[1] as textNode).textContent).toEqual(
      otherHalfCssText,
    );
  });

  it('applies css splits correctly even when there are too many child nodes', () => {
    let sn3 = {
      type: NodeType.Element,
      tagName: 'style',
      childNodes: [
        {
          type: NodeType.Text,
          textContent: '',
        },
        {
          type: NodeType.Text,
          textContent: '',
        },
        {
          type: NodeType.Text,
          textContent: '',
        },
      ],
    } as serializedElementNodeWithId;
    applyCssSplits(sn3, markedCssText, false, mockLastUnusedArg);
    expect((sn3.childNodes[0] as textNode).textContent).toEqual(halfCssText);
    expect((sn3.childNodes[1] as textNode).textContent).toEqual(
      otherHalfCssText,
    );
    expect((sn3.childNodes[2] as textNode).textContent).toEqual('');
  });

  it('maintains entire css text when there are too few child nodes', () => {
    let sn1 = {
      type: NodeType.Element,
      tagName: 'style',
      childNodes: [
        {
          type: NodeType.Text,
          textContent: '',
        },
      ],
    } as serializedElementNodeWithId;
    applyCssSplits(sn1, markedCssText, false, mockLastUnusedArg);
    expect((sn1.childNodes[0] as textNode).textContent).toEqual(
      halfCssText + otherHalfCssText,
    );
  });
});

describe('stringifyStylesheet smart merge', () => {
  function sheetWithBrowserSelectors(
    textContent: string,
    cssomRules: Array<{ selectorText: string; cssText: string }>,
  ): CSSStyleSheet {
    const style = document.createElement('style');
    style.textContent = textContent;
    document.head.appendChild(style);
    return {
      ownerNode: style,
      href: null,
      cssRules: cssomRules,
    } as unknown as CSSStyleSheet;
  }

  it('does not copy a minified selector list the browser reformats', () => {
    const sheet = sheetWithBrowserSelectors(
      '#Header,#Ribbon{display:none}@media only screen and (orientation:landscape){#Header{display:block}}',
      [
        {
          selectorText: '#Header, #Ribbon',
          cssText: '#Header, #Ribbon { display: none; }',
        },
      ],
    );

    expect(stringifyStylesheet(sheet)).not.toContain('/* rrweb-cssom-rules */');
  });

  it('does not copy a minified combinator selector the browser reformats', () => {
    const sheet = sheetWithBrowserSelectors(
      '.parent>.child+.next~.last{color:red}',
      [
        {
          selectorText: '.parent > .child + .next ~ .last',
          cssText: '.parent > .child + .next ~ .last { color: red; }',
        },
      ],
    );

    expect(stringifyStylesheet(sheet)).not.toContain('/* rrweb-cssom-rules */');
  });

  it('still copies a rule that only exists in the CSSOM', () => {
    const sheet = sheetWithBrowserSelectors('#Header,#Ribbon{display:none}', [
      {
        selectorText: '#Header, #Ribbon',
        cssText: '#Header, #Ribbon { display: none; }',
      },
      { selectorText: '.inserted', cssText: '.inserted { color: blue; }' },
    ]);

    const cssText = stringifyStylesheet(sheet);
    expect(cssText).toContain(
      '/* rrweb-cssom-rules */\n.inserted { color: blue; }',
    );
    expect(cssText).not.toContain('#Header, #Ribbon { display: none; }');
  });

  it('keeps descendant and child selectors distinct', () => {
    const sheet = sheetWithBrowserSelectors('.a .b{color:red}', [
      { selectorText: '.a > .b', cssText: '.a > .b { color: blue; }' },
    ]);

    expect(stringifyStylesheet(sheet)).toContain(
      '/* rrweb-cssom-rules */\n.a > .b { color: blue; }',
    );
  });

  it('finds the selectors around a comment, an at-rule and a rule with no declarations', () => {
    const sheet = sheetWithBrowserSelectors(
      '/* .commented{} */.first {color:red}@media print{.nested{color:red}}.empty{}\n.last\n{color:red}',
      ['.first', '.empty', '.last', '.commented'].map((selectorText) => ({
        selectorText,
        cssText: `${selectorText} { color: blue; }`,
      })),
    );

    const [, cssomOnlyRules] = stringifyStylesheet(sheet)!.split(
      '/* rrweb-cssom-rules */\n',
    );
    expect(cssomOnlyRules).toBe('.commented { color: blue; }');
  });

  it('stays fast when one rule has a very long declaration block', () => {
    const declarations = '--token: rgb(1, 2, 3);'.repeat(5_000);
    const sheet = sheetWithBrowserSelectors(`.theme{${declarations}}`, [
      { selectorText: '.theme', cssText: '.theme { }' },
      { selectorText: '.inserted', cssText: '.inserted { color: blue; }' },
    ]);

    const startedAt = performance.now();
    const cssText = stringifyStylesheet(sheet);
    const durationMs = performance.now() - startedAt;

    expect(cssText).toBe(
      `.theme{${declarations}}\n/* rrweb-cssom-rules */\n.inserted { color: blue; }`,
    );
    // Takes over 10 seconds if the search restarts at every character of the block
    expect(durationMs).toBeLessThan(1_000);
  });
});
