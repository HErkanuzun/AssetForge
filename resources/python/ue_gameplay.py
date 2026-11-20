# SPDX-License-Identifier: AGPL-3.0-only
# AssetForge — oynanış Blueprint şablonları: toplanabilir eşya, otomatik kapı, kırılabilir obje, hasar alanı, düşman.
# Unreal 5.8 Editor Toolset'in Blueprint DSL'iyle kurulur (bileşenler, değişkenler, olay grafikleri) ve derlenir.
# Var olan Blueprint'e dokunulmaz (sizin düzenlemeleriniz korunur); GP["rebuild"] ile yeniden kurulur.
# AssetForge bu dosyanın başına GP değişkenini ekler:
#   GP = {"root": "/Game/AssetForge/Gameplay", "data_root": "/Game/AssetForge/Data", "only": [], "rebuild": false}

import json

import unreal
from editor_toolset.toolsets.actor import ActorTools
from editor_toolset.toolsets.blueprint import BlueprintTools

eal = unreal.EditorAssetLibrary
bel = unreal.BlueprintEditorLibrary
ROOT = GP["root"].rstrip("/")  # noqa: F821 — GP üstte eklenir
DATA = GP.get("data_root", "").rstrip("/")  # noqa: F821
result = {"blueprints": [], "errors": [], "notes": []}

PLAYER = "(Game|GetPlayerPawn :PlayerIndex 0)"

PICKUP = """
(event EventTick (DeltaSeconds)
  (Transformation|AddActorLocalRotation :DeltaRotation (Math|Rotator|MakeRotator :Yaw (* (Variables|Default|GetSpinSpeed) DeltaSeconds))))
(event Collision|EventActorBeginOverlap (OtherActor)
  (if (== OtherActor %s)
    (Audio|PlaySoundatLocation :Sound (Variables|Default|GetPickupSound) :Location (Transformation|GetActorLocation))
    (Development|PrintString :InString (Variables|Default|GetPickupMessage) :Duration 2.0)
    (Actor|DestroyActor)))
""" % PLAYER

DOOR = """
(event Collision|EventActorBeginOverlap (OtherActor)
  (if (== OtherActor %s)
    (Variables|Default|SetIsOpen true)))
(event Collision|EventActorEndOverlap (OtherActor)
  (if (== OtherActor %s)
    (Variables|Default|SetIsOpen false)))
(event EventTick (DeltaSeconds)
  (bind door (Variables|Default|GetDoor))
  (bind cur (.yaw (Class|SceneComponent|GetRelativeRotation :self door)))
  (bind target (select (Variables|Default|GetIsOpen) (Variables|Default|GetOpenAngle) 0.0))
  (Transformation|SetRelativeRotation :self door :NewRotation
    (Math|Rotator|MakeRotator :Yaw (Math|Interpolation|FInterpTo :Current cur :Target target :DeltaTime DeltaSeconds :InterpSpeed (Variables|Default|GetOpenSpeed)))))
""" % (PLAYER, PLAYER)

BREAKABLE = """
(event EventBeginPlay
  (Variables|Default|SetHealth (Variables|Default|GetMaxHealth)))
(event Game|Damage|EventAnyDamage (Damage)
  (Variables|Default|SetHealth (- (Variables|Default|GetHealth) Damage))
  (if (<= (Variables|Default|GetHealth) 0.0)
    (Audio|PlaySoundatLocation :Sound (Variables|Default|GetBreakSound) :Location (Transformation|GetActorLocation))
    (Actor|DestroyActor)))
"""

DAMAGE_ZONE = """
(event Collision|EventActorBeginOverlap (OtherActor)
  (Game|Damage|ApplyDamage :DamagedActor OtherActor :BaseDamage (Variables|Default|GetDamage) :DamageCauser self))
"""

ENEMY = """
(event EventBeginPlay
  (Variables|Default|SetHealth (Variables|Default|GetMaxHealth)))
(event EventTick (DeltaSeconds)
  (bind pawn %s)
  (bind dist (Transformation|GetDistanceTo :self self :OtherActor pawn))
  (if (< dist (Variables|Default|GetAttackRange))
    (bind now (Utilities|Time|GetGameTimeinSeconds))
    (if (> (- now (Variables|Default|GetLastAttack)) (Variables|Default|GetAttackCooldown))
      (Variables|Default|SetLastAttack now)
      (Game|Damage|ApplyDamage :DamagedActor pawn :BaseDamage (Variables|Default|GetAttackDamage) :DamageCauser self))
    (elif (< dist (Variables|Default|GetAggroRange))
      (AI|Navigation|SimpleMovetoActor :Controller (Pawn|GetController) :Goal pawn))))
(event Game|Damage|EventAnyDamage (Damage)
  (Variables|Default|SetHealth (- (Variables|Default|GetHealth) Damage))
  (if (<= (Variables|Default|GetHealth) 0.0)
    (Audio|PlaySoundatLocation :Sound (Variables|Default|GetDeathSound) :Location (Transformation|GetActorLocation))
    (Actor|DestroyActor)))
""" % PLAYER

