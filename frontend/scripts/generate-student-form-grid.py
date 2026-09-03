#!/usr/bin/env python3
"""Regenerate frontend/src/utils/studentFormGrid.js from the official Word
template (frontend/public/Students.docx).

Reproduces the docx 19-column merged table verbatim (labels keep the
template's original spelling) and stamps %%TOKEN%% placeholders into the
value cells that the print page fills from the Student record.

Usage:  python3 frontend/scripts/generate-student-form-grid.py
"""
import html
import sys
import zipfile
from pathlib import Path
from xml.etree import ElementTree as ET

W = '{http://schemas.openxmlformats.org/wordprocessingml/2006/main}'
ROOT = Path(__file__).resolve().parents[1]
SRC = ROOT / 'public' / 'Students.docx'
OUT = ROOT / 'src' / 'utils' / 'studentFormGrid.js'

if not SRC.exists():
    sys.exit(f'Template not found: {SRC}')

z = zipfile.ZipFile(SRC)
root = ET.fromstring(z.read('word/document.xml'))
body = root.find(W + 'body')
tbl = body.find(W + 'tbl')
COLS = [int(c.get(W + 'w')) for c in tbl.find(W + 'tblGrid').findall(W + 'gridCol')]
N = len(COLS)
TOTAL = sum(COLS)


def mm(tw):
    return round(tw * 25.4 / 1440, 2)


rows = []
for tr in tbl.findall(W + 'tr'):
    cells = []
    for tc in tr.findall(W + 'tc'):
        tcPr = tc.find(W + 'tcPr')
        cs, v = 1, None
        if tcPr is not None:
            gs = tcPr.find(W + 'gridSpan')
            if gs is not None:
                cs = int(gs.get(W + 'val'))
            vm = tcPr.find(W + 'vMerge')
            if vm is not None:
                v = vm.get(W + 'val', 'continue')
        txt = [''.join(x.text or '' for x in p.iter(W + 't')) for p in tc.findall(W + 'p')]
        cells.append({'cs': cs, 'v': v, 'txt': txt})
    rows.append(cells)

ROW_H = []
for tr in tbl.findall(W + 'tr'):
    trPr = tr.find(W + 'trPr')
    h = None
    if trPr is not None:
        th = trPr.find(W + 'trHeight')
        if th is not None:
            h = int(th.get(W + 'val'))
    ROW_H.append(h)

offs = []
for cells in rows:
    o, cur = [], 0
    for c in cells:
        o.append(cur)
        cur += c['cs']
    offs.append(o)

spans = {}
for ri, cells in enumerate(rows):
    for ci, c in enumerate(cells):
        if c['v'] == 'restart':
            start = offs[ri][ci]
            span = 1
            for r2 in range(ri + 1, len(rows)):
                if not any(c2['v'] == 'continue' and offs[r2][i] == start
                           for i, c2 in enumerate(rows[r2])):
                    break
                span += 1
            spans[(ri, ci)] = span

# Value cells the app fills, keyed by (row, cell ordinal in XML order)
T = {
    1: {1: 'NAME', 2: 'SURNAME', 3: 'FATHER', 4: 'GRANDFATHER'},
    2: {1: 'NAME_EN', 2: 'SURNAME_EN', 3: 'FATHER_EN', 4: 'GRANDFATHER_EN'},
    3: {1: 'EMAIL', 3: 'WHATSAPP'},
    4: {1: 'PROVINCE_DARI', 3: 'PROVINCE_ENGLISH', 5: 'DEGREE_FIELD'},
    5: {1: 'BIRTHPLACE_DARI', 3: 'BIRTHPLACE_ENGLISH', 5: 'ADMISSION_YEAR'},
    6: {5: 'CONCOURS'},
    8: {1: 'BIRTH_S_YEAR', 2: 'BIRTH_S_MONTH', 3: 'BIRTH_S_DAY',
        5: 'BIRTH_G_YEAR', 6: 'BIRTH_G_MONTH', 7: 'BIRTH_G_DAY'},
    10: {1: 'TAZKIRA_SERIAL', 2: 'TAZKIRA_VOL', 3: 'TAZKIRA_PAGE', 4: 'TAZKIRA_NO'},
    11: {1: 'BACHELOR_INFO', 3: 'MASTER_INFO'},
    12: {2: 'PERM_PROV', 5: 'CURR_PROV'},
    13: {2: 'PERM_DIST', 5: 'CURR_DIST'},
    14: {2: 'PERM_VILLAGE', 5: 'CURR_VILLAGE'},
    15: {1: 'JOB_TITLE', 3: 'WORKPLACE', 5: 'MINISTRY'},
    16: {1: 'EMERG_NAME', 3: 'EMERG_JOB', 5: 'EMERG_OFFICE'},
    17: {1: 'EMERG_PHONE'},
}

