# SPDX-License-Identifier: AGPL-3.0-only
# AssetForge — Tasarım sayfasındaki ekranlardan UMG Widget Blueprint'leri (Unreal 5.8: UMG Toolset + Editor Toolset'in
# Python Blueprint DSL'i; 5.9+: motorun WidgetBlueprintEditorSubsystem'i + BlueprintDslToolset'in yeni Blueprint dili).
# HUD ekranları köşelere yerleşir (çubuklar / metin sol üst, liste / ikon sağ üst, düğmeler alt orta); menüler tam ekran
# karartılmış arka plan üzerinde ortada, açılır pencereler ortada bir panel. Düğmeler planlanan eylemlere bağlanır
# (başla / devam → oyuna dön, yeniden başla → seviyeyi baştan yükle, çıkış, başka ekrana geç). Menü ve açılır pencereler açılınca oyunu duraklatır, imleci
# gösterir; HUD'dan açılan ekran HUD'u kapatmaz. BP_AF_HUD (HUD sınıfı) oyun başlarken HUD'ları ve ana menüyü açar,
# oyun sırasında Esc / P duraklatma ekranını açar (duraklatılmışken aktörler tick almadığından üst üste açılmaz).
# BP_AF_GameMode projenin varsayılan GameMode'undan türer ve HUD'u BP_AF_HUD yapar.
# write_graph_dsl hata verince Python'a istisna atmaz (günlüğe yazıp grafiği geri alır): yazılan grafik geri okunup denetlenir.
# Var olan widget'a dokunulmaz (sizin düzenlemeleriniz korunur); UM["rebuild"] ile baştan kurulur.
# AssetForge bu dosyanın başına UM değişkenini ekler (src/shared/umg.ts → umgPlan), "out": sonuç JSON dosyası.

import importlib
import json

import unreal

# importlib: Unreal 5.9+ MCP'si en üst düzey dışındaki import satırlarını kabul etmez
try:
    BT = importlib.import_module("editor_toolset.toolsets.blueprint").BlueprintTools

    V59 = False
except ImportError:  # Unreal 5.9+: UMG Toolset kaldırıldı, Python Blueprint araçları C++ araç setlerine taşındı
    BT = None
    V59 = True

eal = unreal.EditorAssetLibrary
ROOT = UM["root"].rstrip("/")  # noqa: F821 — UM üstte eklenir
ACCENT = UM.get("accent") or [0.9, 0.45, 0.1]  # noqa: F821
MOBILE = bool(UM.get("mobile"))  # noqa: F821 — mobil hedef: ekranlar SafeZone içinde
# Mobil: Unreal arayüzü kısa kenarı 1080 birim sayar; yatay telefonda bu ~6,5 cm'dir (PC ekranında ~30 cm). Yazı, öğe
# boyutları ve boşluklar K kat büyür (başlıklar en çok 1,5 kat), düğmeler en az TOUCH birim (≈ 44 pt dokunma alanı)
K = float(UM.get("scale") or 1.0)  # noqa: F821
TOUCH = int(UM.get("touch") or 0)  # noqa: F821
result = {"widgets": [], "hud": None, "game_mode": None, "errors": [], "notes": []}
if V59:
    WBS = unreal.get_editor_subsystem(unreal.WidgetBlueprintEditorSubsystem)
    _BT59 = unreal.get_default_object(unreal.BlueprintToolset)
    _DSL59 = unreal.get_default_object(unreal.BlueprintDslToolset)

    def call(name, *args):
        """5.8 UMG Toolset çağrılarının 5.9 WidgetBlueprintEditorSubsystem karşılıkları"""
        if name == "AddWidget":
            return WBS.create_and_add_widget(*args)
        if name == "CreateWidgetBlueprint":
            return WBS.create_widget_blueprint(*args)
        if name == "CompileWidgetBlueprint":
            return WBS.compile_widget_blueprint(*args)
        if name == "ToggleWidgetAsVariable":
            return WBS.toggle_widget_as_variable(*args)
        if name == "BindToEventProperty":
            return WBS.bind_to_event_property(*args, False)
        raise RuntimeError("bilinmeyen UMG çağrısı: " + name)

