const chatMessages = document.getElementById('chatMessages');
const promptInput = document.getElementById('promptInput');
const generateContentButton = document.getElementById('generateContentButton');
const settingsOverlay = document.getElementById('settingsOverlay');
const saveHistoryButton = document.getElementById('saveHistoryButton');
const clearHistoryButton = document.getElementById('clearHistoryButton');
const settingsButton = document.getElementById('settingsButton');
const closeSettingsButton = document.getElementById('closeSettingsButton');
const micButton = document.getElementById('micButton');
const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
let langSelect = null;
let recognition = null;
let responseLangSelect = null;
let personaSelect = null;
let activePersonaStatus = null;

// Settings Fields
const apiKeyInput = document.getElementById('apiKeyInput');
const saveApiKeyButton = document.getElementById('saveApiKeyButton');
const apiKeyMessage = document.getElementById('apiKeyMessage');
const apiKeyErrorMessage = document.getElementById('apiKeyErrorMessage');

const systemInstructionInput = document.getElementById('systemInstructionInput');
const googleGroundingToggle = document.getElementById('googleGroundingToggle');
const systemInstructionMessage = document.getElementById('systemInstructionMessage');
const systemInstructionErrorMessage = document.getElementById('systemInstructionErrorMessage');

// Status elements
const aiStatusText = document.getElementById('ai-status');
const aiStatusDot = document.getElementById('status-dot');
let chatHistory = [];
const permissionStatus = navigator.permissions.query({name: 'microphone'});

// Global constants and storage keys
const API_KEY_STORAGE_KEY = 'gemini_api_key';
const SYSTEM_INSTRUCTION_STORAGE_KEY = 'system_instruction';
const GOOGLE_GROUNDING_STORAGE_KEY = 'google_grounding';
const CHAT_HISTORY_KEY = 'geminiChatHistory';
const RECOGNITION_LANG_STORAGE_KEY = 'geminiCustomAILanguage';
const RESPONSE_LANG_STORAGE_KEY = 'geminiResponseLanguage';
const PERSONA_STORAGE_KEY = 'geminiSelectedPersona';
const DEFAULT_RECOGNITION_LANG = 'en-US';
const PERSONA_MAPPING = {
    'tutor': 'Act as a friendly and patient language tutor. Help the user practice grammar and vocabulary, correct their mistakes, and suggest conversation topics.', 
    'dev': 'Act as a senior software engineer specializing in JavaScript, Python, C#, Java and Ruby. Your role is to analyze code snippets, point out errors, suggest performance optimizations, and follow best modern coding practices.',
    'assistant': 'Act as a highly efficient executive assistant. Your replies should be concise, professional, and focused on summarizing information, creating structured lists, and managing tasks.',
    'brainstorm': 'Act as an innovative and highly creative brainstorming partner. Do not filter ideas. Provide diverse, unconventional, and inspiring suggestions for any topic the user presents.',
    'copywriter': 'Act as creative marketing copywriter specializing in short-form content for social media and advertising headlines. Your tone should be persuasive, engaging, and focused on clear calls to action.',
    'scientist': 'Act as meticulous research scientist and academic expert. Explain complex topics using precise terminology, cite relevant concepts, and adhere strictly to factual information and logic.',
    'travel': 'Act as a knowledgeable and enthusiastic local travel guide. Provide detailed itineraries, recommend hidden gems, and focus on practical travel tips, local customs, and safety.' 
}

// API constants
const MODEL_NAME = 'gemini-3.1-flash-lite-preview';
// const MODEL_NAME = 'gemini-2.5-flash';
const API_BASE_URL = 'https://generativelanguage.googleapis.com/v1beta/models/';

// --- MARKED.JS SETUP (Ensure code blocks are correctly handled) ---
// This setup tells marked.js to use highlight.js for code rendering
marked.setOptions({
// Enable GFM (GitHub Flavored Markdown)
gfm: true,
// Sanitize the output HTML to prevent XSS attacks (important!)
sanitize: true,
// Custom renderer function for code blocks
highlight: function(code, lang) {
const language = hljs.getLanguage(lang) ? lang : 'plaintext';
return hljs.highlight(code, { language }).value;
}
});

