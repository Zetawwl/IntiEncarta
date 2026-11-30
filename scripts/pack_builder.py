#!/usr/bin/env python3
"""
scripts/pack_builder.py — Pack Builder CLI para IntiEncarta (Fase 5)

Convierte una carpeta fuente con artículos en Markdown (frontmatter YAML/JSON)
y recursos multimedia locales en un paquete estándar modular para:
  ~/.local/share/inti-encarta/packs/<pack_id>/

Características:
- Genera manifest.json, categories.json y articles/<id>.json
- Convierte imágenes (.svg, .png, .jpg, .gif, .bmp, .webp) a .webp + miniaturas
- Convierte audio (.wav, .mp3, .flac, .m4a, .wma) a .ogg (Vorbis)
- Convierte video (.mp4, .mov, .avi, .mkv, .wmv) a .webm (VP9/Opus)
- Soporte opcional --tts usando piper / espeak-ng -> .ogg
- Indexa e integra el paquete en catalog.db (SQLite FTS5) manteniendo
  coexistencia multipaquete sin tocar los paquetes ya instalados.
"""

from __future__ import annotations

import argparse
import html
import json
import os
import re
import shutil
import sqlite3
import subprocess
import sys
import tempfile
import unicodedata
from datetime import datetime, timezone
from pathlib import Path
from typing import Any


WORLDS_BY_ID = {
    "1121538714": "Paisajes y regiones",
    "1121538715": "Los seres vivos",
    "1121538716": "Ciencia y técnica",
    "1121538717": "Matemáticas",
    "1121538718": "Deportes",
    "1121538719": "Historia",
    "1121538720": "Nuestra sociedad",
    "1121538721": "Lengua y literatura",
    "1121538722": "Las artes",
    "1121541368": "Juega y aprende",
}

IMAGE_EXTS = {".png", ".jpg", ".jpeg", ".bmp", ".gif", ".webp", ".svg"}
AUDIO_EXTS = {".ogg", ".oga", ".wav", ".mp3", ".flac", ".m4a", ".wma"}
VIDEO_EXTS = {".webm", ".mp4", ".mov", ".avi", ".mkv", ".wmv"}


def log(msg: str, level: str = "INFO") -> None:
    colors = {
        "INFO": "\033[96m",
        "OK": "\033[92m",
        "WARN": "\033[93m",
        "ERR": "\033[91m",
    }
    reset = "\033[0m"
    prefix = colors.get(level, "")
    print(f"{prefix}[{level}]{reset} {msg}")


def slugify(text: str) -> str:
    norm = unicodedata.normalize("NFKD", text).encode("ascii", "ignore").decode("ascii")
    norm = re.sub(r"[^a-zA-Z0-9]+", "_", norm.strip().lower()).strip("_")
    return norm or "item"


def resolve_world(world_id: str | None, world_name: str | None) -> tuple[str, str]:
    if world_id and str(world_id).strip() in WORLDS_BY_ID:
        wid = str(world_id).strip()
        return wid, world_name.strip() if world_name else WORLDS_BY_ID[wid]

    if world_name:
        target = slugify(world_name)
        for wid, wname in WORLDS_BY_ID.items():
            if slugify(wname) == target or target in slugify(wname):
                return wid, wname

    return "1121538716", "Ciencia y técnica"


def _strip_quotes(val: str) -> str:
    val = val.strip()
    if len(val) >= 2 and ((val[0] == '"' and val[-1] == '"') or (val[0] == "'" and val[-1] == "'")):
        return val[1:-1]
    return val