else:
    TOOLS = unreal.get_default_object(unreal.UMGToolSet)

    def call(name, *args):
        return TOOLS.call_method(name, args)


def bp_create(folder, name, parent_cls):
    if V59:
        return _BT59.call_method("Create", (folder, name, parent_cls))
    return BT.create(folder, name, parent_cls)


def bp_compile(bp):
    if V59:
        return unreal.BlueprintEditorLibrary.compile_blueprint(bp)
    return BT.compile_blueprint(bp)


def bp_cdo(bp):
    if V59:
        return _BT59.call_method("GetDefaultObject", (bp,))
    return BT.get_default_object(bp)


def add(wbp, cls, name, parent=None):
    info = call("AddWidget", wbp, cls, name, parent, -1)
    w = info.get_editor_property("widget")
    if not w:
        raise RuntimeError("%s eklenemedi (%s)" % (name, cls.__name__))
    return w


def lc(rgb, a=1.0):
    return unreal.LinearColor(rgb[0], rgb[1], rgb[2], a)


def canvas(w, amin, amax, align, pos=(0.0, 0.0), auto=True, offsets=None):
    pos = (pos[0] * K, pos[1] * K)
    s = w.get_editor_property("slot")
    s.set_anchors(unreal.Anchors(minimum=unreal.Vector2D(*amin), maximum=unreal.Vector2D(*amax)))
    s.set_alignment(unreal.Vector2D(*align))
    if offsets is not None:
        s.set_offsets(unreal.Margin(*offsets))
    else:
        s.set_position(unreal.Vector2D(*pos))
    s.set_auto_size(auto)
    return s


def pad(w, l=0.0, t=0.0, r=0.0, b=0.0, fill=False, center=False):
    s = w.get_editor_property("slot")
    try:
        s.set_padding(unreal.Margin(l * K, t * K, r * K, b * K))
        if fill:
            s.set_horizontal_alignment(unreal.HorizontalAlignment.H_ALIGN_FILL)
        elif center:
            s.set_horizontal_alignment(unreal.HorizontalAlignment.H_ALIGN_CENTER)
    except Exception:  # noqa: BLE001 — bazı yuvalarda hizalama yok
        pass


def text(wbp, parent, name, s, size, color=(1.0, 1.0, 1.0), center=False):
    t = add(wbp, unreal.TextBlock, name, parent)
    t.set_editor_property("text", unreal.Text(s))
    font = t.get_editor_property("font")
    font.set_editor_property("size", int(round(size * (K if size < 40 else min(K, 1.5)))))
    t.set_editor_property("font", font)
    t.set_editor_property("color_and_opacity", unreal.SlateColor(lc(color)))
    t.set_editor_property("shadow_offset", unreal.Vector2D(1.5, 1.5))
    t.set_editor_property("shadow_color_and_opacity", unreal.LinearColor(0, 0, 0, 0.7))
    if center:
        t.set_editor_property("justification", unreal.TextJustify.CENTER)
    return t


def sized(wbp, parent, name, w=None, h=None):
    sb = add(wbp, unreal.SizeBox, name, parent)
    if w:
        sb.set_width_override(w * K)
    if h:
        sb.set_height_override(h * K)
    return sb


def variable(wbp, w):
    try:
        call("ToggleWidgetAsVariable", wbp, w, True)
    except Exception as e:  # noqa: BLE001
        result["notes"].append("%s değişken yapılamadı: %s" % (w.get_name(), e))


