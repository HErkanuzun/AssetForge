# SPDX-License-Identifier: AGPL-3.0-only
# AssetForge — oynanış Blueprint şablonları: toplanabilir eşya, otomatik kapı, kırılabilir obje, hasar alanı, düşman.
# Unreal 5.8'de Editor Toolset'in Python Blueprint DSL'iyle, 5.9+'da motorun BlueprintToolsets / BlueprintDslToolset araç
# setleriyle (yeni Blueprint dili) kurulur (bileşenler, değişkenler, olay grafikleri) ve derlenir.
# Var olan Blueprint'e dokunulmaz (sizin düzenlemeleriniz korunur); GP["rebuild"] ile yeniden kurulur.
# AssetForge bu dosyanın başına GP değişkenini ekler:
#   GP = {"root": "/Game/AssetForge/Gameplay", "data_root": "/Game/AssetForge/Data", "only": [], "rebuild": false}

import importlib
import json

import unreal

# importlib: Unreal 5.9+ MCP'si en üst düzey dışındaki import satırlarını kabul etmez
try:
    ActorTools = importlib.import_module("editor_toolset.toolsets.actor").ActorTools
    BlueprintTools = importlib.import_module("editor_toolset.toolsets.blueprint").BlueprintTools

    V59 = False
except ImportError:  # Unreal 5.9+: Python araçları C++ araç setlerine taşındı, Blueprint dili değişti
    ActorTools = BlueprintTools = None
    V59 = True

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


# ---------------------------------------------------------------------------
# Unreal 5.9+ Blueprint dili: düğümler sınıf.üye başvurusuyla (`Actor.K2_DestroyActor`), değişkenler `self.Ad`,
# olaylar `self.ReceiveTick` gibi; davranış 5.8 metinleriyle aynı.

PICKUP59 = """
(event `self.ReceiveTick` (params (DeltaSeconds))
  (`self.K2_AddActorLocalRotation` :`DeltaRotation` (`KismetMathLibrary.MakeRotator` :`Yaw` (* (`self.SpinSpeed`) DeltaSeconds))))
(event `self.ReceiveActorBeginOverlap` (params (OtherActor))
  (if (== OtherActor {PLAYER})
    (`GameplayStatics.PlaySoundAtLocation` :`Sound` (`self.PickupSound`) :`Location` (`self.K2_GetActorLocation`))
    (`KismetSystemLibrary.PrintString` :`InString` (`self.PickupMessage`) :`Duration` 2.0)
    (`self.K2_DestroyActor`)))
"""

DOOR59 = """
(event `self.ReceiveActorBeginOverlap` (params (OtherActor))
  (if (== OtherActor {PLAYER})
    (set `self.IsOpen` true)))
(event `self.ReceiveActorEndOverlap` (params (OtherActor))
  (if (== OtherActor {PLAYER})
    (set `self.IsOpen` false)))
(event `self.ReceiveTick` (params (DeltaSeconds))
  (bind cur (.yaw (`SceneComponent.RelativeRotation` (`self.Door`))))
  (bind target (select `bool` (`self.IsOpen`) :`true` (`self.OpenAngle`) :`false` 0.0))
  (`SceneComponent.K2_SetRelativeRotation` :`self` (`self.Door`) :`NewRotation`
    (`KismetMathLibrary.MakeRotator` :`Yaw` (`KismetMathLibrary.FInterpTo` :`Current` cur :`Target` target :`DeltaTime` DeltaSeconds :`InterpSpeed` (`self.OpenSpeed`)))))
"""

BREAKABLE59 = """
(event `self.ReceiveBeginPlay`
  (set `self.Health` (`self.MaxHealth`)))
(event `self.ReceiveAnyDamage` (params (Damage))
  (set `self.Health` (- (`self.Health`) Damage))
  (if (<= (`self.Health`) 0.0)
    (`GameplayStatics.PlaySoundAtLocation` :`Sound` (`self.BreakSound`) :`Location` (`self.K2_GetActorLocation`))
    (`self.K2_DestroyActor`)))
"""

DAMAGE_ZONE59 = """
(event `self.ReceiveActorBeginOverlap` (params (OtherActor))
  (`GameplayStatics.ApplyDamage` :`DamagedActor` OtherActor :`BaseDamage` (`self.Damage`) :`DamageCauser` self))
"""

PLAYER59 = "(`GameplayStatics.GetPlayerPawn` :`PlayerIndex` 0)"

ENEMY59_START = """
      (set `self.Health` (`self.MaxHealth`))
      (set `CharacterMovementComponent.MaxWalkSpeed` (`self.CharacterMovement`) (`self.PatrolSpeed`))"""

ENEMY59_HEAD = """
(event `self.ReceiveBeginPlay`
  (set `self.Home` (`self.K2_GetActorLocation`))
  (set `self.State` 0)
  (`KismetSystemLibrary.K2_SetTimer` :`Object` self :`FunctionName` "Think" :`Time` (`self.ThinkInterval`) :`bLooping` true)"""

