#include "HackFlows.h"
#include "VisitorPerformance.h"
#include "Camera/CameraActor.h"
#include "Camera/CameraComponent.h"
#include "Components/AudioComponent.h"
#include "Components/StaticMeshComponent.h"
#include "Dom/JsonObject.h"
#include "Engine/GameViewportClient.h"
#include "Engine/StaticMeshActor.h"
#include "Engine/Texture2D.h"
#include "EngineUtils.h"
#include "Framework/Application/SlateApplication.h"
#include "HttpModule.h"
#include "Interfaces/IHttpRequest.h"
#include "Interfaces/IHttpResponse.h"
#include "Kismet/GameplayStatics.h"
#include "Materials/MaterialInstanceDynamic.h"
#include "Misc/FileHelper.h"
#include "Serialization/JsonSerializer.h"
#include "Sound/SoundWave.h"
#include "Styling/CoreStyle.h"
#include "Widgets/Input/SEditableTextBox.h"
#include "Widgets/Input/SButton.h"
#include "Widgets/Colors/SComplexGradient.h"
#include "Widgets/Layout/SBorder.h"
#include "Widgets/Layout/SBox.h"
#include "Widgets/SOverlay.h"
#include "Widgets/SBoxPanel.h"
#include "Widgets/Text/STextBlock.h"

#include "CameraStudy.inl"

IMPLEMENT_PRIMARY_GAME_MODULE(FDefaultGameModuleImpl, HackFlows, "HackFlows");

const FString AHackFlowsController::Server = TEXT("http://127.0.0.1:8767");

namespace
{
const TArray<FString> Roles = {TEXT("aisle"), TEXT("near"), TEXT("window"), TEXT("far")};

TSharedPtr<FJsonValue> Message(const FString& Speaker, const FString& Line)
{
    auto Obj = MakeShared<FJsonObject>();
    Obj->SetStringField(TEXT("speaker"), Speaker);
    Obj->SetStringField(TEXT("line"), Line);
    return MakeShared<FJsonValueObject>(Obj);
}

void ReadRects(const TArray<TSharedPtr<FJsonValue>>& Rows, TArray<FVector4>& Out)
{
    for (const auto& Value : Rows)
    {
        const auto& R = Value->AsArray();
        Out.Emplace(-100 * R[1]->AsNumber(), 100 * R[0]->AsNumber(), 50 * R[3]->AsNumber(),
                    50 * R[2]->AsNumber());
    }
}
} // namespace

AHackFlowsGameMode::AHackFlowsGameMode()
{
    DefaultPawnClass = nullptr;
    PlayerControllerClass = AHackFlowsController::StaticClass();
    HUDClass = nullptr;
}

FString AHackFlowsController::Local(const TCHAR* En, const TCHAR* Zh) const
{
    return bChinese ? Zh : En;
}

FString AHackFlowsController::Name(const FString& Id) const
{
    const auto& List = Guide->GetObjectField(Roles.Contains(Id) ? TEXT("roles") : TEXT("visitors"));
    return List->GetObjectField(Id)->GetStringField(bChinese ? TEXT("zh") : TEXT("en"));
}

void AHackFlowsController::BeginPlay()
{
    Super::BeginPlay();
    if (!IsLocalController())
        return;
    FString Source;
    if (!FFileHelper::LoadFileToString(Source, *(FPaths::ProjectContentDir() / TEXT("Program/guide.json"))) ||
        !FJsonSerializer::Deserialize(TJsonReaderFactory<>::Create(Source), Guide) || !Guide.IsValid())
    {
        UE_LOG(LogTemp, Error, TEXT("Missing HackFlows venue guide"));
        return;
    }
    ReadRects(Guide->GetArrayField(TEXT("floorPlan")), Floor);
    ReadRects(Guide->GetArrayField(TEXT("obstacles")), Barriers);
    TMap<FString, AActor*> Parts;
    for (TActorIterator<AStaticMeshActor> It(GetWorld()); It; ++It)
    {
        if (It->ActorHasTag(TEXT("People")))
        {
            CastLayer.Add(*It);
            It->SetActorHiddenInGame(true);
        }
        for (const FName& Tag : It->Tags)
            if (Tag != TEXT("People"))
                Parts.Add(Tag.ToString(), *It);
        if (It->ActorHasTag(TEXT("StageScreen")))
            Screen = It->GetStaticMeshComponent()->CreateDynamicMaterialInstance(0);
    }
    ArrivalLeft = Parts.FindRef(TEXT("ArrivalLeft"));
    ArrivalRight = Parts.FindRef(TEXT("ArrivalRight"));
    IndoorPanorama = Parts.FindRef(TEXT("IndoorPanorama"));
    int32 VisitorSlot = 0;
    for (const auto& Pair : Parts)
    {
        const FString& Id = Pair.Key;
        AActor* Head = Parts.FindRef(Id + TEXT("_Head"));
        if (!Head)
            continue;
        FDelegatePose& Pose = People.AddDefaulted_GetRef();
        Pose.Id = Id;
        Pose.Id.RemoveFromStart(TEXT("Guest_"));
        Pose.Body = Pair.Value;
        Pose.Head = Head;
        Pose.Phase = People.Num() * 2.348f;
        Pose.bStanding = !Roles.Contains(Pose.Id);
        const auto& Profiles = Guide->GetObjectField(Pose.bStanding ? TEXT("visitors") : TEXT("roles"));
        const auto& Profile = Profiles->GetObjectField(Pose.Id);
        FLinearColor Coat = FLinearColor::FromSRGBColor(FColor::FromHex(Profile->GetStringField(TEXT("coat"))));
        if (Pose.bStanding)
        {
            Pose.Walk.Start(VisitorSlot++);
            Coat = FMath::Lerp(Coat, FLinearColor::FromSRGBColor(FColor(81, 89, 99)), .32f) * .9f;
        }
        else
        {
            // Sit squarely in front of the keyboard, leaving the neck free to turn.
            Pose.Body->SetActorRotation(FRotator(0, Pose.Id == TEXT("near") ? 0 : 180, 0));
        }
        auto* Body = CastChecked<AStaticMeshActor>(Pair.Value)->GetStaticMeshComponent();
        UVisitorPerformance* Motion = NewObject<UVisitorPerformance>(Pair.Value);
        if (Motion->Bind(Body, Coat, !Pose.bStanding, People.Num()))
            Pose.Motion = Motion;
        else
        {
            Motion->DestroyComponent();
            UE_LOG(LogTemp, Error, TEXT("Could not bind Blender rig for %s"), *Pose.Id);
        }
        auto* Component = CastChecked<AStaticMeshActor>(Head)->GetStaticMeshComponent();
        const int32 SkinSlot = Component->GetMaterialIndex(TEXT("Slot_67"));
        if (SkinSlot != INDEX_NONE)
            Pose.Skin = Component->CreateDynamicMaterialInstance(SkinSlot);
    }
    ConsoleCommand(TEXT("r.ScreenPercentage 100"), false);
    AnimatePeople(0);
    bAutoManageActiveCameraTarget = false;
    View = GetWorld()->SpawnActor<ACameraActor>();
    View->GetCameraComponent()->bConstrainAspectRatio = false;
    SetViewTarget(View);
    CreateOverlay();
    MainMenu();
    UE_LOG(LogTemp, Display, TEXT("HackFlows ready: %d speakers, stage screen %d"), People.Num(),
           Screen != nullptr);
}

