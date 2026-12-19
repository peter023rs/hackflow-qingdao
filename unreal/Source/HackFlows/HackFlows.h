#pragma once

#include "CoreMinimal.h"
#include "GameFramework/GameModeBase.h"
#include "GameFramework/PlayerController.h"
#include "HallWalk.h"
#include "HackFlows.generated.h"

class ACameraActor;
class SEditableTextBox;
class UAudioComponent;
class STextBlock;
class FJsonObject;
class FJsonValue;
class IHttpRequest;
class UVisitorPerformance;
class USoundWave;
class USoundWaveProcedural;
struct FVisitorAudio;

UCLASS()
class AHackFlowsGameMode : public AGameModeBase
{
    GENERATED_BODY()

  public:
    AHackFlowsGameMode();
};

struct FDelegatePose
{
    FString Id;
    TWeakObjectPtr<AActor> Body;
    TWeakObjectPtr<AActor> Head;
    TWeakObjectPtr<UVisitorPerformance> Motion;
    FHallWalk Walk;
    float Yaw = 0.f;
    bool bStanding = false;
    float Phase = 0.f;
    TWeakObjectPtr<UMaterialInstanceDynamic> Skin;
};

UCLASS()
class AHackFlowsController : public APlayerController
{
    GENERATED_BODY()

  public:
    virtual void BeginPlay() override;
    virtual void EndPlay(const EEndPlayReason::Type Reason) override;
    virtual void PlayerTick(float DeltaSeconds) override;

  private:
#if !UE_BUILD_SHIPPING
    bool CaptureStudy();
    int32 StudyIndex = 0, StudyFrames = 0;
    bool CaptureFilm();
#endif
    void CreateOverlay();
    void MainMenu();
    void StartTour();
    void TourFrame(float Dt);
    void CameraFocus(float DistanceCm);
    void LaunchDemo();
    void LaunchJudge();
    void CycleLanguage();
    void Mute();
    void StageView();
    void SetView(const FVector& Eye, const FRotator& Rotation, float Field);
    void EnterVenue(bool Outside);
    void EnterLivingVenue();
    void UpdateWalk(float Dt);
    void AnimatePeople(float Dt);
    void TogglePeople();
    void CycleQuality();
    int32 Quality = 0;
    bool bPopulated = false;
    // Anchors are the two jambs of the accessible entrance, in hinge space.
    TWeakObjectPtr<AActor> ArrivalLeft, ArrivalRight, IndoorPanorama;
    double DoorAngle = -1.;
    TArray<TWeakObjectPtr<AActor>> CastLayer;
    void StartChat();
    void Ask(const FString& Question);
    void StopChat();
    void ShowSlide(int32 Page);
    void PlayTake(const FString& Cue);
    void Quiet();
    void Perform(USoundWave* Take, const FString& Gesture);
    void SpeakReply(const FString& Token, const FString& Gesture);
    void PumpVoice(bool Complete);
    static const FString Server;
    bool IsOpen(const FVector& Point) const;
    FString Name(const FString& Id) const;
    FString Local(const TCHAR* En, const TCHAR* Zh) const;
    void Refresh();
    void FocusQuestion();

    UPROPERTY() TObjectPtr<ACameraActor> View;
    UPROPERTY() TObjectPtr<UAudioComponent> Voice;
    UPROPERTY() TObjectPtr<UAudioComponent> Room;
    UPROPERTY() TObjectPtr<UMaterialInstanceDynamic> Screen;

    TSharedPtr<SWidget> Overlay, Menu, Hud;
    TSharedPtr<STextBlock> Heading;
    TSharedPtr<STextBlock> Subtitle;
    TSharedPtr<STextBlock> Controls;
    TSharedPtr<SEditableTextBox> QuestionBox;
    TSharedPtr<FJsonObject> Guide;
    TSharedPtr<IHttpRequest, ESPMode::ThreadSafe> Request, SpeechRequest;
    TSharedPtr<FVisitorAudio, ESPMode::ThreadSafe> AudioStream;
    UPROPERTY() TObjectPtr<USoundWaveProcedural> StreamingWave;
    TArray<FDelegatePose> People;
    TArray<FVector4> Floor, Barriers;
    TMap<FString, TArray<TSharedPtr<FJsonValue>>> Conversations;
    FVector Position = FVector::ZeroVector;
    FRotator Look = FRotator::ZeroRotator;
    FString Nearest, Speaker, Caption;
    float Time = 0, Distance = 0, VoiceLevel = 0;
    int32 Slide = 0;
    float TourTime = -1;
    int32 TourCue = -1;
    FString Narrator;
    bool bHidden = false, bUnavailable = false;
    bool bTitle = true, bChinese = false, bMuted = false, bLiveReply = false;
};
