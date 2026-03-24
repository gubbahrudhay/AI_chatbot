// API Configuration
const OPENROUTER_API_URL = "https://openrouter.ai/api/v1/chat/completions";
const OPENROUTER_MODEL = "openrouter/free";
const HF_API_URL = "https://router.huggingface.co/hf-inference/models/stabilityai/stable-diffusion-xl-base-1.0";

function getOpenRouterKey() { return localStorage.getItem('openrouter_key') || ''; }
function getHFKey() { return localStorage.getItem('hf_key') || ''; }

let conversationHistory = [];
const MAX_HISTORY = 10;
let isWaitingForResponse = false;
let currentMode = 'text'; // 'text' or 'image'

// DOM Elements
const chatBox = document.getElementById('chat-box');
const userInput = document.getElementById('user-input');
const sendBtn = document.getElementById('send-btn');
const clearChatBtn = document.getElementById('clear-chat');
const typingIndicator = document.getElementById('typing-indicator');
const typingText = document.getElementById('typing-text');

// Settings UI
const settingsPanel = document.getElementById('settings-panel');
const openrouterKeyInput = document.getElementById('openrouter-key');
const hfKeyInput = document.getElementById('hf-key');

// Sidebar buttons
const tabText = document.getElementById('tab-text');
const tabImage = document.getElementById('tab-image');
const tabSettings = document.getElementById('tab-settings');
const themeToggleBtn = document.getElementById('theme-toggle');

// Main view headers
const currentModeTitle = document.getElementById('current-mode-title');
const welcomeTitle = document.getElementById('welcome-title');
const welcomeSubtitle = document.getElementById('welcome-subtitle');

function init() {
    setupEventListeners();
    loadTheme();
}

function setupEventListeners() {
    userInput.addEventListener('input', handleInputValidation);
    userInput.addEventListener('keydown', handleKeyDown);
    sendBtn.addEventListener('click', handleSend);
    clearChatBtn.addEventListener('click', clearChat);
    
    // Sidebar Interactions
    tabText.addEventListener('click', () => switchMode('text'));
    tabImage.addEventListener('click', () => switchMode('image'));
    tabSettings.addEventListener('click', toggleSettings);
    themeToggleBtn.addEventListener('click', toggleTheme);
    
    // Settings Actions
    document.getElementById('close-settings').addEventListener('click', toggleSettings);
    document.getElementById('save-settings-btn').addEventListener('click', saveSettings);
}

// Side tab toggling context
function switchMode(mode) {
    currentMode = mode;
    
    if (mode === 'text') {
        tabText.classList.add('active');
        tabImage.classList.remove('active');
        currentModeTitle.textContent = "Text Chat";
        userInput.placeholder = "Type a message...";
        typingText.textContent = "Bot is computing...";
    } else {
        tabImage.classList.add('active');
        tabText.classList.remove('active');
        currentModeTitle.textContent = "Image Generation";
        userInput.placeholder = "Describe an image to generate (e.g., 'a red apple')...";
        typingText.textContent = "Generating image...";
    }
}

function handleInputValidation() {
    userInput.style.height = 'auto';
    userInput.style.height = Math.min(userInput.scrollHeight, 120) + 'px';
    sendBtn.disabled = userInput.value.trim() === "";
}

function handleKeyDown(e) {
    if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        if (!sendBtn.disabled && !isWaitingForResponse) handleSend();
    }
}

async function handleSend() {
    const text = userInput.value.trim();
    if (!text || isWaitingForResponse) return;

    // Reset UI state
    userInput.value = '';
    userInput.style.height = 'auto';
    handleInputValidation();

    addMessage(text, 'user');
    isWaitingForResponse = true;
    showTypingIndicator(true);

    // Contextual handling based on sidebar
    if (currentMode === 'image') {
        await generateImage(text);
    } else {
        await queryAI(text);
    }

    isWaitingForResponse = false;
    showTypingIndicator(false);
}

function addMessage(content, sender, isImage = false) {
    const welcome = document.querySelector('.welcome-message');
    if (welcome) welcome.remove();

    const msgDiv = document.createElement('div');
    msgDiv.classList.add('message-wrapper', sender);
    
    const avatar = document.createElement('div');
    avatar.classList.add('avatar');
    avatar.innerHTML = sender === 'user' ? '<i class="fas fa-user"></i>' : '<i class="fas fa-robot"></i>';

    const msgContent = document.createElement('div');
    msgContent.classList.add('message-content');
    
    if (isImage) {
        const img = document.createElement('img');
        img.src = content;
        img.alt = "Generated Image";
        img.onload = () => scrollToBottom();
        msgContent.appendChild(img);
    } else {
        const p = document.createElement('p');
        p.textContent = content;
        msgContent.appendChild(p);
    }

    const timestamp = document.createElement('span');
    timestamp.classList.add('timestamp');
    timestamp.textContent = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    msgContent.appendChild(timestamp);

    if (sender === 'user') {
        msgDiv.appendChild(msgContent);
        msgDiv.appendChild(avatar);
    } else {
        msgDiv.appendChild(avatar);
        msgDiv.appendChild(msgContent);
    }

    msgDiv.style.opacity = '0';
    msgDiv.style.transform = 'translateY(15px)';
    chatBox.appendChild(msgDiv);

    setTimeout(() => {
        msgDiv.style.opacity = '1';
        msgDiv.style.transform = 'translateY(0)';
    }, 50);

    scrollToBottom();
}

