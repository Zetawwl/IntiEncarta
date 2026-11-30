#!/usr/bin/env python3
"""
IntiEncarta - Pipeline Automatizado de Extracción, Conversión e Indexación.
Remaster nativo en Linux de Mi Primera Encarta (Encarta Kids).

Uso:
    python3 scripts/extract_and_convert.py --iso <ruta.iso> --output-dir <ruta_salida> [--limit N] [--workers W]
"""

import os
import sys
import argparse
import subprocess
import json
import sqlite3
import re
import shutil
import time
from pathlib import Path
import xml.etree.ElementTree as ET
from concurrent.futures import ProcessPoolExecutor, as_completed

# 10 Mundos temáticos oficiales de Mi Primera Encarta
WORLD_IDS = [
    '1121538714',  # Paisajes y regiones
    '1121538715',  # Los seres vivos
    '1121538716',  # Ciencia y técnica
    '1121538717',  # Matemáticas
    '1121538718',  # Deportes
    '1121538719',  # Historia
    '1121538720',  # Nuestra sociedad
    '1121538721',  # Lengua y literatura
    '1121538722',  # Las artes
    '1121541368',  # Juega y aprende
]

ROOT_CATEGORY_ID = '701639831'


def log(msg, level="INFO"):
    timestamp = time.strftime("%H:%M:%S")
    prefix = {
        "INFO": "[*]",
        "SUCCESS": "[+]",
        "WARN": "[!]",
        "ERROR": "[-]"
    }.get(level, "[*]")
    print(f"{timestamp} {prefix} {msg}", flush=True)


def emit_progress(percent: int, stage: str):
    """Emite marcadores estructurados de progreso para la interfaz gráfica Tauri."""
    pct = max(0, min(100, int(percent)))
    print(f"PROGRESS:{pct}:{stage}", flush=True)


def compile_decompressor(c_source_path: Path, build_dir: Path) -> Path:
    """Compila el helper C de 32-bits si no existe o si el código fuente ha cambiado."""
    build_dir.mkdir(parents=True, exist_ok=True)
    binary_path = build_dir / "decompress_akc"
    
    if binary_path.exists() and binary_path.stat().st_mtime >= c_source_path.stat().st_mtime:
        log(f"Binario descompresor ya compilado: {binary_path}", "INFO")
        return binary_path

    log(f"Compilando helper C ({c_source_path}) -> {binary_path}...", "INFO")
    cmd = ["gcc", "-m32", "-O2", str(c_source_path), "-o", str(binary_path)]
    res = subprocess.run(cmd, capture_output=True, text=True)
    if res.returncode != 0:
        log(f"Error compilando helper C: {res.stderr}", "ERROR")
        sys.exit(1)
        
    log("Helper C compilado exitosamente.", "SUCCESS")
    return binary_path


def extract_iso_assets(iso_path: Path, build_dir: Path) -> Path:
    """Extrae sin privilegios root los archivos estrictamente necesarios de Mi Primera Encarta."""
    raw_dir = build_dir / "iso_raw"
    raw_dir.mkdir(parents=True, exist_ok=True)
    
    # Comprobar si ya están los archivos esenciales
    essential = [
        raw_dir / "AREF/COMPNTS/MSENCDAT.DLL",
        raw_dir / "EE/KIDS/CONTKDC.AKC",
        raw_dir / "EE/KIDS/DATAKDC.AKC",
        raw_dir / "EE/KIDS/CATALOG.KDC",
        raw_dir / "EE/KIDS/KIDSCD.INI"
    ]
    if all(p.exists() for p in essential):
        log("Recursos base ya extraídos de la ISO en iso_raw. Omitiendo extracción ISO.", "INFO")
        return raw_dir

    log(f"Extrayendo recursos esenciales de Mi Primera Encarta desde {iso_path}...", "INFO")
    targets = [
        "AREF/COMPNTS/MSENCDAT.DLL",
        "EE/KIDS/CONTKDC.AKC",
        "EE/KIDS/DATAKDC.AKC",
        "EE/KIDS/CATALOG.KDC",
        "EE/KIDS/KIDSCD.INI",
        "EE/KIDS/CONTENT/*.EIT",
        "EE/KIDS/CONTENT/DSV/*.WMV"
    ]
    cmd = ["7z", "x", "-y", f"-o{raw_dir}", str(iso_path)] + targets
    t0 = time.time()
    res = subprocess.run(cmd, capture_output=True, text=True)
    if res.returncode != 0:
        log(f"Error extrayendo desde ISO con 7z: {res.stderr}", "ERROR")
        sys.exit(1)

    log(f"Extracción ISO completada en {time.time()-t0:.2f}s.", "SUCCESS")
    return raw_dir


