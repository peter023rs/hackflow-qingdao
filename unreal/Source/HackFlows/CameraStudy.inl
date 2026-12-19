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

// Fixed-step review of the actual unoccupied tour, with time for temporal
// AA, adaptation and Lumen to settle at every cut before encoding.
bool AHackFlowsController::CaptureFilm()
{
    static const bool Film = FParse::Param(FCommandLine::Get(), TEXT("VenueFilm"));
    if (!Film)
        return false;
    if (FScreenshotRequest::IsScreenshotRequested())
        return true;
    constexpr int32 Rate = 24;
    constexpr int32 Cuts[] = {0, 53, 96, 147, 231, 300, 372, 435};
    if (StudyIndex >= 492)
    {
        FPlatformMisc::RequestExit(false);
        return true;
    }
    if (StudyIndex == 0 && StudyFrames == 0)
    {
        bMuted = true;
        StartTour();
        Overlay->SetVisibility(EVisibility::Collapsed);
        IFileManager::Get().MakeDirectory(*(FPaths::ProjectSavedDir() / TEXT("Film")), true);
    }
    bool bCut = false;
    for (const int32 Frame : Cuts)
        bCut |= Frame == StudyIndex;
    TourTime = static_cast<float>(StudyIndex) / Rate;
    TourFrame(0);
    if (bCut)
    {
        if (StudyFrames == 0)
            PlayerCameraManager->SetGameCameraCutThisFrame();
        if (++StudyFrames < (StudyIndex == 0 ? 150 : 48))
            return true;
    }
    const FString File =
        FPaths::ProjectSavedDir() / TEXT("Film") / FString::Printf(TEXT("Qingdao_%04d.png"), StudyIndex);
    FScreenshotRequest::RequestScreenshot(File, false, false);
    StudyFrames = 0;
    ++StudyIndex;
    return true;
}
#endif