def parse_simple_yaml(raw: str) -> dict[str, Any]:
    """Parser YAML ligero sin dependencias externas para frontmatter educativo."""
    data: dict[str, Any] = {}
    lines = raw.splitlines()
    i = 0

    while i < len(lines):
        line = lines[i]
        stripped = line.strip()
        if not stripped or stripped.startswith("#"):
            i += 1
            continue

        m = re.match(r"^([A-Za-z0-9_-]+)\s*:\s*(.*)$", line)
        if not m:
            i += 1
            continue

        key = m.group(1).strip()
        rest = m.group(2).strip()

        if rest:
            if rest.startswith("[") and rest.endswith("]"):
                inner = rest[1:-1].strip()
                data[key] = [_strip_quotes(x) for x in inner.split(",") if x.strip()] if inner else []
            elif rest in ("true", "false"):
                data[key] = rest == "true"
            elif re.fullmatch(r"-?\d+", rest):
                data[key] = int(rest)
            else:
                data[key] = _strip_quotes(rest)
            i += 1
            continue

        # Bloque indentado (lista de objetos/strings o diccionario)
        items: list[Any] = []
        subdict: dict[str, Any] = {}
        i += 1
        while i < len(lines):
            nxt = lines[i]
            if not nxt.strip():
                i += 1
                continue
            if not (nxt.startswith(" ") or nxt.startswith("\t")):
                break

            ns = nxt.strip()
            if ns.startswith("- "):
                item_body = ns[2:].strip()
                if ":" in item_body and not item_body.startswith(("http://", "https://")):
                    k2, v2 = item_body.split(":", 1)
                    obj: dict[str, Any] = {k2.strip(): _strip_quotes(v2)}
                    i += 1
                    while i < len(lines):
                        sub_line = lines[i]
                        if not sub_line.strip():
                            i += 1
                            continue
                        sub_indent = len(sub_line) - len(sub_line.lstrip(" "))
                        if sub_indent < 4 or sub_line.strip().startswith("- "):
                            break
                        sm = re.match(r"^\s+([A-Za-z0-9_-]+)\s*:\s*(.*)$", sub_line)
                        if sm:
                            obj[sm.group(1).strip()] = _strip_quotes(sm.group(2))
                        i += 1
                    items.append(obj)
                else:
                    items.append(_strip_quotes(item_body))
                    i += 1
            elif ":" in ns:
                k2, v2 = ns.split(":", 1)
                subdict[k2.strip()] = _strip_quotes(v2)
                i += 1
            else:
                i += 1

        if items:
            data[key] = items
        elif subdict:
            data[key] = subdict
        else:
            data[key] = ""

    return data


def split_frontmatter(raw_text: str) -> tuple[dict[str, Any], str]:
    text = raw_text.lstrip("\ufeff")
    if text.startswith("---json"):
        end = text.find("\n---", 7)
        if end != -1:
            meta = json.loads(text[7:end].strip())
            return meta, text[end + 4 :].lstrip("\r\n")

    if text.startswith("---"):
        end = text.find("\n---", 3)
        if end != -1:
            fm_body = text[3:end].strip()
            md_body = text[end + 4 :].lstrip("\r\n")
            if fm_body.startswith("{"):
                return json.loads(fm_body), md_body
            return parse_simple_yaml(fm_body), md_body

    return {}, text


def convert_image_to_webp(src: Path, dst_webp: Path, dst_thumb: Path) -> None:
    dst_webp.parent.mkdir(parents=True, exist_ok=True)
    dst_thumb.parent.mkdir(parents=True, exist_ok=True)

    ext = src.suffix.lower()
    if ext == ".svg":
        with tempfile.NamedTemporaryFile(suffix=".png", delete=False) as tmp:
            tmp_png = Path(tmp.name)
        try:
            rsvg = shutil.which("rsvg-convert")
            magick = shutil.which("magick")
            if rsvg:
                subprocess.run(
                    [rsvg, "-w", "960", str(src), "-o", str(tmp_png)],
                    check=True,
                    stdout=subprocess.DEVNULL,
                    stderr=subprocess.PIPE,
                )
            elif magick:
                subprocess.run(
                    [magick, "-background", "none", "-density", "192", str(src), str(tmp_png)],
                    check=True,
                    stdout=subprocess.DEVNULL,
                    stderr=subprocess.PIPE,
                )
            else:
                raise RuntimeError("Se requiere 'rsvg-convert' o 'magick' para rasterizar archivos SVG.")

            subprocess.run(
                ["ffmpeg", "-y", "-i", str(tmp_png), "-c:v", "libwebp", "-quality", "90", str(dst_webp)],
                check=True,
                stdout=subprocess.DEVNULL,
                stderr=subprocess.PIPE,
            )
            subprocess.run(
                [
                    "ffmpeg",
                    "-y",
                    "-i",
                    str(tmp_png),
                    "-vf",
                    "scale='min(360,iw)':-1",
                    "-c:v",
                    "libwebp",
                    "-quality",
                    "82",
                    str(dst_thumb),
                ],
                check=True,
                stdout=subprocess.DEVNULL,
                stderr=subprocess.PIPE,
            )
        finally:
            tmp_png.unlink(missing_ok=True)
        return

    subprocess.run(
        ["ffmpeg", "-y", "-i", str(src), "-c:v", "libwebp", "-quality", "88", str(dst_webp)],
        check=True,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.PIPE,
    )
    subprocess.run(
        [
            "ffmpeg",
            "-y",
            "-i",
            str(src),
            "-vf",
            "scale='min(360,iw)':-1",
            "-c:v",
            "libwebp",
            "-quality",
            "82",
            str(dst_thumb),
        ],
        check=True,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.PIPE,
    )


