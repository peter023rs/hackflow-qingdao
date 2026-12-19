// Fixed camera contact sheets for comparing mesh and lighting revisions.
// Only enabled by -VenueStudy or -ApproachStudy in a development build. No HUD or input events.
#if !UE_BUILD_SHIPPING
#include "UnrealClient.h"
#include "HAL/FileManager.h"
#include "Misc/CommandLine.h"
#include "Misc/Parse.h"
#include "Misc/Paths.h"

bool AHackFlowsController::CaptureStudy()
{
    static const bool Enabled = FParse::Param(FCommandLine::Get(), TEXT("VenueStudy"));
    static const bool Outside = FParse::Param(FCommandLine::Get(), TEXT("ApproachStudy"));
    if (!Enabled && !Outside)
        return false;
    struct FFrame
    {
        const TCHAR* Name;
        FVector Eye, Subject;
        float Field;
    };
    static const FFrame Inside[] = {{TEXT("hero"), {-369, -84, 130.5}, {-99, 155, 120}, 54.43f},
                                   {TEXT("wide"), {-1310, 0, 162}, {1100, 37, 169}, 78.f},
                                   {TEXT("aisle"), {-480, 6, 160}, {200, 272, 129}, 54.43f},
                                   {TEXT("portrait"), {-188, 127, 128}, {-95, 166, 113}, 54.43f},
                                   {TEXT("close"), {-154, 145, 123}, {-95, 166, 114}, 54.43f},
                                   {TEXT("desk"), {-256, 156, 142}, {-159, 186, 82}, 54.43f},
                                   {TEXT("windows"), {-309, 34, 149}, {-10, 1250, 198}, 54.43f},
                                   {TEXT("shade"), {-327, 361, 162}, {55, -901, 158}, 54.43f},
                                   {TEXT("street"), {-4308, -1488, 160}, {-3460, -1436, 336}, 76.f},
                                   {TEXT("register"), {-1942, -955, 161}, {-2173, -182, 168}, 81.f},
                                   {TEXT("foyer"), {-3124, -1300, 158}, {-1800, -1300, 138}, 73.f},
                                   {TEXT("reviewer"), {-219, 157, 128}, {-84, 264, 116}, 43.f},
                                   {TEXT("laptop"), {-228, 162, 119}, {-170, 171, 87}, 54.43f},
                                   {TEXT("reverse"), {-338, -14, 148}, {-127, 262, 106}, 54.43f},
                                   {TEXT("ungraded"), {-369, -84, 130.5}, {-99, 155, 120}, 54.43f}};
    static const FFrame Approach[] = {
        {TEXT("arrival"), {-4745, -1439, 160}, {-3510, -1439, 300}, 70.5f},
        {TEXT("east"), {-4745, -1439, 160}, {-3500, -629, 212}, 68.0f},
        {TEXT("stairs"), {-4745, -1439, 160}, {-4810, 451, 389}, 69.0f},
        {TEXT("avenue"), {-4745, -1439, 160}, {-6400, 1261, 460}, 69.0f},
        {TEXT("parking"), {-4745, -1439, 160}, {-6600, -2039, 324}, 69.0f},
        {TEXT("west"), {-4745, -1439, 160}, {-4647, -4039, 210}, 68.0f},
        {TEXT("crossing"), {-4490, -1729, 162}, {-3510, -1741, 170}, 68.0f},
        {TEXT("lane"), {-3816, -1111, 160}, {-3853, 761, 228}, 69.0f},
        {TEXT("entry"), {-3845, -1775, 158}, {-3413, -1364, 143}, 63.0f},
        {TEXT("egress"), {-3180, -1302, 158}, {-4800, -1287, 198}, 68.0f},
        {TEXT("corner"), {-4683, -2529, 156}, {-3700, -1209, 285}, 57.0f},
        {TEXT("street"), {-4308, -1488, 160}, {-3460, -1436, 336}, 76.0f},
        {TEXT("front"), {-5344, -1439, 168}, {-3510, -1439, 305}, 51.1f},
        {TEXT("service"), {-3807, -1252, 154}, {-3825, 1012, 263}, 62.f},
        {TEXT("tower"), {-4820, -1234, 166}, {-4810, 382, 398}, 66.4f},
        {TEXT("between"), {-4261, -1880, 165}, {-3510, -1760, 111}, 68.f},
        {TEXT("threshold"), {-3670, -1331, 163}, {-3400, -1380, 151}, 69.f},
        {TEXT("neutral"), {-4745, -1439, 160}, {-3510, -1439, 300}, 70.5f},
    };
    const TConstArrayView<FFrame> Shots = Outside ? TConstArrayView<FFrame>(Approach) : TConstArrayView<FFrame>(Inside);
    if (FScreenshotRequest::IsScreenshotRequested())
        return true;
    if (StudyIndex >= Shots.Num())
    {
        FPlatformMisc::RequestExit(false);
        return true;
    }
    if (StudyFrames == 0)
    {
        Overlay->SetVisibility(EVisibility::Collapsed);
        bTitle = false;
        bShowMouseCursor = false;
        const auto& Shot = Shots[StudyIndex];
        const auto Axis = Shot.Subject - Shot.Eye;
        SetView(Shot.Eye, Axis.Rotation(), Shot.Field);
        CameraFocus(0);
        if (StudyIndex == Shots.Num() - 1)
            GetWorld()->GetGameViewport()->EngineShowFlags.SetPostProcessing(false);
        PlayerCameraManager->SetGameCameraCutThisFrame();
    }
    // Let the surface cache, exposure and temporal AA converge between cuts.
    if (++StudyFrames >= (StudyIndex == 0 ? 180 : 85))
    {
        const auto File =
            FPaths::ProjectSavedDir() / (Outside ? TEXT("Approach") : TEXT("Study")) / (FString(Shots[StudyIndex].Name) + TEXT(".png"));
        IFileManager::Get().MakeDirectory(*FPaths::GetPath(File), true);
        FScreenshotRequest::RequestScreenshot(File, false, false);
        ++StudyIndex;
        StudyFrames = 0;
    }
    return true;
}

