// SPDX-License-Identifier: AGPL-3.0-only
#include "AFLandscapeLibrary.h"

#include "Editor.h"
#include "Engine/World.h"
#include "Landscape.h"
#include "LandscapeEdit.h"
#include "LandscapeEditLayer.h"
#include "LandscapeImportHelper.h"
#include "LandscapeInfo.h"
#include "LandscapeLayerInfoObject.h"
#include "LandscapeProxy.h"
#include "LandscapeSubsystem.h"
#include "LandscapeUtils.h"
#include "Materials/MaterialInterface.h"
#include "ScopedTransaction.h"
#include "UObject/Package.h"

#define LOCTEXT_NAMESPACE "AssetForgeEditor"

namespace
{
	bool ReadHeightmap(const FString& File, TArray<uint16>& OutData, FLandscapeImportResolution& OutRes, FString& OutError)
	{
		FLandscapeImportDescriptor Descriptor;
		FText Message;
		if (FLandscapeImportHelper::GetHeightmapImportDescriptor(File, /*bSingleFile=*/true, /*bFlipYAxis=*/false, Descriptor, Message) == ELandscapeImportResult::Error)
		{
			OutError = FString::Printf(TEXT("heightmap %s: %s"), *File, *Message.ToString());
			return false;
		}
		const int32 Index = 0;
		if (!Descriptor.ImportResolutions.IsValidIndex(Index))
		{
			OutError = FString::Printf(TEXT("heightmap %s: unknown resolution"), *File);
			return false;
		}
		OutRes = Descriptor.ImportResolutions[Index];
		if (FLandscapeImportHelper::GetHeightmapImportData(Descriptor, Index, OutData, Message) == ELandscapeImportResult::Error)
		{
			OutError = FString::Printf(TEXT("heightmap %s: %s"), *File, *Message.ToString());
			return false;
		}
		return true;
	}

	bool ReadWeightmap(const FString& File, FName Layer, TArray<uint8>& OutData, FLandscapeImportResolution& OutRes, FString& OutError)
	{
		FLandscapeImportDescriptor Descriptor;
		FText Message;
		if (FLandscapeImportHelper::GetWeightmapImportDescriptor(File, /*bSingleFile=*/true, /*bFlipYAxis=*/false, Layer, Descriptor, Message) == ELandscapeImportResult::Error)
		{
			OutError = FString::Printf(TEXT("layer %s (%s): %s"), *Layer.ToString(), *File, *Message.ToString());
			return false;
		}
		const int32 Index = 0;
		if (!Descriptor.ImportResolutions.IsValidIndex(Index))
		{
			OutError = FString::Printf(TEXT("layer %s: unknown resolution"), *Layer.ToString());
			return false;
		}
		OutRes = Descriptor.ImportResolutions[Index];
		if (FLandscapeImportHelper::GetWeightmapImportData(Descriptor, Index, Layer, OutData, Message) == ELandscapeImportResult::Error)
		{
			OutError = FString::Printf(TEXT("layer %s (%s): %s"), *Layer.ToString(), *File, *Message.ToString());
			return false;
		}
		return true;
	}

	/** Existing layer info asset in Folder named <Layer>_LayerInfo, or a new one. */
	ULandscapeLayerInfoObject* FindOrCreateLayerInfo(FName Layer, const FString& Folder)
	{
		const FString Name = Layer.ToString() + TEXT("_LayerInfo");
		const FString Path = Folder / Name + TEXT(".") + Name;
		if (ULandscapeLayerInfoObject* Existing = LoadObject<ULandscapeLayerInfoObject>(nullptr, *Path, nullptr, LOAD_NoWarn | LOAD_Quiet))
		{
			return Existing;
		}
		ULandscapeLayerInfoObject* Info = UE::Landscape::CreateTargetLayerInfo(Layer, Folder, Name);
		if (Info)
		{
			Info->MarkPackageDirty();
		}
		return Info;
	}