void AHackFlowsController::EndPlay(const EEndPlayReason::Type Reason)
{
    if (Request)
    {
        Request->OnProcessRequestComplete().Unbind();
        Request->CancelRequest();
        Request.Reset();
    }
    Quiet();
    if (Room)
        Room->Stop();
    if (Overlay && GetWorld() && GetWorld()->GetGameViewport())
        GetWorld()->GetGameViewport()->RemoveViewportWidgetContent(Overlay.ToSharedRef());
    Overlay.Reset();
    Super::EndPlay(Reason);
}

void AHackFlowsController::CreateOverlay()
{
    const auto White = FCoreStyle::Get().GetBrush("WhiteBrush");
    const FLinearColor Gold(1.f, .62f, .27f), Ivory(1.f, .96f, .88f);
    auto MenuButton = [this, Gold, Ivory](const TCHAR* Key, const TCHAR* En, const TCHAR* Zh,
                                          TFunction<void()> Action) {
        return SNew(SButton)
            .ButtonStyle(FCoreStyle::Get(), "NoBorder")
            .IsFocusable(false)
            .ContentPadding(FMargin(0, 8))
            .Cursor(EMouseCursor::Hand)
            .OnClicked_Lambda([Action]() {
                Action();
                return FReply::Handled();
            })[SNew(SHorizontalBox) +
               SHorizontalBox::Slot().AutoWidth().VAlign(VAlign_Center)[SNew(SBox).WidthOverride(
                   80)[SNew(STextBlock)
                           .Text(FText::FromString(Key))
                           .Font(FCoreStyle::GetDefaultFontStyle("Bold", 12))
                           .ColorAndOpacity(Gold)]] +
               SHorizontalBox::Slot().AutoWidth().VAlign(
                   VAlign_Center)[SNew(STextBlock)
                                      .Text_Lambda([this, En, Zh] { return FText::FromString(Local(En, Zh)); })
                                      .Font(FCoreStyle::GetDefaultFontStyle("Regular", 19))
                                      .ColorAndOpacity(Ivory)]];
    };
    const TArray<FLinearColor> Shade = {
        FLinearColor(.002, .005, .013, .96), FLinearColor(.003, .008, .019, .71),
        FLinearColor(.006, .014, .027, .08), FLinearColor::Transparent, FLinearColor::Transparent};
    SAssignNew(Overlay, SOverlay) +
        SOverlay::Slot()
            [SAssignNew(Menu, SOverlay) +
             SOverlay::Slot()[SNew(SComplexGradient).GradientColors(Shade).Orientation(Orient_Vertical)] +
             SOverlay::Slot()
                 .HAlign(HAlign_Left)
                 .VAlign(VAlign_Bottom)
                 .Padding(68, 0, 20, 75)
                     [SNew(SVerticalBox) +
                      SVerticalBox::Slot()
                          .AutoHeight()[SNew(STextBlock)
                                            .Text(FText::FromString(
                                                TEXT("H A C K F L O W S    S 1      /      Q I N G D A O")))
                                            .Font(FCoreStyle::GetDefaultFontStyle("Bold", 12))
                                            .ColorAndOpacity(Gold)] +
                      SVerticalBox::Slot().AutoHeight().Padding(
                          -5, 4, 0, 22)[SNew(STextBlock)
                                            .Text(FText::FromString(TEXT("LocalMind")))
                                            .Font(FCoreStyle::GetDefaultFontStyle("Bold", 68))
                                            .ColorAndOpacity(Ivory)] +
                      SVerticalBox::Slot().AutoHeight()[MenuButton(
                          TEXT("SPACE"), TEXT("Play intro"), TEXT("播放开场"), [this]() { StartTour(); })] +
                      SVerticalBox::Slot().AutoHeight()[MenuButton(
                          TEXT("V"), TEXT("Living venue"), TEXT("互动会场"), [this]() { EnterLivingVenue(); })] +
                      SVerticalBox::Slot().AutoHeight()[MenuButton(
                          TEXT("ENTER"), TEXT("Walk in"), TEXT("进入会场"), [this]() { EnterVenue(false); })] +
                      SVerticalBox::Slot()
                          .AutoHeight()[MenuButton(TEXT("O"), TEXT("Start outside"), TEXT("从楼外出发"),
                                                   [this]() { EnterVenue(true); })] +
                      SVerticalBox::Slot().AutoHeight()[MenuButton(
                          TEXT("B"), TEXT("Teams on stage"), TEXT("舞台队伍名单"), [this]() { StageView(); })] +
                      SVerticalBox::Slot().AutoHeight()[MenuButton(
                          TEXT("J"), TEXT("AStudio judge"), TEXT("AStudio 模拟评委"), [this]() { LaunchJudge(); })] +
                      SVerticalBox::Slot().AutoHeight()[MenuButton(
                          TEXT("E"), TEXT("Open demo"), TEXT("进入演示"), [this]() { LaunchDemo(); })]] +
             SOverlay::Slot()
                 .HAlign(HAlign_Right)
                 .VAlign(VAlign_Top)
                 .Padding(0, 32, 44,
                          0)[SNew(SBorder)
                                 .BorderImage(White)
                                 .BorderBackgroundColor(FLinearColor(.002, .008, .018, .75))
                                 .Padding(FMargin(
                                     14, 4))[SNew(SHorizontalBox) +
                                             SHorizontalBox::Slot()
                                                 .AutoWidth()[SNew(SButton)
                                                                  .ButtonStyle(FCoreStyle::Get(), "NoBorder")
                                                                  .IsFocusable(false)
                                                                  .Text_Lambda([this] {
                                                                      return FText::FromString(
                                                                          bPopulated
                                                                              ? Local(TEXT("P    With people"),
                                                                                      TEXT("P    有人"))
                                                                              : Local(TEXT("P    Empty hall"),
                                                                                      TEXT("P    空场")));
                                                                  })
                                                                  .OnClicked_Lambda([this] {
                                                                      TogglePeople();
                                                                      return FReply::Handled();
                                                                  })] +
                                             SHorizontalBox::Slot().AutoWidth().Padding(
                                                 24, 0, 0, 0)[SNew(SButton)
                                                                  .ButtonStyle(FCoreStyle::Get(), "NoBorder")
                                                                  .IsFocusable(false)
                                                                  .Text_Lambda([this] {
                                                                      return FText::FromString(
                                                                          Quality == 0
                                                                              ? Local(TEXT("Q    Native"),
                                                                                      TEXT("Q    原生"))
                                                                          : Quality == 1
                                                                              ? Local(TEXT("Q    Balanced"),
                                                                                      TEXT("Q    均衡"))
                                                                              : Local(TEXT("Q    Low"),
                                                                                      TEXT("Q    流畅")));
                                                                  })
                                                                  .OnClicked_Lambda([this] {
                                                                      CycleQuality();
                                                                      return FReply::Handled();
                                                                  })] +
                                             SHorizontalBox::Slot().AutoWidth().Padding(
                                                 24, 0, 0, 0)[SNew(SButton)
                                                                  .ButtonStyle(FCoreStyle::Get(), "NoBorder")
                                                                  .IsFocusable(false)
                                                                  .Text_Lambda([this] {
                                                                      return FText::FromString(
                                                                          Local(TEXT("L    中文"),
                                                                                TEXT("L    English")));
                                                                  })
                                                                  .OnClicked_Lambda([this] {
                                                                      CycleLanguage();
                                                                      return FReply::Handled();
                                                                  })] +
                                             SHorizontalBox::Slot().AutoWidth().Padding(
                                                 24, 0, 0, 0)[SNew(SButton)
                                                                  .ButtonStyle(FCoreStyle::Get(), "NoBorder")
                                                                  .IsFocusable(false)
                                                                  .Text_Lambda([this] {
                                                                      return FText::FromString(
                                                                          bMuted ? Local(TEXT("M    Unmute"),
                                                                                         TEXT("M    开启声音"))
                                                                                 : Local(TEXT("M    Mute"),
                                                                                         TEXT("M    静音")));
                                                                  })
                                                                  .OnClicked_Lambda([this] {
                                                                      Mute();
                                                                      return FReply::Handled();
                                                                  })]]]] +
        SOverlay::Slot()
            .HAlign(HAlign_Left)
            .VAlign(VAlign_Bottom)
            .Padding(40, 0, 38, 40)[SAssignNew(Hud, SBox).WidthOverride(
                670)[SNew(SBorder)
                         .BorderImage(White)
                         .BorderBackgroundColor(FLinearColor(.005f, .012f, .026f, .85f))
                         .Padding(FMargin(
                             21, 14))[SNew(SVerticalBox) +
                                      SVerticalBox::Slot().AutoHeight()[SAssignNew(Heading, STextBlock)
                                                                            .ColorAndOpacity(Ivory)] +
                                      SVerticalBox::Slot().AutoHeight().Padding(
                                          0, 5)[SAssignNew(Subtitle, STextBlock)
                                                    .Font(FCoreStyle::GetDefaultFontStyle("Regular", 17))
                                                    .AutoWrapText(true)
                                                    .ColorAndOpacity(Ivory)] +
                                      SVerticalBox::Slot().AutoHeight().Padding(
                                          0, 4)[SAssignNew(QuestionBox, SEditableTextBox)
                                                    .MaximumLength(180)
                                                    .Font(FCoreStyle::GetDefaultFontStyle("Regular", 16))
                                                    .Padding(FMargin(12, 8))
                                                    .OnTextCommitted_Lambda([this](const FText& Value,
                                                                                   ETextCommit::Type Type) {
                                                        if (Type == ETextCommit::OnEnter && !Request &&
                                                            !Speaker.IsEmpty())
                                                        {
                                                            FString Text = Value.ToString().TrimStartAndEnd();
                                                            if (!Text.IsEmpty())
                                                            {
                                                                QuestionBox->SetText(FText::GetEmpty());
                                                                Ask(Text);
                                                            }
                                                        }
                                                        else if (Type == ETextCommit::OnCleared)
                                                            StopChat();
                                                    })] +
                                      SVerticalBox::Slot()
                                          .AutoHeight()[SAssignNew(Controls, STextBlock)
                                                            .Font(FCoreStyle::GetDefaultFontStyle("Bold", 12))
                                                            .ColorAndOpacity(Gold)
                                                            .AutoWrapText(true)]]]];
    GetWorld()->GetGameViewport()->AddViewportWidgetContent(Overlay.ToSharedRef());
}