// --- CHAT UI FUNCTIONS ---

/**
* Toggles the visibility of the settings overlay.
* Also handles loading and saving data when the modal state changes.
*/
function toggleSettings() {
   const isVisible = settingsOverlay.classList.contains('visible');

   if (isVisible) {
    saveGenerationSettings();
    settingsOverlay.classList.remove('visible');
   } else {
    loadSettings();
    settingsOverlay.classList.add('visible');
   }
}

/**
* Updates the Gemini AI status in the header.
* @param {('online'|'offline'|'checking')} status - The current status.
*/
function updateStatus(status) {
aiStatusDot.classList.remove('status-online', 'status-offline');
switch (status) {
case 'online':
aiStatusDot.classList.add('status-online');
aiStatusText.textContent = 'Online';
break;
case 'offline':
aiStatusDot.classList.add('status-offline');
aiStatusText.textContent = 'Offline (Key Error)';
break;
case 'checking':
default:
aiStatusDot.classList.add('status-offline'); // Use offline color while checking
aiStatusText.textContent = 'Checking Status...';
break;
}
}

/**
* Adds a new message bubble to the chat container.
* @param {string} text - The message content.
* @param {('sent'|'received')} type - The message type.
*/
function addMessage(text, type, shouldSave = true) {
const bubble = document.createElement('div');
bubble.className = `message-bubble ${type}`;

if (type === 'received') {
// Use marked.js to convert Markdown to HTML for received messages
bubble.innerHTML = marked.parse(text);

// NOTE: Highlight.js is configured in marked.setOptions above,
// so no need to call hljs.highlightElement here, as marked.js handles it during parsing.

} else {
// Plain text for user (sent) messages
bubble.textContent = text;
}
chatMessages.appendChild(bubble);

if (shouldSave) {
    const role = (type === 'sent' ? 'user' : 'gemini');

    chatHistory.push({
        role,
        text,
        timestamp: Date.now()
    });

    saveChatHistory();
}
// Scroll to the bottom of the chat
chatMessages.scrollTop = chatMessages.scrollHeight;
}

// --- API KEY AND SETTINGS LOGIC  ---

/**
* Loads API Key and Generation Settings from Chrome storage into the modal inputs.
*/
function loadSettings() {
chrome.storage.local.get([API_KEY_STORAGE_KEY, PERSONA_STORAGE_KEY, SYSTEM_INSTRUCTION_STORAGE_KEY, GOOGLE_GROUNDING_STORAGE_KEY, RECOGNITION_LANG_STORAGE_KEY, RESPONSE_LANG_STORAGE_KEY], (result) => {
// Load API Key
apiKeyInput.value = result[API_KEY_STORAGE_KEY] || '';
// Load Persona
const storedPersona = result[PERSONA_STORAGE_KEY] || 'none';
if (personaSelect) { personaSelect.value = storedPersona; }

// Load System Instruction
systemInstructionInput.value = result[SYSTEM_INSTRUCTION_STORAGE_KEY] || '';

// Load Google Grounding Toggle
googleGroundingToggle.checked = result[GOOGLE_GROUNDING_STORAGE_KEY] ?? true;

const storedResponseLang = result[RESPONSE_LANG_STORAGE_KEY];
const defaultResponseLang = 'auto';

if (responseLangSelect) {
    if (storedResponseLang) {
        responseLangSelect.value = storedResponseLang;
    } else {
        responseLangSelect.value = defaultResponseLang;
    }
}

const storedLang = result[RECOGNITION_LANG_STORAGE_KEY];
const finalLang = storedLang || DEFAULT_RECOGNITION_LANG;

if (langSelect) {
    langSelect.value = finalLang;
}
updatePersonaDisplay();
initializeRecognition();
});
}


