#include "VisitorPerformance.h"
#include "Animation/AnimationPoseData.h"
#include "Animation/AnimSequence.h"
#include "Animation/AttributesRuntime.h"
#include "Components/StaticMeshComponent.h"
#include "Engine/SkeletalMesh.h"
#include "Engine/Texture2D.h"
#include "Materials/MaterialInstanceDynamic.h"

namespace
{
const FString Folder = TEXT("/Game/Movement/Performance/attendee/SkeletalMeshes/attendee");

UTexture* FindBadge(const UStaticMeshComponent* Original)
{
    for (int32 Slot = 0; Slot < Original->GetNumMaterials(); ++Slot)
    {
        UTexture* Texture = nullptr;
        const UMaterialInterface* Material = Original->GetMaterial(Slot);
        if (Material && Material->GetTextureParameterValue(FName(TEXT("Albedo")), Texture))
        {
            const UTexture2D* Card = Cast<UTexture2D>(Texture);
            if (Card && Card->GetSizeX() == 192 && Card->GetSizeY() == 256)
                return Texture;
        }
    }
    return nullptr;
}
} // namespace

bool UVisitorPerformance::Bind(UStaticMeshComponent* Original, const FLinearColor& Coat, bool Seated,
                               int32 Seed)
{
    USkeletalMesh* Skin = LoadObject<USkeletalMesh>(nullptr, *Folder);
    UMaterialInterface* Fabric =
        LoadObject<UMaterialInterface>(nullptr, TEXT("/Game/Movement/M_Visitor.M_Visitor"));
    if (!Skin || !Fabric)
        return false;

    bSitting = Seated;
    bStroll = Seed % 3 == 0;
    bAlternate = Seed % 2 != 0;
    Offset = Seed * 1.713f;
    for (const TCHAR* Label :
         {TEXT("Idle"), TEXT("Listen"), TEXT("Walk"), TEXT("Stroll"), TEXT("TurnLeft"), TEXT("TurnRight"),
          TEXT("Wave"), TEXT("Nod"), TEXT("Point"), TEXT("Talk"), TEXT("Explain"), TEXT("Seated"),
          TEXT("SeatedListen"), TEXT("SeatedWave"), TEXT("SeatedNod"), TEXT("SeatedPoint"), TEXT("SeatedTalk")})
    {
        if (FStringView(Label).StartsWith(TEXT("Seated")) != bSitting)
            continue;
        UAnimSequence* Clip = LoadObject<UAnimSequence>(nullptr, *(Folder + Label));
        if (!Clip || Clip->GetSkeleton() != Skin->GetSkeleton() || Clip->GetPlayLength() <= 0)
            return false;
        Actions.Add(FName(Label), Clip);
    }

    SetupAttachment(Original);
    SetRelativeRotation(FRotator(0, 90, 0)); // glTF forward (-Y) to the venue's +X.
    SetSkinnedAssetAndUpdate(Skin);
    SetCollisionEnabled(ECollisionEnabled::NoCollision);
    SetBoundsScale(1.35f);
    RegisterComponent();
    if (!RequiredBones.IsValid() || BoneSpaceTransforms.Num() == 0)
        return false;
    const FLinearColor Base = FLinearColor::FromSRGBColor(FColor(161, 69, 96));
    for (int32 Slot = 0; Slot < GetNumMaterials(); ++Slot)
    {
        UMaterialInstanceDynamic* Mat = CreateDynamicMaterialInstance(Slot, Fabric);
        const FName Name = Skin->GetMaterials()[Slot].MaterialSlotName;
        if (Name == TEXT("Shell"))
        {
            Mat->SetVectorParameterValue(TEXT("Tint"),
                                         FLinearColor(Coat.R / Base.R, Coat.G / Base.G, Coat.B / Base.B));
        }
        else if (Name == TEXT("Credential"))
        {
            if (UTexture* Badge = FindBadge(Original))
                Mat->SetTextureParameterValue(TEXT("Albedo"), Badge);
            Mat->SetScalarParameterValue(TEXT("Weave"), .45f);
        }
    }
    Original->SetVisibility(false, false);
    Original->SetCollisionEnabled(ECollisionEnabled::NoCollision);
    Original->SetCastShadow(false);
    Pose(0, 0, 0, 0, 0, false);
    return true;
}

