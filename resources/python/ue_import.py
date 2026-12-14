# SPDX-License-Identifier: AGPL-3.0-only
# AssetForge — Unreal Editor içinde çalışan import betiği.
# AssetForge bu dosyanın başına MANIFEST değişkenini ekler. Elle çalıştırmak için export klasöründeki
# ue_import_*.py dosyasını Unreal'da File → Execute Python Script ile açabilirsiniz.
#
# MANIFEST = {
#   "master_material": "/Game/Materials/M_Master" | "",
#   "items": [ {"file": "...", "dest": "/Game/AssetForge/YAP", "name": "SM_...", "type": "static_mesh"|"skeletal_mesh"|"texture"|"sound",
#               "textures": {"BaseColor": "...png", "Normal": "...", "Roughness": "...", "Metallic": "..."},
#               # skeletal_mesh: "lods": [0.5, 0.25, 0.1], "ik_rig": true, "retarget_source_ik_rig": "/Game/.../IK_Mannequin"
#               # dynamic_sound: "layers": [{"file": "...wav", "name": "SW_..._L0", "base_rpm": 900}], "inputs": {"idle": 900, "max": 7000}
#               # ui_style: "textures": {"button": {"path": "/Game/.../T_...", "size": [w, h], "nine": [l, t, r, b]}, ...},
#               #   "sounds": {"hover": "/Game/.../Sounds/UI_..._Hover", "click": ...}, "button" / "checkbox" / "slider" / "common": varlık adları
#             } ]
# }

# Import'lar yalnız en üstte: Unreal 5.9+ MCP'si işlev içinde import olan betiği çalıştırmaz
import json
import math
import os
import struct
import tempfile
import time
import zlib

import unreal

asset_tools = unreal.AssetToolsHelpers.get_asset_tools()
results = []


def make_task(filename, dest, name, options=None):
    task = unreal.AssetImportTask()
    task.filename = filename
    task.destination_path = dest
    task.destination_name = name
    task.automated = True
    task.replace_existing = True
    task.save = True
    if options is not None:
        task.options = options
    return task


def _gltf_pipelines():
    """Projenin glTF içe aktarma yığınındaki Generic Assets pipeline'ları (Project Settings → Interchange)"""
    out = []
    try:
        c = unreal.get_default_object(unreal.InterchangeProjectSettings).get_editor_property("content_import_settings")
        stack = c.get_editor_property("pipeline_stacks")[c.get_editor_property("default_pipeline_stack")]
        paths = stack.get_editor_property("pipelines")
        for t in stack.get_editor_property("per_translator_pipelines"):
            if t.get_editor_property("translator") == unreal.InterchangeGLTFTranslator.static_class():
                paths = t.get_editor_property("pipelines")
        for sp in paths:
            a = unreal.load_asset(sp.export_text())
            if isinstance(a, unreal.InterchangeGenericAssetsPipeline):
                out.append(a)
    except Exception:  # noqa: BLE001 — Interchange yok / eski sürüm: varsayılan davranış
        pass
    return out


def import_one(task):
    # UE 5.8'in glTF varsayılanı asset'leri sahne ve tür alt klasörlerine koyar (SM_X/StaticMeshes/SM_X): mesh beklenen
    # yolda olmaz, LOD / çarpışma / materyal kurulumu atlanır. İçe aktarma süresince kapatılır (yalnız bellekte, bildirimsiz:
    # motor asset'i kirli işaretlenmez) ve sonra eski haline döner.
    restore = []
    if task.filename.lower().endswith((".glb", ".gltf")):
        never = unreal.PropertyAccessChangeNotifyMode.NEVER
        for p in _gltf_pipelines():
            old = (p.get_editor_property("scene_name_sub_folder"), p.get_editor_property("asset_type_sub_folders"))
            if any(old):
                restore.append((p, old))
                p.set_editor_property("scene_name_sub_folder", False, never)
                p.set_editor_property("asset_type_sub_folders", False, never)
    try:
        asset_tools.import_asset_tasks([task])
    finally:
        for p, (scene, types) in restore:
            p.set_editor_property("scene_name_sub_folder", scene, unreal.PropertyAccessChangeNotifyMode.NEVER)
            p.set_editor_property("asset_type_sub_folders", types, unreal.PropertyAccessChangeNotifyMode.NEVER)
    return list(task.imported_object_paths or [])


def imported_mesh(paths, dest, name, cls):
    """Beklenen yoldaki mesh; değilse içe aktarılanlar arasından (yolu sonuçta görünsün diye)"""
    mesh = unreal.load_asset(dest + "/" + name)
    if isinstance(mesh, cls):
        return mesh, ""
    for p in paths:
        a = unreal.load_asset(p.split(".")[0])
        if isinstance(a, cls):
            return a, a.get_path_name().split(".")[0]
    return None, ""


TEX_SETTINGS = {
    "Normal": (unreal.TextureCompressionSettings.TC_NORMALMAP, False),
    "Roughness": (unreal.TextureCompressionSettings.TC_MASKS, False),
    "Metallic": (unreal.TextureCompressionSettings.TC_MASKS, False),
    "AO": (unreal.TextureCompressionSettings.TC_MASKS, False),
    "ORM": (unreal.TextureCompressionSettings.TC_MASKS, False),
    "Height": (unreal.TextureCompressionSettings.TC_MASKS, False),
    "Opacity": (unreal.TextureCompressionSettings.TC_MASKS, False),
}

# ---------------------------------------------------------------------------
# AssetForge master materyalleri. Kullanıcı Proje Kitabı'nda kendi master materyalini vermezse
# <içerik kökü>/_Forge/Materials altında bir kez kurulur. Parametreler doku rollerinin adını taşır:
#   BaseColor (renk) × Tint, Normal, Roughness (G kanalı) × RoughnessScale, Metallic (B kanalı),
#   AO (R kanalı), Emissive × EmissiveStrength, Tiling. Gri tonlu ayrı haritalar da (R=G=B) paketli
#   ORM de aynı kanallardan doğru okunur.

FORGE_ROOT = (MANIFEST.get("forge_root") or "/Game/AssetForge").rstrip("/") + "/_Forge"  # noqa: F821
MEL = unreal.MaterialEditingLibrary


def _png_bytes(rgb, size=4):
    """Küçük düz renkli PNG (yalnız standart kütüphane)"""
    raw = b"".join(b"\x00" + bytes(rgb) * size for _ in range(size))

    def chunk(tag, data):
        return struct.pack(">I", len(data)) + tag + data + struct.pack(">I", zlib.crc32(tag + data) & 0xFFFFFFFF)

    return b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", size, size, 8, 2, 0, 0, 0)) + chunk(b"IDAT", zlib.compress(raw)) + chunk(b"IEND", b"")


def forge_texture(name, rgb, role):
    """Varsayılan doku (ör. beyaz maske, düz normal): sampler türüyle uyumlu sıkıştırma ayarıyla"""
    dest = FORGE_ROOT + "/Textures"
    path = dest + "/" + name
    if unreal.EditorAssetLibrary.does_asset_exist(path):
        return unreal.load_asset(path)
    f = os.path.join(tempfile.gettempdir(), name + ".png")
    with open(f, "wb") as fh:
        fh.write(_png_bytes(rgb))
    paths = import_one(make_task(f, dest, name))
    tex = unreal.load_asset(paths[0]) if paths else None
    if tex and role in TEX_SETTINGS:
        comp, srgb = TEX_SETTINGS[role]
        tex.set_editor_property("compression_settings", comp)
        tex.set_editor_property("srgb", srgb)
        unreal.EditorAssetLibrary.save_loaded_asset(tex)
    return tex


WIND_FUNC = "/Engine/Functions/Engine_MaterialFunctions01/WorldPositionOffset/SimpleGrassWind"


def add_wind(mat, expr, scalar, subsurface):
    """Rüzgâr: SimpleGrassWind → World Position Offset. Ağırlık modelin yerel yüksekliğinden (taban sabit, tepe en çok);
    LocalPosition örnek (instance) uzayında olduğundan dağıtılmış örneklerde de çalışır. Alt yüzey rengi = taban rengi."""
    func = unreal.load_asset(WIND_FUNC)
    if not func:
        results.append({"name": mat.get_name(), "imported": [], "errors": [], "notes": ["SimpleGrassWind bulunamadı; bitki materyali rüzgârsız"]})
        return

    def mask(src, out, x, y, b=True):
        m = expr(unreal.MaterialExpressionComponentMask, x, y)
        for ch, on in (("r", False), ("g", False), ("b", b), ("a", False)):
            m.set_editor_property(ch, on)
        MEL.connect_material_expressions(src, out, m, "")
        return m

    lp = expr(unreal.MaterialExpressionLocalPosition, -1400, 1300)
    bounds = expr(unreal.MaterialExpressionObjectLocalBounds, -1400, 1450)
    z = mask(lp, "", -1200, 1300)
    top = mask(bounds, "Max", -1200, 1450)
    top1 = expr(unreal.MaterialExpressionMax, -1000, 1450)
    MEL.connect_material_expressions(top, "", top1, "A")
    top1.set_editor_property("const_b", 1.0)
    h = expr(unreal.MaterialExpressionDivide, -850, 1350)
    MEL.connect_material_expressions(z, "", h, "A")
    MEL.connect_material_expressions(top1, "", h, "B")
    hs = expr(unreal.MaterialExpressionSaturate, -700, 1350)
    MEL.connect_material_expressions(h, "", hs, "")
    h2 = expr(unreal.MaterialExpressionMultiply, -550, 1350)
    MEL.connect_material_expressions(hs, "", h2, "A")
    MEL.connect_material_expressions(hs, "", h2, "B")
    weight = expr(unreal.MaterialExpressionMultiply, -400, 1350)
    MEL.connect_material_expressions(h2, "", weight, "A")
    MEL.connect_material_expressions(scalar("WindWeight", 1.0, -550, 1500), "", weight, "B")
    call = expr(unreal.MaterialExpressionMaterialFunctionCall, -200, 1300)
    call.set_editor_property("material_function", func)
    MEL.connect_material_expressions(scalar("WindIntensity", 0.4, -400, 1200), "", call, "WindIntensity")
    MEL.connect_material_expressions(weight, "", call, "WindWeight")
    MEL.connect_material_expressions(scalar("WindSpeed", 0.6, -400, 1600), "", call, "WindSpeed")
    # AdditionalWPO zorunlu giriş: sıfır vektör
    zero = expr(unreal.MaterialExpressionConstant3Vector, -400, 1700)
    zero.set_editor_property("constant", unreal.LinearColor(0.0, 0.0, 0.0, 0.0))
    MEL.connect_material_expressions(zero, "", call, "AdditionalWPO")
    MEL.connect_material_property(call, "", unreal.MaterialProperty.MP_WORLD_POSITION_OFFSET)
    MEL.connect_material_property(subsurface, "", unreal.MaterialProperty.MP_SUBSURFACE_COLOR)