def decompress_akc_files(raw_dir: Path, build_dir: Path, decompressor_bin: Path):
    """Descomprime CONTKDC.AKC (artículos) y DATAKDC.AKC (metadatos) usando el helper C."""
    dll_path = raw_dir / "AREF/COMPNTS/MSENCDAT.DLL"
    contkdc_akc = raw_dir / "EE/KIDS/CONTKDC.AKC"
    datakdc_akc = raw_dir / "EE/KIDS/DATAKDC.AKC"
    
    out_contkdc = build_dir / "decompressed_contkdc.bin"
    out_datakdc = build_dir / "decompressed_datakdc.bin"
    
    if not out_contkdc.exists() or out_contkdc.stat().st_size == 0:
        log(f"Descomprimiendo CONTKDC.AKC ({contkdc_akc.stat().st_size} bytes)...", "INFO")
        t0 = time.time()
        res = subprocess.run([str(decompressor_bin), str(contkdc_akc), str(dll_path), str(out_contkdc)],
                             capture_output=True, text=True)
        if res.returncode != 0:
            log(f"Fallo al descomprimir CONTKDC.AKC: {res.stderr}", "ERROR")
            sys.exit(1)
        log(f"CONTKDC descomprimido en {time.time()-t0:.2f}s ({out_contkdc.stat().st_size / 1024 / 1024:.2f} MB).", "SUCCESS")
    else:
        log(f"CONTKDC ya descomprimido: {out_contkdc}", "INFO")

    if not out_datakdc.exists() or out_datakdc.stat().st_size == 0:
        log(f"Descomprimiendo DATAKDC.AKC ({datakdc_akc.stat().st_size} bytes)...", "INFO")
        t0 = time.time()
        res = subprocess.run([str(decompressor_bin), str(datakdc_akc), str(dll_path), str(out_datakdc)],
                             capture_output=True, text=True)
        if res.returncode != 0:
            log(f"Fallo al descomprimir DATAKDC.AKC: {res.stderr}", "ERROR")
            sys.exit(1)
        log(f"DATAKDC descomprimido en {time.time()-t0:.2f}s ({out_datakdc.stat().st_size / 1024 / 1024:.2f} MB).", "SUCCESS")
    else:
        log(f"DATAKDC ya descomprimido: {out_datakdc}", "INFO")

    return out_contkdc, out_datakdc


def unpack_eit_containers(raw_dir: Path, build_dir: Path) -> dict:
    """
    Desempaqueta los contenedores Hxs/EIT y construye un índice de archivos:
    nombre_archivo_en_minuscula -> ruta_absoluta
    """
    eit_dir = raw_dir / "EE/KIDS/CONTENT"
    unpacked_root = build_dir / "eit_unpacked"
    unpacked_root.mkdir(parents=True, exist_ok=True)
    
    asset_map = {}
    
    # 1. Mapear primero videos sueltos DSV de la ISO
    dsv_dir = raw_dir / "EE/KIDS/CONTENT/DSV"
    if dsv_dir.exists():
        for f in dsv_dir.glob("*.WMV"):
            asset_map[f.name.lower()] = f
            asset_map[f.stem.lower() + ".wmv"] = f

    # 2. Desempaquetar EIT si no están desempaquetados (tanto en EE/KIDS/CONTENT como en EE/KIDS)
    eit_files = list(eit_dir.glob("*.EIT"))
    kids_root_eits = list((raw_dir / "EE/KIDS").glob("*.EIT"))
    for e in kids_root_eits:
        if e not in eit_files:
            eit_files.append(e)
    log(f"Procesando {len(eit_files)} paquetes multimedia .EIT...", "INFO")
    
    for eit in eit_files:
        pkg_out = unpacked_root / eit.stem.lower()
        if not pkg_out.exists():
            pkg_out.mkdir(parents=True, exist_ok=True)
            res = subprocess.run(["7z", "x", "-y", f"-o{pkg_out}", str(eit)], capture_output=True, text=True)
            if res.returncode != 0:
                log(f"Aviso: 7z reportó estado {res.returncode} en {eit.name}", "WARN")

        # Indexar todos los archivos dentro de este paquete
        for p in pkg_out.rglob("*"):
            if p.is_file():
                asset_map[p.name.lower()] = p

    log(f"Índice de recursos construido: {len(asset_map)} archivos multimedia disponibles.", "SUCCESS")
    return asset_map


def clean_article_xml(raw_xml: str):
    """Limpia el XML de artículo hacia HTML5 semántico y texto plano para FTS5."""
    # Normalizar espacios no separables
    text = raw_xml.replace('\xa0', ' ').replace('&nbsp;', ' ')
    
    # Quitar envoltorios de esquema Microsoft Help
    text = re.sub(r'</?text[^>]*>', '', text)
    text = re.sub(r'</?content[^>]*>', '', text)
    
    # Quitar marcas internas de sección
    text = re.sub(r'<sec>[^<]*</sec>', '', text)
    text = re.sub(r'<seca>[^<]*</seca>', '', text)
    text = re.sub(r'<inlinetitle[^>]*>.*?</inlinetitle>', '', text)
    text = re.sub(r'<inlinebmp[^>]*>.*?</inlinebmp>', '', text)
    
    # Transformar formato hacia HTML5
    text = re.sub(r'<b\b([^>]*)>', r'<strong\1>', text)
    text = text.replace('</b>', '</strong>')
    text = re.sub(r'<i\b([^>]*)>', r'<em\1>', text)
    text = text.replace('</i>', '</em>')
    text = re.sub(r'<list\b([^>]*)>', r'<ul\1>', text)
    text = text.replace('</list>', '</ul>')
    text = re.sub(r'<listitem\b([^>]*)>', r'<li\1>', text)
    text = text.replace('</listitem>', '</li>')
    text = re.sub(r'<quote\b([^>]*)>', r'<blockquote\1>', text)
    text = text.replace('</quote>', '</blockquote>')
    text = re.sub(r'<sectiontitle\b([^>]*)>', r'<h2\1>', text)
    text = text.replace('</sectiontitle>', '</h2>')
    text = re.sub(r'<pkey\b[^>]*>', '<p>', text)
    text = text.replace('</pkey>', '</p>')
    text = re.sub(r'<fl\b([^>]*)>', r'<div class="formula"\1>', text)
    text = text.replace('</fl>', '</div>')
    
    # Limpiar párrafos vacíos y espaciado excesivo
    text = re.sub(r'<p>\s*</p>', '', text)
    clean_html = re.sub(r'\n\s*\n', '\n', text.strip())
    
    # Extracción de texto plano limpio para búsqueda
    plain = re.sub(r'<[^>]+>', ' ', clean_html)
    plain = re.sub(r'\s+', ' ', plain).strip()
    
    return clean_html, plain


