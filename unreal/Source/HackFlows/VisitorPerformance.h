#pragma once

#include "CoreMinimal.h"
#include "Components/PoseableMeshComponent.h"
#include "VisitorPerformance.generated.h"

class UAnimSequence;
class UStaticMeshComponent;

// Uses one shared skeletal mesh and the map's individual animated portrait.
UCLASS()
class UVisitorPerformance : public UPoseableMeshComponent
{
    GENERATED_BODY()

  public:
    bool Bind(UStaticMeshComponent* Original, const FLinearColor& Coat, bool Seated, int32 Seed);
    void Speak(const FString& Gesture, float Duration);
    void Interrupt();
    void Pose(float Dt, float Time, float Travel, float Speed, float Turn, bool Listening);
    FTransform Portrait() const;

  private:
    UPROPERTY() TMap<FName, TObjectPtr<UAnimSequence>> Actions;
    void Sample(FName Action, float Seconds, float Weight, bool Loop = true);
    bool bSitting = false, bStroll = false, bAlternate = false;
    float Offset = 0, Attention = 0, Age = 0, Length = 0, Weight = 0, TurnPhase = 0;
    FName Current = NAME_None;
    bool bReleasing = false;
};
