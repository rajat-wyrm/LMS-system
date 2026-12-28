import os
import subprocess

html_path = "Celebrity_AI_Tutor_GitHub_Intern_Assignment_Guide_10_Interns.html"
pdf_path = "Celebrity_AI_Tutor_GitHub_Intern_Assignment_Guide_10_Interns.pdf"

html_content = """<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>Celebrity AI Tutor — GitHub Intern Assignment Guide (10-Intern Team)</title>
<style>
  @page {
    size: A4;
    margin: 15mm 14mm 15mm 14mm;
    @bottom-right {
      content: "Page " counter(page);
      font-size: 8pt;
      color: #64748b;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
    }
    @bottom-left {
      content: "Celebrity AI Tutor — 10-Intern Assignment Guide (LMS-system)";
      font-size: 8pt;
      color: #94a3b8;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
    }
  }

  * {
    box-sizing: border-box;
  }

  body {
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
    color: #1e293b;
    font-size: 9pt;
    line-height: 1.45;
    background-color: #ffffff;
    margin: 0;
    padding: 0;
  }

  .header-container {
    border-bottom: 2px solid #0f172a;
    padding-bottom: 8px;
    margin-bottom: 12px;
  }

  h1 {
    font-size: 18pt;
    font-weight: 800;
    color: #0f172a;
    margin: 0 0 4px 0;
    line-height: 1.2;
    letter-spacing: -0.4px;
  }

  .subtitle {
    font-size: 8pt;
    color: #475569;
    font-weight: 600;
    margin: 0;
    text-transform: uppercase;
    letter-spacing: 0.5px;
  }

  h2 {
    font-size: 11.5pt;
    font-weight: 700;
    color: #0f172a;
    border-bottom: 1px solid #cbd5e1;
    padding-bottom: 3px;
    margin-top: 16px;
    margin-bottom: 8px;
    page-break-after: avoid;
  }

  h3 {
    font-size: 10pt;
    font-weight: 700;
    color: #1e3a8a;
    margin-top: 8px;
    margin-bottom: 4px;
    page-break-after: avoid;
  }

  p {
    margin-top: 0;
    margin-bottom: 6px;
  }

  ul, ol {
    margin-top: 0;
    margin-bottom: 6px;
    padding-left: 18px;
  }

  li {
    margin-bottom: 2px;
  }

  .callout-box {
    margin: 8px 0;
    padding: 8px 12px;
    background-color: #f8fafc;
    border-left: 4px solid #2563eb;
    border-top: 1px solid #e2e8f0;
    border-right: 1px solid #e2e8f0;
    border-bottom: 1px solid #e2e8f0;
    color: #334155;
    font-size: 8.5pt;
    border-radius: 0 4px 4px 0;
    page-break-inside: avoid;
  }

  .callout-box.warning {
    border-left-color: #dc2626;
    background-color: #fef2f2;
    color: #991b1b;
  }

  .callout-box.success {
    border-left-color: #16a34a;
    background-color: #f0fdf4;
    color: #166534;
  }

  .callout-box strong {
    color: #0f172a;
  }

  pre, .code-box {
    background-color: #f8fafc;
    border: 1px solid #cbd5e1;
    border-radius: 4px;
    padding: 6px 10px;
    font-family: "JetBrains Mono", Consolas, "Courier New", monospace;
    font-size: 7.8pt;
    line-height: 1.35;
    color: #0f172a;
    margin: 6px 0;
    white-space: pre-wrap;
    page-break-inside: avoid;
  }

  code {
    font-family: "JetBrains Mono", Consolas, "Courier New", monospace;
    font-size: 8pt;
    background-color: #f1f5f9;
    padding: 1px 4px;
    border-radius: 3px;
    color: #0f172a;
  }

  pre code {
    background-color: transparent;
    padding: 0;
    font-size: 7.8pt;
  }

  table {
    width: 100%;
    border-collapse: collapse;
    margin: 8px 0;
    font-size: 8pt;
    page-break-inside: avoid;
  }

  th, td {
    border: 1px solid #cbd5e1;
    padding: 4px 7px;
    text-align: left;
    vertical-align: top;
  }

  th {
    background-color: #f1f5f9;
    color: #0f172a;
    font-weight: 700;
  }

  tr:nth-child(even) td {
    background-color: #f8fafc;
  }

  .intern-card {
    background: #ffffff;
    border: 1px solid #cbd5e1;
    border-left: 4px solid #2563eb;
    border-radius: 5px;
    padding: 8px 11px;
    margin-bottom: 10px;
    font-size: 8.3pt;
    line-height: 1.4;
    page-break-inside: avoid;
  }

  .intern-card.lead {
    border-left: 4px solid #7c3aed;
    background: #fdfcff;
  }

  .lead-badge {
    display: inline-block;
    background: #7c3aed;
    color: #ffffff;
    font-size: 6.8pt;
    font-weight: 700;
    padding: 1px 5px;
    border-radius: 3px;
    text-transform: uppercase;
    margin-left: 5px;
    vertical-align: middle;
  }

  .branch-pill {
    display: inline-block;
    background: #e0f2fe;
    color: #0369a1;
    font-family: monospace;
    font-size: 7.5pt;
    font-weight: 600;
    padding: 1px 5px;
    border-radius: 3px;
    border: 1px solid #bae6fd;
  }

  .section-tag {
    font-weight: 700;
    color: #0f172a;
  }

  .page-break {
    page-break-before: always;
  }

  .avoid-break {
    page-break-inside: avoid;
  }
</style>
</head>
<body>

<div class="header-container">
  <h1>Celebrity AI Tutor — GitHub Intern Assignment Guide</h1>
  <div class="subtitle">10-Intern Team Edition • Technical Tasks • Technologies • File Paths • Simultaneous Workflow • GitHub Submission • 14-Day Execution</div>
</div>

<div class="callout-box">
  <strong>Project Goal:</strong> Build an AI Celebrity Tutor MVP inside the existing LMS system (<code>Course Compass</code>). The MVP must support student text and voice questions, course-grounded RAG answers with citations, tutor persona styling, high-quality TTS audio, an approved tutor avatar, audio-reactive lip movement, and seamless integration inside <code>CoursePlayer.tsx</code>.
</div>

<div class="callout-box success">
  <strong>Core Workflow Principle:</strong> All 10 interns work <strong>simultaneously in parallel</strong> on separate feature branches and submit their work through formal Pull Requests. <strong>Nobody directly pushes to <code>main</code>.</strong> The existing RAG system remains the factual source of truth; persona, voice, avatar, and lip-sync are presentation layers.
</div>

<h2>1. Team Architecture / AI Tutor Flow</h2>
<p>The student interaction flows sequentially across three application tiers (Frontend React, Backend Express, and AI FastAPI):</p>

<div class="code-box">Student
  │
  ▼ (Types or Speaks Question)
Tutor UI (CoursePlayer.tsx ──► &lt;AITutorDock /&gt;)
  ├── Text Input Box
  └── Microphone Button ──► useSTT.ts (Web Speech API)
  │
  ▼ (Transcript / Question Text)
Express Tutor API Gateway (Port 5000: /api/v1/tutor/ask)
  ├── 1. Validates JWT Authentication (auth.js)
  └── 2. Maps courseId ──► notebookId &amp; proxies request
  │
  ▼ HTTP POST (Port 8000: /api/tutor/generate)
FastAPI AI Tutor Brain (AI/api/app/api/tutor.py)
  ├── 1. ChromaDB Vector Retrieval (Isolated by notebook_id)
  ├── 2. Persona Engine (Feynman / Lovelace) + Grounded RAG
  └── 3. LLM Answer Generation + Citation Extraction
  │
  ▼ (Answer Text)
Edge-TTS Service (AI/api/app/services/tts_service.py)
  └── Synthesizes Neural Audio (.mp3) to data/audio/
  │
  ▼ HTTP JSON Response: { chatId, persona, answer, audioUrl, sources }
Tutor UI Presentation (Student Interface)
  ├── 1. Displays Answer Text &amp; Collapsible Source Citations
  ├── 2. audioPlayer.ts streams audio stream (Cancel-on-interrupt)
  ├── 3. LipSyncEngine.ts (AudioContext AnalyserNode) calculates RMS
  └── 4. CelebrityAvatar.tsx shifts Visemes (Closed / Half / Open)
  │
  ▼
Student sees and hears the talking celebrity tutor!</div>

<h2>2. GitHub Workflow — Everyone Works at the Same Time</h2>
<p>Every intern follows the standardized GitHub Pull Request lifecycle to eliminate merge conflicts:</p>

<div class="code-box">Assigned GitHub Issue
  ↓
Create Feature Branch (git checkout -b feature/...)
  ↓
Implement Assigned Work &amp; Local Tests
  ↓
Commit Changes with Conventional Commits
  ↓
Push Feature Branch to GitHub
  ↓
Create Pull Request (Fill PR Template)
  ↓
Link PR to Issue (Closes #123)
  ↓
Code Review by Technical Leads / Coordinator
  ↓
Fix Review Comments (if requested)
  ↓
Approved ──► Merge into main</div>

<p><strong>Recommended Rule:</strong> 1 Intern = 1 Primary Issue = 1 Dedicated Feature Branch = 1 Pull Request.</p>

<h2>3. Branch Naming for all 10 Interns</h2>
<p>Each intern must create and work exclusively within their designated feature branch branched directly from <code>origin/main</code>:</p>

<table>
  <thead>
    <tr>
      <th>#</th>
      <th>Intern Name</th>
      <th>Assigned Role</th>
      <th>Designated Feature Branch</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td>1</td>
      <td><strong>Pochuru Supraja</strong> <span class="lead-badge">Lead</span></td>
      <td>AI Tutor Lead / RAG &amp; Persona</td>
      <td><span class="branch-pill">feature/ai-tutor-rag</span></td>
    </tr>
    <tr>
      <td>2</td>
      <td><strong>Bhoomi Singhal</strong> <span class="lead-badge">Lead</span></td>
      <td>AI Tutor Integration Lead</td>
      <td><span class="branch-pill">feature/ai-tutor-integration</span></td>
    </tr>
    <tr>
      <td>3</td>
      <td><strong>Paruchuri Venkatesh</strong> <span class="lead-badge">Lead</span></td>
      <td>Backend / API Lead</td>
      <td><span class="branch-pill">feature/ai-tutor-backend</span></td>
    </tr>
    <tr>
      <td>4</td>
      <td><strong>Kagana Abhinash</strong></td>
      <td>Speech-to-Text (STT)</td>
      <td><span class="branch-pill">feature/ai-tutor-stt</span></td>
    </tr>
    <tr>
      <td>5</td>
      <td><strong>Adarsh Pratap Singh</strong></td>
      <td>Avatar + Lip Sync</td>
      <td><span class="branch-pill">feature/ai-tutor-avatar</span></td>
    </tr>
    <tr>
      <td>6</td>
      <td><strong>Abha Kumari</strong></td>
      <td>Frontend AI Tutor UI</td>
      <td><span class="branch-pill">feature/ai-tutor-ui</span></td>
    </tr>
    <tr>
      <td>7</td>
      <td><strong>Rekamanda Venkata Satya Karthikeya</strong></td>
      <td>Voice Pipeline / Audio</td>
      <td><span class="branch-pill">feature/ai-tutor-voice</span></td>
    </tr>
    <tr>
      <td>8</td>
      <td><strong>Dipmala Vijay Patil</strong></td>
      <td>Text-to-Speech (TTS)</td>
      <td><span class="branch-pill">feature/ai-tutor-tts</span></td>
    </tr>
    <tr>
      <td>9</td>
      <td><strong>Rokkam Guna Sekhar</strong></td>
      <td>Course Ingestion / Demo Data</td>
      <td><span class="branch-pill">feature/ai-tutor-ingestion</span></td>
    </tr>
    <tr>
      <td>10</td>
      <td><strong>NARU Jagadeesh</strong></td>
      <td>QA / End-to-End Testing</td>
      <td><span class="branch-pill">feature/ai-tutor-qa</span></td>
    </tr>
  </tbody>
</table>

<h2>4. Git Commands for Every Intern</h2>
<p>Every intern must follow these exact shell commands to clone, branch, commit, and push work:</p>

<div class="code-box"># 1. Clone the repository and navigate into project directory
git clone https://github.com/rajat-wyrm/LMS-system.git
cd LMS-system

# 2. Checkout and pull the latest main branch
git checkout main
git pull origin main

# 3. Create and switch to your designated feature branch (example for Kagana)
git checkout -b feature/ai-tutor-stt

# 4. Work ONLY on your assigned files and inspect modified status
git status

# 5. Stage your assigned file changes
git add .

# 6. Commit with clear conventional commit messages
git commit -m "feat(stt): implement useSTT hook with Web Speech API and mic toggle"

# 7. Push feature branch to GitHub
git push -u origin feature/ai-tutor-stt

# 8. Open GitHub ──► Pull requests ──► New pull request (base: main &lt;── compare: your-branch)</div>

<h2>5. How to Submit Work</h2>
<ul>
  <li><strong>The GitHub Issue is the task assignment:</strong> Read all acceptance criteria before authoring code.</li>
  <li><strong>The Feature Branch contains the implementation:</strong> Work only inside your designated branch.</li>
  <li><strong>The Pull Request is the formal submission:</strong> Do NOT send ZIP files or code snippets via chat.</li>
  <li><strong>PR Description:</strong> Clearly explain what was added, modified, and how it was tested.</li>
  <li><strong>Link the Issue:</strong> Always write <code>Closes #&lt;issue_number&gt;</code> in the PR description.</li>
  <li><strong>Review &amp; Merge:</strong> Work is complete only after formal lead review, passing tests, and merge into <code>main</code>.</li>
</ul>

<h2>6. PR Template for Interns</h2>
<p>Every PR opened by an intern must paste and fill out this standard template:</p>

<div class="code-box">## What I implemented
- Bullet points detailing the feature additions or bug fixes.

## Technologies used
- Frameworks, libraries, and native APIs utilized (e.g. Web Speech API, Edge-TTS, Express).

## Files changed
- `path/to/file1.ts` (new / modified) - description of changes.
- `path/to/file2.py` (new / modified) - description of changes.

## How I tested it
- [ ] Unit tests executed locally (include command and output summary).
- [ ] Integration smoke test with dependent services or mocks.
- [ ] Browser / Postman verification (attach terminal screenshot or curl output).

## Dependencies
- Upstream PRs or package additions required.

## Known limitations &amp; Fallbacks
- Known constraints or fallback behaviors (e.g. mic permission denied falls back to text input).

## Related Issue
Closes #___</div>

<h2>7. How Interns Avoid Blocking Each Other</h2>
<p>Upstream dependencies must never cause downstream interns to pause work. Interns must utilize <strong>agreed JSON contracts and mock data</strong>:</p>
<ul>
  <li><strong>Abha (Frontend UI):</strong> Uses mock tutor response objects in <code>tutor.api.ts</code> to build the full floating dock before Express routes are ready.</li>
  <li><strong>Rekamanda (Voice Pipeline):</strong> Uses a static sample MP3 file (<code>/public/sample.mp3</code>) to build the HTML5 audio streaming and cancel-on-interrupt engine before TTS is deployed.</li>
  <li><strong>Adarsh (Avatar &amp; Lip-Sync):</strong> Uses a local audio loop or manual numeric viseme slider (<code>0, 1, 2</code>) to calibrate <code>AnalyserNode</code> and mouth animations.</li>
  <li><strong>Paruchuri (Backend Gateway):</strong> Returns a mocked FastAPI response object to unblock frontend integration while Python RAG is being developed.</li>
  <li><strong>Bhoomi (Integration Lead):</strong> Maintains mock contract fixtures on Day 1 to validate all system boundaries.</li>
  <li><strong>NARU (QA Lead):</strong> Writes unit test fixtures, evaluation question sets, and Cypress stubs on Day 1 before feature code is committed.</li>
  <li><strong>Rokkam (Course Ingestion):</strong> Validates course content seed scripts independently using local SQLite and ChromaDB before connecting to the full LMS.</li>
</ul>

<h2>8. Parent GitHub Issue</h2>
<p><strong>Title:</strong> <code>[Epic] AI Celebrity Tutor — 2-Week MVP Implementation</code></p>
<div class="code-box">Suggested Child Issues to Link:
- [ ] #101 [RAG/Brain] FastAPI Tutor Endpoint &amp; Persona Engine (@PochuruSupraja)
- [ ] #102 [Integration] End-to-End Pipeline &amp; Interface Orchestration (@BhoomiSinghal)
- [ ] #103 [Backend] Express Gateway Route, Auth &amp; FastAPI Proxy (@ParuchuriVenkatesh)
- [ ] #104 [STT] Web Speech API Hook &amp; Microphone Toggle Button (@KaganaAbhinash)
- [ ] #105 [Avatar/LipSync] 2D Viseme Avatar &amp; Web Audio Analyser Engine (@AdarshPratapSingh)
- [ ] #106 [Frontend] CoursePlayer AI Tutor Dock &amp; Citation Viewer (@AbhaKumari)
- [ ] #107 [Audio/Voice] Voice Turn Orchestrator &amp; Audio Player (@RekamandaKarthikeya)
- [ ] #108 [TTS] Edge-TTS Neural Audio Generation Service (@DipmalaPatil)
- [ ] #109 [Data] Demo Course Ingestion &amp; ChromaDB Mapping (@RokkamGunaSekhar)
- [ ] #110 [QA] End-to-End Test Suite, Latency &amp; Reliability Audit (@NARUJagadeesh)</div>

<h2>9. Detailed Individual Assignments for all 10 Interns</h2>

<!-- Intern 1 -->
<div class="intern-card lead">
  <h3>1. Pochuru Supraja <span class="lead-badge">Technical Lead</span></h3>
  <p><span class="section-tag">Role:</span> AI Tutor Lead / RAG &amp; Persona Engine &nbsp;|&nbsp; <span class="section-tag">Branch:</span> <span class="branch-pill">feature/ai-tutor-rag</span><br>
  <span class="section-tag">Technologies:</span> Python 3.10+, FastAPI, LangChain, ChromaDB, Ollama (<code>mistral</code>, <code>nomic-embed-text</code>), Prompt Engineering, REST API Design.<br>
  <span class="section-tag">Exact Files to Work On:</span> <code>AI/api/app/api/tutor.py</code>, <code>AI/api/app/services/persona_service.py</code>, <code>AI/api/app/services/rag_service.py</code>, <code>AI/api/app/main.py</code></p>
  <p><span class="section-tag">Detailed Tasks:</span><br>
  • Create FastAPI endpoint <code>POST /api/tutor/generate</code> accepting <code>{ notebookId, question, persona, chatId, voiceId }</code>.<br>
  • Implement <code>persona_service.py</code> defining pedagogical personas (Richard Feynman: enthusiastic, analogy-driven; Ada Lovelace: analytical, structured).<br>
  • Update <code>rag_service.py</code>: inject persona instructions into <code>ChatPromptTemplate</code> while strictly preserving: <em>"Use ONLY information present in Documents Context. If not found, reply exactly: 'Not found in the uploaded documents.'"</em>.<br>
  • Ensure retrieved citations (source filename, page number, snippet) are attached to response JSON.<br>
  • Handle out-of-scope questions without hallucination; coordinate with Bhoomi, Paruchuri, and Dipmala.</p>
  <p><span class="section-tag">What She Must NOT Touch:</span> Vector store collection internals (<code>chroma_store.py</code>), document loaders (<code>file_processor.py</code>), Node backend, Prisma schema.<br>
  <span class="section-tag">Dependencies:</span> None (operates directly on existing ChromaDB and LangChain stack).<br>
  <span class="section-tag">Independent Work via Mocks:</span> Test directly using FastAPI Swagger UI (<code>http://localhost:8000/docs</code>) or curl against local ChromaDB without waiting for Express.<br>
  <span class="section-tag">Definition of Done:</span> Working tutor endpoint that answers questions strictly from course context, applies persona style, and returns answer and citations.</p>
</div>

<!-- Intern 2 -->
<div class="intern-card lead">
  <h3>2. Bhoomi Singhal <span class="lead-badge">Technical Lead</span></h3>
  <p><span class="section-tag">Role:</span> AI Tutor Integration Lead &nbsp;|&nbsp; <span class="section-tag">Branch:</span> <span class="branch-pill">feature/ai-tutor-integration</span><br>
  <span class="section-tag">Technologies:</span> Full-Stack Architecture, React 18, Node.js / Express, Python / FastAPI, End-to-End Orchestration, Interface Contracts.<br>
  <span class="section-tag">Exact Files to Work On:</span> <code>course-compass-main/src/api/tutor.api.ts</code>, <code>backend/src/controllers/tutor.controller.js</code>, <code>course-compass-main/src/pages/Courses/CoursePlayer.tsx</code>, <code>course-compass-main/src/components/tutor/AITutorDock.tsx</code></p>
  <p><span class="section-tag">Detailed Tasks:</span><br>
  • Define and maintain strict cross-stack data contracts between Frontend, Express, and FastAPI on Day 1.<br>
  • Orchestrate integration syncs with Paruchuri (Backend Lead) and Pochuru (AI Lead) to verify payload formats.<br>
  • Ensure that switching lessons or courses in <code>CoursePlayer.tsx</code> dynamically updates the active <code>courseId</code> and <code>lessonId</code> in tutor context.<br>
  • Lead the Day 7 vertical slice milestone: assemble STT + Express Gateway + FastAPI RAG + TTS + Avatar into a working build.<br>
  • Validate that all error boundaries and fallback states (network timeout, mic denied, TTS failure) trigger without crashing <code>CoursePlayer.tsx</code>.</p>
  <p><span class="section-tag">What She Must NOT Touch:</span> Prisma database schema, database migrations, auth middleware internals, core ChromaDB vector indexing.<br>
  <span class="section-tag">Dependencies:</span> Pochuru (FastAPI Tutor endpoint), Paruchuri (Express Gateway), Abha (UI Dock), Rekamanda (Voice Pipeline).<br>
  <span class="section-tag">Independent Work via Mocks:</span> Create mock data fixtures and schema validation tests to verify component boundaries before services are merged.<br>
  <span class="section-tag">Definition of Done:</span> Full vertical pipeline runs end-to-end: student asks question in <code>CoursePlayer.tsx</code> and receives synchronized audio, text, and avatar response.</p>
</div>

<!-- Intern 3 -->
<div class="intern-card lead">
  <h3>3. Paruchuri Venkatesh <span class="lead-badge">Technical Lead</span></h3>
  <p><span class="section-tag">Role:</span> Backend / API Lead &nbsp;|&nbsp; <span class="section-tag">Branch:</span> <span class="branch-pill">feature/ai-tutor-backend</span><br>
  <span class="section-tag">Technologies:</span> Node.js, Express.js 5, REST API Architecture, HTTP Client (Axios/Fetch), JWT Authentication, Error Handling &amp; Logging.<br>
  <span class="section-tag">Exact Files to Work On:</span> <code>backend/src/routes/v1/tutor.routes.js</code>, <code>backend/src/controllers/tutor.controller.js</code>, <code>backend/server.js</code></p>
  <p><span class="section-tag">Detailed Tasks:</span><br>
  • Create Express route <code>POST /api/v1/tutor/ask</code> protected by existing <code>protect</code> middleware from <code>backend/src/middlewares/auth.js</code>.<br>
  • In <code>tutor.controller.js</code>: validate incoming payload (require <code>courseId</code> and <code>question</code>), map <code>courseId</code> to <code>notebookId</code>, and forward to FastAPI (<code>http://localhost:8000/api/tutor/generate</code>) with 15s timeout.<br>
  • Handle edge cases: if FastAPI is down or times out, return clear <code>503 Service Unavailable</code> with helpful JSON error.<br>
  • Return standardized JSON response to frontend matching agreed contract; coordinate with Bhoomi (Integration) and Pochuru (AI Lead).</p>
  <p><span class="section-tag">What He Must NOT Touch:</span> <code>backend/prisma/schema.prisma</code> (Strictly NO schema modifications), <code>auth.js</code> (preserve JWT logic), existing course and admin controllers.<br>
  <span class="section-tag">Dependencies:</span> Pochuru's FastAPI endpoint specifications.<br>
  <span class="section-tag">Independent Work via Mocks:</span> Controller can return mock FastAPI responses to allow frontend testing while Python service is in development.<br>
  <span class="section-tag">Definition of Done:</span> <code>POST /api/v1/tutor/ask</code> accepts authenticated student requests, validates data, proxies to FastAPI, and returns formatted response.</p>
</div>

<!-- Intern 4 -->
<div class="intern-card">
  <h3>4. Kagana Abhinash</h3>
  <p><span class="section-tag">Role:</span> Speech-to-Text (STT) Lead &nbsp;|&nbsp; <span class="section-tag">Branch:</span> <span class="branch-pill">feature/ai-tutor-stt</span><br>
  <span class="section-tag">Technologies:</span> React 18, TypeScript, Web Speech API (<code>webkitSpeechRecognition</code> / <code>SpeechRecognition</code>), Browser Permissions API, React Hooks.<br>
  <span class="section-tag">Exact Files to Work On:</span> <code>course-compass-main/src/hooks/useSTT.ts</code>, <code>course-compass-main/src/components/tutor/MicButton.tsx</code></p>
  <p><span class="section-tag">Detailed Tasks:</span><br>
  • Build <code>useSTT.ts</code> wrapping browser <code>SpeechRecognition</code>: request mic permissions, expose <code>isListening</code>, <code>transcript</code>, <code>interimTranscript</code>, <code>error</code>, and methods <code>startListening()</code>, <code>stopListening()</code>, <code>resetTranscript()</code>.<br>
  • Implement silence auto-detection: automatically stop recording after 1.5 seconds of user silence.<br>
  • Build <code>MicButton.tsx</code> with animated glowing pulse state when listening.<br>
  • Implement graceful degradation: if mic is denied or unsupported, trigger toast notification and focus text input box as fallback.</p>
  <p><span class="section-tag">What He Must NOT Touch:</span> Audio playback utilities or TTS files, backend API routes, CoursePlayer video player logic.<br>
  <span class="section-tag">Dependencies:</span> Browser Web Speech API.<br>
  <span class="section-tag">Independent Work via Mocks:</span> Create a standalone sandbox test component to test speech recognition and transcript generation in isolation.<br>
  <span class="section-tag">Definition of Done:</span> Clicking microphone button records speech, displays live transcript, and populates the question input without crashing.</p>
</div>

<!-- Intern 5 -->
<div class="intern-card">
  <h3>5. Adarsh Pratap Singh</h3>
  <p><span class="section-tag">Role:</span> Avatar + Lip Sync Lead &nbsp;|&nbsp; <span class="section-tag">Branch:</span> <span class="branch-pill">feature/ai-tutor-avatar</span><br>
  <span class="section-tag">Technologies:</span> React 18, TypeScript, Web Audio API (<code>AudioContext</code>, <code>AnalyserNode</code>), HTML5 Canvas / SVG, CSS Animations, <code>requestAnimationFrame</code>.<br>
  <span class="section-tag">Exact Files to Work On:</span> <code>course-compass-main/src/components/tutor/CelebrityAvatar.tsx</code>, <code>course-compass-main/src/components/tutor/LipSyncEngine.ts</code>, <code>course-compass-main/public/avatars/</code></p>
  <p><span class="section-tag">Detailed Tasks:</span><br>
  • Source or create approved 2D educational persona assets (Professor Feynman caricature): <code>mouth-closed.png</code>, <code>mouth-half.png</code>, <code>mouth-open.png</code>, <code>eyes-closed.png</code>.<br>
  • Build <code>LipSyncEngine.ts</code>: connect audio stream to <code>AudioContext</code> and <code>AnalyserNode</code>; calculate RMS volume at 30–60 FPS using <code>requestAnimationFrame</code>; map RMS to visemes (closed, half-open, open).<br>
  • Build <code>CelebrityAvatar.tsx</code> supporting 4 states: <code>idle</code> (natural blinking), <code>listening</code> (attentive tilt), <code>thinking</code> (subtle pulse), <code>speaking</code> (lip-sync animation).<br>
  • Provide CSS keyframe fallback animation if browser blocks <code>AudioContext</code> autoplay.</p>
  <p><span class="section-tag">What He Must NOT Touch:</span> Backend API controllers, Python RAG or TTS services, database schema.<br>
  <span class="section-tag">Dependencies:</span> Audio stream from Rekamanda's audio player.<br>
  <span class="section-tag">Independent Work via Mocks:</span> Drive avatar animations using a local test audio loop or manual numeric viseme slider prop (<code>0, 1, 2</code>).<br>
  <span class="section-tag">Definition of Done:</span> Avatar renders smoothly in all 4 states, and mouth visibly moves in synchrony with speech audio amplitude.</p>
</div>

<!-- Intern 6 -->
<div class="intern-card">
  <h3>6. Abha Kumari</h3>
  <p><span class="section-tag">Role:</span> Frontend AI Tutor UI Lead &nbsp;|&nbsp; <span class="section-tag">Branch:</span> <span class="branch-pill">feature/ai-tutor-ui</span><br>
  <span class="section-tag">Technologies:</span> React 18, TypeScript, Tailwind CSS, Lucide React Icons, Component Architecture, Responsive Layout Design.<br>
  <span class="section-tag">Exact Files to Work On:</span> <code>course-compass-main/src/components/tutor/AITutorDock.tsx</code>, <code>course-compass-main/src/api/tutor.api.ts</code>, <code>course-compass-main/src/pages/Courses/CoursePlayer.tsx</code></p>
  <p><span class="section-tag">Detailed Tasks:</span><br>
  • Build <code>AITutorDock.tsx</code>: clean floating/docked side-panel with toggle minimize/expand button, header with avatar preview, scrollable chat history, expandable citation cards, and input control bar.<br>
  • Create <code>tutor.api.ts</code> wrapping Axios calls to <code>POST /api/v1/tutor/ask</code>.<br>
  • Mount <code>&lt;AITutorDock /&gt;</code> into <code>CoursePlayer.tsx</code> beside lesson video without obscuring player controls or video aspect ratio.<br>
  • Render visual indicators for thinking state (animated typing dots) and error banners.</p>
  <p><span class="section-tag">What She Must NOT Touch:</span> Video player playback logic and progress synchronization utilities (<code>progressSync.ts</code>), backend controllers, Prisma schema.<br>
  <span class="section-tag">Dependencies:</span> Paruchuri (API contract), Adarsh (Avatar component), Kagana (MicButton).<br>
  <span class="section-tag">Independent Work via Mocks:</span> Use mock question/answer arrays in local component state to design, style, and test the dock layout.<br>
  <span class="section-tag">Definition of Done:</span> Student can open the tutor dock in <code>CoursePlayer.tsx</code>, submit text/voice questions, view formatted answers with citations, and see avatar reactions.</p>
</div>

<!-- Intern 7 -->
<div class="intern-card">
  <h3>7. Rekamanda Venkata Satya Karthikeya</h3>
  <p><span class="section-tag">Role:</span> Voice Pipeline / Audio Lead &nbsp;|&nbsp; <span class="section-tag">Branch:</span> <span class="branch-pill">feature/ai-tutor-voice</span><br>
  <span class="section-tag">Technologies:</span> React 18, TypeScript, HTML5 Audio API, Web Audio API, Asynchronous State Machines, Error Handling.<br>
  <span class="section-tag">Exact Files to Work On:</span> <code>course-compass-main/src/hooks/useVoicePipeline.ts</code>, <code>course-compass-main/src/utils/audioPlayer.ts</code></p>
  <p><span class="section-tag">Detailed Tasks:</span><br>
  • Build <code>audioPlayer.ts</code>: singleton HTML5 audio manager supporting streaming from remote URL with methods <code>playAudio(url)</code>, <code>pauseAudio()</code>, <code>stopAudio()</code>, <code>getAudioElement()</code>.<br>
  • Implement instant interruption: calling <code>stopAudio()</code> immediately pauses playback, flushes buffer, and resets element.<br>
  • Build <code>useVoicePipeline.ts</code> managing state flow: <code>idle ──► listening ──► thinking ──► speaking ──► idle</code>.<br>
  • Expose audio element to Adarsh's <code>LipSyncEngine</code>.<br>
  • Handle playback errors gracefully (e.g. 404 falls back to silent text display).</p>
  <p><span class="section-tag">What He Must NOT Touch:</span> Backend routing code, Python AI services, avatar graphic assets.<br>
  <span class="section-tag">Dependencies:</span> Kagana's <code>useSTT</code>, Dipmala's TTS audio files, Adarsh's <code>LipSyncEngine</code>.<br>
  <span class="section-tag">Independent Work via Mocks:</span> Test pipeline logic using static sample audio files stored in <code>/public</code> without waiting for backend TTS generation.<br>
  <span class="section-tag">Definition of Done:</span> Voice pipeline completes turn cycle reliably: speech input triggers API, audio plays smoothly, and interruptions stop audio instantly.</p>
</div>

<!-- Intern 8 -->
<div class="intern-card">
  <h3>8. Dipmala Vijay Patil</h3>
  <p><span class="section-tag">Role:</span> Text-to-Speech (TTS) Lead &nbsp;|&nbsp; <span class="section-tag">Branch:</span> <span class="branch-pill">feature/ai-tutor-tts</span><br>
  <span class="section-tag">Technologies:</span> Python 3.10+, FastAPI, Edge-TTS (<code>edge_tts</code>), Asyncio, File System Management, Audio Streaming.<br>
  <span class="section-tag">Exact Files to Work On:</span> <code>AI/api/app/services/tts_service.py</code>, <code>AI/api/download_models.py</code>, <code>AI/api/app/main.py</code></p>
  <p><span class="section-tag">Detailed Tasks:</span><br>
  • Build <code>tts_service.py</code> utilizing Microsoft Edge Neural Voices via <code>edge-tts</code> (voices: <code>en-US-ChristopherNeural</code> for male/Feynman, <code>en-US-JennyNeural</code> for female/Lovelace).<br>
  • Asynchronous method <code>generate_audio(text, voice)</code> synthesizes speech, writes <code>.mp3</code> to <code>AI/api/data/audio/tutor_{uuid}.mp3</code>, and returns relative URL.<br>
  • Mount static directory in <code>app/main.py</code>: <code>app.mount("/api/tutor/audio", StaticFiles(directory="data/audio"), name="audio")</code>.<br>
  • Implement automated file pruning: delete temporary audio files older than 2 hours to prevent disk bloat.<br>
  • Handle network errors: log failure and return <code>null</code> so frontend falls back to text cleanly.</p>
  <p><span class="section-tag">What She Must NOT Touch:</span> ChromaDB vector store logic, document ingestion loaders, frontend React components.<br>
  <span class="section-tag">Dependencies:</span> Python <code>edge-tts</code> package.<br>
  <span class="section-tag">Independent Work via Mocks:</span> Create a standalone Python test script to generate MP3s from sample text strings and verify playback in browser.<br>
  <span class="section-tag">Definition of Done:</span> <code>generate_audio()</code> converts educational answer text into a clear, natural MP3 audio file and serves it via URL in &lt;1 second.</p>
</div>

<!-- Intern 9 -->
<div class="intern-card">
  <h3>9. Rokkam Guna Sekhar</h3>
  <p><span class="section-tag">Role:</span> Course Ingestion / Demo Data Lead &nbsp;|&nbsp; <span class="section-tag">Branch:</span> <span class="branch-pill">feature/ai-tutor-ingestion</span><br>
  <span class="section-tag">Technologies:</span> Node.js, JavaScript, PostgreSQL, Prisma Client, Python, ChromaDB, Data Structuring, REST API.<br>
  <span class="section-tag">Exact Files to Work On:</span> <code>scripts/ingest-course.js</code>, <code>scripts/seed-demo-courses.js</code>, <code>AI/api/app/api/document.py</code></p>
  <p><span class="section-tag">Detailed Tasks:</span><br>
  • Author <code>scripts/seed-demo-courses.js</code>: seed 2–3 rich demo courses into PostgreSQL via Prisma (Course 1: <em>Deep Learning &amp; Neural Networks</em> / Feynman; Course 2: <em>Algorithms &amp; Computational Thinking</em> / Lovelace).<br>
  • Populate each course with 4–5 detailed lessons containing actual lecture notes and formulas in <code>Lesson.content</code>.<br>
  • Author <code>scripts/ingest-course.js</code>: read courses from PostgreSQL, format notes, and push into ChromaDB under matching <code>notebook_id = course.id</code>.<br>
  • Verify vector isolation: prove via query test that questions asked in Course 1 cannot retrieve answers from Course 2.</p>
  <p><span class="section-tag">What He Must NOT Touch:</span> Production Prisma schema or migration history, frontend UI components, Express authentication middleware.<br>
  <span class="section-tag">Dependencies:</span> Paruchuri (Postgres connection), Pochuru (ChromaDB notebook API).<br>
  <span class="section-tag">Independent Work via Mocks:</span> Prepare JSON fixtures of course and lesson notes and test indexing directly into ChromaDB using Python scripts.<br>
  <span class="section-tag">Definition of Done:</span> Running <code>node scripts/ingest-course.js</code> seeds PostgreSQL courses and indexes their lessons into ChromaDB ready for immediate RAG retrieval.</p>
</div>

<!-- Intern 10 -->
<div class="intern-card">
  <h3>10. NARU Jagadeesh</h3>
  <p><span class="section-tag">Role:</span> QA / End-to-End Testing Lead &nbsp;|&nbsp; <span class="section-tag">Branch:</span> <span class="branch-pill">feature/ai-tutor-qa</span><br>
  <span class="section-tag">Technologies:</span> Python, Pytest, JavaScript, Jest/Supertest, Cypress/Playwright, API Testing, Latency &amp; Reliability Benchmarks.<br>
  <span class="section-tag">Exact Files to Work On:</span> <code>AI/api/test_rag.py</code>, <code>test/tutor.test.js</code>, <code>cypress/e2e/tutor.cy.ts</code></p>
  <p><span class="section-tag">Detailed Tasks:</span><br>
  • Author automated RAG evaluation suite in <code>AI/api/test_rag.py</code>: test 10 course-grounded questions (verifying answer and sources) and 5 out-of-scope questions (verifying rejection without hallucination).<br>
  • Author backend integration tests in <code>test/tutor.test.js</code>: test valid JWT (200), missing fields (400), and unauthenticated request (401).<br>
  • Author frontend test scenarios: test microphone denied fallback (text box remains functional) and rapid duplicate query submission (audio cancellation).<br>
  • Measure latency benchmarks across pipeline (STT ──► LLM ──► TTS audio stream).<br>
  • Deliver final QA Release Report with Pass/Fail metrics before merging to <code>main</code>.</p>
  <p><span class="section-tag">What He Must NOT Touch:</span> Application production business logic, database schema.<br>
  <span class="section-tag">Dependencies:</span> Feature branches (tests components incrementally as PRs are submitted).<br>
  <span class="section-tag">Independent Work via Mocks:</span> Author test specifications, mock test fixtures, and evaluation datasets on Day 1 before feature code is submitted.<br>
  <span class="section-tag">Definition of Done:</span> Automated test suites passing on CI/local, zero uncaught exceptions, and comprehensive QA audit report submitted.</p>
</div>

<h2>10. API Contract</h2>
<p>The system boundaries communicate using strict JSON payloads. <strong>Pochuru Supraja</strong> and <strong>Paruchuri Venkatesh</strong> must verify these contracts against the actual repository before implementation:</p>

<h3>Boundary 1: Frontend (<code>course-compass-main</code>) ──► Node/Express (<code>backend</code>)</h3>
<div class="code-box">POST /api/v1/tutor/ask
Headers:
  Content-Type: application/json
  Authorization: Bearer &lt;jwt_token&gt;

Request Body:
{
  "courseId": "cly101abc456",
  "question": "Can you explain how gradient descent updates weights?",
  "activeLessonId": "lesson202xyz",
  "chatId": "session-uuid-789"
}</div>

<h3>Boundary 2: Node/Express (<code>backend</code>) ──► Python/FastAPI (<code>AI/api</code>)</h3>
<div class="code-box">POST /api/tutor/generate
Headers:
  Content-Type: application/json

Request Body:
{
  "notebookId": "cly101abc456",
  "question": "Can you explain how gradient descent updates weights?",
  "persona": "feynman",
  "chatId": "session-uuid-789",
  "voiceId": "en-US-ChristopherNeural"
}</div>

<h3>Standard Response: FastAPI ──► Express ──► Frontend</h3>
<div class="code-box">Status: 200 OK
Response Body:
{
  "chatId": "session-uuid-789",
  "persona": "feynman",
  "answer": "Imagine you are blindfolded on a foggy mountain and need to find the lowest valley...",
  "audioUrl": "http://localhost:8000/api/tutor/audio/tutor_948fbc.mp3",
  "sources": [
    {
      "source": "lesson2_gradient_descent.txt",
      "page": 1,
      "snippet": "Gradient descent computes the negative derivative of the loss function with respect to weights..."
    }
  ]
}</div>

<h2>11. Technologies by Layer</h2>
<table>
  <thead>
    <tr>
      <th>System Layer</th>
      <th>Primary Technologies</th>
      <th>Key Libraries &amp; Tools</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td><strong>Frontend UI</strong></td>
      <td>React 18, TypeScript, Vite</td>
      <td>Tailwind CSS, Lucide React, Axios</td>
    </tr>
    <tr>
      <td><strong>Speech-to-Text (STT)</strong></td>
      <td>Browser Web APIs</td>
      <td>Web Speech API (<code>webkitSpeechRecognition</code>)</td>
    </tr>
    <tr>
      <td><strong>Backend Gateway</strong></td>
      <td>Node.js, Express.js 5</td>
      <td>Axios, JSON Web Tokens (JWT), Dotenv</td>
    </tr>
    <tr>
      <td><strong>Database &amp; ORM</strong></td>
      <td>PostgreSQL 16</td>
      <td>Prisma Client ORM (<code>@prisma/client</code>)</td>
    </tr>
    <tr>
      <td><strong>AI Microservice</strong></td>
      <td>Python 3.10+, FastAPI, Uvicorn</td>
      <td>Pydantic, SQLModel, Asyncio</td>
    </tr>
    <tr>
      <td><strong>RAG &amp; Embeddings</strong></td>
      <td>LangChain, ChromaDB</td>
      <td>Ollama (<code>mistral</code>, <code>nomic-embed-text</code>) / SentenceTransformers</td>
    </tr>
    <tr>
      <td><strong>Text-to-Speech (TTS)</strong></td>
      <td>Python, Edge-TTS</td>
      <td><code>edge-tts</code>, StaticFiles streaming</td>
    </tr>
    <tr>
      <td><strong>Audio &amp; Lip Sync</strong></td>
      <td>Web Audio API</td>
      <td><code>AudioContext</code>, <code>AnalyserNode</code>, <code>requestAnimationFrame</code></td>
    </tr>
    <tr>
      <td><strong>Avatar Presentation</strong></td>
      <td>React, CSS3 Animations</td>
      <td>Multi-state PNG/SVG Visemes, Canvas</td>
    </tr>
    <tr>
      <td><strong>Testing &amp; QA</strong></td>
      <td>Python, JavaScript</td>
      <td>Pytest, Jest, Supertest, Cypress</td>
    </tr>
  </tbody>
</table>

<h2>12. Detailed 14-Day Execution Plan</h2>
<table>
  <thead>
    <tr>
      <th style="width: 8%;">Day</th>
      <th style="width: 32%;">Primary Owners</th>
      <th style="width: 60%;">Milestone Goals &amp; Deliverables</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td><strong>1</strong></td>
      <td><strong>ALL 10 INTERNS</strong></td>
      <td>Onboarding: clone repo, checkout designated branches, verify local database, agree API contracts, confirm approved tutor persona identity &amp; assets.</td>
    </tr>
    <tr>
      <td><strong>2</strong></td>
      <td><strong>Pochuru, Paruchuri, Kagana, Dipmala</strong></td>
      <td>Core Stubs: FastAPI tutor stub, Express route stub, STT spike, TTS spike.</td>
    </tr>
    <tr>
      <td><strong>3</strong></td>
      <td><strong>Pochuru, Dipmala</strong></td>
      <td>Core Intelligence: Persona + grounded RAG working; Edge-TTS audio generator working independently.</td>
    </tr>
    <tr>
      <td><strong>4</strong></td>
      <td><strong>Pochuru, Paruchuri, Kagana</strong></td>
      <td>First Bridge: React ──► Express ──► FastAPI ──► answer verified; STT submits voice transcript.</td>
    </tr>
    <tr>
      <td><strong>5</strong></td>
      <td><strong>Paruchuri, Dipmala, Rokkam</strong></td>
      <td>Backend &amp; Audio: Stable API response + audio URL; course ingestion strategy and demo data seeding.</td>
    </tr>
    <tr>
      <td><strong>6</strong></td>
      <td><strong>Adarsh, Abha</strong></td>
      <td>Avatar &amp; UI Foundation: Avatar component with blinking/speaking states; basic speaking prototype; tutor dock UI layout.</td>
    </tr>
    <tr>
      <td><strong>7</strong></td>
      <td><strong>ALL 10 INTERNS</strong></td>
      <td><strong>★ DAY 7 MILESTONE: VERTICAL SLICE PROTOTYPE ★</strong><br>Working end-to-end demo: Student speaks/types ──► RAG retrieves ──► sources displayed ──► TTS speaks ──► avatar lip-syncs.</td>
    </tr>
    <tr>
      <td><strong>8</strong></td>
      <td><strong>Adarsh, Rekamanda</strong></td>
      <td>Lip-Sync &amp; Interruption: Web Audio analyser dynamically drives mouth visemes; interruption/cancel stops audio immediately.</td>
    </tr>
    <tr>
      <td><strong>9</strong></td>
      <td><strong>Abha, Rekamanda, Bhoomi</strong></td>
      <td>CoursePlayer Integration: Full CoursePlayer tutor UI integration; test lesson and course switching.</td>
    </tr>
    <tr>
      <td><strong>10</strong></td>
      <td><strong>ALL 10 INTERNS</strong></td>
      <td>Full Integration: Loading indicators, thinking dots, error banners, sources formatting, and out-of-scope rejection.</td>
    </tr>
    <tr>
      <td><strong>11</strong></td>
      <td><strong>ALL 10 INTERNS</strong></td>
      <td>Fallbacks &amp; Reliability: Verify microphone denied fallback to text box, audio autoplay policy fallback, and TTS offline handling.</td>
    </tr>
    <tr>
      <td><strong>12</strong></td>
      <td><strong>NARU, ALL INTERNS</strong></td>
      <td>Cross-Browser &amp; Latency: Cross-browser audit (Chrome, Edge, Firefox), rapid query spamming, latency benchmarks, restart recovery.</td>
    </tr>
    <tr>
      <td><strong>13</strong></td>
      <td><strong>Pochuru, Paruchuri, Rokkam, NARU</strong></td>
      <td>Demo Data Validation &amp; Bug Freeze: Verify 3 demo courses; validate strict course isolation; freeze code against new features.</td>
    </tr>
    <tr>
      <td><strong>14</strong></td>
      <td><strong>ALL 10 INTERNS</strong></td>
      <td>Release Candidate &amp; Rehearsal: Review and merge all 10 PRs into <code>main</code>; complete dry-run demo rehearsal; submit documentation.</td>
    </tr>
  </tbody>
</table>

<h2>13. What Interns Must NOT Change</h2>
<div class="callout-box warning">
  <strong>Strict Repository Boundaries:</strong>
  <ul>
    <li><strong>Do NOT directly push to <code>main</code>:</strong> All changes must arrive via reviewed Pull Requests.</li>
    <li><strong>Do NOT rebuild the existing RAG system:</strong> Extend <code>rag_service.py</code> and <code>chroma_store.py</code>.</li>
    <li><strong>Do NOT remove ChromaDB notebook/course isolation:</strong> Every query must filter by <code>{"notebook_id": id}</code>.</li>
    <li><strong>Do NOT modify Prisma schema (<code>schema.prisma</code>):</strong> Modifying schema risks database migrations and breaking existing LMS tables.</li>
    <li><strong>Do NOT rewrite authentication middleware:</strong> Guard routes with existing <code>protect</code> middleware.</li>
    <li><strong>Do NOT modify admin pages:</strong> The admin dashboard (<code>admin/</code>) is out of scope.</li>
    <li><strong>Do NOT directly write to ChromaDB from Node.js:</strong> Use the Python/FastAPI service for ingestion.</li>
    <li><strong>Do NOT use real celebrity face/voice assets without licensing:</strong> Use approved/fictional caricatures.</li>
  </ul>
</div>

<h2>14. Current Known Project Dependencies / Blockers</h2>
<p>Every intern must be aware of these environment factors and follow the designated workarounds:</p>
<ol>
  <li><strong>Ollama Embeddings / Local LLM:</strong> Ollama may not be running in all intern environments.
    <br><em>Mitigation:</em> <code>rag_service.py</code> includes local SentenceTransformers and optional cloud Gemini API fallback.</li>
  <li><strong>PostgreSQL Database Availability:</strong> Express requires PostgreSQL on port 5432.
    <br><em>Mitigation:</em> Portable PostgreSQL is pre-configured; run <code>node scripts/ensure-db.js</code> to boot the database automatically.</li>
  <li><strong>Main LMS and FastAPI Bridge:</strong> Express (port 5000) and FastAPI (port 8000) operate separately.
    <br><em>Mitigation:</em> Paruchuri's gateway controller acts as the internal HTTP bridge.</li>
  <li><strong>Course ──► Notebook Data Mapping:</strong> PostgreSQL and ChromaDB maintain separate storage.
    <br><em>Mitigation:</em> Rokkam's ingestion script explicitly synchronizes <code>notebook_id = course.id</code>.</li>
  <li><strong>Browser STT Fragmentation:</strong> Web Speech API is fully supported in Chrome/Edge but limited in Firefox.
    <br><em>Mitigation:</em> Text input remains permanently available as the primary fallback.</li>
  <li><strong>Avatar / Voice Licensing:</strong> Real celebrity deepfakes carry copyright and personality-right risks.
    <br><em>Mitigation:</em> Use stylized 2D caricatures or public-domain educational personas (Feynman, Lovelace).</li>
</ol>

<h2>15. Definition of Done for the Whole MVP</h2>
<ul>
  <li>[x] Student opens a course in <code>CoursePlayer.tsx</code> and can toggle the AI Tutor dock.</li>
  <li>[x] Student can type a question and receive an immediate answer.</li>
  <li>[x] Student can speak a question via microphone and receive an editable transcript.</li>
  <li>[x] Tutor answers using <strong>only</strong> the selected course content and cites source documents.</li>
  <li>[x] Tutor persona styles the explanation tone without compromising factual grounding.</li>
  <li>[x] Out-of-scope questions return: <em>"Not found in the uploaded documents."</em></li>
  <li>[x] Tutor answer is converted to playable neural audio via Edge-TTS.</li>
  <li>[x] Avatar visually displays idle, listening, thinking, and speaking states.</li>
  <li>[x] Basic audio-reactive mouth movement animates in sync with audio amplitude.</li>
  <li>[x] Failures (e.g. mic denied) fall back cleanly to text without breaking the course player.</li>
  <li>[x] All 10 intern tasks are reviewed, tested, and merged through GitHub PRs.</li>
  <li>[x] Complete documentation explains local setup, testing steps, and known limitations.</li>
</ul>

<h2>16. Final Submission Checklist for Each Intern</h2>
<ul>
  <li>[ ] Assigned GitHub Issue is linked in PR (<code>Closes #___</code>).</li>
  <li>[ ] Code committed to designated feature branch with clear commit messages.</li>
  <li>[ ] Code compiles and builds without errors (<code>npm run build</code> / python lint).</li>
  <li>[ ] Pull Request created against <code>main</code> using the PR Template.</li>
  <li>[ ] PR includes technologies used, files changed, and test evidence attached.</li>
  <li>[ ] PR documents known limitations and edge-case fallbacks.</li>
  <li>[ ] Reviewer comments addressed promptly.</li>
  <li>[ ] Final PR approved and merged by Technical Lead or Coordinator.</li>
</ul>

<h2>17. Coordinator Rule</h2>
<div class="callout-box success">
  <strong>The Golden Progress Metric:</strong><br>
  <strong>Do not measure progress by "I wrote code."</strong> Measure it strictly by:<br>
  <strong>Issue ──► Branch ──► Working Feature ──► Test Evidence ──► Pull Request ──► Code Review ──► Approved Merge.</strong><br><br>
  This structure allows all 10 interns to work simultaneously without overwriting each other's work and gives the team a complete GitHub record of ownership, contribution, and engineering excellence.
</div>

</body>
</html>
"""

with open(html_path, "w", encoding="utf-8") as f:
    f.write(html_content)
print(f"Generated HTML at: {html_path}")

edge_exe = r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe"
if not os.path.exists(edge_exe):
    edge_exe = r"C:\Program Files\Microsoft\Edge\Application\msedge.exe"

abs_html = os.path.abspath(html_path)
abs_pdf = os.path.abspath(pdf_path)

cmd = [
    edge_exe,
    "--headless",
    "--disable-gpu",
    "--no-pdf-header-footer",
    f"--print-to-pdf={abs_pdf}",
    abs_html
]

print("Executing Microsoft Edge PDF compilation...")
res = subprocess.run(cmd, capture_output=True, text=True)
print("Return code:", res.returncode)
if os.path.exists(abs_pdf):
    print(f"SUCCESS: Generated PDF at {abs_pdf} (size: {os.path.getsize(abs_pdf)} bytes)")
else:
    print("ERROR: PDF was not generated. Stderr:", res.stderr)
