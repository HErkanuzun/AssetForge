# SPDX-License-Identifier: AGPL-3.0-only
# AssetForge — Harita Masası'ndaki haritayı açık seviyeye kurar:
#   Landscape (5.8: AssetForge Editor Helper eklentisiyle; 5.9+: motorun LandscapeEditorSubsystem'i ile — 16 bit yükseklik
#   + boya katmanları + otomatik katman malzemesi),
#   eklenti yoksa istenirse Nanite arazi mesh'i; deniz / göl su düzlemleri, nehir şeritleri; oynanış alanları (oyunda
#   görünmez hacimler, etiketli); önemli noktalar (Target Point, etiketli); yollar ve hikâye yolu (spline).
# Önceki aktarımın aktörleri (AF.Map=<id> etiketli) silinip yeniden kurulur. Seviyeyi kaydetmez; asset'ler kaydedilir.
# AssetForge bu dosyanın başına MP değişkenini ekler (plan: maps/<id>/ue/<Ad>_map.json ile aynı).

import json

import unreal

eas = unreal.get_editor_subsystem(unreal.EditorActorSubsystem)
asset_tools = unreal.AssetToolsHelpers.get_asset_tools()
EAL = unreal.EditorAssetLibrary
MEL = unreal.MaterialEditingLibrary

P = MP  # noqa: F821 — MP üstte eklenir
OPT = P["options"]
NAME = P["name"]
CONTENT = P["content"].rstrip("/")
TAG = "AF.Map=" + P["map"]
FOLDER = "AssetForge/" + NAME
result = {"notes": [], "errors": [], "landscape": "", "helper": False, "actors": 0}


def note(msg):
    result["notes"].append(msg)


def step(label, fn):
    try:
        return fn()
    except Exception as e:  # noqa: BLE001
        result["errors"].append("%s: %s" % (label, e))
        return None


def tags_of(actor):
    try:
        return [str(t) for t in actor.tags]
    except Exception:  # noqa: BLE001
        return []


def tagged():
    return [a for a in eas.get_all_level_actors() if TAG in tags_of(a)]


def finish(actor, label, folder, extra):
    actor.set_actor_label(label)
    actor.set_editor_property("tags", [unreal.Name(t) for t in [TAG] + [x for x in extra if x]])
    try:
        actor.set_folder_path(unreal.Name(FOLDER + ("/" + folder if folder else "")))
    except Exception:  # noqa: BLE001
        pass
    result["actors"] += 1
    return actor


# ---------------------------------------------------------------------------
# İçe aktarma (glTF: sahne / tür alt klasörleri kapalı, ue_import.py ile aynı yol)


def _gltf_pipelines():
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
    except Exception:  # noqa: BLE001
        pass
    return out


def import_file(filename, dest, name):
    task = unreal.AssetImportTask()
    task.filename = filename
    task.destination_path = dest
    task.destination_name = name
    task.automated = True
    task.replace_existing = True
    task.save = True
    restore = []
    if filename.lower().endswith((".glb", ".gltf")):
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


def imported(paths, dest, name, cls):
    a = unreal.load_asset(dest + "/" + name)
    if isinstance(a, cls):
        return a
    for p in paths:
        a = unreal.load_asset(p.split(".")[0])
        if isinstance(a, cls):
            return a
    return None


def import_mesh(glb, name, nanite):
    paths = import_file(glb, CONTENT + "/Meshes", name)
    mesh = imported(paths, CONTENT + "/Meshes", name, unreal.StaticMesh)
    if mesh is None:
        raise RuntimeError("mesh içe aktarılamadı: " + glb)
    try:
        ns = mesh.get_editor_property("nanite_settings")
        if bool(ns.enabled) != bool(nanite):
            ns.enabled = bool(nanite)
            mesh.set_editor_property("nanite_settings", ns)
    except Exception:  # noqa: BLE001
        pass
    return mesh


def spawn_mesh(mesh, loc=(0.0, 0.0, 0.0), scale=None):
    a = eas.spawn_actor_from_object(mesh, unreal.Vector(*loc))
    if a is None:
        raise RuntimeError("aktör eklenemedi")
    if scale:
        a.set_actor_scale3d(unreal.Vector(*scale))
    return a