def widget(wbp, parent, spec, menu):
    """Tek öğe; döndürdüğü üst kap yuvası çağıranca hizalanır"""
    t, name, label = spec["type"], spec["name"], spec.get("label") or ""
    if t == "text":
        w = text(wbp, parent, name, label, 22 if menu else 18, center=menu)
        variable(wbp, w)
        return w
    if t == "button":
        holder = parent
        if TOUCH:
            # dokunma alanı: düğme en az TOUCH × TOUCH birim (yazısı kısa olsa da parmakla basılır)
            holder = add(wbp, unreal.SizeBox, name + "_Touch", parent)
            holder.set_min_desired_width(TOUCH)
            holder.set_min_desired_height(TOUCH)
        b = add(wbp, unreal.Button, name, holder)
        b.set_editor_property("background_color", lc(ACCENT))
        text(wbp, b, name + "_Label", label, 24 if menu else 18, center=True)
        variable(wbp, b)
        return holder
    if t == "bar":
        box = add(wbp, unreal.VerticalBox, name + "_Box", parent)
        text(wbp, box, name + "_Label", label, 14)
        sb = sized(wbp, box, name + "_Size", 320, 18)
        pb = add(wbp, unreal.ProgressBar, name, sb)
        pb.set_editor_property("percent", 1.0)
        pb.set_editor_property("fill_color_and_opacity", lc(spec.get("color") or ACCENT))
        variable(wbp, pb)
        return box
    if t in ("image", "icon"):
        n = 64 if t == "icon" else 160
        sb = sized(wbp, parent, name + "_Size", n, n)
        img = add(wbp, unreal.Image, name, sb)
        img.set_editor_property("color_and_opacity", unreal.LinearColor(0.35, 0.35, 0.4, 0.8))
        variable(wbp, img)
        return sb
    if t == "list":
        box = add(wbp, unreal.VerticalBox, name, parent)
        text(wbp, box, name + "_Title", label, 18, color=ACCENT)
        for i in range(3):
            text(wbp, box, "%s_%d" % (name, i + 1), "—", 15)
        variable(wbp, box)
        return box
    if t == "input":
        sb = sized(wbp, parent, name + "_Size", 360, None)
        e = add(wbp, unreal.EditableTextBox, name, sb)
        e.set_editor_property("hint_text", unreal.Text(label))
        variable(wbp, e)
        return sb
    # panel
    bd = add(wbp, unreal.Border, name, parent)
    bd.set_editor_property("brush_color", unreal.LinearColor(0.0, 0.0, 0.0, 0.5))
    bd.set_editor_property("padding", unreal.Margin(16 * K, 12 * K, 16 * K, 12 * K))
    text(wbp, bd, name + "_Label", label, 16)
    variable(wbp, bd)
    return bd


def safe_area(wbp, root):
    """Mobil hedef: içerik çentik ve yuvarlak köşelerden uzak dursun diye SafeZone içinde tam ekran bir CanvasPanel"""
    if not MOBILE:
        return root
    sz = add(wbp, unreal.SafeZone, "SafeZone", root)
    canvas(sz, (0, 0), (1, 1), (0, 0), auto=False, offsets=(0, 0, 0, 0))
    return add(wbp, unreal.CanvasPanel, "SafeArea", sz)


