# Swipeable Vendor Cards — Enterprise AI Platforms (Mobile)

A mobile-optimized, swipeable carousel showcasing four major Enterprise AI platforms with detailed information cards.

## Features

### Mobile-First Design
- **Canvas optimized for**: 1080×1920 (but responsive to all mobile sizes)
- **Safe margins**: 24px for comfortable viewing
- **Card width**: ~92% of viewport with 12px spacing
- **Touch-optimized**: Smooth swipe gestures with physics-based animations

### Interactive Elements
- **Swipeable cards**: Left/right swipe navigation
- **Navigation dots**: Tap to jump to any card
- **Page counter**: Shows current position (e.g., "1/4")
- **Bottom sheets**: Detailed information per vendor
- **Keyboard support**: Arrow keys, Home, End, Escape

### Vendor Cards Included

1. **ChatGPT Enterprise (OpenAI)** - Teal theme
2. **Gemini Enterprise (Google)** - Blue theme
3. **Claude Enterprise (Anthropic)** - Orange theme
4. **Copilot for M365 (Microsoft)** - Blue theme

Each card displays:
- Vendor logo and name
- Positioning tagline
- Foundation models
- Multimodal capabilities
- Custom AI assistants
- Pre-built agents
- Agent development tools
- Source citation footer

## Technical Specifications

### Typography
- **Title**: 20pt, bold
- **Body**: 16pt, regular
- **Chips**: 15pt
- **Footer**: 11pt

### Accessibility
- **Minimum tap targets**: 44px (iOS/Android standard)
- **High contrast**: Dark text on light backgrounds
- **Screen reader friendly**: Semantic HTML structure
- **Keyboard navigation**: Full support

### Performance
- **Hardware acceleration**: GPU-accelerated transforms
- **Smooth scrolling**: Touch-optimized with momentum
- **Responsive**: Debounced resize handlers
- **Lightweight**: No external dependencies

## File Structure

```
/
├── index.html          # Main HTML structure with all 4 cards
├── styles.css          # Complete styling (mobile-first, responsive)
├── script.js           # Swipe logic, bottom sheets, navigation
└── README.md           # This file
```

## Usage

### Local Testing

1. **Clone the repository**:
   ```bash
   git clone <repository-url>
   cd python
   ```

2. **Open in browser**:
   ```bash
   # Option 1: Direct file open
   open index.html

   # Option 2: Simple HTTP server (Python)
   python3 -m http.server 8000
   # Then visit: http://localhost:8000

   # Option 3: Simple HTTP server (Node.js)
   npx serve
   ```

3. **Mobile testing**:
   - Use Chrome DevTools device emulation (F12 → Toggle device toolbar)
   - Recommended test devices:
     - iPhone 12 Pro (390×844)
     - iPhone 14 Pro Max (430×932)
     - Pixel 5 (393×851)
     - Samsung Galaxy S20 (360×800)

### Deployment

This is a static site with no build process required. Deploy to any static hosting service:

- **GitHub Pages**: Push to `gh-pages` branch
- **Netlify**: Drag & drop or connect Git repo
- **Vercel**: Import from Git
- **AWS S3**: Upload files and enable static hosting
- **Cloudflare Pages**: Connect Git repo

## Browser Support

- **iOS Safari**: 12+
- **Chrome Mobile**: 80+
- **Firefox Mobile**: 80+
- **Samsung Internet**: 12+
- **Desktop browsers**: Full support (for testing)

## Customization

### Adding a New Vendor Card

1. **HTML** (`index.html`):
   - Duplicate a `.vendor-card` div
   - Update `data-vendor` attribute
   - Update all text content
   - Update logo SVG

2. **CSS** (`styles.css`):
   - Add color variables for the new vendor
   - Add logo styling class
   - Add vendor-specific tint

3. **JavaScript** (`script.js`):
   - Add entry to `vendorData` array
   - Update `totalCards` constant

### Changing Colors

Edit CSS variables in `styles.css`:

```css
:root {
    --chatgpt-tint: #10a37f;
    --chatgpt-light: #e8f5f1;
    /* Add more... */
}
```

### Adjusting Layout

Modify spacing variables in `styles.css`:

```css
:root {
    --safe-margin: 24px;
    --card-spacing: 12px;
    --tap-target: 44px;
}
```

## Interaction Guide

### Touch Gestures
- **Swipe left**: Next card
- **Swipe right**: Previous card
- **Tap dot**: Jump to specific card
- **Tap "View Details"**: Open bottom sheet
- **Tap overlay**: Close bottom sheet
- **Swipe down on bottom sheet**: Close (via handle)

### Keyboard Shortcuts
- **Arrow Left/Right**: Navigate cards
- **Home**: Jump to first card
- **End**: Jump to last card
- **Escape**: Close bottom sheet

### Mouse (Desktop Testing)
- Click and drag to swipe
- Click dots to navigate
- Click buttons for actions

## Design Credits

**Source**: GAI Insights — Enterprise AI Platform Comparison, Q4 2025

## License

This project is provided as-is for demonstration purposes.

---

**Built with**: Vanilla JavaScript, HTML5, CSS3
**No dependencies**: Pure web standards for maximum performance
**Mobile-first**: Optimized for touch devices