void AHackFlowsController::Refresh()
{
    const bool Chat = !Speaker.IsEmpty();
    const bool Tour = TourTime >= 0;
    Menu->SetVisibility(bTitle && !bHidden ? EVisibility::Visible : EVisibility::Collapsed);
    Hud->SetVisibility(bTitle || bHidden || (Tour && Caption.IsEmpty()) ? EVisibility::Collapsed
                                                                        : EVisibility::Visible);
    if (bTitle)
        return;
    const FString Focus = Chat ? Speaker : Nearest;
    const FString Title =
        Focus.IsEmpty() ? Local(TEXT("HackFlows   /   Qingdao"), TEXT("HackFlows   /   青岛")) : Name(Focus);
    Heading->SetVisibility(Tour ? EVisibility::Collapsed : EVisibility::Visible);
    Heading->SetFont(FCoreStyle::GetDefaultFontStyle("Bold", Chat ? 19 : 15));
    Heading->SetText(FText::FromString(Title));
    Subtitle->SetVisibility(Chat || Tour ? EVisibility::Visible : EVisibility::Collapsed);
    Subtitle->SetText(FText::FromString(Caption));
    QuestionBox->SetVisibility(Chat ? EVisibility::Visible : EVisibility::Collapsed);
    QuestionBox->SetIsReadOnly(Request.IsValid());
    QuestionBox->SetHintText(
        FText::FromString(Request ? Local(TEXT("Waiting for Spark…"), TEXT("正在等待星火回复…"))
                                  : Local(TEXT("Ask a question"), TEXT("输入问题"))));
    FString Keys;
    if (Tour)
        Keys = Local(TEXT("Space   Skip intro"), TEXT("空格   跳过开场"));
    else if (Chat)
    {
        Keys = bUnavailable ? Local(TEXT("Offline"), TEXT("离线"))
               : bLiveReply ? TEXT("Spark X2.6-4B")
               : Request    ? Local(TEXT("On device"), TEXT("本地模型"))
                            : Local(TEXT("Recorded"), TEXT("预录对白"));
        if (SpeechRequest && (!IsValid(Voice) || !Voice->IsPlaying()))
            Keys += Local(TEXT("   Preparing voice"), TEXT("   生成语音中"));
        Keys += Local(TEXT("     Enter  Send     Esc  Leave"), TEXT("     回车  发送     Esc  离开"));
    }
    else
    {
        if (!Nearest.IsEmpty())
            Keys = Local(TEXT("T   Talk     "), TEXT("T   对话     "));
        Keys += Local(TEXT("WASD   Walk     B   Slides     J   AStudio     P   People     H   Hide     Backspace   Menu"),
                      TEXT("WASD   移动     B   幻灯片     J   AStudio     P   人物     H   隐藏     退格   菜单"));
    }
    Controls->SetText(FText::FromString(Keys));
}