def build_tree(wbp, sc):
    root = add(wbp, unreal.CanvasPanel, "Root")
    widgets = sc["widgets"]
    if sc["layer"] == "hud":
        area = safe_area(wbp, root)
        groups = {
            "Stats": ([w for w in widgets if w["type"] in ("bar", "text")], unreal.VerticalBox, (0, 0), (0, 0), (40, 40)),
            "Side": ([w for w in widgets if w["type"] in ("list", "icon", "image")], unreal.VerticalBox, (1, 0), (1, 0), (-40, 40)),
            "Actions": ([w for w in widgets if w["type"] in ("button", "input", "panel")], unreal.HorizontalBox, (0.5, 1), (0.5, 1), (0, -40)),
        }
        for gname, (items, cls, anchor, align, pos) in groups.items():
            if not items:
                continue
            box = add(wbp, cls, gname, area)
            canvas(box, anchor, anchor, align, pos)
            for spec in items:
                w = widget(wbp, box, spec, False)
                if cls is unreal.HorizontalBox:
                    pad(w, 6, 0, 6, 0)
                else:
                    pad(w, 0, 4, 0, 4, center=gname == "Side" and False)
        return
    menu = sc["layer"] == "menu"
    bg = add(wbp, unreal.Image, "Background", root)
    bg.set_editor_property("color_and_opacity", unreal.LinearColor(0.005, 0.005, 0.01, 0.85 if menu else 0.5))
    canvas(bg, (0, 0), (1, 1), (0, 0), auto=False, offsets=(0, 0, 0, 0))
    area = safe_area(wbp, root)  # arka plan tam ekran kalır, içerik güvenli alanda
    if menu:
        holder = sized(wbp, area, "Center", 460, None)
        canvas(holder, (0.5, 0.5), (0.5, 0.5), (0.5, 0.5))
        items = add(wbp, unreal.VerticalBox, "Items", holder)
    else:
        panel = add(wbp, unreal.Border, "Panel", area)
        panel.set_editor_property("brush_color", unreal.LinearColor(0.02, 0.02, 0.03, 0.95))
        panel.set_editor_property("padding", unreal.Margin(32 * K, 28 * K, 32 * K, 28 * K))
        canvas(panel, (0.5, 0.5), (0.5, 0.5), (0.5, 0.5))
        items = add(wbp, unreal.VerticalBox, "Items", panel)
    title = text(wbp, items, "Title", sc["title"], 56 if menu else 32, color=ACCENT, center=True)
    pad(title, 0, 0, 0, 28 if menu else 16, fill=True)
    for spec in widgets:
        w = widget(wbp, items, spec, True)
        pad(w, 0, 6, 0, 6, fill=spec["type"] in ("button", "bar", "input", "panel", "text"), center=spec["type"] in ("image", "icon"))


def class_path(asset):
    return "%s/%s.%s_C" % (ROOT, asset, asset)


PC = "(Game|GetPlayerController :PlayerIndex 0)"
# Sahneli menü: widget → çekim kamerası (etiket, karışım süresi, eğri). Düğüm kimlikleri ilk grafikte bulunur (resolve).
SHOTS = UM.get("shots") or {}  # noqa: F821
NODE = {"tagged": "Actor|GetAllActorswithTag", "view": "Game|Player|SetViewTargetwithBlend", "pawn": "Game|GetPlayerPawn"}
_resolved = []


def resolve(graph):
    """Unreal sürümleri arasında kategori yolu değişebilir: adı aynı biten düğüm türünü ara"""
    if _resolved or not SHOTS:
        return
    _resolved.append(True)
    for key, guess in list(NODE.items()):
        name = guess.split("|")[-1].lower()
        try:
            found = [x for x in BT.find_node_types(graph, guess.split("|")[-1]) if x.lower().endswith("|" + name)]
            if found and guess not in found:
                NODE[key] = sorted(found, key=len)[0]
        except Exception:  # noqa: BLE001
            pass


_seq = [0]


def blend_to(asset, pc="pc", cut=False):
    """Görüşü ekranın çekim kamerasına karıştıran DSL satırları (çekimi yoksa boş)"""
    s = SHOTS.get(asset)
    if not s:
        return ""
    _seq[0] += 1
    v = "cams%d" % _seq[0]
    t = 0.0 if cut else float(s["blend"])
    return """
  (bind (%s) (%s :Tag "%s"))
  (for cam %s
    (%s :self %s :NewViewTarget cam :BlendTime %s :BlendFunc "%s" :BlendExp 2.0))""" % (v, NODE["tagged"], s["tag"], v, NODE["view"], pc, t, s["func"])


def blend_to_player(pc="pc"):
    if not SHOTS:
        return ""
    return '\n  (%s :self %s :NewViewTarget (%s :PlayerIndex 0) :BlendTime 0.8 :BlendFunc "VTBlend_EaseInOut" :BlendExp 2.0)' % (NODE["view"], pc, NODE["pawn"])


TO_GAME = """
  (bind pc %s)
  (Class|PlayerController|SetShowMouseCursor :self pc :bShowMouseCursor false)
  (Input|SetInputModeGameOnly :PlayerController pc)
  (Game|SetGamePaused :bPaused false)
  (Widget|RemovefromParent)""" % PC


