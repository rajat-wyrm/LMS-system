export interface DemoLesson {
  id: string;
  title: string;
  content: string;
  order: number;
  videoUrl?: string;
  duration?: number;
}

export interface DemoCourse {
  id: string;
  title: string;
  description: string;
  category: string;
  level: string;
  duration: string;
  price: number;
  rating: number;
  thumbnail: string;
  celebrityTeacher: string;
  instructor: {
    id: string;
    name: string;
  };
  _count: {
    enrollments: number;
    lessons: number;
  };
  lessons: DemoLesson[];
}

export const DEMO_COURSES: DemoCourse[] = [
  {
    id: "course_webdev_react_js",
    title: "JavaScript & React.js Complete Masterclass",
    description: "Master modern ES6+ JavaScript, React components, hooks, state management, and SPAs with King Khan.",
    category: "Web Development",
    level: "All Levels",
    duration: "6.0 Hours",
    price: 0,
    rating: 4.98,
    thumbnail: "https://images.unsplash.com/photo-1633356122544-f134324a6cee?w=800&q=80",
    celebrityTeacher: "Shah Rukh Khan",
    instructor: {
      id: "inst_srk",
      name: "Shah Rukh Khan (SRK)"
    },
    _count: {
      enrollments: 4890,
      lessons: 4
    },
    lessons: [
      {
        id: "lesson_js_1",
        title: "Modern JavaScript (ES6+) Core Fundamentals",
        content: "JavaScript is the universal programming language of the modern web, executing inside the V8 engine and browser runtime. Core modern JavaScript features include ES6 variable scoping with let and const, arrow functions with lexical this binding, closures, array methods like map, filter, and reduce, and asynchronous operations using Promises and async/await. JavaScript operates on an event-driven, single-threaded concurrency model powered by the event loop, call stack, and task callback queue.",
        order: 1,
        videoUrl: "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4",
        duration: 380
      },
      {
        id: "lesson_react_2",
        title: "React Fundamentals, JSX & Virtual DOM",
        content: "React is a declarative, component-based JavaScript library for building fast and modular user interfaces. It uses JSX (JavaScript XML), allowing developers to write HTML-like syntax directly within JavaScript. React manages an in-memory Virtual DOM; when component state or props change, React calculates the minimum difference via reconciliation and diffing, updating only the necessary real DOM nodes to ensure peak rendering performance.",
        order: 2,
        videoUrl: "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ElephantsDream.mp4",
        duration: 420
      },
      {
        id: "lesson_hooks_3",
        title: "React Hooks, State & Context Management",
        content: "React Hooks allow functional components to use state and lifecycle methods without writing classes. The useState hook declares reactive local state variables. The useEffect hook performs side effects such as data fetching, subscriptions, and DOM updates after rendering. Advanced hooks include useMemo for caching expensive computations, useCallback for memoizing function references, and the useContext API for global state sharing across the component hierarchy.",
        order: 3,
        videoUrl: "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerBlazes.mp4",
        duration: 450
      },
      {
        id: "lesson_spa_4",
        title: "Single Page Applications & Client Routing",
        content: "Single Page Applications (SPAs) dynamically rewrite the current web page rather than loading entire new pages from a server, providing seamless mobile-like app transitions. Client-side routing libraries like React Router match the browser URL pathname to modular component views without triggering full page refreshes. Data fetching is managed via RESTful APIs and Axios, with responsive UI updates handled optimistically in component state.",
        order: 4,
        videoUrl: "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerEscapes.mp4",
        duration: 360
      }
    ]
  },
  {
    id: "course_webdev_fullstack_node",
    title: "HTML5, CSS3 & Node.js Backend Engine",
    description: "Build robust full-stack web applications with semantic HTML5, CSS Grid, and high-performance Node.js APIs with Bhaijaan.",
    category: "Full-Stack Web",
    level: "Beginner to Advanced",
    duration: "5.5 Hours",
    price: 0,
    rating: 4.96,
    thumbnail: "https://images.unsplash.com/photo-1627398242454-45a1465c2479?w=800&q=80",
    celebrityTeacher: "Salman Khan",
    instructor: {
      id: "inst_salman",
      name: "Salman Khan (Bhaijaan)"
    },
    _count: {
      enrollments: 5120,
      lessons: 4
    },
    lessons: [
      {
        id: "lesson_html_1",
        title: "Semantic HTML5 Architecture & Accessibility",
        content: "HTML5 is the foundational standard markup language for structuring documents on the World Wide Web. Modern HTML5 replaces generic div tags with semantic elements like header, nav, main, section, article, and footer, enhancing search engine optimization (SEO) and web accessibility (a11y). HTML5 also provides rich input types, form validation, native audio and video media playback, and canvas elements for 2D graphic rendering.",
        order: 1,
        videoUrl: "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerFun.mp4",
        duration: 310
      },
      {
        id: "lesson_css_2",
        title: "Modern CSS3 Styling, Flexbox & Responsive Grid",
        content: "CSS3 (Cascading Style Sheets) styles the presentation, layout, and visual formatting of web documents. Modern CSS layout relies on Flexbox for flexible one-dimensional alignment along rows and columns, and CSS Grid for complex two-dimensional grid layouts. CSS3 introduces custom properties (CSS variables), media queries for responsive mobile-first design, fluid typography, transitions, keyframe animations, and GPU-accelerated transforms.",
        order: 2,
        videoUrl: "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerJoyBlazes.mp4",
        duration: 390
      },
      {
        id: "lesson_node_3",
        title: "Node.js Event-Driven Architecture & Runtime",
        content: "Node.js is an open-source, cross-platform JavaScript runtime environment built on Google Chrome's V8 engine that executes JavaScript code outside a web browser. Node.js utilizes an asynchronous, non-blocking, event-driven I/O model coordinated by libuv, making it lightweight, highly scalable, and capable of handling thousands of concurrent connections efficiently on a single thread.",
        order: 3,
        videoUrl: "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerMeltdowns.mp4",
        duration: 440
      },
      {
        id: "lesson_express_4",
        title: "Express.js REST APIs & Full-Stack Integration",
        content: "Express.js is a fast, unopinionated, minimalist web framework for Node.js. It organizes backend web applications through middleware pipelines and robust routing systems. Express handles incoming HTTP requests (GET, POST, PUT, DELETE), parses JSON payloads with body parsers, provides authentication and authorization middleware, connects to databases like PostgreSQL via Prisma ORM, and serves scalable RESTful API endpoints.",
        order: 4,
        videoUrl: "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/WeAreGoingOnBullrun.mp4",
        duration: 410
      }
    ]
  },
  {
    id: "course_dsa_linked_lists",
    title: "Data Structures & Algorithms: Memory & Linked Lists",
    description: "Master continuous memory vs pointer references, O(1) dynamic insertions, and traversal with Professor Feynman.",
    category: "Computer Science",
    level: "Intermediate",
    duration: "4.5 Hours",
    price: 0,
    rating: 4.97,
    thumbnail: "https://images.unsplash.com/photo-1516116211227-bbc13c7463f3?w=800&q=80",
    celebrityTeacher: "Richard Feynman",
    instructor: {
      id: "inst_feynman",
      name: "Richard Feynman"
    },
    _count: {
      enrollments: 6240,
      lessons: 3
    },
    lessons: [
      {
        id: "lesson_dsa_1",
        title: "Arrays vs Linked Lists: Continuous Memory & The Cost of Shifting",
        content: "Arrays store elements in one continuous block of memory back-to-back. To insert or delete at the front of an array of n items, every element must physically shift, costing O(n) worst-case time. In contrast, a Linked List stores elements independently wherever free space exists in RAM, chaining items through references without shifting.",
        order: 1,
        videoUrl: "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/TearsOfSteel.mp4",
        duration: 480
      },
      {
        id: "lesson_dsa_2",
        title: "Node Architecture: Data Fields & Pointer Referencing",
        content: "A Linked List node contains two foundational fields: the payload data value and a pointer (or memory reference) directing to the subsequent node in the heap. Each clue in the chain guides the runtime to the next clue until reaching a null pointer signifying the terminus.",
        order: 2,
        videoUrl: "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/Sintel.mp4",
        duration: 520
      },
      {
        id: "lesson_dsa_3",
        title: "Dynamic Pointer Re-linking without Element Relocation",
        content: "Inserting a node between two existing linked list items only requires updating two pointer references: pointing the predecessor to the new node, and the new node to the successor. This operation executes in O(1) constant time without relocating any existing data blocks in memory.",
        order: 3,
        videoUrl: "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/SubaruOutbackSeeTheWorld.mp4",
        duration: 450
      }
    ]
  },
  {
    id: "course_ai_rag_systems",
    title: "Retrieval-Augmented Generation & AI Architecture",
    description: "Connect Large Language Models to external vector knowledge, mitigate hallucinations, and design enterprise RAG pipelines with Ada Lovelace.",
    category: "Artificial Intelligence",
    level: "Advanced",
    duration: "5.0 Hours",
    price: 0,
    rating: 4.99,
    thumbnail: "https://images.unsplash.com/photo-1677442136019-21780efad99a?w=800&q=80",
    celebrityTeacher: "Ada Lovelace",
    instructor: {
      id: "inst_lovelace",
      name: "Ada Lovelace"
    },
    _count: {
      enrollments: 7180,
      lessons: 3
    },
    lessons: [
      {
        id: "lesson_rag_1",
        title: "RAG Foundations: Connecting LLMs to External Knowledge",
        content: "Retrieval-Augmented Generation (RAG) augments large language models by querying an external vector knowledge base before generation. Instead of hallucinating over frozen training weights past the knowledge cutoff, the retriever extracts grounded chunks and injects them into the prompt context window.",
        order: 1,
        videoUrl: "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/WeAreGoingOnBullrun.mp4",
        duration: 510
      },
      {
        id: "lesson_rag_2",
        title: "Hallucination Mitigation, Embeddings & Vector Search",
        content: "Fluent language does not guarantee factual veracity. Text embeddings convert documents into dense high-dimensional semantic vectors. Cosine similarity and k-nearest neighbors in vector stores like ChromaDB isolate the most mathematically relevant contextual evidence to ground LLM completions.",
        order: 2,
        videoUrl: "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerBlazes.mp4",
        duration: 490
      },
      {
        id: "lesson_rag_3",
        title: "Chunking Strategies & Strict Grounding Context Windows",
        content: "Effective RAG requires splitting documents into cohesive semantic chunks with slight overlapping boundaries to preserve narrative coherence. Strict system prompt constraints enforce that the LLM only replies using provided evidence, preventing out-of-scope hallucinations.",
        order: 3,
        videoUrl: "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4",
        duration: 460
      }
    ]
  }
];
