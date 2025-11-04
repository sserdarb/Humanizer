
export interface HumanizedTextSegment {
  text: string;
  isChanged: boolean;
}

export interface DetailedScore {
  score: number; // Score out of 10
  rationale: string;
}

export interface ParagraphScores {
  syntacticVariety: DetailedScore;
  lexicalRichness: DetailedScore;
  idiomaticExpression: DetailedScore;
  nuance: DetailedScore;
}

export interface AnalysisSegment {
  originalParagraph: string;
  analysis: string;
  isAiGenerated: boolean;
  aiGeneratedConfidence: number;
  scores?: ParagraphScores;
  image?: string;
  isGeneratingImage?: boolean;
  isRegenerating?: boolean;
}

export interface AnalysisReport {
  overallFeedback: string;
  segments: AnalysisSegment[];
  readability: {
    score: string;
    suggestion: string;
  } | null;
}

export interface SessionSettings {
  tone: string;
  purpose: string;
  complexity: number;
  verbosity: number;
  aiDetectionThreshold: number;
}

export interface SessionData {
  inputText: string;
  analysisReport: AnalysisReport | null;
  humanizedResult: string | null;
  originalTextForComparison: string;
  settings: SessionSettings;
}

export interface Session extends SessionData {
  id: number; // Timestamp
}

export type ProgressCallback = (message: string) => void;

export interface AnalysisReportTranslations {
    title: string;
    overallFeedback: string;
    breakdown: string;
    analysisLabel: string;
    aiConfidence: string;
    generateImage: string;
    generatingImage: string;
    regenerateParagraph: string;
    regeneratingParagraph: string;
    readabilityAnalysis: {
        title: string;
        suggestionLabel: string;
    };
    copyAnalysis: string;
    copied: string;
    shareToPdf: string;
    detailedScoresTitle: string;
    syntacticVariety: string;
    lexicalRichness: string;
    idiomaticExpression: string;
    nuance: string;
    score: string;
    rationale: string;
}

export interface SessionManagerTranslations {
    title: string;
    close: string;
    noSessions: string;
    savedOn: string;
    load: string;
    delete: string;
}

export interface TextGeneratorTranslations {
    title: string;
    step1Title: string;
    step1Placeholder: string;
    next: string;
    step2Title: string;
    generate: string;
    generating: string;
    close: string;
    error: string;
    errorTopic: string;
}

export interface ShareTranslations {
    shareResult: string;
    linkCopied: string;
    shareTitle: string;
    shareText: string;
    shareToPdf: string;
    shareToGoogleDocs: string;
    copiedToDocs: string;
}

export interface SummaryTranslations {
  title: string;
  copySummary: string;
  copied: string;
}

export interface Translations {
  title: string;
  description: string;
  generateWithAI: string;
  uploadFile: string;
  saveSession: string;
  manageSessions: string;
  textAreaPlaceholder: string;
  undo: string;
  redo: string;
  characters: string;
  words: string;
  analysisPurpose: string;
  humanizationTone: string;
  advancedOptions: string;
  showAdvancedOptions: string;
  hideAdvancedOptions: string;
  sentenceComplexity: string;
  sentenceComplexityTooltip: string;
  simple: string;
  complex: string;
  verbosity: string;
  verbosityTooltip: string;
  concise: string;
  detailed: string;
  aiDetectionSensitivity: string;
  aiDetectionSensitivityTooltip: string;
  analyze: string;
  humanize: string;
  suggestTitles: string;
  summarize: string;
  errorInputRequired: string;
  errorHumanizeInputRequired: string;
  errorAnalysis: string;
  errorHumanize: string;
  errorEmptySession: string;
  errorUnsupportedFile: string;
  errorFileRead: string;
  sessionSaved: string;
  comparisonTitle: string;
  originalText: string;
  humanizedText: string;
  suggestedTitles: string;
  tones: string[];
  purposes: string[];
  analysisReport: AnalysisReportTranslations;
  sessionManager: SessionManagerTranslations;
  textGenerator: TextGeneratorTranslations;
  share: ShareTranslations;
  summary: SummaryTranslations;
}
