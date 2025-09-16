// =========================
// Prompt Templates
// =========================
const promptTemplates = {
  summarize: "Summarize the following text clearly and concisely:\n\n{input}",
  explain: "Explain the following in simple, clear terms:\n\n{input}",
  generate_code: "Generate working {language} code for the following request:\n\n{input}",
  translate: "Translate the following text into {target_language}:\n\n{input}",
  email: "Draft a professional email with this request:\n\n{input}",
  analyze: "Analyze the following and provide insights:\n\n{input}",
  brainstorm: "Brainstorm creative ideas for:\n\n{input}",
  compare: "Compare and contrast:\n\n{input}",
  rewrite: "Rewrite the following text more effectively:\n\n{input}",
  outline: "Create a structured outline for:\n\n{input}",
};

// =========================
// Example phrases for each intent
// =========================
const intentExamples = {
  summarize: ["summarize this", "shorten", "make a summary", "tl;dr"],
  explain: ["explain this", "clarify", "help me understand", "make simple"],
  generate_code: ["write code", "generate script", "program in", "python function"],
  translate: ["translate to spanish", "convert language", "in french", "how to say"],
  email: ["write an email", "compose message", "professional email", "send email"],
  analyze: ["analyze data", "deep dive", "what are insights", "critical review"],
  brainstorm: ["ideas for", "brainstorm", "suggest concepts", "creative ideas"],
  compare: ["compare A and B", "difference between", "contrast", "versus"],
  rewrite: ["rewrite this", "paraphrase", "make better writing", "improve text"],
  outline: ["outline this", "structure", "give bullet points", "plan"],
};

// =========================
// Language Map
// =========================
const langMap = {
  eng: "English",
  fra: "French",
  spa: "Spanish",
  deu: "German",
  cmn: "Chinese",
  jpn: "Japanese",
};

// =========================
// Simple fallback intent detection
// =========================
function detectIntentSimple(input) {
  const text = input.toLowerCase();
  if (text.includes("summarize") || text.includes("shorten")) return "summarize";
  if (text.includes("code") || text.includes("script") || text.includes("program")) return "generate_code";
  if (text.includes("translate") || text.includes("in ")) return "translate";
  if (text.includes("email")) return "email";
  if (text.includes("analyze")) return "analyze";
  if (text.includes("brainstorm") || text.includes("idea")) return "brainstorm";
  if (text.includes("compare") || text.includes("versus")) return "compare";
  if (text.includes("rewrite") || text.includes("paraphrase")) return "rewrite";
  if (text.includes("outline") || text.includes("structure")) return "outline";
  return "explain";
}

// =========================
// Proper cosine similarity
// =========================
function normalizeTensor(t) {
  return tf.div(t, tf.norm(t, "euclidean", 1));
}

// =========================
// Semantic intent detection
// =========================
async function detectIntent(input, embedder) {
  input = input.trim();
  let bestIntent = "explain";
  let bestScore = -Infinity;

  for (const [intent, examples] of Object.entries(intentExamples)) {
    // Embed input + examples together
    const embeddings = await embedder.embed([input, ...examples]);
    const inputEmb = embeddings.slice([0, 0], [1]);
    const intentEmbs = embeddings.slice([1]);

    // Normalize (cosine similarity)
    const inputNorm = normalizeTensor(inputEmb);
    const intentNorms = normalizeTensor(intentEmbs);

    const sims = tf.matMul(inputNorm, intentNorms, false, true);
    const scores = await sims.data();

    const maxSim = Math.max(...scores);
    if (maxSim > bestScore) {
      bestScore = maxSim;
      bestIntent = intent;
    }
  }

  return bestIntent;
}

// =========================
// Language detection
// =========================
function detectLanguage(text) {
  if (typeof franc !== "undefined") {
    const langCode = franc(text);
    return langMap[langCode] || "target language";
  }

  const low = text.toLowerCase();
  if (low.includes("spanish") || low.includes("español")) return "Spanish";
  if (low.includes("french") || low.includes("français")) return "French";
  if (low.includes("german") || low.includes("deutsch")) return "German";
  if (low.includes("chinese") || low.includes("中文")) return "Chinese";
  if (low.includes("japanese") || low.includes("日本語")) return "Japanese";
  return "target language";
}