def convert_audio_to_ogg(src: Path, dst_ogg: Path) -> None:
    dst_ogg.parent.mkdir(parents=True, exist_ok=True)
    if src.suffix.lower() in (".ogg", ".oga"):
        shutil.copy2(src, dst_ogg)
        return
    subprocess.run(
        ["ffmpeg", "-y", "-i", str(src), "-vn", "-c:a", "libvorbis", "-q:a", "5", str(dst_ogg)],
        check=True,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.PIPE,
    )


def convert_video_to_webm(src: Path, dst_webm: Path) -> None:
    dst_webm.parent.mkdir(parents=True, exist_ok=True)
    if src.suffix.lower() == ".webm":
        shutil.copy2(src, dst_webm)
        return
    subprocess.run(
        [
            "ffmpeg",
            "-y",
            "-i",
            str(src),
            "-c:v",
            "libvpx-vp9",
            "-b:v",
            "0",
            "-crf",
            "33",
            "-c:a",
            "libopus",
            str(dst_webm),
        ],
        check=True,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.PIPE,
    )


def detect_tts_backend(tts_model: str | None) -> tuple[str | None, Path | None]:
    piper_bin = shutil.which("piper") or shutil.which("piper-tts")
    if piper_bin:
        model_path: Path | None = None
        if tts_model and Path(os.path.expanduser(tts_model)).is_file():
            model_path = Path(os.path.expanduser(tts_model)).resolve()
        else:
            search_dirs = [
                Path.home() / ".local/share/piper",
                Path.home() / ".local/share/inti-encarta/tts",
                Path("/usr/share/piper"),
            ]
            for sdir in search_dirs:
                if sdir.is_dir():
                    matches = sorted(sdir.glob("*.onnx"))
                    if matches:
                        model_path = matches[0]
                        break
        if model_path:
            return piper_bin, model_path

    espeak_bin = shutil.which("espeak-ng")
    if espeak_bin:
        return espeak_bin, None

    return None, None


def synthesize_tts_ogg(text: str, dst_ogg: Path, backend: str, model_path: Path | None) -> bool:
    dst_ogg.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.NamedTemporaryFile(suffix=".wav", delete=False) as tmp:
        tmp_wav = Path(tmp.name)

    try:
        if model_path and "piper" in Path(backend).name.lower():
            subprocess.run(
                [backend, "--model", str(model_path), "--output_file", str(tmp_wav)],
                input=text.encode("utf-8"),
                check=True,
                stdout=subprocess.DEVNULL,
                stderr=subprocess.PIPE,
            )
        else:
            subprocess.run(
                [backend, "-v", "es", "-s", "145", "-w", str(tmp_wav), text],
                check=True,
                stdout=subprocess.DEVNULL,
                stderr=subprocess.PIPE,
            )

        if not tmp_wav.is_file() or tmp_wav.stat().st_size == 0:
            return False

        convert_audio_to_ogg(tmp_wav, dst_ogg)
        return dst_ogg.is_file() and dst_ogg.stat().st_size > 0
    finally:
        tmp_wav.unlink(missing_ok=True)


def render_inline_md(text: str, resolve_img_url) -> str:
    tokens: list[str] = []

    def stash(html_frag: str) -> str:
        idx = len(tokens)
        tokens.append(html_frag)
        return f"\x00TOK{idx}\x00"

    def repl_img(m: re.Match[str]) -> str:
        alt = html.escape(m.group(1).strip())
        raw_src = m.group(2).strip()
        resolved = resolve_img_url(raw_src)
        return stash(f'<figure class="md-inline-figure"><img src="{html.escape(resolved)}" alt="{alt}" loading="lazy" />'
                     + (f"<figcaption>{alt}</figcaption>" if alt else "")
                     + "</figure>")

    text = re.sub(r"!\[([^\]]*)\]\(([^)]+)\)", repl_img, text)

    def repl_link(m: re.Match[str]) -> str:
        label = html.escape(m.group(1).strip())
        href = html.escape(m.group(2).strip())
        return stash(f'<a href="{href}" target="_blank" rel="noopener noreferrer">{label}</a>')

    text = re.sub(r"\[([^\]]+)\]\(([^)]+)\)", repl_link, text)

    def repl_code(m: re.Match[str]) -> str:
        return stash(f"<code>{html.escape(m.group(1))}</code>")

    text = re.sub(r"`([^`]+)`", repl_code, text)

    escaped = html.escape(text)
    escaped = re.sub(r"\*\*([^*]+)\*\*", r"<strong>\1</strong>", escaped)
    escaped = re.sub(r"(?<!\*)\*([^*]+)\*(?!\*)", r"<em>\1</em>", escaped)

    for idx, frag in enumerate(tokens):
        escaped = escaped.replace(f"\x00TOK{idx}\x00", frag)
    return escaped