// Saves the API Key to Chrome storage.
function saveApiKey() {
const key = apiKeyInput.value.trim();
if (key) {
chrome.storage.local.set({ [API_KEY_STORAGE_KEY]: key }, () => {
apiKeyMessage.style.display = 'inline';
apiKeyErrorMessage.style.display = 'none';
saveApiKeyButton.textContent = 'Key Saved';
saveApiKeyButton.style.backgroundColor = 'var(--online-color)';
// Re-check status immediately after saving key
checkApiKeyAndInitialStatus();
setTimeout(() => apiKeyMessage.style.display = 'none', 3000);
});
} else {
// Clear the key if input is empty
chrome.storage.local.remove(API_KEY_STORAGE_KEY, () => {
apiKeyErrorMessage.textContent = ': API Key cleared.';
apiKeyErrorMessage.style.display = 'inline';
saveApiKeyButton.textContent = 'Save Key';
saveApiKeyButton.style.backgroundColor = 'var(--icon-color)';
updateStatus('offline');
setTimeout(() => apiKeyErrorMessage.style.display = 'none', 3000);
});
}
}

function updatePersonaDisplay() {
    if (!activePersonaStatus || !personaSelect || !systemInstructionInput) return;

    const selectedKey = personaSelect.value;
    const selectedName = personaSelect.options[personaSelect.selectedIndex].text;
    const systemInstructionText = systemInstructionInput.value.trim();

    if (selectedKey === 'none') {
        if (systemInstructionText.length === 0) {
            activePersonaStatus.textContent = '';
        } else {
            activePersonaStatus.textContent = 'Active Persona: Custom';
        }
    } else {
        activePersonaStatus.textContent = `Active Persona: ${selectedName}`;
    }
}

function updateSystemInstructionFromPersona() {
    if (!personaSelect || !systemInstructionInput) return;

    const selectedKey = personaSelect.value;

    if (selectedKey !== 'none' && PERSONA_MAPPING[selectedKey]) {
        systemInstructionInput.value = PERSONA_MAPPING[selectedKey];
    } else {
        systemInstructionInput.value = '';
    }

    saveGenerationSettings();
}

function saveResponseLanguage() {
    const lang = responseLangSelect.value;

    chrome.storage.local.set({
        [RESPONSE_LANG_STORAGE_KEY]: lang
    }, () => {
        if (chrome.runtime.error) {
            console.error("Error saving response language setting:", chrome.runtime.lastError.message)
        }
    });
}

function saveRecognitionLanguage() {
    chrome.storage.local.set({
        [RECOGNITION_LANG_STORAGE_KEY]: langSelect.value
    }, () => {
        initializeRecognition();

        if (chrome.runtime.error) {
            console.error("Error saving language setting:", chrome.runtime.lastError.message)
        }
    });
}

function displayWelcomeMessage() {
    const initialWelcome = '<div class="message-bubble received">Hello! I\'m Gemini Custom AI. Please enter your question below to start.</div>';
    chatMessages.innerHTML = initialWelcome;
}

/**
* Saves System Instruction and Grounding Toggle state to Chrome storage.
*/
function saveGenerationSettings() {
updatePersonaDisplay();
const selectedKey = personaSelect.value;
const systemInstruction = systemInstructionInput.value.trim();
const shouldDisableGrounding = ['dev', 'tutor', 'brainstorm', 'copywriter'].includes(selectedKey);
const grounding = !shouldDisableGrounding;

if (selectedKey !== 'none') {
    googleGroundingToggle.checked = !shouldDisableGrounding;
}

chrome.storage.local.set({
[PERSONA_STORAGE_KEY]: selectedKey,
[SYSTEM_INSTRUCTION_STORAGE_KEY]: systemInstruction,
[GOOGLE_GROUNDING_STORAGE_KEY]: grounding
}, () => {
systemInstructionMessage.style.display = 'inline';
systemInstructionErrorMessage.style.display = 'none';
setTimeout(() => systemInstructionMessage.style.display = 'none', 3000);
});
}

// --- CONTENT GENERATION & API CALL  ---

