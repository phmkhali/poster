"""Draws the app's own pixel font, five dots wide and seven tall, and writes src/ui/pixel.woff2.

Run: pip install fonttools brotli && python tools/font.py
Each glyph is seven rows from the top of a capital letter to the baseline, plus optional rows below it.
"""
from pathlib import Path

from fontTools.fontBuilder import FontBuilder
from fontTools.pens.ttGlyphPen import TTGlyphPen

DOT = 100  # a tenth of the font size, so 10, 15 and 20 px give whole or half pixels

GLYPHS = {
    'A': '.###. #...# #...# #...# ##### #...# #...#',
    'B': '####. #...# #...# ####. #...# #...# ####.',
    'C': '.###. #...# #.... #.... #.... #...# .###.',
    'D': '####. #...# #...# #...# #...# #...# ####.',
    'E': '##### #.... #.... ####. #.... #.... #####',
    'F': '##### #.... #.... ####. #.... #.... #....',
    'G': '.###. #...# #.... #.... #..## #...# .###.',
    'H': '#...# #...# #...# ##### #...# #...# #...#',
    'I': '### .#. .#. .#. .#. .#. ###',
    'J': '..### ....# ....# ....# ....# #...# .###.',
    'K': '#...# #..#. #.#.. ##... #.#.. #..#. #...#',
    'L': '#.... #.... #.... #.... #.... #.... #####',
    'M': '#...# ##.## #.#.# #.#.# #...# #...# #...#',
    'N': '#...# #...# ##..# #.#.# #..## #...# #...#',
    'O': '.###. #...# #...# #...# #...# #...# .###.',
    'P': '####. #...# #...# ####. #.... #.... #....',
    'Q': '.###. #...# #...# #...# #.#.# #..#. .##.#',
    'R': '####. #...# #...# ####. #...# #...# #...#',
    'S': '.###. #...# #.... .###. ....# #...# .###.',
    'T': '##### ..#.. ..#.. ..#.. ..#.. ..#.. ..#..',
    'U': '#...# #...# #...# #...# #...# #...# .###.',
    'V': '#...# #...# #...# #...# .#.#. .#.#. ..#..',
    'W': '#...# #...# #...# #.#.# #.#.# #.#.# .#.#.',
    'X': '#...# #...# .#.#. ..#.. .#.#. #...# #...#',
    'Y': '#...# #...# .#.#. .#.#. ..#.. ..#.. ..#..',
    'Z': '##### ....# ...#. ..#.. .#... #.... #####',
    'a': '..... ..... .###. ....# .#### #...# .####',
    'b': '#.... #.... ####. #...# #...# #...# ####.',
    'c': '..... ..... .###. #...# #.... #...# .###.',
    'd': '....# ....# .#### #...# #...# #...# .####',
    'e': '..... ..... .###. #...# ##### #.... .###.',
    'f': '..## .#.. ###. .#.. .#.. .#.. .#..',
    'g': '..... ..... .#### #...# #...# #...# .#### ....# .###.',
    'h': '#.... #.... ####. #...# #...# #...# #...#',
    'i': '# . # # # # #',
    'j': '..# ... ..# ..# ..# ..# ..# ..# ##.',
    'k': '#... #... #..# #.#. ##.. #.#. #..#',
    'l': '#. #. #. #. #. #. .#',
    'm': '..... ..... ##.#. #.#.# #.#.# #.#.# #.#.#',
    'n': '..... ..... ####. #...# #...# #...# #...#',
    'o': '..... ..... .###. #...# #...# #...# .###.',
    'p': '..... ..... ####. #...# #...# #...# ####. #.... #....',
    'q': '..... ..... .#### #...# #...# #...# .#### ....# ....#',
    'r': '.... .... #.## ##.. #... #... #...',
    's': '..... ..... .#### #.... .###. ....# ####.',
    't': '.#.. .#.. ###. .#.. .#.. .#.. ..##',
    'u': '..... ..... #...# #...# #...# #...# .####',
    'v': '..... ..... #...# #...# #...# .#.#. ..#..',
    'w': '..... ..... #...# #.#.# #.#.# #.#.# .#.#.',
    'x': '..... ..... #...# .#.#. ..#.. .#.#. #...#',
    'y': '..... ..... #...# #...# #...# #...# .#### ....# .###.',
    'z': '..... ..... ##### ...#. ..#.. .#... #####',
    '0': '.###. #...# #...# #...# #...# #...# .###.',
    '1': '..#.. .##.. ..#.. ..#.. ..#.. ..#.. .###.',
    '2': '.###. #...# ....# ...#. ..#.. .#... #####',
    '3': '.###. #...# ....# ..##. ....# #...# .###.',
    '4': '...#. ..##. .#.#. #..#. ##### ...#. ...#.',
    '5': '##### #.... ####. ....# ....# #...# .###.',
    '6': '.###. #...# #.... ####. #...# #...# .###.',
    '7': '##### ....# ...#. ...#. ..#.. ..#.. ..#..',
    '8': '.###. #...# #...# .###. #...# #...# .###.',
    '9': '.###. #...# #...# .#### ....# #...# .###.',
    '!': '# # # # # . #',
    '?': '.###. #...# ....# ...#. ..#.. ..... ..#..',
    '$': '..#.. .#### #.#.. .###. ..#.# ####. ..#..',
    '.': '. . . . . . #',
    ',': '.. .. .. .. .. .. .# .# #.',
    ':': '. . # . . . #',
    ';': '.. .. .# .. .. .. .# .# #.',
    "'": '# # . . . . .',
    '’': '.# .# #. .. .. .. ..',
    '‘': '.# #. #. .. .. .. ..',
    '"': '#.# #.# ... ... ... ... ...',
    '“': '.#.# #.#. #.#. .... .... .... ....',
    '”': '.#.# .#.# #.#. .... .... .... ....',
    '-': '... ... ... ### ... ... ...',
    '–': '.... .... .... #### .... .... ....',
    '—': '..... ..... ..... ##### ..... ..... .....',
    '_': '..... ..... ..... ..... ..... ..... ..... #####',
    '/': '...# ...# ..#. ..#. .#.. #... #...',
    '(': '.# #. #. #. #. #. .#',
    ')': '#. .# .# .# .# .# #.',
    '[': '## #. #. #. #. #. ##',
    ']': '## .# .# .# .# .# ##',
    '+': '..... ..#.. ..#.. ##### ..#.. ..#.. .....',
    '=': '.... .... #### .... #### .... ....',
    '*': '..... .#.#. ..#.. ##### ..#.. .#.#. .....',
    '%': '##..# ##..# ...#. ..#.. .#... #..## #..##',
    '&': '.##.. #..#. #..#. .##.. #.#.# #..#. .##.#',
    '#': '.#.#. .#.#. ##### .#.#. ##### .#.#. .#.#.',
    '@': '.###. #...# #.### #.#.# #.### #.... .###.',
    '<': '...# ..#. .#.. #... .#.. ..#. ...#',
    '>': '#... .#.. ..#. ...# ..#. .#.. #...',
    '…': '..... ..... ..... ..... ..... ..... #.#.#',
    '·': '. . . # . . .',
    '×': '..... ..... #...# .#.#. ..#.. .#.#. #...#',
    'ß': '.##. #..# #..# #.#. #..# #..# #.#.',
    'ı': '. . # # # # #',
}
# Marks sit above the letter: two rows over a capital, inside the two free rows over a small letter.
MARKS = {'\u0308': ['.#.#.'], '\u0301': ['...#.', '..#..'], '\u0300': ['.#...', '..#..'], '\u0302': ['..#..', '.#.#.'], '\u0303': ['.##.#', '#..#.']}
ACCENTED = 'ÄÖÜäöüÉÈÊéèêÁÀÂáàâÍÓÒÔóòôÚÙÛúùûÑñÇç'