def md_to_html_and_plain(md: str, resolve_img_url) -> tuple[str, str]:
    """Convierte Markdown educativo limpio a HTML5 semántico estilo Encarta + texto plano FTS5."""
    lines = md.splitlines()
    out: list[str] = []
    plain_parts: list[str] = []
    in_section = False
    i = 0

    def close_section() -> None:
        nonlocal in_section
        if in_section:
            out.append("</section>")
            in_section = False

    while i < len(lines):
        raw = lines[i]
        stripped = raw.strip()

        if not stripped:
            i += 1
            continue

        # Bloque de código ```
        if stripped.startswith("```"):
            lang = stripped[3:].strip()
            code_lines: list[str] = []
            i += 1
            while i < len(lines) and not lines[i].strip().startswith("```"):
                code_lines.append(lines[i])
                i += 1
            i += 1
            code_txt = "\n".join(code_lines)
            lang_attr = f' class="language-{html.escape(lang)}"' if lang else ""
            out.append(f'<pre class="md-code-block"><code{lang_attr}>{html.escape(code_txt)}</code></pre>')
            plain_parts.append(code_txt)
            continue

        # Encabezados
        hm = re.match(r"^(#{1,4})\s+(.+)$", stripped)
        if hm:
            lvl = len(hm.group(1))
            heading_txt = hm.group(2).strip()
            plain_parts.append(heading_txt)
            rendered = render_inline_md(heading_txt, resolve_img_url)
            if lvl <= 2:
                close_section()
                out.append(f"<section><h2>{rendered}</h2>")
                in_section = True
            elif lvl == 3:
                out.append(f"<h3>{rendered}</h3>")
            else:
                out.append(f"<h4>{rendered}</h4>")
            i += 1
            continue

        # Cita / recuadro pedagógico (>)
        if stripped.startswith(">"):
            q_lines: list[str] = []
            while i < len(lines) and lines[i].strip().startswith(">"):
                q_lines.append(lines[i].strip().lstrip(">").strip())
                i += 1
            joined = " ".join(q_lines)
            plain_parts.append(joined)
            out.append(f'<blockquote class="md-callout"><p>{render_inline_md(joined, resolve_img_url)}</p></blockquote>')
            continue

        # Tabla Markdown
        if stripped.startswith("|") and i + 1 < len(lines) and re.match(r"^\|[\s:|-]+\|$", lines[i + 1].strip()):
            header_cells = [c.strip() for c in stripped.strip("|").split("|")]
            i += 2
            rows: list[list[str]] = []
            while i < len(lines) and lines[i].strip().startswith("|"):
                rows.append([c.strip() for c in lines[i].strip().strip("|").split("|")])
                i += 1
            th_html = "".join(f"<th>{render_inline_md(c, resolve_img_url)}</th>" for c in header_cells)
            tr_html = "".join(
                "<tr>" + "".join(f"<td>{render_inline_md(c, resolve_img_url)}</td>" for c in r) + "</tr>"
                for r in rows
            )
            out.append(f'<table class="md-table"><thead><tr>{th_html}</tr></thead><tbody>{tr_html}</tbody></table>')
            plain_parts.append(" ".join(header_cells + [c for r in rows for c in r]))
            continue

        # Lista no ordenada
        if re.match(r"^[-*]\s+", stripped):
            items_html: list[str] = []
            while i < len(lines) and re.match(r"^\s*[-*]\s+", lines[i]):
                item_txt = re.sub(r"^\s*[-*]\s+", "", lines[i]).strip()
                plain_parts.append(item_txt)
                items_html.append(f"<li>{render_inline_md(item_txt, resolve_img_url)}</li>")
                i += 1
            out.append(f"<ul>{''.join(items_html)}</ul>")
            continue

        # Lista ordenada
        if re.match(r"^\d+\.\s+", stripped):
            items_html = []
            while i < len(lines) and re.match(r"^\s*\d+\.\s+", lines[i]):
                item_txt = re.sub(r"^\s*\d+\.\s+", "", lines[i]).strip()
                plain_parts.append(item_txt)
                items_html.append(f"<li>{render_inline_md(item_txt, resolve_img_url)}</li>")
                i += 1
            out.append(f"<ol>{''.join(items_html)}</ol>")
            continue

        # Párrafo normal
        p_lines: list[str] = []
        while i < len(lines):
            cur = lines[i].strip()
            if (
                not cur
                or cur.startswith("#")
                or cur.startswith("```")
                or cur.startswith(">")
                or cur.startswith("|")
                or re.match(r"^[-*]\s+", cur)
                or re.match(r"^\d+\.\s+", cur)
            ):
                break
            p_lines.append(cur)
            i += 1
        p_txt = " ".join(p_lines)
        plain_parts.append(re.sub(r"!\[([^\]]*)\]\([^)]+\)", r"\1", p_txt))
        out.append(f"<p>{render_inline_md(p_txt, resolve_img_url)}</p>")

    close_section()
    plain = re.sub(r"\s+", " ", " ".join(plain_parts)).strip()
    return "\n".join(out), plain