out_rows = []
for ri, cells in enumerate(rows):
    blocked = [False] * N
    for ci, c in enumerate(cells):
        if c['v'] == 'continue':
            for x in range(offs[ri][ci], offs[ri][ci] + c['cs']):
                blocked[x] = True
    used = [False] * N
    tds = []
    for ci, c in enumerate(cells):
        if c['v'] == 'continue':
            continue
        start = offs[ri][ci]
        for x in range(start, start + c['cs']):
            used[x] = True
        span = spans.get((ri, ci), 1)
        rs = f' rowspan="{span}"' if span > 1 else ''
        hgt = f' style="height:{mm(ROW_H[ri])}mm"' if ROW_H[ri] else ''
        txt = ''.join(c['txt']).strip()
        if txt == 'عکس':
            inner = '<div class="ph-label">عکس</div><div class="ph-slot">%%PHOTO%%</div>'
            cls = 'photo'
        elif ci in T.get(ri, {}):
            inner = f'<span class="fval">%%{T[ri][ci]}%%</span>'
            cls = 'val'
        elif txt:
            inner = html.escape(txt)
            cls = 'lab'
        else:
            inner = '&nbsp;'
            cls = 'empty'
        tds.append(f'<td{rs} colspan="{c["cs"]}" class="{cls}"{hgt}>{inner}</td>')
    gaps = [x for x in range(N) if not used[x] and not blocked[x]]
    if gaps:
        merged = []
        cur = [gaps[0]]
        for x in gaps[1:]:
            if x == cur[-1] + 1:
                cur.append(x)
            else:
                merged.append(cur)
                cur = [x]
        merged.append(cur)
        hgt = f' style="height:{mm(ROW_H[ri])}mm"' if ROW_H[ri] else ''
        for seg in merged:
            tds.append(f'<td colspan="{len(seg)}" class="pad"{hgt}></td>')
    cover = blocked[:]
    for x in range(N):
        if used[x]:
            cover[x] = True
    if not all(cover):
        sys.exit(f'Row {ri} has uncovered grid columns — template changed?')
    out_rows.append('<tr>' + ''.join(tds) + '</tr>')

colgroup = '<colgroup>' + ''.join(f'<col style="width:{round(c / TOTAL * 100, 3)}%"/>' for c in COLS) + '</colgroup>'
TABLE_HTML = f'<table class="sf-grid">{colgroup}<tbody>' + '\n'.join(out_rows) + '</tbody></table>'

paras_after = []
for el in body:
    if el.tag != W + 'p':
        continue
    t = ''.join(x.text or '' for x in el.iter(W + 't')).strip()
    if t:
        paras_after.append(t)

js = (
    '// AUTO-GENERATED from frontend/public/Students.docx — do not edit by hand.\n'
    '// Regenerate with: python3 frontend/scripts/generate-student-form-grid.py\n'
    '// Reproduces the docx 19-column merged grid verbatim (labels keep the\n'
    "// template's original spelling). Cells holding FILLED tokens are\n"
    '// populated at print time from the existing Student record.\n\n'
    'export const STUDENT_FORM_TABLE = `'
    + TABLE_HTML
    + '`\n\n'
    + 'export const STUDENT_FORM_PARAGRAPHS = ['
    + ',\n'.join(repr(s) for s in paras_after)
    + ']\n'
)

OUT.write_text(js, encoding='utf-8')
print('Wrote', OUT.relative_to(ROOT.parent), f'({len(rows)} rows, {N} cols)')
