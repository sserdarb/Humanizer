import { GoogleGenAI, Type, GenerateContentResponse, GenerateImagesResponse } from "@google/genai";
import { AnalysisReport, AnalysisSegment, ProgressCallback } from '../types';

// Gemini anahtarı tarayıcıya gömülmez: istekler aynı kökenli nginx vekilinden
// geçer; vekil PPG toolbox oturumunu doğrular ve anahtarı sunucuda ekler.
const ai = new GoogleGenAI({
    apiKey: 'sunucu-vekili',
    httpOptions: { baseUrl: `${window.location.origin}/toolbox/humanizer/gemini/` },
});

const sleep = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

const TEXT_GENERATION_TIMEOUT = 60000; // 60 saniye
const ANALYSIS_TIMEOUT = 120000; // 120 saniye
const IMAGE_GENERATION_TIMEOUT = 120000; // 120 saniye
const CHUNK_SIZE = 7500; // Zaman aşımlarını azaltmak için biraz küçültüldü

// Önbellek için basit bir in-memory cache
const apiCache = new Map<string, any>();

class TimeoutError extends Error {
  constructor(message = 'İşlem zaman aşımına uğradı.') {
    super(message);
    this.name = 'TimeoutError';
  }
}

const withTimeout = <T>(promise: Promise<T>, ms: number): Promise<T> => {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new TimeoutError(`İşlem ${ms / 1000} saniyeden uzun sürdüğü için iptal edildi.`));
    }, ms);

    promise
      .then(resolve)
      .catch(reject)
      .finally(() => {
        clearTimeout(timer);
      });
  });
};

// Helper to split text into manageable chunks by paragraphs
const splitTextIntoChunks = (text: string): string[] => {
    const paragraphs = text.split(/(\n\s*){2,}/).filter(p => p && p.trim());
    const chunks: string[] = [];
    let currentChunk = "";

    for (const p of paragraphs) {
        if (currentChunk.length + p.length > CHUNK_SIZE) {
            if (currentChunk) chunks.push(currentChunk);
            currentChunk = p;
        } else {
            currentChunk += (currentChunk ? "\n\n" : "") + p;
        }
    }
    if (currentChunk) chunks.push(currentChunk);
    return chunks;
}


export type CharacterProfile = { [key: string]: string };