	/** Runs Fn with the landscape's first (base) edit layer as the editing layer, so writes land in a known layer. */
	void WithBaseEditLayer(ALandscapeProxy* Proxy, TFunctionRef<void()> Fn)
	{
		ALandscape* Landscape = Proxy ? Proxy->GetLandscapeActor() : nullptr;
		const ULandscapeEditLayerBase* Base = Landscape ? Landscape->GetEditLayerConst(0) : nullptr;
		if (Landscape && Base)
		{
			FScopedSetLandscapeEditingLayer Scope(Landscape, Base->GetGuid(), [Landscape] { Landscape->RequestLayersContentUpdate(ELandscapeLayerUpdateMode::Update_All); });
			Fn();
		}
		else
		{
			Fn();
		}
	}
}

int32 UAFLandscapeLibrary::GetHelperVersion()
{
	return 2;
}

ALandscape* UAFLandscapeLibrary::CreateLandscapeFromFiles(const FString& HeightmapFile, FVector Center, FVector Scale, UMaterialInterface* Material, const TArray<FName>& LayerNames,
	const TArray<FString>& WeightmapFiles, const FString& LayerInfoFolder, const FString& Label, int32 GridSize, FString& OutError)
{
	UWorld* World = GEditor ? GEditor->GetEditorWorldContext().World() : nullptr;
	if (!World)
	{
		OutError = TEXT("no editor world");
		return nullptr;
	}
	if (Scale.X <= 0 || Scale.Y <= 0 || Scale.Z <= 0)
	{
		OutError = TEXT("scale must be positive");
		return nullptr;
	}

	TArray<uint16> Heights;
	FLandscapeImportResolution Res;
	if (!ReadHeightmap(HeightmapFile, Heights, Res, OutError))
	{
		return nullptr;
	}

	int32 QuadsPerSection = 63;
	int32 SectionsPerComponent = 1;
	FIntPoint ComponentCount(8, 8);
	FLandscapeImportHelper::ChooseBestComponentSizeForImport(Res.Width, Res.Height, QuadsPerSection, SectionsPerComponent, ComponentCount);
	const int32 QuadsPerComponent = SectionsPerComponent * QuadsPerSection;
	const int32 SizeX = ComponentCount.X * QuadsPerComponent + 1;
	const int32 SizeY = ComponentCount.Y * QuadsPerComponent + 1;
	const FLandscapeImportResolution Target(SizeX, SizeY);

	TArray<uint16> FinalHeights;
	FLandscapeImportHelper::TransformHeightmapImportData(Heights, FinalHeights, Res, Target, ELandscapeImportTransformType::ExpandCentered);

	TArray<FLandscapeImportLayerInfo> Layers;
	const FString Folder = LayerInfoFolder.IsEmpty() ? TEXT("/Game/AssetForge/Landscape") : LayerInfoFolder;
	for (int32 i = 0; i < LayerNames.Num(); ++i)
	{
		FLandscapeImportLayerInfo Layer(LayerNames[i]);
		Layer.LayerInfo = FindOrCreateLayerInfo(LayerNames[i], Folder);
		if (!Layer.LayerInfo)
		{
			OutError = FString::Printf(TEXT("could not create layer info %s in %s"), *LayerNames[i].ToString(), *Folder);
			return nullptr;
		}
		const FString File = WeightmapFiles.IsValidIndex(i) ? WeightmapFiles[i] : FString();
		if (!File.IsEmpty())
		{
			TArray<uint8> Weights;
			FLandscapeImportResolution WeightRes;
			if (!ReadWeightmap(File, LayerNames[i], Weights, WeightRes, OutError))
			{
				return nullptr;
			}
			FLandscapeImportHelper::TransformWeightmapImportData(Weights, Layer.LayerData, WeightRes, Target, ELandscapeImportTransformType::ExpandCentered);
			Layer.SourceFilePath = File;
		}
		Layers.Add(MoveTemp(Layer));
	}

	FScopedTransaction Transaction(LOCTEXT("AFCreateLandscape", "AssetForge: create landscape"));

	const FVector Offset = FTransform(FRotator::ZeroRotator, FVector::ZeroVector, Scale).TransformVector(FVector(-ComponentCount.X * QuadsPerComponent / 2.0, -ComponentCount.Y * QuadsPerComponent / 2.0, 0.0));
	ALandscape* Landscape = World->SpawnActor<ALandscape>(Center + Offset, FRotator::ZeroRotator);
	if (!Landscape)
	{
		OutError = TEXT("could not spawn the landscape actor");
		return nullptr;
	}
	Landscape->LandscapeMaterial = Material;
	Landscape->SetActorRelativeScale3D(Scale);
	Landscape->StaticLightingLOD = FMath::DivideAndRoundUp(FMath::CeilLogTwo((SizeX * SizeY) / (2048 * 2048) + 1), (uint32)2);

	TMap<FGuid, TArray<uint16>> HeightDataPerLayers;
	HeightDataPerLayers.Add(FGuid(), MoveTemp(FinalHeights));
	TMap<FGuid, TArray<FLandscapeImportLayerInfo>> MaterialLayerDataPerLayers;
	MaterialLayerDataPerLayers.Add(FGuid(), Layers);

	Landscape->Import(FGuid::NewGuid(), 0, 0, SizeX - 1, SizeY - 1, SectionsPerComponent, QuadsPerSection, HeightDataPerLayers, *HeightmapFile, MaterialLayerDataPerLayers,
		ELandscapeImportAlphamapType::Additive, TArrayView<const FLandscapeLayer>());

	ULandscapeInfo* Info = Landscape->GetLandscapeInfo();
	if (!Info)
	{
		Info = Landscape->CreateLandscapeInfo();
	}
	if (Info)
	{
		Info->UpdateLayerInfoMap(Landscape);
		for (const FLandscapeImportLayerInfo& Layer : Layers)
		{
			if (Layer.LayerInfo)
			{
				Landscape->AddTargetLayer(Layer.LayerInfo->GetLayerName(), FLandscapeTargetLayerSettings(Layer.LayerInfo, Layer.SourceFilePath));
				const int32 Index = Info->GetLayerInfoIndex(Layer.LayerName);
				if (Index != INDEX_NONE)
				{
					Info->Layers[Index].LayerInfoObj = Layer.LayerInfo;
				}
			}
		}
	}
	if (!Label.IsEmpty())
	{
		Landscape->SetActorLabel(Label);
	}

	if (ULandscapeSubsystem* Subsystem = World->GetSubsystem<ULandscapeSubsystem>())
	{
		if (Subsystem->IsGridBased() && Info)
		{
			Subsystem->ChangeGridSize(Info, GridSize > 0 ? (uint32)GridSize : 2u);
		}
	}
	Landscape->PostEditChange();
	return Landscape;
}