// In both capture modes the cut into the LED tunnel uses the same camera.
// The long approach substitutes eight exterior shots for the first 53 frames.
bool AHackFlowsController::CaptureFilm()
{
    static const bool LongCut = FParse::Param(FCommandLine::Get(), TEXT("ArrivalFilm"));
    static const bool Film = FParse::Param(FCommandLine::Get(), TEXT("VenueFilm"));
    if (!LongCut && !Film)
        return false;
    if (FScreenshotRequest::IsScreenshotRequested())
        return true;
    struct FPass
    {
        int32 Start;
        FVector From, To, AimFrom, AimTo;
        float Lens;
    };
    static const FPass Exterior[] = {
        {0, {-5344, -1439, 168}, {-5042, -1408, 164}, {-3510, -1439, 305}, {-3510, -1432, 272}, 51.1f},
        {94, {-4723, -1518, 152}, {-4686, -1312, 157}, {-3688, -821, 190}, {-3650, -589, 207}, 62.f},
        {169, {-4690, -1251, 166}, {-4846, -1236, 162}, {-4690, 382, 381}, {-4823, 382, 387}, 66.4f},
        {235, {-3807, -1252, 154}, {-3816, -915, 151}, {-3825, 1012, 263}, {-3831, 1103, 239}, 62.f},
        {310, {-4856, -1258, 141}, {-4714, -1560, 157}, {-4525, -4060, 225}, {-4609, -4031, 239}, 69.f},
        {380, {-4325, -1882, 163}, {-3902, -1882, 158}, {-3498, -1775, 128}, {-3545, -1615, 146}, 65.f},
        {455, {-3775, -1726, 152}, {-3730, -1586, 150}, {-3474, -1468, 152}, {-3462, -1459, 149}, 61.f},
        {519, {-3963, -1342, 159}, {-3188, -1303, 158}, {-2730, -1288, 163}, {-1798, -1296, 147}, 70.f},
    };
    constexpr int32 Rate = 24, EndApproach = 633;
    constexpr int32 Cuts[] = {0, 53, 96, 147, 231, 300, 372, 435};
    const int32 Frame = StudyIndex - (LongCut ? EndApproach - Cuts[1] : 0);
    if (Frame >= 492)
    {
        FPlatformMisc::RequestExit(false);
        return true;
    }
    const FString Directory = FPaths::ProjectSavedDir() / (LongCut ? TEXT("ArrivalFilm") : TEXT("Film"));
    if (StudyIndex == 0 && StudyFrames == 0)
    {
        bMuted = true;
        StartTour();
        Overlay->SetVisibility(EVisibility::Collapsed);
        IFileManager::Get().MakeDirectory(*Directory, true);
    }
    bool bCut = false;
    if (LongCut && StudyIndex < EndApproach)
    {
        int32 Index = UE_ARRAY_COUNT(Exterior) - 1;
        while (Index > 0 && StudyIndex < Exterior[Index].Start)
            --Index;
        const FPass& Pass = Exterior[Index];
        const int32 End = Index + 1 < UE_ARRAY_COUNT(Exterior) ? Exterior[Index + 1].Start : EndApproach;
        bCut = StudyIndex == Pass.Start;
        const double Phase = double(StudyIndex - Pass.Start) / (End - Pass.Start);
        const FVector Eye = FMath::Lerp(Pass.From, Pass.To, Phase);
        const FVector Focus = FMath::Lerp(Pass.AimFrom, Pass.AimTo, Phase);
        SetView(Eye, (Focus - Eye).Rotation(), Pass.Lens);
        CameraFocus(0);
    }
    else
    {
        for (const int32 Cut : Cuts)
            bCut |= Cut == Frame && (!LongCut || Frame != Cuts[1]);
        TourTime = static_cast<float>(Frame) / Rate;
        TourFrame(0);
    }
    if (bCut)
    {
        if (StudyFrames == 0)
            PlayerCameraManager->SetGameCameraCutThisFrame();
        if (++StudyFrames < (StudyIndex == 0 ? 150 : 48))
            return true;
    }
    const FString File = Directory / FString::Printf(TEXT("Qingdao_%04d.png"), StudyIndex);
    FScreenshotRequest::RequestScreenshot(File, false, false);
    StudyFrames = 0;
    ++StudyIndex;
    return true;
}
#endif