def ensure_forge_material(variant="Standard"):
    """M_AF_Standard (opak) | M_AF_Masked (alfa kesmeli, çift yüz: yaprak, çit, kumaş) |
    M_AF_Foliage (alfa kesmeli, çift yüz, iki yüzlü bitki gölgelemesi, rüzgârda sallanır)"""
    name = "M_AF_" + variant
    dest = FORGE_ROOT + "/Materials"
    path = dest + "/" + name
    if unreal.EditorAssetLibrary.does_asset_exist(path):
        return unreal.load_asset(path)
    white = forge_texture("T_AF_White", (255, 255, 255), "BaseColor")
    white_m = forge_texture("T_AF_WhiteMask", (255, 255, 255), "AO")
    black_m = forge_texture("T_AF_BlackMask", (0, 0, 0), "Metallic")
    black = forge_texture("T_AF_Black", (0, 0, 0), "BaseColor")
    flat = forge_texture("T_AF_FlatNormal", (128, 128, 255), "Normal")
    mat = asset_tools.create_asset(name, dest, unreal.Material, unreal.MaterialFactoryNew())
    masked = variant in ("Masked", "Foliage")
    if masked:
        mat.set_editor_property("blend_mode", unreal.BlendMode.BLEND_MASKED)
        mat.set_editor_property("two_sided", True)
    if variant == "Foliage":
        mat.set_editor_property("shading_model", unreal.MaterialShadingModel.MSM_TWO_SIDED_FOLIAGE)
    S = unreal.MaterialSamplerType

    def expr(cls, x, y):
        return MEL.create_material_expression(mat, cls, x, y)

    def scalar(pname, value, x, y):
        e = expr(unreal.MaterialExpressionScalarParameter, x, y)
        e.set_editor_property("parameter_name", pname)
        e.set_editor_property("default_value", value)
        return e

    uv = expr(unreal.MaterialExpressionTextureCoordinate, -1400, 0)
    tiling = scalar("Tiling", 1.0, -1400, 120)
    uvm = expr(unreal.MaterialExpressionMultiply, -1200, 40)
    MEL.connect_material_expressions(uv, "", uvm, "A")
    MEL.connect_material_expressions(tiling, "", uvm, "B")

    def tex(pname, default, sampler, y):
        e = expr(unreal.MaterialExpressionTextureSampleParameter2D, -900, y)
        e.set_editor_property("parameter_name", pname)
        e.set_editor_property("texture", default)
        e.set_editor_property("sampler_type", sampler)
        MEL.connect_material_expressions(uvm, "", e, "UVs")
        return e

    def mul(a, a_out, b, y):
        m = expr(unreal.MaterialExpressionMultiply, -500, y)
        MEL.connect_material_expressions(a, a_out, m, "A")
        MEL.connect_material_expressions(b, "", m, "B")
        return m

    base = tex("BaseColor", white, S.SAMPLERTYPE_COLOR, -600)
    tint = expr(unreal.MaterialExpressionVectorParameter, -700, -700)
    tint.set_editor_property("parameter_name", "Tint")
    tint.set_editor_property("default_value", unreal.LinearColor(1, 1, 1, 1))
    MEL.connect_material_property(mul(base, "RGB", tint, -600), "", unreal.MaterialProperty.MP_BASE_COLOR)
    if masked:
        MEL.connect_material_property(base, "A", unreal.MaterialProperty.MP_OPACITY_MASK)
    if variant == "Foliage":
        add_wind(mat, expr, scalar, mul(base, "RGB", tint, -800))
    normal = tex("Normal", flat, S.SAMPLERTYPE_NORMAL, -300)
    MEL.connect_material_property(normal, "RGB", unreal.MaterialProperty.MP_NORMAL)
    rough = tex("Roughness", white_m, S.SAMPLERTYPE_MASKS, 0)
    MEL.connect_material_property(mul(rough, "G", scalar("RoughnessScale", 1.0, -700, 60), 0), "", unreal.MaterialProperty.MP_ROUGHNESS)
    metal = tex("Metallic", black_m, S.SAMPLERTYPE_MASKS, 300)
    MEL.connect_material_property(mul(metal, "B", scalar("MetallicScale", 1.0, -700, 360), 300), "", unreal.MaterialProperty.MP_METALLIC)
    ao = tex("AO", white_m, S.SAMPLERTYPE_MASKS, 600)
    MEL.connect_material_property(ao, "R", unreal.MaterialProperty.MP_AMBIENT_OCCLUSION)
    emis = tex("Emissive", black, S.SAMPLERTYPE_COLOR, 900)
    MEL.connect_material_property(mul(emis, "RGB", scalar("EmissiveStrength", 1.0, -700, 960), 900), "", unreal.MaterialProperty.MP_EMISSIVE_COLOR)
    MEL.layout_material_expressions(mat)
    MEL.recompile_material(mat)
    unreal.EditorAssetLibrary.save_loaded_asset(mat)
    return mat


def master_material(variant="Standard"):
    """Proje Kitabı'ndaki master materyal; boşsa AssetForge'unki; 'none' = FBX materyali kalsın"""
    master = (MANIFEST.get("master_material") or "").strip()  # noqa: F821
    if master.lower() == "none":
        return None
    if master:
        m = unreal.load_asset(master)
        if not m:
            raise RuntimeError("master materyal bulunamadı: " + master)
        return m
    return ensure_forge_material(variant)


# Doku rolü → master materyal parametresi. ORM paketi pürüzlülük ve metalik parametrelerine birlikte gider
# (G ve B kanalları okunur); AO yalnızca ayrı AO haritası varsa bağlanır.
ROLE_PARAMS = {"BaseColor": ["BaseColor"], "Normal": ["Normal"], "Roughness": ["Roughness"], "Metallic": ["Metallic"], "AO": ["AO"], "ORM": ["Roughness", "Metallic"], "Emissive": ["Emissive"]}


def make_material_instance(name, dest, tex_assets, variant="Standard", params=None):
    parent = master_material(variant)
    if parent is None:
        return None
    mi = fresh_asset(name, dest, unreal.MaterialInstanceConstant, unreal.MaterialInstanceConstantFactoryNew())
    MEL.set_material_instance_parent(mi, parent)
    custom = (MANIFEST.get("master_material") or "").strip() != ""  # noqa: F821
    for role, tex in tex_assets.items():
        # Kullanıcının kendi materyalinde parametre adları rol adlarıyla aynı kabul edilir
        for pname in [role] if custom else ROLE_PARAMS.get(role, []):
            MEL.set_material_instance_texture_parameter_value(mi, pname, tex)
    for pname, value in (params or {}).items():
        if isinstance(value, (list, tuple)):
            MEL.set_material_instance_vector_parameter_value(mi, pname, unreal.LinearColor(*value))
        else:
            MEL.set_material_instance_scalar_parameter_value(mi, pname, float(value))
    unreal.EditorAssetLibrary.save_loaded_asset(mi)
    return mi


def assign_material(mesh, mi, notes):
    if isinstance(mesh, unreal.StaticMesh):
        slots = len(mesh.get_editor_property("static_materials"))
        for i in range(max(1, slots)):
            mesh.set_material(i, mi)
        if slots > 1:
            notes.append("materyal %d yuvanın hepsine atandı (tek doku seti)" % slots)
    elif isinstance(mesh, unreal.SkeletalMesh):
        mats = mesh.get_editor_property("materials")
        for m in mats:
            m.set_editor_property("material_interface", mi)
        mesh.set_editor_property("materials", mats)
    unreal.EditorAssetLibrary.save_loaded_asset(mesh)


def import_textures(textures, dest, entry):
    out = {}
    for role, path in (textures or {}).items():
        if not os.path.exists(path):
            continue
        tname = os.path.splitext(os.path.basename(path))[0]
        paths = import_one(make_task(path, dest, tname))
        if not paths:
            continue
        tex = unreal.load_asset(paths[0])
        if role in TEX_SETTINGS and tex:
            comp, srgb = TEX_SETTINGS[role]
            tex.set_editor_property("compression_settings", comp)
            tex.set_editor_property("srgb", srgb)
            unreal.EditorAssetLibrary.save_loaded_asset(tex)
        out[role] = tex
        entry["imported"] += paths
    return out


# ---------------------------------------------------------------------------
# Statik mesh: Nanite, LOD'lar ve çarpışma (StaticMeshEditorSubsystem; eski sürümlerde EditorStaticMeshLibrary)


def _sm(fn, *a):
    sub = unreal.get_editor_subsystem(unreal.StaticMeshEditorSubsystem) if hasattr(unreal, "StaticMeshEditorSubsystem") else None
    if sub and hasattr(sub, fn):
        return getattr(sub, fn)(*a)
    return getattr(unreal.EditorStaticMeshLibrary, fn)(*a)


def setup_static(mesh, item, notes):
    if item.get("nanite"):
        try:
            ns = mesh.get_editor_property("nanite_settings")
            ns.set_editor_property("enabled", True)
            foliage = item.get("variant") == "Foliage"
            if foliage:
                # Bitki: Nanite uzakta üçgen azaltırken yaprak yüzeyini korur (inceltip yok etmez); impostor'a gerek kalmaz
                shape = getattr(getattr(unreal, "NaniteShapePreservation", None), "PRESERVE_AREA", None)
                if shape is not None:
                    ns.set_editor_property("shape_preservation", shape)
                else:  # UE 5.6 ve öncesi
                    ns.set_editor_property("b_preserve_area", True)
            mesh.set_editor_property("nanite_settings", ns)
            notes.append("Nanite açık" + (" (bitki: yaprak alanı korunur)" if foliage else ""))
        except Exception as e:  # noqa: BLE001
            notes.append("Nanite açılamadı: %s" % e)
    lods = item.get("lods") or []
    # LOD istendiyse (ya da mobil hedefse) Nanite kapalı olmalı: Unreal 5.8'in içe aktarıcısı yeni mesh'te Nanite'ı
    # kendiliğinden açabiliyor; açık kalırsa LOD'lar kullanılmaz, mobil işleyici ise Nanite çizmez
    if not item.get("nanite") and (lods or MANIFEST.get("mobile")):  # noqa: F821
        try:
            ns = mesh.get_editor_property("nanite_settings")
            if ns.get_editor_property("enabled"):
                ns.set_editor_property("enabled", False)
                mesh.set_editor_property("nanite_settings", ns)
                notes.append("Nanite kapatıldı (LOD kullanılır)")
        except Exception as e:  # noqa: BLE001
            notes.append("! Nanite kapatılamadı: %s" % e)
    if lods and not item.get("nanite"):
        try:
            opts = unreal.StaticMeshReductionOptions() if hasattr(unreal, "StaticMeshReductionOptions") else unreal.EditorScriptingMeshReductionOptions()
            settings = []
            screen = 1.0
            for pct in [1.0] + list(lods):
                cls = unreal.StaticMeshReductionSettings if hasattr(unreal, "StaticMeshReductionSettings") else unreal.EditorScriptingMeshReductionSettings
                s = cls()
                s.set_editor_property("percent_triangles", float(pct))
                s.set_editor_property("screen_size", screen)
                settings.append(s)
                screen *= 0.5
            opts.set_editor_property("auto_compute_lod_screen_size", True)
            opts.set_editor_property("reduction_settings", settings)
            n = _sm("set_lods", mesh, opts)
            notes.append("LOD: %d seviye (%s)" % (n, ", ".join("%d%%" % round(p * 100) for p in lods)))
        except Exception as e:  # noqa: BLE001
            notes.append("! statik LOD kurulamadı: %s" % e)
    mode = item.get("collision") or "auto"
    try:
        existing = _sm("get_simple_collision_count", mesh)
        if mode == "none":
            if existing:
                _sm("remove_collisions", mesh)
            notes.append("çarpışma yok")
        elif mode == "complex":
            body = mesh.get_editor_property("body_setup")
            body.set_editor_property("collision_trace_flag", unreal.CollisionTraceFlag.CTF_USE_COMPLEX_AS_SIMPLE)
            notes.append("çarpışma: karmaşık (mesh'in kendisi)")
        elif mode == "box":
            _sm("remove_collisions", mesh)
            _sm("add_simple_collisions", mesh, unreal.ScriptCollisionShapeType.BOX)
            notes.append("çarpışma: kutu")
        elif mode == "convex" or (mode == "auto" and not existing):
            hulls = int(item.get("hulls") or 6)
            _sm("set_convex_decomposition_collisions", mesh, hulls, 16, 100000)
            notes.append("çarpışma: %d dışbükey parçaya kadar (V-HACD)" % hulls)
        else:
            notes.append("çarpışma: %d UCX parçası (Blender)" % existing)
    except Exception as e:  # noqa: BLE001
        notes.append("! çarpışma kurulamadı: %s" % e)
    unreal.EditorAssetLibrary.save_loaded_asset(mesh)