def ensure_catalog_schema(conn: sqlite3.Connection) -> None:
    cur = conn.cursor()
    cur.execute(
        """
        CREATE TABLE IF NOT EXISTS categories (
            id TEXT PRIMARY KEY,
            title TEXT NOT NULL,
            world_id TEXT NOT NULL,
            world_name TEXT NOT NULL,
            article_count INTEGER DEFAULT 0,
            pack_id TEXT NOT NULL DEFAULT '00_encarta_clasico'
        )
        """
    )
    cur.execute(
        """
        CREATE TABLE IF NOT EXISTS articles (
            id TEXT PRIMARY KEY,
            title TEXT NOT NULL,
            category_id TEXT NOT NULL,
            category_name TEXT NOT NULL,
            world_id TEXT NOT NULL,
            world_name TEXT NOT NULL,
            preview TEXT,
            word_count INTEGER,
            path TEXT NOT NULL,
            has_images INTEGER DEFAULT 0,
            has_video INTEGER DEFAULT 0,
            has_audio INTEGER DEFAULT 0,
            pack_id TEXT NOT NULL DEFAULT '00_encarta_clasico'
        )
        """
    )
    cur.execute(
        """
        CREATE TABLE IF NOT EXISTS media (
            id TEXT PRIMARY KEY,
            article_id TEXT,
            media_type TEXT,
            title TEXT,
            caption TEXT,
            credit TEXT,
            file_path TEXT,
            thumb_path TEXT,
            pack_id TEXT NOT NULL DEFAULT '00_encarta_clasico'
        )
        """
    )
    cur.execute(
        """
        CREATE VIRTUAL TABLE IF NOT EXISTS articles_fts USING fts5(
            id UNINDEXED,
            title,
            preview,
            content,
            tokenize='unicode61'
        )
        """
    )
    cur.execute(
        """
        CREATE TABLE IF NOT EXISTS pack_settings (
            pack_id TEXT PRIMARY KEY,
            enabled INTEGER NOT NULL DEFAULT 1
        )
        """
    )

    for tbl in ("categories", "articles", "media"):
        cols = [r[1] for r in cur.execute(f"PRAGMA table_info({tbl})").fetchall()]
        if "pack_id" not in cols:
            cur.execute(f"ALTER TABLE {tbl} ADD COLUMN pack_id TEXT NOT NULL DEFAULT '00_encarta_clasico'")

    cur.execute("CREATE INDEX IF NOT EXISTS idx_articles_pack ON articles(pack_id)")
    cur.execute("CREATE INDEX IF NOT EXISTS idx_categories_pack ON categories(pack_id)")
    conn.commit()