def parse_metadata(datakdc_path: Path):
    """Parsea DATAKDC.AKC y extrae mundos, subcategorías, metadatos de artículos y medios."""
    log(f"Parseando metadatos desde {datakdc_path}...", "INFO")
    with open(datakdc_path, "rb") as f:
        raw = f.read()

    chunks = raw.split(b'</data>')
    nodes = {}
    
    for chunk in chunks:
        idx = chunk.find(b'<data ')
        if idx == -1:
            continue
        try:
            xml_str = (chunk[idx:] + b'</data>').decode('utf-8', errors='replace')
            root = ET.fromstring(xml_str)
            refid = root.attrib.get('refid')
            group = root.attrib.get('group', '')
            subgroup = root.attrib.get('subgroup', '')
            ticon = root.attrib.get('ticon', '')
            wordcount = int(root.attrib.get('wordcount', 0))
            
            title_el = root.find('title')
            title = title_el.text.strip() if title_el is not None and title_el.text else ''
            
            preview_el = root.find('preview')
            preview = ""
            if preview_el is not None:
                p_text = "".join(preview_el.itertext())
                preview = re.sub(r'\s+', ' ', p_text.replace('\xa0', ' ')).strip()
                
            caption_el = root.find('caption')
            caption = ""
            if caption_el is not None:
                caption = "".join(caption_el.itertext()).replace('\xa0', ' ').strip()
                
            credit_el = root.find('credit')
            credit = ""
            if credit_el is not None:
                credit = "".join(credit_el.itertext()).replace('\xa0', ' ').strip()

            forward = []
            fwd = root.find('forward')
            if fwd is not None:
                for a in fwd.findall('assoc'):
                    forward.append({
                        'refid': a.attrib.get('refid'),
                        'group': a.attrib.get('group', ''),
                        'sec': a.attrib.get('sec', '1'),
                        'sequence': a.attrib.get('sequence', '0')
                    })
                    
            reverse = []
            rev = root.find('reverse')
            if rev is not None:
                for a in rev.findall('assoc'):
                    reverse.append({
                        'refid': a.attrib.get('refid'),
                        'group': a.attrib.get('group', '')
                    })
                    
            files = []
            fel = root.find('files')
            if fel is not None:
                for child in fel:
                    files.append({
                        'tag': child.tag,
                        'srcid': child.attrib.get('srcid', ''),
                        'path': child.text.strip() if child.text else ''
                    })

            nodes[refid] = {
                'refid': refid,
                'group': group,
                'subgroup': subgroup,
                'ticon': ticon,
                'wordcount': wordcount,
                'title': title,
                'preview': preview,
                'caption': caption,
                'credit': credit,
                'forward': forward,
                'reverse': reverse,
                'files': files
            }
        except Exception:
            continue

    log(f"Metadatos parseados: {len(nodes)} nodos totales.", "SUCCESS")
    
    # 1. Extraer árbol de categorías
    root_node = nodes.get(ROOT_CATEGORY_ID)
    worlds = []
    subcategories = {}
    subcat_to_world = {}
    
    # Orden predefinido de los 10 mundos
    world_sort = 1
    for wid in WORLD_IDS:
        wnode = nodes.get(wid)
        if not wnode:
            continue
        subcat_list = []
        for assoc in wnode['forward']:
            sc_id = assoc['refid']
            if assoc['group'] == 'home' and sc_id in nodes:
                sc_node = nodes[sc_id]
                subcategories[sc_id] = {
                    'id': sc_id,
                    'title': sc_node['title'],
                    'world_id': wid,
                    'world_name': wnode['title'],
                    'articles': [a['refid'] for a in sc_node['forward'] if a['group'] == 'kids']
                }
                subcat_to_world[sc_id] = wid
                subcat_list.append({
                    'id': sc_id,
                    'title': sc_node['title'],
                    'article_count': len(subcategories[sc_id]['articles'])
                })
                
        worlds.append({
            'id': wid,
            'title': wnode['title'],
            'sort_order': world_sort,
            'subcategories': subcat_list
        })
        world_sort += 1

    # 2. Extraer artículos de kids
    articles_meta = {}
    media_meta = {}
    
    for refid, node in nodes.items():
        if node['group'] == 'kids':
            # Determinar subcategoría
            parent_subcat = None
            for r in node['reverse']:
                if r['group'] == 'home' and r['refid'] in subcategories:
                    parent_subcat = r['refid']
                    break
            
            # Fallback para artículos huérfanos geográficos
            if not parent_subcat:
                if any(word in node['title'].lower() for word in ['país', 'países', 'bálticos']):
                    parent_subcat = '1121538724'  # Países
                elif any(word in node['title'].lower() for word in ['ciudad', 'tegucigalpa', 'managua', 'san josé', 'panamá']):
                    parent_subcat = '1121538726'  # Ciudades y pueblos
                else:
                    parent_subcat = '1121538724'

            w_id = subcat_to_world.get(parent_subcat, '1121538714')
            w_name = next((w['title'] for w in worlds if w['id'] == w_id), "General")
            sc_name = subcategories.get(parent_subcat, {}).get('title', "General")

            articles_meta[refid] = {
                'id': refid,
                'title': node['title'],
                'preview': node['preview'],
                'wordcount': node['wordcount'],
                'category_id': parent_subcat,
                'category_name': sc_name,
                'world_id': w_id,
                'world_name': w_name,
                'forward': node['forward'],
                'files': node['files']
            }
        elif node['group'] in ['media', 'video', 'flash', 'audio', 'audionested']:
            media_meta[refid] = node

    log(f"Categorías indexadas: {len(worlds)} mundos, {len(subcategories)} subcategorías, {len(articles_meta)} artículos.", "SUCCESS")
    return worlds, subcategories, articles_meta, media_meta


