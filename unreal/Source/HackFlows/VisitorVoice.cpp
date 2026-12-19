#include "HackFlows.h"
#include "VisitorPerformance.h"
#include "Components/AudioComponent.h"
#include "HttpModule.h"
#include "Interfaces/IHttpRequest.h"
#include "Interfaces/IHttpResponse.h"
#include "Kismet/GameplayStatics.h"
#include "Sound/SoundWaveProcedural.h"

#if WITH_DR_LIBS_MP3
THIRD_PARTY_INCLUDES_START
#include "dr_libs_mp3decoder.h"
THIRD_PARTY_INCLUDES_END
#endif

// The HTTP callback is not a game thread. Keep all UObjects, the decoder
// and playback on the game thread and only hand off bounded MP3 blocks.
struct FVisitorAudio
{
    TQueue<TArray<uint8>> Incoming;
    TArray<uint8> Pending;
    int64 Received = 0;
    int32 Rate = 0;
    FString Gesture;
    bool Started = false, Invalid = false;
#if WITH_DR_LIBS_MP3
    FMP3Decoder Decoder;
#endif

    void Receive(void* Data, int64& Size)
    {
        if (Size <= 0 || Size > 1000000 - Received)
        {
            Size = 0;
            return;
        }
        Received += Size;
        Incoming.Enqueue(TArray<uint8>(static_cast<const uint8*>(Data), int32(Size)));
    }

    void Decode(bool Complete, TArray<int16>& PCM)
    {
        TArray<uint8> Block;
        while (Incoming.Dequeue(Block))
            Pending.Append(Block);
#if WITH_DR_LIBS_MP3
        int32 At = 0;
        // Keep a complete frame in reserve, since HTTP boundaries very
        // rarely coincide with MP3 frame boundaries.
        while (!Invalid && Pending.Num() - At > (Complete ? 0 : 1152))
        {
            FMP3Decoder::FFrameInfo Info;
            float Frame[2304];
            const int32 Samples =
                Decoder.Decode(&Info, Frame, UE_ARRAY_COUNT(Frame), Pending.GetData() + At, Pending.Num() - At);
            if (Info.NumFrameBytes <= 0 || Info.NumFrameBytes > Pending.Num() - At)
                break;
            At += Info.NumFrameBytes;
            if (Samples <= 0)
                continue;
            if (Info.NumChannels != 1 || Samples > 1152 || Info.SampleRate < 16000 || Info.SampleRate > 48000 ||
                (Rate && Info.SampleRate != Rate))
            {
                Invalid = true;
                break;
            }
            Rate = Info.SampleRate;
            for (int32 I = 0; I < Samples; ++I)
                PCM.Add(int16(FMath::Clamp(Frame[I], -1.f, 1.f) * 32767.f));
        }
        if (At)
            Pending.RemoveAt(0, At, EAllowShrinking::No);
#endif
    }
};

namespace
{
bool ValidClipToken(const FString& Token)
{
    if (Token.IsEmpty() || Token.Len() > 128)
        return false;
    for (TCHAR C : Token)
        if (C > 127 || !(FChar::IsAlnum(C) || C == '_' || C == '-'))
            return false;
    return true;
}
} // namespace

void AHackFlowsController::Quiet()
{
    if (SpeechRequest)
    {
        SpeechRequest->OnProcessRequestComplete().Unbind();
        SpeechRequest->CancelRequest();
        SpeechRequest.Reset();
    }
    AudioStream.Reset();
    StreamingWave = nullptr;
    if (IsValid(Voice))
        Voice->Stop();
    Voice = nullptr;
    VoiceLevel = 0;
    for (const auto& Pose : People)
        if (Pose.Motion.IsValid())
            Pose.Motion->Interrupt();
}