FString UAFLandscapeLibrary::UpdateLandscapeHeights(ALandscapeProxy* Landscape, const FString& HeightmapFile)
{
	FString OutError;
	ULandscapeInfo* Info = Landscape ? Landscape->GetLandscapeInfo() : nullptr;
	int32 MinX = 0, MinY = 0, MaxX = 0, MaxY = 0;
	if (!Info || !Info->GetLandscapeExtent(MinX, MinY, MaxX, MaxY))
	{
		OutError = TEXT("landscape has no data");
		return OutError.IsEmpty() ? FString(TEXT("failed")) : OutError;
	}
	TArray<uint16> Heights;
	FLandscapeImportResolution Res;
	if (!ReadHeightmap(HeightmapFile, Heights, Res, OutError))
	{
		return OutError.IsEmpty() ? FString(TEXT("failed")) : OutError;
	}
	const FLandscapeImportResolution Target(MaxX - MinX + 1, MaxY - MinY + 1);
	if (Res.Width != Target.Width || Res.Height != Target.Height)
	{
		OutError = FString::Printf(TEXT("heightmap is %dx%d, landscape is %dx%d"), Res.Width, Res.Height, Target.Width, Target.Height);
		return OutError.IsEmpty() ? FString(TEXT("failed")) : OutError;
	}
	FScopedTransaction Transaction(LOCTEXT("AFUpdateHeights", "AssetForge: update landscape heights"));
	WithBaseEditLayer(Landscape, [&] {
		FHeightmapAccessor<false> Accessor(Info);
		Accessor.SetData(MinX, MinY, MaxX, MaxY, Heights.GetData());
	});
	return FString();
}