# ---------------------------------------------------------------------------
# Dinamik motor sesi: devir katmanları → MetaSound (RPM + Throttle girişli)
# Her katman kendi taban devrine göre perdelenir: pitch = 12*log2(RPM/taban).
# Crossfade düğümü komşu katmanları karıştırır: konum = 12*log2(RPM/taban0) / aralık.
# Oyunda: AudioComponent.SetFloatParameter("RPM", devir), ("Throttle", 0..1).

def fresh_asset(name, dest, cls, factory):
    """Aynı adlı asset varsa onu yeniden kullanır (içeriğini çağıran sıfırlar), yoksa oluşturur."""
    path = dest + "/" + name
    if unreal.EditorAssetLibrary.does_asset_exist(path):
        existing = unreal.load_asset(path)
        if isinstance(existing, cls):
            return existing
        raise RuntimeError("%s zaten var ve türü farklı (%s)" % (path, type(existing).__name__))
    asset = asset_tools.create_asset(name, dest, cls, factory)
    if asset is None:
        raise RuntimeError("asset oluşturulamadı: " + path)
    return asset


def reset_ik_rig(ctrl):
    for c in list(ctrl.get_retarget_chains()):
        ctrl.remove_retarget_chain(c.get_editor_property("chain_name"))
    while ctrl.get_num_solvers() > 0:
        ctrl.remove_solver(0)
    for g in list(ctrl.get_all_goals()):
        ctrl.remove_goal(g.get_editor_property("goal_name"))


def _ms_ok(res, what):
    if isinstance(res, tuple):
        status = res[-1]
        value = res[0] if len(res) > 1 else None
    else:
        status, value = res, None
    if isinstance(status, unreal.MetaSoundBuilderResult) and status != unreal.MetaSoundBuilderResult.SUCCEEDED:
        raise RuntimeError("MetaSound adımı başarısız: " + what)
    return value


def _ms_lit(kind, value):
    sub = unreal.get_engine_subsystem(unreal.MetaSoundBuilderSubsystem)
    r = getattr(sub, "create_%s_meta_sound_literal" % kind)(value)
    return r[0] if isinstance(r, tuple) else r


def _ms_class(ns, name, variant=""):
    c = unreal.MetasoundFrontendClassName()
    c.set_editor_property("namespace", ns)
    c.set_editor_property("name", name)
    c.set_editor_property("variant", variant)
    return c


def build_engine_metasound(dest, name, waves, bases, max_rpm=None):
    sub = unreal.get_engine_subsystem(unreal.MetaSoundBuilderSubsystem)
    res = sub.create_source_builder(name + "_ForgeBuilder", unreal.MetaSoundOutputAudioFormat.MONO, False)
    builder, on_play, audio_outs = res[0], res[1], res[3]

    def node(ns, nm, variant=""):
        return _ms_ok(builder.add_node_by_class_name(_ms_class(ns, nm, variant)), "düğüm " + nm + " " + variant)

    def pin_in(h, n):
        return _ms_ok(builder.find_node_input_by_name(h, n), "giriş " + n)

    def pin_out(h, n):
        return _ms_ok(builder.find_node_output_by_name(h, n), "çıkış " + n)

    def link(out_pin, in_pin, what):
        _ms_ok(builder.connect_nodes(out_pin, in_pin), "bağlantı " + what)

    def default(in_pin, kind, value):
        _ms_ok(builder.set_node_input_default(in_pin, _ms_lit(kind, value)), "varsayılan")

    rpm = _ms_ok(builder.add_graph_input_node("RPM", "Float", _ms_lit("float", float(bases[0])), False), "RPM girişi")
    thr = _ms_ok(builder.add_graph_input_node("Throttle", "Float", _ms_lit("float", 1.0), False), "Throttle girişi")
    # RPMAlpha (0-1): yalnızca devir oranı gönderen araçlar için. Etkin devir = RPM + alpha * (max - rölanti);
    # RPM varsayılanı rölanti olduğundan, RPM gönderen oyunlarda alpha 0 kalır ve davranış değişmez.
    alpha = _ms_ok(builder.add_graph_input_node("RPMAlpha", "Float", _ms_lit("float", 0.0), False), "RPMAlpha girişi")
    span = max(1.0, float(max_rpm or bases[-1] * 1.15) - float(bases[0]))
    a_mul = node("UE", "Multiply", "Float")
    link(alpha, pin_in(a_mul, "PrimaryOperand"), "alpha→çarp")
    default(pin_in(a_mul, "AdditionalOperands"), "float", span)
    a_add = node("UE", "Add", "Float")
    link(rpm, pin_in(a_add, "PrimaryOperand"), "rpm→topla")
    link(pin_out(a_mul, "Out"), pin_in(a_add, "AdditionalOperands"), "alpha devri→topla")
    rpm = pin_out(a_add, "Out")

    def semitones_from(base):
        mul = node("UE", "Multiply", "Float")
        link(rpm, pin_in(mul, "PrimaryOperand"), "rpm→çarp")
        default(pin_in(mul, "AdditionalOperands"), "float", 1.0 / float(base))
        st = node("UE", "Frequency Multiplier to Semitone", "Float")
        link(pin_out(mul, "Out"), pin_in(st, "Frequency Multiplier"), "oran→yarım ton")
        return pin_out(st, "Semitones")

    players = []
    for wave, base in zip(waves, bases, strict=False):
        wp = node("UE", "Wave Player", "Mono")
        link(on_play, pin_in(wp, "Play"), "OnPlay→Play")
        default(pin_in(wp, "Wave Asset"), "object", wave)
        default(pin_in(wp, "Loop"), "bool", True)
        link(semitones_from(base), pin_in(wp, "Pitch Shift"), "perde")
        players.append(pin_out(wp, "Out Mono"))

    if len(players) == 1:
        mixed = players[0]
    else:
        n = len(players)
        step = 12.0 * math.log2(float(bases[1]) / float(bases[0]))
        xf = node("Crossfade", "Trigger Route (Audio, %d)" % n, "Audio")
        pos = node("UE", "Multiply", "Float")
        link(semitones_from(bases[0]), pin_in(pos, "PrimaryOperand"), "konum")
        default(pin_in(pos, "AdditionalOperands"), "float", 1.0 / step)
        link(pin_out(pos, "Out"), pin_in(xf, "Crossfade Value"), "konum→crossfade")
        for i, p in enumerate(players):
            link(p, pin_in(xf, "In %d" % i), "katman %d" % i)
        mixed = pin_out(xf, "Out")

    # Gaz: yükte tam ses, gaz kesikken biraz kısık
    rng = node("MapRange", "MapRange", "Float")
    link(thr, pin_in(rng, "In"), "throttle")
    default(pin_in(rng, "In Range A"), "float", 0.0)
    default(pin_in(rng, "In Range B"), "float", 1.0)
    default(pin_in(rng, "Out Range A"), "float", 0.55)
    default(pin_in(rng, "Out Range B"), "float", 1.0)
    default(pin_in(rng, "Clamped"), "bool", True)
    gain = node("UE", "Multiply", "Audio by Float")
    link(mixed, pin_in(gain, "PrimaryOperand"), "ses→kazanç")
    link(pin_out(rng, "Out Value"), pin_in(gain, "AdditionalOperands"), "gaz→kazanç")
    link(pin_out(gain, "Out"), audio_outs[0], "çıkış")

    path = dest + "/" + name
    if unreal.EditorAssetLibrary.does_asset_exist(path):
        # Kayıtlı MetaSound üzerine yazılamıyor: eskisini kenara al, yenisini aynı adla kur
        old = "%s/_Old/%s_%d" % (dest, name, int(time.time()))
        if not unreal.EditorAssetLibrary.rename_asset(path, old):
            raise RuntimeError("eski MetaSound taşınamadı: " + path)
        unreal.EditorAssetLibrary.delete_asset(old)
    editor = unreal.get_editor_subsystem(unreal.MetaSoundEditorSubsystem)
    _ms_ok(editor.build_to_asset(builder, "AssetForge", name, dest), "asset kaydı")
    unreal.EditorAssetLibrary.save_asset(path)
    return path


# ---------------------------------------------------------------------------
# Ses altyapısı: ses sınıfları (karışım grupları), 3B ses için attenuation, eşzamanlılık sınırı.
# <içerik kökü>/_Forge/Audio altında bir kez kurulur; her SoundWave amacına göre bağlanır.

SOUND_CLASSES = {"music": "SC_Music", "sfx": "SC_SFX", "voice": "SC_Voice", "ambience": "SC_Ambience", "ui": "SC_UI"}


def _ensure_asset(dest, name, cls, factory):
    path = dest + "/" + name
    if unreal.EditorAssetLibrary.does_asset_exist(path):
        return unreal.load_asset(path), False
    return asset_tools.create_asset(name, dest, cls, factory), True


