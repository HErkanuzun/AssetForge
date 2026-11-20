# SPDX-License-Identifier: AGPL-3.0-only
# AssetForge — açık seviyeye bölgenin ortamını kurar: güneş (saat ve biyoma göre açı, şiddet, renk sıcaklığı),
# gökyüzü atmosferi, gökyüzü ışığı, yükseklik sisi (yoğunluk ve renk), gerekirse hacimsel bulut.
# Seviyede bu sınıflardan biri varsa onu günceller, yoksa ekler. Seviyeyi kaydetmez; sonucu gözden geçirip kaydedin.
# AssetForge bu dosyanın başına ENV değişkenini ekler:
#   ENV = {"name": "...", "time": "day|sunset|night|overcast", "fog": 0.02, "fogColor": [r, g, b], "sunTemp": 6000, "clouds": true, "sky": 1.0}

import json

import unreal

eas = unreal.get_editor_subsystem(unreal.EditorActorSubsystem)
notes = []
errors = []

# saat → (güneş eğimi derece, şiddet lux, gökyüzü çarpanı, sıcaklık)
TIME = {
    "day": (-50.0, 10.0, 1.0, None),
    "sunset": (-6.0, 5.0, 0.55, 3300.0),
    "night": (-35.0, 0.25, 0.12, 9500.0),
    "overcast": (-55.0, 3.5, 0.7, 6800.0),
}


def find_or_spawn(cls, label):
    for a in eas.get_all_level_actors():
        if isinstance(a, cls):
            return a, False
    a = eas.spawn_actor_from_class(cls, unreal.Vector(0.0, 0.0, 0.0))
    if a is None:
        raise RuntimeError("%s eklenemedi" % label)
    try:
        a.set_actor_label("AF_" + label)
        a.tags = list(a.tags) + ["AF_Env"]
    except Exception:  # noqa: BLE001
        pass
    return a, True


def setp(obj, names, value):
    """Sürüme göre adı değişen özellikler: ilk tutanı ayarla"""
    for n in names if isinstance(names, (list, tuple)) else [names]:
        try:
            obj.set_editor_property(n, value)
            return True
        except Exception:  # noqa: BLE001
            continue
    return False


def step(label, fn):
    try:
        fn()
    except Exception as e:  # noqa: BLE001
        errors.append("%s: %s" % (label, e))


pitch, lux, skymul, temp = TIME.get(ENV.get("time"), TIME["day"])  # noqa: F821 — ENV üstte eklenir
temp = temp or float(ENV.get("sunTemp") or 6500)  # noqa: F821


def sun():
    a, created = find_or_spawn(unreal.DirectionalLight, "Sun")
    a.set_actor_rotation(unreal.Rotator(roll=0.0, pitch=pitch, yaw=35.0), False)
    c = a.get_component_by_class(unreal.DirectionalLightComponent)
    setp(c, "intensity", lux)
    setp(c, "use_temperature", True)
    setp(c, "temperature", temp)
    setp(c, "atmosphere_sun_light", True)
    notes.append("güneş %s: eğim %d°, %.2f lux, %d K" % ("eklendi" if created else "güncellendi", pitch, lux, temp))


def atmosphere():
    _, created = find_or_spawn(unreal.SkyAtmosphere, "SkyAtmosphere")
    if created:
        notes.append("gökyüzü atmosferi eklendi")


def skylight():
    a, created = find_or_spawn(unreal.SkyLight, "SkyLight")
    c = a.get_component_by_class(unreal.SkyLightComponent)
    try:
        c.set_mobility(unreal.ComponentMobility.MOVABLE)
    except Exception:  # noqa: BLE001
        pass
    setp(c, "real_time_capture", True)
    value = float(ENV.get("sky") or 1.0) * skymul  # noqa: F821
    setp(c, "intensity", value)
    notes.append("gökyüzü ışığı %s: %.2f" % ("eklendi" if created else "güncellendi", value))


def fog():
    a, created = find_or_spawn(unreal.ExponentialHeightFog, "HeightFog")
    c = a.get_component_by_class(unreal.ExponentialHeightFogComponent)
    density = float(ENV.get("fog") or 0.02) * (1.4 if ENV.get("time") in ("night", "overcast") else 1.0)  # noqa: F821
    setp(c, "fog_density", density)
    r, g, b = (ENV.get("fogColor") or [0.7, 0.8, 0.95])[:3]  # noqa: F821
    k = 0.15 if ENV.get("time") == "night" else 1.0  # noqa: F821
    setp(c, ["fog_inscattering_luminance", "fog_inscattering_color"], unreal.LinearColor(r * k, g * k, b * k, 1.0))
    if density >= 0.04:
        setp(c, "enable_volumetric_fog", True)
    notes.append("sis %s: yoğunluk %.3f%s" % ("eklendi" if created else "güncellendi", density, ", hacimsel" if density >= 0.04 else ""))


def clouds():
    if not (ENV.get("clouds") or ENV.get("time") == "overcast"):  # noqa: F821
        return
    _, created = find_or_spawn(unreal.VolumetricCloud, "Clouds")
    if created:
        notes.append("hacimsel bulut eklendi")


for label, fn in (("güneş", sun), ("atmosfer", atmosphere), ("gökyüzü ışığı", skylight), ("sis", fog), ("bulut", clouds)):
    step(label, fn)

print("FORGE_RESULT " + json.dumps({"notes": notes, "errors": errors}))