ENEMY59_DATA_BEGIN = ENEMY59_HEAD + """
  (bind d (`self.EnemyData`))
  (if (`KismetSystemLibrary.IsValid` d)
      (bind hp (`{DATA}.Health` d))
      (bind dmg (`{DATA}.Damage` d))
      (bind spd (`{DATA}.Speed` d))
      (if (> hp 0.0)
        (set `self.MaxHealth` hp))
      (if (>= dmg 0.0)
        (set `self.AttackDamage` dmg))
      (if (> spd 0.0)
        (set `self.ChaseSpeed` spd)
        (set `self.PatrolSpeed` (* spd 0.45)))
      (bind b (`{DATA}.Behavior` d))
      (if (== b "ranged")
        (set `self.AttackRange` 900.0)
        (elif (== b "caster")
          (set `self.AttackRange` 1100.0)
          (set `self.AttackCooldown` 2.0)
          (elif (== b "boss")
            (set `self.SightAngle` 180.0)
            (set `self.LoseSightTime` 15.0)
            (elif (== b "swarm")
              (set `self.HearingRange` 700.0)
              (set `self.LoseSightTime` 8.0)
              (elif (== b "passive")
                (set `self.AggroRange` 0.0)
                (set `self.HearingRange` 0.0))))))""" + ENEMY59_START + """
    (else""" + ENEMY59_START + """)))
"""

ENEMY59_PLAIN_BEGIN = ENEMY59_HEAD + ENEMY59_START + """)
"""

ENEMY59 = """
(event `Think`
  (bind pawn {PLAYER})
  (bind ctrl (`self.GetController`))
  (if (and (`KismetSystemLibrary.IsValid` pawn) (`KismetSystemLibrary.IsValid` ctrl))
    (bind now (`KismetSystemLibrary.GetGameTimeInSeconds`))
    (bind me (`self.K2_GetActorLocation`))
    (bind there (`Actor.K2_GetActorLocation` :`self` pawn))
    (bind dist (`KismetMathLibrary.Vector_Distance` me there))
    (bind facing (`KismetMathLibrary.Dot_VectorVector` (`self.GetActorForwardVector`) (`KismetMathLibrary.GetDirectionUnitVector` :`From` me :`To` there)))
    (bind inCone (and (< dist (`self.AggroRange`)) (> facing (`KismetMathLibrary.DegCos` (`self.SightAngle`)))))
    (bind sees (and (or (< dist (`self.HearingRange`)) inCone) (`Controller.LineOfSightTo` :`self` ctrl :`Other` pawn)))
    (bind move (`self.CharacterMovement`))
    (if sees
      (set `self.LastSeen` now)
      (set `self.LastSeenLocation` there))
    (switch int (`self.State`)
      (:`0`
        (if sees
          (set `self.State` 1)
          (set `CharacterMovementComponent.MaxWalkSpeed` move (`self.ChaseSpeed`))
          (`GameplayStatics.PlaySoundAtLocation` :`Sound` (`self.AlertSound`) :`Location` me)
          (elif (> now (`self.NextPatrol`))
            (set `self.NextPatrol` (+ now (`KismetMathLibrary.RandomFloatInRange` :`Min` 2.5 :`Max` 6.0)))
            (bind (point ok) (`NavigationSystemV1.K2_GetRandomReachablePointInRadius` :`Origin` (`self.Home`) :`Radius` (`self.PatrolRadius`)))
            (if ok
              (`AIBlueprintHelperLibrary.SimpleMoveToLocation` :`Controller` ctrl :`Goal` point)))))
      (:`1`
        (if (< (- now (`self.LastSeen`)) (`self.LoseSightTime`))
          (if (and sees (<= dist (`self.AttackRange`)))
            (set `self.State` 2)
            (`Controller.StopMovement` :`self` ctrl)
            (elif sees
              (`AIBlueprintHelperLibrary.SimpleMoveToActor` :`Controller` ctrl :`Goal` pawn)
              (else
                (`AIBlueprintHelperLibrary.SimpleMoveToLocation` :`Controller` ctrl :`Goal` (`self.LastSeenLocation`)))))
          (else
            (set `self.State` 3)
            (set `self.NextPatrol` now))))
      (:`2`
        (if (or (not sees) (> dist (* (`self.AttackRange`) 1.25)))
          (set `self.State` 1)
          (else
            (`self.K2_SetActorRotation` :`NewRotation` (`KismetMathLibrary.MakeRotator` :`Yaw` (.yaw (`KismetMathLibrary.FindLookAtRotation` :`Start` me :`Target` there))))
            (if (> (- now (`self.LastAttack`)) (`self.AttackCooldown`))
              (set `self.LastAttack` now)
              (`self.PlayAnimMontage` :`AnimMontage` (`self.AttackMontage`))
              (`GameplayStatics.PlaySoundAtLocation` :`Sound` (`self.AttackSound`) :`Location` me)
              (`GameplayStatics.ApplyDamage` :`DamagedActor` pawn :`BaseDamage` (`self.AttackDamage`) :`DamageCauser` self)))))
      (:`3`
        (if sees
          (set `self.State` 1)
          (set `CharacterMovementComponent.MaxWalkSpeed` move (`self.ChaseSpeed`))
          (elif (> (- now (`self.LastSeen`)) (+ (`self.LoseSightTime`) (`self.SearchTime`)))
            (set `self.State` 0)
            (set `CharacterMovementComponent.MaxWalkSpeed` move (`self.PatrolSpeed`))
            (set `self.NextPatrol` (+ now 4.0))
            (`AIBlueprintHelperLibrary.SimpleMoveToLocation` :`Controller` ctrl :`Goal` (`self.Home`))
            (elif (> now (`self.NextPatrol`))
              (set `self.NextPatrol` (+ now 2.0))
              (bind (spot ok2) (`NavigationSystemV1.K2_GetRandomReachablePointInRadius` :`Origin` (`self.LastSeenLocation`) :`Radius` 500.0))
              (if ok2
                (`AIBlueprintHelperLibrary.SimpleMoveToLocation` :`Controller` ctrl :`Goal` spot)))))))))
(event `self.ReceiveAnyDamage` (params (Damage))
  (if (!= (`self.State`) 4)
    (set `self.Health` (- (`self.Health`) Damage))
    (if (<= (`self.Health`) 0.0)
      (set `self.State` 4)
      (`KismetSystemLibrary.K2_ClearTimer` :`Object` self :`FunctionName` "Think")
      (`MovementComponent.StopMovementImmediately` :`self` (`self.CharacterMovement`))
      (`GameplayStatics.PlaySoundAtLocation` :`Sound` (`self.DeathSound`) :`Location` (`self.K2_GetActorLocation`))
      (bind len (`self.PlayAnimMontage` :`AnimMontage` (`self.DeathMontage`)))
      (`self.SetLifeSpan` :`InLifespan` (select `bool` (> len 0.0) :`true` (+ len 0.3) :`false` 0.1))
      (elif (and (> (`self.AttackDamage`) 0.0) (or (== (`self.State`) 0) (== (`self.State`) 3)))
        (set `self.State` 1)
        (set `self.LastSeen` (`KismetSystemLibrary.GetGameTimeInSeconds`))
        (set `self.LastSeenLocation` (`Actor.K2_GetActorLocation` :`self` {PLAYER}))
        (set `CharacterMovementComponent.MaxWalkSpeed` (`self.CharacterMovement`) (`self.ChaseSpeed`))))))
""".replace("{PLAYER}", PLAYER59)