def events_dsl(sc):
    parts = []
    if sc["layer"] != "hud":
        parts.append(
            """(event UserInterface|EventConstruct
  (bind pc %s)
  (Class|PlayerController|SetShowMouseCursor :self pc :bShowMouseCursor true)
  (Input|SetInputModeUIOnly :PlayerController pc)
  (Game|SetGamePaused :bPaused true))"""
            % PC
        )
    for w in sc["widgets"]:
        act = w.get("action") or ""
        if w["type"] != "button" or not act:
            continue
        head = "(event OnClicked(%s)" % w["name"]
        if act == "start":
            body = TO_GAME.replace("\n  (Widget|RemovefromParent)", blend_to_player() + "\n  (Widget|RemovefromParent)")
        elif act == "restart":
            body = TO_GAME.replace("\n  (Widget|RemovefromParent)", "") + "\n  (Game|OpenLevel(byName) :LevelName (Game|GetCurrentLevelName :bRemovePrefixString true))"
        elif act == "quit":
            body = '\n  (Game|QuitGame :SpecificPlayer %s :QuitPreference "Quit")' % PC
        elif act.startswith("open:"):
            body = """
  (bind pc %s)
  (bind w (UserInterface|CreateWidget :Class "%s" :OwningPlayer pc))
  (UserInterface|Viewport|AddtoViewport :self w)""" % (PC, class_path(act[5:]))
            body += blend_to(act[5:])
            if sc["layer"] != "hud":  # HUD açık kalır; menü yerini yenisine bırakır
                body += "\n  (Widget|RemovefromParent)"
        else:
            continue
        parts.append(head + body + ")")
    return "\n".join(parts)


# ---------------------------------------------------------------------------
# Unreal 5.9+ Blueprint dili (davranış yukarıdaki 5.8 metinleriyle aynı)

PC59 = "(`GameplayStatics.GetPlayerController` :`PlayerIndex` 0)"
REMOVE59 = "\n  (`self.RemoveFromParent`)"
TO_GAME59 = """
  (bind pc %s)
  (set `PlayerController.bShowMouseCursor` pc false)
  (`WidgetBlueprintLibrary.SetInputMode_GameOnly` :`PlayerController` pc)
  (`GameplayStatics.SetGamePaused` :`bPaused` false)""" % PC59


def blend_to59(asset, pc="pc", cut=False):
    s = SHOTS.get(asset)
    if not s:
        return ""
    _seq[0] += 1
    n = _seq[0]
    t = 0.0 if cut else float(s["blend"])
    return """
  (bind cams%d (`GameplayStatics.GetAllActorsWithTag` :`Tag` "%s"))
  (for cam%d cams%d
    (`PlayerController.SetViewTargetWithBlend` :`self` %s :`NewViewTarget` cam%d :`BlendTime` %s :`BlendFunc` "%s" :`BlendExp` 2.0))""" % (n, s["tag"], n, n, pc, n, t, s["func"])


def blend_to_player59(pc="pc"):
    if not SHOTS:
        return ""
    return """
  (`PlayerController.SetViewTargetWithBlend` :`self` %s :`NewViewTarget` (`GameplayStatics.GetPlayerPawn` :`PlayerIndex` 0) :`BlendTime` 0.8 :`BlendFunc` "VTBlend_EaseInOut" :`BlendExp` 2.0)""" % pc