def parse_articles_content(contkdc_path: Path) -> dict:
    """Extrae el contenido de texto y XML de todos los artículos de CONTKDC."""
    log(f"Parseando artículos desde {contkdc_path}...", "INFO")
    with open(contkdc_path, "rb") as f:
        raw = f.read()

    articles_text = {}
    pattern = re.compile(rb'<content refid="(\d+)"[^>]*>(.*?)</content>', re.DOTALL)
    for m in pattern.finditer(raw):
        refid = m.group(1).decode('utf-8')
        raw_xml = m.group(2).decode('utf-8', errors='replace')
        clean_html, plain = clean_article_xml(raw_xml)
        articles_text[refid] = {
            'html': clean_html,
            'plain_text': plain
        }

    log(f"Artículos de texto procesados: {len(articles_text)} artículos.", "SUCCESS")
    return articles_text


def convert_image_job(job):
    src, dest = job
    if dest.exists() and dest.stat().st_size > 0:
        return True, str(dest)
    dest.parent.mkdir(parents=True, exist_ok=True)
    cmd = ["ffmpeg", "-y", "-loglevel", "error", "-i", str(src), "-c:v", "libwebp", "-quality", "85", str(dest)]
    res = subprocess.run(cmd, capture_output=True)
    return res.returncode == 0, str(dest)


def convert_video_job(job):
    src, dest = job
    if dest.exists() and dest.stat().st_size > 0:
        return True, str(dest)
    dest.parent.mkdir(parents=True, exist_ok=True)
    cmd = [
        "ffmpeg", "-y", "-loglevel", "error", "-i", str(src),
        "-c:v", "libvpx", "-b:v", "800k", "-c:a", "libvorbis", str(dest)
    ]
    res = subprocess.run(cmd, capture_output=True)
    return res.returncode == 0, str(dest)


def convert_audio_job(job):
    src, dest = job
    if dest.exists() and dest.stat().st_size > 0:
        return True, str(dest)
    dest.parent.mkdir(parents=True, exist_ok=True)
    cmd = ["ffmpeg", "-y", "-loglevel", "error", "-i", str(src), "-c:a", "libvorbis", str(dest)]
    res = subprocess.run(cmd, capture_output=True)
    return res.returncode == 0, str(dest)