const getAnalysisPrompt = (text: string, purpose: string, language: 'tr' | 'en', aiDetectionThreshold: number, isChunk: boolean = false): string => {
    const sensitivityMap: { [key: number]: string } = {
        1: "yalnızca çok bariz şekilde YZ tarafından yazılmışsa",
        2: "büyük olasılıkla YZ tarafından yazılmışsa",
        3: "dengeli bir yaklaşımla, YZ olma ihtimali varsa",
        4: "küçük bir ihtimal bile olsa YZ tarafından yazılmış gibi duruyorsa",
        5: "en ufak bir şüphede bile"
    };
    const sensitivityMapEn: { [key: number]: string } = {
        1: "only if it's glaringly obvious it was written by AI",
        2: "if it's highly likely it was written by AI",
        3: "with a balanced approach, if there's a reasonable chance it's AI",
        4: "if there's a slight chance it seems AI-written",
        5: "at the slightest suspicion of being AI-written"
    };

    const finalInstructionsTr = `
6. Metnin genel bir okunabilirlik skorunu (örneğin, "Ortaokul seviyesi için kolay") belirle ve skoru iyileştirmek için metinden spesifik bir cümleyi değiştirerek somut bir öneride bulun. Önerilen cümlede orijinal formatlamayı koru.
7. Sonunda bir "overallFeedback" (genel değerlendirme) özeti sağla.
8. Tüm çıktıyı, sağlanan şemaya sıkı sıkıya uyan bir JSON nesnesi olarak yapılandır. JSON nesnesi dışında herhangi bir metin ekleme.`;

    const finalInstructionsEn = `
6. Determine a general readability score for the text (e.g., "Easy to read for a 10th grader") and provide one concrete suggestion for improvement by rewriting a specific sentence from the text. Preserve original formatting in the suggested sentence.
7. Provide an "overallFeedback" summary at the end.
8. Structure the entire output as a JSON object that strictly follows the provided schema. Do not include any text outside the JSON object.`;

    const chunkInstructionsTr = `6. Sadece paragraf analizlerini içeren 'segments' dizisini döndür. 'overallFeedback' veya 'readability' alanları ekleme.`;
    const chunkInstructionsEn = `6. Return only the 'segments' array containing the paragraph analyses. Do not include 'overallFeedback' or 'readability' fields.`;


    if (language === 'tr') {
        return `Aşağıdaki metni, amacının bir "${purpose}" olduğu varsayımıyla analiz et.
Bir yapay zeka tarafından yazılmış gibi görünüp görünmediğine odaklanan, Gelişmiş Doğal Dil İşleme tekniklerini temel alan, sofistike ve ayrıntılı bir analiz sun.

Bu talimatları izle:
1. Orijinal metni paragraflara ayır. Paragrafları ayırırken \`<b>\`, \`<strong>\`, \`<i>\`, \`<em>\` gibi HTML etiketlerini koru ve "originalParagraph" alanında bu etiketleri olduğu gibi döndür.
2. Her paragraf için, kısa bir genel analiz ('analysis') sun.
3. Ayrıca her paragraf için, 'scores' adında bir nesne oluştur. Bu nesne, aşağıdaki kriterlerin her birini 10 üzerinden puanlayan ve puanın gerekçesini ('rationale') kısaca açıklayan alt nesneler içermelidir:
    - syntacticVariety (Sözdizimsel Çeşitlilik)
    - lexicalRichness (Sözcüksel Zenginlik)
    - idiomaticExpression (Deyimsel Anlatım)
    - nuance (İncelik ve Nüans)
   Her alt nesne { "score": number, "rationale": "string" } yapısında olmalıdır.
4. Bu Gelişmiş Analiz'e dayanarak, her paragraf için yapay zeka tarafından yazılmış olma olasılığını gösteren 0-100 arasında daha isabetli bir güven skoru ('aiGeneratedConfidence') belirle. 100, kesinlikle YZ demek.
5. Sağlanan **${aiDetectionThreshold}/5** YZ Tespit Hassasiyeti seviyesine göre, her paragraf için 'isAiGenerated' boolean bayrağını ayarla. Bu, paragrafı ${sensitivityMap[aiDetectionThreshold]} işaretlemen gerektiği anlamına gelir.
${isChunk ? chunkInstructionsTr : finalInstructionsTr}
Analiz edilecek metin:
---
${text}
---`;
    }
    // English prompt
    return `Analyze the following text, assuming its intended purpose is a "${purpose}".
Provide a sophisticated and detailed analysis, based on advanced Natural Language Processing techniques, focusing on whether it sounds like it was written by an AI.

Follow these instructions:
1. Split the original text into paragraphs. When splitting, preserve any HTML formatting tags like \`<b>\`, \`<strong>\`, \`<i>\`, \`<em>\` and return them within the "originalParagraph" field.
2. For each paragraph, provide a concise general analysis ('analysis').
3. Also for each paragraph, create an object named 'scores'. This object must contain sub-objects for each of the following criteria, scoring each out of 10 and providing a brief rationale for the score:
    - syntacticVariety
    - lexicalRichness
    - idiomaticExpression
    - nuance
   Each sub-object must be in the format { "score": number, "rationale": "string" }.
4. Based on this Advanced Analysis, determine a more accurate confidence score from 0-100 ('aiGeneratedConfidence') indicating the likelihood it was AI-generated. 100 means absolute certainty.
5. Based on the provided **AI Detection Sensitivity of ${aiDetectionThreshold}/5**, set the 'isAiGenerated' boolean flag for each paragraph. This means you should flag a paragraph ${sensitivityMapEn[aiDetectionThreshold]}.
${isChunk ? chunkInstructionsEn : finalInstructionsEn}

The text to analyze is:
---
${text}
---`;
};


