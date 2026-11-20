# SPDX-License-Identifier: AGPL-3.0-only
# AssetForge — mağaza fragmanı: açık seviyedeki kameralardan (yoksa seviye sınırlarına göre otomatik çekimlerden) bir
# Level Sequence kurar: çekim başına yavaş kamera hareketi, kamera kesmeleri, siyahtan açılış / kapanış, müzik.
# Kameralar sekansın içinde "spawnable" olarak durur: seviyeye aktör eklenmez, seviye değişmez.
# İstenirse Movie Render Queue (PIE) ile MP4'e render eder; render arka planda sürer, AssetForge dosyayı bekler.
# AssetForge bu dosyanın başına TR değişkenini ekler:
#   TR = {"mode": "build"|"render"|"status"|"cancel"|"finish"|"sounds", "root": "/Game/AssetForge/Trailer",
#         "name": "LS_AF_Trailer", "content_root": "/Game/AssetForge", "shot": 4.0, "fps": 30, "max": 8,
#         "music": "" (otomatik) | "none" | "/Game/....S_Tema", "out_dir": "C:/.../trailer", "width": 1920, "height": 1080,
#         "throttle": true|false|null}

import json
import math

import unreal

eal = unreal.EditorAssetLibrary
MODE = TR.get("mode", "build")  # noqa: F821 — TR üstte eklenir
result = {"errors": [], "warnings": []}
PERF_PATH = "/Script/UnrealEd.Default__EditorPerformanceSettings"
THROTTLE = "bThrottleCPUWhenNotForeground"


def editor_world():
    return unreal.get_editor_subsystem(unreal.UnrealEditorSubsystem).get_editor_world()


def level_actors():
    return unreal.get_editor_subsystem(unreal.EditorActorSubsystem).get_all_level_actors()


def level_cameras():
    cams = [a for a in level_actors() if isinstance(a, unreal.CameraActor)]
    return sorted(cams, key=lambda a: a.get_actor_label().lower())


def sound_list(root):
    """Kök altındaki SoundWave'ler: müzik sınıfındakiler (SC_Music) önce, uzun olan önce"""
    reg = unreal.AssetRegistryHelpers.get_asset_registry()
    flt = unreal.ARFilter(
        class_paths=[unreal.TopLevelAssetPath("/Script/Engine", "SoundWave")],
        package_paths=[root],
        recursive_paths=True,
    )
    out = []
    for ad in reg.get_assets(flt):
        snd = ad.get_asset()
        if not snd:
            continue
        try:
            sc = snd.get_editor_property("sound_class_object")
        except Exception:  # noqa: BLE001
            sc = None
        try:
            dur = float(snd.get_editor_property("duration"))
        except Exception:  # noqa: BLE001
            dur = 0.0
        music = bool(sc and sc.get_name() == "SC_Music")
        out.append({"path": "%s.%s" % (ad.package_name, ad.asset_name), "name": str(ad.asset_name), "duration": round(dur, 2), "music": music})
    out.sort(key=lambda x: (not x["music"], -x["duration"]))
    return out


def vec(x, y, z):
    return unreal.Vector(x, y, z)


def look(frm, to):
    return unreal.MathLibrary.find_look_at_rotation(frm, to)


def unwind(a, b):
    """b açısını a'ya en kısa yoldan gelecek şekilde (±180) kaydırır: kamera ters yönde dönmesin"""
    while b - a > 180.0:
        b -= 360.0
    while b - a < -180.0:
        b += 360.0
    return b


