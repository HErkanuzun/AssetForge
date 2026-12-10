// SPDX-License-Identifier: AGPL-3.0-only
// AssetForge editor helper: Landscape creation and update from files AssetForge writes (16-bit heightmap PNG,
// 8-bit weightmap PNGs). Editor-only; Python calls these through unreal.AFLandscapeLibrary.
#pragma once

#include "CoreMinimal.h"
#include "Kismet/BlueprintFunctionLibrary.h"
#include "AFLandscapeLibrary.generated.h"

class ALandscape;
class ALandscapeProxy;
class UMaterialInterface;

UCLASS()
class ASSETFORGEEDITOR_API UAFLandscapeLibrary : public UBlueprintFunctionLibrary
{
	GENERATED_BODY()

public:
	/** Helper version: AssetForge checks it before calling the functions below. */
	UFUNCTION(BlueprintPure, Category = "AssetForge")
	static int32 GetHelperVersion();

	/**
	 * Creates a Landscape in the editor world from a 16-bit heightmap file (PNG or RAW) and optional 8-bit weightmaps.
	 * Center is the landscape's center in centimeters; Scale is the actor scale (X/Y = cm per quad, Z = height scale).
	 * LayerNames[i] is painted from WeightmapFiles[i] (empty = layer without data); layer info assets go to LayerInfoFolder.
	 * In World Partition levels the landscape is split into streaming proxies of GridSize components (0 = editor default).
	 * Returns the landscape, or null with OutError set. Undoable with Ctrl+Z; the level is not saved.
	 */
	UFUNCTION(BlueprintCallable, Category = "AssetForge|Landscape")
	static ALandscape* CreateLandscapeFromFiles(const FString& HeightmapFile, FVector Center, FVector Scale, UMaterialInterface* Material, const TArray<FName>& LayerNames,
		const TArray<FString>& WeightmapFiles, const FString& LayerInfoFolder, const FString& Label, int32 GridSize, FString& OutError);

	/** Replaces the heights of an existing landscape from a 16-bit heightmap of the same resolution. Returns "" on success, else the error. */
	UFUNCTION(BlueprintCallable, Category = "AssetForge|Landscape")
	static FString UpdateLandscapeHeights(ALandscapeProxy* Landscape, const FString& HeightmapFile);

	/** Replaces one paint layer's weights from an 8-bit weightmap of the landscape's resolution (the layer must exist on the landscape). Returns "" on success, else the error. */
	UFUNCTION(BlueprintCallable, Category = "AssetForge|Landscape")
	static FString UpdateLandscapeLayer(ALandscapeProxy* Landscape, FName LayerName, const FString& WeightmapFile);

	/** Deletes the landscape with all its proxies (World Partition streaming proxies included). Returns the number of actors deleted. */
	UFUNCTION(BlueprintCallable, Category = "AssetForge|Landscape")
	static int32 DeleteLandscape(ALandscapeProxy* Landscape);

	/** Landscape vertex resolution (X, Y); (0, 0) when unknown. */
	UFUNCTION(BlueprintPure, Category = "AssetForge|Landscape")
	static FIntPoint GetLandscapeResolution(ALandscapeProxy* Landscape);
};