# ---------------------------------------------------------------------------
# Malzemeler


def ensure_material(path, build):
    m = unreal.load_asset(path)
    if isinstance(m, unreal.Material):
        return m
    folder, name = path.rsplit("/", 1)
    m = asset_tools.create_asset(name, folder, unreal.Material, unreal.MaterialFactoryNew())
    build(m)
    MEL.recompile_material(m)
    EAL.save_loaded_asset(m)
    return m


def vparam(m, name, color, x, y):
    e = MEL.create_material_expression(m, unreal.MaterialExpressionVectorParameter, x, y)
    e.set_editor_property("parameter_name", name)
    e.set_editor_property("default_value", unreal.LinearColor(*color))
    return e


def sparam(m, name, value, x, y):
    e = MEL.create_material_expression(m, unreal.MaterialExpressionScalarParameter, x, y)
    e.set_editor_property("parameter_name", name)
    e.set_editor_property("default_value", value)
    return e


def build_water(m):
    m.set_editor_property("blend_mode", unreal.BlendMode.BLEND_TRANSLUCENT)
    m.set_editor_property("two_sided", True)
    try:
        m.set_editor_property("translucency_lighting_mode", unreal.TranslucencyLightingMode.TLM_SURFACE)
    except Exception:  # noqa: BLE001
        pass
    MEL.connect_material_property(vparam(m, "Color", (0.04, 0.2, 0.26, 1.0), -400, -100), "", unreal.MaterialProperty.MP_BASE_COLOR)
    MEL.connect_material_property(sparam(m, "Opacity", 0.72, -400, 60), "", unreal.MaterialProperty.MP_OPACITY)
    MEL.connect_material_property(sparam(m, "Roughness", 0.04, -400, 160), "", unreal.MaterialProperty.MP_ROUGHNESS)
    MEL.connect_material_property(sparam(m, "Specular", 0.6, -400, 260), "", unreal.MaterialProperty.MP_SPECULAR)


def build_zone(m):
    m.set_editor_property("blend_mode", unreal.BlendMode.BLEND_TRANSLUCENT)
    m.set_editor_property("shading_model", unreal.MaterialShadingModel.MSM_UNLIT)
    m.set_editor_property("two_sided", True)
    MEL.connect_material_property(vparam(m, "Color", (0.3, 0.8, 0.4, 1.0), -400, -60), "", unreal.MaterialProperty.MP_EMISSIVE_COLOR)
    MEL.connect_material_property(sparam(m, "Opacity", 0.2, -400, 100), "", unreal.MaterialProperty.MP_OPACITY)


def material_instance(path, parent, vectors):
    mi = unreal.load_asset(path)
    if not isinstance(mi, unreal.MaterialInstanceConstant):
        folder, name = path.rsplit("/", 1)
        mi = asset_tools.create_asset(name, folder, unreal.MaterialInstanceConstant, unreal.MaterialInstanceConstantFactoryNew())
    MEL.set_material_instance_parent(mi, parent)
    for k, v in vectors.items():
        MEL.set_material_instance_vector_parameter_value(mi, k, unreal.LinearColor(*v))
    EAL.save_loaded_asset(mi)
    return mi