export const analyzeText = async (text: string, purpose: string, language: 'tr' | 'en', aiDetectionThreshold: number, onProgress?: ProgressCallback): Promise<AnalysisReport> => {
    const cacheKey = `analyze_v4_fast_${language}_${aiDetectionThreshold}_${purpose}_${text}`;
    if (apiCache.has(cacheKey)) {
        return Promise.resolve(apiCache.get(cacheKey));
    }
    
    // To increase stability and prevent timeouts, analysis always uses the 'gemini-2.5-flash' model.
    const modelName = 'gemini-2.5-flash';
    // The timeout for analysis has been increased to 120 seconds.
    const timeout = ANALYSIS_TIMEOUT;

    const scoreProperty = {
        type: Type.OBJECT,
        properties: {
            score: { type: Type.NUMBER, description: "Score from 0 to 10" },
            rationale: { type: Type.STRING, description: "Brief justification for the score" },
        },
        required: ["score", "rationale"],
    };

    const segmentSchemaProperties = {
        originalParagraph: { type: Type.STRING },
        analysis: { type: Type.STRING },
        isAiGenerated: { type: Type.BOOLEAN },
        aiGeneratedConfidence: { type: Type.NUMBER },
        scores: {
            type: Type.OBJECT,
            properties: {
                syntacticVariety: scoreProperty,
                lexicalRichness: scoreProperty,
                idiomaticExpression: scoreProperty,
                nuance: scoreProperty,
            },
            required: ["syntacticVariety", "lexicalRichness", "idiomaticExpression", "nuance"],
        },
    };

    const callApi = async (prompt: string, schema: any) => {
        const responsePromise = ai.models.generateContent({
            model: modelName,
            contents: prompt,
            config: {
                responseMimeType: "application/json",
                responseSchema: schema,
            },
        });
        const response: GenerateContentResponse = await withTimeout(responsePromise, timeout);
        try {
            return JSON.parse(response.text.trim());
        } catch (e) {
            console.error("Failed to parse JSON from Gemini response:", response.text);
            throw new Error("Yapay zeka modelinden geçersiz bir format alındı.");
        }
    };

    try {
        onProgress?.('Başlatılıyor...');
        const chunks = text.length <= CHUNK_SIZE ? [text] : splitTextIntoChunks(text);
        const totalChunks = chunks.length;

        if (totalChunks === 1) {
            onProgress?.(`Analiz ediliyor...`);
            const prompt = getAnalysisPrompt(text, purpose, language, aiDetectionThreshold, false);
            const schema = {
                type: Type.OBJECT,
                properties: {
                    overallFeedback: { type: Type.STRING },
                    segments: {
                        type: Type.ARRAY,
                        items: {
                            type: Type.OBJECT,
                            properties: segmentSchemaProperties,
                            required: ["originalParagraph", "analysis", "isAiGenerated", "aiGeneratedConfidence", "scores"],
                        },
                    },
                    readability: {
                        type: Type.OBJECT,
                        properties: {
                            score: { type: Type.STRING },
                            suggestion: { type: Type.STRING },
                        },
                        required: ["score", "suggestion"],
                    }
                },
                required: ["overallFeedback", "segments", "readability"],
            };
            const fullReport = await callApi(prompt, schema);
            fullReport.segments.forEach((segment: any) => {
                segment.image = undefined;
                segment.isGeneratingImage = false;
            });
            apiCache.set(cacheKey, fullReport);
            return fullReport;
        }

        // --- Multi-chunk logic ---
        const allSegments: AnalysisSegment[] = [];
        const segmentSchema = {
            type: Type.OBJECT,
            properties: {
                segments: {
                    type: Type.ARRAY,
                    items: {
                        type: Type.OBJECT,
                        properties: segmentSchemaProperties,
                        required: ["originalParagraph", "analysis", "isAiGenerated", "aiGeneratedConfidence", "scores"],
                    },
                },
            },
            required: ["segments"],
        };

        for (let i = 0; i < totalChunks; i++) {
            onProgress?.(`Analiz ediliyor... Parça ${i + 1}/${totalChunks}`);
            const chunkPrompt = getAnalysisPrompt(chunks[i], purpose, language, aiDetectionThreshold, true);
            const parsedResponse = await callApi(chunkPrompt, segmentSchema);
            if (parsedResponse && Array.isArray(parsedResponse.segments)) {
                allSegments.push(...parsedResponse.segments);
            } else {
                console.warn("Invalid or empty segment structure from chunk:", parsedResponse);
            }
            if (i < totalChunks - 1) {
                await sleep(1100); // Rate limit control
            }
        }
        
        onProgress?.('Rapor oluşturuluyor...');
        
        const totalSegmentsCount = allSegments.length;
        const aiFlaggedCount = allSegments.filter(s => s.isAiGenerated).length;

        const overallFeedback = language === 'tr' 
            ? `Bu metin uzunluğu nedeniyle parçalar halinde analiz edildi. Toplam ${totalSegmentsCount} paragraftan ${aiFlaggedCount} tanesi potansiyel olarak YZ tarafından oluşturulmuş olarak işaretlendi. Detaylı bilgi için lütfen aşağıdaki paragraf bazında incelemeye bakın.`
            : `This text was analyzed in chunks due to its length. Out of ${totalSegmentsCount} total paragraphs, ${aiFlaggedCount} were flagged as potentially AI-generated. Please see the paragraph-by-paragraph breakdown below for detailed insights.`;

        allSegments.forEach((segment: any) => {
            segment.image = undefined;
            segment.isGeneratingImage = false;
        });

        const finalReport = {
            overallFeedback: overallFeedback,
            readability: null, 
            segments: allSegments,
        };
        apiCache.set(cacheKey, finalReport);
        return finalReport;

    } catch (error) {
        console.error("Error in analyzeText:", error);
        const errorMessage = String(error);
        if (error instanceof TimeoutError) {
            const message = language === 'tr' 
                ? "Analiz işlemi zaman aşımına uğradı. Bu işlem uzun metinlerde beklenenden uzun sürebilir. Lütfen tekrar deneyin."
                : "The analysis operation timed out. This can happen with long texts. Please try again.";
            throw new Error(message);
        }
        if (errorMessage.includes('429') || errorMessage.includes('RESOURCE_EXHAUSTED')) {
             const message = language === 'tr'
                ? "API kullanım limitine ulaşıldı. Lütfen bir süre bekleyip tekrar deneyin."
                : "API rate limit reached. Please wait a moment and try again.";
             throw new Error(message);
        }
        const genericMessage = language === 'tr' ? "Analiz sırasında bir hata oluştu. Lütfen tekrar deneyin." : "An error occurred during analysis. Please try again.";
        throw new Error(genericMessage);
    }
};