void AHackFlowsController::Perform(USoundWave* Take, const FString& Gesture)
{
    const FString& Id = Speaker.IsEmpty() ? Narrator : Speaker;
    for (const auto& Pose : People)
    {
        if (Pose.Id == Id && Pose.Motion.IsValid())
            Pose.Motion->Speak(Gesture, Take ? Take->Duration : 0.f);
    }
    if (!Take || bMuted)
        return;
    Voice = UGameplayStatics::CreateSound2D(this, Take, .9f);
    if (!Voice)
        return;
    Voice->EnvelopeFollowerAttackTime = 12;
    Voice->EnvelopeFollowerReleaseTime = 66;
    Voice->OnAudioSingleEnvelopeValueNative.AddWeakLambda(
        this,
        [this](const UAudioComponent* Source, const USoundWave*, float Value)
        {
            if (Source == Voice)
                VoiceLevel = FMath::Clamp((Value - .015f) * 3.7f, 0.f, 1.f);
        });
    Voice->Play();
}

void AHackFlowsController::PumpVoice(bool Complete)
{
    if (!AudioStream)
        return;
    TArray<int16> PCM;
    AudioStream->Decode(Complete, PCM);
    if (!PCM.IsEmpty())
    {
        if (!StreamingWave)
        {
            StreamingWave = NewObject<USoundWaveProcedural>(this);
            StreamingWave->NumChannels = 1;
            StreamingWave->SetSampleRate(AudioStream->Rate);
            StreamingWave->Duration = INDEFINITELY_LOOPING_DURATION;
            StreamingWave->bLooping = false;
        }
        StreamingWave->QueueAudio(reinterpret_cast<const uint8*>(PCM.GetData()), PCM.Num() * sizeof(int16));
    }
    if (StreamingWave && !AudioStream->Started &&
        (Complete || StreamingWave->GetAvailableAudioByteCount() >= AudioStream->Rate * .24f))
    {
        AudioStream->Started = true;
        Perform(StreamingWave, AudioStream->Gesture);
        Refresh();
    }
    if (Complete)
    {
        if (!AudioStream->Started)
            Perform(nullptr, AudioStream->Gesture);
        else if (IsValid(Voice))
        {
            const float Remaining = StreamingWave->GetAvailableAudioByteCount() / (2.f * AudioStream->Rate);
            Voice->StopDelayed(Remaining + .10f);
        }
        AudioStream.Reset();
        StreamingWave = nullptr;
        Refresh();
    }
}

void AHackFlowsController::SpeakReply(const FString& Token, const FString& Gesture)
{
    if (bMuted || !ValidClipToken(Token))
    {
        Perform(nullptr, Gesture);
        return;
    }
    // Only fetch the opaque token issued by our own game server.
    SpeechRequest = FHttpModule::Get().CreateRequest();
    SpeechRequest->SetURL(Server + TEXT("/mission/venue-speech/") + Token);
    SpeechRequest->SetVerb(TEXT("GET"));
    SpeechRequest->SetHeader(TEXT("Origin"), Server);
    SpeechRequest->SetTimeout(30.f);
    AudioStream = MakeShared<FVisitorAudio, ESPMode::ThreadSafe>();
    AudioStream->Gesture = Gesture;
    const bool Streaming =
        SpeechRequest->SetResponseBodyReceiveStreamDelegateV2(FHttpRequestStreamDelegateV2::CreateLambda(
            [Buffer = AudioStream](void* Data, int64& Size) { Buffer->Receive(Data, Size); }));
    SpeechRequest->OnProcessRequestComplete().BindWeakLambda(
        this,
        [this, Streaming](FHttpRequestPtr Req, FHttpResponsePtr Reply, bool OK)
        {
            if (SpeechRequest != Req || Speaker.IsEmpty() || bMuted || !AudioStream)
                return;
            SpeechRequest.Reset();
            // Platforms without an HTTP stream delegate can still play the
            // already received response. Never request the same take twice.
            if (!Streaming && OK && Reply && Reply->GetResponseCode() == 200 &&
                Reply->GetContentType().StartsWith(TEXT("audio/mpeg")) &&
                Reply->GetContentLength() <= 1000000 && Reply->GetContent().Num() <= 1000000)
                AudioStream->Pending = Reply->GetContent();
            PumpVoice(true);
        });
    if (!SpeechRequest->ProcessRequest())
    {
        SpeechRequest.Reset();
        PumpVoice(true);
    }
}