// =========================
// Prompt construction
// =========================
// Build an instruction asking Gemini to produce ONLY an engineered prompt
function buildPromptEngineeringInstruction(intent, userInput, model) {
  if (model === "gemini") {
    return `
You are an elite prompt engineer optimizing for Google Gemini.
Follow Gemini's strengths in multi-turn reasoning and concise tasking.

Rules:
- Output ONLY the engineered prompt, no explanations.
- Use sections: Role, Task, Input, Constraints, Output requirements, Process.
- Be concise and scannable.
- Include questions the model should ask for missing critical details.
- Do not ask clarifying questions unless there is critical missing information that prevents a correct or safe answer.
- Be clear, concise, and helpful.
- Rewrite the request into a detailed, clear, and optimized prompt for AI tools. Use concise yet specific language.

Intent: ${intent}
User Request:
${userInput}
    `;
  }

  if (model === "gpt4") {
    return `
You are an elite prompt engineer optimizing for OpenAI GPT-4.
GPT-4 benefits from detailed role, explicit reasoning, and examples.

Rules:
- Output ONLY the engineered prompt, no explanations.
- Use sections: Role, Task, Input, Constraints, Output requirements, Process.
- Be concise and scannable.
- Include questions the model should ask for missing critical details.
- Do not ask clarifying questions unless there is critical missing information that prevents a correct or safe answer.
- Be clear, concise, and helpful.
- Rewrite the request into a detailed, clear, and optimized prompt for AI tools. Use concise yet specific language.

Intent: ${intent}
User Request:
${userInput}
    `;
  }

  if (model === "claude") {
    return `
You are an elite prompt engineer optimizing for Anthropic Claude.
Claude performs best with constitutional AI style, ethical framing, and structured input.

Rules:
- Output ONLY the engineered prompt, no explanations.
- Use sections: Role, Task, Input, Constraints, Output requirements, Process.
- Be concise and scannable.
- Include questions the model should ask for missing critical details.
- Do not ask clarifying questions unless there is critical missing information that prevents a correct or safe answer.
- Be clear, concise, and helpful.
- Rewrite the request into a detailed, clear, and optimized prompt for AI tools. Use concise yet specific language.

Intent: ${intent}
User Request:
${userInput}
    `;
  }

  if (model === "llama") {
    return `
You are an elite prompt engineer optimizing for Meta LLaMA.
LLaMA benefits from concise role/task separation and token efficiency.

Rules:
- Output ONLY the engineered prompt, no explanations.
- Use sections: Role, Task, Input, Constraints, Output requirements, Process.
- Be concise and scannable.
- Include questions the model should ask for missing critical details.
- Do not ask clarifying questions unless there is critical missing information that prevents a correct or safe answer.
- Be clear, concise, and helpful.
- Rewrite the request into a detailed, clear, and optimized prompt for AI tools. Use concise yet specific language.

Intent: ${intent}
User Request:
${userInput}
    `;
  }

  // Default fallback
  return `
You are an elite prompt engineer.
Your goal is to craft the most effective prompt for the intent: "${intent}"

Rules:
- Output ONLY the engineered prompt, no explanations.
- Use sections: Role, Task, Input, Constraints, Output requirements, Process.
- Be concise and scannable.
- Include questions the model should ask for missing critical details.
- Do not ask clarifying questions unless there is critical missing information that prevents a correct or safe answer.
- Be clear, concise, and helpful.
- Rewrite the request into a detailed, clear, and optimized prompt for AI tools. Use concise yet specific language.

User Request:
${userInput}
  `;
}

// =========================
// Main export
// =========================
export async function generatePrompt(userInput) {
  let model = "gemini"; // default
  try {
    const items = await chrome.storage.local.get(['target_model']);
    if (items.target_model) model = items.target_model;
  } catch (e) {
    console.warn("No model found, defaulting to Gemini");
  }

  try {
    if (typeof use !== "undefined" && typeof use.load === "function" && typeof tf !== "undefined") {
      const embedder = await use.load();
      const intent = await detectIntent(userInput, embedder);
      const filledPrompt = buildPromptEngineeringInstruction(intent, userInput, model);
      return { intent, filledPrompt, model };
    } else {
      const intent = detectIntentSimple(userInput);
      const filledPrompt = buildPromptEngineeringInstruction(intent, userInput, model);
      return { intent, filledPrompt, model };
    }
  } catch (err) {
    console.error("Error in generatePrompt:", err);
    const intent = detectIntentSimple(userInput);
    const filledPrompt = buildPromptEngineeringInstruction(intent, userInput, model);
    return { intent, filledPrompt, model };
  }
}

