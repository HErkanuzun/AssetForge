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

# Düşman durum makinesi: 0 devriye, 1 kovalama, 2 saldırı, 3 arama, 4 ölü. "Think" saniyede birkaç kez çalışır (ThinkInterval).
# Görme: menzil (AggroRange) + görüş konisi (SightAngle, yarım açı) + görüş hattı; HearingRange içindeyse açı fark etmez.
# Oyuncu görülmezse LoseSightTime boyunca son görüldüğü yere gider, sonra SearchTime boyunca çevrede arar, eve döner.
# Başlangıç: can dolar, devriye hızı. EnemyData bağlıysa (veri sınıfı kuruluysa) önce Data Asset'teki can / hasar / hız ve
# davranışa göre ayarlar uygulanır (menzilli uzaktan saldırır, boss her yönü görür, sürü daha iyi duyar, pasif saldırmaz).
ENEMY_START = """
      (Variables|Default|SetHealth (Variables|Default|GetMaxHealth))
      (Class|CharacterMovementComponent|SetMaxWalkSpeed :self (Variables|Character|GetCharacterMovement) :MaxWalkSpeed (Variables|Default|GetPatrolSpeed))"""

ENEMY_DATA_BEGIN = """
(event EventBeginPlay
  (Variables|Default|SetHome (Transformation|GetActorLocation))
  (Variables|Default|SetState 0)
  (Utilities|Time|SetTimerbyFunctionName :Object self :FunctionName "Think" :Time (Variables|Default|GetThinkInterval) :bLooping true)
  (bind d (Variables|Default|GetEnemyData))
  (Utilities|IsValid d
    (:"Is Valid"
      (bind hp (Class|BPAFEnemyData|GetHealth :self d))
      (bind dmg (Class|BPAFEnemyData|GetDamage :self d))
      (bind spd (Class|BPAFEnemyData|GetSpeed :self d))
      (if (> hp 0.0)
        (Variables|Default|SetMaxHealth hp))
      (if (>= dmg 0.0)
        (Variables|Default|SetAttackDamage dmg))
      (if (> spd 0.0)
        (Variables|Default|SetChaseSpeed spd)
        (Variables|Default|SetPatrolSpeed (* spd 0.45)))
      ; DSL'de Name switch yok ve switch akışı keser: if / elif zinciri
      (bind b (Class|BPAFEnemyData|GetBehavior :self d))
      (if (== b "ranged")
        (Variables|Default|SetAttackRange 900.0)
        (elif (== b "caster")
          (Variables|Default|SetAttackRange 1100.0)
          (Variables|Default|SetAttackCooldown 2.0)
          (elif (== b "boss")
            (Variables|Default|SetSightAngle 180.0)
            (Variables|Default|SetLoseSightTime 15.0)
            (elif (== b "swarm")
              (Variables|Default|SetHearingRange 700.0)
              (Variables|Default|SetLoseSightTime 8.0)
              (elif (== b "passive")
                (Variables|Default|SetAggroRange 0.0)
                (Variables|Default|SetHearingRange 0.0))))))""" + ENEMY_START + """)
    (:"Is Not Valid" """ + ENEMY_START + """)))
"""

ENEMY_PLAIN_BEGIN = """
(event EventBeginPlay
  (Variables|Default|SetHome (Transformation|GetActorLocation))
  (Variables|Default|SetState 0)
  (Utilities|Time|SetTimerbyFunctionName :Object self :FunctionName "Think" :Time (Variables|Default|GetThinkInterval) :bLooping true)""" + ENEMY_START + """)
"""