void AHackFlowsController::SetView(const FVector& Eye, const FRotator& Rotation, float Field)
{
    // A viewer coming from either direction can pass through without a cut.
    // The west-facing hall panorama ends behind the wing, out of street view.
    const double Range = FVector::Dist2D(Eye, FVector(-3400, -1300, 0));
    const double Swing = 88.2 * (1. - FMath::SmoothStep(167., 376., Range));
    if (!FMath::IsNearlyEqual(Swing, DoorAngle))
    {
        DoorAngle = Swing;
        if (ArrivalLeft.IsValid())
            ArrivalLeft->SetActorRotation(FRotator(0, Swing, 0));
        if (ArrivalRight.IsValid())
            ArrivalRight->SetActorRotation(FRotator(0, -Swing, 0));
    }
    if (IndoorPanorama.IsValid() && IndoorPanorama->IsHidden() != (Eye.X < -2320))
        IndoorPanorama->SetActorHiddenInGame(Eye.X < -2320);
    View->SetActorLocationAndRotation(Eye, Rotation);
    View->GetCameraComponent()->SetFieldOfView(Field);
}

void AHackFlowsController::EnterLivingVenue()
{
    if (!bPopulated)
        TogglePeople();
    EnterVenue(false);
}

void AHackFlowsController::EnterVenue(bool Outside)
{
    bTitle = false;
    bShowMouseCursor = false;
    bHidden = false;
    SetInputMode(FInputModeGameOnly());
    CameraFocus(0.f);
    Quiet();
    TourTime = -1;
    Narrator.Empty();
    Caption.Empty();
    Nearest.Empty();
    Look = Outside ? FRotator(4.34, 4.30, 0) : FRotator(-5, 0, 0);
    Position = Outside ? FVector(-5248, -1439, 162) : FVector(-628, 0, 162);
    if (Room)
        Room->SetVolumeMultiplier(bMuted || !bPopulated ? 0.f : .11f);
    if (!Room)
    {
        auto* Clip = LoadObject<USoundWave>(nullptr, TEXT("/Game/HackFlows/Audio/room.room"));
        if (Clip)
        {
            Clip->bLooping = true;
            Room = UGameplayStatics::SpawnSound2D(this, Clip, bMuted || !bPopulated ? 0.f : .11f, 1, 0, nullptr,
                                                  false, false);
        }
    }
    Refresh();
}

bool AHackFlowsController::IsOpen(const FVector& P) const
{
    // Convert the shared map's collision rectangles to a walking capsule.
    for (const double X : {-23., 23.})
        for (const double Y : {-23., 23.})
            if (!Floor.ContainsByPredicate([&](const FVector4& R) {
                    return FMath::Abs(P.X + X - R.X) < R.Z && FMath::Abs(P.Y + Y - R.Y) < R.W;
                }))
                return false;
    for (const FVector4& R : Barriers)
        if (FMath::Abs(P.X - R.X) < R.Z + 23 && FMath::Abs(P.Y - R.Y) < R.W + 23)
            return false;
    if (bPopulated)
        for (const auto& Pose : People)
            if (Pose.Body.IsValid() && FVector::DistSquared2D(P, Pose.Body->GetActorLocation()) < 42 * 42)
                return false;
    return true;
}

