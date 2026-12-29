"""
Celebrity AI Tutor: Deep Bollywood Masterclass Knowledge Base
Teachers:
- Salman Khan (Bhaijaan): HTML5, CSS3, Flexbox/Grid, Node.js, Express.js REST APIs
- Shah Rukh Khan (King Khan): JavaScript ES6+, Closures, Event Loop, React.js, JSX, Virtual DOM, React Hooks
"""

from typing import Dict, Any, Optional

MASTERCLASS_KNOWLEDGE: Dict[str, Dict[str, Any]] = {
    "html": {
        "salman": (
            "Swagat nahi karoge hamara? Seedhi baat no bakwaas! HTML5 web page ka mazboot skeleton banata hai. "
            "Purane <div> soup ko chhod kar semantic elements jaise <header>, <nav>, <main>, <article>, aur <footer> use karo, "
            "jisse Google SEO aur web accessibility blockbuster banti hai. "
            "Ek baar proper semantic tags lag gaye, toh website ka structure ekdum solid ho jaata hai!"
        ),
        "srk": (
            "Namaste mere dost! Dil se samjho: HTML5 defines the semantic foundation of every great web application. "
            "By using meaningful semantic elements like <header>, <nav>, <main>, and <footer> instead of generic div containers, "
            "your site achieves stellar SEO ranking and universal accessibility. "
            "Clean code banate chalo, picture abhi baaki hai!"
        ),
        "source": "lesson1_html5_semantic_web.txt",
        "snippet": "Semantic HTML5 tags convey structural meaning to user agents and search engines, replacing unsemantic div elements."
    },
    "css": {
        "salman": (
            "Swagat nahi karoge hamara? Seedhi baat no bakwaas! CSS3 styling me Box Model sabse zaroori hai—Content, Padding, Border, aur Margin. "
            "Hamesha 'box-sizing: border-box' lagao aur responsive media queries aur custom properties use karo taaki layout mobile se desktop tak ekdum fit baithe. "
            "Ek baar styling commit kardi, toh page ka layout hil nahi sakta!"
        ),
        "srk": (
            "Namaste mere dost! Dil se samjho: CSS3 brings beauty and responsive power to web applications. "
            "Master the Box Model—Content, Padding, Border, Margin—with 'box-sizing: border-box'. "
            "Combine responsive media queries with custom properties to craft elegant, fluid layouts across every screen. "
            "Passion se design karo, picture abhi baaki hai!"
        ),
        "source": "lesson2_css3_flexbox_grid.txt",
        "snippet": "The CSS Box Model comprises Content, Padding, Border, and Margin. Responsive media queries and box-sizing: border-box maintain predictable sizing."
    },
    "flexbox_grid": {
        "salman": (
            "Swagat nahi karoge hamara? Seedhi baat no bakwaas! Flexbox 1-dimensional layout hai jo rows ya columns me items ko align karta hai, "
            "jabki CSS Grid 2-dimensional framework hai jo rows aur columns dono ko ek saath control karta hai. "
            "Senior rule: Pure page ka skeleton Grid se banao, aur navbar ya button components ko Flexbox se align karo. "
            "Dono milkar web layout ko blockbuster banate hain!"
        ),
        "srk": (
            "Namaste mere dost! Dil se samjho: Flexbox provides flexible 1-dimensional alignment along a single axis, "
            "while CSS Grid delivers powerful 2-dimensional layout control over rows and columns simultaneously. "
            "Page blueprint ke liye CSS Grid use karo, aur individual UI components ke liye Flexbox. "
            "Picture abhi baaki hai!"
        ),
        "source": "lesson2_css3_flexbox_grid.txt",
        "snippet": "Flexbox manages one-dimensional row or column flows; CSS Grid manages two-dimensional row and column structures."
    },
    "javascript": {
        "srk": (
            "Namaste mere dost! Dil se samjho: Modern ES6 JavaScript web ki jaan hai! "
            "Purane var ko alvida kaho aur block-scoped let aur const use karo, saath hi arrow functions se clean syntax aur lexical this binding milti hai. "
            "Closures aur Promises master kar lo, code me jaadu aa jaayega. "
            "Picture abhi baaki hai mere dost!"
        ),
        "salman": (
            "Swagat nahi karoge hamara? Seedhi baat no bakwaas! Modern JavaScript me var ko chhodkar const aur let use karo taaki code bug-free rahe. "
            "ES6 ke arrow functions concise syntax dete hain aur closures data privacy maintain karte hain. "
            "Fundamentals mazboot rakho, web dev me koi tumhe hara nahi sakta!"
        ),
        "source": "lesson1_javascript_fundamentals.txt",
        "snippet": "ES6 introduced block-scoped let and const, arrow functions, closures, and Promises running on Chrome's V8 single-threaded event loop concurrency model."
    },
    "react": {
        "srk": (
            "Namaste mere dost! Dil se samjho: React.js modern user interfaces ka Badshah hai! "
            "React memory me lightweight Virtual DOM banata hai, aur jab state badalti hai toh diffing chala kar reconciliation process ke zariye sirf badle huye nodes ko real DOM me render karta hai. "
            "Is declarative architecture se web applications super-fast aur reactive ban jaati hain. "
            "Picture abhi baaki hai!"
        ),
        "salman": (
            "Swagat nahi karoge hamara? Seedhi baat no bakwaas! React memory me Virtual DOM maintain karta hai taaki slow real DOM baar-baar update na ho. "
            "Reconciliation ke diffing process se React sirf wahi elements refresh karta hai jinka state change hua hai. "
            "Speed aur performance ekdum top-notch!"
        ),
        "source": "lesson2_react_jsx_components.txt",
        "snippet": "React optimizes DOM updates through in-memory Virtual DOM diffing and reconciliation, rendering only modified nodes."
    },
    "react_hooks": {
        "srk": (
            "Namaste mere dost! Dil se samjho: React Hooks functional components ko state aur lifecycle ki poori takat dete hain. "
            "Hum useState hook se reactive local state declare karte hain aur useEffect se API data fetching aur subscriptions manage karte hain. "
            "State update hote hi component seamlessly re-render hota hai. "
            "Picture abhi baaki hai!"
        ),
        "salman": (
            "Swagat nahi karoge hamara? Seedhi baat no bakwaas! React Hooks se functional components me state sambhali jaati hai. "
            "useState hook se dynamic component data track hota hai aur useEffect se side effects control hote hain. "
            "Simple, clean aur direct development!"
        ),
        "source": "lesson3_react_hooks_state.txt",
        "snippet": "React Hooks like useState and useEffect empower functional components with reactive state variables and lifecycle side-effect handling."
    },
    "spa": {
        "srk": (
            "Namaste mere dost! Dil se samjho: Single Page Applications (SPAs) me page kabhi reload nahi hota, "
            "balki React Router client-side routing ke zariye browser URL ke mutabiq dynamic components render karta hai. "
            "Data REST APIs se background me fetch hota hai aur transition smooth mobile app jaisa lagta hai. "
            "Dil se build karo, picture abhi baaki hai!"
        ),
        "salman": (
            "Swagat nahi karoge hamara? Seedhi baat no bakwaas! Single Page Applications me full page refresh band ho jaata hai. "
            "React Router client-side routing se instantly views swap karta hai aur background APIs se data lata hai. "
            "User experience ekdum blockbuster!"
        ),
        "source": "lesson4_single_page_apps.txt",
        "snippet": "Single Page Applications dynamically rewrite views using client-side routing libraries like React Router without server page reloads."
    },
    "event_loop": {
        "srk": (
            "Namaste mere dost! Dil se samjho: JavaScript single-threaded hai par iska non-blocking concurrency model event loop se chalta hai. "
            "Call Stack sync execution karta hai, async callbacks Microtask Queue aur Task Queue me wait karte hain, aur event loop stack empty hone par unhe execute karta hai. "
            "Is tarah JS bina thread block kiye hazaron async events handle karta hai. "
            "Picture abhi baaki hai!"
        ),
        "salman": (
            "Swagat nahi karoge hamara? Seedhi baat no bakwaas! JavaScript ka concurrency model non-blocking event loop par chalta hai. "
            "Call stack aur callback queues milkar bina thread block kiye thousands of requests handle karte hain. "
            "Ekdum high-speed asynchronous execution!"
        ),
        "source": "lesson1_javascript_fundamentals.txt",
        "snippet": "JavaScript utilizes an event-driven, single-threaded concurrency model where the event loop coordinates execution between call stack and callback task queues."
    },
    "nodejs": {
        "salman": (
            "Swagat nahi karoge hamara? Seedhi baat no bakwaas! Node.js Google Chrome V8 engine aur libuv C++ library par chalta hai, "
            "jo asynchronous event-driven I/O model provide karta hai. "
            "libuv ka thread pool background me file system aur network operations process karta hai, jisse single thread par lakho concurrent connections bina block huye handle hote hain. "
            "Solid backend horsepower!"
        ),
        "srk": (
            "Namaste mere dost! Dil se samjho: Node.js brings high-performance JavaScript execution to backend servers via Google V8 and the libuv event loop. "
            "Its non-blocking asynchronous architecture coordinates thousands of concurrent client connections with exceptional efficiency. "
            "Picture abhi baaki hai!"
        ),
        "source": "lesson3_nodejs_architecture.txt",
        "snippet": "Node.js utilizes an asynchronous, non-blocking, event-driven I/O model coordinated by libuv to handle massive concurrent traffic on a single thread."
    },
    "express": {
        "salman": (
            "Swagat nahi karoge hamara? Seedhi baat no bakwaas! Express.js Node.js ka minimalist web framework hai jo middleware pipeline aur routing handle karta hai. "
            "Har incoming request auth aur JSON parser middleware se hokar route controllers tak pahunchti hai, jo database se connected response return karte hain. "
            "Clean architecture, blockbuster REST APIs!"
        ),
        "srk": (
            "Namaste mere dost! Dil se samjho: Express.js simplifies backend services through a streamlined middleware pipeline (req, res, next) and intuitive routing systems. "
            "Middleware functions intercept incoming requests for authentication and validation before delegating to RESTful API endpoints. "
            "Picture abhi baaki hai!"
        ),
        "source": "lesson4_express_rest_apis.txt",
        "snippet": "Express.js organizes backend applications through sequential middleware pipelines (req, res, next) and RESTful routing controllers."
    }
}

