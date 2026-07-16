"use client";

import React, { useState, useRef, useEffect } from "react";
import {
  Send,
  Bot,
  User,
  Trash2,
  AlertCircle,
  MessageSquare,
  Sparkles,
  ArrowRight,
  Loader2,
  Mic,
  MicOff,
  Volume2,
  VolumeX,
} from "lucide-react";

// SpeechRecognition interfaces for TypeScript strict checking
interface SpeechRecognitionEvent {
  resultIndex: number;
  results: {
    length: number;
    [index: number]: {
      isFinal: boolean;
      [index: number]: {
        transcript: string;
      };
    };
  };
}

interface SpeechRecognitionInstance {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onstart: () => void;
  onend: () => void;
  onerror: (event: { error: string }) => void;
  onresult: (event: SpeechRecognitionEvent) => void;
  start: () => void;
  stop: () => void;
}

type SpeechRecognitionConstructor = new () => SpeechRecognitionInstance;

// TypeScript global declarations for Web Speech API
declare global {
  interface Window {
    SpeechRecognition: SpeechRecognitionConstructor;
    webkitSpeechRecognition: SpeechRecognitionConstructor;
  }
}

interface Message {
  id: string;
  role: "user" | "assistant";
  content: string;
  timestamp: Date;
  detectedDialect?: string;
  isRagActive?: boolean;
}