def process_multimedia_and_minigames(
    selected_articles: list,
    articles_meta: dict,
    media_meta: dict,
    asset_map: dict,
    output_pack_dir: Path,
    workers: int = 4
):
    """Convierte imágenes a WebP, videos a WebM, audios a OGG y copia minigames."""
    img_out = output_pack_dir / "media/images"
    vid_out = output_pack_dir / "media/video"
    aud_out = output_pack_dir / "media/audio"
    minigames_out = output_pack_dir / "minigames"
    
    img_out.mkdir(parents=True, exist_ok=True)
    vid_out.mkdir(parents=True, exist_ok=True)
    aud_out.mkdir(parents=True, exist_ok=True)
    minigames_out.mkdir(parents=True, exist_ok=True)

    image_jobs = []
    video_jobs = []
    audio_jobs = []
    minigame_copies = []
    
    # Mapeo de resolved media por artículo
    article_resolved_media = {}

    log(f"Recopilando archivos multimedia para {len(selected_articles)} artículos...", "INFO")

    for aid in selected_articles:
        ameta = articles_meta.get(aid, {})
        resolved_refs = []
        
        # 1. Thumb/picon directo del artículo
        for fel in ameta.get('files', []):
            path_str = fel.get('path', '')
            fname = path_str.split('/')[-1].lower() if '/' in path_str else ''
            if fname and fname in asset_map:
                src_path = asset_map[fname]
                ext = src_path.suffix.lower()
                if ext in ['.gtn', '.jtn', '.gsm', '.jsm', '.gif', '.jpg', '.bmp']:
                    target_webp = img_out / f"{src_path.stem}_thumb.webp"
                    image_jobs.append((src_path, target_webp))

        # 2. Media refs asociados en forward
        for fwd in ameta.get('forward', []):
            mref = fwd.get('refid')
            mdata = media_meta.get(mref)
            if not mdata:
                continue

            mtype = mdata.get('group', 'media')
            ticon = mdata.get('ticon', '')
            title = mdata.get('title', '')
            caption = mdata.get('caption', '')
            credit = mdata.get('credit', '')
            
            resolved_item = {
                'id': mref,
                'group': mtype,
                'ticon': ticon,
                'title': title,
                'caption': caption,
                'credit': credit,
                'file_path': None,
                'thumb_path': None
            }

            for fel in mdata.get('files', []):
                tag = fel.get('tag')
                path_str = fel.get('path', '')
                fname = path_str.split('/')[-1].lower() if '/' in path_str else ''
                if not fname:
                    continue
                
                src_file = asset_map.get(fname)
                if not src_file:
                    continue

                ext = src_file.suffix.lower()
                if tag in ['image']:
                    target_file = img_out / f"{src_file.stem}.webp"
                    image_jobs.append((src_file, target_file))
                    resolved_item['file_path'] = f"media/images/{target_file.name}"
                elif tag in ['thumb', 'picon']:
                    target_file = img_out / f"{src_file.stem}_thumb.webp"
                    image_jobs.append((src_file, target_file))
                    if not resolved_item.get('thumb_path'):
                        resolved_item['thumb_path'] = f"media/images/{target_file.name}"
                elif tag in ['video'] or ext == '.wmv':
                    target_file = vid_out / f"{src_file.stem}.webm"
                    video_jobs.append((src_file, target_file))
                    resolved_item['file_path'] = f"media/video/{target_file.name}"
                    resolved_item['media_type'] = 'video'
                elif tag in ['audio'] or ext in ['.wma', '.mid']:
                    if ext == '.wma':
                        target_file = aud_out / f"{src_file.stem}.ogg"
                        audio_jobs.append((src_file, target_file))
                        resolved_item['file_path'] = f"media/audio/{target_file.name}"
                    else:
                        # Para MIDI copiamos el archivo original si no hay sintetizador
                        target_file = aud_out / src_file.name
                        shutil.copy2(src_file, target_file)
                        resolved_item['file_path'] = f"media/audio/{target_file.name}"
                    resolved_item['media_type'] = 'audio'
                elif tag in ['item'] or ext in ['.iax', '.swf', '.dcr', '.cct']:
                    target_file = minigames_out / src_file.name
                    minigame_copies.append((src_file, target_file))
                    resolved_item['file_path'] = f"minigames/{target_file.name}"
                    resolved_item['media_type'] = 'minigame'

            resolved_refs.append(resolved_item)

        article_resolved_media[aid] = resolved_refs

    # Eliminar duplicados de jobs
    image_jobs = list(set(image_jobs))
    video_jobs = list(set(video_jobs))
    audio_jobs = list(set(audio_jobs))
    minigame_copies = list(set(minigame_copies))

    log(f"Trabajos de conversión multimedia: {len(image_jobs)} imágenes, {len(video_jobs)} videos, {len(audio_jobs)} audios.", "INFO")

    # Ejecución paralela de conversiones con reportes incrementales
    t0 = time.time()
    total_conv = len(image_jobs) + len(audio_jobs) + len(video_jobs)
    done_conv = 0
    last_pct = 60

    def report_conv():
        nonlocal done_conv, last_pct
        done_conv += 1
        if total_conv > 0:
            pct = 60 + int((done_conv / total_conv) * 24)
            if pct >= last_pct + 2 or done_conv == total_conv:
                last_pct = pct
                emit_progress(pct, f"Convirtiendo multimedia ({done_conv}/{total_conv})...")

    with ProcessPoolExecutor(max_workers=workers) as executor:
        futures = []
        for job in image_jobs:
            futures.append(executor.submit(convert_image_job, job))
        for job in audio_jobs:
            futures.append(executor.submit(convert_audio_job, job))
        for job in video_jobs:
            futures.append(executor.submit(convert_video_job, job))
        for fut in as_completed(futures):
            try:
                fut.result()
            except Exception:
                pass
            report_conv()

    # Copia de minijuegos referenciados
    for src, dst in minigame_copies:
        shutil.copy2(src, dst)

    log(f"Conversión multimedia completada en {time.time()-t0:.2f}s.", "SUCCESS")
    return article_resolved_media