def events_dsl59(sc):
    parts = []
    if sc["layer"] != "hud":
        parts.append(
            """(event `self.Construct`
  (bind pc %s)
  (set `PlayerController.bShowMouseCursor` pc true)
  (`WidgetBlueprintLibrary.SetInputMode_UIOnlyEx` :`PlayerController` pc)
  (`GameplayStatics.SetGamePaused` :`bPaused` true))"""
            % PC59
        )
    for w in sc["widgets"]:
        act = w.get("action") or ""
        if w["type"] != "button" or not act:
            continue
        head = "(event `self.%s.OnClicked`" % w["name"]
        if act == "start":
            body = TO_GAME59 + blend_to_player59() + REMOVE59
        elif act == "restart":
            body = TO_GAME59 + "\n  (`GameplayStatics.OpenLevel` :`LevelName` (`GameplayStatics.GetCurrentLevelName` :`bRemovePrefixString` true))"
        elif act == "quit":
            body = '\n  (`KismetSystemLibrary.QuitGame` :`SpecificPlayer` %s :`QuitPreference` "Quit")' % PC59
        elif act.startswith("open:"):
            body = """
  (bind pc %s)
  (bind w (`|CreateWidget` :`Class` "%s" :`OwningPlayer` pc))
  (`UserWidget.AddToViewport` :`self` w)""" % (PC59, class_path(act[5:]))
            body += blend_to59(act[5:])
            if sc["layer"] != "hud":  # HUD açık kalır; menü yerini yenisine bırakır
                body += REMOVE59
        else:
            continue
        parts.append(head + body + ")")
    return "\n".join(parts)


def expected_events(sc):
    """Geri okunan grafikte bulunması gerekenler (küçük harf)"""
    if V59:
        out = ["self.%s.onclicked" % w["name"].lower() for w in sc["widgets"] if w["type"] == "button" and (w.get("action") or "")]
    else:
        out = ["onclicked(%s)" % w["name"].lower() for w in sc["widgets"] if w["type"] == "button" and (w.get("action") or "")]
    if sc["layer"] != "hud":
        out.append("setgamepaused")
    # sahneli menü: açılan ekranın kamerası varsa görüş karışımı da yazılmış olmalı
    if any((w.get("action") or "").startswith("open:") and SHOTS.get(w["action"][5:]) for w in sc["widgets"] if w["type"] == "button"):
        out.append("setviewtarget")
    return out


def write_checked(bp, dsl, expect):
    if V59:
        # 5.9: hata olursa istisna fırlatır ve Blueprint'e dokunmaz; yine de geri okunup denetlenir
        _DSL59.call_method("Write", (bp.get_path_name(), dsl, ""))
        back = _DSL59.call_method("Read", (bp.get_path_name(), "", False)).dsl.lower()
        missing = [e for e in expect if e not in back]
        if missing:
            raise RuntimeError("olay grafiği yazılamadı (eksik: %s)" % ", ".join(missing))
        return
    g = BT.get_graph(bp, "EventGraph")
    if SHOTS and not _resolved:
        resolve(g)
        dsl = dsl.replace("Actor|GetAllActorswithTag", NODE["tagged"]).replace("Game|Player|SetViewTargetwithBlend", NODE["view"]).replace("Game|GetPlayerPawn", NODE["pawn"])
    BT.write_graph_dsl(g, dsl)
    back = BT.read_graph_dsl(g).lower()
    missing = [e for e in expect if e not in back]
    if missing:
        raise RuntimeError("olay grafiği yazılamadı (eksik: %s; ayrıntı Unreal Output Log'da)" % ", ".join(missing))


def fresh(path):
    """Var olanı kapatıp siler; silinemezse (başka asset başvuruyor) False"""
    old = unreal.load_asset(path)
    if old:
        unreal.get_editor_subsystem(unreal.AssetEditorSubsystem).close_all_editors_for_asset(old)
    old = None
    return eal.delete_asset(path)


def status_of(bp):
    return str(bp.get_editor_property("status"))


built = []
for sc in UM["screens"]:  # noqa: F821
    path = "%s/%s" % (ROOT, sc["asset"])
    entry = {"screen": sc["name"], "asset": sc["asset"], "path": path, "layer": sc["layer"], "status": "", "actions": [w["action"] for w in sc["widgets"] if w.get("action")]}
    result["widgets"].append(entry)
    try:
        if eal.does_asset_exist(path):
            if not UM.get("rebuild"):  # noqa: F821
                entry["status"] = "exists"
                continue
            if not fresh(path):
                raise RuntimeError("var olan widget silinemedi (başka bir asset kullanıyor olabilir)")
        wbp = call("CreateWidgetBlueprint", ROOT, sc["asset"], unreal.UserWidget)
        if not wbp:
            raise RuntimeError("Widget Blueprint oluşturulamadı")
        build_tree(wbp, sc)
        call("CompileWidgetBlueprint", wbp)
        entry["status"] = "created"
        built.append((sc, wbp, entry))
    except Exception as e:  # noqa: BLE001
        entry["status"] = "error"
        result["errors"].append("%s: %s" % (sc["name"], e))