def ensure_audio_infra(purpose):
    dest = FORGE_ROOT + "/Audio"
    master, _ = _ensure_asset(dest, "SC_Master", unreal.SoundClass, unreal.SoundClassFactory())
    sc, made = _ensure_asset(dest, SOUND_CLASSES.get(purpose, "SC_SFX"), unreal.SoundClass, unreal.SoundClassFactory())
    if made:
        try:
            sc.set_editor_property("parent_class", master)
        except Exception:  # noqa: BLE001
            pass
        unreal.EditorAssetLibrary.save_loaded_asset(sc)
        # alt sınıf bağlanınca üst sınıfın listesi de değişir
        unreal.EditorAssetLibrary.save_loaded_asset(master)
    att = None
    if purpose in ("sfx", "voice"):
        att, made = _ensure_asset(dest, "ATT_%s" % ("Voice" if purpose == "voice" else "SFX"), unreal.SoundAttenuation, unreal.SoundAttenuationFactory())
        if made:
            try:
                st = att.get_editor_property("attenuation")
                st.set_editor_property("falloff_distance", 1500.0 if purpose == "voice" else 3000.0)
                att.set_editor_property("attenuation", st)
            except Exception:  # noqa: BLE001
                pass
            unreal.EditorAssetLibrary.save_loaded_asset(att)
    con = None
    if purpose in ("sfx", "ui"):
        con, made = _ensure_asset(dest, "CON_%s" % purpose.upper(), unreal.SoundConcurrency, unreal.SoundConcurrencyFactory())
        if made:
            try:
                cs = con.get_editor_property("concurrency")
                cs.set_editor_property("max_count", 8 if purpose == "sfx" else 4)
                con.set_editor_property("concurrency", cs)
            except Exception:  # noqa: BLE001
                pass
            unreal.EditorAssetLibrary.save_loaded_asset(con)
    return sc, att, con


def setup_sound(wave, item, notes):
    purpose = item.get("purpose") or "sfx"
    sc, att, con = ensure_audio_infra(purpose)
    wave.set_editor_property("sound_class_object", sc)
    wave.set_editor_property("looping", bool(item.get("loop")))
    if att:
        wave.set_editor_property("attenuation_settings", att)
    if con:
        try:
            wave.set_editor_property("concurrency_set", [con])
        except Exception:  # noqa: BLE001 — TSet bazı sürümlerde Python'a kapalı
            pass
    text = item.get("subtitle") or ""
    if text:
        try:
            cue = unreal.SubtitleCue()
            cue.set_editor_property("text", text)
            cue.set_editor_property("time", 0.0)
            wave.set_editor_property("subtitles", [cue])
            notes.append("altyazı: %s" % text[:60])
        except Exception as e:  # noqa: BLE001
            notes.append("! altyazı eklenemedi: %s" % e)
        try:
            # eski sürümler (UE 5.7 ve öncesi) konuşma metnini ayrıca tutar
            wave.set_editor_property("spoken_text", text)
        except Exception:  # noqa: BLE001
            pass
    unreal.EditorAssetLibrary.save_loaded_asset(wave)
    space = (", 3B (" + att.get_name() + ")") if att else ", 2B"
    notes.append("%s → %s%s%s" % (wave.get_name(), sc.get_name(), space, ", döngü" if item.get("loop") else ""))


class _MsGraph:
    """MetaSound builder kısayolları"""

    def __init__(self, name, stereo, one_shot=False):
        sub = unreal.get_engine_subsystem(unreal.MetaSoundBuilderSubsystem)
        fmt = unreal.MetaSoundOutputAudioFormat.STEREO if stereo else unreal.MetaSoundOutputAudioFormat.MONO
        # OnFinished çıkışı yalnızca tek seferlik (one-shot) kaynakta vardır; döngülü kaynakta yoktur
        res = sub.create_source_builder(name + "_ForgeBuilder", fmt, one_shot)
        self.builder, self.on_play, self.on_finished, self.outs = res[0], res[1], res[2], res[3]

    def node(self, ns, nm, variant=""):
        return _ms_ok(self.builder.add_node_by_class_name(_ms_class(ns, nm, variant)), "düğüm " + nm + " " + variant)

    def pin_in(self, h, n):
        return _ms_ok(self.builder.find_node_input_by_name(h, n), "giriş " + n)

    def pin_out(self, h, n):
        return _ms_ok(self.builder.find_node_output_by_name(h, n), "çıkış " + n)

    def link(self, o, i, what):
        _ms_ok(self.builder.connect_nodes(o, i), "bağlantı " + what)

    def default(self, pin, kind, value):
        _ms_ok(self.builder.set_node_input_default(pin, _ms_lit(kind, value)), "varsayılan")

    def save(self, dest, name):
        path = dest + "/" + name
        if unreal.EditorAssetLibrary.does_asset_exist(path):
            old = "%s/_Old/%s_%d" % (dest, name, int(time.time()))
            if not unreal.EditorAssetLibrary.rename_asset(path, old):
                raise RuntimeError("eski MetaSound taşınamadı: " + path)
            unreal.EditorAssetLibrary.delete_asset(old)
        editor = unreal.get_editor_subsystem(unreal.MetaSoundEditorSubsystem)
        _ms_ok(editor.build_to_asset(self.builder, "AssetForge", name, dest), "asset kaydı")
        unreal.EditorAssetLibrary.save_asset(path)
        return path


def build_variants_metasound(dest, name, waves):
    """Her çalışta varyasyonlardan rastgele biri (aynısı üst üste gelmez), ±1 yarım ton perde farkıyla."""
    g = _MsGraph(name, False, one_shot=True)
    sub = unreal.get_engine_subsystem(unreal.MetaSoundBuilderSubsystem)
    lit = sub.create_object_array_meta_sound_literal(waves)
    arr = _ms_ok(g.builder.add_graph_input_node("Waves", "WaveAsset:Array", lit[0] if isinstance(lit, tuple) else lit, False), "Waves girişi")
    pick = g.node("Array", "Random Get", "WaveAsset:Array")
    g.link(g.on_play, g.pin_in(pick, "Next"), "OnPlay→Random")
    g.link(arr, g.pin_in(pick, "In Array"), "dizi")
    g.default(g.pin_in(pick, "No Repeats"), "int", 1)
    pitch = g.node("UE", "RandomFloat")
    g.link(g.on_play, g.pin_in(pitch, "Next"), "OnPlay→perde")
    g.default(g.pin_in(pitch, "Min"), "float", -1.0)
    g.default(g.pin_in(pitch, "Max"), "float", 1.0)
    wp = g.node("UE", "Wave Player", "Mono")
    g.link(g.pin_out(pick, "On Next"), g.pin_in(wp, "Play"), "seçim→Play")
    g.link(g.pin_out(pick, "Value"), g.pin_in(wp, "Wave Asset"), "seçilen ses")
    g.link(g.pin_out(pitch, "Value"), g.pin_in(wp, "Pitch Shift"), "perde")
    g.link(g.pin_out(wp, "Out Mono"), g.outs[0], "çıkış")
    g.link(g.pin_out(wp, "On Finished"), g.on_finished, "bitiş")
    return g.save(dest, name)


def build_music_states_metasound(dest, name, waves):
    """Durum döngüleri birlikte çalar; "State" (0..N-1) aralarında yumuşak geçiş yapar.
    Oyunda: AudioComponent.SetFloatParameter("State", 0=keşif … N-1=savaş)."""
    g = _MsGraph(name, True)
    state = _ms_ok(g.builder.add_graph_input_node("State", "Float", _ms_lit("float", 0.0), False), "State girişi")
    lefts, rights = [], []
    for w in waves:
        wp = g.node("UE", "Wave Player", "Stereo")
        g.link(g.on_play, g.pin_in(wp, "Play"), "OnPlay→Play")
        g.default(g.pin_in(wp, "Wave Asset"), "object", w)
        g.default(g.pin_in(wp, "Loop"), "bool", True)
        lefts.append(g.pin_out(wp, "Out Left"))
        rights.append(g.pin_out(wp, "Out Right"))
    for ch, pins in ((0, lefts), (1, rights)):
        if len(pins) == 1:
            g.link(pins[0], g.outs[ch], "çıkış")
            continue
        xf = g.node("Crossfade", "Trigger Route (Audio, %d)" % len(pins), "Audio")
        g.link(state, g.pin_in(xf, "Crossfade Value"), "State→crossfade")
        for i, pin in enumerate(pins):
            g.link(pin, g.pin_in(xf, "In %d" % i), "durum %d" % i)
        g.link(g.pin_out(xf, "Out"), g.outs[ch], "çıkış")
    return g.save(dest, name)


# ---------------------------------------------------------------------------
# Karakter: LOD'lar + IK Rig + (varsa) Manny → karakter retargeter

def setup_character(mesh, dest, base, lods, source_ik_rig_path):
    out, notes = [], []
    if lods:
        # LOD yüzdeleri bir SkeletalMeshLODSettings asset'i üzerinden verilir (lod_info Python'a kapalı)
        fac = unreal.DataAssetFactory()
        fac.set_editor_property("data_asset_class", unreal.SkeletalMeshLODSettings)
        lod_asset = fresh_asset("LODS_" + base, dest, unreal.SkeletalMeshLODSettings, fac)
        screens = [1.0, 0.5, 0.25, 0.12, 0.06, 0.03]
        groups = []
        for i, pct in enumerate([1.0] + list(lods)):
            g = unreal.SkeletalMeshLODGroupSettings()
            opt = g.get_editor_property("reduction_settings")
            opt.set_editor_property("num_of_triangles_percentage", float(pct))
            g.set_editor_property("reduction_settings", opt)
            ss = unreal.PerPlatformFloat()
            ss.set_editor_property("default", screens[min(i, len(screens) - 1)])
            g.set_editor_property("screen_size", ss)
            groups.append(g)
        lod_asset.set_editor_property("lod_groups", groups)
        unreal.EditorAssetLibrary.save_loaded_asset(lod_asset)
        mesh.set_editor_property("lod_settings", lod_asset)
        sub = unreal.get_editor_subsystem(unreal.SkeletalMeshEditorSubsystem)
        if sub.regenerate_lod(mesh, len(groups), True, False):
            counts = [sub.get_num_verts(mesh, i) for i in range(sub.get_lod_count(mesh))]
            notes.append("LOD: %d seviye (%s) · vertex: %s" % (len(groups), ", ".join("%d%%" % round(p * 100) for p in lods), "/".join(str(c) for c in counts)))
        else:
            notes.append("! LOD üretilemedi")
        unreal.EditorAssetLibrary.save_loaded_asset(mesh)
        out.append(lod_asset.get_path_name())

    rig = fresh_asset("IK_" + base, dest, unreal.IKRigDefinition, unreal.IKRigDefinitionFactory())
    ctrl = unreal.IKRigController.get_controller(rig)
    reset_ik_rig(ctrl)
    ctrl.set_skeletal_mesh(mesh)
    chains = ctrl.apply_auto_generated_retarget_definition()
    fbik = ctrl.apply_auto_fbik()
    unreal.EditorAssetLibrary.save_loaded_asset(rig)
    out.append(rig.get_path_name())
    notes.append("IK Rig: zincirler %s, FBIK %s" % ("otomatik" if chains else "tanınmadı", "var" if fbik else "yok"))

    if source_ik_rig_path and unreal.EditorAssetLibrary.does_asset_exist(source_ik_rig_path):
        src = unreal.load_asset(source_ik_rig_path)
        rtg = fresh_asset("RTG_Manny_To_" + base, dest, unreal.IKRetargeter, unreal.IKRetargetFactory())
        rc = unreal.IKRetargeterController.get_controller(rtg)
        rc.remove_all_ops()
        rc.set_ik_rig(unreal.RetargetSourceOrTarget.SOURCE, src)
        rc.set_ik_rig(unreal.RetargetSourceOrTarget.TARGET, rig)
        rc.add_default_ops()
        rc.assign_ik_rig_to_all_ops(unreal.RetargetSourceOrTarget.SOURCE, src)
        rc.assign_ik_rig_to_all_ops(unreal.RetargetSourceOrTarget.TARGET, rig)
        rc.auto_map_chains(unreal.AutoMapChainType.FUZZY, True)
        rc.auto_align_all_bones(unreal.RetargetSourceOrTarget.TARGET)
        unreal.EditorAssetLibrary.save_loaded_asset(rtg)
        out.append(rtg.get_path_name())
        notes.append("Retargeter: Manny → " + base)
    elif source_ik_rig_path:
        notes.append("· Manny IK Rig bulunamadı (%s); retargeter atlandı" % source_ik_rig_path)
    return out, notes