def inventory_and_copy_all_minigames(asset_map: dict, output_pack_dir: Path):
    """Genera un inventario completo de minijuegos y copia todos los interactivos y animaciones SWF."""
    minigames_out = output_pack_dir / "minigames"
    minigames_out.mkdir(parents=True, exist_ok=True)
    
    inventory = []
    log("Inventariando minijuegos y recursos interactivos (.swf, .dcr, .cct, .iax)...", "INFO")
    
    for fname, path in asset_map.items():
        ext = path.suffix.lower()
        if ext in ['.swf', '.dcr', '.cct', '.iax']:
            entry = {
                'filename': path.name,
                'extension': ext,
                'size_bytes': path.stat().st_size,
                'type': {
                    '.swf': 'flash_animation',
                    '.dcr': 'shockwave_director',
                    '.cct': 'director_cast',
                    '.iax': 'interactive_activity'
                }.get(ext, 'other'),
                'source_package': path.parent.name
            }
            inventory.append(entry)
            
            # 1. Copiar a carpeta de actividad si corresponde (ej. IAF/e/00160493)
            parent_name = path.parent.name
            if len(parent_name) == 8 and all(c in "0123456789abcdefABCDEF" for c in parent_name):
                act_dir = minigames_out / parent_name.lower()
                act_dir.mkdir(parents=True, exist_ok=True)
                dst_act = act_dir / path.name
                if not dst_act.exists():
                    shutil.copy2(path, dst_act)

            # 2. Copiar versión plana a minigames/ si no existe
            dst = minigames_out / path.name
            if not dst.exists():
                shutil.copy2(path, dst)

    inv_path = minigames_out / "inventory.json"
    with open(inv_path, "w", encoding="utf-8") as f:
        json.dump(inventory, f, indent=2, ensure_ascii=False)

    log(f"Inventario de minijuegos generado ({len(inventory)} interactivos registrados) -> {inv_path}", "SUCCESS")
    return len(inventory)


def generate_pack_files_and_db(
    output_dir: Path,
    output_pack_dir: Path,
    worlds: list,
    subcategories: dict,
    selected_articles: list,
    articles_meta: dict,
    articles_content: dict,
    resolved_media: dict,
    total_minigames_count: int
):
    """Crea manifest.json, categories.json, articles/<refid>.json y catalog.db con FTS5."""
    articles_dir = output_pack_dir / "articles"
    articles_dir.mkdir(parents=True, exist_ok=True)
    
    # 1. categories.json
    cat_path = output_pack_dir / "categories.json"
    with open(cat_path, "w", encoding="utf-8") as f:
        json.dump({'worlds': worlds}, f, indent=2, ensure_ascii=False)
    log(f"Categorías guardadas en {cat_path}", "SUCCESS")

    # 2. manifest.json
    manifest = {
        "pack_id": "00_encarta_clasico",
        "name": "Mi Primera Encarta (Clásico)",
        "version": "1.0.0",
        "language": "es-ES",
        "description": "Recursos educativos clásicos de Microsoft Mi Primera Encarta remasterizados para Linux nativo.",
        "author": "Microsoft Corporation / IntiEncarta Project",
        "license": "Uso estrictamente educativo / Fair Use personal",
        "stats": {
            "total_worlds": len(worlds),
            "total_categories": len(subcategories),
            "total_articles_indexed": len(selected_articles),
            "total_minigames_inventoried": total_minigames_count
        },
        "created_at": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())
    }
    manifest_path = output_pack_dir / "manifest.json"
    with open(manifest_path, "w", encoding="utf-8") as f:
        json.dump(manifest, f, indent=2, ensure_ascii=False)
    log(f"Manifiesto guardado en {manifest_path}", "SUCCESS")

    # 3. Base de datos SQLite FTS5 (conservando otros paquetes multipaquete)
    db_path = output_dir / "catalog.db"
    conn = sqlite3.connect(db_path)
    cur = conn.cursor()

    cur.execute("""
        CREATE TABLE IF NOT EXISTS categories (
            id TEXT PRIMARY KEY,
            title TEXT NOT NULL,
            world_id TEXT NOT NULL,
            world_name TEXT NOT NULL,
            article_count INTEGER DEFAULT 0,
            pack_id TEXT NOT NULL DEFAULT '00_encarta_clasico'
        )
    """)

    cur.execute("""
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
    """)

    cur.execute("""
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
    """)

    cur.execute("""
        CREATE VIRTUAL TABLE IF NOT EXISTS articles_fts USING fts5(
            id UNINDEXED,
            title,
            preview,
            content,
            tokenize='unicode61'
        )
    """)

    cur.execute("""
        CREATE TABLE IF NOT EXISTS pack_settings (
            pack_id TEXT PRIMARY KEY,
            enabled INTEGER NOT NULL DEFAULT 1
        )
    """)

    for tbl in ("categories", "articles", "media"):
        cols = [r[1] for r in cur.execute(f"PRAGMA table_info({tbl})").fetchall()]
        if "pack_id" not in cols:
            cur.execute(f"ALTER TABLE {tbl} ADD COLUMN pack_id TEXT NOT NULL DEFAULT '00_encarta_clasico'")

    cur.execute(
        "DELETE FROM articles_fts WHERE id IN (SELECT id FROM articles WHERE COALESCE(pack_id, '00_encarta_clasico') = '00_encarta_clasico')"
    )
    cur.execute("DELETE FROM media WHERE COALESCE(pack_id, '00_encarta_clasico') = '00_encarta_clasico'")
    cur.execute("DELETE FROM articles WHERE COALESCE(pack_id, '00_encarta_clasico') = '00_encarta_clasico'")
    cur.execute("DELETE FROM categories WHERE COALESCE(pack_id, '00_encarta_clasico') = '00_encarta_clasico'")

    # Insertar categorías
    for sc_id, sc in subcategories.items():
        cur.execute(
            "INSERT OR REPLACE INTO categories (id, title, world_id, world_name, article_count, pack_id) VALUES (?, ?, ?, ?, ?, '00_encarta_clasico')",
            (sc_id, sc['title'], sc['world_id'], sc['world_name'], len(sc['articles']))
        )

    # 4. Generar articles/<refid>.json e insertar en BD
    log(f"Generando archivos JSON de artículos e indexando en catalog.db...", "INFO")
    for aid in selected_articles:
        ameta = articles_meta.get(aid, {})
        acont = articles_content.get(aid, {'html': '', 'plain_text': ''})
        media_list = resolved_media.get(aid, [])
        
        has_img = int(any('image' in str(m.get('file_path', '')) for m in media_list))
        has_vid = int(any('video' in str(m.get('file_path', '')) for m in media_list))
        has_aud = int(any('audio' in str(m.get('file_path', '')) for m in media_list))

        rel_path = f"packs/00_encarta_clasico/articles/{aid}.json"
        
        article_data = {
            "id": aid,
            "pack_id": "00_encarta_clasico",
            "title": ameta.get('title', ''),
            "preview": ameta.get('preview', ''),
            "category_id": ameta.get('category_id', ''),
            "category_name": ameta.get('category_name', ''),
            "world_id": ameta.get('world_id', ''),
            "world_name": ameta.get('world_name', ''),
            "word_count": ameta.get('wordcount', 0),
            "html": acont['html'],
            "plain_text": acont['plain_text'],
            "media_refs": media_list
        }

        art_file = articles_dir / f"{aid}.json"
        with open(art_file, "w", encoding="utf-8") as f:
            json.dump(article_data, f, indent=2, ensure_ascii=False)

        # Insertar en BD
        cur.execute(
            """
            INSERT OR REPLACE INTO articles
            (id, title, category_id, category_name, world_id, world_name, preview, word_count, path, has_images, has_video, has_audio, pack_id)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '00_encarta_clasico')
            """,
            (
                aid,
                ameta.get('title', ''),
                ameta.get('category_id', ''),
                ameta.get('category_name', ''),
                ameta.get('world_id', ''),
                ameta.get('world_name', ''),
                ameta.get('preview', ''),
                ameta.get('wordcount', 0),
                rel_path,
                has_img,
                has_vid,
                has_aud
            )
        )

        cur.execute(
            "INSERT INTO articles_fts VALUES (?, ?, ?, ?)",
            (aid, ameta.get('title', ''), ameta.get('preview', ''), acont['plain_text'])
        )

        for m in media_list:
            cur.execute(
                "INSERT OR REPLACE INTO media (id, article_id, media_type, title, caption, credit, file_path, thumb_path, pack_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, '00_encarta_clasico')",
                (
                    m['id'],
                    aid,
                    m.get('group', 'media'),
                    m.get('title', ''),
                    m.get('caption', ''),
                    m.get('credit', ''),
                    m.get('file_path', ''),
                    m.get('thumb_path', '')
                )
            )

    cur.execute("INSERT OR IGNORE INTO pack_settings (pack_id, enabled) VALUES ('00_encarta_clasico', 1)")

    conn.commit()
    conn.close()
    log(f"Base de datos SQLite FTS5 generada en {db_path}", "SUCCESS")