void AHackFlowsController::UpdateWalk(float Dt)
{
    float X = 0, Y = 0;
    GetInputMouseDelta(X, Y);
    auto Axis = [this](FKey Plus, FKey Minus) {
        return int(IsInputKeyDown(Plus)) - int(IsInputKeyDown(Minus));
    };
    Look.Yaw += X * .15 + Dt * 92 * Axis(EKeys::Right, EKeys::Left);
    Look.Pitch = FMath::Clamp(Look.Pitch - Y * .15, -79., 79.);
    const FVector Along = FRotator(0, Look.Yaw, 0).Vector();
    const FVector Across(-Along.Y, Along.X, 0);
    const FVector Delta =
        (Along * (Axis(EKeys::W, EKeys::S) + Axis(EKeys::Up, EKeys::Down)) + Across * Axis(EKeys::D, EKeys::A))
            .GetClampedToMaxSize(1) *
        Dt * 222.;
    const FVector Start = Position;
    if (IsOpen(Position + FVector(Delta.X, 0, 0)))
        Position.X += Delta.X;
    if (IsOpen(Position + FVector(0, Delta.Y, 0)))
        Position.Y += Delta.Y;
    Distance += FVector::Dist2D(Start, Position);
    const float Outside = FMath::SmoothStep(3540., 5248., -Position.X);
    SetView(Position + FVector(0, 0, 1.28 * FMath::Sin(Distance * PI / 36)), Look, 83.f - 27.5f * Outside);
    FString Candidate;
    double Best = 375.;
    if (bPopulated)
        for (const auto& Pose : People)
        {
            if (!Pose.Head.IsValid())
                continue;
            const FVector Ray = Pose.Head->GetActorLocation() - Position;
            const double Dot = Ray.GetSafeNormal().Dot(Look.Vector());
            const double Score = Ray.Size() + 165. * (1. - Dot);
            if (Dot > .665 && Score < Best)
            {
                Candidate = Pose.Id;
                Best = Score;
            }
        }
    if (Nearest != Candidate)
    {
        Nearest = Candidate;
        Refresh();
    }
}

void AHackFlowsController::AnimatePeople(float Dt)
{
    // Sample everyone's location before advancing, so changing actor iteration
    // order doesn't decide who yields in the aisle.
    TArray<FVector, TInlineAllocator<16>> Positions;
    FVector TalkingAt;
    const FVector* Conversation = nullptr;
    for (const FDelegatePose& Pose : People)
    {
        if (!Pose.bStanding)
            continue;
        Positions.Add(Pose.Walk.Location);
        if (Pose.Id == Speaker)
        {
            TalkingAt = Pose.Walk.Location;
            Conversation = &TalkingAt;
        }
    }

    for (FDelegatePose& Pose : People)
    {
        if (!Pose.Head.IsValid() || !Pose.Body.IsValid() || !Pose.Motion.IsValid())
            continue;
        const bool Active = Pose.Id == Speaker || Pose.Id == Narrator;
        if (Pose.bStanding)
        {
            const bool Hidden = bTitle || TourTime >= 0;
            if (Pose.Body->IsHidden() != Hidden)
            {
                Pose.Body->SetActorHiddenInGame(Hidden);
                Pose.Head->SetActorHiddenInGame(Hidden);
            }
            if (Hidden)
                continue;
            Pose.Walk.Update(Dt, Active, Position, Positions, Conversation);
            Pose.Body->SetActorLocationAndRotation(Pose.Walk.Location, FRotator(0, Pose.Walk.Heading, 0));
        }
        Pose.Motion->Pose(Dt, Time, Pose.Walk.Travel, Pose.Walk.Speed, Pose.Walk.TurnRate, Active);
        const FTransform Head = Pose.Motion->Portrait();
        const FRotator Aim = (Position - Head.GetLocation()).Rotation();
        const float Yaw =
            FMath::FindDeltaAngleDegrees(float(Pose.Body->GetActorRotation().Yaw), float(Aim.Yaw));
        const float Target = Active ? FMath::Clamp(Yaw, -56.f, 56.f) : 0.f;
        Pose.Yaw = FMath::FInterpTo(Pose.Yaw, Target, Dt, 9.f);
        FRotator Rotation = Head.Rotator();
        Rotation.Yaw += Pose.Yaw;
        if (Active)
            Rotation.Pitch += FMath::Clamp(Aim.Pitch, -9., 11.);
        Pose.Head->SetActorLocationAndRotation(Head.GetLocation(), Rotation);
        if (Pose.Skin.IsValid())
        {
            const float Blink = FMath::Fmod(Time + Pose.Phase, 3.4f + .4f * FMath::Sin(Pose.Phase));
            Pose.Skin->SetScalarParameterValue(TEXT("Blink"),
                                               1.f - FMath::SmoothStep(.02f, .105f, FMath::Abs(Blink - .11f)));
            Pose.Skin->SetScalarParameterValue(
                TEXT("Speech"), Active && IsValid(Voice) && Voice->IsPlaying() ? VoiceLevel : 0.f);
        }
    }
}

void AHackFlowsController::PlayTake(const FString& Cue)
{
    Quiet();
    const FString Take = Local(TEXT("en_"), TEXT("zh_")) + Cue;
    const FString Path = TEXT("/Game/HackFlows/Audio/") + Take + TEXT(".") + Take;
    const bool Welcome = Cue.StartsWith(TEXT("hello_")) || Cue == TEXT("aisle") || Cue == TEXT("team_0");
    const bool Point = Cue == TEXT("window") || Cue == TEXT("team_2");
    Perform(LoadObject<USoundWave>(nullptr, *Path), Welcome ? TEXT("wave")
                                                    : Point ? TEXT("point")
                                                            : TEXT("talk"));
}