# ad: (ebeveyn, bileşenler [(ad, sınıf, özellikler)], değişkenler [(ad, tür, varsayılan)], DSL, açıklama)
TEMPLATES = {
    "BP_AF_Pickup": (
        unreal.Actor,
        [("Trigger", unreal.SphereComponent, {"sphere_radius": 80.0}), ("Mesh", unreal.StaticMeshComponent, {"collision": "NoCollision"})],
        [("SpinSpeed", "float", 90.0), ("Amount", "int", 1), ("PickupMessage", "string", "Eşya alındı"), ("PickupSound", "sound", None), ("ItemData", "data:BP_AF_ItemData", None)],
        PICKUP,
        "toplanabilir eşya: döner, oyuncu değince ses çalar ve kaybolur",
    ),
    "BP_AF_Door": (
        unreal.Actor,
        [("Trigger", unreal.BoxComponent, {"box_extent": unreal.Vector(150.0, 150.0, 120.0)}), ("Door", unreal.StaticMeshComponent, {})],
        [("OpenAngle", "float", 90.0), ("OpenSpeed", "float", 3.0), ("IsOpen", "bool", False)],
        DOOR,
        "otomatik kapı: oyuncu yaklaşınca açılır, uzaklaşınca kapanır",
    ),
    "BP_AF_Breakable": (
        unreal.Actor,
        [("Mesh", unreal.StaticMeshComponent, {})],
        [("MaxHealth", "float", 30.0), ("Health", "float", 30.0), ("BreakSound", "sound", None)],
        BREAKABLE,
        "kırılabilir obje: hasar alır, canı bitince ses çalar ve yok olur",
    ),
    "BP_AF_DamageZone": (
        unreal.Actor,
        [("Zone", unreal.BoxComponent, {"box_extent": unreal.Vector(200.0, 200.0, 100.0)})],
        [("Damage", "float", 10.0)],
        DAMAGE_ZONE,
        "hasar alanı: içine giren aktöre hasar verir (tuzak, lav, diken)",
    ),
    "BP_AF_EnemyBase": (
        unreal.Character,
        [],
        [
            ("MaxHealth", "float", 50.0),
            ("Health", "float", 50.0),
            ("AttackDamage", "float", 8.0),
            ("AttackRange", "float", 150.0),
            ("AttackCooldown", "float", 1.2),
            ("AggroRange", "float", 1500.0),
            ("LastAttack", "float", -100.0),
            ("DeathSound", "sound", None),
            ("EnemyData", "data:BP_AF_EnemyData", None),
        ],
        ENEMY,
        "düşman: oyuncuyu görünce kovalar (NavMesh gerekir), menzilde hasar verir, ölünce yok olur",
    ),
}


def pin_type(t):
    if t == "sound":
        return bel.get_object_reference_type(unreal.SoundBase.static_class())
    if t.startswith("data:"):
        cls = None
        if DATA:
            bp = unreal.load_asset("%s/Classes/%s" % (DATA, t[5:]))
            cls = bel.generated_class(bp) if bp else None
        return bel.get_object_reference_type(cls or unreal.PrimaryDataAsset.static_class())
    return bel.get_basic_type_by_name({"float": "real"}.get(t, t))


def build(name, spec):
    parent, comps, variables, dsl, desc = spec
    path = "%s/%s" % (ROOT, name)
    if eal.does_asset_exist(path):
        if not GP.get("rebuild"):  # noqa: F821
            result["blueprints"].append({"name": name, "path": path, "status": "exists"})
            return
        eal.delete_asset(path)
    bp = BlueprintTools.create(ROOT, name, parent.static_class())
    for cname, ccls, props in comps:
        comp = ActorTools.add_component(bp, ccls.static_class(), cname)
        for k, v in props.items():
            try:
                if k == "collision":
                    comp.set_collision_profile_name(v)
                else:
                    comp.set_editor_property(k, v)
            except Exception as e:  # noqa: BLE001
                result["errors"].append("%s.%s.%s: %s" % (name, cname, k, e))
    for vname, vtype, _ in variables:
        if not bel.add_member_variable(bp, vname, pin_type(vtype)):
            result["errors"].append("%s.%s değişkeni eklenemedi" % (name, vname))
            continue
        bel.set_blueprint_variable_instance_editable(bp, vname, True)
    bel.compile_blueprint(bp)
    graph = BlueprintTools.get_graph(bp, "EventGraph")
    BlueprintTools.write_graph_dsl(graph, dsl)
    cdo = BlueprintTools.get_default_object(bp)
    for vname, _, default in variables:
        if default is None:
            continue
        try:
            cdo.set_editor_property(vname, default)
        except Exception as e:  # noqa: BLE001
            result["errors"].append("%s.%s varsayılanı: %s" % (name, vname, e))
    bel.compile_blueprint(bp)
    status = str(bp.get_editor_property("status"))
    eal.save_loaded_asset(bp, False)
    result["blueprints"].append({"name": name, "path": path, "status": "created", "compile": status, "desc": desc})


only = set(GP.get("only") or [])  # noqa: F821
for name, spec in TEMPLATES.items():
    if only and name not in only:
        continue
    try:
        build(name, spec)
    except Exception as e:  # noqa: BLE001
        result["errors"].append("%s: %s" % (name, e))

print("FORGE_RESULT " + json.dumps(result))