const getHumanizePrompt = (text: string, tone: string, sentenceComplexity: number, verbosity: number, language: 'tr' | 'en', context?: string): string => {
    const contextInstruction = context ? (language === 'tr' ? `\nÖnceki bölüm şu şekilde bitti, bu bağlamı dikkate alarak devam et: "${context}"` : `\nThe previous section ended like this, continue from this context: "${context}"`) : '';

    if (language === 'tr') {
        return `Aşağıdaki metni, orijinal anlamını ve tüm detaylarını koruyarak daha insani bir dille yeniden yaz.

Yeniden yazarken şu kurallara **kesinlikle** uymalısın:
1.  **EKSİKSİZ İÇERİK:** Orijinal metindeki **tüm bilgileri, fikirleri ve detayları eksiksiz bir şekilde koru**. Yeniden yazılmış metin, orijinalinden bilgi kaybetmemeli veya önemli ölçüde daha kısa olmamalıdır.
2.  **PARAGRAF YAPISINI KORU:** Orijinal metnin paragraf yapısını **aynen koru**. Paragrafları birleştirme, bölme veya sırasını değiştirme.
3.  **NOKTALAMA VE YAZIM:** Cümle sonlarındaki noktaları, virgülleri ve diğer noktalama işaretlerini doğru ve tutarlı bir şekilde kullan. Dil bilgisi kurallarına dikkat et.
4.  **FORMATI KORU:** Metin içindeki \`<b>\`, \`<strong>\`, \`<i>\`, \`<em>\` gibi HTML formatlama etiketlerini koru ve yeniden yazılmış metinde uygun yerlere yerleştir.
5.  **DOĞALLIK VE AKICILIK:** Cümle yapılarını çeşitlendir, daha doğal ifadeler kullan ve metni daha akıcı hale getirerek yapay zeka tarafından yazılmış hissini ortadan kaldır.
${contextInstruction}

Genel Ayarlar:
- Ton: **${tone}**
- Cümle Karmaşıklığı: **${sentenceComplexity}/5** (1 çok basit, 5 karmaşık)
- Ayrıntı Düzeyi: **${verbosity}/5** (1 çok öz, 5 ayrıntılı)

Çıktıyı, yalnızca yeniden yazılmış metni ('humanizedText') içeren bir JSON nesnesi olarak biçimlendir. Başka hiçbir açıklama ekleme.
    
Metin:
---
${text}
---`;
    }
    // English prompt
    return `Rewrite the following text to sound more human, preserving its original meaning and all details.

You must **strictly** follow these rules for the rewrite:
1.  **COMPLETE CONTENT:** **Preserve all information, ideas, and details from the original text completely**. The rewritten text should not lose information or be significantly shorter than the original.
2.  **PRESERVE PARAGRAPH STRUCTURE:** **Maintain the exact paragraph structure of the original text**. Do not merge, split, or reorder paragraphs.
3.  **PUNCTUATION & GRAMMAR:** Use correct and consistent punctuation, including periods at the end of sentences and commas. Pay attention to grammar.
4.  **PRESERVE FORMATTING:** Retain any HTML formatting tags like \`<b>\`, \`<strong>\`, \`<i>\`, \`<em>\` from the original text and place them appropriately in the rewritten text.
5.  **NATURALNESS & FLUENCY:** Diversify sentence structures, use more natural phrasing, and make the text more fluid to remove the AI-written feel.
${contextInstruction}

General Settings:
- Tone: **${tone}**
- Sentence Complexity: **${sentenceComplexity}/5** (1 is very simple, 5 is complex)
- Verbosity: **${verbosity}/5** (1 is very concise, 5 is detailed)

Format the output as a JSON object containing only the rewritten text ('humanizedText'). Do not add any other explanations.
    
Text:
---
${text}
---`;
};

