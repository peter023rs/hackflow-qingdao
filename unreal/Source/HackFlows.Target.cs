using UnrealBuildTool;

public class HackFlowsTarget : TargetRules
{
    public HackFlowsTarget(TargetInfo target) : base(target)
    {
        Type = TargetType.Game;
        DefaultBuildSettings = BuildSettingsVersion.V8;
        IncludeOrderVersion = EngineIncludeOrderVersion.Unreal5_9;
        ExtraModuleNames.Add("HackFlows");
    }
}