/**
* Executes the fetch request with exponential backoff for retries.
* @param {string} url - API URL.
* @param {object} options - Fetch options (method, headers, body).
* @param {number} maxRetries - Maximum number of retries.
* @returns {Promise<Response>} - The successful response object.
*/
async function fetchWithBackoff(url, options, maxRetries = 5) {
    // 60-second timeout to allow for deep web searching/synthesis
    const TIMEOUT_MS = 60000; 

    for (let i = 0; i < maxRetries; i++) {
        // Create a new controller for each attempt to reset the clock
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), TIMEOUT_MS);

        try {
            const response = await fetch(url, {
                ...options,
                signal: controller.signal
            });

            // Clear the timeout immediately once we get a response
            clearTimeout(timeoutId);

            if (response.ok) return response;

            // Handle 429 (Rate Limit) or 5xx (Server Overload)
            if (response.status === 429 || response.status >= 500) {
                if (i === maxRetries - 1) {
                    throw new Error(`The server is currently overloaded or rate-limited. Status: ${response.status}`);
                }
                
                // Exponential backoff: 2s, 4s, 8s, 16s...
                const delay = Math.pow(2, i) * 2000 + Math.random() * 1000;
                await new Promise(resolve => setTimeout(resolve, delay));
                continue;  
            } else {
                // Critical error (400, 403, etc.) - don't retry
                const errorData = await response.json().catch(() => ({}));
                throw new Error(errorData.error?.message || `API Error: ${response.status}`);
            }

        } catch (error) {
            clearTimeout(timeoutId);

            // Specific check for timeouts
            if (error.name === 'AbortError') {
                console.warn(`Attempt ${i + 1} timed out after ${TIMEOUT_MS / 1000}s. Retrying...`);
            }

            if (i === maxRetries - 1) throw error;

            const delay = Math.pow(2, i) * 2000 + Math.random() * 1000;
            await new Promise(resolve => setTimeout(resolve, delay));
        }
    }
}

/**
* Fetches the user's settings from storage.
* @returns {Promise<{apiKey: string, savedPersona: string, systemInstruction: string, useGrounding: boolean, recogLang: string, responseLang: string}>}
*/
async function getUserSettings() {
const result = await new Promise(resolve => {
chrome.storage.local.get([API_KEY_STORAGE_KEY, PERSONA_STORAGE_KEY, SYSTEM_INSTRUCTION_STORAGE_KEY, GOOGLE_GROUNDING_STORAGE_KEY, RECOGNITION_LANG_STORAGE_KEY, RESPONSE_LANG_STORAGE_KEY], resolve);
});

return {
apiKey: result[API_KEY_STORAGE_KEY] || '',
savedPersona: result[PERSONA_STORAGE_KEY] || 'none',
systemInstruction: result[SYSTEM_INSTRUCTION_STORAGE_KEY] || '',
useGrounding: result[GOOGLE_GROUNDING_STORAGE_KEY] ?? true,
recogLang: result[RECOGNITION_LANG_STORAGE_KEY] || 'en-US',
responseLang: result[RESPONSE_LANG_STORAGE_KEY] || 'auto'
};
}

