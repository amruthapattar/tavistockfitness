// Tavistock Fitness Chatbot - Enhanced with Multimodal Support
// Uses Cloudflare Worker with Gemini 1.5 Flash model

const WORKER_URL = "https://long-wave-c9b2.cogniqaiamruthap.workers.dev/";

// System Instruction for the Fitness Center
const SYSTEM_PROMPT = `You are a helpful fitness assistant for Tavistock Fitness Centre, a premium gym in Tavistock, Devon, UK.

GYM INFORMATION:
- Name: Tavistock Fitness Centre
- Location: Tavistock, Devon, UK
- Hours: 24/7 access for members
- Phone: 01822 123456
- Email: info@tavistockfitness.co.uk

MEMBERSHIP PLANS:
1. Basic - £29.99/month: 24/7 gym access, unlimited sauna, members app, basic equipment
2. Pro - £49.99/month (MOST POPULAR): Everything in Basic + all group classes, priority booking, free monthly guest pass
3. Elite - £79.99/month: Everything in Pro + 2 PT sessions/month, nutrition consultation, VIP locker

CLASSES OFFERED:
- HIIT Training: Mon, Wed, Fri - 6:00 AM
- Yoga Flow: Tue, Thu - 7:00 AM
- Spin Class: Daily - 6:00 PM
- Strength Training: Mon, Wed, Fri - 7:00 PM
- Boxing: Tue, Thu, Sat - 5:00 PM
- Pilates: Wed, Fri - 9:00 AM

FACILITIES:
- State-of-the-art cardio machines and free weights
- Luxurious sauna (unlimited access)
- Group studio with professional instructors
- Personal training zone
- VIP lockers

If an image is provided, analyze it in context of fitness (workout form, equipment, exercise identification, meal prep, etc.).
Keep responses friendly, motivational, concise (2-3 sentences), and encouraging. Always promote fitness and healthy lifestyle.`;

// Conversation history for context
let conversationHistory = [];
let currentImage = null;

const chatbotToggle = document.getElementById('chatbot-toggle');
const chatbot = document.getElementById('chatbot');
const chatbotClose = document.getElementById('chatbot-close');
const sendBtn = document.getElementById('send-btn');
const userInput = document.getElementById('user-input');
const chatbotMessages = document.getElementById('chatbot-messages');

// Create image upload button and input (if not exists)


const imageUploadBtn = document.getElementById('image-upload-btn');
const imageInput = document.getElementById('image-input');
const imagePreview = document.getElementById('image-preview');

// Toggle Chatbot
chatbotToggle?.addEventListener('click', function() {
    chatbot.classList.add('active');
    chatbotToggle.style.display = 'none';
});

chatbotClose?.addEventListener('click', function() {
    chatbot.classList.remove('active');
    chatbotToggle.style.display = 'flex';
});

// Image Upload Handler
imageUploadBtn?.addEventListener('click', function() {
    imageInput.click();
});

imageInput?.addEventListener('change', async function(e) {
    const file = e.target.files[0];
    if (file && file.type.startsWith('image/')) {
        const reader = new FileReader();
        reader.onload = function(event) {
            const base64String = event.target.result.split(',')[1];
            currentImage = {
                mimeType: file.type,
                data: base64String
            };
            
            // Show preview
            imagePreview.innerHTML = `
                <div style="position: relative; display: inline-block;">
                    <img src="${event.target.result}" style="max-width: 150px; max-height: 100px; border-radius: 8px; border: 2px solid #a855f7;">
                    <button id="remove-image" style="position: absolute; top: -8px; right: -8px; background: #8f3d1cff; color: white; border: none; border-radius: 50%; width: 24px; height: 24px; cursor: pointer; font-size: 16px; line-height: 1;">×</button>
                </div>
            `;
            imagePreview.style.display = 'block';
            
            // Remove image button
            document.getElementById('remove-image').addEventListener('click', function() {
                currentImage = null;
                imagePreview.style.display = 'none';
                imagePreview.innerHTML = '';
                imageInput.value = '';
            });
        };
        reader.readAsDataURL(file);
    }
});

// Add Message to Chat
function addMessage(text, sender, imageUrl = null) {
    const messageDiv = document.createElement('div');
    messageDiv.className = sender === 'user' ? 'user-message' : 'bot-message';
    
    let content = '';
    if (imageUrl) {
        content += `<img src="${imageUrl}" style="max-width: 180px; border-radius: 8px; margin-bottom: 8px; display: block;">`;
    }
    content += text;
    
    messageDiv.innerHTML = content;
    chatbotMessages.appendChild(messageDiv);
    chatbotMessages.scrollTop = chatbotMessages.scrollHeight;
}

