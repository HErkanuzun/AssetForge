# SPDX-License-Identifier: AGPL-3.0-only
# Unreal'da arama: AssetForge'un her asset'e yazdığı metaveri (AssetForge.Id, .Name, .Kind, .Category, .Parent, .Project)
# Asset Registry etiketi olur. Content Browser'ın arama kutusunda "AssetForge.Id=P01" ya da "AssetForge.Kind=sfx" gibi
# aranır.
#   1) Config/DefaultGame.ini → Asset Manager → Metadata Tags For Asset Registry (editör her açılışta okur; dosyada başka
#      bir şeye dokunulmaz),
#   2) açık editörde hemen geçerli olur,
#   3) daha önce aktarılmış asset'ler yeniden kaydedilir: etiketler kaydederken çıkarılır.
import os
import re
import time

import unreal

AM_SECTION = "[/Script/Engine.AssetManagerSettings]"
AM_KEY = "MetaDataTagsForAssetRegistry"


def _ini_path():
    return os.path.join(unreal.Paths.convert_relative_path_to_full(unreal.Paths.project_config_dir()), "DefaultGame.ini")


def _read_ini(path):
    raw = b""
    if os.path.exists(path):
        with open(path, "rb") as f:
            raw = f.read()
    text = raw.decode("utf-8-sig") if raw else ""
    lines = text.splitlines()
    start = next((i for i, ln in enumerate(lines) if ln.strip() == AM_SECTION), -1)
    end = next((i for i in range(start + 1, len(lines)) if lines[i].strip().startswith("[")), len(lines)) if start >= 0 else len(lines)
    rx = re.compile(r"^[+.]?" + AM_KEY + r"=(.*)$")
    present = []
    if start >= 0:
        for ln in lines[start + 1 : end]:
            m = rx.match(ln.strip())
            if m and m.group(1).strip() not in present:
                present.append(m.group(1).strip())
    return raw, text, lines, start, end, present


def forge_search_ini(tags):
    """DefaultGame.ini'nin Asset Manager bölümüne eksik etiketleri ekler; (dosya, eklenenler, projede zaten olanlar)"""
    path = _ini_path()
    raw, text, lines, start, end, present = _read_ini(path)
    missing = [t for t in tags if t not in present]
    if not missing:
        return path, [], present
    if os.path.exists(path) and not os.access(path, os.W_OK):
        raise RuntimeError("DefaultGame.ini salt okunur (kaynak denetiminde kilitli olabilir): " + path)
    nl = "\r\n" if "\r\n" in text else "\n"
    add = ["+%s=%s" % (AM_KEY, t) for t in missing]
    if start < 0:
        if lines and lines[-1].strip():
            lines.append("")
        lines += [AM_SECTION] + add
    else:
        at = end
        while at > start + 1 and not lines[at - 1].strip():
            at -= 1
        lines[at:at] = add
    with open(path, "wb") as f:
        f.write((b"\xef\xbb\xbf" if raw.startswith(b"\xef\xbb\xbf") else b"") + (nl.join(lines) + nl).encode("utf-8"))
    return path, missing, present


def forge_search_live():
    """Açık editörde etkinleştirir. Asset Manager ayarı Python'a kapalı (sınıfı da özelliği de) ve editörde "set" komutu
    yasak: Unreal'ın RELOADCONFIG komutu ayarı diskten (az önce yazılan DefaultGame.ini'den) yeniden okur; ardından
    oluşturulan geçici bir ayar nesnesi etiketleri kendi açılışında etkinleştirir (ApplyMetaDataTagsSettings, motorun
    kendi yolu). Projenin ayar dosyası bu adımda değişmez."""
    cls = unreal.find_object(None, "/Script/Engine.AssetManagerSettings")
    if cls is None:
        raise RuntimeError("Asset Manager ayar sınıfı bulunamadı")
    unreal.SystemLibrary.execute_console_command(None, "RELOADCONFIG AssetManagerSettings")
    unreal.new_object(cls, name="AFSearchTags_%d" % int(time.time() * 1000))


def forge_search_resave(root, tag):
    """Kök klasörde AssetForge metaverisi olan ama henüz etiketi olmayan asset'leri yeniden kaydeder; (kaydedilen, zaten etiketli)"""
    ar = unreal.AssetRegistryHelpers.get_asset_registry()
    saved, tagged = 0, 0
    for d in ar.get_assets(unreal.ARFilter(package_paths=[root], recursive_paths=True, include_only_on_disk_assets=True)):
        if str(d.asset_class_path.asset_name) == "ObjectRedirector":
            continue
        if unreal.AssetRegistryHelpers.get_tag_value(d, tag):
            tagged += 1
            continue
        a = unreal.load_asset(str(d.package_name))
        if a is None or not unreal.EditorAssetLibrary.get_metadata_tag(a, tag):
            continue
        if unreal.EditorAssetLibrary.save_loaded_asset(a, False):
            saved += 1
    if saved:
        ar.scan_paths_synchronous([root], True)
    return saved, tagged