def shapes():
    """Every character as (rows, height of the first row in dots)."""
    import unicodedata
    out = {c: (g.split(' '), 7) for c, g in GLYPHS.items()}
    for c in ACCENTED:
        base, mark = unicodedata.normalize('NFD', c)
        rows, width = GLYPHS[base].split(' '), len(GLYPHS[base].split(' ')[0])
        if mark == '\u0327':
            out[c] = (rows + ['..#..', '.#...'], 7)
            continue
        over = [r if width == 5 else r[1:1 + width] for r in MARKS[mark]]
        if base.isupper():
            out[c] = (over + ['.' * width] + rows, 7 + len(over) + 1)
        else:
            body = rows[2:]
            out[c] = (over + ['.' * width] + body, 5 + 1 + len(over))
    return out


def outline(rows, top):
    """Joins neighbouring dots of a row into one box, and equal boxes of following rows into a taller one."""
    boxes, still = [], {}
    for j, row in enumerate(rows + ['']):
        runs, i = [], 0
        while i < len(row):
            if row[i] == '#':
                start = i
                while i < len(row) and row[i] == '#':
                    i += 1
                runs.append((start, i))
            else:
                i += 1
        for run in [r for r in still if r not in runs]:
            boxes.append((run[0], top - j, run[1], top - still.pop(run)))
        for run in runs:
            still.setdefault(run, j)
    pen = TTGlyphPen(None)
    for x0, y0, x1, y1 in boxes:
        pen.moveTo((x0 * DOT, y0 * DOT))
        pen.lineTo((x0 * DOT, y1 * DOT))
        pen.lineTo((x1 * DOT, y1 * DOT))
        pen.lineTo((x1 * DOT, y0 * DOT))
        pen.closePath()
    return pen.glyph()


def main():
    chars = shapes()
    for c, (rows, _) in chars.items():
        assert len({len(r) for r in rows}) == 1, f'{c} has uneven rows'
    names = {c: f'uni{ord(c):04X}' for c in chars}
    order = ['.notdef', 'space', *names.values()]
    glyphs = {'.notdef': outline(['#####'] * 7, 7), 'space': TTGlyphPen(None).glyph()}
    metrics = {'.notdef': (600, 0), 'space': (400, 0)}
    for c, (rows, top) in chars.items():
        glyphs[names[c]] = outline(rows, top)
        left = min(r.index('#') for r in rows if '#' in r)
        metrics[names[c]] = ((len(rows[0]) + 1) * DOT, left * DOT)
    font = FontBuilder(1000, isTTF=True)
    font.setupGlyphOrder(order)
    font.setupCharacterMap({0x20: 'space', 0xA0: 'space', **{ord(c): n for c, n in names.items()}})
    font.setupGlyf(glyphs)
    font.setupHorizontalMetrics(metrics)
    font.setupHorizontalHeader(ascent=900, descent=-300)
    font.setupNameTable({'familyName': 'POSTer Pixel', 'styleName': 'Regular'})
    font.setupOS2(sTypoAscender=900, sTypoDescender=-300, sTypoLineGap=0, usWinAscent=1000, usWinDescent=300, sCapHeight=700, sxHeight=500)
    font.setupPost()
    font.font['head'].created = font.font['head'].modified = 0
    font.font.recalcTimestamp = False
    font.font.flavor = 'woff2'
    target = Path(__file__).parent.parent / 'src/ui/pixel.woff2'
    font.save(target)
    print(target.name, target.stat().st_size, 'bytes', len(chars), 'characters')


main()