function showTypingIndicator(show) {
    if (show) typingIndicator.classList.remove('hidden');
    else typingIndicator.classList.add('hidden');
    scrollToBottom();
}

function scrollToBottom() {
    chatBox.scrollTop = chatBox.scrollHeight;
}

// API Interactions
async function queryAI(userText) {
    conversationHistory.push({ role: "user", content: userText });
    if (conversationHistory.length > MAX_HISTORY) conversationHistory = conversationHistory.slice(-MAX_HISTORY);

    try {
        const apiKey = getOpenRouterKey();
        if (!apiKey) {
            addMessage("⚠️ OpenRouter API Key is missing. Please click API Keys to set it.", 'bot');
            conversationHistory.pop();
            return;
        }

        const response = await fetch(OPENROUTER_API_URL, {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${apiKey}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                model: OPENROUTER_MODEL,
                messages: conversationHistory
            })
        });

        if (!response.ok) throw new Error(`Network response flagged: ${response.status}`);

        const data = await response.json();
        
        if (data.choices && data.choices.length > 0 && data.choices[0].message) {
            const aiText = data.choices[0].message.content;
            conversationHistory.push({ role: "assistant", content: aiText });
            addMessage(aiText, 'bot');
        } else {
            throw new Error("Target payload corrupted or model failed to parse successfully.");
        }

    } catch (error) {
        console.error("error:", error);
        addMessage(`⚠️ Failed to fetch completion: ${error.message}. Please verify OpenRouter API setup in the API settings.`, 'bot');
        conversationHistory.pop();
    }
}

async function generateImage(promptText) {
    try {
        const apiKey = getHFKey();
        if (!apiKey) {
            addMessage("⚠️ Hugging Face Token is missing. Please click API Keys in the sidebar to set it.", 'bot');
            return;
        }

        const response = await fetch(HF_API_URL, {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${apiKey}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({ inputs: promptText })
        });

        if (!response.ok) throw new Error(`HF Network response flagged: ${response.status}`);

        const blob = await response.blob();
        if (blob.size === 0) throw new Error("Empty binary blob returned.");

        const imageUrl = URL.createObjectURL(blob);
        addMessage(imageUrl, 'bot', true);

    } catch (error) {
        console.error("error", error);
        addMessage(`⚠️ Failed to generate image: ${error.message}. Please verify Hugging Face API setup in the API settings.`, 'bot');
    }
}

// Utilities
function clearChat() {
    if(confirm('Are you heavily certain you want to purge the current history space?')) {
        chatBox.innerHTML = `
            <div class="welcome-message">
                <h1 id="welcome-title">How can I help you today?</h1>
                <p id="welcome-subtitle">Select a mode from the left sidebar to begin.</p>
            </div>
        `;
        conversationHistory = [];
    }
}

// Manage settings overlay state
function toggleSettings() {
    if (settingsPanel.classList.contains('hidden')) {
        openrouterKeyInput.value = getOpenRouterKey();
        hfKeyInput.value = getHFKey();
    }
    settingsPanel.classList.toggle('hidden');
}

function saveSettings() {
    localStorage.setItem('openrouter_key', openrouterKeyInput.value.trim());
    localStorage.setItem('hf_key', hfKeyInput.value.trim());
    settingsPanel.classList.add('hidden');
    
    const btn = document.getElementById('save-settings-btn');
    const originalText = btn.textContent;
    btn.textContent = 'Saved!';
    setTimeout(() => btn.textContent = originalText, 1500);
}

// Handle Theme context
function toggleTheme() {
    const root = document.documentElement;
    const currentTheme = root.getAttribute('data-theme');
    const newTheme = currentTheme === 'dark' ? 'light' : 'dark';
    root.setAttribute('data-theme', newTheme);
    localStorage.setItem('chat-theme', newTheme);
    updateThemeIcon(newTheme);
}

function loadTheme() {
    const savedTheme = localStorage.getItem('chat-theme');
    if (savedTheme) {
        document.documentElement.setAttribute('data-theme', savedTheme);
        updateThemeIcon(savedTheme);
    } else if (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) {
        document.documentElement.setAttribute('data-theme', 'dark');
        updateThemeIcon('dark');
    }
}

function updateThemeIcon(theme) {
    const icon = themeToggleBtn.querySelector('i');
    if (theme === 'dark') {
        icon.classList.remove('fa-moon');
        icon.classList.add('fa-sun');
    } else {
        icon.classList.remove('fa-sun');
        icon.classList.add('fa-moon');
    }
}

init();
