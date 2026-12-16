import { useMicVAD } from "@ricky0123/vad-react";
import axios from "axios";
import { Button } from "./ui/button";
import { BACKEND_URL } from "@/lib/config";
import toWav from "audiobuffer-to-wav";
import { useEffect, useRef, useState } from "react";
type VoiceState = "aiResponse" | "userResponse" | "waiting";

const InterviewSession = ({ interviewId }: { interviewId: string }) => {
  const [voiceState, setVoicestate] = useState<VoiceState>("aiResponse");
  const [isInterviewStarted, setIsInterviewStarted] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const audioRef = useRef<HTMLAudioElement>(null);
  const socketRef = useRef<WebSocket | null>(null);
  const collectedAudio = useRef<Blob[]>([]);
  const utteranceRef = useRef<SpeechSynthesisUtterance | null>(null);
  const silenceTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const startInterview = () => {
    setIsLoading(true);
    socketRef.current = new WebSocket("ws://localhost:8080");
    console.log("socket connected");

    socketRef.current.onerror = () => {
      console.error("WebSocket error");
      setIsLoading(false);
    };

    socketRef.current.onopen = async () => {
      setIsLoading(false);
      setIsInterviewStarted(true);
      setVoicestate("waiting");
      //   try {
      //     const filename = await axios.get(`${BACKEND_URL}/api/v1/user/firstAud`);
      //     const audio = filename.data;
      //     const audioUrl = `${BACKEND_URL}/audio/${audio}`;
      //     if (!audioRef.current) {
      //       console.error("❌ audioRef.current is NULL");
      //       return;
      //     }
      //     if (audioRef.current) {
      //       audioRef.current.src = audioUrl;
      //       audioRef.current.play().catch((err) => {
      //         console.error("Audio playback failed:", err);
      //       });
      //     }
      //   } catch (error) {
      //     console.error("Something is wrong in getting 1st audio");
      //   }
    };
    // socketRef.current.onmessage = (event) => {
    //   try {
    //     const data = JSON.parse(event.data);
    //     console.log("WebSocket message received:", data);
    //     const utterance = new SpeechSynthesisUtterance(data.message);
    //      speechSynthesis.speak(utterance);
    //     utterance.onend = async () => {
    //       console.log("AI finished speaking");
    //       try {
    //         await vad.start();
    //         console.log("VAD started");
    //       } catch (error) {
    //         console.error("VAD failed to start:", error);
    //       }
    //     };

    //     // if (data.type === "audio") {
    //     //   console.log("Received audio file:", data.filename);
    //     //   // Play the audio file
    //     //   const audioUrl = `${BACKEND_URL}/audio/${data.filename}`;
    //     //   console.log("Audio URL:", audioUrl);
    //     //   if (!audioRef.current) {
    //     //     console.error("audioRef.current is NULL");
    //     //     return;
    //     //   }
    //     //   if (audioRef.current) {
    //     //     audioRef.current.src = audioUrl;
    //     //     audioRef.current.play().catch((err) => {
    //     //       console.error("Audio playback failed:", err);
    //     //     });
    //     //   }
    //     // }
    //   } catch (e) {
    //     console.log("Received non-JSON message:", event.data);
    //   }
    // };
    socketRef.current.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);
        console.log("WebSocket message received:", data);

        vad.pause();
        setVoicestate("aiResponse");

        const utterance = new SpeechSynthesisUtterance(data.message);
        utteranceRef.current = utterance;

        utterance.onend = async () => {
          setVoicestate("userResponse");
          try {
            await vad.start();
          } catch (error) {
            console.error("VAD failed to start:", error);
          }
        };
        utterance.onerror = (e) => console.error("TTS error:", e);

        window.speechSynthesis.cancel(); // clear anything stuck in the queue
        window.speechSynthesis.speak(utterance);
      } catch (e) {
        console.log("Received non-JSON message:", event.data);
      }
    };
    return () => {
      socketRef.current = null;
    };
  };

  const vad = useMicVAD({
    onnxWASMBasePath:
      "https://cdn.jsdelivr.net/npm/onnxruntime-web@1.22.0/dist/",
    baseAssetPath:
      "https://cdn.jsdelivr.net/npm/@ricky0123/vad-web@0.0.27/dist/",
    onSpeechStart: async () => {
      if (silenceTimer.current) {
        clearTimeout(silenceTimer.current);
        silenceTimer.current = null;
      }
      if (voiceState == "aiResponse") return;
      console.log("🗣️ SPEECH DETECTED");
      //    const stream = await navigator.mediaDevices.getUserMedia({
      //         audio: true
      //     });

      //     const mediaRecorder = new MediaRecorder(stream);

      //     mediaRecorder.ondataavailable = (event)=>{
      //         chunks.current.push(event.data)
      //     }
      console.log("Recording started");
      console.log(vad);
    },
    onSpeechEnd: async (audio) => {
      const formData = new FormData();
      const audioContext = new AudioContext();
      const sample = new Float32Array(audio);
      const audioBuffer = audioContext.createBuffer(1, audio.length, 16000);
      audioBuffer.copyToChannel(sample, 0);
      const wavArrayBuffer = toWav(audioBuffer);
      const arrayBuffer = audio.slice().buffer;
      const wavBlob = new Blob([wavArrayBuffer], {
        type: "audio/wav",
      });
      collectedAudio.current.push(wavBlob);

      const finalBlob = new Blob(collectedAudio.current, {
        type: "audio/wav",
      });
      silenceTimer.current = setTimeout(() => {
        socketRef.current?.send(finalBlob);
        collectedAudio.current = [];
        console.log("📤 Sent audio to backend");
        setVoicestate("waiting");
      }, 5000);
      // console.log(wavBlob)
      // formData.append("blob",wavBlob)
      // const res = await axios.post(`${BACKEND_URL}/api/v1/user/blob`,formData,{
      //     headers:{
      //   "Content-Type" : "multipart/form-data"
      //      }
      // })
      // if(res.status){
      //     console.log(res.data.message);
      // }

      // const audioBlob = new Blob(chunks.current,{
      //     type: "audio/webm",
      // })
      // const formData = new FormData();
      // formData.append("blob",audioBlob)
      // const data = await axios.post(`${BACKEND_URL}/api/v1/user/blob`,{formData},{
      //     headers:{
      //         "Content-Type": "multipart/form-Data"
      //     }
      // })
      // chunks.current = []
    },
  });
  return (
    <div>
      <audio
        ref={audioRef}
        onPlay={() => {
          vad.pause();
          console.log(`Voice state at onplay -> ${voiceState}`);
        }}
        onEnded={async () => {
          console.log("🤖 AI finished speaking");
          console.log("🎤 Starting VAD...");
          try {
            await vad.start();
            console.log("✅ VAD started successfully");
          } catch (error) {
            console.error("❌ VAD start failed:", error);
          }
        }}
      />
      {!isInterviewStarted ? (
        <div className="h-screen grid flex justify-center items-center grid-cols-2 bg-indigo-200">
          <div className="ml-20">
            <div className="font-bold text-4xl">
              Practice interviews with AI. <br /> Get interview-ready.
            </div>
            <div className="mt-4">
            <span className="font-semibold">Prepare for real-world interviews with your personal AI interviewer. Answer role-specific questions,build confidence, and get instant AI-powered feedback to improve your skills and land your dream job.</span>
            </div>
            <div className="mt-10">
            <Button
              className="bg-indigo-600"
              onClick={() => {
                startInterview();
                vad.pause();
                setVoicestate("userResponse");
              }}
              disabled={isLoading}
            >
              {isLoading ? (
                <div className="flex items-center gap-2">
                  <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                  <span>Connecting...</span>
                </div>
              ) : (
                "Start an AI interview"
              )}
            </Button>
            </div>
          </div>
          <div>
            <img className="h-100px w-xl  mx-3" src="/public/voxHire.png" alt="AI interviewer"/>
          </div>
        </div>
      ) : (
        <div className="h-screen bg-gray-900 flex flex-col items-center justify-center p-8">
          <div className="text-center mb-8">
            <h1 className="text-4xl font-bold text-white mb-2">AI Interview Session</h1>
            <p className="text-gray-400">
              {voiceState === "aiResponse" ? "AI is speaking..." : voiceState === "waiting" ? "AI is thinking..." : "Your turn to speak"}
            </p>
          </div>
          <div className="bg-gray-800 rounded-xl p-8 max-w-2xl w-full">
            <div className="flex items-center justify-center mb-6">
              {voiceState === "aiResponse" ? (
                <div className="flex gap-2">
                  {[...Array(5)].map((_, i) => (
                    <div
                      key={i}
                      className="w-3 h-12 bg-blue-500 rounded-full animate-bounce"
                      style={{ animationDelay: `${i * 100}ms` }}
                    ></div>
                  ))}
                </div>
              ) : voiceState === "waiting" ? (
                <div className="flex gap-2">
                  {[...Array(3)].map((_, i) => (
                    <div
                      key={i}
                      className="w-4 h-4 bg-yellow-500 rounded-full animate-bounce"
                      style={{ animationDelay: `${i * 150}ms` }}
                    ></div>
                  ))}
                </div>
              ) : (
                <div className="w-16 h-16 bg-green-500 rounded-full animate-pulse"></div>
              )}
            </div>
            <div className="text-center">
              <p className="text-white text-lg mb-4">
                {voiceState === "aiResponse" ? "Listening to AI response" : voiceState === "waiting" ? "Waiting for AI response..." : "Please answer the question"}
              </p>
              <Button
                className="bg-red-600 hover:bg-red-700"
                onClick={() => {
                  setIsInterviewStarted(false);
                  socketRef.current?.close();
                  window.speechSynthesis.cancel();
                  vad.pause();
                  if (audioRef.current) {
                    audioRef.current.pause();
                    audioRef.current.currentTime = 0;
                  }
                  if (silenceTimer.current) {
                    clearTimeout(silenceTimer.current);
                    silenceTimer.current = null;
                  }
                }}
              >
                End Interview
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default InterviewSession;