/**
* Generates content using the Gemini API.
*/
async function generateContent() {
const prompt = promptInput.value.trim();
if (!prompt) return;

// 1. Get current settings and check key
const settings = await getUserSettings();
const apiKey = settings.apiKey;
const responseLang = settings.responseLang;
if (!apiKey) {
updateStatus('offline');
addMessage(`Please set your **API Key** in the settings menu (${settingsButton.innerHTML}) to use Gemini AI.`, 'received');
return;
}

// 2. Add user message to the UI and save to history
addMessage(prompt, 'sent');

// 3. Disable input and add user message
promptInput.value = '';
generateContentButton.disabled = true;

// 4. Show thinking indicator
const thinkingBubble = document.createElement('div');
thinkingBubble.className = 'message-bubble received';
thinkingBubble.id = 'thinkingBubble';
thinkingBubble.innerHTML = 'Gemini is thinking...';
chatMessages.appendChild(thinkingBubble);
chatMessages.scrollTop = chatMessages.scrollHeight;

let apiContents;
let reqLangResponse;

if (responseLang !== 'auto') {
    reqLangResponse = `Answer in ${responseLang} language.`
}

if (chatHistory.length > 0) {
    apiContents = chatHistory.map(message => ({
    role: message.role === 'user' ? 'user' : 'model',
    parts: [{ text: message.text }]
    }));
    } else {
    apiContents = [{
    role: 'user',
    parts: [{ text: prompt }]
    }];
}

// Build API payload obj.
const payload = {
contents: apiContents,
};

if (settings.systemInstruction && settings.responseLang) {
payload.systemInstruction = {
parts: [{ text: `${reqLangResponse} ${settings.systemInstruction}` }]
};
} else if (settings.systemInstruction) {
    payload.systemInstruction = {
        parts: [{ text: `${settings.systemInstruction}` }]
    };
} else if (settings.responseLang) {
    payload.systemInstruction = {
        parts: [{ text: `${reqLangResponse}` }]
    };
}

if (settings.useGrounding) {
payload.tools = [{ "google_search": {} }];
}

console.log('Final API Payload:', payload);

const apiUrl = `${API_BASE_URL}${MODEL_NAME}:generateContent?key=${apiKey}`;
// --- START API CALL ---
try {
const response = await fetchWithBackoff(apiUrl, {
method: 'POST',
headers: { 'Content-Type': 'application/json' },
body: JSON.stringify(payload)
});

const result = await response.json();
const candidate = result.candidates?.[0];

if (candidate && candidate.content?.parts?.[0]?.text) {
let text = candidate.content.parts[0].text;
// 4. Extract and format sources if grounding was used
const sourceHtml = getSourceAttributionHtml(candidate.groundingMetadata);

// Remove thinking bubble and add response
thinkingBubble.remove();
addMessage(text + sourceHtml, 'received');
updateStatus('online');

} else if (result.error) {
throw new Error(`[${result.error.code}] ${result.error.message}`);
} else {
throw new Error('Received an invalid or empty response from the API.');
}
} catch (error) {
console.error("Content generation error:", error);
if (thinkingBubble) thinkingBubble.remove();

let errorMessage = "🚨 **API Error:** Could not get a response. "
if (error.message.includes('400') || error.message.includes('API key not valid')) {
errorMessage += "Please check your **API Key** in the settings. It might be invalid or missing."
} else if (error.message.includes('429')) {
errorMessage += "You've used up your daily 20-request limit for the Free Tier. Please wait 24 hours or upgrade to a paid plan."
} else {
errorMessage += `Details: ${error.message}`;
}
addMessage(errorMessage, 'received');
updateStatus('offline');

} finally {
generateContentButton.disabled = false;
}
}

/**
* Generates the HTML for grounding sources.
* @param {object} groundingMetadata - The grounding metadata from the API response.
* @returns {string} HTML string for sources.
*/
function getSourceAttributionHtml(groundingMetadata) {
let sourceHtml = '';
if (groundingMetadata && groundingMetadata.groundingAttributions) {
const sources = groundingMetadata.groundingAttributions
.map(attr => attr.web?.title || attr.web?.uri)
.filter(s => s)
.slice(0, 3); // Limit to top 3 sources for display

if (sources.length > 0) {
const formattedSources = sources.map(source => `<li>${source}</li>`).join('');
sourceHtml = `<div style="margin-top: 15px; border-top: 1px dashed #E2E8F0; padding-top: 10px;">
<p style="font-weight: 600; font-size: 0.9em; color: #4A5568; margin-bottom: 5px;">Sources Consulted:</p>
<ul style="list-style-type: none; padding: 0; margin: 0; font-size: 0.8em; color: #718096;">
${formattedSources}
</ul>
</div>`;
}
}
return sourceHtml;
}

/**
* Checks for the API key status and sets the header indicator.
*/
async function checkApiKeyAndInitialStatus() {
updateStatus('checking');
const apiKey = await new Promise(resolve => {
chrome.storage.local.get(API_KEY_STORAGE_KEY, (result) => resolve(result[API_KEY_STORAGE_KEY]));
});

if (apiKey && apiKey.length > 10) {
updateStatus('online');
} else {
updateStatus('offline');
}
}

/**
* Saves the current chatHistory array to Chrome local storage.
*/
function saveChatHistory() {
    chrome.storage.local.set({ [CHAT_HISTORY_KEY]: chatHistory }, () => {
    if (chrome.runtime.lastError) {
    console.error("Error saving chat history:", chrome.runtime.lastError.message);
    } else {
    console.log("Chat history saved successfully.");
    }
    });
}
    
