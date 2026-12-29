/**
 * Course Ingestion & RAG Mapping Script
 * Subjects: HTML5, CSS3, JavaScript, React.js, Node.js
 * Celebrity Teachers: Shah Rukh Khan & Salman Khan
 */

const fs = require('fs');
const path = require('path');

const DEMO_COURSES = [
  {
    id: "course_webdev_react_js",
    title: "JavaScript & React.js Complete Masterclass",
    description: "Master modern ES6+ JavaScript, React components, hooks, state management, and SPAs with King Khan.",
    category: "Web Development",
    level: "All Levels",
    celebrityTeacher: "Shah Rukh Khan",
    lessons: [
      {
        order: 1,
        title: "Modern JavaScript (ES6+) Core Fundamentals",
        filename: "lesson1_javascript_fundamentals.txt",
        content: `JavaScript is the universal programming language of the modern web, executing inside the V8 engine and browser runtime. Core modern JavaScript features include ES6 variable scoping with let and const, arrow functions with lexical this binding, closures, array methods like map, filter, and reduce, and asynchronous operations using Promises and async/await. JavaScript operates on an event-driven, single-threaded concurrency model powered by the event loop, call stack, and task callback queue.`
      },
      {
        order: 2,
        title: "React Fundamentals, JSX & Virtual DOM",
        filename: "lesson2_react_jsx_components.txt",
        content: `React is a declarative, component-based JavaScript library for building fast and modular user interfaces. It uses JSX (JavaScript XML), allowing developers to write HTML-like syntax directly within JavaScript. React manages an in-memory Virtual DOM; when component state or props change, React calculates the minimum difference via reconciliation and diffing, updating only the necessary real DOM nodes to ensure peak rendering performance.`
      },
      {
        order: 3,
        title: "React Hooks, State & Context Management",
        filename: "lesson3_react_hooks_state.txt",
        content: `React Hooks allow functional components to use state and lifecycle methods without writing classes. The useState hook declares reactive local state variables. The useEffect hook performs side effects such as data fetching, subscriptions, and DOM updates after rendering. Advanced hooks include useMemo for caching expensive computations, useCallback for memoizing function references, and the useContext API for global state sharing across the component hierarchy.`
      },
      {
        order: 4,
        title: "Single Page Applications & Client Routing",
        filename: "lesson4_single_page_apps.txt",
        content: `Single Page Applications (SPAs) dynamically rewrite the current web page rather than loading entire new pages from a server, providing seamless mobile-like app transitions. Client-side routing libraries like React Router match the browser URL pathname to modular component views without triggering full page refreshes. Data fetching is managed via RESTful APIs and Axios, with responsive UI updates handled optimistically in component state.`
      }
    ]
  },
  {
    id: "course_webdev_fullstack_node",
    title: "HTML5, CSS3 & Node.js Backend Engine",
    description: "Build bulletproof full-stack web applications with semantic HTML5, CSS Grid, and high-performance Node.js APIs with Bhaijaan.",
    category: "Full-Stack Web",
    level: "Beginner to Advanced",
    celebrityTeacher: "Salman Khan",
    lessons: [
      {
        order: 1,
        title: "Semantic HTML5 Architecture & Accessibility",
        filename: "lesson1_html5_semantic_web.txt",
        content: `HTML5 is the foundational standard markup language for structuring documents on the World Wide Web. Modern HTML5 replaces generic div tags with semantic elements like header, nav, main, section, article, and footer, enhancing search engine optimization (SEO) and web accessibility (a11y). HTML5 also provides rich input types, form validation, native audio and video media playback, and canvas elements for 2D graphic rendering.`
      },
      {
        order: 2,
        title: "Modern CSS3 Styling, Flexbox & Responsive Grid",
        filename: "lesson2_css3_flexbox_grid.txt",
        content: `CSS3 (Cascading Style Sheets) styles the presentation, layout, and visual formatting of web documents. Modern CSS layout relies on Flexbox for flexible one-dimensional alignment along rows and columns, and CSS Grid for complex two-dimensional grid layouts. CSS3 introduces custom properties (CSS variables), media queries for responsive mobile-first design, fluid typography, transitions, keyframe animations, and GPU-accelerated transforms.`
      },
      {
        order: 3,
        title: "Node.js Event-Driven Architecture & Runtime",
        filename: "lesson3_nodejs_architecture.txt",
        content: `Node.js is an open-source, cross-platform JavaScript runtime environment built on Google Chrome's V8 engine that executes JavaScript code outside a web browser. Node.js utilizes an asynchronous, non-blocking, event-driven I/O model coordinated by libuv, making it lightweight, highly scalable, and capable of handling thousands of concurrent connections efficiently on a single thread.`
      },
      {
        order: 4,
        title: "Express.js REST APIs & Full-Stack Integration",
        filename: "lesson4_express_rest_apis.txt",
        content: `Express.js is a fast, unopinionated, minimalist web framework for Node.js. It organizes backend web applications through middleware pipelines and robust routing systems. Express handles incoming HTTP requests (GET, POST, PUT, DELETE), parses JSON payloads with body parsers, provides authentication and authorization middleware, connects to databases like PostgreSQL via Prisma ORM, and serves scalable RESTful API endpoints.`
      }
    ]
  }
];

const BASE_DATA_DIR = path.resolve(__dirname, '..', 'AI', 'api', 'data', 'courses');

async function ingestCourseDocuments() {
  console.log('--- Ingesting Web Development Courses for Celebrity Tutors ---');
  fs.mkdirSync(BASE_DATA_DIR, { recursive: true });

  for (const course of DEMO_COURSES) {
    const courseFolder = path.join(BASE_DATA_DIR, course.id);
    fs.mkdirSync(courseFolder, { recursive: true });

    console.log(`\nIngesting: [${course.id}] - ${course.title} (Celebrity: ${course.celebrityTeacher})`);

    for (const lesson of course.lessons) {
      const filePath = path.join(courseFolder, lesson.filename);
      fs.writeFileSync(filePath, lesson.content.trim(), 'utf-8');
      console.log(`  ✓ Written: ${lesson.filename} (${lesson.content.length} chars)`);
    }
  }

  console.log('\nAll HTML, CSS, JavaScript, React, and Node.js lessons ingested successfully.');
}

if (require.main === module) {
  ingestCourseDocuments().catch(console.error);
}

module.exports = {
  DEMO_COURSES,
  ingestCourseDocuments,
};