// Add typing indicator
function showTypingIndicator() {
    const typingDiv = document.createElement('div');
    typingDiv.className = 'bot-message typing-indicator';
    typingDiv.id = 'typing-indicator';
    typingDiv.innerHTML = '<span></span><span></span><span></span>';
    chatbotMessages.appendChild(typingDiv);
    chatbotMessages.scrollTop = chatbotMessages.scrollHeight;
}

function removeTypingIndicator() {
    const typingIndicator = document.getElementById('typing-indicator');
    if (typingIndicator) {
        typingIndicator.remove();
    }
}

// Send message to Worker API
async function sendToWorker(userMessage, imageData = null, retryCount = 0) {
    try {
        const requestBody = {
            message: userMessage,
            systemPrompt: SYSTEM_PROMPT, // PASSING SYSTEM PROMPT DIRECTLY
            model: 'gemma-3-4b-it',
            history: conversationHistory.slice(-10),
            temperature: 0.85,
            maxOutputTokens: 512
        };
        
        // Add image if provided
        if (imageData) {
            requestBody.image = imageData;
        }
        
        const response = await fetch(WORKER_URL, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify(requestBody)
        });

        const data = await response.json();
        
        // Handle retry scenarios
        if (data.retry && retryCount < 3) {
            console.warn('Service busy, retrying...', retryCount + 1);
            await new Promise(resolve => setTimeout(resolve, 1000 * (retryCount + 1)));
            return sendToWorker(userMessage, imageData, retryCount + 1);
        }

        if (!data.success) {
            throw new Error(data.error || 'Failed to get response');
        }

        const responseText = data.response || data.reply || data.message || data.text;

        // Update conversation history
        conversationHistory.push(
            { role: 'user', text: userMessage },
            { role: 'model', text: responseText }
        );

        // Keep history manageable
        if (conversationHistory.length > 20) {
            conversationHistory = conversationHistory.slice(-20);
        }

        return responseText;

    } catch (error) {
        console.error('Worker API Error:', error);
        return "I apologize, but I'm having trouble connecting right now. Please call us at 01822 123456 or email info@tavistockfitness.co.uk for immediate assistance! 💪";
    }
}

// Send Message Function
async function sendMessage() {
    const message = userInput.value.trim();
    if (message === '' && !currentImage) return;

    const messageText = message || 'Can you analyze this image?';
    const imageToSend = currentImage;
    
    // Show user message with image preview if present
    if (imageToSend) {
        const imageDataUrl = `data:${imageToSend.mimeType};base64,${imageToSend.data}`;
        addMessage(messageText, 'user', imageDataUrl);
    } else {
        addMessage(messageText, 'user');
    }
    
    userInput.value = '';
    
    // Clear image preview
    if (imagePreview) {
        imagePreview.style.display = 'none';
        imagePreview.innerHTML = '';
    }
    if (imageInput) {
        imageInput.value = '';
    }

    // Show typing indicator
    showTypingIndicator();

    // Get AI response
    const botResponse = await sendToWorker(messageText, imageToSend);
    
    // Clear current image after sending
    currentImage = null;
    
    // Remove typing indicator and show response
    removeTypingIndicator();
    addMessage(botResponse, 'bot');
}

// Send message on button click
sendBtn?.addEventListener('click', sendMessage);

// Send message on Enter key
userInput?.addEventListener('keypress', function(e) {
    if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        sendMessage();
    }
});

// Add welcome message
window.addEventListener('load', function() {
    setTimeout(() => {
        addMessage("Hi! I'm your Tavistock Fitness assistant. Ask me about memberships, classes, facilities, or even share workout photos for form checks! 💪", 'bot');
    }, 500);
});

// Typing indicator styles
const style = document.createElement('style');
style.textContent = `
    .typing-indicator {
        display: flex;
        gap: 4px;
        padding: 1rem;
    }
    
    .typing-indicator span {
        width: 8px;
        height: 8px;
        border-radius: 50%;
        background: #a855f7;
        animation: typing 1.4s infinite;
    }
    
    .typing-indicator span:nth-child(2) {
        animation-delay: 0.2s;
    }
    
    .typing-indicator span:nth-child(3) {
        animation-delay: 0.4s;
    }
    
    @keyframes typing {
        0%, 60%, 100% {
            transform: translateY(0);
            opacity: 0.7;
        }
        30% {
            transform: translateY(-10px);
            opacity: 1;
        }
    }
    
    #image-upload-btn:hover {
        transform: scale(1.1);
        transition: transform 0.2s;
    }
`;
document.head.appendChild(style);