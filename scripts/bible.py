"""Import the pinned eBible verse text archives used by the offline reader."""
import hashlib
import json
import sys
import zipfile
from pathlib import Path

EDITIONS = {
    "spaRV1909": ("f0b20b2473b3ed30dcee584b2311b6a1db27b32e714f1a2b0e97d01ba179f284", ""),
    "spabes": ("b5397717e5031db82ce6c595ae1d3803626aaa3d11ce8750b31d5d766b3568e1", "bes"),
    "spavbl": ("6f72520f64d807113c627e0e6f61d8fd3070a37270dc4041e8944de2f15a054b", "vbl"),
}
BOOK_CODES = """GEN EXO LEV NUM DEU JOS JDG RUT 1SA 2SA 1KI 2KI 1CH 2CH EZR NEH EST JOB
PSA PRO ECC SOL ISA JER LAM EZE DAN HOS JOE AMO OBA JON MIC NAH HAB ZEP HAG ZEC MAL
MAT MAR LUK JOH ACT ROM 1CO 2CO GAL EPH PHI COL 1TH 2TH 1TI 2TI TIT PHM HEB JAM 1PE
2PE 1JO 2JO 3JO JUD REV""".split()
ROOT = Path(__file__).resolve().parents[1] / "public" / "biblia"

def import_edition(source):
    digest = hashlib.sha256(source.read_bytes()).hexdigest()
    for edition, (expected, folder) in EDITIONS.items():
        if digest == expected:
            break
    else:
        raise SystemExit("El archivo fuente difiere de las ediciones revisadas.")

    books = {}
    with zipfile.ZipFile(source) as archive:
        for line in archive.read(f"{edition}_vpl.txt").decode("utf-8-sig").splitlines():
            code, ref, text = line.split(" ", 2)
            chapter, number = ref.split(":")
            verses = books.setdefault(code, {}).setdefault(chapter, {})
            if not text.strip():
                continue
            if number in verses:
                raise ValueError(f"Versículo inválido en {edition}: {code} {ref}")
            verses[number] = text
    if set(books) != set(BOOK_CODES):
        raise ValueError(f"Canon inesperado: {edition}")

    target = ROOT / folder
    target.mkdir(parents=True, exist_ok=True)
    for i, code in enumerate(BOOK_CODES, 1):
        (target / f"{i}.json").write_text(
            json.dumps(books[code], ensure_ascii=False, separators=(",", ":")),
            encoding="utf8",
        )

for archive in map(Path, sys.argv[1:]):
    import_edition(archive)