export const humanizeText = async (text: string, tone: string, sentenceComplexity: number, verbosity: number, language: 'tr' | 'en', onProgress?: ProgressCallback): Promise<string> => {
    const cacheKey = `humanize_v3_${language}_${tone}_${sentenceComplexity}_${verbosity}_${text}`;
    if (apiCache.has(cacheKey)) {
        return Promise.resolve(apiCache.get(cacheKey));
    }

    const modelName = 'gemini-2.5-flash';
    const timeout = TEXT_GENERATION_TIMEOUT;
    
    const callApi = async (prompt: string) => {
        const responsePromise = ai.models.generateContent({
            model: modelName,
            contents: prompt,
            config: {
                responseMimeType: "application/json",
                responseSchema: {
                    type: Type.OBJECT,
                    properties: { humanizedText: { type: Type.STRING } },
                    required: ["humanizedText"],
                },
            },
        });
        const response: GenerateContentResponse = await withTimeout(responsePromise, timeout);
        const parsedResponse = JSON.parse(response.text.trim());
        if (parsedResponse && typeof parsedResponse.humanizedText === 'string') {
            return parsedResponse.humanizedText;
        } else {
            throw new Error("API'den insanlaştırma için geçersiz JSON yapısı alındı.");
        }
    };
    
    try {
        onProgress?.('Başlatılıyor...');
        const chunks = text.length <= CHUNK_SIZE ? [text] : splitTextIntoChunks(text);
        const totalChunks = chunks.length;
        let fullHumanizedText = '';
        let context = '';

        for (let i = 0; i < totalChunks; i++) {
            onProgress?.(`İnsanlaştırılıyor... Parça ${i + 1}/${totalChunks}`);
            const prompt = getHumanizePrompt(chunks[i], tone, sentenceComplexity, verbosity, language, context);
            const humanizedChunk = await callApi(prompt);
            
            fullHumanizedText += (i > 0 ? '\n\n' : '') + humanizedChunk;
            
            const sentences = humanizedChunk.match(/[^.!?]+[.!?]+/g) || [];
            context = sentences.slice(-2).join(' ').trim();
            if (i < totalChunks - 1) {
                await sleep(1100); // Rate limit control
            }
        }
        
        apiCache.set(cacheKey, fullHumanizedText);
        return fullHumanizedText;

    } catch (error) {
        console.error("Error in humanizeText:", error);
        const errorMessage = String(error);
        if (error instanceof TimeoutError) {
             const message = language === 'tr' 
                ? "İnsanlaştırma işlemi zaman aşımına uğradı. Lütfen tekrar deneyin."
                : "The humanization operation timed out. Please try again.";
            throw new Error(message);
        }
        if (errorMessage.includes('429') || errorMessage.includes('RESOURCE_EXHAUSTED')) {
             const message = language === 'tr'
                ? "API kullanım limitine ulaşıldı. Lütfen bir süre bekleyip tekrar deneyin."
                : "API rate limit reached. Please wait a moment and try again.";
             throw new Error(message);
        }
        const genericMessage = language === 'tr' ? "Yapay zeka modeli ile insanlaştırma için iletişim kurulamadı." : "Failed to communicate with the AI model for humanization.";
        throw new Error(genericMessage);
    }
};

const getClarifyingQuestionsPrompt = (topic: string, language: 'tr' | 'en'): string => {
  if (language === 'tr') {
    return `Bir yazma asistanı olarak, kullanıcının "${topic}" konusundaki fikrini geliştirmesine yardımcı olmak için 3-4 adet netleştirici soru oluştur. Sorular, karakterler, ortam, ana mesaj veya hedef kitle gibi unsurları derinleştirmeli. Cevabını yalnızca bir JSON string dizisi olarak döndür.`;
  }
  return `As a writing assistant, generate 3-4 clarifying questions to help a user flesh out their idea on the topic: "${topic}". The questions should prompt for more detail about characters, setting, main message, or target audience. Return your response only as a JSON array of strings.`;
};


export const getClarifyingQuestions = async (topic: string, language: 'tr' | 'en'): Promise<string[]> => {
  try {
    const prompt = getClarifyingQuestionsPrompt(topic, language);
    const responsePromise = ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: prompt,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            questions: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
            },
          },
          required: ["questions"],
        },
      },
    });
    
    const response: GenerateContentResponse = await withTimeout(responsePromise, TEXT_GENERATION_TIMEOUT);
    const jsonString = response.text.trim();
    const parsedResponse = JSON.parse(jsonString);

    if (parsedResponse && Array.isArray(parsedResponse.questions)) {
      return parsedResponse.questions;
    } else {
      throw new Error("Sorular için geçersiz JSON yapısı.");
    }
  } catch (error) {
    console.error("Error getting clarifying questions:", error);
    if (error instanceof TimeoutError) {
        throw new Error("Sorular oluşturulurken zaman aşımına uğradı.");
    }
    throw new Error("Netleştirici sorular alınamadı.");
  }
};

const generateInitialTextPrompt = (topic: string, qaPairs: { question: string; answer: string }[], language: 'tr' | 'en'): string => {
  const qaString = qaPairs.map(qa => `${language === 'tr' ? 'Soru' : 'Q'}: ${qa.question}\n${language === 'tr' ? 'Cevap' : 'A'}: ${qa.answer}`).join('\n\n');
  
  if (language === 'tr') {
    return `Bir yazar olarak, aşağıdaki bilgileri kullanarak bir taslak metin oluştur.
Konu: ${topic}

Kullanıcının cevapladığı sorular:
${qaString}

Bu bilgilere dayanarak, iyi yapılandırılmış, ilgi çekici bir başlangıç metni yaz. Sadece üretilen metni döndür.`;
  }
  return `As a writer, create a draft text using the following information.
Topic: ${topic}

Questions answered by the user:
${qaString}

Based on this information, write a well-structured, engaging initial text. Return only the generated text.`;
};