# Olaylar ikinci geçişte: "başka ekrana geç" düğmeleri hedef widget sınıfının var olmasını ister
for sc, wbp, entry in built:
    try:
        for w in sc["widgets"]:
            if w["type"] == "button" and w.get("action"):
                if not call("BindToEventProperty", wbp, "OnClicked", w["name"], unreal.Button):
                    result["notes"].append("%s.%s tıklama olayı bağlanamadı" % (sc["asset"], w["name"]))
        dsl = events_dsl59(sc) if V59 else events_dsl(sc)
        if dsl:
            write_checked(wbp, dsl, expected_events(sc))
        call("CompileWidgetBlueprint", wbp)
        entry["compile"] = status_of(wbp)
        eal.save_loaded_asset(wbp, False)
    except Exception as e:  # noqa: BLE001
        entry["compile"] = status_of(wbp)
        result["errors"].append("%s olayları: %s" % (sc["name"], e))
        eal.save_loaded_asset(wbp, False)

hud = UM.get("hud") or {}  # noqa: F821
show = [a for a in hud.get("show", []) if eal.does_asset_exist("%s/%s" % (ROOT, a))]
menu = hud.get("menu") if hud.get("menu") and eal.does_asset_exist("%s/%s" % (ROOT, hud.get("menu"))) else None
if show or menu:
    hpath = "%s/%s" % (ROOT, hud.get("name", "BP_AF_HUD"))
    try:
        if eal.does_asset_exist(hpath) and not UM.get("rebuild"):  # noqa: F821
            result["hud"] = {"path": hpath, "status": "exists"}
        else:
            if eal.does_asset_exist(hpath) and not fresh(hpath):
                raise RuntimeError("var olan HUD silinemedi")
            hbp = bp_create(ROOT, hud.get("name", "BP_AF_HUD"), unreal.HUD.static_class())
            if V59:
                lines = ["(event `self.ReceiveBeginPlay`", "  (bind pc (`self.GetOwningPlayerController`))"]
                for i, a in enumerate(show + ([menu] if menu else [])):
                    lines.append('  (bind w%d (`|CreateWidget` :`Class` "%s" :`OwningPlayer` pc))' % (i, class_path(a)))
                    lines.append("  (`UserWidget.AddToViewport` :`self` w%d)" % i)
                if menu and SHOTS.get(menu):
                    lines += blend_to59(menu, cut=True).strip("\n").split("\n")
                expect = ["self.receivebeginplay"]
            else:
                lines = ["(event EventBeginPlay", "  (bind pc (HUD|GetOwningPlayerController))"]
                for i, a in enumerate(show + ([menu] if menu else [])):
                    lines.append('  (bind w%d (UserInterface|CreateWidget :Class "%s" :OwningPlayer pc))' % (i, class_path(a)))
                    lines.append("  (UserInterface|Viewport|AddtoViewport :self w%d)" % i)
                if menu and SHOTS.get(menu):
                    lines += blend_to(menu, cut=True).strip("\n").split("\n")
                expect = ["eventbeginplay"]
            lines[-1] += ")"
            pause = hud.get("pause") if hud.get("pause") and eal.does_asset_exist("%s/%s" % (ROOT, hud.get("pause"))) else None
            if pause:
                # Esc / P: duraklatma ekranı (ekran açılınca oyunu duraklatır; duraklatılmışken tick yok, tekrar açılmaz)
                if V59:
                    key = '(`PlayerController.WasInputKeyJustPressed` :`self` pc :`Key` (struct :`KeyName` "%s"))'
                    lines += [
                        "(event `self.ReceiveTick` (params (DeltaSeconds))",
                        "  (bind pc (`self.GetOwningPlayerController`))",
                        "  (if (or %s %s)" % (key % "Escape", key % "P"),
                        '    (bind pw (`|CreateWidget` :`Class` "%s" :`OwningPlayer` pc))' % class_path(pause),
                        "    (`UserWidget.AddToViewport` :`self` pw)))",
                    ]
                else:
                    key = '(Game|Player|WasInputKeyJustPressed :self pc :Key "%s")'
                    lines += [
                        "(event EventTick (DeltaSeconds)",
                        "  (bind pc (HUD|GetOwningPlayerController))",
                        "  (if (Math|Boolean|ORBoolean %s %s)" % (key % "Escape", key % "P"),
                        '    (bind pw (UserInterface|CreateWidget :Class "%s" :OwningPlayer pc))' % class_path(pause),
                        "    (UserInterface|Viewport|AddtoViewport :self pw)))",
                    ]
                expect.append("wasinputkeyjustpressed")
            write_checked(hbp, "\n".join(lines), expect)
            bp_compile(hbp)
            eal.save_loaded_asset(hbp, False)
            result["hud"] = {"path": hpath, "status": "created", "compile": status_of(hbp), "shows": show, "menu": menu, "pause": pause}
    except Exception as e:  # noqa: BLE001
        result["errors"].append("HUD: %s" % e)