def landscape_material(layers):
    """Katman başına renk, LandscapeLayerWeight zinciriyle (katman adları boya katmanlarıyla aynı); her seferinde yeniden kurulur"""
    path = CONTENT + "/M_AF_Landscape_" + NAME
    m = unreal.load_asset(path)
    if not isinstance(m, unreal.Material):
        m = asset_tools.create_asset("M_AF_Landscape_" + NAME, CONTENT, unreal.Material, unreal.MaterialFactoryNew())
    else:
        MEL.delete_all_material_expressions(m)
    prev = None
    for i, layer in enumerate(layers):
        c = MEL.create_material_expression(m, unreal.MaterialExpressionConstant3Vector, -900, i * 140)
        c.set_editor_property("constant", unreal.LinearColor(layer["color"][0], layer["color"][1], layer["color"][2], 1.0))
        w = MEL.create_material_expression(m, unreal.MaterialExpressionLandscapeLayerWeight, -600, i * 140)
        w.set_editor_property("parameter_name", layer["name"])
        w.set_editor_property("preview_weight", 1.0 if i == 0 else 0.0)
        if prev is not None:
            MEL.connect_material_expressions(prev, "", w, "Base")
        MEL.connect_material_expressions(c, "", w, "Layer")
        prev = w
    if prev is not None:
        MEL.connect_material_property(prev, "", unreal.MaterialProperty.MP_BASE_COLOR)
    rough = MEL.create_material_expression(m, unreal.MaterialExpressionConstant, -600, -160)
    rough.set_editor_property("r", 0.9)
    MEL.connect_material_property(rough, "", unreal.MaterialProperty.MP_ROUGHNESS)
    MEL.recompile_material(m)
    EAL.save_loaded_asset(m)
    return m


# ---------------------------------------------------------------------------
# Spline aktörü (yollar, hikâye yolu): Actor + SplineComponent; bir kez kurulur

SPLINE_BP = CONTENT.rsplit("/", 1)[0] + "/BP_AF_MapSpline"


def spline_class():
    bp = unreal.load_asset(SPLINE_BP)
    if bp is None:
        folder, name = SPLINE_BP.rsplit("/", 1)
        factory = unreal.BlueprintFactory()
        factory.set_editor_property("parent_class", unreal.Actor)
        bp = asset_tools.create_asset(name, folder, unreal.Blueprint, factory)
        sds = unreal.get_engine_subsystem(unreal.SubobjectDataSubsystem)
        root = sds.k2_gather_subobject_data_for_blueprint(bp)[0]
        params = unreal.AddNewSubobjectParams(parent_handle=root, new_class=unreal.SplineComponent, blueprint_context=bp)
        handle, fail = sds.add_new_subobject(params)
        if not unreal.SubobjectDataBlueprintFunctionLibrary.is_handle_valid(handle):
            raise RuntimeError("SplineComponent eklenemedi: %s" % fail)
        unreal.BlueprintEditorLibrary.compile_blueprint(bp)
        EAL.save_loaded_asset(bp)
    return unreal.BlueprintEditorLibrary.generated_class(bp)


def spawn_spline(cls, points, label, folder, extra, color):
    if len(points) < 2:
        return None
    a = eas.spawn_actor_from_class(cls, unreal.Vector(*points[0]))
    sp = a.get_component_by_class(unreal.SplineComponent)
    sp.set_spline_points([unreal.Vector(*p) for p in points], unreal.SplineCoordinateSpace.WORLD, True)
    try:
        sp.set_editor_property("editor_unselected_spline_segment_color", unreal.LinearColor(*color))
    except Exception:  # noqa: BLE001
        pass
    return finish(a, label, folder, extra)


# ---------------------------------------------------------------------------
# 0) önceki aktarım

old_landscape = None
for a in tagged():
    if isinstance(a, unreal.LandscapeProxy):
        old_landscape = a
    elif OPT.get("rebuild", True):
        eas.destroy_actor(a)

