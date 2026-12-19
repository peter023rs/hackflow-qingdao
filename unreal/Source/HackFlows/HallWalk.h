#pragma once

#include "CoreMinimal.h"

// Two lanes pass the centre aisle, turn behind the final row, cross an
// exhibition aisle and return along the outside wall. Distances are in cm.
struct FHallWalk
{
    void Start(int32 Slot);
    void Update(float Dt, bool Talking, const FVector& Player, TConstArrayView<FVector> Crowd,
                const FVector* OtherSpeaker);

    FVector Location = FVector::ZeroVector;
    float Heading = 0, Speed = 0, Travel = 0, TurnRate = 0;

  private:
    FVector Along(float Distance) const;
    TArray<FVector> Path;
    float Length = 0, Pace = 0, Dwell = 0, UntilPause = 0;
};