void UVisitorPerformance::Speak(const FString& Gesture, float Duration)
{
    FString Action = Gesture == TEXT("wave")    ? TEXT("Wave")
                     : Gesture == TEXT("point") ? TEXT("Point")
                     : Gesture == TEXT("nod")   ? TEXT("Nod")
                     : !bSitting && bAlternate  ? TEXT("Explain")
                                                : TEXT("Talk");
    if (bSitting)
        Action = TEXT("Seated") + Action;
    Current = FName(*Action);
    const float Natural = Actions.FindChecked(Current)->GetPlayLength();
    Length = Duration > 0 ? FMath::Clamp(Duration, Natural * .78f, Natural * 1.14f) : Natural;
    Age = Weight = 0;
    bReleasing = false;
    bAlternate = !bAlternate;
}

void UVisitorPerformance::Interrupt()
{
    bReleasing = true;
}

void UVisitorPerformance::Sample(FName Action, float Seconds, float Blend, bool Loop)
{
    if (Blend < .0001f)
        return;
    const UAnimSequence* Sequence = Actions.FindChecked(Action);
    const double End = Sequence->GetPlayLength();
    const double At = Loop ? FMath::Fmod(double(Seconds), End) : FMath::Clamp(double(Seconds), 0., End);
    FMemMark Mark(FMemStack::Get());
    FCompactPose Local;
    Local.SetBoneContainer(&RequiredBones);
    Local.ResetToRefPose();
    FBlendedCurve Curve;
    Curve.InitFrom(RequiredBones);
    UE::Anim::FStackAttributeContainer Attributes;
    FAnimationPoseData Data(Local, Curve, Attributes);
    Sequence->GetAnimationPose(Data, FAnimExtractContext(At));
    for (FCompactPoseBoneIndex Index : Local.ForEachBoneIndex())
    {
        const int32 MeshIndex = RequiredBones.MakeMeshPoseIndex(Index).GetInt();
        FTransform& Bone = BoneSpaceTransforms[MeshIndex];
        if (Blend >= .9999f)
            Bone = Local[Index];
        else
            Bone.BlendWith(Local[Index], Blend);
    }
}

void UVisitorPerformance::Pose(float Dt, float Time, float Travel, float Speed, float Turn, bool Listening)
{
    const float Clock = Time + Offset;
    Attention = FMath::FInterpTo(Attention, Listening ? 1.f : 0.f, Dt, 6.f);
    Sample(bSitting ? TEXT("Seated") : TEXT("Idle"), Clock, 1);
    Sample(bSitting ? TEXT("SeatedListen") : TEXT("Listen"), Clock, Attention);

    if (!Current.IsNone())
    {
        if (bReleasing)
            Weight *= FMath::Exp(-11.f * Dt);
        else
        {
            Age += Dt;
            Weight = FMath::SmoothStep(0.f, .2f, Age) * (1 - FMath::SmoothStep(.82f, 1.f, Age / Length));
        }
        Sample(Current, Age / Length * Actions.FindChecked(Current)->GetPlayLength(), Weight, false);
        if (Age >= Length || (bReleasing && Weight < .001f))
            Current = NAME_None;
    }

    if (!bSitting)
    {
        // Use ground distance as the clip clock. Pausing or changing speed
        // cannot advance a planted shoe through a second stride.
        const FName Gait = bStroll ? TEXT("Stroll") : TEXT("Walk");
        const float Movement = FMath::SmoothStep(4.f, 90.f, Speed);
        const float Pivot = FMath::Clamp(FMath::Abs(Turn) / 125.f, 0.f, 1.f);
        TurnPhase = FMath::Fmod(TurnPhase + FMath::Abs(Turn) * Dt / 90.f, 1.f);
        Sample(Turn < 0 ? TEXT("TurnLeft") : TEXT("TurnRight"), TurnPhase * 1.2f, Pivot);
        Sample(Gait, Travel / (bStroll ? 113.f : 122.f) * Actions.FindChecked(Gait)->GetPlayLength(), Movement);
    }
    MarkRefreshTransformDirty();
    RefreshBoneTransforms();
}

FTransform UVisitorPerformance::Portrait() const
{
    const FTransform Joint = GetSocketTransform(TEXT("Head"));
    const FQuat Facing = Joint.GetRotation() * FRotator(0, -90, 0).Quaternion();
    return FTransform(Facing, Joint.TransformPosition(FVector(0, -1.5, 4.1)));
}
