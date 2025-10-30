// ===========================
// Swipeable Vendor Cards
// Enterprise AI Platforms Mobile UI
// ===========================

// Vendor data for bottom sheets
const vendorData = [
    {
        name: "ChatGPT Enterprise (OpenAI)",
        color: "#10a37f",
        details: {
            positioning: "AI assistant + platform for organizational productivity with deep enterprise app integration.",
            foundationModels: "GPT-5 (Instant, Auto, Thinking)",
            multimodal: "Text, images, voice, video; GPT-4o vision; Sora 2 video; speech I/O",
            customAssistants: "GPTs in ChatGPT web/mobile; org-shareable under admin policy",
            prebuiltAgents: "Deep Research, ChatGPT agent, Advanced Data Analysis",
            agentDevTools: "Agent Kit / Agent Builder, Company Knowledge + governed connectors, Agents SDK"
        }
    },
    {
        name: "Gemini Enterprise (Google)",
        color: "#4285f4",
        details: {
            positioning: '"Front door for AI at work" to build, orchestrate, and manage agents end-to-end.',
            foundationModels: "Gemini 2.5 Pro, Gemini 2.5 Flash",
            multimodal: "Text, images, audio, video; Imagen 4 (image), Veo 3/3.1 (video)",
            customAssistants: "Gems in Gemini + Workspace side panel; Drive-inherited sharing",
            prebuiltAgents: "Deep Research, NotebookLM Enterprise, Code Assist/agent mode",
            agentDevTools: "Agent Designer (no-code), wide SaaS connectors, Agents Gallery; orchestration incl. MCP"
        }
    },
    {
        name: "Claude Enterprise (Anthropic)",
        color: "#d97757",
        details: {
            positioning: "High-reliability AI for regulated and knowledge-intensive domains; accuracy, safety, explainability.",
            foundationModels: "Claude 4.x — Sonnet 4.5, Haiku 4.5",
            multimodal: "Vision input + computer use; outputs text/UI artifacts",
            customAssistants: "Projects / Artifacts / Skills inside Claude; API-extensible",
            prebuiltAgents: "Curated Skills; partner agents via Bedrock/Vertex/Salesforce",
            agentDevTools: "Artifacts & Skills, Agent SDK, RBAC/audit"
        }
    },
    {
        name: "Copilot for M365 (Microsoft)",
        color: "#0078d4",
        details: {
            positioning: "Productivity copilots across Microsoft 365; deep app embedding; governed by M365 admin controls.",
            foundationModels: 'Microsoft-hosted frontier models; "Smart mode" adds GPT-5',
            multimodal: "Text, images, some voice/video in M365 apps",
            customAssistants: "Custom Copilot agents in Copilot Chat; org-wide distribution/Teams listing",
            prebuiltAgents: "Managed/role agents in the Agent Store",
            agentDevTools: "Copilot Studio (+ Lite), Microsoft Graph/Power Platform connectors, tenant-level manage/monitor"
        }
    }
];

// State management
let currentIndex = 0;
let startX = 0;
let currentX = 0;
let isDragging = false;
let startTime = 0;

// DOM Elements
const carouselContainer = document.getElementById('carouselContainer');
const pageCounter = document.getElementById('pageCounter');
const navDots = document.getElementById('navDots');
const bottomSheet = document.getElementById('bottomSheet');
const bottomSheetOverlay = document.getElementById('bottomSheetOverlay');
const bottomSheetContent = document.getElementById('bottomSheetContent');

// Total number of cards
const totalCards = 4;

// ===========================
// Carousel Navigation
// ===========================

function updateCarousel(animate = true) {
    const cardWidth = carouselContainer.offsetWidth / totalCards;
    const offset = -currentIndex * cardWidth;

    if (animate) {
        carouselContainer.style.transition = 'transform 0.3s cubic-bezier(0.25, 0.46, 0.45, 0.94)';
    } else {
        carouselContainer.style.transition = 'none';
    }

    carouselContainer.style.transform = `translateX(${offset}px)`;

    // Update counter
    pageCounter.textContent = `${currentIndex + 1}/${totalCards}`;

    // Update dots
    updateDots();
}

function updateDots() {
    const dots = navDots.querySelectorAll('.dot');
    dots.forEach((dot, index) => {
        if (index === currentIndex) {
            dot.classList.add('active');
        } else {
            dot.classList.remove('active');
        }
    });
}

function goToSlide(index) {
    if (index < 0) {
        currentIndex = 0;
    } else if (index >= totalCards) {
        currentIndex = totalCards - 1;
    } else {
        currentIndex = index;
    }
    updateCarousel();
}

function nextSlide() {
    if (currentIndex < totalCards - 1) {
        currentIndex++;
        updateCarousel();
    }
}

function prevSlide() {
    if (currentIndex > 0) {
        currentIndex--;
        updateCarousel();
    }
}

// ===========================
// Touch/Swipe Handlers
// ===========================

function handleTouchStart(e) {
    // Don't interfere if touching button or bottom sheet
    if (e.target.closest('.details-button') || e.target.closest('.bottom-sheet')) {
        return;
    }

    isDragging = true;
    startX = e.type.includes('mouse') ? e.clientX : e.touches[0].clientX;
    currentX = startX;
    startTime = Date.now();

    carouselContainer.style.transition = 'none';
}