void AHackFlowsController::FocusQuestion()
{
    if (Speaker.IsEmpty())
        return;
    FInputModeUIOnly ChatInput;
    ChatInput.SetWidgetToFocus(QuestionBox);
    SetInputMode(ChatInput);
    FSlateApplication::Get().SetKeyboardFocus(QuestionBox, EFocusCause::SetDirectly);
}

void AHackFlowsController::StartChat()
{
    if (Nearest.IsEmpty())
        return;
    Speaker = Nearest;
    bHidden = false;
    bUnavailable = false;
    bLiveReply = false;
    const int32 Role = Roles.IndexOfByKey(Speaker);
    if (Role == INDEX_NONE && Conversations.Contains(Speaker))
    {
        Ask(FString());
        FocusQuestion();
        return;
    }
    const auto& Lines =
        Role == INDEX_NONE
            ? Guide->GetObjectField(TEXT("visitors"))->GetObjectField(Speaker)->GetArrayField(TEXT("hello"))
            : Guide->GetArrayField(TEXT("lines"))[Role]->AsArray();
    Caption = Lines[bChinese ? 1 : 0]->AsString();
    auto& History = Conversations.FindOrAdd(Speaker);
    if (History.IsEmpty())
        History.Add(Message(Role == INDEX_NONE ? TEXT("visitor") : Speaker, Caption));
    PlayTake(Role == INDEX_NONE ? TEXT("hello_") + Speaker : FString::Printf(TEXT("team_%d"), Role));
    Refresh();
    FocusQuestion();
}

void AHackFlowsController::StopChat()
{
    if (Speaker.IsEmpty())
        return;
    Speaker.Empty();
    CameraFocus(0);
    if (Request)
    {
        Request->OnProcessRequestComplete().Unbind();
        Request->CancelRequest();
        Request.Reset();
    }
    Quiet();
    QuestionBox->SetText(FText::GetEmpty());
    SetInputMode(FInputModeGameOnly());
    Refresh();
}

void AHackFlowsController::Ask(const FString& Question)
{
    Quiet();
    const bool Team = Roles.Contains(Speaker);
    const bool Returning = Question.IsEmpty();
    bool Han = Returning && bChinese;
    for (TCHAR C : Question)
        if (C >= 0x3400 && C <= 0x9fff)
            Han = true;
    const auto Body = MakeShared<FJsonObject>();
    Body->SetStringField(Team ? TEXT("speaker") : TEXT("visitor"), Speaker);
    Body->SetStringField(TEXT("language"), Han ? TEXT("zh") : TEXT("en"));
    Body->SetStringField(TEXT("event"), Returning ? TEXT("arrival") : TEXT("question"));
    Body->SetBoolField(TEXT("spoken"), !bMuted);
    auto History = Conversations.FindOrAdd(Speaker);
    if (!Returning)
        History.Add(Message(TEXT("player"), Question));
    if (History.Num() > 8)
        History.RemoveAt(0, History.Num() - 8);
    Body->SetArrayField(TEXT("history"), History);
    FString Payload;
    FJsonSerializer::Serialize(Body, TJsonWriterFactory<>::Create(&Payload));
    Request = FHttpModule::Get().CreateRequest();
    Request->SetURL(Server + TEXT("/mission/venue"));
    Request->SetVerb(TEXT("POST"));
    Request->SetHeader(TEXT("Content-Type"), TEXT("application/json"));
    Request->SetHeader(TEXT("Origin"), Server);
    Request->SetHeader(TEXT("X-RV"), TEXT("local"));
    Request->SetContentAsString(Payload);
    Request->SetTimeout(12.f);
    bLiveReply = false;
    Caption = Returning ? Local(TEXT("Picking up our conversation…"), TEXT("接着上次聊…")) : Question;
    bUnavailable = false;
    Refresh();
    Request->OnProcessRequestComplete().BindWeakLambda(this, [this, Team, History](FHttpRequestPtr Req,
                                                                                   FHttpResponsePtr Reply,
                                                                                   bool OK) mutable {
        if (Request != Req || Speaker.IsEmpty())
            return;
        Request.Reset();
        TSharedPtr<FJsonObject> Result;
        bool OnDevice = false;
        FString Answer;
        if (OK && Reply && Reply->GetResponseCode() == 200 &&
            FJsonSerializer::Deserialize(TJsonReaderFactory<>::Create(Reply->GetContentAsString()), Result) &&
            Result.IsValid() && Result->TryGetBoolField(TEXT("local"), OnDevice) && OnDevice &&
            Result->TryGetStringField(TEXT("line"), Answer) && !Answer.IsEmpty())
        {
            bLiveReply = true;
            Caption = Answer;
            History.Add(Message(Team ? Speaker : TEXT("visitor"), Caption));
            if (History.Num() > 8)
                History.RemoveAt(0, History.Num() - 8);
            Conversations.Add(Speaker, MoveTemp(History));
            FString Gesture, Token;
            Result->TryGetStringField(TEXT("gesture"), Gesture);
            Result->TryGetStringField(TEXT("speech"), Token);
            SpeakReply(Token, Gesture);
        }
        else
        {
            bUnavailable = true;
            Caption = Local(TEXT("Spark is offline. Start the local game server to ask questions."),
                            TEXT("星火暂时离线，请启动本地游戏服务。"));
        }
        Refresh();
        FocusQuestion();
    });
    if (!Request->ProcessRequest())
    {
        Request.Reset();
        bUnavailable = true;
        Caption = Local(TEXT("Local service unavailable."), TEXT("本地服务不可用。"));
        Refresh();
        FocusQuestion();
    }
}

void AHackFlowsController::ShowSlide(int32 Page)
{
    if (!Screen)
        return;
    const auto& Slides = Guide->GetArrayField(TEXT("slides"));
    Slide = Page % Slides.Num();
    FString File = Slides[Slide]->AsString();
    if (auto* Pic =
            LoadObject<UTexture2D>(nullptr, *(TEXT("/Game/HackFlows/Textures/") + File + TEXT(".") + File)))
        Screen->SetTextureParameterValue(TEXT("Albedo"), Pic);
}