def default_game_mode():
    """Projenin varsayılan GameMode sınıfı (Project Settings → Maps & Modes); okunamazsa GameModeBase"""
    try:
        maps = unreal.get_default_object(unreal.GameMapsSettings)
        path = str(maps.get_editor_property("global_default_game_mode"))
        cls = unreal.load_object(None, path) if path and path != "None" else None
        if cls and isinstance(cls, unreal.Class):
            return cls, path
    except Exception as e:  # noqa: BLE001
        result["notes"].append("Varsayılan GameMode okunamadı: %s" % e)
    return unreal.GameModeBase.static_class(), "/Script/Engine.GameModeBase"


# BP_AF_GameMode: projenin varsayılan GameMode'undan türer (oyuncu karakteri ve kontrolcü aynen kalır), HUD = BP_AF_HUD.
# Seviyenin World Settings → GameMode Override'ında seçmek yeterli.
hud_asset = "%s/%s" % (ROOT, hud.get("name", "BP_AF_HUD"))
gm_name = hud.get("game_mode") or "BP_AF_GameMode"
gpath = "%s/%s" % (ROOT, gm_name)
if eal.does_asset_exist(hud_asset):
    try:
        if eal.does_asset_exist(gpath) and not UM.get("rebuild"):  # noqa: F821
            result["game_mode"] = {"path": gpath, "status": "exists"}
        else:
            if eal.does_asset_exist(gpath) and not fresh(gpath):
                raise RuntimeError("var olan GameMode silinemedi")
            parent, parent_path = default_game_mode()
            gm = bp_create(ROOT, gm_name, parent)
            hud_cls = unreal.load_object(None, class_path(hud.get("name", "BP_AF_HUD")))
            if not hud_cls:
                raise RuntimeError("BP_AF_HUD sınıfı yüklenemedi")
            bp_cdo(gm).set_editor_property("hud_class", hud_cls)
            bp_compile(gm)
            eal.save_loaded_asset(gm, False)
            result["game_mode"] = {
                "path": gpath,
                "status": "created",
                "compile": status_of(gm),
                "parent": parent_path,
                "hud_class": str(bp_cdo(gm).get_editor_property("hud_class").get_path_name()),
            }
    except Exception as e:  # noqa: BLE001
        result["errors"].append("GameMode: %s" % e)

out = json.dumps(result)
if UM.get("out"):  # noqa: F821
    # Unreal MCP, araç setinin yakaladığı betik hatalarında yazdırılan çıktıyı döndürmeyebilir: sonuç dosyaya da yazılır
    with open(UM["out"], "w", encoding="utf-8") as f:  # noqa: F821
        f.write(out)
print("FORGE_RESULT " + out)