ENEMY59_BEGIN = ENEMY59_DATA_BEGIN.replace("{DATA}", "%s/Classes/BP_AF_EnemyData" % DATA) if _HAS_ENEMY_DATA else ENEMY59_PLAIN_BEGIN

DSL59 = {
    "BP_AF_Pickup": PICKUP59.replace("{PLAYER}", PLAYER59),
    "BP_AF_Door": DOOR59.replace("{PLAYER}", PLAYER59),
    "BP_AF_Breakable": BREAKABLE59,
    "BP_AF_DamageZone": DAMAGE_ZONE59,
    "BP_AF_EnemyBase": ENEMY59_BEGIN + ENEMY59,
}

if V59:
    _BT59 = unreal.get_default_object(unreal.BlueprintToolset)
    _DSL59 = unreal.get_default_object(unreal.BlueprintDslToolset)


def bp_create(folder, name, parent):
    if V59:
        return _BT59.call_method("Create", (folder, name, parent.static_class()))
    return BlueprintTools.create(folder, name, parent.static_class())


def bp_add_component(bp, cls, name):
    if not V59:
        return ActorTools.add_component(bp, cls.static_class(), name)
    sds = unreal.get_engine_subsystem(unreal.SubobjectDataSubsystem)
    root = sds.k2_gather_subobject_data_for_blueprint(bp)[0]
    handle, fail = sds.add_new_subobject(unreal.AddNewSubobjectParams(parent_handle=root, new_class=cls.static_class(), blueprint_context=bp))
    if not fail.is_empty():
        raise RuntimeError("%s eklenemedi: %s" % (name, fail))
    sds.rename_subobject(handle, unreal.Text(name))
    return unreal.SubobjectDataBlueprintFunctionLibrary.get_associated_object(unreal.SubobjectDataBlueprintFunctionLibrary.get_data(handle))


def bp_write(bp, name, dsl):
    if V59:
        # hata olursa (bilinmeyen düğüm, bağlanamayan uç) istisna fırlatır ve Blueprint'e dokunmaz
        _DSL59.call_method("Write", (bp.get_path_name(), DSL59[name], ""))
        return
    BlueprintTools.write_graph_dsl(BlueprintTools.get_graph(bp, "EventGraph"), dsl)


def bp_cdo(bp):
    if V59:
        return _BT59.call_method("GetDefaultObject", (bp,))
    return BlueprintTools.get_default_object(bp)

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
    bp = bp_create(ROOT, name, parent)
    for cname, ccls, props in comps:
        comp = bp_add_component(bp, ccls, cname)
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
    bp_write(bp, name, dsl)
    cdo = bp_cdo(bp)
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