void AHackFlowsController::PlayerTick(float DeltaSeconds)
{
    Super::PlayerTick(DeltaSeconds);
    if (!View || !Guide.IsValid())
        return;
#if !UE_BUILD_SHIPPING
    if (CaptureStudy() || CaptureFilm())
        return;
#endif
    PumpVoice(false);
    const float Dt = FMath::Min(.1f, DeltaSeconds);
    Time += Dt;
    if (bPopulated)
        AnimatePeople(Dt);
    if (!Speaker.IsEmpty())
    {
        for (const auto& Pose : People)
        {
            if (Pose.Id != Speaker || !Pose.Head.IsValid())
                continue;
            const FVector Aim = Pose.Head->GetActorLocation() - FVector(0, 0, 11);
            const FRotator Facing =
                FMath::RInterpTo(View->GetActorRotation(), (Aim - Position).Rotation(), Dt, 6.f);
            CameraFocus(FVector::Distance(Position, Aim));
            SetView(Position, Facing,
                    FMath::FInterpTo(View->GetCameraComponent()->FieldOfView,
                                     FMath::Clamp(float(5350. / FVector::Dist(Position, Aim)), 35.f, 84.f), Dt,
                                     6.f));
        }
        return;
    }
    if (WasInputKeyJustPressed(EKeys::H))
    {
        bHidden = !bHidden;
        Refresh();
    }
    if (WasInputKeyJustPressed(EKeys::Home) || WasInputKeyJustPressed(EKeys::BackSpace))
    {
        MainMenu();
        return;
    }
    if (WasInputKeyJustPressed(EKeys::M))
        Mute();
    if (WasInputKeyJustPressed(EKeys::L))
        CycleLanguage();
    if (WasInputKeyJustPressed(EKeys::P) && TourTime < 0)
        TogglePeople();
    if (WasInputKeyJustPressed(EKeys::Q))
        CycleQuality();
    if (WasInputKeyJustPressed(EKeys::E))
        LaunchDemo();
    if (TourTime >= 0)
    {
        if (WasInputKeyJustPressed(EKeys::SpaceBar))
            EnterVenue(false);
        else
            TourFrame(Dt);
        return;
    }
    if (WasInputKeyJustPressed(EKeys::J))
    {
        LaunchJudge();
        return;
    }
    if (WasInputKeyJustPressed(EKeys::B))
        StageView();
    if (bTitle && WasInputKeyJustPressed(EKeys::V))
    {
        EnterLivingVenue();
        return;
    }
    if (WasInputKeyJustPressed(EKeys::O))
        EnterVenue(true);
    else if (WasInputKeyJustPressed(EKeys::Enter))
        EnterVenue(false);
    if (bTitle)
    {
        if (WasInputKeyJustPressed(EKeys::SpaceBar))
        {
            StartTour();
            return;
        }
        const float Drift = FMath::Sin(.13f * Time);
        Position = FVector(-369, -84 + 11 * Drift, 130.5 + Drift * 1.9);
        SetView(Position, (FVector(-99, 155, 120) - Position).Rotation(), 54.43f);
        return;
    }
    UpdateWalk(Dt);
    if (WasInputKeyJustPressed(EKeys::T))
        StartChat();
}

void AHackFlowsController::CameraFocus(float Depth)
{
    auto* Camera = View->GetCameraComponent();
    auto& PP = Camera->PostProcessSettings;
    Camera->SetPostProcessBlendWeight(1);
    PP.bOverride_DepthOfFieldFocalDistance = true;
    PP.DepthOfFieldFocalDistance = Depth;
    PP.bOverride_DepthOfFieldFstop = true;
    PP.DepthOfFieldFstop = bTitle ? 3.5f : 3.1f;
    PP.bOverride_DepthOfFieldSensorWidth = true;
    PP.DepthOfFieldSensorWidth = 36;
    PP.bOverride_VignetteIntensity = true;
    PP.VignetteIntensity = bTitle ? .31f : .2f;
    PP.bOverride_ColorContrast = true;
    PP.ColorContrast = FVector4(1, 1, 1, 1);
    PP.bOverride_ColorGain = true;
    PP.ColorGain = FVector4(1, 1, 1, 1);
    PP.bOverride_MotionBlurAmount = true;
    PP.MotionBlurAmount = TourTime >= 0 ? .17f : 0.f;
}

void AHackFlowsController::MainMenu()
{
    bTitle = true;
    bHidden = false;
    bShowMouseCursor = true;
    SetInputMode(FInputModeGameAndUI().SetLockMouseToViewportBehavior(EMouseLockMode::DoNotLock));
    Quiet();
    if (Room)
        Room->SetVolumeMultiplier(0);
    Nearest.Empty();
    Narrator.Empty();
    Caption.Empty();
    TourTime = -1;
    Conversations.Empty();
    CameraFocus(342);
    Refresh();
}

void AHackFlowsController::TogglePeople()
{
    bPopulated = !bPopulated;
    for (const auto& Actor : CastLayer)
        if (Actor.IsValid())
            Actor->SetActorHiddenInGame(!bPopulated);
    Nearest.Empty();
    if (Room)
        Room->SetVolumeMultiplier(bMuted || bTitle || !bPopulated ? 0.f : .11f);
    Refresh();
}

void AHackFlowsController::CycleQuality()
{
    Quality = (Quality + 1) % 3;
    const int32 Level = 3 - Quality;
    for (const TCHAR* Name :
         {TEXT("Shadow"), TEXT("Effects"), TEXT("Reflection"), TEXT("GlobalIllumination"), TEXT("PostProcess")})
        ConsoleCommand(*FString::Printf(TEXT("sg.%sQuality %d"), Name, Level), false);
    ConsoleCommand(Quality == 0   ? TEXT("r.ScreenPercentage 100")
                   : Quality == 1 ? TEXT("r.ScreenPercentage 78")
                                  : TEXT("r.ScreenPercentage 60"),
                   false);
    Refresh();
}