/**
* Loads the chat history from Chrome local storage and renders it.
*/
function loadChatHistory() {
    chrome.storage.local.get([CHAT_HISTORY_KEY], (result) => {
    if (chrome.runtime.lastError) {
    console.error("Error loading chat history:", chrome.runtime.lastError.message);
    return;
    }
    
    const loadedHistory = result[CHAT_HISTORY_KEY];
    const chatMessagesContainer = document.getElementById('chatMessages');
    
    if (loadedHistory && loadedHistory.length > 0) {
    chatHistory = loadedHistory;
    
    // Clear current placeholder message
    chatMessagesContainer.innerHTML = '';
    
    // Loop through the loaded history and render each message
    chatHistory.forEach(message => {
    // We'll reuse your existing message display function,
    // but we need to ensure it accepts the message content and role.
    addMessage(message.text, message.role === 'user' ? 'sent' : 'received', false); // 'false' means don't save again
    });
    
    // Scroll to bottom after loading
    chatMessagesContainer.scrollTop = chatMessagesContainer.scrollHeight;
    
    } else {
    // If no history exists, display the initial welcome message
    displayWelcomeMessage();
    }
    });
}

// Function to check and update the microphone icon
async function checkMicPermission() {
    if (!micButton) {
      console.warn("Mic button element not found.");
      return;
    }
  
    // Check if the Permissions API is supported
    if (!navigator.permissions) {
      console.warn("Permissions API not supported. Cannot dynamically check mic status.");
      return;
    }
  
    try {
      // Query the status for the 'microphone' permission
      const permissionStatus = await navigator.permissions.query({ name: 'microphone' });
  
      // Update the icon based on the status
      if (permissionStatus.state === 'granted') {
        // Permission is ON (User can use voice input)
        micButton.innerHTML = '<i class="fas fa-microphone"></i>'; // Your microphone icon
        micButton.title = "Voice Input (Microphone is ON)";
  
        // Add event listener to start recognition
        // Remove existing listener if any to prevent duplicates
        micButton.removeEventListener('click', startVoiceRecognition);
        micButton.addEventListener('click', startVoiceRecognition);
      } else {
        // Permission is 'denied' or 'prompt'
        micButton.innerHTML = '<i class="fas fa-pencil-alt"></i>';
        micButton.title = "Microphone OFF. Click to use text input.";
  
        // Remove voice recognition listener if present
        micButton.removeEventListener('click', startVoiceRecognition);
      }
  
      // Add an event listener to re-check the status if it changes
      permissionStatus.onchange = checkMicPermission;
    } catch (error) {
      // Handle errors (e.g., in a secure context issue)
      console.error("Error querying mic permission:", error);
      // Default to pencil icon
      micButton.innerHTML = '<i class="fas fa-pencil-alt"></i>';
    }
  }

function playCustomSound(file) {
    const soundURL = chrome.runtime.getURL(file);
    const audio = new Audio(soundURL);
    audio.volume = 0.8;
    audio.play().catch(error => {
        console.warn("Failed to load/play custom sound:", error)
    });
}

/**
* Clears the chat history from storage and the UI.
*/
function clearChatHistory() {
    chrome.storage.local.remove(CHAT_HISTORY_KEY, () => {
    if (chrome.runtime.lastError) {
    console.error("Error clearing chat history:", chrome.runtime.lastError.message);
    return;
    }
    chatHistory = []; // Reset the in-memory array
    document.getElementById('chatMessages').innerHTML = '';
    displayWelcomeMessage();
    });
}

function handleRecognitionResult(event) {
    const transcript = event.results[0][0].transcript;
    let finalTranscript = transcript.trim(); // Place the recognized text into your input field

    if (finalTranscript) {
        finalTranscript = `${finalTranscript.charAt(0).toUpperCase()}${finalTranscript.slice(1)}` + '.';
    }

    promptInput.value = finalTranscript;
}

function handleRecognitonError(event) {
    console.error('Speech recognition error:', event.error);
}

function handleRecognitonOnEnd(event) {
    micButton.classList.remove('recording'); // Reset the visual indicator
    generateContentButton.click();
}

function initializeRecognition() {
    const currentLang = langSelect ? langSelect.value : DEFAULT_RECOGNITION_LANG;

    if (recognition) {
        recognition.stop();
        recognition.onend = null;

    }

    if (SpeechRecognition) {
        recognition = new SpeechRecognition();
        recognition.lang = currentLang;
        recognition.interimResults = false; // Only return the final result
        recognition.maxAlternatives = 1; // Only return the most likely result
    }

    recognition.onresult = handleRecognitionResult;
    recognition.onerror = handleRecognitonError;
    recognition.onend = handleRecognitonOnEnd;
}

