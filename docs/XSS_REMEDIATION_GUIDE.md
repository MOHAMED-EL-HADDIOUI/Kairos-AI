# Phase 2: XSS Remediation - Implementation Guide

## Overview
This document provides the implementation pattern for XSS remediation across all view files using the HTMLSanitizer utility.

## The HTMLSanitizer API

```javascript
// Located in: src/renderer/lib/html-sanitizer.js
// Loaded in: src/renderer/index.html (before all other scripts)

// 1. Set plain text (PREFERRED - no HTML parsing)
HTMLSanitizer.setText(element, userContent);

// 2. Set sanitized HTML (only if HTML formatting needed)
HTMLSanitizer.setHTML(element, htmlContent);

// 3. Escape HTML entities
const safeText = HTMLSanitizer.escape(userContent);

// 4. Sanitize markdown
const safeHTML = HTMLSanitizer.sanitizeMarkdown(markdownContent);

// 5. Strip all HTML tags
const plainText = HTMLSanitizer.stripHTML(htmlContent);
```

## Common XSS Patterns to Fix

### Pattern 1: Direct innerHTML Assignment
**UNSAFE:**
```javascript
element.innerHTML = userContent;
```

**SAFE:**
```javascript
HTMLSanitizer.setText(element, userContent);
```

### Pattern 2: Template Literal with User Data
**UNSAFE:**
```javascript
container.innerHTML = `
  <div class="title">${user.name}</div>
  <div class="description">${user.bio}</div>
`;
```

**SAFE - Option A (DOM manipulation):**
```javascript
const titleDiv = document.createElement('div');
titleDiv.className = 'title';
HTMLSanitizer.setText(titleDiv, user.name);

const descDiv = document.createElement('div');
descDiv.className = 'description';
HTMLSanitizer.setText(descDiv, user.bio);

container.appendChild(titleDiv);
container.appendChild(descDiv);
```

**SAFE - Option B (Sanitized HTML):**
```javascript
const template = `
  <div class="title"></div>
  <div class="description"></div>
`;
container.innerHTML = template;

// Then set content safely
HTMLSanitizer.setText(container.querySelector('.title'), user.name);
HTMLSanitizer.setText(container.querySelector('.description'), user.bio);
```

### Pattern 3: Array.map() with Template Strings
**UNSAFE:**
```javascript
list.innerHTML = items.map(item => `
  <div class="item">
    <h3>${item.title}</h3>
    <p>${item.description}</p>
  </div>
`).join('');
```

**SAFE:**
```javascript
// Clear container
list.innerHTML = '';

// Create elements safely
items.forEach(item => {
  const div = document.createElement('div');
  div.className = 'item';
  
  const h3 = document.createElement('h3');
  HTMLSanitizer.setText(h3, item.title);
  
  const p = document.createElement('p');
  HTMLSanitizer.setText(p, item.description);
  
  div.appendChild(h3);
  div.appendChild(p);
  list.appendChild(div);
});
```

## File-Specific Remediation

### 1. chat-view.js (HIGH RISK)
**Lines with innerHTML: 29, 101, 113, 316, 443**

**Critical Fix - Line 172 (Message Content):**
```javascript
// CURRENT (UNSAFE):
<div class="chat-bubble-content">${this._formatMarkdown(msg.content)}</div>

// FIXED:
// In _renderMessages(), change approach:
_renderMessages(currentChat) {
  const container = document.createElement('div');
  
  if (!currentChat || !currentChat.messages?.length) {
    container.innerHTML = '<div class="chat-empty-state">...</div>';
    return container.innerHTML;
  }
  
  currentChat.messages.forEach((msg, i) => {
    const wrap = document.createElement('div');
    wrap.className = `chat-bubble-wrap ${msg.role === 'user' ? 'user-msg' : 'assistant-msg'}`;
    wrap.dataset.msgIndex = i;
    
    const avatar = document.createElement('div');
    avatar.className = 'chat-avatar';
    avatar.textContent = msg.role === 'user' ? 'You' : 'K';
    
    const bubble = document.createElement('div');
    bubble.className = 'chat-bubble';
    
    const sender = document.createElement('div');
    sender.className = 'chat-bubble-sender';
    sender.textContent = msg.role === 'user' ? 'You' : 'Kairos AI';
    
    const content = document.createElement('div');
    content.className = 'chat-bubble-content';
    // Sanitize markdown content
    HTMLSanitizer.setHTML(content, this._formatMarkdown(msg.content));
    
    bubble.appendChild(sender);
    bubble.appendChild(content);
    
    if (msg.tokens) {
      const footer = document.createElement('div');
      footer.className = 'chat-bubble-footer';
      footer.textContent = `Used ${msg.tokens} tokens • NVIDIA NIM Stream`;
      bubble.appendChild(footer);
    }
    
    wrap.appendChild(avatar);
    wrap.appendChild(bubble);
    container.appendChild(wrap);
  });
  
  return container.innerHTML;
}
```

