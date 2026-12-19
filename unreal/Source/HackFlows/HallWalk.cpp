#include "HallWalk.h"
#include "Algo/Reverse.h"

void FHallWalk::Start(int32 Slot)
{
    const double Side = Slot % 2 ? 1 : -1;
    TArray<FVector> Corners = {
        {-425, 56 * Side, 0},  {725, 56 * Side, 0},    {725, 1320 * Side, 0},  {15, 1320 * Side, 0},
        {15, 854 * Side, 0},   {-335, 854 * Side, 0},  {-335, 1320 * Side, 0}, {-866, 1320 * Side, 0},
        {-866, 952 * Side, 0}, {-1050, 952 * Side, 0}, {-1050, 56 * Side, 0},
    };
    if (Side < 0)
        Algo::Reverse(Corners.GetData() + 1, Corners.Num() - 1);
    Path.Reset();
    Length = 0;
    for (int32 I = 0; I < Corners.Num(); ++I)
    {
        const FVector At = Corners[I];
        const FVector Previous = Corners[(I + Corners.Num() - 1) % Corners.Num()];
        const FVector Next = Corners[(I + 1) % Corners.Num()];
        const FVector From = At + (Previous - At).GetSafeNormal() * 72;
        const FVector To = At + (Next - At).GetSafeNormal() * 72;
        // A quadratic bend keeps both the feet and the shoulder line moving
        // continuously through a corner, without cutting across a desk.
        for (int32 Step = 0; Step <= 6; ++Step)
        {
            const float T = Step / 6.f;
            const FVector Point = FMath::Lerp(FMath::Lerp(From, At, T), FMath::Lerp(At, To, T), T);
            if (!Path.IsEmpty())
                Length += FVector::Distance(Path.Last(), Point);
            Path.Add(Point);
        }
    }
    Length += FVector::Distance(Path.Last(), Path[0]);
    Travel = Length * (Slot / 2) / 6.f + (Slot % 2 ? 196.f : 72.f);
    Location = Along(Travel);
    Heading = (Along(Travel + 10) - Location).Rotation().Yaw;
    Pace = 100 + (Slot * 17) % 29;
    Dwell = Slot == 0 ? 1.4f : Slot * .105f;
    UntilPause = 490 + (Slot * 163) % 1090;
}

FVector FHallWalk::Along(float Distance) const
{
    double Remaining = FMath::Fmod(Distance, Length);
    for (int32 I = 0; I < Path.Num(); ++I)
    {
        const FVector& A = Path[I];
        const FVector& B = Path[(I + 1) % Path.Num()];
        const double Span = FVector::Distance(A, B);
        if (Remaining <= Span)
            return FMath::Lerp(A, B, Remaining / Span);
        Remaining -= Span;
    }
    return Path[0];
}

void FHallWalk::Update(float Dt, bool Talking, const FVector& Player, TConstArrayView<FVector> Crowd,
                       const FVector* OtherSpeaker)
{
    const FVector Forward = (Along(Travel + 28) - Location).GetSafeNormal2D();
    const float Aim = Talking ? (Player - Location).Rotation().Yaw : Forward.Rotation().Yaw;
    const float Delta = FMath::FindDeltaAngleDegrees(Heading, Aim);
    const float Turn = FMath::Clamp(Delta * (1.f - FMath::Exp(-7.f * Dt)), -137.f * Dt, 137.f * Dt);
    Heading = FRotator::NormalizeAxis(Heading + Turn);
    TurnRate = FMath::FInterpTo(TurnRate, Dt > 0 ? Turn / Dt : 0, Dt, 10.f);

    if (Talking)
        Dwell = .52f;
    else
        Dwell -= Dt;
    if (UntilPause <= 0 && !Talking)
    {
        Dwell = 1.3f + FMath::FRand() * 1.8f;
        UntilPause = 840 + FMath::FRand() * 1050;
    }
    float Limit = Dwell > 0 ? 0.f : Pace * (1.f - FMath::SmoothStep(19.f, 62.f, FMath::Abs(Delta)));
    auto Avoid = [&](const FVector& Point, float Radius)
    {
        const FVector Offset = (Point - Location).GetSafeNormal2D();
        const double Gap = FVector::Dist2D(Point, Location);
        if (Gap < 1 || Gap > Radius + 90 || FVector::DotProduct(Offset, Forward) < .15)
            return;
        const FVector ToPoint(Point.X - Location.X, Point.Y - Location.Y, 0);
        if (FMath::Abs(Forward.X * ToPoint.Y - Forward.Y * ToPoint.X) >= Radius)
            return;
        Limit = FMath::Min(Limit, FMath::Sqrt(2.f * 245.f * FMath::Max(0.f, float(Gap) - Radius)));
    };
    Avoid(Player, 52.f);
    for (const FVector& Other : Crowd)
        Avoid(Other, 72.f);
    if (!Talking && OtherSpeaker)
    {
        const FVector Eye(Player.X, Player.Y, 0);
        Avoid(FMath::ClosestPointOnSegment(Location, Eye, *OtherSpeaker), 61.f);
    }
    Speed = FMath::FInterpConstantTo(Speed, Limit, Dt, Limit < Speed ? 310.f : 190.f);
    const float Step = Speed * Dt;
    Travel += Step;
    UntilPause -= Step;
    Location = Along(Travel);
}