def verify_pipeline(output_dir: Path, output_pack_dir: Path, selected_articles: list):
    """Verifica que no haya errores, enlaces rotos ni archivos vacíos."""
    log("Verificando integridad del paquete generado...", "INFO")
    errors = []

    # 1. Verificar manifest y categories
    if not (output_pack_dir / "manifest.json").exists():
        errors.append("Falta manifest.json")
    if not (output_pack_dir / "categories.json").exists():
        errors.append("Falta categories.json")

    # 2. Verificar BD y FTS5
    db_path = output_dir / "catalog.db"
    if not db_path.exists():
        errors.append("Falta catalog.db")
    else:
        conn = sqlite3.connect(db_path)
        cur = conn.cursor()
        res = cur.execute("SELECT count(*) FROM articles").fetchone()[0]
        if res != len(selected_articles):
            errors.append(f"Discrepancia en articles en BD: {res} vs {len(selected_articles)}")
            
        # Test de búsqueda FTS5
        for term in ['pulmones', 'flores']:
            fts_res = cur.execute(
                "SELECT title FROM articles_fts WHERE articles_fts MATCH ? LIMIT 1",
                (term,)
            ).fetchone()
            if not fts_res:
                errors.append(f"FTS5 no encontró resultados para término '{term}'")
            else:
                log(f"FTS5 prueba de búsqueda '{term}' OK -> {fts_res[0]}", "SUCCESS")
        conn.close()

    # 3. Verificar artículos JSON y enlaces multimedia
    broken_media = 0
    checked_media = 0
    for aid in selected_articles:
        art_path = output_pack_dir / f"articles/{aid}.json"
        if not art_path.exists():
            errors.append(f"Falta archivo JSON del artículo: {art_path}")
            continue
        try:
            with open(art_path, "r", encoding="utf-8") as f:
                data = json.load(f)
            for m in data.get('media_refs', []):
                for key in ['file_path', 'thumb_path']:
                    val = m.get(key)
                    if val:
                        checked_media += 1
                        m_file = output_pack_dir / val
                        if not m_file.exists() or m_file.stat().st_size == 0:
                            errors.append(f"Recurso multimedia faltante o vacío ({aid}): {val}")
                            broken_media += 1
        except Exception as e:
            errors.append(f"Error leyendo JSON {art_path}: {e}")

    log(f"Verificados {checked_media} enlaces multimedia. Enlaces rotos: {broken_media}.", "INFO")

    if errors:
        for err in errors[:10]:
            log(err, "ERROR")
        raise RuntimeError(f"La verificación falló con {len(errors)} errores.")
    
    log("¡Verificación 100% exitosa! Cero enlaces rotos y base de datos FTS5 lista.", "SUCCESS")


