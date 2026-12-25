/**
 * Embedded Persian webfont for the standalone print windows.
 *
 * Every printable form (officialForms, receivingDocumentsPrint,
 * studentFormPrint, participantsFormPrint, suggestionFormPrint,
 * commitmentFormPrint) is rendered by writing a complete HTML document into an
 * `about:blank` popup with `document.write()` (see openPrintWindow). That
 * document inherits NONE of the app's CSS, so it never received the
 * `@fontsource-variable/noto-sans-arabic` @font-face rules from index.css and
 * could only use fonts installed in the OS. The old
 * `'Segoe UI', Tahoma, …` stack therefore resolved to whatever fontconfig
 * substituted — DejaVu Sans on a stock Arch box — and "Save as PDF" embedded
 * that bare-bones Arabic face instead of the Noto Sans Arabic the UI uses.
 *
 * Shipping the woff2 from `public/fonts/` and declaring it here makes every
 * print window — and the PDF it saves — use the same face on every machine,
 * regardless of which fonts are installed.
 */

/** Absolute URL for a font file under `public/fonts/`. */
function fontUrl(file) {
  // Absolute URL: the print document is written into an about:blank popup, so
  // a root-relative path would resolve against the popup's own (empty) base.
  const origin =
    typeof window !== 'undefined' && window.location ? window.location.origin : 'http://localhost'
  const base = new URL(import.meta.env.BASE_URL || '/', origin)
  return new URL(`fonts/${file}`, base).href
}

/**
 * `@font-face` block for the two subsets the forms need (Arabic script +
 * Latin/digits). Interpolate it right after `<style>` in a print template.
 *
 * A function (not a constant) so the URL is resolved at print time from the
 * app's actual origin/base path — the templates are built in the browser.
 */
export function printFontCss() {
  return `
  @font-face {
    font-family: 'GPMS Print';
    font-style: normal;
    font-display: block;
    font-weight: 100 900;
    src: url('${fontUrl('noto-sans-arabic-arabic.woff2')}') format('woff2-variations');
    unicode-range: U+0600-06FF, U+0750-077F, U+0870-088E, U+0890-0891, U+0897-08E1, U+08E3-08FF, U+200C-200E, U+2010-2011, U+204F, U+2E41, U+FB50-FDFF, U+FE70-FE74, U+FE76-FEFC;
  }
  @font-face {
    font-family: 'GPMS Print';
    font-style: normal;
    font-display: block;
    font-weight: 100 900;
    src: url('${fontUrl('noto-sans-arabic-latin.woff2')}') format('woff2-variations');
    unicode-range: U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD;
  }
`
}

/**
 * Digit-only face for forms that must print Western Arabic numerals (0-9).
 * B Nazanin maps ASCII digits to Persian-shaped glyphs, so putting this face
 * first (restricted to U+0030-0039 by unicode-range) keeps the official
 * Arabic face for text while digits fall through to the bundled Latin subset.
 */
export function printDigitsFontCss() {
  return `
  @font-face {
    font-family: 'GPMS Print Digits';
    font-style: normal;
    font-display: block;
    font-weight: 100 900;
    src: url('${fontUrl('noto-sans-arabic-latin.woff2')}') format('woff2-variations');
    unicode-range: U+0030-0039;
  }
`
}

/** Noto Sans Arabic first — matches the app UI exactly. */
export const PRINT_FONT_STACK =
  "'GPMS Print', 'Noto Sans Arabic', 'Noto Naskh Arabic', 'Vazirmatn', Tahoma, 'Segoe UI', sans-serif"

/**
 * Same face, but keeps the ministry templates' B Nazanin preference: on a
 * machine that has B Nazanin the official paper look is preserved, everywhere
 * else the embedded font takes over instead of DejaVu Sans.
 */
export const PRINT_FONT_STACK_OFFICIAL =
  "'B Nazanin', 'IranNaskh', 'GPMS Print', 'Noto Sans Arabic', 'Noto Naskh Arabic', Tahoma, sans-serif"

/** Official stack with Western-digit glyphs (0-9) forced before B Nazanin. */
export const PRINT_FONT_STACK_OFFICIAL_WESTERN_DIGITS =
  `'GPMS Print Digits', ${PRINT_FONT_STACK_OFFICIAL}`
