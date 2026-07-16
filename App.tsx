
import React, { useState, useCallback, useEffect, useRef } from 'react';
import { analyzeText, humanizeText, regenerateParagraph, suggestTitles, extractCharacterProfiles, generateImageForText, CharacterProfile, summarizeText, getClarifyingQuestions, generateInitialText } from './services/geminiService';
import { getSessions, saveSession, deleteSession } from './services/sessionService';
import { HumanizedTextSegment, AnalysisReport, Session, Translations } from './types';
import Spinner from './components/Spinner';
import ResultDisplay from './components/ResultDisplay';
import AnalysisReportDisplay from './components/AnalysisReportDisplay';
import SessionManager from './components/SessionManager';
import TextGenerator from './components/TextGenerator';
import { checkSsoSession, ToolboxUser } from './services/authService';
import SummaryDisplay from './components/SummaryDisplay';

declare const mammoth: any;
declare const pdfjsLib: any;

// Helper function to safely encode a Unicode string to Base64
const b64EncodeUnicode = (str: string) => {
  return btoa(
    encodeURIComponent(str).replace(/%([0-9A-F]{2})/g, (match, p1) =>
      String.fromCharCode(Number(`0x${p1}`))
    )
  );
};

// Helper function to safely decode a Base64-encoded Unicode string
const b64DecodeUnicode = (str: string) => {
  return decodeURIComponent(
    atob(str)
      .split('')
      .map((c) => `%${`00${c.charCodeAt(0).toString(16)}`.slice(-2)}`)
      .join('')
  );
};

const APP_STATE_KEY = 'ai_text_analyzer_app_state';