function handleTouchMove(e) {
    if (!isDragging) return;

    currentX = e.type.includes('mouse') ? e.clientX : e.touches[0].clientX;
    const diff = currentX - startX;
    const cardWidth = carouselContainer.offsetWidth / totalCards;
    const baseOffset = -currentIndex * cardWidth;

    // Apply resistance at boundaries
    let resistance = 1;
    if ((currentIndex === 0 && diff > 0) || (currentIndex === totalCards - 1 && diff < 0)) {
        resistance = 0.3;
    }

    const offset = baseOffset + (diff * resistance);
    carouselContainer.style.transform = `translateX(${offset}px)`;
}

function handleTouchEnd(e) {
    if (!isDragging) return;

    isDragging = false;
    const diff = currentX - startX;
    const timeElapsed = Date.now() - startTime;
    const velocity = Math.abs(diff) / timeElapsed;

    // Determine if we should change slides
    const threshold = carouselContainer.offsetWidth / totalCards / 4; // 25% of card width
    const shouldChange = Math.abs(diff) > threshold || velocity > 0.5;

    if (shouldChange) {
        if (diff > 0) {
            prevSlide();
        } else if (diff < 0) {
            nextSlide();
        } else {
            updateCarousel();
        }
    } else {
        updateCarousel();
    }
}

// ===========================
// Bottom Sheet Handlers
// ===========================

function openBottomSheet(vendorIndex) {
    const vendor = vendorData[vendorIndex];

    bottomSheetContent.innerHTML = `
        <h2 style="color: ${vendor.color}">${vendor.name}</h2>

        <div class="detail-section">
            <div class="detail-label">Positioning</div>
            <div class="detail-value">${vendor.details.positioning}</div>
        </div>

        <div class="detail-section">
            <div class="detail-label">Foundation Models</div>
            <div class="detail-value">${vendor.details.foundationModels}</div>
        </div>

        <div class="detail-section">
            <div class="detail-label">Multimodal Capabilities</div>
            <div class="detail-value">${vendor.details.multimodal}</div>
        </div>

        <div class="detail-section">
            <div class="detail-label">Custom AI Assistants</div>
            <div class="detail-value">${vendor.details.customAssistants}</div>
        </div>

        <div class="detail-section">
            <div class="detail-label">Pre-built Agents</div>
            <div class="detail-value">${vendor.details.prebuiltAgents}</div>
        </div>

        <div class="detail-section">
            <div class="detail-label">Agent Development Tools</div>
            <div class="detail-value">${vendor.details.agentDevTools}</div>
        </div>

        <button class="close-button" onclick="closeBottomSheet()">Close</button>
    `;

    bottomSheet.classList.add('active');
    bottomSheetOverlay.classList.add('active');

    // Prevent body scroll when bottom sheet is open
    document.body.style.overflow = 'hidden';
}

function closeBottomSheet() {
    bottomSheet.classList.remove('active');
    bottomSheetOverlay.classList.remove('active');
    document.body.style.overflow = '';
}

// ===========================
// Dot Navigation
// ===========================

function initDotNavigation() {
    const dots = navDots.querySelectorAll('.dot');
    dots.forEach((dot, index) => {
        dot.addEventListener('click', () => {
            goToSlide(index);
        });
    });
}

// ===========================
// Keyboard Navigation
// ===========================

function handleKeyboard(e) {
    // Don't interfere if bottom sheet is open
    if (bottomSheet.classList.contains('active')) {
        if (e.key === 'Escape') {
            closeBottomSheet();
        }
        return;
    }

    switch(e.key) {
        case 'ArrowLeft':
            prevSlide();
            break;
        case 'ArrowRight':
            nextSlide();
            break;
        case 'Home':
            goToSlide(0);
            break;
        case 'End':
            goToSlide(totalCards - 1);
            break;
    }
}

// ===========================
// Window Resize Handler
// ===========================

let resizeTimer;
function handleResize() {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
        updateCarousel(false);
    }, 250);
}

// ===========================
// Initialization
// ===========================

function init() {
    // Touch events
    carouselContainer.addEventListener('touchstart', handleTouchStart, { passive: true });
    carouselContainer.addEventListener('touchmove', handleTouchMove, { passive: true });
    carouselContainer.addEventListener('touchend', handleTouchEnd, { passive: true });

    // Mouse events (for desktop testing)
    carouselContainer.addEventListener('mousedown', handleTouchStart);
    carouselContainer.addEventListener('mousemove', handleTouchMove);
    carouselContainer.addEventListener('mouseup', handleTouchEnd);
    carouselContainer.addEventListener('mouseleave', handleTouchEnd);

    // Keyboard navigation
    document.addEventListener('keydown', handleKeyboard);

    // Window resize
    window.addEventListener('resize', handleResize);

    // Initialize dot navigation
    initDotNavigation();

    // Set initial state
    updateCarousel(false);

    console.log('Swipeable Vendor Cards initialized');
    console.log('- Swipe left/right to navigate');
    console.log('- Tap dots to jump to specific card');
    console.log('- Use arrow keys for keyboard navigation');
}

// Start the app when DOM is ready
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
} else {
    init();
}

// Make functions globally available
window.openBottomSheet = openBottomSheet;
window.closeBottomSheet = closeBottomSheet;