def build_pack(
    source_dir: Path,
    output_dir: Path,
    pack_id_override: str | None = None,
    enable_tts: bool = False,
    tts_model: str | None = None,
    verify: bool = True,
) -> Path:
    if not shutil.which("ffmpeg"):
        raise RuntimeError("No se encontró 'ffmpeg' en PATH. Es requerido para convertir multimedia.")

    pack_meta_path = source_dir / "pack.json"
    pack_meta: dict[str, Any] = {}
    if pack_meta_path.is_file():
        pack_meta = json.loads(pack_meta_path.read_text(encoding="utf-8"))

    pack_id = slugify(pack_id_override or pack_meta.get("pack_id") or source_dir.name)
    pack_name = pack_meta.get("name") or pack_id.replace("_", " ").title()
    pack_version = str(pack_meta.get("version") or "1.0.0")
    pack_lang = str(pack_meta.get("language") or "es-ES")
    pack_desc = str(pack_meta.get("description") or f"Paquete educativo modular {pack_name}.")
    pack_author = str(pack_meta.get("author") or "Comunidad IntiEncarta")
    pack_license = str(pack_meta.get("license") or "CC BY-SA 4.0")

    pack_dir = output_dir / "packs" / pack_id
    articles_out = pack_dir / "articles"
    media_img_dir = pack_dir / "media/images"
    media_thumb_dir = pack_dir / "media/images/thumbs"
    media_aud_dir = pack_dir / "media/audio"
    media_vid_dir = pack_dir / "media/video"

    for d in (articles_out, media_img_dir, media_thumb_dir, media_aud_dir, media_vid_dir):
        d.mkdir(parents=True, exist_ok=True)

    md_files = sorted(
        p for p in source_dir.rglob("*.md")
        if p.name.lower() != "readme.md"
    )
    if not md_files:
        raise RuntimeError(f"No se encontraron archivos Markdown (*.md) en {source_dir}")

    tts_backend: str | None = None
    tts_model_path: Path | None = None
    if enable_tts:
        tts_backend, tts_model_path = detect_tts_backend(tts_model)
        if tts_backend:
            log(f"Motor TTS detectado: {tts_backend}" + (f" (modelo {tts_model_path.name})" if tts_model_path else ""))
        else:
            log("Opción --tts activa, pero ni 'piper' ni 'espeak-ng' están instalados; se omite TTS.", "WARN")

    converted_cache: dict[Path, tuple[str, str, str | None]] = {}

    def register_media_file(raw_ref: str, md_dir: Path, title_hint: str, caption: str, credit: str) -> dict[str, Any]:
        candidate = (md_dir / raw_ref).resolve()
        if not candidate.is_file():
            candidate = (source_dir / raw_ref).resolve()
        if not candidate.is_file():
            raise FileNotFoundError(f"Archivo multimedia referenciado no existe: {raw_ref} (desde {md_dir})")

        ext = candidate.suffix.lower()
        stem = slugify(candidate.stem)

        if candidate not in converted_cache:
            if ext in IMAGE_EXTS:
                dst = media_img_dir / f"{stem}.webp"
                dst_t = media_thumb_dir / f"{stem}.webp"
                convert_image_to_webp(candidate, dst, dst_t)
                converted_cache[candidate] = (
                    "image",
                    f"media/images/{stem}.webp",
                    f"media/images/thumbs/{stem}.webp",
                )
            elif ext in AUDIO_EXTS:
                dst = media_aud_dir / f"{stem}.ogg"
                convert_audio_to_ogg(candidate, dst)
                converted_cache[candidate] = ("audio", f"media/audio/{stem}.ogg", None)
            elif ext in VIDEO_EXTS:
                dst = media_vid_dir / f"{stem}.webm"
                convert_video_to_webm(candidate, dst)
                converted_cache[candidate] = ("video", f"media/video/{stem}.webm", None)
            else:
                raise ValueError(f"Extensión multimedia no soportada: {candidate.name}")

        mtype, rel_file, rel_thumb = converted_cache[candidate]
        media_id = f"{pack_id}_{mtype}_{stem}"
        return {
            "id": media_id,
            "group": mtype,
            "ticon": mtype,
            "title": title_hint or stem.replace("_", " ").capitalize(),
            "caption": caption or None,
            "credit": credit or pack_author,
            "file_path": rel_file,
            "thumb_path": rel_thumb,
        }

    categories_map: dict[str, dict[str, Any]] = {}
    built_articles: list[dict[str, Any]] = []
    seen_ids: set[str] = set()

    for md_path in md_files:
        raw_md = md_path.read_text(encoding="utf-8")
        fm, body_md = split_frontmatter(raw_md)

        art_title = str(fm.get("title") or md_path.stem.replace("_", " ").title()).strip()
        art_id = slugify(str(fm.get("id") or f"{pack_id}_{md_path.stem}"))
        if art_id in seen_ids:
            art_id = f"{art_id}_{len(seen_ids)}"
        seen_ids.add(art_id)

        world_id, world_name = resolve_world(fm.get("world_id"), fm.get("world_name"))
        cat_name = str(fm.get("category_name") or fm.get("subcategory") or "General").strip()
        cat_id = str(fm.get("category_id") or f"{pack_id}_cat_{slugify(cat_name)}").strip()

        if cat_id not in categories_map:
            categories_map[cat_id] = {
                "id": cat_id,
                "title": cat_name,
                "world_id": world_id,
                "world_name": world_name,
                "pack_id": pack_id,
                "article_count": 0,
            }
        categories_map[cat_id]["article_count"] += 1

        media_refs: list[dict[str, Any]] = []
        media_seen_paths: set[str] = set()

        def add_media_ref(mref: dict[str, Any]) -> None:
            fp = mref.get("file_path") or ""
            if fp and fp not in media_seen_paths:
                media_seen_paths.add(fp)
                mref["id"] = f"{art_id}_{len(media_refs)}_{slugify(Path(fp).stem)}"
                media_refs.append(mref)

        # Multimedia declarada en frontmatter
        fm_media = fm.get("media") or []
        if isinstance(fm_media, str) and fm_media.strip():
            fm_media = [{"file": fm_media.strip()}]
        for entry in fm_media:
            if isinstance(entry, str):
                mref = register_media_file(entry, md_path.parent, art_title, "", pack_author)
            elif isinstance(entry, dict):
                f_ref = str(entry.get("file") or entry.get("path") or "").strip()
                if not f_ref:
                    continue
                mref = register_media_file(
                    f_ref,
                    md_path.parent,
                    str(entry.get("title") or art_title),
                    str(entry.get("caption") or ""),
                    str(entry.get("credit") or pack_author),
                )
            else:
                continue
            add_media_ref(mref)

        # Resolver imágenes inline Markdown y registrarlas también en la galería
        def resolve_inline_url(raw_src: str) -> str:
            if raw_src.startswith(("http://", "https://", "inti://")):
                return raw_src
            mref = register_media_file(raw_src, md_path.parent, art_title, "", pack_author)
            add_media_ref(mref)
            return f"inti://localhost/packs/{pack_id}/{mref['file_path']}"

        html_body, plain_text = md_to_html_and_plain(body_md, resolve_inline_url)
        preview = str(fm.get("preview") or fm.get("summary") or "").strip()
        if not preview:
            preview = plain_text[:240].rsplit(" ", 1)[0] + ("…" if len(plain_text) > 240 else "")

        word_count = len(plain_text.split())

        if enable_tts and tts_backend:
            tts_rel = f"media/audio/{art_id}_tts.ogg"
            tts_dst = pack_dir / tts_rel
            if synthesize_tts_ogg(f"{art_title}. {plain_text}", tts_dst, tts_backend, tts_model_path):
                add_media_ref(
                    {
                        "id": f"{art_id}_tts",
                        "group": "audio",
                        "ticon": "audio",
                        "title": "Narración automática (TTS)",
                        "caption": f"Audio narrado de {art_title}",
                        "credit": f"Síntesis de voz ({Path(tts_backend).name})",
                        "file_path": tts_rel,
                        "thumb_path": None,
                    }
                )

        art_json = {
            "id": art_id,
            "pack_id": pack_id,
            "title": art_title,
            "preview": preview,
            "category_id": cat_id,
            "category_name": cat_name,
            "world_id": world_id,
            "world_name": world_name,
            "word_count": word_count,
            "html": html_body,
            "plain_text": plain_text,
            "media_refs": media_refs,
        }
        (articles_out / f"{art_id}.json").write_text(
            json.dumps(art_json, indent=2, ensure_ascii=False),
            encoding="utf-8",
        )
        built_articles.append(art_json)
        log(f"Artículo compilado: [{cat_name}] {art_title} ({len(media_refs)} medios)", "OK")

    categories_list = list(categories_map.values())
    (pack_dir / "categories.json").write_text(
        json.dumps(categories_list, indent=2, ensure_ascii=False),
        encoding="utf-8",
    )

    manifest = {
        "pack_id": pack_id,
        "name": pack_name,
        "version": pack_version,
        "language": pack_lang,
        "description": pack_desc,
        "author": pack_author,
        "license": pack_license,
        "stats": {
            "total_worlds": len({c["world_id"] for c in categories_list}),
            "total_categories": len(categories_list),
            "total_articles_indexed": len(built_articles),
            "total_minigames_inventoried": 0,
        },
        "created_at": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
    }
    (pack_dir / "manifest.json").write_text(
        json.dumps(manifest, indent=2, ensure_ascii=False),
        encoding="utf-8",
    )

    # Indexar en catalog.db manteniendo otros paquetes intactos
    db_path = output_dir / "catalog.db"
    conn = sqlite3.connect(db_path)
    ensure_catalog_schema(conn)
    cur = conn.cursor()

    cur.execute(
        "DELETE FROM articles_fts WHERE id IN (SELECT id FROM articles WHERE pack_id = ?)",
        (pack_id,),
    )
    cur.execute("DELETE FROM media WHERE pack_id = ?", (pack_id,))
    cur.execute("DELETE FROM articles WHERE pack_id = ?", (pack_id,))
    cur.execute("DELETE FROM categories WHERE pack_id = ?", (pack_id,))

    for c in categories_list:
        cur.execute(
            "INSERT OR REPLACE INTO categories (id, title, world_id, world_name, article_count, pack_id) VALUES (?, ?, ?, ?, ?, ?)",
            (c["id"], c["title"], c["world_id"], c["world_name"], c["article_count"], pack_id),
        )

    for a in built_articles:
        mrefs = a["media_refs"]
        has_img = int(any(m.get("group") == "image" for m in mrefs))
        has_vid = int(any(m.get("group") == "video" for m in mrefs))
        has_aud = int(any(m.get("group") == "audio" for m in mrefs))
        rel_json = f"packs/{pack_id}/articles/{a['id']}.json"

        cur.execute(
            """
            INSERT OR REPLACE INTO articles
            (id, title, category_id, category_name, world_id, world_name, preview, word_count, path, has_images, has_video, has_audio, pack_id)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                a["id"],
                a["title"],
                a["category_id"],
                a["category_name"],
                a["world_id"],
                a["world_name"],
                a["preview"],
                a["word_count"],
                rel_json,
                has_img,
                has_vid,
                has_aud,
                pack_id,
            ),
        )
        cur.execute(
            "INSERT INTO articles_fts (id, title, preview, content) VALUES (?, ?, ?, ?)",
            (a["id"], a["title"], a["preview"], a["plain_text"]),
        )
        for m in mrefs:
            cur.execute(
                """
                INSERT OR REPLACE INTO media
                (id, article_id, media_type, title, caption, credit, file_path, thumb_path, pack_id)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    m["id"],
                    a["id"],
                    m.get("group", "image"),
                    m.get("title", ""),
                    m.get("caption") or "",
                    m.get("credit") or "",
                    m.get("file_path") or "",
                    m.get("thumb_path") or "",
                    pack_id,
                ),
            )

    cur.execute("INSERT OR IGNORE INTO pack_settings (pack_id, enabled) VALUES (?, 1)", (pack_id,))
    conn.commit()

    if verify:
        verify_pack(conn, pack_dir, pack_id, built_articles)

    conn.close()
    log(f"Paquete '{pack_id}' generado e indexado con éxito en {pack_dir}", "OK")
    return pack_dir


