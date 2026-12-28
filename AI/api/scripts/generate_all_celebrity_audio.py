import asyncio
import os
import edge_tts

AUDIO_DIR = os.path.abspath(r"C:\Users\ASUS\Downloads\LMS-system-main\LMS-system-main\course-compass-main\public\audio\celebrity")
os.makedirs(AUDIO_DIR, exist_ok=True)

CLIPS = [
    # ==================== SALMAN KHAN (BHAIJAAN) ====================
    # Voice: ur-IN-SalmanNeural (Deep, commanding, authentic Bhaijaan baritone)
    {
        "filename": "salman_welcome.mp3",
        "voice": "ur-IN-SalmanNeural",
        "pitch": "-4Hz",
        "rate": "+0%",
        "volume": "+85%",
        "text": "Swagat nahi karoge hamara? Seedhi baat no bakwaas! Bhaijaan yahan hai aapko HTML5, CSS3 aur Node.js sikhane ke liye. Koi bhi sawaal pucho, ek baar jo maine commitment kar di, toh web development master ho ke rahegi!"
    },
    {
        "filename": "salman_html5.mp3",
        "voice": "ur-IN-SalmanNeural",
        "pitch": "-4Hz",
        "rate": "+0%",
        "volume": "+85%",
        "text": "Swagat nahi karoge hamara? Seedhi baat no bakwaas! HTML5 web page ka mazboot skeleton banata hai. Purane div soup ko chhod kar semantic elements jaise header, nav, main, article, aur footer use karo, jisse Google SEO aur web accessibility blockbuster banti hai. Ek baar proper semantic tags lag gaye, toh website ka structure ekdum solid ho jaata hai!"
    },
    {
        "filename": "salman_flexbox_grid.mp3",
        "voice": "ur-IN-SalmanNeural",
        "pitch": "-4Hz",
        "rate": "+0%",
        "volume": "+85%",
        "text": "Swagat nahi karoge hamara? Seedhi baat no bakwaas! Flexbox 1-dimensional layout hai jo rows ya columns me items ko align karta hai, jabki CSS Grid 2-dimensional framework hai jo rows aur columns dono ko ek saath control karta hai. Senior rule: Pure page ka skeleton Grid se banao, aur navbar ya button components ko Flexbox se align karo. Dono milkar web layout ko blockbuster banate hain!"
    },
    {
        "filename": "salman_nodejs_eventloop.mp3",
        "voice": "ur-IN-SalmanNeural",
        "pitch": "-4Hz",
        "rate": "+0%",
        "volume": "+85%",
        "text": "Swagat nahi karoge hamara? Seedhi baat no bakwaas! Node.js Google Chrome V8 engine aur libuv C++ library par chalta hai, jo asynchronous event-driven I/O model provide karta hai. libuv ka thread pool background me file system aur network operations process karta hai, jisse single thread par lakho concurrent connections bina block huye handle hote hain. Solid backend horsepower!"
    },
    {
        "filename": "salman_express_middleware.mp3",
        "voice": "ur-IN-SalmanNeural",
        "pitch": "-4Hz",
        "rate": "+0%",
        "volume": "+85%",
        "text": "Swagat nahi karoge hamara? Seedhi baat no bakwaas! Express.js Node.js ka minimalist web framework hai jo middleware pipeline aur routing handle karta hai. Har incoming request auth aur JSON parser middleware se hokar route controllers tak pahunchti hai, jo database se connected response return karte hain. Clean architecture, blockbuster REST APIs!"
    },
    {
        "filename": "salman_js_fundamentals.mp3",
        "voice": "ur-IN-SalmanNeural",
        "pitch": "-4Hz",
        "rate": "+0%",
        "volume": "+85%",
        "text": "Swagat nahi karoge hamara? Seedhi baat no bakwaas! Modern JavaScript me var ko bhool jao, let aur const use karo. Arrow functions aur async await se code ekdum clean aur blockbuster banta hai. Daily code likho, web development me hero ban jaoge!"
    },
    {
        "filename": "salman_react_vdom.mp3",
        "voice": "ur-IN-SalmanNeural",
        "pitch": "-4Hz",
        "rate": "+0%",
        "volume": "+85%",
        "text": "Swagat nahi karoge hamara? Seedhi baat no bakwaas! React ka Virtual DOM real DOM ka lightweight blueprint hai. Jab bhi state change hoti hai, React diffing algorithm chala kar sirf wahi nodes update karta hai jo badle hain. Fast aur powerful UI!"
    },
    {
        "filename": "salman_react_hooks.mp3",
        "voice": "ur-IN-SalmanNeural",
        "pitch": "-4Hz",
        "rate": "+0%",
        "volume": "+85%",
        "text": "Swagat nahi karoge hamara? Seedhi baat no bakwaas! React Hooks functional components me state sambhalne ke liye hote hain. useState se reactive data banta hai aur useEffect se side effects manage hote hain. Simple aur high performance!"
    },
    {
        "filename": "salman_spa_routing.mp3",
        "voice": "ur-IN-SalmanNeural",
        "pitch": "-4Hz",
        "rate": "+0%",
        "volume": "+85%",
        "text": "Swagat nahi karoge hamara? Seedhi baat no bakwaas! Single Page Application me page bina refresh huye dynamically update hota hai. React Router se user clicks par seamless screen switch hoti hai, bilkul mobile app jaisa smooth!"
    },

    # ==================== SHAH RUKH KHAN (KING KHAN) ====================
    # Voice: hi-IN-MadhurNeural (Warm, poetic, passionate King Khan cadence)
    {
        "filename": "srk_welcome.mp3",
        "voice": "hi-IN-MadhurNeural",
        "pitch": "+2Hz",
        "rate": "+0%",
        "volume": "+85%",
        "text": "Namaste mere dost! Main hoon aapka Celebrity AI Tutor Shah Rukh Khan. JavaScript aur React.js ke masterclass me aapka dil se swagat hai. Pucho apna koi bhi sawaal, mil kar seekhenge. Picture abhi baaki hai mere dost!"
    },
    {
        "filename": "srk_js_fundamentals.mp3",
        "voice": "hi-IN-MadhurNeural",
        "pitch": "+2Hz",
        "rate": "+0%",
        "volume": "+85%",
        "text": "Namaste mere dost! Dil se samjho: Modern ES6 JavaScript web ki jaan hai! Purane var ko alvida kaho aur block-scoped let aur const use karo, saath hi arrow functions se clean syntax aur lexical this binding milti hai. Closures aur Promises master kar lo, code me jaadu aa jaayega. Picture abhi baaki hai mere dost!"
    },
    {
        "filename": "srk_react_vdom.mp3",
        "voice": "hi-IN-MadhurNeural",
        "pitch": "+2Hz",
        "rate": "+0%",
        "volume": "+85%",
        "text": "Namaste mere dost! Dil se samjho: React.js modern user interfaces ka Badshah hai! React memory me lightweight Virtual DOM banata hai, aur jab state badalti hai toh diffing chala kar reconciliation process ke zariye sirf badle huye nodes ko real DOM me render karta hai. Is declarative architecture se web applications super-fast aur reactive ban jaati hain. Picture abhi baaki hai!"
    },
    {
        "filename": "srk_react_hooks.mp3",
        "voice": "hi-IN-MadhurNeural",
        "pitch": "+2Hz",
        "rate": "+0%",
        "volume": "+85%",
        "text": "Namaste mere dost! Dil se samjho: React Hooks functional components ko state aur lifecycle ki poori takat dete hain. Hum useState hook se reactive local state declare karte hain aur useEffect se API data fetching aur subscriptions manage karte hain. State update hote hi component seamlessly re-render hota hai. Picture abhi baaki hai!"
    },
    {
        "filename": "srk_spa_routing.mp3",
        "voice": "hi-IN-MadhurNeural",
        "pitch": "+2Hz",
        "rate": "+0%",
        "volume": "+85%",
        "text": "Namaste mere dost! Dil se samjho: Single Page Applications me page reload ki zaroorat nahi padti. React Router ke saath URL badalta hai aur components dynamically mount hote hain, user ko milti hai ekdum cinematic aur smooth navigation. Picture abhi baaki hai!"
    },
    {
        "filename": "srk_html5.mp3",
        "voice": "hi-IN-MadhurNeural",
        "pitch": "+2Hz",
        "rate": "+0%",
        "volume": "+85%",
        "text": "Namaste mere dost! Dil se samjho: HTML5 defines the semantic foundation of every great web application. By using meaningful elements like header, nav, main, and footer instead of generic div containers, your site achieves stellar SEO ranking and accessibility. Clean code banate chalo, picture abhi baaki hai!"
    },
    {
        "filename": "srk_flexbox_grid.mp3",
        "voice": "hi-IN-MadhurNeural",
        "pitch": "+2Hz",
        "rate": "+0%",
        "volume": "+85%",
        "text": "Namaste mere dost! Dil se samjho: Flexbox provides flexible 1-dimensional alignment along a single axis, while CSS Grid delivers powerful 2-dimensional layout control over rows and columns simultaneously. Page blueprint ke liye CSS Grid use karo, aur UI components ke liye Flexbox. Picture abhi baaki hai!"
    },
    {
        "filename": "srk_nodejs.mp3",
        "voice": "hi-IN-MadhurNeural",
        "pitch": "+2Hz",
        "rate": "+0%",
        "volume": "+85%",
        "text": "Namaste mere dost! Dil se samjho: Node.js brings high-performance JavaScript execution to backend servers via Google V8 and the libuv event loop. Its non-blocking asynchronous architecture coordinates thousands of concurrent connections with pure elegance. Picture abhi baaki hai!"
    },
    {
        "filename": "srk_express.mp3",
        "voice": "hi-IN-MadhurNeural",
        "pitch": "+2Hz",
        "rate": "+0%",
        "volume": "+85%",
        "text": "Namaste mere dost! Dil se samjho: Express.js simplifies backend services through a streamlined middleware pipeline and intuitive RESTful routing systems. Middleware functions intercept incoming requests for authentication and validation before delegating to controllers. Picture abhi baaki hai!"
    }
]

async def generate():
    for item in CLIPS:
        dest = os.path.join(AUDIO_DIR, item["filename"])
        comm = edge_tts.Communicate(
            item["text"],
            item["voice"],
            pitch=item["pitch"],
            rate=item["rate"],
            volume=item["volume"]
        )
        await comm.save(dest)
        print(f"Generated {item['filename']} -> {os.path.getsize(dest)} bytes")

if __name__ == "__main__":
    asyncio.run(generate())