const translations: { [key: string]: Translations } = {
  tr: {
    title: "Yapay Zeka Metin Analizcisi & İnsanlaştırıcı",
    description: "Metninizi YZ özelliklerine göre analiz edin ve daha doğal, insani bir dokuş için yeniden yazın.",
    generateWithAI: "Yapay Zeka ile Üret",
    uploadFile: "Dosya Yükle",
    saveSession: "Oturumu Kaydet",
    manageSessions: "Oturumları Yönet",
    textAreaPlaceholder: "Metninizi buraya yapıştırın, bir dosya yükleyin veya yapay zeka ile üretin...",
    undo: "Geri Al",
    redo: "İleri Al",
    characters: "karakter",
    words: "kelime",
    analysisPurpose: "Analiz Amacı:",
    humanizationTone: "İnsanlaştırma Tonu:",
    advancedOptions: "Gelişmiş Seçenekleri Yönet",
    hideAdvancedOptions: "Gelişmiş Seçenekleri Gizle",
    showAdvancedOptions: "Gelişmiş Seçenekleri Göster",
    sentenceComplexity: "Cümle Karmaşıklığı:",
    sentenceComplexityTooltip: "Cümlelerin ne kadar basit veya karmaşık olacağını ayarlar. Yüksek değerler daha uzun ve detaylı cümleler üretir.",
    simple: "Basit",
    complex: "Karmaşık",
    verbosity: "Ayrıntı Düzeyi:",
    verbosityTooltip: "Metnin ne kadar açıklayıcı olacağını kontrol eder. Yüksek değerler daha fazla detay ve açıklama ekler.",
    concise: "Öz",
    detailed: "Ayrıntılı",
    aiDetectionSensitivity: "YZ Tespit Hassasiyeti:",
    aiDetectionSensitivityTooltip: "Analizin bir metni YZ olarak işaretleme hassasiyetini ayarlar. Yüksek değerler daha katı bir denetim yapar.",
    analyze: "Analiz Et",
    humanize: "İnsanlaştır",
    suggestTitles: "Başlık Öner",
    summarize: "Özetle",
    errorInputRequired: "Lütfen analiz edilecek bir metin girin.",
    errorHumanizeInputRequired: "Lütfen insanlaştırılacak bir metin girin.",
    errorAnalysis: "Analiz sırasında bir hata oluştu. Lütfen tekrar deneyin.",
    errorHumanize: "İnsanlaştırma sırasında bir hata oluştu. Lütfen tekrar deneyin.",
    errorEmptySession: "Boş bir oturum kaydedilemez.",
    errorUnsupportedFile: "Desteklenmeyen dosya türü. Lütfen .txt, .md, .docx veya .pdf dosyası yükleyin.",
    errorFileRead: "Dosya okunurken bir hata oluştu.",
    sessionSaved: "Oturum başarıyla kaydedildi!",
    comparisonTitle: "Metin Karşılaştırması",
    originalText: "Orijinal Metin",
    humanizedText: "İnsanlaştırılmış Metin",
    suggestedTitles: "Önerilen Başlıklar",
    tones: ['Gündelik', 'Resmi', 'Yaratıcı', 'Kendinden Emin', 'Dostça', 'Coşkulu', 'Şüpheci', 'Mizahi'],
    purposes: ['Blog Yazısı', 'Çocuk Kitabı', 'Pazarlama Metni', 'Akademik Makale', 'E-posta', 'Teknik Doküman'],
    analysisReport: {
      title: "Analiz Raporu",
      overallFeedback: "Genel Değerlendirme",
      breakdown: "Paragraf Bazında İnceleme",
      analysisLabel: "Analiz:",
      aiConfidence: "YZ Güven Skoru",
      generateImage: "Görsel Üret",
      generatingImage: "Görsel Üretiliyor...",
      regenerateParagraph: "Paragrafı İyileştir",
      regeneratingParagraph: "İyileştiriliyor...",
      readabilityAnalysis: {
        title: "Okunabilirlik Analizi",
        suggestionLabel: "İyileştirme Önerisi:"
      },
      copyAnalysis: "Analizi Kopyala",
      copied: "Kopyalandı!",
      shareToPdf: "PDF Olarak Paylaş",
      detailedScoresTitle: "Detaylı Puanlama",
      syntacticVariety: "Sözdizimsel Çeşitlilik",
      lexicalRichness: "Sözcüksel Zenginlik",
      idiomaticExpression: "Deyimsel Anlatım",
      nuance: "İncelik ve Nüans",
      score: "Puan",
      rationale: "Gerekçe"
    },
    sessionManager: {
        title: "Oturumları Yönet",
        close: "Kapat",
        noSessions: "Kaydedilmiş oturum bulunamadı.",
        savedOn: "Kaydedilme tarihi:",
        load: "Yükle",
        delete: "Sil"
    },
    textGenerator: {
      title: "Yapay Zeka ile Metin Üret",
      step1Title: "Ne hakkında yazmak istersiniz?",
      step1Placeholder: "Örn: Uzayda geçen bir çocuk hikayesi",
      next: "İleri",
      step2Title: "Harika! Fikrinizi geliştirmek için birkaç soru:",
      generate: "Metni Oluştur",
      generating: "Oluşturuluyor...",
      close: "Kapat",
      error: "Metin üretilirken bir hata oluştu.",
      errorTopic: "Lütfen bir konu girin.",
    },
     share: {
      shareResult: "Sonucu Paylaş",
      linkCopied: "Bağlantı kopyalandı!",
      shareTitle: "YZ ile İnsanlaştırılmış Metin",
      shareText: "Bu metnin YZ ile insanlaştırılmış versiyonuna bir göz atın:",
      shareToPdf: "PDF Olarak Paylaş",
      shareToGoogleDocs: "Google Docs'a Aktar",
      copiedToDocs: "Kopyalandı! Docs'a yapıştırın."
    },
    summary: {
      title: "Metin Özeti",
      copySummary: "Özeti Kopyala",
      copied: "Kopyalandı!",
    }
  },
  en: {
    title: "AI Text Analyzer & Humanizer",
    description: "Analyze your text for AI traits and rewrite it for a more natural, human touch.",
    generateWithAI: "Generate with AI",
    uploadFile: "Upload File",
    saveSession: "Save Session",
    manageSessions: "Manage Sessions",
    textAreaPlaceholder: "Paste your text here, upload a file, or generate with AI...",
    undo: "Undo",
    redo: "Redo",
    characters: "characters",
    words: "words",
    analysisPurpose: "Analysis Purpose:",
    humanizationTone: "Humanization Tone:",
    advancedOptions: "Manage Advanced Options",
    hideAdvancedOptions: "Hide Advanced Options",
    showAdvancedOptions: "Show Advanced Options",
    sentenceComplexity: "Sentence Complexity:",
    sentenceComplexityTooltip: "Adjusts how simple or complex sentences should be. Higher values produce longer, more elaborate sentences.",
    simple: "Simple",
    complex: "Complex",
    verbosity: "Verbosity:",
    verbosityTooltip: "Controls how descriptive the text should be. Higher values add more detail and explanation.",
    concise: "Concise",
    detailed: "Detailed",
    aiDetectionSensitivity: "AI Detection Sensitivity:",
    aiDetectionSensitivityTooltip: "Controls how sensitive the analysis is when flagging text as AI-generated. Higher values are stricter.",
    analyze: "Analyze",
    humanize: "Humanize",
    suggestTitles: "Suggest Titles",
    summarize: "Summarize",
    errorInputRequired: "Please enter text to analyze.",
    errorHumanizeInputRequired: "Please enter text to humanize.",
    errorAnalysis: "An error occurred during analysis. Please try again.",
    errorHumanize: "An error occurred during humanization. Please try again.",
    errorEmptySession: "Cannot save an empty session.",
    errorUnsupportedFile: "Unsupported file type. Please upload a .txt, .md, .docx, or .pdf file.",
    errorFileRead: "An error occurred while reading the file.",
    sessionSaved: "Session saved successfully!",
    comparisonTitle: "Text Comparison",
    originalText: "Original Text",
    humanizedText: "Humanized Text",
    suggestedTitles: "Suggested Titles",
    tones: ['Casual', 'Formal', 'Creative', 'Confident', 'Friendly', 'Enthusiastic', 'Skeptical', 'Humorous'],
    purposes: ['Blog Post', 'Children\'s Book', 'Marketing Copy', 'Academic Paper', 'Email', 'Technical Document'],
     analysisReport: {
      title: "Analysis Report",
      overallFeedback: "Overall Feedback",
      breakdown: "Paragraph-by-Paragraph Breakdown",
      analysisLabel: "Analysis:",
      aiConfidence: "AI Confidence Score",
      generateImage: "Generate Image",
      generatingImage: "Generating Image...",
      regenerateParagraph: "Improve Paragraph",
      regeneratingParagraph: "Improving...",
      readabilityAnalysis: {
        title: "Readability Analysis",
        suggestionLabel: "Improvement Suggestion:"
      },
      copyAnalysis: "Copy Analysis",
      copied: "Copied!",
      shareToPdf: "Share as PDF",
      detailedScoresTitle: "Detailed Scoring",
      syntacticVariety: "Syntactic Variety",
      lexicalRichness: "Lexical Richness",
      idiomaticExpression: "Idiomatic Expression",
      nuance: "Nuance",
      score: "Score",
      rationale: "Rationale"
    },
    sessionManager: {
        title: "Manage Sessions",
        close: "Close",
        noSessions: "No saved sessions.",
        savedOn: "Saved on:",
        load: "Load",
        delete: "Delete"
    },
    textGenerator: {
      title: "Generate Text with AI",
      step1Title: "What do you want to write about?",
      step1Placeholder: "e.g., A children's story set in space",
      next: "Next",
      step2Title: "Great! A few questions to develop your idea:",
      generate: "Generate Text",
      generating: "Generating...",
      close: "Close",
      error: "An error occurred while generating text.",
      errorTopic: "Please enter a topic.",
    },
    share: {
      shareResult: "Share Result",
      linkCopied: "Link copied to clipboard!",
      shareTitle: "AI Humanized Text",
      shareText: "Check out this AI-humanized version of my text:",
      shareToPdf: "Share as PDF",
      shareToGoogleDocs: "Share to Google Docs",
      copiedToDocs: "Copied! Paste into Docs."
    },
    summary: {
      title: "Text Summary",
      copySummary: "Copy Summary",
      copied: "Copied!",
    }
  }
};