def main():
    parser = argparse.ArgumentParser(description="Extractor y conversor de Mi Primera Encarta a Linux Nativo.")
    parser.add_argument("--iso", default="/home/zetawwl/Descargas/encarta/Encarta.iso",
                        help="Ruta al archivo ISO de Encarta")
    parser.add_argument("--output-dir", default="~/.local/share/inti-encarta/",
                        help="Directorio de destino (default: ~/.local/share/inti-encarta/)")
    parser.add_argument("--build-dir", default="./build/extractor_temp",
                        help="Directorio temporal de trabajo (default: ./build/extractor_temp)")
    parser.add_argument("--limit", type=int, default=None,
                        help="Límite de artículos a procesar para pruebas rápidas")
    parser.add_argument("--workers", type=int, default=min(os.cpu_count() or 4, 8),
                        help="Número de procesos paralelos para conversión multimedia")
    
    args = parser.parse_args()

    iso_path = Path(args.iso).resolve()
    output_dir = Path(os.path.expanduser(args.output_dir)).resolve()
    build_dir = Path(args.build_dir).resolve()
    pack_dir = output_dir / "packs/00_encarta_clasico"

    log("=== IntiEncarta - Pipeline de Extracción e Indexación ===", "INFO")
    log(f"ISO Origen: {iso_path}", "INFO")
    log(f"Destino:    {output_dir}", "INFO")
    log(f"Pack:       {pack_dir}", "INFO")
    log(f"Límite:     {args.limit if args.limit else 'Completo (749 artículos)'}", "INFO")
    log(f"Workers:    {args.workers}", "INFO")

    if not iso_path.exists():
        log(f"No se encontró el archivo ISO en: {iso_path}", "ERROR")
        sys.exit(1)

    # 1. Compilar descompresor C
    emit_progress(5, "Compilando descompresor nativo de archivos .AKC...")
    script_dir = Path(__file__).resolve().parent
    c_source = script_dir / "decompress_akc.c"
    decompressor_bin = compile_decompressor(c_source, build_dir)

    # 2. Extraer archivos de la ISO sin root
    emit_progress(15, "Extrayendo archivos base desde la imagen ISO...")
    raw_dir = extract_iso_assets(iso_path, build_dir)

    # 3. Descomprimir CONTKDC y DATAKDC
    emit_progress(28, "Descomprimiendo contenedores CONTKDC.AKC y DATAKDC.AKC...")
    contkdc_bin, datakdc_bin = decompress_akc_files(raw_dir, build_dir, decompressor_bin)

    # 4. Desempaquetar paquetes Hxs/EIT e indexar assets
    emit_progress(40, "Desempaquetando recursos multimedia HxS / EIT...")
    asset_map = unpack_eit_containers(raw_dir, build_dir)

    # 5. Parsear metadatos y categorías
    emit_progress(50, "Analizando mundos, categorías y metadatos...")
    worlds, subcategories, articles_meta, media_meta = parse_metadata(datakdc_bin)

    # 6. Parsear contenidos de texto de artículos
    emit_progress(56, "Procesando textos HTML5 de artículos...")
    articles_content = parse_articles_content(contkdc_bin)

    # 7. Seleccionar artículos respetando --limit y garantizando artículos clave
    all_article_ids = list(articles_meta.keys())
    must_include = ['1121538642', '1121538643']  # Pulmones y Flores
    
    if args.limit and args.limit < len(all_article_ids):
        selected = list(must_include)
        # Añadir artículos de diferentes categorías para variedad
        for aid in all_article_ids:
            if aid not in selected:
                selected.append(aid)
            if len(selected) >= args.limit:
                break
    else:
        selected = all_article_ids

    log(f"Artículos seleccionados para extracción: {len(selected)}", "INFO")

    # 8. Convertir multimedia y procesar minigames
    emit_progress(60, "Convirtiendo imágenes, videos y audios multimedia...")
    resolved_media = process_multimedia_and_minigames(
        selected, articles_meta, media_meta, asset_map, pack_dir, workers=args.workers
    )
    emit_progress(86, "Inventariando actividades interactivas y minijuegos...")
    total_minigames = inventory_and_copy_all_minigames(asset_map, pack_dir)

    # 9. Generar manifest.json, categories.json, articles/<refid>.json y catalog.db
    emit_progress(92, "Generando manifest.json e indexando SQLite FTS5...")
    generate_pack_files_and_db(
        output_dir, pack_dir, worlds, subcategories, selected,
        articles_meta, articles_content, resolved_media, total_minigames
    )

    # 10. Validación integral
    emit_progress(97, "Verificando integridad de recursos y búsqueda...")
    verify_pipeline(output_dir, pack_dir, selected)

    emit_progress(100, "Importación completada con éxito")
    log("=== Proceso finalizado con éxito ===", "SUCCESS")


if __name__ == "__main__":
    main()