export const generateInitialText = async (topic: string, qaPairs: { question: string; answer: string }[], language: 'tr' | 'en'): Promise<string> => {
  try {
    const prompt = generateInitialTextPrompt(topic, qaPairs, language);
    const responsePromise = ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: prompt,
    });

    const response: GenerateContentResponse = await withTimeout(responsePromise, TEXT_GENERATION_TIMEOUT);
    return response.text.trim();
  } catch (error) {
    console.error("Error generating initial text:", error);
     if (error instanceof TimeoutError) {
        throw new Error("Metin oluşturulurken zaman aşımına uğradı.");
    }
    throw new Error("Başlangıç metni oluşturulamadı.");
  }
};

const getSuggestTitlesPrompt = (text: string, purpose: string, language: 'tr' | 'en'): string => {
    if (language === 'tr') {
        return `Aşağıdaki metnin içeriğine ve "${purpose}" olan amacına dayanarak 5 adet yaratıcı, ilgi çekici ve uygun başlık öner. Cevabını sadece bir JSON string dizisi olarak döndür.`;
    }
    return `Based on the content and intended purpose ("${purpose}") of the following text, suggest 5 creative, engaging, and suitable titles. Return your response only as a JSON array of strings.`;
};

export const suggestTitles = async (text: string, purpose: string, language: 'tr' | 'en'): Promise<string[]> => {
    const cacheKey = `suggestTitles_v1_${language}_${purpose}_${text}`;
    if (apiCache.has(cacheKey)) {
        return Promise.resolve(apiCache.get(cacheKey));
    }
    try {
        const prompt = getSuggestTitlesPrompt(text, purpose, language);
        const responsePromise = ai.models.generateContent({
            model: 'gemini-2.5-flash',
            contents: prompt,
            config: {
                responseMimeType: "application/json",
                responseSchema: {
                    type: Type.OBJECT,
                    properties: {
                        titles: {
                            type: Type.ARRAY,
                            items: { type: Type.STRING },
                        },
                    },
                    required: ["titles"],
                },
            },
        });

        const response: GenerateContentResponse = await withTimeout(responsePromise, TEXT_GENERATION_TIMEOUT);
        const jsonString = response.text.trim();
        const parsedResponse = JSON.parse(jsonString);

        if (parsedResponse && Array.isArray(parsedResponse.titles)) {
            apiCache.set(cacheKey, parsedResponse.titles);
            return parsedResponse.titles;
        } else {
            throw new Error("Başlıklar için geçersiz JSON yapısı.");
        }
    } catch (error) {
        console.error("Error suggesting titles:", error);
        if (error instanceof TimeoutError) {
            throw new Error("Başlık önerileri alınırken zaman aşımına uğradı.");
        }
        throw new Error("Başlık önerileri alınamadı.");
    }
};

const getExtractCharactersPrompt = (text: string, language: 'tr' | 'en'): string => {
    if (language === 'tr') {
        return `Aşağıdaki metni analiz et ve tekrar eden tüm karakterleri, nesneleri ve mekanları belirle. Her biri için, bir resim oluşturma modeline girdi olarak uygun, kısa ama ayrıntılı bir görsel açıklama sağla. Tutarlılığı sağlamak için kilit özellikleri (saç rengi, kıyafet, belirgin işaretler vb.) dahil et. Cevabını, anahtarların karakter adları (örn: 'Sovalye', 'Ejderha') ve değerlerin açıklamalar olduğu bir JSON nesnesi olarak döndür.`;
    }
    return `Analyze the following text and identify all recurring characters, objects, and locations. For each, provide a concise but detailed visual description suitable as input for an image generation model. Include key features (hair color, clothing, distinguishing marks, etc.) to ensure consistency. Return your response as a JSON object where keys are the character names (e.g., 'Knight', 'Dragon') and values are the descriptions.`;
};

export const extractCharacterProfiles = async (fullText: string, language: 'tr' | 'en'): Promise<CharacterProfile> => {
    const cacheKey = `extractProfiles_v1_${language}_${fullText}`;
    if (apiCache.has(cacheKey)) {
        return Promise.resolve(apiCache.get(cacheKey));
    }
    try {
        const prompt = getExtractCharactersPrompt(fullText, language);
        const responsePromise = ai.models.generateContent({
            model: 'gemini-2.5-flash',
            contents: prompt,
            config: {
                responseMimeType: "application/json",
            },
        });

        const response: GenerateContentResponse = await withTimeout(responsePromise, TEXT_GENERATION_TIMEOUT);
        const jsonString = response.text.trim();
        const profiles = JSON.parse(jsonString);
        apiCache.set(cacheKey, profiles);
        return profiles;
    } catch (error) {
        console.error("Error extracting character profiles:", error);
        if (error instanceof TimeoutError) {
            throw new Error("Karakter profilleri çıkarılırken zaman aşımına uğradı.");
        }
        throw new Error("Karakter profilleri çıkarılamadı.");
    }
};