FString UAFLandscapeLibrary::UpdateLandscapeLayer(ALandscapeProxy* Landscape, FName LayerName, const FString& WeightmapFile)
{
	FString OutError;
	ULandscapeInfo* Info = Landscape ? Landscape->GetLandscapeInfo() : nullptr;
	int32 MinX = 0, MinY = 0, MaxX = 0, MaxY = 0;
	if (!Info || !Info->GetLandscapeExtent(MinX, MinY, MaxX, MaxY))
	{
		OutError = TEXT("landscape has no data");
		return OutError.IsEmpty() ? FString(TEXT("failed")) : OutError;
	}
	ULandscapeLayerInfoObject* LayerInfo = Info->GetLayerInfoByName(LayerName);
	if (!LayerInfo)
	{
		OutError = FString::Printf(TEXT("layer %s is not on the landscape"), *LayerName.ToString());
		return OutError.IsEmpty() ? FString(TEXT("failed")) : OutError;
	}
	TArray<uint8> Weights;
	FLandscapeImportResolution Res;
	if (!ReadWeightmap(WeightmapFile, LayerName, Weights, Res, OutError))
	{
		return OutError.IsEmpty() ? FString(TEXT("failed")) : OutError;
	}
	if (Res.Width != (uint32)(MaxX - MinX + 1) || Res.Height != (uint32)(MaxY - MinY + 1))
	{
		OutError = FString::Printf(TEXT("weightmap is %dx%d, landscape is %dx%d"), Res.Width, Res.Height, MaxX - MinX + 1, MaxY - MinY + 1);
		return OutError.IsEmpty() ? FString(TEXT("failed")) : OutError;
	}
	FScopedTransaction Transaction(LOCTEXT("AFUpdateLayer", "AssetForge: update landscape layer"));
	WithBaseEditLayer(Landscape, [&] {
		TAlphamapAccessor<false> Accessor(Info, LayerInfo);
		Accessor.SetData(MinX, MinY, MaxX, MaxY, Weights.GetData(), ELandscapeLayerPaintingRestriction::None);
	});
	return FString();
}

int32 UAFLandscapeLibrary::DeleteLandscape(ALandscapeProxy* Landscape)
{
	if (!IsValid(Landscape))
	{
		return 0;
	}
	TArray<AActor*> ToDelete;
	if (ULandscapeInfo* Info = Landscape->GetLandscapeInfo())
	{
		Info->ForEachLandscapeProxy([&ToDelete](ALandscapeProxy* Proxy)
		{
			ToDelete.AddUnique(Proxy);
			return true;
		});
	}
	if (ALandscape* Main = Landscape->GetLandscapeActor())
	{
		ToDelete.AddUnique(Main);
	}
	ToDelete.AddUnique(Landscape);
	FScopedTransaction Transaction(LOCTEXT("AFDeleteLandscape", "AssetForge: delete landscape"));
	int32 Deleted = 0;
	for (AActor* Actor : ToDelete)
	{
		if (IsValid(Actor) && Actor->GetWorld() && Actor->GetWorld()->EditorDestroyActor(Actor, true))
		{
			++Deleted;
		}
	}
	return Deleted;
}

FIntPoint UAFLandscapeLibrary::GetLandscapeResolution(ALandscapeProxy* Landscape)
{
	ULandscapeInfo* Info = Landscape ? Landscape->GetLandscapeInfo() : nullptr;
	int32 MinX = 0, MinY = 0, MaxX = 0, MaxY = 0;
	if (!Info || !Info->GetLandscapeExtent(MinX, MinY, MaxX, MaxY))
	{
		return FIntPoint(0, 0);
	}
	return FIntPoint(MaxX - MinX + 1, MaxY - MinY + 1);
}

#undef LOCTEXT_NAMESPACE