# ---------------------------------------------------------------------------
# Kimodo animasyonu: ortak SOMA iskeletine import → IK Rig → hedef karakterlere toplu retarget

def ensure_ik_rig(mesh, dest, base):
    path = dest + "/IK_" + base
    if unreal.EditorAssetLibrary.does_asset_exist(path):
        return unreal.load_asset(path)
    rig = fresh_asset("IK_" + base, dest, unreal.IKRigDefinition, unreal.IKRigDefinitionFactory())
    ctrl = unreal.IKRigController.get_controller(rig)
    ctrl.set_skeletal_mesh(mesh)
    ctrl.apply_auto_generated_retarget_definition()
    ctrl.apply_auto_fbik()
    unreal.EditorAssetLibrary.save_loaded_asset(rig)
    return rig


def make_retargeter(name, dest, src_rig, tgt_rig):
    rtg = fresh_asset(name, dest, unreal.IKRetargeter, unreal.IKRetargetFactory())
    rc = unreal.IKRetargeterController.get_controller(rtg)
    rc.remove_all_ops()
    rc.set_ik_rig(unreal.RetargetSourceOrTarget.SOURCE, src_rig)
    rc.set_ik_rig(unreal.RetargetSourceOrTarget.TARGET, tgt_rig)
    rc.add_default_ops()
    rc.assign_ik_rig_to_all_ops(unreal.RetargetSourceOrTarget.SOURCE, src_rig)
    rc.assign_ik_rig_to_all_ops(unreal.RetargetSourceOrTarget.TARGET, tgt_rig)
    rc.auto_map_chains(unreal.AutoMapChainType.FUZZY, True)
    rc.auto_align_all_bones(unreal.RetargetSourceOrTarget.TARGET)
    unreal.EditorAssetLibrary.save_loaded_asset(rtg)
    return rtg


def apply_clip_meta(anim, item):
    """Döngü bayrağı + ayak basışı sync marker'ları (L/R) — Blend Space / Motion Matching senkronu için."""
    notes = []
    if item.get("loop") is not None:
        try:
            anim.set_editor_property("loop", bool(item["loop"]))
        except Exception:  # noqa: BLE001 — eski sürümlerde yok
            pass
    mk = item.get("markers") or {}
    if mk.get("L") or mk.get("R"):
        lib = unreal.AnimationLibrary
        try:
            lib.remove_animation_sync_markers_by_track(anim, "FootSync")
        except Exception:  # noqa: BLE001
            pass
        if "FootSync" not in [str(n) for n in lib.get_animation_notify_track_names(anim)]:
            lib.add_animation_notify_track(anim, "FootSync")
        length = anim.get_play_length()
        n = 0
        for side in ("L", "R"):
            for t in mk.get(side) or []:
                if 0 <= t <= length:
                    lib.add_animation_sync_marker(anim, side, float(t), "FootSync")
                    n += 1
        notes.append("sync marker: %d (L/R)" % n)
    return notes


def import_kimodo_anim(item, entry):
    soma_dest = item.get("soma_dest") or "/Game/AssetForge/Animation/SOMA"
    soma_path = soma_dest + "/SK_ForgeSOMA"
    clip = item["name"]
    opts = unreal.FbxImportUI()
    opts.import_animations = True
    opts.import_materials = False
    opts.import_textures = False
    first = not unreal.EditorAssetLibrary.does_asset_exist(soma_path)
    if first:
        opts.import_mesh = True
        opts.import_as_skeletal = True
        opts.mesh_type_to_import = unreal.FBXImportType.FBXIT_SKELETAL_MESH
        paths = import_one(make_task(item["file"], soma_dest, "SK_ForgeSOMA", opts))
    else:
        soma_mesh = unreal.load_asset(soma_path)
        opts.import_mesh = False
        opts.import_as_skeletal = True
        opts.skeleton = soma_mesh.get_editor_property("skeleton")
        opts.mesh_type_to_import = unreal.FBXImportType.FBXIT_ANIMATION
        paths = import_one(make_task(item["file"], soma_dest, clip, opts))
    anim = None
    for p in paths:
        a = unreal.load_asset(p)
        if isinstance(a, unreal.AnimSequence):
            anim = a
    if anim is None:
        raise RuntimeError("FBX'ten animasyon çıkmadı")
    want = soma_dest + "/" + clip
    if anim.get_path_name().split(".")[0] != want:
        if unreal.EditorAssetLibrary.does_asset_exist(want):
            unreal.EditorAssetLibrary.delete_asset(want)
        unreal.EditorAssetLibrary.rename_asset(anim.get_path_name().split(".")[0], want)
        anim = unreal.load_asset(want)
    if item.get("root_motion", True):
        anim.set_editor_property("enable_root_motion", True)
    entry["notes"] += apply_clip_meta(anim, item)
    unreal.EditorAssetLibrary.save_loaded_asset(anim)
    entry["imported"].append(want)
    entry["notes"].append("Kimodo klibi: %s (%.1f sn)" % (clip, anim.get_editor_property("sequence_length") if hasattr(anim, "sequence_length") else 0))

    soma_mesh = unreal.load_asset(soma_path)
    soma_rig = ensure_ik_rig(soma_mesh, soma_dest, "ForgeSOMA")
    for tgt in item.get("targets") or []:
        mesh = unreal.load_asset(tgt["mesh"])
        if not isinstance(mesh, unreal.SkeletalMesh):
            entry["errors"].append("hedef karakter bulunamadı: " + tgt["mesh"])
            continue
        tdir = tgt["mesh"].rsplit("/", 1)[0]
        tbase = tgt["base"]
        tgt_rig = unreal.load_asset(tgt.get("ik_rig") or (tdir + "/IK_" + tbase)) or ensure_ik_rig(mesh, tdir, tbase)
        rtg_name = "RTG_SOMA_To_" + tbase
        rtg_path = tdir + "/" + rtg_name
        rtg = unreal.load_asset(rtg_path) if unreal.EditorAssetLibrary.does_asset_exist(rtg_path) else make_retargeter(rtg_name, tdir, soma_rig, tgt_rig)
        inputs = unreal.IKRetargetBatchOperationInputs()
        inputs.set_editor_property("assets_to_retarget", [unreal.EditorAssetLibrary.find_asset_data(want)])
        inputs.set_editor_property("ik_retarget_asset", rtg)
        inputs.set_editor_property("search", "AS_SOMA_")
        inputs.set_editor_property("replace", "A_%s_" % tbase)
        inputs.set_editor_property("overwrite_existing_files", True)
        inputs.set_editor_property("include_referenced_assets", False)
        out_dir = tgt.get("dest") or (tdir + "/Animations")
        for key, val in (("target_path", out_dir), ("use_source_path", False), ("source_mesh", soma_mesh), ("target_mesh", mesh)):
            try:
                inputs.set_editor_property(key, val)
            except Exception:  # noqa: BLE001 — alan bu sürümde yoksa geç
                pass
        made = unreal.IKRetargetBatchOperation.run_batch_retarget(inputs)
        for ad in made or []:
            entry["imported"].append(str(ad.package_name))
            out = unreal.load_asset(str(ad.package_name))
            if isinstance(out, unreal.AnimSequence):
                apply_clip_meta(out, item)
                if item.get("root_motion", True):
                    out.set_editor_property("enable_root_motion", True)
                unreal.EditorAssetLibrary.save_loaded_asset(out)
        entry["notes"].append("retarget → %s: %d animasyon" % (tbase, len(made or [])))


# ---------------------------------------------------------------------------
# 2D: UI dokuları, 9-slice fırça, Paper2D sprite / tileset, VFX flipbook materyali ve Niagara sistemi


def import_texture(item, entry):
    paths = import_one(make_task(item["file"], item["dest"], item["name"]))
    if not paths:
        raise RuntimeError("doku içe aktarılamadı: " + item["file"])
    entry["imported"] += paths
    return unreal.load_asset(paths[0])


def setup_ui_texture(tex, pixel=False, ui=True):
    """UI / sprite dokusu: mip yok, akış yok, UI sıkıştırması; piksel sanatta en yakın komşu süzgeci"""
    try:
        if ui:
            tex.set_editor_property("lod_group", unreal.TextureGroup.TEXTUREGROUP_UI)
            tex.set_editor_property("compression_settings", unreal.TextureCompressionSettings.TC_EDITOR_ICON)
            tex.set_editor_property("mip_gen_settings", unreal.TextureMipGenSettings.TMGS_NO_MIPMAPS)
            tex.set_editor_property("never_stream", True)
        if pixel:
            tex.set_editor_property("filter", unreal.TextureFilter.TF_NEAREST)
            if not ui:
                tex.set_editor_property("lod_group", unreal.TextureGroup.TEXTUREGROUP_PIXELS2D)
                tex.set_editor_property("compression_settings", unreal.TextureCompressionSettings.TC_EDITOR_ICON)
        unreal.EditorAssetLibrary.save_loaded_asset(tex)
    except Exception as e:  # noqa: BLE001
        unreal.log_warning("UI doku ayarı: %s" % e)


def make_slate_brush(name, dest, tex, nine, size):
    """9-slice (Box) fırça: kenarlar gerilmez, orta bölge gerilir. Margin 0-1 oranı."""
    factory = getattr(unreal, "SlateBrushAssetFactory", None)
    asset, _ = _ensure_asset(dest, name, unreal.SlateBrushAsset, factory() if factory else None)
    if asset is None:
        raise RuntimeError("SlateBrushAsset oluşturulamadı")
    w, h = max(1, size[0]), max(1, size[1])
    brush = unreal.SlateBrush()
    brush.set_editor_property("resource_object", tex)
    brush.set_editor_property("draw_as", unreal.SlateBrushDrawType.BOX)
    brush.set_editor_property("margin", unreal.Margin(nine[0] / w, nine[1] / h, nine[2] / w, nine[3] / h))
    for vec in ("DeprecateSlateVector2D", "Vector2D"):
        cls = getattr(unreal, vec, None)
        if cls is None:
            continue
        try:
            brush.set_editor_property("image_size", cls(w, h))
            break
        except Exception:  # noqa: BLE001
            continue
    asset.set_editor_property("brush", brush)
    unreal.EditorAssetLibrary.save_loaded_asset(asset)
    return asset