const getGenerateImagePrompt = (paragraphText: string, profiles: CharacterProfile, language: 'tr' | 'en'): string => {
    const profileString = Object.entries(profiles)
      .map(([key, value]) => `${key}: ${value}`)
      .join('\n');
    
    if (language === 'tr') {
        return `Aşağıdaki sahneye dayalı bir resim oluştur.
**Karakter Tutarlılığı Talimatları:** Bahsedilen karakterler için bu açıklamaları kullan:
---
${profileString}
---
**Sahne Açıklaması:** "${paragraphText}"
Bu sahnenin fotogerçekçi, sinematik bir görüntüsünü oluştur.`;
    }
    return `Generate an image based on the following scene.
**Character Consistency Instructions:** Use these descriptions for any characters mentioned:
---
${profileString}
---
**Scene Description:** "${paragraphText}"
Create a photorealistic, cinematic image of this scene.`;
}

export const generateImageForText = async (paragraphText: string, profiles: CharacterProfile, language: 'tr' | 'en'): Promise<string> => {
    try {
        const prompt = getGenerateImagePrompt(paragraphText, profiles, language);
        const responsePromise = ai.models.generateImages({
            model: 'imagen-4.0-generate-001',
            prompt: prompt,
            config: {
                numberOfImages: 1,
                outputMimeType: 'image/png',
                aspectRatio: '16:9',
            },
        });

        const response: GenerateImagesResponse = await withTimeout(responsePromise, IMAGE_GENERATION_TIMEOUT);
        const base64ImageBytes = response.generatedImages[0].image.imageBytes;
        return `data:image/png;base64,${base64ImageBytes}`;
    } catch (error) {
        console.error("Error generating image:", error);
        if (error instanceof TimeoutError) {
            throw new Error("Görsel oluşturma işlemi zaman aşımına uğradı. Bu işlem normalden uzun sürebilir, lütfen tekrar deneyin.");
        }
        throw new Error("Görsel oluşturulamadı.");
    }
};

const getSummarizePrompt = (text: string, language: 'tr' | 'en', isFinal: boolean = false): string => {
    const finalPromptInstruction = isFinal ? "Aşağıdaki özet metinlerini tek ve akıcı bir nihai özet halinde birleştir. " : "";
    if (language === 'tr') {
      return `${finalPromptInstruction}Aşağıdaki metni, ana fikirlerini ve kilit noktalarını koruyarak kısa ve anlaşılır bir şekilde özetle. Özet, metnin özünü yansıtmalı. Sadece ve sadece özet metnini döndür. Başka hiçbir açıklama veya giriş cümlesi ekleme.
      ---
      ${text}
      ---`;
    }
    return `${isFinal ? "Combine the following summary texts into a single, coherent final summary. " : ""}Summarize the following text concisely and clearly, preserving its main ideas and key points. The summary should reflect the essence of the text. Return only and exclusively the summary text. Do not add any other explanation or introductory phrases.
      ---
      ${text}
      ---`;
  };

export const summarizeText = async (text: string, language: 'tr' | 'en', onProgress?: ProgressCallback): Promise<string> => {
    const cacheKey = `summarize_v2_${language}_${text}`;
    if (apiCache.has(cacheKey)) {
        return Promise.resolve(apiCache.get(cacheKey));
    }
    const callApi = async (prompt: string) => {
         const responsePromise = ai.models.generateContent({
            model: 'gemini-2.5-flash',
            contents: prompt,
        });
        const response: GenerateContentResponse = await withTimeout(responsePromise, TEXT_GENERATION_TIMEOUT);
        return response.text.trim();
    }
    try {
        onProgress?.('Başlatılıyor...');
        const chunks = text.length <= CHUNK_SIZE ? [text] : splitTextIntoChunks(text);
        const totalChunks = chunks.length;

        if (totalChunks === 1) {
            const prompt = getSummarizePrompt(chunks[0], language);
            const result = await callApi(prompt);
            apiCache.set(cacheKey, result);
            return result;
        }

        const summaries: string[] = [];
        for (let i = 0; i < totalChunks; i++) {
            onProgress?.(`Özetleniyor... Parça ${i + 1}/${totalChunks}`);
            const prompt = getSummarizePrompt(chunks[i], language);
            const chunkSummary = await callApi(prompt);
            summaries.push(chunkSummary);
            if (i < totalChunks - 1) {
                await sleep(1100); // Rate limit control
            }
        }

        onProgress?.('Özet birleştiriliyor...');
        const finalSummary = summaries.join('\n\n');
        apiCache.set(cacheKey, finalSummary);
        return finalSummary;

    } catch (error) {
      console.error("Error in summarizeText:", error);
      const errorMessage = String(error);
      if (error instanceof TimeoutError) {
        throw new Error(error.message || "Özetleme işlemi zaman aşımına uğradı. Lütfen tekrar deneyin.");
      }
      if (errorMessage.includes('429') || errorMessage.includes('RESOURCE_EXHAUSTED')) {
           const message = language === 'tr'
              ? "API kullanım limitine ulaşıldı. Lütfen bir süre bekleyip tekrar deneyin."
              : "API rate limit reached. Please wait a moment and try again.";
           throw new Error(message);
      }
      throw new Error("Yapay zeka modeli ile özetleme için iletişim kurulamadı.");
    }
  };
  
