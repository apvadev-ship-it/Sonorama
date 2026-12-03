from pathlib import Path
from hashlib import sha256
from zipfile import ZipFile, ZIP_DEFLATED

root = Path(__file__).resolve().parents[1]
dist = root / "dist"
if not (dist / "sw.js").is_file():
    raise SystemExit("Ejecuta bun run build primero.")
release = root / "release"
release.mkdir(exist_ok=True)
output = release / "Sonorama-web-servidor.zip"
files = [
    *[file.relative_to(root) for file in sorted(dist.rglob("*")) if file.is_file()],
    *[file.relative_to(root) for file in sorted((root / "server/church").glob("*.ts"))],
    *[Path("src/workstation") / file for file in ("church-model.ts", "billing-model.ts", "contemporary.ts", "model.ts", "chart.ts", "harmony.ts", "projection-model.ts")],
    Path("src/utils/transposer.ts"),
    *[Path("deploy/web") / file for file in ("Dockerfile", "Caddyfile", "compose.yaml")],
    *map(Path, (".dockerignore", "WEB_DEPLOY.md", "BILLING.md", "SECURITY.md", "LICENSES.md", "scripts/configurar-gemini.ps1", "scripts/configurar-google.ps1")),
]
with ZipFile(output, "w", compression=ZIP_DEFLATED, compresslevel=8) as archive:
    for file in files:
        archive.write(root / file, arcname=file.as_posix())
    archive.writestr("package.json", '{"name":"sonorama-web","private":true,"type":"module","scripts":{"start":"bun server/church/main.ts","backup":"bun server/church/backup.ts"}}\n')
with ZipFile(output) as archive:
    assert archive.testzip() is None
    assert all(archive.read(file.as_posix()) == (root / file).read_bytes() for file in files)
digest = sha256(output.read_bytes()).hexdigest()
(release / "SHA256-WEB.txt").write_text(f"{digest}  {output.name}\n", encoding="utf-8")
print(f"Verificado: {output.name} · {len(files) + 1} archivos · {output.stat().st_size:,} bytes")