def _ui_brush(path, size, nine):
    """Doku yolundan Slate fırçası: 9 dilim varsa Box (kenarlar gerilmez), yoksa Image"""
    tex = unreal.load_asset(path)
    if tex is None:
        raise RuntimeError("doku bulunamadı: " + path)
    b = unreal.SlateBrush()
    b.set_editor_property("resource_object", tex)
    w, h = max(1, size[0]), max(1, size[1])
    if nine and any(nine):
        b.set_editor_property("draw_as", unreal.SlateBrushDrawType.BOX)
        b.set_editor_property("margin", unreal.Margin(nine[0] / w, nine[1] / h, nine[2] / w, nine[3] / h))
    else:
        b.set_editor_property("draw_as", unreal.SlateBrushDrawType.IMAGE)
    for vec in ("DeprecateSlateVector2D", "Vector2D"):
        cls = getattr(unreal, vec, None)
        if cls is None:
            continue
        try:
            b.set_editor_property("image_size", cls(w, h))
            break
        except Exception:  # noqa: BLE001
            continue
    return b


def _ui_sound(path):
    s = unreal.SlateSound()
    snd = unreal.load_asset(path) if path else None
    if snd is not None:
        s.set_editor_property("resource_object", snd)
    return s


def _ui_set(obj, props, notes, what):
    for k, v in props.items():
        try:
            obj.set_editor_property(k, v)
        except Exception as e:  # noqa: BLE001 — özellik adları sürümden sürüme değişebilir
            notes.append("! %s.%s ayarlanamadı: %s" % (what, k, e))


def _ue_class(name, modules):
    """Python'a tür olarak açılmamış sınıflar da (UE 5.8: SlateWidgetStyleAsset, CheckBoxWidgetStyle, SliderWidgetStyle)
    yolundan yüklenebilir: /Script/<Modül>.<Sınıf>"""
    c = getattr(unreal, name, None)
    if c is not None:
        return c
    for m in modules:
        try:
            c = unreal.load_class(None, "/Script/%s.%s" % (m, name))
        except Exception:  # noqa: BLE001
            c = None
        if c is not None:
            return c
    return None


def _prop_names(name):
    """Python adı ve C++ adı: Python'a tür olarak açılmamış sınıflarda alanlar yalnız C++ adıyla bulunur
    (UE 5.8: SlateWidgetStyleAsset.CustomStyle, CheckBoxWidgetStyle.CheckBoxStyle)"""
    return [name, "".join(w[:1].upper() + w[1:] for w in name.split("_"))]


def _get_prop(obj, name):
    err = None
    for n in _prop_names(name):
        try:
            return obj.get_editor_property(n)
        except Exception as e:  # noqa: BLE001
            err = e
    raise err


def _set_prop(obj, name, value):
    err = None
    for n in _prop_names(name):
        try:
            obj.set_editor_property(n, value)
            return
        except Exception as e:  # noqa: BLE001
            err = e
    raise err


def _ui_widget_style(dest, name, cls_name, prop, style):
    """Slate Widget Style varlığı (ör. ButtonWidgetStyle): içindeki stil yapısını yazar"""
    style_cls = _ue_class(cls_name, ["Slate", "UMG", "SlateCore"])
    if style_cls is None:
        raise RuntimeError(cls_name + " bu sürümde yok")
    factory = unreal.SlateWidgetStyleAssetFactory()
    factory.set_editor_property("style_type", style_cls)
    path = dest + "/" + name
    if unreal.EditorAssetLibrary.does_asset_exist(path):
        unreal.EditorAssetLibrary.delete_asset(path)
    asset = asset_tools.create_asset(name, dest, _ue_class("SlateWidgetStyleAsset", ["SlateCore"]), factory)
    if asset is None:
        raise RuntimeError("Slate Widget Style oluşturulamadı: " + name)
    _set_prop(_get_prop(asset, "custom_style"), prop, style)
    unreal.EditorAssetLibrary.save_loaded_asset(asset)
    return asset


def build_ui_styles(item, entry):
    """Arayüz Stüdyosu: düğme (üzerine gelme / basma sesleriyle), onay kutusu ve kaydırıcı stilleri; Common UI açıksa düğme stili"""
    dest = item["dest"]
    notes = entry["notes"]
    entry["styles"] = []
    T = item["textures"]
    S = item.get("sounds") or {}

    def br(part):
        t = T[part]
        return _ui_brush(t["path"], t["size"], t["nine"])

    pad = item.get("padding") or [16, 8, 16, 8]
    depth = int(item.get("press_depth") or 0)
    normal_pad = unreal.Margin(pad[0], pad[1], pad[2], pad[3])
    pressed_pad = unreal.Margin(pad[0], pad[1] + depth, pad[2], max(0, pad[3] - depth))

    try:
        btn = unreal.ButtonStyle()
        _ui_set(btn, {"normal": br("button"), "hovered": br("buttonHover"), "pressed": br("buttonPressed"), "disabled": br("buttonDisabled"), "normal_padding": normal_pad, "pressed_padding": pressed_pad}, notes, "ButtonStyle")
        if S.get("hover"):
            _ui_set(btn, {"hovered_slate_sound": _ui_sound(S["hover"])}, notes, "ButtonStyle")
        if S.get("click"):
            _ui_set(btn, {"pressed_slate_sound": _ui_sound(S["click"])}, notes, "ButtonStyle")
        a = _ui_widget_style(dest, item["button"], "ButtonWidgetStyle", "button_style", btn)
        entry["imported"].append(a.get_path_name())
        entry["styles"].append(a.get_path_name())
        notes.append("düğme stili: %s (üzerine gelme / basma sesleri bağlı)" % item["button"])
    except Exception as e:  # noqa: BLE001
        notes.append("! düğme stili kurulamadı: %s" % e)

    if T.get("checkOff") and T.get("checkOn"):
        try:
            chk = unreal.CheckBoxStyle()
            off, on = br("checkOff"), br("checkOn")
            _ui_set(chk, {"unchecked_image": off, "unchecked_hovered_image": off, "unchecked_pressed_image": off, "checked_image": on, "checked_hovered_image": on, "checked_pressed_image": on}, notes, "CheckBoxStyle")
            if S.get("toggleOn"):
                _ui_set(chk, {"checked_slate_sound": _ui_sound(S["toggleOn"])}, notes, "CheckBoxStyle")
            if S.get("toggleOff"):
                _ui_set(chk, {"unchecked_slate_sound": _ui_sound(S["toggleOff"])}, notes, "CheckBoxStyle")
            if S.get("hover"):
                _ui_set(chk, {"hovered_slate_sound": _ui_sound(S["hover"])}, notes, "CheckBoxStyle")
            a = _ui_widget_style(dest, item["checkbox"], "CheckBoxWidgetStyle", "check_box_style", chk)
            entry["imported"].append(a.get_path_name())
            entry["styles"].append(a.get_path_name())
            notes.append("onay kutusu stili: %s (aç / kapat sesleri bağlı)" % item["checkbox"])
        except Exception as e:  # noqa: BLE001
            notes.append("! onay kutusu stili kurulamadı: %s" % e)

    if T.get("sliderBar") and T.get("sliderThumb") and _ue_class("SliderWidgetStyle", ["Slate", "UMG", "SlateCore"]) is None:
        # Unreal'da kaydırıcı için Slate Widget Style türü yok (UE 5.8): fırçalar Slider bileşeninde doğrudan kullanılır
        notes.append("kaydırıcı: Unreal'da kaydırıcı stili varlığı yok; SB_UI_%s_Slider_* fırçalarını ve kaydırıcı dokularını Slider bileşeninin Style ayarında kullanın" % item["name"][len("WS_UI_"):])
    elif T.get("sliderBar") and T.get("sliderThumb"):
        try:
            sld = unreal.SliderStyle()
            bar, thumb = br("sliderBar"), br("sliderThumb")
            _ui_set(sld, {"normal_bar_image": bar, "hovered_bar_image": bar, "disabled_bar_image": bar, "normal_thumb_image": thumb, "hovered_thumb_image": thumb, "disabled_thumb_image": thumb, "bar_thickness": float(T["sliderBar"]["size"][1])}, notes, "SliderStyle")
            a = _ui_widget_style(dest, item["slider"], "SliderWidgetStyle", "slider_style", sld)
            entry["imported"].append(a.get_path_name())
            entry["styles"].append(a.get_path_name())
            notes.append("kaydırıcı stili: %s" % item["slider"])
        except Exception as e:  # noqa: BLE001
            notes.append("! kaydırıcı stili kurulamadı: %s" % e)

    cbs = getattr(unreal, "CommonButtonStyle", None)
    if cbs is None:
        notes.append("Common UI eklentisi kapalı: Common UI düğme stili atlandı")
        return
    try:
        name = item["common"]
        path = dest + "/" + name
        if unreal.EditorAssetLibrary.does_asset_exist(path):
            unreal.EditorAssetLibrary.delete_asset(path)
        factory = unreal.BlueprintFactory()
        factory.set_editor_property("parent_class", cbs)
        bp = asset_tools.create_asset(name, dest, unreal.Blueprint, factory)
        if bp is None:
            raise RuntimeError("Blueprint oluşturulamadı")
        unreal.BlueprintEditorLibrary.compile_blueprint(bp)
        cdo = unreal.get_default_object(bp.generated_class())
        _ui_set(cdo, {"normal_base": br("button"), "normal_hovered": br("buttonHover"), "normal_pressed": br("buttonPressed"), "disabled": br("buttonDisabled"), "button_padding": normal_pad}, notes, "CommonButtonStyle")
        if S.get("hover"):
            _ui_set(cdo, {"hovered_slate_sound": _ui_sound(S["hover"])}, notes, "CommonButtonStyle")
        if S.get("click"):
            _ui_set(cdo, {"pressed_slate_sound": _ui_sound(S["click"])}, notes, "CommonButtonStyle")
        unreal.EditorAssetLibrary.save_loaded_asset(bp)
        entry["imported"].append(bp.get_path_name())
        entry["styles"].append(bp.get_path_name())
        notes.append("Common UI düğme stili: %s" % name)
    except Exception as e:  # noqa: BLE001
        notes.append("! Common UI düğme stili kurulamadı: %s" % e)


def make_paper_sprite(name, dest, tex):
    path = dest + "/" + name
    if unreal.EditorAssetLibrary.does_asset_exist(path):
        unreal.EditorAssetLibrary.delete_asset(path)
    sprite = asset_tools.create_asset(name, dest, unreal.PaperSprite, unreal.PaperSpriteFactory())
    if sprite is None:
        raise RuntimeError("PaperSprite oluşturulamadı (Paper2D eklentisi açık mı?)")
    # fabrikanın InitialTexture'ı Python'a kapalı: doku sonradan verilir, yeni sprite tüm dokuyu kaplar
    sprite.set_editor_property("source_texture", tex)
    unreal.EditorAssetLibrary.save_loaded_asset(sprite)
    return sprite