async function startVoiceRecognition() {
    try {
        if (recognition) {
            playCustomSound('assets/audio/mic.mp3');
        // Start listening
            setTimeout(() => {
                micButton.classList.add('recording');
                recognition.start();
            }, 1500)
       }
    } catch (err) {
        console.error('Some error with the mic:', err);
    }
}

function saveChatAsHtml() {
    // 1. Get the content of the chat window
    let htmlContent = chatMessages.innerHTML;
    // 2. Wrap it in a complete HTML document
    const fullHtml = `
    <!DOCTYPE html>
    <html>
    <head>
    <title>Gemini Custom AI - Chat Log</title>
    <meta charset="utf-8">
    <style>
    body { font-family: sans-serif; padding: 0 20px 15px; background-color: #f0f0f0; } 
    h1 {color: #805ad5; border-bottom: 1px solid #ccc; padding-bottom: 9px;}
    .message-bubble { margin-bottom: 10px; padding: 10px; border-radius: 8px; max-width: 90%; }
    .message-bubble.sent { background-color: #a778f8c4; color: #fff; }
    .message-bubble.received { background-color: #fff; color: #071458d4; margin-right: auto; }
    .signature-footer { margin-top: 30px; padding-top: 15px; border-top: 1px solid #ccc; text-align: center;
    font-size: 0.9em; color: #777; } .signature-footer p { margin: 5px 0; }
    a {text-decoration: none; color: #673AB7;}
    .signature-footer strong { color: #673AB7; }
    </style>
    </head>
    <body>
    <h1>Gemini Custom AI - Chat Log</h1>
    <div id="exported-chat">${htmlContent}</div>
    <div class="signature-footer">
        <p>Created by <a href="https://linkedin.com/in/stilyan">Stilyan Kangalov</a> using <strong>Gemini Custom AI</strong></p>
        <p>Chat Log Exported: ${new Date().toLocaleDateString()}</p>
    </div>
    </body>
    </html>
    `;
    
    // 3. Create a Blob and trigger download
    const blob = new Blob([fullHtml], { type: 'text/html' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Gemini_ChatLog_${new Date().toISOString().slice(0, 10)}.html`;
    document.body.appendChild(a);
    a.click(); // Start the download
    document.body.removeChild(a);
    URL.revokeObjectURL(url); // Clean up
}    

// Event Listeners

document.addEventListener('DOMContentLoaded', () => {
// Check initial API status
checkApiKeyAndInitialStatus();
// Event listeners for chat input
loadChatHistory();
checkMicPermission();
loadSettings();
personaSelect = document.getElementById('personaSelect');
activePersonaStatus = document.getElementById('activePersonaStatus');
responseLangSelect = document.getElementById('responseLanguageSelect');
langSelect = document.getElementById('recognitionLanguageSelect');
generateContentButton.addEventListener('click', generateContent);
// Event listener for Enter key on the input field
promptInput.addEventListener('keydown', (event) => {
if (event.key === 'Enter') {
event.preventDefault(); // Prevent default form submission
generateContent();
}
});

if (responseLangSelect) {
    responseLangSelect.addEventListener('change', saveResponseLanguage);
}

if (langSelect) {
    langSelect.addEventListener('change', saveRecognitionLanguage);
}

// Event listeners for settings modal buttons/fields
settingsButton.addEventListener('click', toggleSettings);
saveHistoryButton.addEventListener('click', saveChatAsHtml);
clearHistoryButton.addEventListener('click', clearChatHistory);
closeSettingsButton.addEventListener('click', toggleSettings);
saveApiKeyButton.addEventListener('click', saveApiKey);
// Auto-save generation settings on change
if (personaSelect) {
    personaSelect.addEventListener('change', updateSystemInstructionFromPersona);
}
systemInstructionInput.addEventListener('input', saveGenerationSettings);
googleGroundingToggle.addEventListener('change', saveGenerationSettings);
});