### 2. settings-view.js (HIGH RISK)
**Line 264 (API Key Display):**
```javascript
// CURRENT (UNSAFE):
value="${k.val || ''}"

// FIXED:
// After rendering the form, set values safely:
keys.forEach(k => {
  const input = document.getElementById(`key-${k.id}`);
  if (input && k.val) {
    input.value = k.val; // Direct property assignment is safe
  }
});
```

### 3. job-tracker-view.js (MEDIUM RISK)
**Job descriptions and company names need sanitization**

```javascript
// For job description (user input):
const descElement = document.querySelector('.job-description');
HTMLSanitizer.setText(descElement, job.description);

// For company name (could be user input):
const companyElement = document.querySelector('.company-name');
HTMLSanitizer.setText(companyElement, job.company);
```

### 4. cv-builder-view.js (MEDIUM RISK)
**Resume content and LaTeX output**

```javascript
// For resume content preview:
const previewElement = document.querySelector('.resume-preview');
HTMLSanitizer.setHTML(previewElement, resumeHTML);

// For user's personal info:
const nameElement = document.querySelector('.user-name');
HTMLSanitizer.setText(nameElement, userData.name);
```

## Testing Checklist

After implementing fixes in each file:

- [ ] Test with normal content (verify display works)
- [ ] Test with HTML tags (verify they're escaped/sanitized)
- [ ] Test with script tags (verify XSS blocked)
- [ ] Test with event handlers (verify onclick="" blocked)
- [ ] Test with special characters (verify proper escaping)

### XSS Test Payloads

```javascript
// Test these in user input fields:
const testPayloads = [
  '<script>alert("XSS")</script>',
  '<img src=x onerror="alert(1)">',
  '<svg onload="alert(1)">',
  'javascript:alert(1)',
  '<iframe src="javascript:alert(1)">',
  '<div onclick="alert(1)">Click me</div>',
];

// Expected behavior: All should display as plain text or be stripped
```

## Migration Priority

**Week 1 (High Risk - 5 files):**
1. ✅ chat-view.js - Messages, titles
2. ✅ settings-view.js - API keys, settings display
3. ✅ job-tracker-view.js - Job descriptions, notes
4. ✅ cv-builder-view.js - Resume content
5. ✅ cover-letter-view.js - Letter content

**Week 2 (Medium Risk - 10 files):**
- documents-view.js
- home-view.js
- agents-view.js
- prompt-library-view.js
- analytics-view.js
- (5 more medium-risk files)

**Week 3 (Low Risk - 15 files):**
- Remaining view files with minimal user input

## Final Validation

```bash
# Search for remaining unsafe innerHTML usage:
grep -r "innerHTML" src/renderer/components/views/ | grep -v "<!-- safe -->"

# Should return only:
# 1. Static HTML templates (no user data)
# 2. Lines marked with <!-- safe --> comment
# 3. Sanitized content using HTMLSanitizer
```

## Documentation

After completing each file, add a comment:
```javascript
// XSS Protection: All user content sanitized via HTMLSanitizer
// Last reviewed: 2026-07-26
```

---

**Next Steps:**
1. Start with chat-view.js (highest risk)
2. Move to settings-view.js
3. Complete job-tracker-view.js
4. Validate with security scan
5. Deploy to staging for QA testing