def level_bounds():
    """Seviyedeki statik mesh'lerin ve arazinin kapsadığı alan (gökyüzü küresi gibi dev mesh'ler hariç)"""
    boxes = []
    for a in level_actors():
        is_land = isinstance(a, unreal.LandscapeProxy)
        if not (is_land or isinstance(a, unreal.StaticMeshActor)):
            continue
        o, e = a.get_actor_bounds(False)
        if e.x <= 1.0 and e.y <= 1.0:
            continue
        if not is_land and (e.x > 2.0e5 or e.y > 2.0e5):
            continue
        boxes.append((o, e))
    if not boxes:
        return vec(0.0, 0.0, 0.0), vec(2000.0, 2000.0, 400.0), 0
    lo = [min(o.x - e.x for o, e in boxes), min(o.y - e.y for o, e in boxes), min(o.z - e.z for o, e in boxes)]
    hi = [max(o.x + e.x for o, e in boxes), max(o.y + e.y for o, e in boxes), max(o.z + e.z for o, e in boxes)]
    c = vec((lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2)
    return c, vec((hi[0] - lo[0]) / 2, (hi[1] - lo[1]) / 2, (hi[2] - lo[2]) / 2), len(boxes)


def orbit(c, ang, dist, height):
    r = math.radians(ang)
    return vec(c.x + math.cos(r) * dist, c.y + math.sin(r) * dist, c.z + height)


def auto_shots(c, ext):
    """Kamera yoksa: açılış (yüksek yörünge), yaklaşma, yandan kayma, kapanış (geri çekilip yükselme)"""
    R = max(800.0, min(15000.0, max(ext.x, ext.y)))
    h = max(ext.z, 200.0)
    focus = vec(c.x, c.y, c.z + h * 0.2)
    specs = [
        ("Açılış", orbit(c, 200, R * 1.3, h + R * 0.45), orbit(c, 230, R * 1.25, h + R * 0.4), focus, focus),
        ("Yaklaşma", orbit(c, 30, R * 1.0, h * 0.3 + R * 0.12), orbit(c, 32, R * 0.6, h * 0.3 + R * 0.08), focus, focus),
        ("Yandan", orbit(c, 110, R * 0.8, h * 0.4 + R * 0.2), orbit(c, 145, R * 0.8, h * 0.4 + R * 0.2), focus, focus),
        ("Kapanış", orbit(c, 300, R * 0.7, h * 0.3 + R * 0.15), orbit(c, 305, R * 1.4, h + R * 0.6), focus, focus),
    ]
    shots = []
    for label, a, b, ta, tb in specs:
        ra, rb = look(a, ta), look(b, tb)
        shots.append({"label": label, "a": (a, ra), "b": (b, unreal.Rotator(roll=0.0, pitch=rb.pitch, yaw=unwind(ra.yaw, rb.yaw))), "cam": None})
    return shots


def camera_shots(cams, seconds):
    """Seviye kamerası: kendi yerinden yavaş ileri itme (saniyede ~40 birim) ve hafif yatay dönüş"""
    shots = []
    for cam in cams:
        loc = cam.get_actor_location()
        rot = cam.get_actor_rotation()
        fwd = cam.get_actor_forward_vector()
        push = 40.0 * seconds
        end = vec(loc.x + fwd.x * push, loc.y + fwd.y * push, loc.z + fwd.z * push)
        shots.append({"label": cam.get_actor_label(), "a": (loc, rot), "b": (end, unreal.Rotator(roll=rot.roll, pitch=rot.pitch, yaw=rot.yaw + 2.5)), "cam": cam})
    return shots


def channels_by_name(section):
    out = {}
    for ch in section.get_all_channels():
        out[str(ch.get_editor_property("channel_name"))] = ch
    return out


def key_transform(binding, f0, f1, a, b):
    track = binding.add_track(unreal.MovieScene3DTransformTrack)
    sec = track.add_section()
    sec.set_range(f0, f1)
    ch = channels_by_name(sec)
    for frame, (loc, rot) in ((f0, a), (f1, b)):
        fn = unreal.FrameNumber(frame)
        vals = {
            "Location.X": loc.x, "Location.Y": loc.y, "Location.Z": loc.z,
            "Rotation.X": rot.roll, "Rotation.Y": rot.pitch, "Rotation.Z": rot.yaw,
        }
        for k, v in vals.items():
            c = ch.get(k)
            if c is None:
                raise RuntimeError("Dönüşüm kanalı bulunamadı: %s (var olanlar: %s)" % (k, ", ".join(ch)))
            c.add_key(fn, float(v))
    for k in ("Scale.X", "Scale.Y", "Scale.Z"):
        if k in ch:
            ch[k].set_default(1.0)


def set_spawn(binding, f0, f1):
    """Unreal 5.8 spawnable eklerken spawn izini kendisi ekler; yoksa tüm süre boyunca var olacak şekilde eklenir"""
    if any(isinstance(t, unreal.MovieSceneSpawnTrack) for t in binding.get_tracks()):
        return
    try:
        track = binding.add_track(unreal.MovieSceneSpawnTrack)
        sec = track.add_section()
        sec.set_range(f0, f1)
        for c in sec.get_all_channels():
            c.set_default(True)
    except Exception as e:  # noqa: BLE001
        result["warnings"].append("Spawn izi eklenemedi: %s" % e)


def set_cut_camera(seq, section, binding):
    bid = seq.get_binding_id(binding)
    try:
        section.set_camera_binding_id(bid)
    except Exception:  # noqa: BLE001
        section.set_editor_property("camera_binding_id", bid)


def fresh_sequence(root, name):
    path = "%s/%s" % (root, name)
    if eal.does_asset_exist(path):
        # Baştan kurulur: bağları silmek spawnable şablonlarını sekansta yetim bırakır (5.8). Sequencer'da açıksa kapatılır.
        old = unreal.load_asset(path)
        if old:
            unreal.get_editor_subsystem(unreal.AssetEditorSubsystem).close_all_editors_for_asset(old)
        old = None
        if not eal.delete_asset(path):
            # Başka bir asset başvuruyor: yeniden kullan (yetim şablonlar zararsız, yalnızca yer kaplar)
            result["warnings"].append("%s silinemedi (başvuran var); içi temizlenip yeniden kuruldu" % path)
            seq = unreal.load_asset(path)
            for b in list(seq.get_bindings()):
                b.remove()
            for t in list(seq.get_tracks()):
                seq.remove_track(t)
            return seq, path
    tools = unreal.AssetToolsHelpers.get_asset_tools()
    seq = tools.create_asset(name, root, unreal.LevelSequence, unreal.LevelSequenceFactoryNew())
    if not seq:
        raise RuntimeError("Level Sequence oluşturulamadı: %s" % path)
    return seq, path


def build():
    root = TR.get("root", "/Game/AssetForge/Trailer").rstrip("/")  # noqa: F821
    name = TR.get("name", "LS_AF_Trailer")  # noqa: F821
    fps = int(TR.get("fps", 30))  # noqa: F821
    seconds = max(1.5, float(TR.get("shot", 4.0)))  # noqa: F821
    cams = level_cameras()[: max(1, int(TR.get("max", 8)))]  # noqa: F821
    if cams:
        shots = camera_shots(cams, seconds)
    else:
        c, ext, n = level_bounds()
        shots = auto_shots(c, ext)
        result["warnings"].append(
            "Seviyede kamera yok: seviye sınırlarına göre %d otomatik çekim kuruldu (%s). Daha iyi bir fragman için seviyeye CameraActor yerleştirin." % (len(shots), "%d nesne" % n if n else "seviye boş görünüyor")
        )
    seq, path = fresh_sequence(root, name)
    seq.set_display_rate(unreal.FrameRate(fps, 1))
    n = int(round(seconds * fps))
    total = n * len(shots)
    seq.set_playback_start(0)
    seq.set_playback_end(total)
    seq.set_work_range_start(0.0)
    seq.set_work_range_end(total / float(fps))
    seq.set_view_range_start(-0.5)
    seq.set_view_range_end(total / float(fps) + 0.5)

    cut = seq.add_track(unreal.MovieSceneCameraCutTrack)
    out_shots = []
    for i, s in enumerate(shots):
        f0, f1 = i * n, (i + 1) * n
        if s["cam"] is not None:
            binding = seq.add_spawnable_from_instance(s["cam"])
        else:
            # Düz kamera: CineCamera'nın varsayılan elle odağı (10 m+) yakın nesneleri bulanıklaştırır
            binding = seq.add_spawnable_from_class(unreal.CameraActor)
        try:
            binding.set_display_name("Çekim %02d — %s" % (i + 1, s["label"]))
        except Exception:  # noqa: BLE001
            pass
        set_spawn(binding, 0, total)
        key_transform(binding, f0, f1, s["a"], s["b"])
        sec = cut.add_section()
        sec.set_range(f0, f1)
        set_cut_camera(seq, sec, binding)
        out_shots.append({"label": s["label"], "start": round(f0 / float(fps), 2), "seconds": round(n / float(fps), 2)})

    # Siyahtan açılış ve kapanış; müzik de kararmayla birlikte söner
    fade = seq.add_track(unreal.MovieSceneFadeTrack)
    fsec = fade.add_section()
    fsec.set_range(0, total)
    try:
        fsec.set_editor_property("fade_audio", True)
    except Exception:  # noqa: BLE001
        pass
    fch = fsec.get_all_channels()[0]
    for frame, v in ((0, 1.0), (int(0.8 * fps), 0.0), (max(int(0.8 * fps) + 1, total - int(1.5 * fps)), 0.0), (total, 1.0)):
        fch.add_key(unreal.FrameNumber(frame), v)

    music = TR.get("music", "")  # noqa: F821
    music_path = None
    if music != "none":
        if not music:
            cands = [s for s in sound_list(TR.get("content_root", "/Game")) if s["music"] or s["duration"] >= 20.0]  # noqa: F821
            music = cands[0]["path"] if cands else ""
            if not music:
                result["warnings"].append("Müzik bulunamadı (Unreal'a aktarılmış SC_Music sınıfında ya da 20 sn'den uzun ses yok): fragman sessiz.")
        if music:
            snd = unreal.load_asset(music)
            if not snd:
                result["warnings"].append("Müzik yüklenemedi: %s" % music)
            else:
                at = seq.add_track(unreal.MovieSceneAudioTrack)
                asec = at.add_section()
                asec.set_sound(snd)
                asec.set_range(0, total)
                music_path = music
                try:
                    dur = float(snd.get_editor_property("duration"))
                    if 0 < dur < total / float(fps):
                        result["warnings"].append("Müzik (%.0f sn) fragmandan (%.0f sn) kısa: sonunda sessizlik olur." % (dur, total / float(fps)))
                except Exception:  # noqa: BLE001
                    pass

    eal.save_loaded_asset(seq, False)
    result.update({"sequence": path, "shots": out_shots, "duration": round(total / float(fps), 2), "fps": fps, "music": music_path, "auto": not cams, "cameras": len(cams)})


def perf():
    return unreal.find_object(None, PERF_PATH)


def render():
    qs = unreal.get_editor_subsystem(unreal.MoviePipelineQueueSubsystem)
    if qs.is_rendering():
        raise RuntimeError("Movie Render Queue zaten bir render yürütüyor")
    path = "%s/%s" % (TR.get("root", "/Game/AssetForge/Trailer").rstrip("/"), TR.get("name", "LS_AF_Trailer"))  # noqa: F821
    seq = unreal.load_asset(path)
    if not seq:
        raise RuntimeError("Önce fragman sekansını kurun: %s bulunamadı" % path)
    # Kullanıcının Movie Render Queue listesine dokunulmaz: ayrı bir kuyruk
    queue = unreal.new_object(unreal.MoviePipelineQueue)
    job = queue.allocate_new_job(unreal.MoviePipelineExecutorJob)
    job.set_editor_property("job_name", "AssetForge fragman")
    job.set_editor_property("sequence", unreal.SoftObjectPath(seq.get_path_name()))
    job.set_editor_property("map", unreal.SoftObjectPath(editor_world().get_path_name()))
    cfg = job.get_configuration()
    out = cfg.find_or_add_setting_by_class(unreal.MoviePipelineOutputSetting)
    out.set_editor_property("output_directory", unreal.DirectoryPath(TR["out_dir"]))  # noqa: F821
    out.set_editor_property("output_resolution", unreal.IntPoint(int(TR.get("width", 1920)), int(TR.get("height", 1080))))  # noqa: F821
    out.set_editor_property("file_name_format", "{sequence_name}")
    out.set_editor_property("override_existing_output", True)
    cfg.find_or_add_setting_by_class(unreal.MoviePipelineDeferredPassBase)
    mp4 = cfg.find_or_add_setting_by_class(unreal.MoviePipelineMP4EncoderOutput)
    try:
        mp4.set_editor_property("include_audio", True)
    except Exception:  # noqa: BLE001
        pass
    try:
        game = cfg.find_or_add_setting_by_class(unreal.MoviePipelineGameOverrideSetting)
        game.set_editor_property("cinematic_quality_settings", True)
    except Exception as e:  # noqa: BLE001
        result["warnings"].append("Oyun ayarı: %s" % e)
    # Arka plandaki editör yavaş çizer: render süresince "arka planda az CPU" kapatılır (yalnız bellekte; finish geri koyar)
    throttle = None
    try:
        p = perf()
        throttle = bool(p.get_editor_property(THROTTLE))
        p.set_editor_property(THROTTLE, False)
    except Exception:  # noqa: BLE001
        throttle = None
    try:
        qs.render_queue_instance_with_executor(queue, unreal.MoviePipelinePIEExecutor)
    except Exception:
        # Render başlamadı: AssetForge finish çağırmayacak, ayar burada geri konur
        if throttle is not None:
            perf().set_editor_property(THROTTLE, throttle)
        raise
    result.update({"started": True, "throttle": throttle, "sequence": path})


def status():
    qs = unreal.get_editor_subsystem(unreal.MoviePipelineQueueSubsystem)
    result.update({"rendering": bool(qs.is_rendering())})


def cancel():
    qs = unreal.get_editor_subsystem(unreal.MoviePipelineQueueSubsystem)
    ex = qs.get_active_executor()
    if ex:
        ex.cancel_all_jobs()
    result.update({"canceled": bool(ex)})


def finish():
    t = TR.get("throttle")  # noqa: F821
    if t is not None:
        perf().set_editor_property(THROTTLE, bool(t))
    result.update({"restored": t is not None})


try:
    if MODE == "build":
        build()
    elif MODE == "render":
        render()
    elif MODE == "status":
        status()
    elif MODE == "cancel":
        cancel()
    elif MODE == "finish":
        finish()
    elif MODE == "sounds":
        result["sounds"] = sound_list(TR.get("content_root", "/Game"))  # noqa: F821
    else:
        raise RuntimeError("bilinmeyen kip: %s" % MODE)
except Exception as e:  # noqa: BLE001
    result["errors"].append(str(e))

print("FORGE_RESULT " + json.dumps(result))