const App: React.FC = () => {
  const [language, setLanguage] = useState<'tr' | 'en'>('tr');
  const [currentUser, setCurrentUser] = useState<ToolboxUser | null>(null);
  const t = translations[language];

  const [history, setHistory] = useState<string[]>(['']);
  const [historyIndex, setHistoryIndex] = useState<number>(0);
  const inputText = history[historyIndex] ?? '';

  const [analysisReport, setAnalysisReport] = useState<AnalysisReport | null>(null);
  const [humanizedResult, setHumanizedResult] = useState<string | null>(null);
  const [summary, setSummary] = useState<string | null>(null);
  const [isLoadingAnalysis, setIsLoadingAnalysis] = useState<boolean>(false);
  const [isLoadingHumanize, setIsLoadingHumanize] = useState<boolean>(false);
  const [isLoadingTitles, setIsLoadingTitles] = useState<boolean>(false);
  const [isLoadingSummary, setIsLoadingSummary] = useState<boolean>(false);
  const [error, setError] = useState<string>('');
  const [progress, setProgress] = useState<string>('');
  
  const [selectedTone, setSelectedTone] = useState<string>(t.tones[0]);
  const [textPurpose, setTextPurpose] = useState<string>(t.purposes[0]);
  const [originalTextForComparison, setOriginalTextForComparison] = useState<string>('');
  
  const [showAdvanced, setShowAdvanced] = useState<boolean>(false);
  const [sentenceComplexity, setSentenceComplexity] = useState<number>(3);
  const [verbosity, setVerbosity] = useState<number>(3);
  const [aiDetectionThreshold, setAiDetectionThreshold] = useState<number>(3);

  const [savedSessions, setSavedSessions] = useState<Session[]>([]);
  const [showSessionManager, setShowSessionManager] = useState<boolean>(false);
  const [showGenerator, setShowGenerator] = useState<boolean>(false);
  const [showCopiedNotification, setShowCopiedNotification] = useState<boolean>(false);
  const [suggestedTitles, setSuggestedTitles] = useState<string[] | null>(null);
  const [characterProfiles, setCharacterProfiles] = useState<CharacterProfile | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const isInitialLoad = useRef(true);

  // Effect to load state on initial render
  // Identify the current user via the shared PPG toolbox-auth SSO
  // session (set by the panel's SSO redirect). This tool has no local
  // login of its own.
  useEffect(() => {
    checkSsoSession().then(setCurrentUser);
  }, []);

  useEffect(() => {
    if (!isInitialLoad.current) return;
    isInitialLoad.current = false;

    try {
        const savedStateJSON = localStorage.getItem(APP_STATE_KEY);
        if (savedStateJSON) {
            const savedState = JSON.parse(savedStateJSON);
            
            if (savedState.history) setHistory(savedState.history);
            if (savedState.historyIndex) setHistoryIndex(savedState.historyIndex);
            if (savedState.analysisReport) setAnalysisReport(savedState.analysisReport);
            if (savedState.humanizedResult) setHumanizedResult(savedState.humanizedResult);
            if (savedState.summary) setSummary(savedState.summary);
            if (savedState.originalTextForComparison) setOriginalTextForComparison(savedState.originalTextForComparison);
            if (savedState.suggestedTitles) setSuggestedTitles(savedState.suggestedTitles);
            if (savedState.characterProfiles) setCharacterProfiles(savedState.characterProfiles);

            if (savedState.settings) {
                setSelectedTone(savedState.settings.tone || t.tones[0]);
                setTextPurpose(savedState.settings.purpose || t.purposes[0]);
                setSentenceComplexity(savedState.settings.complexity || 3);
                setVerbosity(savedState.settings.verbosity || 3);
                setAiDetectionThreshold(savedState.settings.aiDetectionThreshold || 3);
            }
        }
    } catch (e) {
        console.error("Failed to load state from local storage:", e);
    }
  }, [t.tones, t.purposes]);

  // Effect to save state whenever it changes
  useEffect(() => {
      // Don't save on initial load until state is settled
      if (isInitialLoad.current) return;
    try {
        const stateToSave = {
            history,
            historyIndex,
            analysisReport,
            humanizedResult,
            summary,
            originalTextForComparison,
            suggestedTitles,
            characterProfiles,
            settings: {
                tone: selectedTone,
                purpose: textPurpose,
                complexity: sentenceComplexity,
                verbosity: verbosity,
                aiDetectionThreshold: aiDetectionThreshold,
            },
        };
        localStorage.setItem(APP_STATE_KEY, JSON.stringify(stateToSave));
    } catch (e) {
        console.error("Failed to save state to local storage:", e);
    }
  }, [
    history, historyIndex, analysisReport, humanizedResult, summary, 
    originalTextForComparison, suggestedTitles, characterProfiles,
    selectedTone, textPurpose, sentenceComplexity, verbosity, aiDetectionThreshold
  ]);


  useEffect(() => {
    // Load manual sessions from local storage
    setSavedSessions(getSessions());
    
    // Check for shared data in URL hash on initial load
    const hash = window.location.hash;
    if (hash.startsWith('#share=')) {
      try {
        const encodedData = hash.substring(7); // Remove '#share='
        const decodedData = b64DecodeUnicode(encodedData);
        const { o, h } = JSON.parse(decodedData);
        if (typeof o === 'string' && typeof h === 'string') {
          setOriginalTextForComparison(o);
          setHumanizedResult(h);
           // Clear the hash to avoid re-processing on refresh
          window.history.replaceState(null, '', ' ');
        }
      } catch (e) {
        console.error("Failed to parse shared data from URL:", e);
      }
    }

    // Configure PDF.js worker
    if (typeof pdfjsLib !== 'undefined') {
        pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@4.4.168/build/pdf.worker.min.js';
    }
  }, []);

  useEffect(() => {
    setSelectedTone(t.tones[0]);
    setTextPurpose(t.purposes[0]);
  }, [language, t.tones, t.purposes]);

  const updateText = (newText: string) => {
    const newHistory = [...history.slice(0, historyIndex + 1), newText];
    setHistory(newHistory);
    setHistoryIndex(newHistory.length - 1);
    
    setAnalysisReport(null);
    setHumanizedResult(null);
    setSuggestedTitles(null);
    setSummary(null);
    setCharacterProfiles(null); // Reset profiles on text change
    setError('');
  };

  const handleTextChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    updateText(e.target.value);
  };

  const handleUndo = useCallback(() => {
    if (historyIndex > 0) {
      setHistoryIndex(prevIndex => prevIndex - 1);
    }
  }, [historyIndex]);

  const handleRedo = useCallback(() => {
    if (historyIndex < history.length - 1) {
      setHistoryIndex(prevIndex => prevIndex + 1);
    }
  }, [historyIndex, history.length]);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) {
        return;
    }
    setError(''); // Clear previous errors

    const fileName = file.name.toLowerCase();

    try {
        if (fileName.endsWith('.txt') || fileName.endsWith('.md')) {
            const textContent = await file.text();
            updateText(textContent);
        } else if (fileName.endsWith('.docx')) {
            const arrayBuffer = await file.arrayBuffer();
            const result = await mammoth.extractRawText({ arrayBuffer });
            updateText(result.value);
        } else if (fileName.endsWith('.pdf')) {
            const arrayBuffer = await file.arrayBuffer();
            const loadingTask = pdfjsLib.getDocument({ data: new Uint8Array(arrayBuffer) });
            const pdf = await loadingTask.promise;
            let fullText = '';
            for (let i = 1; i <= pdf.numPages; i++) {
                const page = await pdf.getPage(i);
                const textContent = await page.getTextContent();
                const pageText = textContent.items.map((item: any) => item.str).join(' ');
                fullText += pageText + '\n\n';
            }
            updateText(fullText.trim());
        } else {
            setError(t.errorUnsupportedFile);
        }
    } catch (err) {
        console.error("Error reading file:", err);
        setError(t.errorFileRead);
    } finally {
        // Reset file input to allow uploading the same file again
        if (e.target) {
            e.target.value = '';
        }
    }
  };

  const handleUploadClick = () => {
    fileInputRef.current?.click();
  };

  const canUndo = historyIndex > 0;
  const canRedo = historyIndex < history.length - 1;

  const handleAnalyze = useCallback(async () => {
    if (!inputText.trim()) {
      setError(t.errorInputRequired);
      return;
    }
    setIsLoadingAnalysis(true);
    setProgress('');
    setError('');
    setAnalysisReport(null);
    setHumanizedResult(null);
    setSuggestedTitles(null);
    setSummary(null);
    try {
      const report = await analyzeText(inputText, textPurpose, language, aiDetectionThreshold, setProgress);
      setAnalysisReport(report);
    } catch (err) {
      console.error(err);
      const errorMessage = err instanceof Error ? err.message : t.errorAnalysis;
      setError(errorMessage);
    } finally {
      setIsLoadingAnalysis(false);
      setProgress('');
    }
  }, [inputText, textPurpose, language, aiDetectionThreshold, t]);

  const handleHumanize = useCallback(async () => {
    if (!inputText.trim()) {
      setError(t.errorHumanizeInputRequired);
      return;
    }
    setOriginalTextForComparison(inputText);
    setIsLoadingHumanize(true);
    setProgress('');
    setError('');
    setHumanizedResult(null);
    setAnalysisReport(null);
    setSuggestedTitles(null);
    setSummary(null);
    try {
      const result = await humanizeText(inputText, selectedTone, sentenceComplexity, verbosity, language, setProgress);
      setHumanizedResult(result);
    } catch (err) {
      console.error(err);
      const errorMessage = err instanceof Error ? err.message : t.errorHumanize;
      setError(errorMessage);
    } finally {
      setIsLoadingHumanize(false);
      setProgress('');
    }
  }, [inputText, selectedTone, sentenceComplexity, verbosity, language, t]);

  const handleSuggestTitles = useCallback(async () => {
    if (!inputText.trim()) {
      setError(t.errorInputRequired);
      return;
    }
    setIsLoadingTitles(true);
    setError('');
    setAnalysisReport(null);
    setHumanizedResult(null);
    setSummary(null);
    try {
        const titles = await suggestTitles(inputText, textPurpose, language);
        setSuggestedTitles(titles);
    } catch (err) {
        console.error(err);
        const errorMessage = err instanceof Error ? err.message : t.errorAnalysis;
        setError(errorMessage);
    } finally {
        setIsLoadingTitles(false);
    }
  }, [inputText, textPurpose, language, t]);
  
  const handleSummarize = useCallback(async () => {
    if (!inputText.trim()) {
      setError(t.errorInputRequired);
      return;
    }
    setIsLoadingSummary(true);
    setProgress('');
    setError('');
    setAnalysisReport(null);
    setHumanizedResult(null);
    setSuggestedTitles(null);
    setSummary(null);
    try {
        const result = await summarizeText(inputText, language, setProgress);
        setSummary(result);
    } catch (err) {
        console.error(err);
        const errorMessage = err instanceof Error ? err.message : t.errorAnalysis;
        setError(errorMessage);
    } finally {
        setIsLoadingSummary(false);
        setProgress('');
    }
  }, [inputText, language, t]);

  const handleGenerateImage = useCallback(async (segmentIndex: number) => {
    if (!analysisReport) return;

    setAnalysisReport(currentReport => {
      if (!currentReport) return null;
      return {
          ...currentReport,
          segments: currentReport.segments.map((seg, i) =>
              i === segmentIndex ? { ...seg, isGeneratingImage: true } : seg
          ),
      };
    });

    try {
      let profiles = characterProfiles;
      if (!profiles) {
        profiles = await extractCharacterProfiles(inputText, language);
        setCharacterProfiles(profiles);
      }
      
      const paragraphText = analysisReport.segments[segmentIndex].originalParagraph;
      const imageUrl = await generateImageForText(paragraphText, profiles, language);

      setAnalysisReport(currentReport => {
        if (!currentReport) return null;
        return {
          ...currentReport,
          segments: currentReport.segments.map((seg, i) =>
            i === segmentIndex ? { ...seg, image: imageUrl, isGeneratingImage: false } : seg
          ),
        };
      });

    } catch (err) {
      console.error("Image generation failed:", err);
      setAnalysisReport(currentReport => {
        if (!currentReport) return null;
        return {
          ...currentReport,
          segments: currentReport.segments.map((seg, i) =>
            i === segmentIndex ? { ...seg, isGeneratingImage: false } : seg
          ),
        };
      });
    }
  }, [analysisReport, characterProfiles, inputText, language]);

  const handleRegenerateParagraph = useCallback(async (segmentIndex: number) => {
    if (!analysisReport) return;
    const segmentToRegenerate = analysisReport.segments[segmentIndex];

    setAnalysisReport(currentReport => {
        if (!currentReport) return null;
        return {
            ...currentReport,
            segments: currentReport.segments.map((seg, i) =>
                i === segmentIndex ? { ...seg, isRegenerating: true } : seg
            ),
        };
    });

    try {
        const regeneratedText = await regenerateParagraph(
            segmentToRegenerate.originalParagraph,
            segmentToRegenerate,
            language
        );

        setAnalysisReport(currentReport => {
            if (!currentReport) return null;
            return {
                ...currentReport,
                segments: currentReport.segments.map((seg, i) =>
                    i === segmentIndex
                        ? { ...seg, originalParagraph: regeneratedText, isRegenerating: false }
                        : seg
                ),
            };
        });

    } catch (err) {
        console.error("Paragraph regeneration failed:", err);
        setError(err instanceof Error ? err.message : "Paragraf iyileştirilemedi.");
        setAnalysisReport(currentReport => {
            if (!currentReport) return null;
            return {
                ...currentReport,
                segments: currentReport.segments.map((seg, i) =>
                    i === segmentIndex ? { ...seg, isRegenerating: false } : seg
                ),
            };
        });
    }
  }, [analysisReport, language]);
  
  const handleSaveSession = () => {
    if (!inputText.trim()) {
      setError(t.errorEmptySession);
      return;
    }
    const sessionData = {
      inputText,
      analysisReport,
      humanizedResult,
      originalTextForComparison,
      settings: {
        tone: selectedTone,
        purpose: textPurpose,
        complexity: sentenceComplexity,
        verbosity,
        aiDetectionThreshold,
      },
    };
    saveSession(sessionData);
    setSavedSessions(getSessions());
    alert(t.sessionSaved);
  };

  const handleLoadSession = (session: Session) => {
    setHistory([session.inputText]);
    setHistoryIndex(0);
    setAnalysisReport(session.analysisReport);
    setSummary(null); // Clear summary when loading a session
    
    if (Array.isArray(session.humanizedResult)) {
        setHumanizedResult(session.humanizedResult.map(s => s.text).join(''));
    } else {
        setHumanizedResult(session.humanizedResult);
    }

    setOriginalTextForComparison(session.originalTextForComparison);
    setSelectedTone(session.settings.tone);
    setTextPurpose(session.settings.purpose);
    setSentenceComplexity(session.settings.complexity);
    setVerbosity(session.settings.verbosity);
    setAiDetectionThreshold(session.settings.aiDetectionThreshold ?? 3);
    setError('');
    setShowSessionManager(false);
  };

  const handleDeleteSession = (sessionId: number) => {
    deleteSession(sessionId);
    setSavedSessions(getSessions());
  };
  
  const handleLanguageChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    setLanguage(e.target.value as 'tr' | 'en');
  };

  const handleTextGenerated = (generatedText: string) => {
      updateText(generatedText);
      setShowGenerator(false);
  };
  
  const handleShare = async () => {
    if (!humanizedResult) return;

    const dataToShare = {
      o: originalTextForComparison,
      h: humanizedResult,
    };
    const encodedData = b64EncodeUnicode(JSON.stringify(dataToShare));
    const url = `${window.location.origin}${window.location.pathname}#share=${encodedData}`;

    const shareData = {
      title: t.share.shareTitle,
      text: t.share.shareText,
      url: url,
    };

    if (navigator.share) {
      try {
        await navigator.share(shareData);
      } catch (err) {
        console.error("Share failed:", err);
      }
    } else {
      navigator.clipboard.writeText(url).then(() => {
        setShowCopiedNotification(true);
        setTimeout(() => setShowCopiedNotification(false), 2000);
      });
    }
  };

  const isBusy = isLoadingAnalysis || isLoadingHumanize || isLoadingTitles || isLoadingSummary;

  const charCount = inputText.length;
  const wordCount = inputText.trim() ? inputText.trim().split(/\s+/).length : 0;

  return (
    <div className="bg-slate-50 min-h-screen text-slate-800 font-sans p-4 sm:p-6 lg:p-8">
       {showCopiedNotification && (
        <div className="fixed top-5 right-5 bg-green-500 text-white px-4 py-2 rounded-lg shadow-lg z-50">
          {t.share.linkCopied}
        </div>
      )}
      <div className="max-w-5xl mx-auto">
        <header className="text-center mb-10">
          <h1 className="text-4xl sm:text-5xl font-extrabold text-transparent bg-clip-text bg-gradient-to-r from-sky-500 to-indigo-600 pb-2">
            {t.title}
          </h1>
          <p className="text-slate-500 mt-2 text-lg">
            {t.description}
          </p>
        </header>

        <main>
          <div className="bg-white p-6 rounded-2xl shadow-lg border border-slate-200">
            <div className="flex justify-between items-center mb-3">
               <div className="flex items-center gap-3">
                 <button
                    onClick={() => setShowGenerator(true)}
                    disabled={isBusy}
                    className="px-4 py-2 text-sm font-semibold bg-indigo-100 text-indigo-700 rounded-md hover:bg-indigo-200 disabled:opacity-50 transition-colors flex items-center gap-2"
                  >
                    <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor"><path d="M5 4a2 2 0 012-2h6a2 2 0 012 2v1h-2V4H7v1H5V4zM5 7h10v9a2 2 0 01-2 2H7a2 2 0 01-2-2V7zm4 2a1 1 0 00-1 1v1a1 1 0 102 0v-1a1 1 0 00-1-1zm-2 4a1 1 0 100 2h4a1 1 0 100-2H7z" clipRule="evenodd" /></svg>
                    {t.generateWithAI}
                </button>
                 <button
                    onClick={handleUploadClick}
                    disabled={isBusy}
                    className="px-4 py-2 text-sm font-semibold bg-teal-100 text-teal-700 rounded-md hover:bg-teal-200 disabled:opacity-50 transition-colors flex items-center gap-2"
                 >
                    <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor"><path fillRule="evenodd" d="M3 17a1 1 0 011-1h12a1 1 0 110 2H4a1 1 0 01-1-1zM6.293 6.707a1 1 0 010-1.414l3-3a1 1 0 011.414 0l3 3a1 1 0 01-1.414 1.414L11 5.414V13a1 1 0 11-2 0V5.414L7.707 6.707a1 1 0 01-1.414 0z" clipRule="evenodd" /></svg>
                    {t.uploadFile}
                 </button>
                 <input
                    type="file"
                    ref={fileInputRef}
                    onChange={handleFileChange}
                    style={{ display: 'none' }}
                    accept=".txt,.md,text/plain,text/markdown,.pdf,application/pdf,.docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                 />
               </div>
              <div className="flex items-center gap-3">
                  <button
                      onClick={handleSaveSession}
                      disabled={isBusy || !inputText.trim()}
                      className="px-4 py-2 text-sm font-semibold bg-sky-100 text-sky-700 rounded-md hover:bg-sky-200 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                    >
                      {t.saveSession}
                  </button>
                  <button
                      onClick={() => setShowSessionManager(true)}
                      disabled={isBusy}
                      className="px-4 py-2 text-sm font-semibold bg-slate-100 text-slate-700 rounded-md hover:bg-slate-200 disabled:opacity-50 transition-colors"
                    >
                      {t.manageSessions}
                  </button>
                   <select
                    value={language}
                    onChange={handleLanguageChange}
                    className="bg-white border border-slate-300 rounded-md px-3 py-1.5 text-sm text-slate-700 focus:ring-2 focus:ring-indigo-500"
                  >
                    <option value="tr">Türkçe</option>
                    <option value="en">English</option>
                  </select>
              </div>
            </div>
            <textarea
              value={inputText}
              onChange={handleTextChange}
              placeholder={t.textAreaPlaceholder}
              className="w-full h-56 p-4 bg-slate-50 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 transition-all duration-300 resize-none text-slate-800 placeholder-slate-400"
              disabled={isBusy}
              aria-describedby="text-counts"
            />
            <div className="flex justify-between items-center mt-3">
              <div className="flex items-center gap-3">
                <button
                  onClick={handleUndo}
                  disabled={!canUndo || isBusy}
                  className="text-slate-500 hover:text-slate-800 disabled:text-slate-300 disabled:cursor-not-allowed transition-colors"
                  aria-label={t.undo}
                >
                  <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
                    <path fillRule="evenodd" d="M9.707 14.707a1 1 0 01-1.414 0l-4-4a1 1 0 010-1.414l4-4a1 1 0 011.414 1.414L7.414 9H15a1 1 0 110 2H7.414l2.293 2.293a1 1 0 010 1.414z" clipRule="evenodd" />
                  </svg>
                </button>
                <button
                  onClick={handleRedo}
                  disabled={!canRedo || isBusy}
                  className="text-slate-500 hover:text-slate-800 disabled:text-slate-300 disabled:cursor-not-allowed transition-colors"
                  aria-label={t.redo}
                >
                  <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
                    <path fillRule="evenodd" d="M10.293 5.293a1 1 0 011.414 0l4 4a1 1 0 010 1.414l-4 4a1 1 0 01-1.414-1.414L12.586 11H5a1 1 0 110-2h7.586l-2.293-2.293a1 1 0 010-1.414z" clipRule="evenodd" />
                  </svg>
                </button>
              </div>
              <div id="text-counts" className="text-sm text-slate-500 pr-1">
                {charCount} {t.characters} / {wordCount} {t.words}
              </div>
            </div>
            
            <div className="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-4 mt-6">
               <div>
                  <label htmlFor="purpose-select" className="block text-sm font-medium text-slate-600 mb-2">
                      {t.analysisPurpose}
                  </label>
                  <select
                      id="purpose-select"
                      value={textPurpose}
                      onChange={(e) => setTextPurpose(e.target.value)}
                      disabled={isBusy}
                      className="w-full bg-white border border-slate-300 rounded-lg p-2.5 text-slate-700 focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 transition-all duration-300"
                  >
                      {t.purposes.map(purpose => (
                          <option key={purpose} value={purpose}>{purpose}</option>
                      ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="tone-select" className="block text-sm font-medium text-slate-600 mb-2">
                      {t.humanizationTone}
                  </label>
                  <select
                      id="tone-select"
                      value={selectedTone}
                      onChange={(e) => setSelectedTone(e.target.value)}
                      disabled={isBusy}
                      className="w-full bg-white border border-slate-300 rounded-lg p-2.5 text-slate-700 focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 transition-all duration-300"
                  >
                      {t.tones.map(tone => (
                          <option key={tone} value={tone}>{tone}</option>
                      ))}
                  </select>
                </div>
            </div>

            <div className="mt-4">
              <button onClick={() => setShowAdvanced(!showAdvanced)} className="w-full text-left text-indigo-600 hover:text-indigo-500 transition-colors text-sm font-medium">
                {showAdvanced ? t.hideAdvancedOptions : t.showAdvancedOptions} {showAdvanced ? '▲' : '▼'}
              </button>
              {showAdvanced && (
                <div className="mt-3 p-4 bg-slate-50 rounded-lg border border-slate-200 space-y-6">
                  <div>
                    <label htmlFor="sensitivity-slider" className="block text-sm font-medium text-slate-600 mb-1 flex items-center gap-1.5">
                      {t.aiDetectionSensitivity} <span className="font-bold text-slate-800">{aiDetectionThreshold}</span>
                      <div className="relative group cursor-pointer">
                        <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4 text-slate-400" viewBox="0 0 20 20" fill="currentColor">
                            <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7-4a1 1 0 11-2 0 1 1 0 012 0zM9 9a1 1 0 000 2v3a1 1 0 001 1h1a1 1 0 100-2v-3a1 1 0 00-1-1H9z" clipRule="evenodd" />
                        </svg>
                        <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 w-60 bg-slate-800 text-white text-xs rounded-lg py-1.5 px-2.5 opacity-0 group-hover:opacity-100 transition-opacity duration-300 pointer-events-none shadow-lg">
                           {t.aiDetectionSensitivityTooltip}
                        </div>
                      </div>
                    </label>
                    <input
                      id="sensitivity-slider"
                      type="range"
                      min="1"
                      max="5"
                      value={aiDetectionThreshold}
                      onChange={(e) => setAiDetectionThreshold(Number(e.target.value))}
                      className="w-full h-2 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-sky-600"
                      disabled={isBusy}
                    />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 pt-4 border-t border-slate-200">
                    <div>
                      <label htmlFor="complexity-slider" className="block text-sm font-medium text-slate-600 mb-1 flex items-center gap-1.5">{t.sentenceComplexity} <span className="font-bold text-slate-800">{sentenceComplexity}</span>
                         <div className="relative group cursor-pointer">
                            <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4 text-slate-400" viewBox="0 0 20 20" fill="currentColor">
                                <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7-4a1 1 0 11-2 0 1 1 0 012 0zM9 9a1 1 0 000 2v3a1 1 0 001 1h1a1 1 0 100-2v-3a1 1 0 00-1-1H9z" clipRule="evenodd" />
                            </svg>
                            <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 w-60 bg-slate-800 text-white text-xs rounded-lg py-1.5 px-2.5 opacity-0 group-hover:opacity-100 transition-opacity duration-300 pointer-events-none shadow-lg">
                               {t.sentenceComplexityTooltip}
                            </div>
                         </div>
                      </label>
                      <input
                        id="complexity-slider"
                        type="range"
                        min="1"
                        max="5"
                        value={sentenceComplexity}
                        onChange={(e) => setSentenceComplexity(Number(e.target.value))}
                        className="w-full h-2 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-indigo-600"
                        disabled={isBusy}
                      />
                      <div className="flex justify-between text-xs text-slate-500 mt-1">
                        <span>{t.simple}</span>
                        <span>{t.complex}</span>
                      </div>
                    </div>
                     <div>
                      <label htmlFor="verbosity-slider" className="block text-sm font-medium text-slate-600 mb-1 flex items-center gap-1.5">{t.verbosity} <span className="font-bold text-slate-800">{verbosity}</span>
                        <div className="relative group cursor-pointer">
                            <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4 text-slate-400" viewBox="0 0 20 20" fill="currentColor">
                                <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7-4a1 1 0 11-2 0 1 1 0 012 0zM9 9a1 1 0 000 2v3a1 1 0 001 1h1a1 1 0 100-2v-3a1 1 0 00-1-1H9z" clipRule="evenodd" />
                            </svg>
                            <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 w-60 bg-slate-800 text-white text-xs rounded-lg py-1.5 px-2.5 opacity-0 group-hover:opacity-100 transition-opacity duration-300 pointer-events-none shadow-lg">
                               {t.verbosityTooltip}
                            </div>
                        </div>
                      </label>
                      <input
                        id="verbosity-slider"
                        type="range"
                        min="1"
                        max="5"
                        value={verbosity}
                        onChange={(e) => setVerbosity(Number(e.target.value))}
                        className="w-full h-2 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-indigo-600"
                        disabled={isBusy}
                      />
                       <div className="flex justify-between text-xs text-slate-500 mt-1">
                        <span>{t.concise}</span>
                        <span>{t.detailed}</span>
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>
            
            <div className="mt-6 grid grid-cols-2 sm:grid-cols-4 gap-3">
              <button
                onClick={handleAnalyze}
                disabled={isBusy}
                className="flex items-center justify-center px-6 py-3 bg-slate-700 text-white font-semibold rounded-lg shadow-md hover:bg-slate-800 disabled:opacity-50 disabled:cursor-not-allowed transition-all duration-300"
              >
                {isLoadingAnalysis ? (progress || <Spinner />) : t.analyze}
              </button>
               <button
                onClick={handleSummarize}
                disabled={isBusy}
                className="flex items-center justify-center px-6 py-3 bg-teal-600 text-white font-semibold rounded-lg shadow-md hover:bg-teal-700 disabled:opacity-50 disabled:cursor-not-allowed transition-all duration-300"
              >
                {isLoadingSummary ? (progress || <Spinner />) : t.summarize}
              </button>
              <button
                onClick={handleSuggestTitles}
                disabled={isBusy}
                className="flex items-center justify-center px-6 py-3 bg-sky-600 text-white font-semibold rounded-lg shadow-md hover:bg-sky-700 disabled:opacity-50 disabled:cursor-not-allowed transition-all duration-300"
              >
                {isLoadingTitles ? <Spinner /> : t.suggestTitles}
              </button>
              <button
                onClick={handleHumanize}
                disabled={isBusy}
                className="flex items-center justify-center px-6 py-3 bg-indigo-600 text-white font-semibold rounded-lg shadow-md hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed transition-all duration-300"
              >
                {isLoadingHumanize ? (progress || <Spinner />) : t.humanize}
              </button>
            </div>
          </div>

          {error && (
            <div className="mt-6 bg-red-100 border border-red-300 text-red-800 px-4 py-3 rounded-lg text-center">
              {error}
            </div>
          )}

          <div className="mt-8">
            {(isLoadingAnalysis || isLoadingHumanize || isLoadingTitles || isLoadingSummary) && !analysisReport && !humanizedResult && !suggestedTitles && !summary && (
              <div className="flex justify-center p-8"><Spinner dark /></div>
            )}
            {analysisReport && (
                <AnalysisReportDisplay 
                    report={analysisReport} 
                    t={t.analysisReport}
                    onGenerateImage={handleGenerateImage} 
                    onRegenerateParagraph={handleRegenerateParagraph}
                />
            )}
            {humanizedResult && (
              <ResultDisplay
                originalText={originalTextForComparison}
                newText={humanizedResult}
                onShare={handleShare}
                t={{
                  originalText: t.originalText,
                  humanizedText: t.humanizedText,
                  comparisonTitle: t.comparisonTitle,
                  share: t.share,
                }}
              />
            )}
             {suggestedTitles && (
                <div className="bg-white p-6 rounded-2xl shadow-lg border border-slate-200">
                    <h2 className="text-2xl font-bold text-slate-800 mb-4">{t.suggestedTitles}</h2>
                    <ul className="space-y-3">
                        {suggestedTitles.map((title, index) => (
                            <li key={index} className="flex items-center justify-between p-3 bg-slate-50 rounded-lg">
                                <span className="text-slate-700">{title}</span>
                                <button
                                    onClick={() => navigator.clipboard.writeText(title)}
                                    className="text-slate-400 hover:text-indigo-600 transition-colors"
                                    aria-label="Copy title"
                                >
                                    <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
                                        <path d="M7 3a1 1 0 000 2h6a1 1 0 100-2H7zM4 7a1 1 0 011-1h10a1 1 0 110 2H5a1 1 0 01-1-1zM5 11a1 1 0 100 2h4a1 1 0 100-2H5z" />
                                        <path fillRule="evenodd" d="M2 5a2 2 0 012-2h12a2 2 0 012 2v10a2 2 0 01-2 2H4a2 2 0 01-2-2V5zm2-1a1 1 0 00-1 1v10a1 1 0 001 1h12a1 1 0 001-1V5a1 1 0 00-1-1H4z" clipRule="evenodd" />
                                    </svg>
                                </button>
                            </li>
                        ))}
                    </ul>
                </div>
            )}
            {summary && (
              <SummaryDisplay
                summary={summary}
                t={t.summary}
              />
            )}
          </div>
        </main>
      </div>
      {showSessionManager && (
        <SessionManager
          sessions={savedSessions}
          onLoad={handleLoadSession}
          onDelete={handleDeleteSession}
          onClose={() => setShowSessionManager(false)}
          t={t.sessionManager}
        />
      )}
       {showGenerator && (
        <TextGenerator
          isOpen={showGenerator}
          onClose={() => setShowGenerator(false)}
          onGenerate={handleTextGenerated}
          getQuestions={getClarifyingQuestions}
          generateText={generateInitialText}
          language={language}
          t={t.textGenerator}
        />
      )}
    </div>
  );
};

export default App;