def make_tileset(name, dest, tex, tile):
    path = dest + "/" + name
    if unreal.EditorAssetLibrary.does_asset_exist(path):
        unreal.EditorAssetLibrary.delete_asset(path)
    ts = asset_tools.create_asset(name, dest, unreal.PaperTileSet, unreal.PaperTileSetFactory())
    if ts is None:
        raise RuntimeError("PaperTileSet oluşturulamadı (Paper2D eklentisi açık mı?)")
    ts.set_editor_property("tile_sheet", tex)
    ts.set_editor_property("tile_size", unreal.IntPoint(tile, tile))
    unreal.EditorAssetLibrary.save_loaded_asset(ts)
    return ts


FLIPBOOK_HLSL = """float n = max(1.0, Rows * Cols);
float f = min(floor(frac(T * Loops) * n), n - 1.0);
float c = fmod(f, Cols);
float r = floor(f / Cols);
return (UV + float2(c, r)) / float2(Cols, Rows);"""


def ensure_fx_material(blend):
    """M_AF_FX_Additive | M_AF_FX_Translucent: ışıksız parçacık materyali. Flipbook karesi parçacığın ömrüyle
    (Particle Relative Time) ilerler, renk ve alfa Niagara'nın Particle Color'ıyla çarpılır."""
    name = "M_AF_FX_" + ("Additive" if blend == "additive" else "Translucent")
    dest = FORGE_ROOT + "/Materials"
    path = dest + "/" + name
    if unreal.EditorAssetLibrary.does_asset_exist(path):
        return unreal.load_asset(path)
    mat = asset_tools.create_asset(name, dest, unreal.Material, unreal.MaterialFactoryNew())
    mat.set_editor_property("blend_mode", unreal.BlendMode.BLEND_ADDITIVE if blend == "additive" else unreal.BlendMode.BLEND_TRANSLUCENT)
    mat.set_editor_property("shading_model", unreal.MaterialShadingModel.MSM_UNLIT)
    mat.set_editor_property("two_sided", True)
    for flag in ("used_with_niagara_sprites", "used_with_particle_sprites"):
        try:
            mat.set_editor_property(flag, True)
        except Exception:  # noqa: BLE001
            pass

    def expr(cls, x, y):
        return MEL.create_material_expression(mat, cls, x, y)

    def scalar(pname, value, x, y):
        e = expr(unreal.MaterialExpressionScalarParameter, x, y)
        e.set_editor_property("parameter_name", pname)
        e.set_editor_property("default_value", value)
        return e

    uv = expr(unreal.MaterialExpressionTextureCoordinate, -1100, -200)
    t = expr(unreal.MaterialExpressionParticleRelativeTime, -1100, -100)
    rows = scalar("Rows", 4.0, -1100, 0)
    cols = scalar("Cols", 4.0, -1100, 100)
    loops = scalar("Loops", 1.0, -1100, 200)
    custom = expr(unreal.MaterialExpressionCustom, -800, 0)
    custom.set_editor_property("code", FLIPBOOK_HLSL)
    custom.set_editor_property("output_type", unreal.CustomMaterialOutputType.CMOT_FLOAT2)
    custom.set_editor_property("description", "AF_Flipbook")
    ins = []
    for nm in ("UV", "T", "Rows", "Cols", "Loops"):
        ci = unreal.CustomInput()
        ci.set_editor_property("input_name", nm)
        ins.append(ci)
    custom.set_editor_property("inputs", ins)
    for src, pin in ((uv, "UV"), (t, "T"), (rows, "Rows"), (cols, "Cols"), (loops, "Loops")):
        MEL.connect_material_expressions(src, "", custom, pin)
    tex = expr(unreal.MaterialExpressionTextureSampleParameter2D, -500, 0)
    tex.set_editor_property("parameter_name", "Atlas")
    tex.set_editor_property("texture", forge_texture("T_AF_White", (255, 255, 255), "BaseColor"))
    MEL.connect_material_expressions(custom, "", tex, "UVs")
    pc = expr(unreal.MaterialExpressionParticleColor, -500, 250)
    boost = scalar("Emissive", 1.0 if blend != "additive" else 2.0, -500, 380)
    col = expr(unreal.MaterialExpressionMultiply, -250, 0)
    MEL.connect_material_expressions(tex, "RGB", col, "A")
    MEL.connect_material_expressions(pc, "", col, "B")
    em = expr(unreal.MaterialExpressionMultiply, -80, 0)
    MEL.connect_material_expressions(col, "", em, "A")
    MEL.connect_material_expressions(boost, "", em, "B")
    MEL.connect_material_property(em, "", unreal.MaterialProperty.MP_EMISSIVE_COLOR)
    if blend != "additive":
        op = expr(unreal.MaterialExpressionMultiply, -250, 200)
        MEL.connect_material_expressions(tex, "A", op, "A")
        MEL.connect_material_expressions(pc, "A", op, "B")
        MEL.connect_material_property(op, "", unreal.MaterialProperty.MP_OPACITY)
    MEL.recompile_material(mat)
    unreal.EditorAssetLibrary.save_loaded_asset(mat)
    return mat


def setup_flipbook(item, entry):
    tex = import_texture(item, entry)
    try:
        tex.set_editor_property("lod_group", unreal.TextureGroup.TEXTUREGROUP_EFFECTS)
        unreal.EditorAssetLibrary.save_loaded_asset(tex)
    except Exception:  # noqa: BLE001
        pass
    parent = ensure_fx_material(item.get("blend") or "additive")
    mi, _ = _ensure_asset(item["dest"], item["material"], unreal.MaterialInstanceConstant, unreal.MaterialInstanceConstantFactoryNew())
    MEL.set_material_instance_parent(mi, parent)
    MEL.set_material_instance_texture_parameter_value(mi, "Atlas", tex)
    MEL.set_material_instance_scalar_parameter_value(mi, "Rows", float(item.get("rows") or 1))
    MEL.set_material_instance_scalar_parameter_value(mi, "Cols", float(item.get("cols") or 1))
    MEL.set_material_instance_scalar_parameter_value(mi, "Loops", float(item.get("loops") or 1))
    MEL.update_material_instance(mi)
    unreal.EditorAssetLibrary.save_loaded_asset(mi)
    entry["imported"].append(mi.get_path_name())
    entry["notes"].append("flipbook materyali: %s (%dx%d, %d kare, %s)" % (mi.get_name(), item.get("cols") or 1, item.get("rows") or 1, item.get("frames") or 1, parent.get_name()))
    # Boş Niagara sistemi: emitter'ı AssetForge Niagara araç setiyle ekler (yoksa not düşer)
    if item.get("niagara"):
        try:
            factory = unreal.NiagaraSystemFactoryNew()
            ns, created = _ensure_asset(item["dest"], item["niagara"], unreal.NiagaraSystem, factory)
            if ns is not None:
                if created:
                    unreal.EditorAssetLibrary.save_loaded_asset(ns)
                entry["imported"].append(ns.get_path_name())
                entry["niagara"] = {"system": ns.get_path_name(), "created": created}
        except Exception as e:  # noqa: BLE001
            entry["notes"].append("! Niagara sistemi oluşturulamadı: %s" % e)