class NativeLandscape:
    """Unreal 5.9+: motorun LandscapeEditorSubsystem'i ile AFLandscapeLibrary'nin aynı arayüzü (C++ yardımcı eklenti gerekmez).
    Yükseklik dosyası 16 bit PNG (32768 + (yükseklik - Z) * 128 / ölçek.Z), boya katmanları 8 bit PNG; ikisi de çözünürlükte."""

    EDIT = "Layer"  # CreateLandscape'in açtığı (ve 5.8 eklentisinin Import'unun açtığı) tek düzenleme katmanı

    def __init__(self, ss):
        self.ss = ss

    @staticmethod
    def available():
        cls = getattr(unreal, "LandscapeEditorSubsystem", None)
        if cls is None:
            return None
        ss = unreal.get_editor_subsystem(cls)
        return NativeLandscape(ss) if ss is not None and hasattr(ss, "create_landscape") else None

    def get_landscape_resolution(self, land):
        return self.ss.get_landscape_resolution(self._actor(land))

    def _actor(self, land):
        try:
            return land.get_landscape_actor() or land
        except Exception:  # noqa: BLE001
            return land

    @staticmethod
    def layouts(res):
        """Denenecek (bileşen, bölüm, kare) düzenleri. World Partition'da motor eksen başına en çok 16 bileşen kurar
        (daha büyüğü Landscape bölgeleri ister, betik API'si desteklemez): 2017 için 16 x 2 x 63 tam oturur; 4033 tam
        oturmaz, 16 x 2 x 127 = 4065'e yeniden örneklenir. World Partition olmayan seviyede 4033 de tam kurulur."""
        n = (res - 1) // 63
        if n <= 16 or n % 2:
            return [(n, 1, 63)]
        return [(n // 2, 2, 63)] + ([(16, 2, 127)] if n > 32 else [])

    @staticmethod
    def layout_res(layout):
        return layout[0] * layout[1] * layout[2] + 1

    def same_resolution(self, land, res):
        r = self.get_landscape_resolution(land)
        return int(r.x) == int(r.y) and int(r.x) in [self.layout_res(x) for x in self.layouts(res)]

    def refresh(self, land):
        """Birleşik yüzeyi ve çarpışmayı hemen, baştan hesaplar. Motor bunu yoksa sonraki karelerde parça parça yapar;
        aynı oturumda ikinci bir büyük arazi kurulunca bazı bileşenler eski (düz) yüksekliğinde kalabiliyor."""
        try:
            self._actor(land).force_layers_full_update()
        except Exception as e:  # noqa: BLE001
            note("Landscape yenilenemedi: %s" % e)

    def _resample(self, land):
        return int(self.get_landscape_resolution(land).x) != int(P["landscape"]["resolution"])

    def update_landscape_heights(self, land, heightmap):
        try:
            self.ss.import_heightmap_from_file(self._actor(land), self.EDIT, heightmap, self._resample(land), False)
            return ""
        except Exception as e:  # noqa: BLE001
            return str(e)

    def update_landscape_layer(self, land, name, weightmap):
        try:
            self.ss.import_weightmap_from_file(self._actor(land), self.EDIT, name, weightmap, self._resample(land), False)
            return ""
        except Exception as e:  # noqa: BLE001
            return str(e)

    def delete_landscape(self, land):
        self.ss.delete_landscape(self._actor(land))
        return 1

    def _layer_info(self, name, folder):
        path = "%s/%s_LayerInfo" % (folder, name)
        if unreal.EditorAssetLibrary.does_asset_exist(path):
            info = unreal.load_asset(path)
            if info:
                return info
        info = self.ss.create_target_layer_info(unreal.Name(str(name)), folder)
        unreal.EditorAssetLibrary.save_loaded_asset(info)
        return info

    def create_landscape_from_files(self, heightmap, center, scale, mat, names, files, folder, label, grid):
        """(Landscape, hata) — eklentinin CreateLandscapeFromFiles'ı gibi. Çözünürlük 63·n+1 olmalı (AssetForge böyle yazar)."""
        res = int(P["landscape"]["resolution"])
        if (res - 1) % 63:
            return None, "çözünürlük 63·n+1 değil (%d)" % res
        land, err = None, ""
        for layout in self.layouts(res):
            n, sections, quads = layout
            # kare boyu: arazinin kenarı aynı kalsın
            k = float(res - 1) / (self.layout_res(layout) - 1)
            s = unreal.Vector(scale.x * k, scale.y * k, scale.z)
            try:
                land = self.ss.create_landscape(center, unreal.Rotator(0.0, 0.0, 0.0), s, unreal.IntPoint(n, n), sections, quads, mat, max(1, int(grid or 2) // sections))
            except Exception as e:  # noqa: BLE001
                err = str(e)
                continue
            if land is not None:
                break
        if land is None:
            return None, err or "Landscape oluşturulamadı"
        resample = self._resample(land)
        if resample:
            note("World Partition sınırı: Landscape %d² kuruldu, harita yeniden örneklendi" % int(self.get_landscape_resolution(land).x))
        try:
            have = [str(x) for x in land.get_target_layer_names()]
            for name in names:
                info = self._layer_info(name, folder or "/Game/AssetForge/Landscape")
                if str(name) in have:
                    land.set_target_layer_info(name, info)
                else:
                    land.add_target_layer(name, info)
            self.ss.import_heightmap_from_file(land, self.EDIT, heightmap, resample, False)
            for name, f in zip(names, files, strict=True):
                if f:
                    self.ss.import_weightmap_from_file(land, self.EDIT, name, f, resample, False)
            self.refresh(land)
        except Exception as e:  # noqa: BLE001
            try:
                self.ss.delete_landscape(land)
            except Exception:  # noqa: BLE001
                pass
            return None, str(e)
        if label:
            land.set_actor_label(label)
        return land, ""


# 5.8: AssetForge Editor Helper eklentisi; 5.9+: motorun kendi Landscape betik desteği
lib = getattr(unreal, "AFLandscapeLibrary", None) or NativeLandscape.available()
result["helper"] = lib is not None
result["native"] = isinstance(lib, NativeLandscape)


# 1) Landscape (eklenti) ya da arazi mesh'i
def do_landscape():
    global old_landscape
    L = P["landscape"]
    mat = landscape_material(L["layers"])
    names = [unreal.Name(x["name"]) for x in L["layers"]]
    files = [x["file"] for x in L["layers"]]
    if old_landscape is not None:
        if isinstance(lib, NativeLandscape):
            same = lib.same_resolution(old_landscape, int(L["resolution"]))
        else:
            res = lib.get_landscape_resolution(old_landscape)
            same = int(res.x) == int(L["resolution"]) and int(res.y) == int(L["resolution"])
        ok = False
        if same:
            # eklenti işlevleri hata metni döndürür ("" = başarılı)
            err = lib.update_landscape_heights(old_landscape, L["heightmap"])
            ok = not err
            if ok:
                for n, f in zip(names, files, strict=True):
                    lerr = lib.update_landscape_layer(old_landscape, n, f)
                    if lerr:
                        ok = False
                        note("katman güncellenemedi (%s), Landscape yeniden kuruluyor" % lerr)
                        break
            else:
                note("yükseklik güncellenemedi (%s), Landscape yeniden kuruluyor" % err)
        if ok:
            try:
                old_landscape.editor_set_landscape_material(mat)
            except Exception:  # noqa: BLE001
                old_landscape.set_editor_property("landscape_material", mat)
            if isinstance(lib, NativeLandscape):
                lib.refresh(old_landscape)
            result["landscape"] = old_landscape.get_actor_label()
            note("Landscape güncellendi")
            return
        # World Partition'da akış parçalarıyla birlikte silinir
        if hasattr(lib, "delete_landscape"):
            lib.delete_landscape(old_landscape)
        else:
            eas.destroy_actor(old_landscape)
        old_landscape = None
    land, err = lib.create_landscape_from_files(
        L["heightmap"],
        unreal.Vector(*L["center"]),
        unreal.Vector(*L["scale"]),
        mat,
        names,
        files,
        CONTENT + "/Layers",
        "AF_" + NAME + "_Landscape",
        int(L.get("gridSize") or 2),
    )
    if land is None:
        raise RuntimeError(err or "Landscape kurulamadı")
    finish(land, "AF_" + NAME + "_Landscape", "", ["AF.Landscape"])
    result["landscape"] = land.get_actor_label()
    note("Landscape kuruldu: %d², %d katman" % (L["resolution"], len(names)))


def do_terrain_mesh():
    mesh = import_mesh(P["terrainMesh"], "SM_" + NAME + "_Terrain", True)
    try:
        bs = mesh.get_editor_property("body_setup")
        bs.set_editor_property("collision_trace_flag", unreal.CollisionTraceFlag.CTF_USE_COMPLEX_AS_SIMPLE)
    except Exception:  # noqa: BLE001
        pass
    a = spawn_mesh(mesh)
    finish(a, "AF_" + NAME + "_Terrain", "", ["AF.Terrain"])
    note("Nanite arazi mesh'i kondu")


if OPT.get("landscape", True):
    if lib is not None:
        step("Landscape", do_landscape)
    elif P.get("terrainMesh"):
        if old_landscape is not None:
            note("Eski Landscape duruyor (eklenti olmadan güncellenemez)")
        step("arazi mesh'i", do_terrain_mesh)
    else:
        note("Landscape için AssetForge Editor Helper eklentisi gerekiyor (Harita Masası → Unreal → Eklentiyi kur)")
elif P.get("terrainMesh"):
    step("arazi mesh'i", do_terrain_mesh)


# 2) Dünya haritası dokusu (arayüz)
def do_world_map():
    name = "T_" + NAME + "_WorldMap"
    paths = import_file(P["worldMap"], CONTENT, name)
    tex = imported(paths, CONTENT, name, unreal.Texture2D)
    if tex is None:
        raise RuntimeError("doku içe aktarılamadı")
    tex.set_editor_property("compression_settings", unreal.TextureCompressionSettings.TC_EDITOR_ICON)
    tex.set_editor_property("lod_group", unreal.TextureGroup.TEXTUREGROUP_UI)
    tex.set_editor_property("mip_gen_settings", unreal.TextureMipGenSettings.TMGS_NO_MIPMAPS)
    EAL.save_loaded_asset(tex)
    note("dünya haritası dokusu: " + tex.get_path_name().split(".")[0])


step("dünya haritası", do_world_map)

# 3) Su
if OPT.get("water", True):
    water_mat = step("su malzemesi", lambda: ensure_material(CONTENT.rsplit("/", 1)[0] + "/M_AF_MapWater", build_water))
    plane = unreal.load_asset("/Engine/BasicShapes/Plane")

    def water_plane(label, x, y, z, w, d, extra):
        a = eas.spawn_actor_from_object(plane, unreal.Vector(x, y, z))
        a.set_actor_scale3d(unreal.Vector(w / 100.0, d / 100.0, 1.0))
        comp = a.get_component_by_class(unreal.StaticMeshComponent)
        if water_mat is not None:
            comp.set_material(0, water_mat)
        comp.set_collision_profile_name("NoCollision")
        comp.set_editor_property("cast_shadow", False)
        return finish(a, label, "Water", ["AF.Water"] + extra)

    if P.get("seaZ") is not None:
        s = P["sizeCm"] * 1.6
        step("deniz", lambda: water_plane("AF_" + NAME + "_Sea", 0.0, 0.0, float(P["seaZ"]), s, s, ["AF.Water.Sea"]))
    for lake in P.get("lakes", []):
        step("göl " + lake["name"], lambda lake=lake: water_plane("AF_" + NAME + "_Lake_" + lake["name"], lake["x"], lake["y"], lake["z"], lake["w"], lake["d"], ["AF.Water.Lake"]))

    def river(r, i):
        mesh = import_mesh(r["glb"], "SM_%s_River_%d" % (NAME, i + 1), False)
        a = spawn_mesh(mesh)
        comp = a.get_component_by_class(unreal.StaticMeshComponent)
        if water_mat is not None:
            comp.set_material(0, water_mat)
        comp.set_collision_profile_name("NoCollision")
        comp.set_editor_property("cast_shadow", False)
        finish(a, "AF_" + NAME + "_River_" + r["name"], "Water", ["AF.Water", "AF.Water.River"])

    for i, r in enumerate(P.get("rivers", [])):
        step("nehir " + r["name"], lambda r=r, i=i: river(r, i))

# 4) Oynanış alanları: oyunda görünmez hacim; kilitli (duvarlı) ya da geçilmez alanlar Pawn'ı durdurur, diğerleri örtüşme verir
if OPT.get("zones", True) and P.get("zones"):
    zone_mat = step("alan malzemesi", lambda: ensure_material(CONTENT.rsplit("/", 1)[0] + "/M_AF_MapZone", build_zone))
    sme = unreal.get_editor_subsystem(unreal.StaticMeshEditorSubsystem)

    def zone(z):
        mesh = import_mesh(z["glb"], z["asset"], False)
        try:
            sme.set_convex_decomposition_collisions(mesh, 12, 16, 150000)
        except Exception as e:  # noqa: BLE001
            note("alan çarpışması kurulamadı (%s): %s" % (z["name"], e))
        a = spawn_mesh(mesh)
        a.set_actor_hidden_in_game(True)
        comp = a.get_component_by_class(unreal.StaticMeshComponent)
        if zone_mat is not None:
            mi = material_instance(CONTENT + "/MI_AF_Zone_" + z["kind"], zone_mat, {"Color": (z["color"][0], z["color"][1], z["color"][2], 1.0)})
            comp.set_material(0, mi)
        walled = z["kind"] == "blocked" or (z["hard"] and z["opensAt"])
        comp.set_collision_profile_name("BlockAllDynamic" if walled else "OverlapAllDynamic")
        comp.set_editor_property("generate_overlap_events", True)
        comp.set_editor_property("cast_shadow", False)
        extra = [
            "AF.Zone",
            "AF.Zone.Id=" + z["id"],
            "AF.Zone.Kind=" + z["kind"],
            "AF.Zone.MinLevel=%d" % z["minLevel"] if z["minLevel"] else "",
            "AF.Zone.MaxLevel=%d" % z["maxLevel"] if z["maxLevel"] else "",
            "AF.Zone.OpensAt=" + z["opensAtName"] if z["opensAtName"] else "",
            "AF.Zone.Walled" if walled else "",
        ]
        finish(a, "AF_Zone_" + z["name"], "Zones", extra)

    for z in P["zones"]:
        step("alan " + z["name"], lambda z=z: zone(z))

# 5) Önemli noktalar
if OPT.get("pois", True):

    def poi(p):
        a = eas.spawn_actor_from_class(unreal.TargetPoint, unreal.Vector(p["x"], p["y"], p["z"]))
        extra = [
            "AF.POI",
            "AF.POI.Id=" + p["id"],
            "AF.POI.Kind=" + p["kind"],
            "AF.POI.Stage=" + p["stageName"] if p["stageName"] else "",
            "AF.POI.Unlocks=" + p["unlocksName"] if p["unlocksName"] else "",
            "AF.POI.Order=%d" % p["order"] if p["order"] else "",
            "AF.POI.Level=%d" % p["level"] if p["level"] else "",
            "AF.POI.Quest=" + p["quest"] if p["quest"] else "",
            "AF.POI.Chapter=" + p["chapter"] if p.get("chapter") else "",
            "AF.NPC=" + p["npc"] if p.get("npc") else "",
        ]
        finish(a, "AF_" + p["label"], "POIs/" + p["kindLabel"], extra)

    for p in P.get("pois", []):
        step("nokta " + p["name"], lambda p=p: poi(p))

# 6) Yollar ve hikâye yolu
if OPT.get("paths", True) and (P.get("paths") or P.get("story")):
    cls = step("spline sınıfı", spline_class)
    if cls is not None:
        for pth in P.get("paths", []):
            step(
                "yol " + pth["name"],
                lambda pth=pth: spawn_spline(cls, pth["points"], "AF_Path_" + (pth["name"] or pth["id"]), "Paths", ["AF.Path", "AF.Path.Kind=" + pth["kind"], "AF.Path.Width=%g" % pth["width"]], (0.9, 0.7, 0.3, 1.0)),
            )
        for i, leg in enumerate(P.get("story", [])):
            step(
                "hikâye yolu %d" % (i + 1),
                lambda leg=leg, i=i: spawn_spline(
                    cls,
                    leg["points"],
                    "AF_Story_%02d_%s" % (i + 1, leg["stageName"]),
                    "Story",
                    ["AF.Story", "AF.Story.Stage=" + leg["stageName"], "AF.Story.Order=%d" % (i + 1), "" if leg["ok"] else "AF.Story.Blocked"],
                    (0.3, 0.6, 1.0, 1.0) if leg["ok"] else (1.0, 0.25, 0.3, 1.0),
                ),
            )

try:
    EAL.save_directory(CONTENT, only_if_is_dirty=True, recursive=True)
except Exception as e:  # noqa: BLE001
    result["errors"].append("kaydetme: %s" % e)

print("FORGE_RESULT " + json.dumps(result))