def verify_pack(conn: sqlite3.Connection, pack_dir: Path, pack_id: str, built_articles: list[dict[str, Any]]) -> None:
    cur = conn.cursor()
    db_count = cur.execute("SELECT COUNT(*) FROM articles WHERE pack_id = ?", (pack_id,)).fetchone()[0]
    if db_count != len(built_articles):
        raise RuntimeError(f"Discrepancia en catalog.db para {pack_id}: {db_count} vs {len(built_articles)}")

    broken = 0
    checked = 0
    for art in built_articles:
        for m in art.get("media_refs", []):
            for key in ("file_path", "thumb_path"):
                val = m.get(key)
                if val:
                    checked += 1
                    fp = pack_dir / val
                    if not fp.is_file() or fp.stat().st_size == 0:
                        log(f"Medio faltante/vacío en {art['id']}: {fp}", "ERR")
                        broken += 1

    if broken > 0:
        raise RuntimeError(f"Verificación fallida: {broken} enlaces multimedia rotos.")

    # Probar una búsqueda FTS5 sobre el primer artículo del paquete
    first_word = re.sub(r"[^a-zA-Z0-9áéíóúñÁÉÍÓÚÑ]+", "", built_articles[0]["title"].split()[0])
    if first_word:
        hit = cur.execute(
            "SELECT f.id FROM articles_fts f JOIN articles a ON a.id = f.id WHERE a.pack_id = ? AND articles_fts MATCH ? LIMIT 1",
            (pack_id, f"{first_word}*"),
        ).fetchone()
        if not hit:
            raise RuntimeError(f"FTS5 no devolvió resultados para '{first_word}' en pack {pack_id}")

    log(f"Verificación integral OK: {db_count} artículos, {checked} medios sin enlaces rotos, índice FTS5 validado.", "OK")


