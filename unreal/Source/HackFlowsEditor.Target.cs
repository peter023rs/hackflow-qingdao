using UnrealBuildTool;

public class HackFlowsEditorTarget : TargetRules
{
    public HackFlowsEditorTarget(TargetInfo target) : base(target)
    {
        Type = TargetType.Editor;
        DefaultBuildSettings = BuildSettingsVersion.V8;
        IncludeOrderVersion = EngineIncludeOrderVersion.Unreal5_9;
        ExtraModuleNames.Add("HackFlows");
    }
}