ENEMY = """
(event Custom|Think
  (bind pawn {PLAYER})
  (bind ctrl (Pawn|GetController))
  (Utilities|IsValid pawn
    (:"Is Valid"
      (Utilities|IsValid ctrl
        (:"Is Valid"
          (bind now (Utilities|Time|GetGameTimeinSeconds))
          (bind me (Transformation|GetActorLocation))
          (bind there (Transformation|GetActorLocation :self pawn))
          (bind dist (Math|Vector|Distance(Vector) me there))
          (bind facing (Math|Vector|DotProduct (Transformation|GetActorForwardVector) (Math|Vector|GetUnitDirection(Vector) :From me :To there)))
          (bind inCone (and (< dist (Variables|Default|GetAggroRange)) (> facing (Math|Trig|Cos(Degrees) (Variables|Default|GetSightAngle)))))
          (bind sees (and (or (< dist (Variables|Default|GetHearingRange)) inCone) (Controller|LineOfSightTo :self ctrl :Other pawn)))
          (bind move (Variables|Character|GetCharacterMovement))
          (if sees
            (Variables|Default|SetLastSeen now)
            (Variables|Default|SetLastSeenLocation there))
          (switch int (Variables|Default|GetState)
            (:0
              (if sees
                (Variables|Default|SetState 1)
                (Class|CharacterMovementComponent|SetMaxWalkSpeed :self move :MaxWalkSpeed (Variables|Default|GetChaseSpeed))
                (Audio|PlaySoundatLocation :Sound (Variables|Default|GetAlertSound) :Location me)
                (elif (> now (Variables|Default|GetNextPatrol))
                  (Variables|Default|SetNextPatrol (+ now (Math|Random|RandomFloatinRange :Min 2.5 :Max 6.0)))
                  (bind (point ok) (AI|Navigation|GetRandomReachablePointinRadius :Origin (Variables|Default|GetHome) :Radius (Variables|Default|GetPatrolRadius)))
                  (if ok
                    (AI|Navigation|SimpleMovetoLocation :Controller ctrl :Goal point)))))
            (:1
              (if (< (- now (Variables|Default|GetLastSeen)) (Variables|Default|GetLoseSightTime))
                (if (and sees (<= dist (Variables|Default|GetAttackRange)))
                  (Variables|Default|SetState 2)
                  (AI|Navigation|StopMovement :self ctrl)
                  (elif sees
                    (AI|Navigation|SimpleMovetoActor :Controller ctrl :Goal pawn)
                    (else
                      (AI|Navigation|SimpleMovetoLocation :Controller ctrl :Goal (Variables|Default|GetLastSeenLocation)))))
                (else
                  (Variables|Default|SetState 3)
                  (Variables|Default|SetNextPatrol now))))
            (:2
              (if (or (not sees) (> dist (* (Variables|Default|GetAttackRange) 1.25)))
                (Variables|Default|SetState 1)
                (else
                  (Transformation|SetActorRotation :NewRotation (Math|Rotator|MakeRotator :Yaw (.yaw (Math|Rotator|FindLookatRotation :Start me :Target there))))
                  (if (> (- now (Variables|Default|GetLastAttack)) (Variables|Default|GetAttackCooldown))
                    (Variables|Default|SetLastAttack now)
                    (Animation|PlayAnimMontage :AnimMontage (Variables|Default|GetAttackMontage))
                    (Audio|PlaySoundatLocation :Sound (Variables|Default|GetAttackSound) :Location me)
                    (Game|Damage|ApplyDamage :DamagedActor pawn :BaseDamage (Variables|Default|GetAttackDamage) :DamageCauser self)))))
            (:3
              (if sees
                (Variables|Default|SetState 1)
                (Class|CharacterMovementComponent|SetMaxWalkSpeed :self move :MaxWalkSpeed (Variables|Default|GetChaseSpeed))
                (elif (> (- now (Variables|Default|GetLastSeen)) (+ (Variables|Default|GetLoseSightTime) (Variables|Default|GetSearchTime)))
                  (Variables|Default|SetState 0)
                  (Class|CharacterMovementComponent|SetMaxWalkSpeed :self move :MaxWalkSpeed (Variables|Default|GetPatrolSpeed))
                  (Variables|Default|SetNextPatrol (+ now 4.0))
                  (AI|Navigation|SimpleMovetoLocation :Controller ctrl :Goal (Variables|Default|GetHome))
                  (elif (> now (Variables|Default|GetNextPatrol))
                    (Variables|Default|SetNextPatrol (+ now 2.0))
                    (bind (spot ok2) (AI|Navigation|GetRandomReachablePointinRadius :Origin (Variables|Default|GetLastSeenLocation) :Radius 500.0))
                    (if ok2
                      (AI|Navigation|SimpleMovetoLocation :Controller ctrl :Goal spot))))))))
        (:"Is Not Valid")))
    (:"Is Not Valid")))
(event Game|Damage|EventAnyDamage (Damage)
  (if (!= (Variables|Default|GetState) 4)
    (Variables|Default|SetHealth (- (Variables|Default|GetHealth) Damage))
    (if (<= (Variables|Default|GetHealth) 0.0)
      (Variables|Default|SetState 4)
      (Utilities|Time|ClearTimerbyFunctionName :Object self :FunctionName "Think")
      (Components|Movement|StopMovementImmediately :self (Variables|Character|GetCharacterMovement))
      (Audio|PlaySoundatLocation :Sound (Variables|Default|GetDeathSound) :Location (Transformation|GetActorLocation))
      (bind len (Animation|PlayAnimMontage :AnimMontage (Variables|Default|GetDeathMontage)))
      (Actor|SetLifeSpan :InLifespan (select (> len 0.0) (+ len 0.3) 0.1))
      (elif (and (> (Variables|Default|GetAttackDamage) 0.0) (or (== (Variables|Default|GetState) 0) (== (Variables|Default|GetState) 3)))
        (Variables|Default|SetState 1)
        (Variables|Default|SetLastSeen (Utilities|Time|GetGameTimeinSeconds))
        (Variables|Default|SetLastSeenLocation (Transformation|GetActorLocation :self {PLAYER}))
        (Class|CharacterMovementComponent|SetMaxWalkSpeed :self (Variables|Character|GetCharacterMovement) :MaxWalkSpeed (Variables|Default|GetChaseSpeed))))))
""".replace("{PLAYER}", PLAYER)