def main() -> None:
    parser = argparse.ArgumentParser(
        description="IntiEncarta Pack Builder: compila carpetas Markdown + multimedia en paquetes educativos."
    )
    parser.add_argument("source_dir", help="Carpeta fuente con pack.json, archivos *.md y multimedia")
    parser.add_argument(
        "--output-dir",
        default="~/.local/share/inti-encarta/",
        help="Directorio raíz de IntiEncarta (por defecto: ~/.local/share/inti-encarta/)",
    )
    parser.add_argument("--pack-id", default=None, help="Identificador del paquete (anula pack.json)")
    parser.add_argument("--tts", action="store_true", help="Generar narración .ogg automática si piper o espeak-ng están disponibles")
    parser.add_argument("--tts-model", default=None, help="Ruta a modelo de voz Piper (.onnx)")
    parser.add_argument("--no-verify", action="store_true", help="Omitir comprobación de integridad final")
    args = parser.parse_args()

    src = Path(os.path.expanduser(args.source_dir)).resolve()
    out = Path(os.path.expanduser(args.output_dir)).resolve()
    if not src.is_dir():
        log(f"Directorio fuente no válido: {src}", "ERR")
        sys.exit(1)

    build_pack(
        source_dir=src,
        output_dir=out,
        pack_id_override=args.pack_id,
        enable_tts=args.tts,
        tts_model=args.tts_model,
        verify=not args.no_verify,
    )


if __name__ == "__main__":
    main()