void AHackFlowsController::StageView()
{
    if (bTitle)
    {
        EnterVenue(false);
        Position = FVector(-68, 0, 165);
        Look = FRotator(4, 0, 0);
        ShowSlide(2);
    }
    else
        ShowSlide(Slide + 1);
}

void AHackFlowsController::Mute()
{
    bMuted = !bMuted;
    if (Room)
        Room->SetVolumeMultiplier(bMuted || !bPopulated || bTitle ? 0.f : .11f);
    if (bMuted)
        Quiet();
    Refresh();
}

void AHackFlowsController::CycleLanguage()
{
    bChinese = !bChinese;
    Refresh();
}

void AHackFlowsController::LaunchJudge()
{
    Quiet();
    const FString URL = Server + TEXT("/venue.html?judge=1&lang=") + Local(TEXT("en"), TEXT("zh"));
    FPlatformProcess::LaunchURL(*URL, nullptr, nullptr);
}

void AHackFlowsController::LaunchDemo()
{
    Quiet();
    FPlatformProcess::LaunchURL(*(Server + TEXT("/?from=venue")), nullptr, nullptr);
}

void AHackFlowsController::StartTour()
{
    EnterVenue(true);
    ShowSlide(0);
    TourCue = -1;
    TourTime = 0;
    TourFrame(0);
}

void AHackFlowsController::TourFrame(float Dt)
{
    TourTime += Dt;
    const float T = TourTime;
    if (T >= 20.5f)
    {
        EnterVenue(false);
        Position = FVector(-308, 24, 160);
        Look = FRotator(-11, 37, 0);
        return;
    }
    // Use the same camera path for the walkthrough and the frame sequence.
    // Cut only between landmarks. The final shot eases toward the laptop.
    auto Shot = [this, T](float From, float Until, FVector A, FVector B, FVector At, float Field, float Focus) {
        const float Alpha = FMath::Clamp((T - From) / (Until - From), 0.f, 1.f);
        Position = FMath::Lerp(A, B, Alpha);
        SetView(Position, (At - Position).Rotation(), Field);
        CameraFocus(Focus);
    };
    // An empty venue needs a different framing from the conversation close-ups.
    if (!bPopulated)
    {
        if (T < 2.2f)
            Shot(0, 2.2, {-5248, -1441, 166}, {-4880, -1400, 162}, {-3510, -1437, 303 - 27 * T}, 54.43, 0);
        else if (T < 4.0f)
            Shot(2.2, 4, {-3188, -1303, 158}, {-2942, -1297, 158}, {-1798, -1296, 147}, 70, 0);
        else if (T < 6.1f)
            Shot(4, 6.1, {-1954, -1068, 158}, {-1962, -806, 161}, {-2205, -164, 152}, 75, 0);
        else if (T < 9.6f)
            Shot(6.1, 9.6, {-1456, -17, 157}, {-958, 6, 154}, {1395, 127, 174}, 76, 0);
        else if (T < 12.5f)
            Shot(9.6, 12.5, {-341, -7, 144}, {-309, 89, 151}, {-61, 1175, 180}, 65, 0);
        else if (T < 15.5f)
            Shot(12.5, 15.5, {-710, -23, 149}, {-468, 2, 140}, {-133, 226, 109}, 54.43, 625 - 83 * (T - 12.5));
        else if (T < 18.1f)
            Shot(15.5, 18.1, {-400, -90, 138}, {-343, -46, 127}, {-108, 175, 115}, 54.43,
                 372 - 23 * (T - 15.5));
        else
            Shot(18.1, 20.5, {-270, 128, 139}, {-235, 164, 115}, {-171, 172, 87}, 54.43, 113 - 19 * (T - 18.1));
    }
    else if (T < 1.9f)
        Shot(0, 1.9, {-5248, -1444, 164}, {-4850, -1413, 161}, {-3510, -1435, 305 - 37 * T}, 55, 0);
    else if (T < 3.34f)
        Shot(1.9, 3.34, {-3143, -1300, 158}, {-2878, -1300, 158}, {-1800, -1296, 132}, 82, 0);
    else if (T < 4.94f)
        Shot(3.34, 4.94, {-1942, -1057, 161}, {-1942, -765, 161}, {-2195, -200, 162}, 84, 0);
    else if (T < 6.53f)
        Shot(4.94, 6.53, {-1638, -12, 152}, {-1325, -46, 137}, {520, 248, 159}, 80, 0);
    else if (T < 9.6f)
        Shot(6.53, 9.6, {-798, -9, 148}, {-326, 0, 136}, {-86, 192, 118}, 62, 740 - 150 * (T - 6.53));
    else if (T < 12.5f)
        Shot(9.6, 12.5, {-361, -39, 157}, {-324, -14, 152}, {-188, 256, 109}, 57, 337);
    else if (T < 15.5f)
        Shot(12.5, 15.5, {-223, 143, 124}, {-208, 162, 128}, {-75, 278, 115}, 49, 170);
    else if (T < 18.1f)
        Shot(15.5, 18.1, {-207, 162, 129}, {-219, 182, 132}, {-77, 341, 116}, 54, 201);
    else
        Shot(18.1, 20.5, {-247, 110, 124}, {-214, 170, 98}, {-175, 171, 90}, 60, 85 - 17 * (T - 18.1));
    const auto& Script = Guide->GetArrayField(TEXT("intro"));
    int32 Cue = -1;
    for (int32 I = 0; I < Script.Num(); ++I)
        if (T >= Script[I]->AsObject()->GetNumberField(TEXT("at")))
            Cue = I;
    if (Cue != TourCue && Cue >= 0)
    {
        TourCue = Cue;
        auto Line = Script[Cue]->AsObject();
        Narrator = Line->GetStringField(TEXT("id"));
        Caption = Line->GetStringField(bChinese ? TEXT("zh") : TEXT("en"));
        PlayTake(Narrator);
        Refresh();
    }
    if (T > 18.4f && !Caption.IsEmpty())
    {
        Caption.Empty();
        Narrator.Empty();
        Refresh();
    }
}