const getRegenerateParagraphPrompt = (paragraph: string, analysisSegment: AnalysisSegment, language: 'tr' | 'en'): string => {
    const feedbackSummary: string[] = [];
    if (analysisSegment.scores) {
        if (analysisSegment.scores.syntacticVariety.score < 7) feedbackSummary.push(language === 'tr' ? `sözdizimsel çeşitliliği artır (mevcut gerekçe: "${analysisSegment.scores.syntacticVariety.rationale}")` : `increase syntactic variety (current rationale: "${analysisSegment.scores.syntacticVariety.rationale}")`);
        if (analysisSegment.scores.lexicalRichness.score < 7) feedbackSummary.push(language === 'tr' ? `sözcüksel zenginliği geliştir (mevcut gerekçe: "${analysisSegment.scores.lexicalRichness.rationale}")` : `improve lexical richness (current rationale: "${analysisSegment.scores.lexicalRichness.rationale}")`);
        if (analysisSegment.scores.idiomaticExpression.score < 7) feedbackSummary.push(language === 'tr' ? `ifadeleri daha deyimsel ve doğal hale getir (mevcut gerekçe: "${analysisSegment.scores.idiomaticExpression.rationale}")` : `make expressions more idiomatic and natural (current rationale: "${analysisSegment.scores.idiomaticExpression.rationale}")`);
        if (analysisSegment.scores.nuance.score < 7) feedbackSummary.push(language === 'tr' ? `anlatıma incelik ve nüans kat (mevcut gerekçe: "${analysisSegment.scores.nuance.rationale}")` : `add subtlety and nuance (current rationale: "${analysisSegment.scores.nuance.rationale}")`);
    }
    
    const feedbackString = feedbackSummary.length > 0 ? feedbackSummary.join(', ') : (language === 'tr' ? analysisSegment.analysis : analysisSegment.analysis);

    if (language === 'tr') {
        return `Aşağıdaki paragrafı, analizden gelen şu geri bildirimlere dayanarak yeniden yaz ve iyileştir: "${feedbackString}".
Paragrafın ana fikrini, anlamını ve tonunu koru, ancak belirtilen zayıflıkları gider. Orijinal HTML formatlama etiketlerini (\`<b>\`, \`<i>\` vb.) koru.
Sadece ve sadece yeniden yazılmış paragraf metnini döndür. Başka hiçbir açıklama ekleme.

Orijinal Paragraf:
---
${paragraph}
---`;
    }

    return `Rewrite and improve the following paragraph based on this feedback from an analysis: "${feedbackString}".
Preserve the main idea, meaning, and tone of the paragraph, but address the identified weaknesses. Preserve original HTML formatting tags (like \`<b>\`, \`<i>\`, etc.).
Return only and exclusively the rewritten paragraph text. Do not add any other explanations.

Original Paragraph:
---
${paragraph}
---`;
};

export const regenerateParagraph = async (paragraph: string, analysisSegment: AnalysisSegment, language: 'tr' | 'en'): Promise<string> => {
    try {
        const prompt = getRegenerateParagraphPrompt(paragraph, analysisSegment, language);
        const responsePromise = ai.models.generateContent({
            model: 'gemini-2.5-flash',
            contents: prompt,
        });

        const response: GenerateContentResponse = await withTimeout(responsePromise, TEXT_GENERATION_TIMEOUT);
        return response.text.trim();
    } catch (error) {
        console.error("Error regenerating paragraph:", error);
        if (error instanceof TimeoutError) {
            throw new Error(language === 'tr' ? "Paragraf iyileştirme işlemi zaman aşımına uğradı." : "Paragraph improvement operation timed out.");
        }
        throw new Error(language === 'tr' ? "Paragraf yeniden oluşturulamadı." : "Failed to regenerate paragraph.");
    }
};