export default function Home() {
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Voice States
  const [isListening, setIsListening] = useState(false);
  const [recognition, setRecognition] = useState<SpeechRecognitionInstance | null>(null);
  const [autoSpeak, setAutoSpeak] = useState(false);
  const [currentlySpeakingId, setCurrentlySpeakingId] = useState<string | null>(null);
  const [autoSendVoice, setAutoSendVoice] = useState(true);
  const [voiceTranscript, setVoiceTranscript] = useState("");

  const messagesEndRef = useRef<HTMLDivElement>(null);

  // References to avoid stale closures in SpeechRecognition event handler
  const handleSendRef = useRef<((e?: React.FormEvent, customText?: string) => Promise<void>) | null>(null);
  const autoSendVoiceRef = useRef(autoSendVoice);

  const samplePrompts = [
    "কেমন আছেন? আপনি কী করতে পারেন?",
    "বাংলাদেশের লোকশিল্প এবং গ্রামীণ ঐতিহ্য সম্পর্কে বলুন।",
    "সিলেটী ও চাটগাঁইয়া উপভাষার দুটি পরিচিত বাক্য বলুন।",
    "জলবায়ু পরিবর্তন মোকাবেলায় বাংলাদেশ কী কী পদক্ষেপ নিচ্ছে?",
  ];

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages, isLoading]);

  // Stop speaking when page changes or unmounts
  useEffect(() => {
    return () => {
      if (typeof window !== "undefined" && window.speechSynthesis) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  // Speech Recognition hook removed to initialize it dynamically on user click.
  // This satisfies mobile browser gesture trust constraints (iOS/Android).

  const handleSend = async (e?: React.FormEvent, customText?: string) => {
    if (e) e.preventDefault();

    const textToSend = customText || input.trim();
    if (!textToSend || isLoading) return;

    setError(null);
    setInput("");
    setVoiceTranscript(""); // Reset live recording overlay transcript

    // Stop speaking active voices on submit
    stopSpeaking();

    const newUserMessage: Message = {
      id: Math.random().toString(36).substring(7),
      role: "user",
      content: textToSend,
      timestamp: new Date(),
    };

    const updatedMessages = [...messages, newUserMessage];
    setMessages(updatedMessages);
    setIsLoading(true);

    try {
      const response = await fetch("/api/chat", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          messages: updatedMessages.map((m) => ({
            role: m.role,
            content: m.content,
          })),
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data.error ||
            "দুঃখিত, সার্ভারের সাথে যোগাযোগে সমস্যা হয়েছে। আবার চেষ্টা করুন।"
        );
      }

      const botMessageId = Math.random().toString(36).substring(7);
      const botReply = data.reply;

      setMessages((prev) => [
        ...prev,
        {
          id: botMessageId,
          role: "assistant",
          content: botReply,
          timestamp: new Date(),
          detectedDialect: data.detectedDialect,
          isRagActive: data.isRagActive,
        },
      ]);

      // Trigger automatic audio response read out if enabled
      if (autoSpeak) {
        speakText(botReply, botMessageId);
      }
    } catch (err) {
      console.error(err);
      const errorMessage =
        err instanceof Error
          ? err.message
          : "সার্ভারের সাথে সংযোগ স্থাপন করা যায়নি। অনুগ্রহ করে আপনার নেটওয়ার্ক চেক করুন।";
      setError(errorMessage);
    } finally {
      setIsLoading(false);
    }
  };

  // Keep handleSendRef and autoSendVoiceRef updated on every render
  handleSendRef.current = handleSend;
  autoSendVoiceRef.current = autoSendVoice;

  const toggleListening = () => {
    setError(null);

    if (isListening) {
      if (recognition) {
        try {
          recognition.stop();
        } catch (err) {
          console.error("Failed to stop recognition:", err);
        }
      }
      setIsListening(false);
      setVoiceTranscript(""); // Clear overlay transcript
      return;
    }

    // Initialize Speech Recognition dynamically on user click to ensure mobile trust
    if (typeof window !== "undefined") {
      const SpeechRecognition =
        window.SpeechRecognition || window.webkitSpeechRecognition;

      if (!SpeechRecognition) {
        alert(
          "দুঃখিত, আপনার ব্রাউজারে ভয়েস ইনপুট সমর্থিত নয়। অনুগ্রহ করে Google Chrome বা Safari ব্যবহার করুন।"
        );
        return;
      }

      try {
        const recog = new SpeechRecognition();
        recog.continuous = false;
        recog.interimResults = true; // Enable live real-time typing preview
        recog.lang = "bn-BD";

        recog.onstart = () => {
          setIsListening(true);
          setVoiceTranscript(""); // Clear previous transcript
        };

        recog.onend = () => {
          setIsListening(false);
        };

        recog.onerror = (event: { error: string }) => {
          console.error("Speech recognition error:", event.error);
          setIsListening(false);
          
          if (event.error === "not-allowed") {
            setError("ভয়েস ইনপুট ত্রুটি: মাইক্রোফোন অনুমতি দেওয়া হয়নি (Permission denied). অনুগ্রহ করে ব্রাউজার সেটিংস থেকে অনুমতি দিন।");
          } else if (event.error === "service-not-allowed") {
            setError("ভয়েস ইনপুট ত্রুটি: স্পিচ সার্ভিস অনুমতি দেয়নি। অনুগ্রহ করে আপনার Google App (Android) বা Safari (iOS) মাইক্রোফোন পারমিশন চেক করুন।");
          } else if (event.error === "no-speech") {
            console.log("No speech detected.");
          } else {
            setError(`ভয়েস ইনপুট ত্রুটি: ${event.error}`);
          }
        };

        recog.onresult = (event: SpeechRecognitionEvent) => {
          let interimTranscript = "";
          let finalTranscript = "";
          let isFinal = false;

          for (let i = event.resultIndex; i < event.results.length; ++i) {
            if (event.results[i].isFinal) {
              finalTranscript += event.results[i][0].transcript;
              isFinal = true;
            } else {
              interimTranscript += event.results[i][0].transcript;
            }
          }

          const transcript = (finalTranscript || interimTranscript).trim();
          if (transcript) {
            setVoiceTranscript(transcript); // Set live visual feedback state
            setInput(transcript);
            
            // Auto-send ONLY when the result is marked final
            if (isFinal && autoSendVoiceRef.current && handleSendRef.current) {
              handleSendRef.current(undefined, transcript);
            }
          }
        };

        setRecognition(recog);
        recog.start();
      } catch (err) {
        console.error("Failed to start speech recognition:", err);
        setError(
          err instanceof Error
            ? `ভয়েস চালু করা যায়নি: ${err.message}`
            : "ভয়েস চালু করা যায়নি।"
        );
      }
    }
  };

  const speakText = (text: string, messageId: string) => {
    if (typeof window === "undefined" || !window.speechSynthesis) {
      alert("দুঃখিত, আপনার ব্রাউজারে ভয়েস আউটপুট সমর্থিত নয়।");
      return;
    }

    // Stop speaking if clicking the active speaking message bubble
    if (currentlySpeakingId === messageId) {
      window.speechSynthesis.cancel();
      setCurrentlySpeakingId(null);
      return;
    }

    // Stop any current reading
    window.speechSynthesis.cancel();

    // Strip Markdown notations and formatting for cleaner synthesis
    const cleanText = text
      .replace(/[*#_`~\[\]\(\)]/g, "")
      .replace(/[-+]/g, " ")
      .trim();

    const utterance = new SpeechSynthesisUtterance(cleanText);
    utterance.lang = "bn-BD"; // Set spoken language to Bangla

    // Attempt to locate a native Bangla locale voice inside the system
    const voices = window.speechSynthesis.getVoices();
    const bnVoice = voices.find(
      (v) =>
        v.lang.includes("bn-BD") ||
        v.lang.includes("bn-IN") ||
        v.lang.startsWith("bn")
    );
    if (bnVoice) {
      utterance.voice = bnVoice;
    }

    utterance.onend = () => {
      setCurrentlySpeakingId(null);
    };

    utterance.onerror = (e) => {
      console.error("Speech synthesis execution error:", e);
      setCurrentlySpeakingId(null);
    };

    setCurrentlySpeakingId(messageId);
    window.speechSynthesis.speak(utterance);
  };

  const stopSpeaking = () => {
    if (typeof window !== "undefined" && window.speechSynthesis) {
      window.speechSynthesis.cancel();
      setCurrentlySpeakingId(null);
    }
  };

  const clearChat = () => {
    if (confirm("আপনি কি নিশ্চিত যে সম্পূর্ণ চ্যাট মুছে ফেলতে চান?")) {
      stopSpeaking();
      setMessages([]);
      setError(null);
    }
  };

  return (
    <div className="relative flex flex-col h-[100dvh] overflow-hidden bg-slate-950">
      {/* Background Glow effects */}
      <div className="absolute top-[-10%] left-[-10%] w-[50%] h-[50%] rounded-full bg-indigo-900/10 blur-[120px] pointer-events-none" />
      <div className="absolute bottom-[-10%] right-[-10%] w-[50%] h-[50%] rounded-full bg-purple-900/10 blur-[120px] pointer-events-none" />

      {/* Navigation Header */}
      <header className="sticky top-0 z-50 flex items-center justify-between w-full px-3 py-3 md:px-8 md:py-4 glass-nav">
        <div className="flex items-center gap-2 sm:gap-3 min-w-0">
          <div className="flex items-center justify-center w-8 h-8 sm:w-10 sm:h-10 rounded-lg sm:rounded-xl bg-gradient-to-tr from-indigo-500 via-purple-500 to-pink-500 shadow-lg shadow-indigo-500/20 shrink-0">
            <Bot className="w-4 h-4 sm:w-5 sm:h-5 text-white" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 flex-wrap">
              <h1 className="text-sm sm:text-lg font-bold tracking-tight text-transparent bg-clip-text bg-gradient-to-r from-indigo-200 via-purple-100 to-pink-200 truncate">
                DialectSathi
              </h1>
              <span className="hidden sm:inline-flex px-1.5 py-0.5 text-[9px] sm:text-[10px] font-semibold text-indigo-300 rounded-full bg-indigo-500/10 border border-indigo-500/25 shrink-0">
                Phase 3
              </span>
            </div>
            <p className="text-[9px] sm:text-[11px] text-slate-400 flex items-center gap-1 sm:gap-1.5 truncate mt-0.5">
              <span className="w-1 h-1 sm:w-1.5 sm:h-1.5 rounded-full bg-green-500 animate-pulse shrink-0" />
              উপভাষা-সচেতন ও ভয়েস চ্যাট
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
          {/* Auto-Send Voice Toggle Button */}
          <button
            onClick={() => setAutoSendVoice(!autoSendVoice)}
            className={`flex items-center gap-1.5 p-2 sm:px-3 sm:py-2 text-xs font-semibold transition-all duration-200 rounded-lg border ${
              autoSendVoice
                ? "bg-purple-500/10 border-purple-500/35 text-purple-300"
                : "bg-transparent border-slate-800 text-slate-400 hover:text-slate-200 hover:bg-slate-800/40"
            }`}
            title="অন থাকলে ভয়েস রেকর্ড শেষ হওয়া মাত্রই চ্যাটে চলে যাবে"
          >
            <Mic className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            <span className="hidden sm:inline">
              অটো-সেন্ড: {autoSendVoice ? "অন" : "অফ"}
            </span>
          </button>

          {/* Auto-Speak Toggle Button */}
          <button
            onClick={() => {
              if (autoSpeak) stopSpeaking();
              setAutoSpeak(!autoSpeak);
            }}
            className={`flex items-center gap-1.5 p-2 sm:px-3 sm:py-2 text-xs font-semibold transition-all duration-200 rounded-lg border ${
              autoSpeak
                ? "bg-indigo-500/10 border-indigo-500/35 text-indigo-300"
                : "bg-transparent border-slate-800 text-slate-400 hover:text-slate-200 hover:bg-slate-800/40"
            }`}
            title="অন করলে এআই এর প্রতিটি উত্তর স্বয়ংক্রিয়ভাবে পড়া হবে"
          >
            {autoSpeak ? (
              <Volume2 className="w-3.5 h-3.5 sm:w-4 sm:h-4 animate-bounce" />
            ) : (
              <VolumeX className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            )}
            <span className="hidden sm:inline">
              অডিও প্লে: {autoSpeak ? "অন" : "অফ"}
            </span>
          </button>

          {messages.length > 0 && (
            <button
              onClick={clearChat}
              className="flex items-center gap-1.5 p-2 sm:px-3 sm:py-2 text-xs font-medium transition-all duration-200 rounded-lg text-slate-400 hover:text-red-400 hover:bg-red-500/10 border border-transparent hover:border-red-500/20"
              title="চ্যাট পরিষ্কার করুন"
            >
              <Trash2 className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
              <span className="hidden sm:inline">মুছে ফেলুন</span>
            </button>
          )}
        </div>
      </header>

      {/* Main Content Area */}
      <main className="flex-1 overflow-y-auto px-4 py-6 md:px-8 space-y-6">
        {messages.length === 0 ? (
          /* Welcome View */
          <div className="flex flex-col items-center justify-center max-w-2xl min-h-[70vh] mx-auto text-center space-y-8">
            <div className="space-y-4">
              <div className="inline-flex p-3 rounded-2xl bg-indigo-500/5 border border-indigo-500/10 mb-2">
                <Sparkles className="w-8 h-8 text-indigo-400 animate-pulse" />
              </div>
              <h2 className="text-3xl font-extrabold tracking-tight text-white md:text-4xl">
                আসসালামু আলাইকুম! আমি{" "}
                <span className="text-transparent bg-clip-text bg-gradient-to-r from-indigo-400 via-purple-400 to-pink-400">
                  ডায়ালেক্টসাথী
                </span>
              </h2>
              <p className="text-base text-slate-400 max-w-md mx-auto leading-relaxed">
                আমি আপনার সাথে শুদ্ধ প্রমিত বাংলা এবং বিভিন্ন আঞ্চলিক উপভাষায় চ্যাট
                করতে ও কথা বলতে পারি। নিচের প্রম্পটে ক্লিক করে শুরু করুন অথবা টাইপ
                করুন।
              </p>
            </div>

            {/* Quick Starter Grid */}
            <div className="grid w-full grid-cols-1 gap-4 sm:grid-cols-2 text-left mt-2">
              {samplePrompts.map((prompt, index) => (
                <button
                  key={index}
                  onClick={() => handleSend(undefined, prompt)}
                  className="flex items-start justify-between p-4 transition-all duration-300 rounded-xl glass-card hover:bg-slate-800/60 group text-slate-300 hover:text-white"
                >
                  <span className="text-sm font-medium pr-4 leading-relaxed">
                    {prompt}
                  </span>
                  <ArrowRight className="w-4 h-4 mt-1 text-slate-500 transition-transform duration-200 group-hover:translate-x-1 group-hover:text-indigo-400 shrink-0" />
                </button>
              ))}
            </div>
          </div>
        ) : (
          /* Chat Message List */
          <div className="max-w-3xl mx-auto space-y-6">
            {messages.map((message) => {
              const isUser = message.role === "user";
              return (
                <div
                  key={message.id}
                  className={`flex items-start gap-3.5 ${
                    isUser ? "justify-end" : "justify-start"
                  }`}
                >
                  {/* Icon wrapper for Assistant */}
                  {!isUser && (
                    <div className="flex items-center justify-center w-8 h-8 rounded-lg bg-indigo-500/10 border border-indigo-500/20 text-indigo-400 shrink-0">
                      <Bot className="w-4 h-4" />
                    </div>
                  )}

                  {/* Message Bubble */}
                  <div
                    className={`flex flex-col space-y-1 max-w-[82%] sm:max-w-[75%] ${
                      isUser ? "items-end" : "items-start"
                    }`}
                  >
                    <div
                      className={`px-4 py-3 rounded-2xl text-sm leading-relaxed whitespace-pre-wrap ${
                        isUser
                          ? "bg-gradient-to-tr from-indigo-600 to-purple-600 text-white rounded-tr-none shadow-md shadow-indigo-600/10"
                          : "glass-chat text-slate-100 rounded-tl-none"
                      }`}
                    >
                      {message.content}
                    </div>

                    {/* RAG Match and Audio Speaker Controls */}
                    {!isUser && (
                      <div className="flex flex-wrap items-center gap-2 mt-1">
                        {message.detectedDialect &&
                          message.detectedDialect !== "standard" && (
                            <div className="flex items-center gap-1.5 px-2 py-0.5 text-[10px] font-semibold text-indigo-300 rounded-full bg-indigo-500/10 border border-indigo-500/20">
                              <Sparkles className="w-3 h-3 text-indigo-400 animate-pulse" />
                              <span>
                                উপভাষা:{" "}
                                {message.detectedDialect === "sylheti"
                                  ? "সিলেটি (Sylheti)"
                                  : message.detectedDialect === "chittagonian"
                                  ? "চাটগাঁইয়া (Chittagonian)"
                                  : message.detectedDialect === "noakhali"
                                  ? "নোয়াখালী (Noakhali)"
                                  : message.detectedDialect === "barisal"
                                  ? "বরিশাল (Barisal)"
                                  : message.detectedDialect === "rangpuri"
                                  ? "রংপুরী (Rangpuri)"
                                  : message.detectedDialect}{" "}
                                {message.isRagActive && "• DB RAG সক্রিয়"}
                              </span>
                            </div>
                          )}

                        {/* Read out loud audio button */}
                        <button
                          onClick={() => speakText(message.content, message.id)}
                          className={`flex items-center justify-center p-1 rounded transition-colors ${
                            currentlySpeakingId === message.id
                              ? "text-indigo-400 bg-indigo-500/10"
                              : "text-slate-500 hover:text-slate-300 hover:bg-slate-800/40"
                          }`}
                          title={
                            currentlySpeakingId === message.id
                              ? "অডিও বন্ধ করুন"
                              : "স্পিকারে শুনুন"
                          }
                        >
                          {currentlySpeakingId === message.id ? (
                            <VolumeX className="w-3.5 h-3.5 animate-pulse" />
                          ) : (
                            <Volume2 className="w-3.5 h-3.5" />
                          )}
                        </button>
                      </div>
                    )}

                    <span className="text-[10px] text-slate-500 px-1">
                      {message.timestamp.toLocaleTimeString([], {
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </span>
                  </div>

                  {/* Icon wrapper for User */}
                  {isUser && (
                    <div className="flex items-center justify-center w-8 h-8 rounded-lg bg-purple-500/10 border border-purple-500/20 text-purple-400 shrink-0">
                      <User className="w-4 h-4" />
                    </div>
                  )}
                </div>
              );
            })}

            {/* Loading Indicator */}
            {isLoading && (
              <div className="flex items-start gap-3.5 justify-start">
                <div className="flex items-center justify-center w-8 h-8 rounded-lg bg-indigo-500/10 border border-indigo-500/20 text-indigo-400 shrink-0">
                  <Bot className="w-4 h-4" />
                </div>
                <div className="flex flex-col space-y-1">
                  <div className="flex items-center gap-1.5 px-4 py-3.5 rounded-2xl rounded-tl-none glass-chat">
                    <span className="w-2.5 h-2.5 bg-indigo-400/80 rounded-full animate-bounce [animation-delay:-0.3s]" />
                    <span className="w-2.5 h-2.5 bg-indigo-400/80 rounded-full animate-bounce [animation-delay:-0.15s]" />
                    <span className="w-2.5 h-2.5 bg-indigo-400/80 rounded-full animate-bounce" />
                  </div>
                </div>
              </div>
            )}

            {/* Error Banner inside message list */}
            {error && (
              <div className="flex items-center gap-3 p-4 rounded-xl border border-red-500/20 bg-red-950/20 text-red-300">
                <AlertCircle className="w-5 h-5 shrink-0 text-red-400" />
                <div className="text-sm">{error}</div>
              </div>
            )}

            <div ref={messagesEndRef} />
          </div>
        )}
      </main>

      {/* Input Form Footer */}
      <footer className="sticky bottom-0 z-40 w-full px-4 pb-3 md:pb-6 pt-2 bg-gradient-to-t from-slate-950 via-slate-950 to-transparent">
        <div className="max-w-3xl mx-auto">
          {/* Smartphone-centric active recording overlay waves */}
          {(isListening || voiceTranscript) && (
            <div className="flex flex-col items-center justify-center gap-2.5 p-4 mb-2.5 bg-indigo-500/10 border border-indigo-500/20 backdrop-blur-md rounded-2xl shadow-xl shadow-indigo-500/5 transition-all duration-300">
              {isListening && (
                <div className="flex items-center gap-1.5 justify-center">
                  <span className="w-1 h-3 bg-indigo-400 rounded-full animate-bounce [animation-delay:-0.4s]" />
                  <span className="w-1 h-5 bg-indigo-500 rounded-full animate-bounce [animation-delay:-0.2s]" />
                  <span className="w-1 h-4 bg-indigo-400 rounded-full animate-bounce [animation-delay:-0.3s]" />
                  <span className="w-1 h-6 bg-indigo-500 rounded-full animate-bounce [animation-delay:-0.1s]" />
                  <span className="w-1 h-3 bg-indigo-400 rounded-full animate-bounce" />
                  <span className="text-xs font-semibold text-indigo-300 ml-1.5 animate-pulse">আমি শুনছি, বলুন...</span>
                </div>
              )}
              {voiceTranscript && (
                <div className="text-sm font-medium text-slate-100 bg-slate-900/60 py-1.5 px-3.5 rounded-xl border border-slate-800/80 max-w-full text-center animate-fade-in break-words italic">
                  “{voiceTranscript}”
                </div>
              )}
            </div>
          )}
          <form
            onSubmit={handleSend}
            className="flex gap-2 items-center"
          >
          {/* Voice input mic toggle */}
          <button
            type="button"
            onClick={toggleListening}
            className={`flex items-center justify-center w-12 h-12 rounded-xl border transition-all duration-200 shrink-0 ${
              isListening
                ? "bg-red-500/20 border-red-500 text-red-400 animate-pulse shadow-lg shadow-red-500/10"
                : "bg-slate-900/90 border-slate-800 text-slate-400 hover:text-indigo-400 hover:border-indigo-500/50"
            }`}
            title={isListening ? "রেকর্ডিং বন্ধ করুন" : "ভয়েস ইনপুট দিন"}
          >
            {isListening ? (
              <MicOff className="w-5 h-5" />
            ) : (
              <Mic className="w-5 h-5" />
            )}
          </button>

          <div className="relative flex-1 flex items-center">
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={
                isListening ? "বলুন, আমি শুনছি..." : "এখানে বাংলায় বার্তা লিখুন..."
              }
              disabled={isLoading}
              className={`w-full pl-4 pr-12 py-3.5 rounded-xl border text-sm bg-slate-900/90 text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/50 focus:border-indigo-500 transition-all duration-300 disabled:opacity-70 ${
                isListening ? "border-red-500/35 ring-2 ring-red-500/20" : "border-slate-800"
              }`}
            />
            <div className="absolute right-3">
              {isLoading ? (
                <Loader2 className="w-5 h-5 text-indigo-400 animate-spin" />
              ) : (
                <MessageSquare className="w-5 h-5 text-slate-500" />
              )}
            </div>
          </div>

          <button
            type="submit"
            disabled={!input.trim() || isLoading}
            className="flex items-center justify-center w-12 h-12 rounded-xl bg-gradient-to-tr from-indigo-500 to-purple-600 text-white shadow-lg hover:brightness-110 active:scale-95 transition-all duration-200 disabled:opacity-50 disabled:pointer-events-none disabled:shadow-none shrink-0"
          >
            <Send className="w-5 h-5" />
          </button>
          </form>
        </div>
      </footer>
    </div>
  );
}