for item in MANIFEST["items"]:  # noqa: F821 — MANIFEST üstte eklenir
    entry = {"name": item["name"], "imported": [], "errors": [], "notes": []}
    try:
        if item["type"] == "animation":
            import_kimodo_anim(item, entry)
            results.append(entry)
            continue
        if item["type"] == "dynamic_sound":
            waves, bases = [], []
            for layer in item["layers"]:
                paths = import_one(make_task(layer["file"], item["dest"] + "/Layers", layer["name"]))
                if not paths:
                    raise RuntimeError("katman içe aktarılamadı: " + layer["file"])
                wave = unreal.load_asset(paths[0])
                wave.set_editor_property("looping", True)
                unreal.EditorAssetLibrary.save_loaded_asset(wave)
                waves.append(wave)
                bases.append(layer["base_rpm"])
                entry["imported"] += paths
            entry["imported"].append(build_engine_metasound(item["dest"], item["name"], waves, bases, (item.get("inputs") or {}).get("max")))
            entry["notes"].append("MetaSound: %d devir katmanı, girişler RPM + Throttle + RPMAlpha (0-1)" % len(waves))
            results.append(entry)
            continue
        if item["type"] == "sound_variants":
            waves = [w for w in (unreal.load_asset(x) for x in item["waves"]) if w]
            try:
                entry["imported"].append(build_variants_metasound(item["dest"], item["name"], waves))
                entry["notes"].append("varyasyon MetaSound: %d ses, rastgele + perde farkı" % len(waves))
            except Exception as e:  # noqa: BLE001
                entry["notes"].append("! varyasyonlar ayrı SoundWave olarak kaldı; rastgele MetaSound kurulamadı: %s" % e)
            results.append(entry)
            continue
        if item["type"] == "music_states":
            waves = []
            for st in item["states"]:
                paths = import_one(make_task(st["file"], item["dest"] + "/States", st["name"]))
                if not paths:
                    raise RuntimeError("durum döngüsü içe aktarılamadı: " + st["file"])
                wave = unreal.load_asset(paths[0])
                setup_sound(wave, {"purpose": "music", "loop": True}, entry["notes"])
                waves.append(wave)
                entry["imported"] += paths
            try:
                entry["imported"].append(build_music_states_metasound(item["dest"], item["name"], waves))
                labels = ", ".join("%d=%s" % (i, st["label"]) for i, st in enumerate(item["states"]))
                entry["notes"].append("uyarlanabilir müzik: State girişi → %s%s" % (labels, (" · %s BPM" % item["bpm"]) if item.get("bpm") else ""))
            except Exception as e:  # noqa: BLE001
                entry["notes"].append("! durum döngüleri ayrı SoundWave olarak kaldı; MetaSound kurulamadı: %s" % e)
            results.append(entry)
            continue
        if item["type"] == "flipbook":
            setup_flipbook(item, entry)
            results.append(entry)
            continue
        if item["type"] == "ui_style":
            build_ui_styles(item, entry)
            results.append(entry)
            continue
        if item["type"] == "ui_texture":
            tex = import_texture(item, entry)
            setup_ui_texture(tex, bool(item.get("pixel")))
            if item.get("nine") and item.get("brush"):
                try:
                    b = make_slate_brush(item["brush"], item["dest"], tex, item["nine"], (item.get("width") or 0, item.get("height") or 0))
                    entry["imported"].append(b.get_path_name())
                    entry["notes"].append("9-slice fırça: %s (kenarlar %s px)" % (item["brush"], "/".join(str(v) for v in item["nine"])))
                except Exception as e:  # noqa: BLE001
                    entry["notes"].append("! 9-slice fırça kurulamadı (%s); UMG'de Draw As = Box, Margin %s px" % (e, "/".join(str(v) for v in item["nine"])))
            else:
                entry["notes"].append("UI dokusu: mip yok, UI sıkıştırması")
            results.append(entry)
            continue
        if item["type"] == "paper_sprite":
            tex = import_texture(item, entry)
            setup_ui_texture(tex, bool(item.get("pixel")), ui=False)
            sp = make_paper_sprite(item["sprite"], item["dest"], tex)
            entry["imported"].append(sp.get_path_name())
            entry["notes"].append("Paper2D sprite: %s" % item["sprite"])
            results.append(entry)
            continue
        if item["type"] == "paper_tileset":
            tex = import_texture(item, entry)
            setup_ui_texture(tex, bool(item.get("pixel")), ui=False)
            ts = make_tileset(item["tileset"], item["dest"], tex, int(item.get("tile") or 32))
            entry["imported"].append(ts.get_path_name())
            entry["notes"].append("Paper2D tileset: %s (%d px karo)" % (item["tileset"], int(item.get("tile") or 32)))
            results.append(entry)
            continue
        if item["type"] == "sound":
            paths = import_one(make_task(item["file"], item["dest"], item["name"]))
            entry["imported"] += paths
            wave = unreal.load_asset(paths[0]) if paths else None
            if isinstance(wave, unreal.SoundWave):
                setup_sound(wave, item, entry["notes"])
            results.append(entry)
            continue
        if item["type"] == "material":
            # Doku seti (ör. PBR haritaları) → master materyalden materyal instance
            tex_assets = import_textures(item.get("textures"), item["dest"] + "/Textures", entry)
            mi = make_material_instance(item["name"], item["dest"], tex_assets, item.get("variant") or "Standard", item.get("params"))
            if mi:
                entry["imported"].append(mi.get_path_name())
                entry["notes"].append("materyal: %s (%s)" % (item["name"], ", ".join(sorted(tex_assets))))
            results.append(entry)
            continue
        options = None
        if item["file"].lower().endswith(".fbx") and item["type"] in ("static_mesh", "skeletal_mesh"):
            options = unreal.FbxImportUI()
            options.import_mesh = True
            # Ayrı PBR dokular verildiyse FBX'in kendi (eski Phong) materyali ve gömülü dokuları alınmaz: aşağıda
            # master materyalden instance kurulur; yoksa kullanılmayan bir M_ ve T_ kopyaları klasörde kalıyordu
            separate = bool(item.get("textures"))
            options.import_materials = not separate
            options.import_textures = not separate
            options.import_as_skeletal = item["type"] == "skeletal_mesh"
            options.import_animations = item["type"] == "skeletal_mesh"
            options.mesh_type_to_import = (
                unreal.FBXImportType.FBXIT_SKELETAL_MESH if item["type"] == "skeletal_mesh" else unreal.FBXImportType.FBXIT_STATIC_MESH
            )
            if item["type"] == "static_mesh":
                options.static_mesh_import_data.combine_meshes = True
                options.static_mesh_import_data.generate_lightmap_u_vs = True
                # UCX_ parçaları varsa onlar kullanılır; yoksa kurulumda karar verilir
                options.static_mesh_import_data.auto_generate_collision = False
                if item.get("nanite"):
                    try:
                        options.static_mesh_import_data.build_nanite = True
                    except Exception:  # noqa: BLE001 — eski sürüm
                        pass
        paths = import_one(make_task(item["file"], item["dest"], item["name"], options))
        entry["imported"] += paths
        want = unreal.SkeletalMesh if item["type"] == "skeletal_mesh" else unreal.StaticMesh
        mesh, moved = imported_mesh(paths, item["dest"], item["name"], want)
        if moved:
            entry["errors"].append("mesh beklenen yerde değil: %s (Interchange alt klasörü?) — %s/%s bekleniyordu" % (moved, item["dest"], item["name"]))
        elif mesh is None and item["type"] in ("static_mesh", "skeletal_mesh"):
            entry["errors"].append("mesh içe aktarılamadı: %s" % item["file"])
        if item["type"] == "skeletal_mesh" and (item.get("lods") or item.get("ik_rig")):
            if isinstance(mesh, unreal.SkeletalMesh):
                base = item["name"].split("_", 1)[-1]
                paths, notes = setup_character(mesh, item["dest"], base, item.get("lods") or [], item.get("retarget_source_ik_rig") or "")
                entry["imported"] += paths
                entry["notes"] += notes
            else:
                entry["errors"].append("iskelet mesh bulunamadı; LOD/IK atlandı")
        if item["type"] == "static_mesh" and isinstance(mesh, unreal.StaticMesh):
            setup_static(mesh, item, entry["notes"])

        # Ayrı PBR dokular → master materyalden instance → mesh'in tüm yuvalarına
        tex_assets = import_textures(item.get("textures"), item["dest"] + "/Textures", entry)
        if tex_assets and item["type"] in ("static_mesh", "skeletal_mesh") and mesh:
            mi = make_material_instance(item.get("mi_name") or ("MI_" + item["name"].split("_", 1)[-1]), item["dest"], tex_assets, item.get("variant") or "Standard")
            if mi:
                assign_material(mesh, mi, entry["notes"])
                entry["imported"].append(mi.get_path_name())
                entry["notes"].append("materyal: %s → %s" % (mi.get_name(), mi.get_editor_property("parent").get_name()))
        elif item.get("textures") and item["type"] in ("static_mesh", "skeletal_mesh") and mesh:
            entry["errors"].append("dokular içe aktarılamadı; mesh varsayılan materyalle kaldı")
        # Modüler kit: sonraki parçalar ilk parçanın materyalini paylaşır
        if item.get("reuse_mi") and mesh:
            shared = unreal.load_asset(item["dest"] + "/" + item["reuse_mi"])
            if shared:
                assign_material(mesh, shared, entry["notes"])
    except Exception as e:  # noqa: BLE001
        entry["errors"].append(str(e))
    results.append(entry)

# AssetForge kimliği her asset'e metaveri olarak yazılır (Unreal'da: sağ tık → Asset Actions → Show Metadata):
# hangi AssetForge asset'inden geldiği, türü, kategorisi, kit ana asset'i. Kaydetme adımı aşağıda.
META = MANIFEST.get("meta") or {}  # noqa: F821
if META:
    for entry in results:
        for p in dict.fromkeys(entry["imported"]):
            try:
                a = unreal.load_asset(p.split(".")[0])
                if a is not None:
                    for k, v in META.items():
                        if v:
                            unreal.EditorAssetLibrary.set_metadata_tag(a, "AssetForge." + k, str(v))
            except Exception as e:  # noqa: BLE001
                entry["notes"].append("metaveri yazılamadı: %s (%s)" % (p, e))

# AssetForge koleksiyonları (Collections paneli: AssetForge → proje → tür); forge_collect ue_collections.py'den, başa eklenir
COLL = MANIFEST.get("collections")  # noqa: F821
if COLL and "forge_collect" in globals() and results:
    try:
        n = forge_collect(COLL, [p for entry in results for p in entry["imported"]])  # noqa: F821
        if n:
            results[0]["notes"].append("koleksiyon: %s (+%d)" % (COLL["chain"][-1]["name"], n))
    except Exception as e:  # noqa: BLE001
        results[0]["notes"].append("! koleksiyona eklenemedi: %s" % e)

# Mobil hedef: dokuların Unreal'daki en büyük boyutu sınırlanır (kaynak doku değişmez; paket ve bellek küçülür)
MOBILE = MANIFEST.get("mobile") or {}  # noqa: F821
CAP = int(MOBILE.get("max_texture_size") or 0)
if CAP:
    for entry in results:
        n = 0
        for p in dict.fromkeys(entry["imported"]):
            try:
                a = unreal.load_asset(p.split(".")[0])
                if isinstance(a, unreal.Texture2D):
                    cur = int(a.get_editor_property("max_texture_size") or 0)
                    if not cur or cur > CAP:
                        a.set_editor_property("max_texture_size", CAP)
                        n += 1
            except Exception as e:  # noqa: BLE001
                entry["notes"].append("! mobil doku sınırı uygulanamadı: %s (%s)" % (p, e))
        if n:
            entry["notes"].append("mobil: %d dokuda en büyük boyut %d px" % (n, CAP))

# Mobil hedef: sesler amacına göre (ses sınıfından) yüklenir ve sıkıştırılır: müzik / ortam çalınınca parça parça
# yüklenir, arayüz sesi bellekte durur ve ADPCM'dir (gecikmesiz, çözmesi ucuz); konuşma ve ortam orta örnekleme hızıyla
AUDIO = MOBILE.get("audio") or {}
_LOADING_TR = {"LOAD_ON_DEMAND": "çalınca yüklenir", "PRIME_ON_LOAD": "ilk parça önceden yüklenir", "RETAIN_ON_LOAD": "bellekte durur"}


def mobile_sound(wave, cfg):
    done = []
    if cfg.get("loading"):
        wave.set_editor_property("loading_behavior", getattr(unreal.SoundWaveLoadingBehavior, cfg["loading"]))
        done.append(_LOADING_TR.get(cfg["loading"], cfg["loading"]))
    if cfg.get("codec"):
        wave.set_editor_property("sound_asset_compression_type", getattr(unreal.SoundAssetCompressionType, cfg["codec"]))
        done.append(cfg["codec"])
    if cfg.get("rate"):
        wave.set_editor_property("sample_rate_quality", getattr(unreal.SoundwaveSampleRateSettings, cfg["rate"]))
        done.append("örnekleme %s" % cfg["rate"].capitalize())
    if cfg.get("quality") and cfg.get("codec") not in ("ADPCM", "PCM"):
        wave.set_editor_property("compression_quality", int(cfg["quality"]))
        done.append("sıkıştırma %d" % int(cfg["quality"]))
    if done:
        unreal.EditorAssetLibrary.save_loaded_asset(wave)
    return done


if AUDIO:
    _purpose_of = {v: k for k, v in SOUND_CLASSES.items()}
    for entry in results:
        for p in dict.fromkeys(entry["imported"]):
            try:
                a = unreal.load_asset(p.split(".")[0])
                if not isinstance(a, unreal.SoundWave):
                    continue
                sc = a.get_editor_property("sound_class_object")
                purpose = _purpose_of.get(sc.get_name() if sc else "", "sfx")
                done = mobile_sound(a, AUDIO.get(purpose) or {})
                if done:
                    entry["notes"].append("mobil ses: %s → %s" % (a.get_name(), ", ".join(done)))
            except Exception as e:  # noqa: BLE001
                entry["notes"].append("! mobil ses ayarı uygulanamadı: %s (%s)" % (p, e))

# İçe aktarılan her şey diskte olsun: Interchange'in oluşturduğu materyal / dokular kurulumda değişip kirli kalabiliyor
# (paket derlemesi diskteki hâli kullanır)
for entry in results:
    for p in dict.fromkeys(entry["imported"]):
        try:
            unreal.EditorAssetLibrary.save_asset(p.split(".")[0], only_if_is_dirty=True)
        except Exception as e:  # noqa: BLE001
            entry["errors"].append("kaydedilemedi: %s (%s)" % (p, e))

print("FORGE_RESULT " + json.dumps(results))
