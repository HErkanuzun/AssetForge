// SPDX-License-Identifier: AGPL-3.0-only
using UnrealBuildTool;

public class AssetForgeEditor : ModuleRules
{
	public AssetForgeEditor(ReadOnlyTargetRules Target) : base(Target)
	{
		PCHUsage = PCHUsageMode.UseExplicitOrSharedPCHs;
		PublicDependencyModuleNames.AddRange(new string[] { "Core", "CoreUObject", "Engine", "Landscape" });
		PrivateDependencyModuleNames.AddRange(new string[] { "UnrealEd", "LandscapeEditor", "AssetRegistry", "Foliage" });
	}
}