_HAS_ENEMY_DATA = bool(DATA) and eal.does_asset_exist("%s/Classes/BP_AF_EnemyData" % DATA)
ENEMY = (ENEMY_DATA_BEGIN if _HAS_ENEMY_DATA else ENEMY_PLAIN_BEGIN) + ENEMY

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
            ("Health", "float", 50.0, False),
            ("AttackDamage", "float", 8.0),
            ("AttackRange", "float", 150.0),
            ("AttackCooldown", "float", 1.2),
            ("AggroRange", "float", 1500.0),
            ("SightAngle", "float", 60.0),
            ("HearingRange", "float", 350.0),
            ("PatrolRadius", "float", 800.0),
            ("PatrolSpeed", "float", 180.0),
            ("ChaseSpeed", "float", 450.0),
            ("LoseSightTime", "float", 4.0),
            ("SearchTime", "float", 6.0),
            ("ThinkInterval", "float", 0.2),
            ("State", "int", 0, False),
            ("LastAttack", "float", -100.0, False),
            ("LastSeen", "float", -100.0, False),
            ("NextPatrol", "float", 0.0, False),
            ("Home", "vector", None, False),
            ("LastSeenLocation", "vector", None, False),
            ("AlertSound", "sound", None),
            ("AttackSound", "sound", None),
            ("DeathSound", "sound", None),
            ("AttackMontage", "montage", None),
            ("DeathMontage", "montage", None),
            ("EnemyData", "data:BP_AF_EnemyData", None),
        ],
        ENEMY,
        "düşman: devriye gezer, görüş konisinde oyuncuyu görünce kovalar, menzilde saldırır, kaybedince arar, ölünce ses / animasyonla yok olur (NavMesh gerekir)",
        {
            "cdo": {"auto_possess_ai": "PLACED_IN_WORLD_OR_SPAWNED", "use_controller_rotation_yaw": False},
            "movement": {"orient_rotation_to_movement": True, "rotation_rate": (0.0, 540.0, 0.0), "max_walk_speed": 180.0},
        },
    ),
}


def pin_type(t):
    if t == "sound":
        return bel.get_object_reference_type(unreal.SoundBase.static_class())
    if t == "montage":
        return bel.get_object_reference_type(unreal.AnimMontage.static_class())
    if t == "vector":
        return bel.get_struct_type(unreal.Vector.static_struct())
    if t.startswith("data:"):
        cls = None
        if DATA:
            bp = unreal.load_asset("%s/Classes/%s" % (DATA, t[5:]))
            cls = bel.generated_class(bp) if bp else None
        return bel.get_object_reference_type(cls or unreal.PrimaryDataAsset.static_class())
    return bel.get_basic_type_by_name({"float": "real"}.get(t, t))


def build(name, spec):
    parent, comps, variables, dsl, desc = spec[:5]
    extra = spec[5] if len(spec) > 5 else {}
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
    for v in variables:
        vname, vtype = v[0], v[1]
        if not bel.add_member_variable(bp, vname, pin_type(vtype)):
            result["errors"].append("%s.%s değişkeni eklenemedi" % (name, vname))
            continue
        # 4. alan False: iç durum değişkeni (ayrıntılar panelinde düzenlenmez)
        bel.set_blueprint_variable_instance_editable(bp, vname, v[3] if len(v) > 3 else True)
    bel.compile_blueprint(bp)
    graph = BlueprintTools.get_graph(bp, "EventGraph")
    BlueprintTools.write_graph_dsl(graph, dsl)
    cdo = BlueprintTools.get_default_object(bp)
    for k, v in extra.get("cdo", {}).items():
        try:
            if k == "auto_possess_ai":
                v = getattr(unreal.AutoPossessAI, v)
            cdo.set_editor_property(k, v)
        except Exception as e:  # noqa: BLE001
            result["errors"].append("%s.%s: %s" % (name, k, e))
    if extra.get("movement"):
        move = cdo.get_editor_property("character_movement")
        for k, v in extra["movement"].items():
            try:
                if k == "rotation_rate":
                    v = unreal.Rotator(roll=v[0], pitch=v[2], yaw=v[1])
                move.set_editor_property(k, v)
            except Exception as e:  # noqa: BLE001
                result["errors"].append("%s.CharacterMovement.%s: %s" % (name, k, e))
    for v in variables:
        vname, default = v[0], v[2]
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
