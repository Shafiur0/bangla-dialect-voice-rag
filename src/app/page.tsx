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
  Copy,
  Check,
  Plus,
  X,
  Shield,
  Edit2,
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

interface ContributedPhrase {
  id: number;
  district: string;
  standard_bangla: string;
  dialect_text: string;
  dialect_family: string;
  context_notes: string | null;
  source: string;
  created_at: string;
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

  // Masterpiece additions states
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Contribution Modal States
  const [isContribOpen, setIsContribOpen] = useState(false);
  const [contribDistrict, setContribDistrict] = useState("Sylhet");
  const [contribFamily, setContribFamily] = useState("sylheti");
  const [contribStandard, setContribStandard] = useState("");
  const [contribDialect, setContribDialect] = useState("");
  const [contribNotes, setContribNotes] = useState("");
  const [contribStatus, setContribStatus] = useState<{ type: "success" | "error"; msg: string } | null>(null);
  const [isContribLoading, setIsContribLoading] = useState(false);

  // Admin Moderation States
  const [isAdminOpen, setIsAdminOpen] = useState(false);
  const [adminPasscode, setAdminPasscode] = useState("");
  const [isAdminVerified, setIsAdminVerified] = useState(false);
  const [adminQueue, setAdminQueue] = useState<ContributedPhrase[]>([]);
  const [adminStatus, setAdminStatus] = useState<{ type: "success" | "error"; msg: string } | null>(null);
  const [isAdminLoading, setIsLoadingAdmin] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);

  // Edit fields inside moderation
  const [editDistrict, setEditDistrict] = useState("");
  const [editStandard, setEditStandard] = useState("");
  const [editDialect, setEditDialect] = useState("");
  const [editNotes, setEditNotes] = useState("");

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

  const copyToClipboard = (text: string, messageId: string) => {
    if (typeof window !== "undefined" && navigator.clipboard) {
      navigator.clipboard.writeText(text);
      setCopiedId(messageId);
      setTimeout(() => setCopiedId(null), 2000);
    }
  };

  const renderMessageContent = (content: string) => {
    if (!content) return null;
    const parts = content.split(/(```[\s\S]*?```)/g);

    return parts.map((part, index) => {
      if (part.startsWith("```") && part.endsWith("```")) {
        const lines = part.slice(3, -3).trim().split("\n");
        const possibleLang = lines[0].trim();
        const isKnownLang = ["javascript", "typescript", "python", "html", "css", "sql", "json", "bash", "sh"].includes(possibleLang.toLowerCase());
        const code = isKnownLang ? lines.slice(1).join("\n") : lines.join("\n");

        return (
          <pre key={index} className="bg-slate-950/80 p-3.5 my-2.5 rounded-xl border border-slate-800/80 text-xs font-mono overflow-x-auto text-slate-200 shadow-inner">
            <code>{code}</code>
          </pre>
        );
      }

      const lines = part.split("\n");
      return lines.map((line, lineIdx) => {
        const isListItem = line.trim().startsWith("- ") || line.trim().startsWith("* ");
        const cleanLine = isListItem ? line.trim().substring(2) : line;

        const lineParts = cleanLine.split(/(\*\*.*?\*\*|`.*?`)/g);
        const renderedSpan = lineParts.map((subPart, subIdx) => {
          if (subPart.startsWith("**") && subPart.endsWith("**")) {
            return <strong key={subIdx} className="font-bold text-white">{subPart.slice(2, -2)}</strong>;
          }
          if (subPart.startsWith("`") && subPart.endsWith("`")) {
            return <code key={subIdx} className="bg-slate-900/80 px-1.5 py-0.5 rounded text-xs font-mono border border-slate-800 text-indigo-300">{subPart.slice(1, -1)}</code>;
          }
          return subPart;
        });

        if (isListItem) {
          return (
            <ul key={`${index}-${lineIdx}`} className="list-disc list-inside ml-4 my-1 text-slate-300">
              <li>{renderedSpan}</li>
            </ul>
          );
        }

        return (
          <p key={`${index}-${lineIdx}`} className="min-h-[1.2rem] my-0.5">
            {renderedSpan}
          </p>
        );
      });
    });
  };

  const handleContribSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!contribStandard.trim() || !contribDialect.trim()) {
      setContribStatus({ type: "error", msg: "সবগুলো ঘর পূরণ করা আবশ্যক।" });
      return;
    }

    setIsContribLoading(true);
    setContribStatus(null);
    try {
      const response = await fetch("/api/contrib", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          district: contribDistrict,
          standard_bangla: contribStandard,
          dialect_text: contribDialect,
          dialect_family: contribFamily,
          context_notes: contribNotes,
        }),
      });

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || "Failed to submit phrase.");
      }

      setContribStatus({ type: "success", msg: data.message });
      setContribStandard("");
      setContribDialect("");
      setContribNotes("");
    } catch (err) {
      const errorMsg = err instanceof Error ? err.message : "Failed to submit contribution.";
      setContribStatus({ type: "error", msg: errorMsg });
    } finally {
      setIsContribLoading(false);
    }
  };

  const fetchAdminQueue = async (pass?: string) => {
    const code = pass || adminPasscode;
    if (!code) return;
    setIsLoadingAdmin(true);
    setAdminStatus(null);
    try {
      const response = await fetch("/api/admin", {
        headers: {
          "x-admin-passcode": code,
        },
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || "Failed to fetch admin queue.");
      }
      setAdminQueue(data.phrases || []);
      setIsAdminVerified(true);
    } catch (err) {
      const errorMsg = err instanceof Error ? err.message : "Failed to fetch admin queue.";
      setAdminStatus({ type: "error", msg: errorMsg });
    } finally {
      setIsLoadingAdmin(false);
    }
  };

  const handleAdminAction = async (id: number, action: "verify" | "delete") => {
    setIsLoadingAdmin(true);
    setAdminStatus(null);
    try {
      interface AdminActionPayload {
        id: number;
        action: "verify" | "delete";
        edited_district?: string;
        edited_standard?: string;
        edited_dialect?: string;
        edited_notes?: string;
      }
      const payload: AdminActionPayload = { id, action };
      if (action === "verify" && editingId === id) {
        payload.edited_district = editDistrict;
        payload.edited_standard = editStandard;
        payload.edited_dialect = editDialect;
        payload.edited_notes = editNotes;
      }

      const response = await fetch("/api/admin", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-admin-passcode": adminPasscode,
        },
        body: JSON.stringify(payload),
      });

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || "API error during moderation.");
      }

      setAdminStatus({ type: "success", msg: data.message });
      setEditingId(null);
      fetchAdminQueue();
    } catch (err) {
      const errorMsg = err instanceof Error ? err.message : "API error occurred.";
      setAdminStatus({ type: "error", msg: errorMsg });
    } finally {
      setIsLoadingAdmin(false);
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

          {/* Contribute Button */}
          <button
            onClick={() => setIsContribOpen(true)}
            className="flex items-center gap-1.5 p-2 sm:px-3 sm:py-2 text-xs font-semibold transition-all duration-200 rounded-lg border bg-emerald-500/10 border-emerald-500/35 text-emerald-300 hover:bg-emerald-500/20"
            title="আপনার এলাকার উপভাষা ডাটাবাসে অবদান রাখুন"
          >
            <Plus className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            <span className="hidden sm:inline">অবদান</span>
          </button>

          {/* Admin Moderation Button */}
          <button
            onClick={() => {
              if (isAdminOpen) {
                setIsAdminOpen(false);
              } else {
                setIsAdminOpen(true);
                if (isAdminVerified) fetchAdminQueue();
              }
            }}
            className={`flex items-center gap-1.5 p-2 sm:px-3 sm:py-2 text-xs font-semibold transition-all duration-200 rounded-lg border ${
              isAdminOpen || isAdminVerified
                ? "bg-amber-500/10 border-amber-500/35 text-amber-300"
                : "bg-transparent border-slate-800 text-slate-400 hover:text-slate-200 hover:bg-slate-800/40"
            }`}
            title="অবদানসমূহ যাচাই করুন"
          >
            <Shield className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            <span className="hidden sm:inline">রিভিউ</span>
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
        {isAdminOpen ? (
          /* Admin Review Workspace */
          <div className="max-w-3xl mx-auto space-y-6 animate-fade-in">
            <div className="flex items-center justify-between border-b border-slate-800 pb-4">
              <div className="flex items-center gap-2">
                <Shield className="w-5 h-5 text-amber-400" />
                <h2 className="text-xl font-bold text-white">উপভাষা অবদানসমূহ পর্যালোচনা (Review Queue)</h2>
              </div>
              <button
                onClick={() => setIsAdminOpen(false)}
                className="p-1 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {!isAdminVerified ? (
              /* Passcode Verification Card */
              <div className="glass-card p-6 rounded-2xl max-w-md mx-auto space-y-4 mt-8">
                <h3 className="text-sm font-semibold text-slate-300 font-bold">এডমিন পাসকোড দিন (Admin Verification)</h3>
                <div className="flex gap-2">
                  <input
                    type="password"
                    placeholder="পাসকোড লিখুন..."
                    value={adminPasscode}
                    onChange={(e) => setAdminPasscode(e.target.value)}
                    className="flex-1 px-3 py-2 text-sm bg-slate-900 border border-slate-800 rounded-xl text-white focus:outline-none focus:border-indigo-500"
                  />
                  <button
                    onClick={() => fetchAdminQueue()}
                    disabled={isAdminLoading}
                    className="px-4 py-2 text-sm bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl font-semibold disabled:opacity-50"
                  >
                    {isAdminLoading ? "যাচাই হচ্ছে..." : "যাচাই করুন"}
                  </button>
                </div>
                {adminStatus && (
                  <div className={`text-xs ${adminStatus.type === "error" ? "text-red-400" : "text-emerald-400"}`}>
                    {adminStatus.msg}
                  </div>
                )}
              </div>
            ) : (
              /* Queue Review List */
              <div className="space-y-4">
                {adminStatus && (
                  <div className={`p-3.5 rounded-xl border text-sm ${
                    adminStatus.type === "error" 
                      ? "border-red-500/20 bg-red-950/20 text-red-300" 
                      : "border-emerald-500/20 bg-emerald-950/20 text-emerald-300"
                  }`}>
                    {adminStatus.msg}
                  </div>
                )}

                {adminQueue.length === 0 ? (
                  <div className="text-center py-12 text-slate-500 text-sm">
                    কোনো নতুন অবদান পর্যালোচনার অপেক্ষায় নেই! 🎉
                  </div>
                ) : (
                  adminQueue.map((item) => (
                    <div key={item.id} className="glass-card p-5 rounded-2xl space-y-4 border border-slate-800/80">
                      {editingId === item.id ? (
                        /* Edit Form Fields */
                        <div className="space-y-3">
                          <div className="grid grid-cols-2 gap-3">
                            <div>
                              <label className="text-[10px] text-slate-400 block mb-1">জেলা (District)</label>
                              <input
                                type="text"
                                value={editDistrict}
                                onChange={(e) => setEditDistrict(e.target.value)}
                                className="w-full px-3 py-1.5 text-xs bg-slate-900 border border-slate-800 rounded-lg text-white"
                              />
                            </div>
                            <div>
                              <label className="text-[10px] text-slate-400 block mb-1">উপভাষা শ্রেণী</label>
                              <input
                                type="text"
                                disabled
                                value={editDistrict.toLowerCase().includes("sylhet") ? "sylheti" : editDistrict.toLowerCase().includes("chittagong") ? "chittagonian" : editDistrict.toLowerCase().includes("noakhali") ? "noakhali" : "sylheti"}
                                className="w-full px-3 py-1.5 text-xs bg-slate-950 border border-slate-900 rounded-lg text-slate-500"
                              />
                            </div>
                          </div>
                          <div>
                            <label className="text-[10px] text-slate-400 block mb-1">প্রমিত বাংলা</label>
                            <input
                              type="text"
                              value={editStandard}
                              onChange={(e) => setEditStandard(e.target.value)}
                              className="w-full px-3 py-1.5 text-xs bg-slate-900 border border-slate-800 rounded-lg text-white"
                            />
                          </div>
                          <div>
                            <label className="text-[10px] text-slate-400 block mb-1">আঞ্চলিক রূপ</label>
                            <input
                              type="text"
                              value={editDialect}
                              onChange={(e) => setEditDialect(e.target.value)}
                              className="w-full px-3 py-1.5 text-xs bg-slate-900 border border-slate-800 rounded-lg text-white"
                            />
                          </div>
                          <div>
                            <label className="text-[10px] text-slate-400 block mb-1">প্রসঙ্গ/টীকা</label>
                            <input
                              type="text"
                              value={editNotes}
                              onChange={(e) => setEditNotes(e.target.value)}
                              className="w-full px-3 py-1.5 text-xs bg-slate-900 border border-slate-800 rounded-lg text-white"
                            />
                          </div>
                          <div className="flex gap-2 justify-end pt-2">
                            <button
                              onClick={() => setEditingId(null)}
                              className="px-3 py-1 text-xs border border-slate-700 text-slate-300 rounded-lg"
                            >
                              বাতিল
                            </button>
                            <button
                              onClick={() => handleAdminAction(item.id, "verify")}
                              disabled={isAdminLoading}
                              className="px-3 py-1 text-xs bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg font-semibold"
                            >
                              সংরক্ষণ ও অনুমোদন
                            </button>
                          </div>
                        </div>
                      ) : (
                        /* Normal Detail Display */
                        <div>
                          <div className="flex justify-between items-start gap-4 flex-wrap border-b border-slate-800/40 pb-2 mb-3">
                            <div className="flex gap-2 items-center">
                              <span className="px-2 py-0.5 text-[9px] font-semibold text-indigo-300 rounded bg-indigo-500/10 border border-indigo-500/20">
                                {item.district} ({item.dialect_family})
                              </span>
                              <span className="text-[9px] text-slate-500 font-mono">উৎস: {item.source}</span>
                            </div>
                            <span className="text-[9px] text-slate-500 font-mono">জমা: {new Date(item.created_at).toLocaleDateString()}</span>
                          </div>
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            <div>
                              <p className="text-[10px] text-slate-500">প্রমিত বাংলা (Standard Translation):</p>
                              <p className="text-sm font-semibold text-white mt-0.5">“{item.standard_bangla}”</p>
                            </div>
                            <div>
                              <p className="text-[10px] text-slate-500">আঞ্চলিক উচ্চারণ/শব্দ (Dialect Text):</p>
                              <p className="text-sm font-semibold text-emerald-400 mt-0.5">“{item.dialect_text}”</p>
                            </div>
                          </div>
                          {item.context_notes && (
                            <div className="mt-2.5 text-xs text-slate-400 bg-slate-950/40 p-2.5 rounded-xl border border-slate-800/40">
                              <span className="font-semibold text-slate-300 text-[10px] block">প্রসঙ্গ ও টীকা:</span>
                              {item.context_notes}
                            </div>
                          )}
                          <div className="flex justify-end gap-2.5 pt-4 border-t border-slate-800/40 mt-4">
                            <button
                              onClick={() => {
                                setEditingId(item.id);
                                setEditDistrict(item.district);
                                setEditStandard(item.standard_bangla);
                                setEditDialect(item.dialect_text);
                                setEditNotes(item.context_notes || "");
                              }}
                              className="flex items-center gap-1 px-3 py-1.5 text-xs border border-slate-700 text-slate-300 hover:text-white rounded-xl hover:bg-slate-800/50"
                            >
                              <Edit2 className="w-3.5 h-3.5" />
                              এডিট
                            </button>
                            <button
                              onClick={() => handleAdminAction(item.id, "delete")}
                              disabled={isAdminLoading}
                              className="px-3 py-1.5 text-xs border border-red-500/20 text-red-400 hover:text-red-300 rounded-xl hover:bg-red-500/10"
                            >
                              বাতিল (Reject)
                            </button>
                            <button
                              onClick={() => handleAdminAction(item.id, "verify")}
                              disabled={isAdminLoading}
                              className="px-3 py-1.5 text-xs bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl font-semibold"
                            >
                              অনুমোদন (Approve)
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  ))
                )}
              </div>
            )}
          </div>
        ) : messages.length === 0 ? (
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
                      className={`px-4 py-3 rounded-2xl text-sm leading-relaxed ${
                        isUser
                          ? "bg-gradient-to-tr from-indigo-600 to-purple-600 text-white rounded-tr-none shadow-md shadow-indigo-600/10"
                          : "glass-chat text-slate-100 rounded-tl-none"
                      }`}
                    >
                      {renderMessageContent(message.content)}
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

                        {/* Copy to clipboard button */}
                        <button
                          onClick={() => copyToClipboard(message.content, message.id)}
                          className={`flex items-center justify-center p-1 rounded transition-colors ${
                            copiedId === message.id
                              ? "text-emerald-400 bg-emerald-500/10"
                              : "text-slate-500 hover:text-slate-300 hover:bg-slate-800/40"
                          }`}
                          title="বার্তা কপি করুন"
                        >
                          {copiedId === message.id ? (
                            <Check className="w-3.5 h-3.5" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                        </button>
                      </div>
                    )}

                    <span className="text-[10px] text-slate-500 px-1 font-mono">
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
          {/* Bot speaking active pulse visualizer */}
          {currentlySpeakingId && (
            <div className="flex items-center justify-center gap-2 py-2 mb-2.5 bg-indigo-500/10 border border-indigo-500/20 backdrop-blur-md rounded-2xl shadow-xl shadow-indigo-500/5 transition-all duration-300">
              <span className="w-1 h-3.5 bg-indigo-500 rounded-full animate-bounce [animation-delay:-0.4s]" />
              <span className="w-1 h-5 bg-indigo-400 rounded-full animate-bounce [animation-delay:-0.2s]" />
              <span className="w-1.5 h-1.5 bg-indigo-300 rounded-full animate-ping" />
              <span className="w-1 h-5 bg-indigo-400 rounded-full animate-bounce [animation-delay:-0.1s]" />
              <span className="w-1 h-3.5 bg-indigo-500 rounded-full animate-bounce" />
              <span className="text-xs font-semibold text-indigo-300 ml-1.5 animate-pulse">এআই উত্তরটি পড়ছে...</span>
            </div>
          )}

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

      {/* Community Contribution Modal */}
      {isContribOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm animate-fade-in animate-duration-200">
          <div className="glass-card w-full max-w-md p-6 rounded-2xl shadow-2xl shadow-indigo-500/5 border border-slate-800/90 space-y-4">
            <div className="flex justify-between items-center border-b border-slate-800/60 pb-3">
              <div className="flex items-center gap-2 text-emerald-400">
                <Sparkles className="w-5 h-5 text-emerald-400 animate-pulse" />
                <h3 className="text-lg font-bold text-white">উপভাষা শব্দ অবদান রাখুন</h3>
              </div>
              <button
                onClick={() => {
                  setIsContribOpen(false);
                  setContribStatus(null);
                }}
                className="p-1 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {contribStatus && (
              <div className={`p-3 rounded-xl border text-xs leading-relaxed ${
                contribStatus.type === "error" 
                  ? "border-red-500/20 bg-red-950/20 text-red-300" 
                  : "border-emerald-500/20 bg-emerald-950/20 text-emerald-300"
              }`}>
                {contribStatus.msg}
              </div>
            )}

            <form onSubmit={handleContribSubmit} className="space-y-4">
              <div>
                <label className="text-xs text-slate-400 block mb-1">জেলা / অঞ্চল (District Region)</label>
                <select
                  value={contribDistrict}
                  onChange={(e) => {
                    const dist = e.target.value;
                    setContribDistrict(dist);
                    const family = dist === "Sylhet" ? "sylheti" 
                                 : dist === "Chittagong" ? "chittagonian"
                                 : dist === "Noakhali" ? "noakhali"
                                 : dist === "Barisal" ? "barisal"
                                 : "rangpuri";
                    setContribFamily(family);
                  }}
                  className="w-full px-3 py-2.5 text-sm bg-slate-900 border border-slate-800 rounded-xl text-white focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500"
                >
                  <option value="Sylhet">Sylhet (সিলেট)</option>
                  <option value="Chittagong">Chittagong (চট্টগ্রাম)</option>
                  <option value="Noakhali">Noakhali (নোয়াখালী)</option>
                  <option value="Barisal">Barisal (বরিশাল)</option>
                  <option value="Rangpur">Rangpur (রংপুর)</option>
                </select>
              </div>

              <div>
                <label className="text-xs text-slate-400 block mb-1">প্রমিত বাংলা (Standard Translation)</label>
                <input
                  type="text"
                  placeholder="যেমন: কেমন আছো?"
                  value={contribStandard}
                  onChange={(e) => setContribStandard(e.target.value)}
                  className="w-full px-3 py-2.5 text-sm bg-slate-900 border border-slate-800 rounded-xl text-white focus:outline-none"
                  required
                />
              </div>

              <div>
                <label className="text-xs text-slate-400 block mb-1">আঞ্চলিক উচ্চারণ / শব্দ (Regional Dialect spelling)</label>
                <input
                  type="text"
                  placeholder="যেমন: সিলেটি হলে 'ভালা আছ নি?'"
                  value={contribDialect}
                  onChange={(e) => setContribDialect(e.target.value)}
                  className="w-full px-3 py-2.5 text-sm bg-slate-900 border border-slate-800 rounded-xl text-white focus:outline-none"
                  required
                />
              </div>

              <div>
                <label className="text-xs text-slate-400 block mb-1">প্রসঙ্গ অথবা টীকা (Optional notes)</label>
                <textarea
                  placeholder="শব্দটির ব্যবহার বা অর্থের কোনো বিশেষ প্রসঙ্গ (যেমন: বন্ধুদের মাঝে বা গুরুজনদের সম্মানার্থে ব্যবহৃত হয়)"
                  value={contribNotes}
                  onChange={(e) => setContribNotes(e.target.value)}
                  className="w-full px-3 py-2.5 text-sm bg-slate-900 border border-slate-800 rounded-xl text-white focus:outline-none h-20 resize-none"
                />
              </div>

              <div className="flex gap-2 justify-end pt-2 border-t border-slate-800/40">
                <button
                  type="button"
                  onClick={() => {
                    setIsContribOpen(false);
                    setContribStatus(null);
                  }}
                  className="px-4 py-2 text-sm border border-slate-700 text-slate-300 rounded-xl hover:bg-slate-800 transition-colors"
                >
                  বন্ধ করুন
                </button>
                <button
                  type="submit"
                  disabled={isContribLoading}
                  className="px-4 py-2 text-sm bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl font-semibold disabled:opacity-50 transition-colors"
                >
                  {isContribLoading ? "জমা হচ্ছে..." : "জমা দিন"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