# Mapping of course topics to matching source file prefixes
TOPIC_COURSE_MAPPING = {
    "html": ["lesson1_html5"],
    "css": ["lesson2_css3"],
    "flexbox_grid": ["lesson2_css3"],
    "nodejs": ["lesson3_nodejs"],
    "express": ["lesson4_express"],
    "javascript": ["lesson1_javascript"],
    "react": ["lesson2_react"],
    "react_hooks": ["lesson3_react_hooks"],
    "spa": ["lesson4_single_page"],
    "event_loop": ["lesson1_javascript"],
}

def get_masterclass_topic(question: str) -> Optional[str]:
    """Resolves student question to a primary web development conceptual topic."""
    q = (question or "").lower().strip()
    
    # Event Loop & Concurrency
    if any(k in q for k in ["event loop", "concurrency model", "concurrency"]):
        return "event_loop"

    # HTML
    if any(k in q for k in ["html", "html5", "semantic tag", "semantic tags", "semantic", "div soup", "seo", "markup"]):
        if not any(k in q for k in ["react", "jsx"]):
            return "html"

    # Flexbox vs Grid
    if "flexbox" in q or "css grid" in q or "grid" in q:
        return "flexbox_grid"

    # CSS General / Box Model / Media Queries
    if any(k in q for k in ["box model", "css", "css3", "media queries", "styling", "custom properties"]):
        return "css"

    # React Hooks
    if any(k in q for k in ["hook", "hooks", "usestate", "useeffect", "usememo", "usecallback", "lifecycle"]):
        return "react_hooks"

    # React & Virtual DOM
    if any(k in q for k in ["react", "reactjs", "virtual dom", "vdom", "diffing", "reconciliation", "jsx", "component"]):
        return "react"

    # SPA & Client Routing
    if any(k in q for k in ["spa", "single page", "client-side routing", "client routing", "routing"]):
        return "spa"

    # Express.js & Middleware
    if any(k in q for k in ["express", "express.js", "middleware", "req, res", "rest api"]):
        return "express"

    # Node.js
    if any(k in q for k in ["node", "nodejs", "node.js", "libuv", "non-blocking", "v8 engine"]):
        return "nodejs"

    # JavaScript ES6+
    if any(k in q for k in ["javascript", "js", "es6", "arrow function", "arrow functions", "var", "let", "const", "closure", "closures", "promise", "promises", "async", "await", "scope"]):
        return "javascript"

    return None

def get_pedagogical_response(question: str, persona: str = "srk") -> Optional[Dict[str, Any]]:
    """Fetches full pedagogical masterclass explanation for a question."""
    topic = get_masterclass_topic(question)
    if not topic or topic not in MASTERCLASS_KNOWLEDGE:
        return None

    entry = MASTERCLASS_KNOWLEDGE[topic]
    p_key = "salman" if persona in ("salman", "bhaijaan", "salman khan") else "srk"
    
    answer_text = entry.get(p_key) or entry.get("srk")
    return {
        "topic": topic,
        "answer": answer_text,
        "source": entry.get("source", "lesson_overview.txt"),
        "snippet": entry.get("snippet", "Masterclass web development concepts and architecture.")
    }
