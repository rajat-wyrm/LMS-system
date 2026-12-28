import asyncio
import os
import edge_tts

AUDIO_DIR = os.path.abspath(
    os.path.join(os.path.dirname(__file__), "..", "..", "..", "course-compass-main", "public", "audio", "celebrity")
)
os.makedirs(AUDIO_DIR, exist_ok=True)

CLIPS = [
    {
        "filename": "salman_welcome.mp3",
        "voice": "hi-IN-MadhurNeural",
        "pitch": "-8Hz",
        "rate": "-5%",
        "text": "Swagat nahi karoge hamara? Seedhi baat no bakwaas! Bhaijaan yahan hai aapko HTML5, CSS3 aur Node.js sikhane ke liye. Koi bhi sawaal pucho, ek baar jo maine commitment kar di, toh web development master ho ke rahegi!"
    },
    {
        "filename": "salman_html5.mp3",
        "voice": "hi-IN-MadhurNeural",
        "pitch": "-8Hz",
        "rate": "-5%",
        "text": "Swagat nahi karoge hamara? Seedhi baat no bakwaas! HTML5 web page ka mazboot skeleton banata hai. Purane div soup ko chhod kar semantic elements jaise header, nav, main, article, aur footer use karo, jisse Google SEO aur web accessibility blockbuster banti hai. Ek baar proper semantic tags lag gaye, toh website ka structure ekdum solid ho jaata hai!"
    },
    {
        "filename": "salman_flexbox_grid.mp3",
        "voice": "hi-IN-MadhurNeural",
        "pitch": "-8Hz",
        "rate": "-5%",
        "text": "Swagat nahi karoge hamara? Seedhi baat no bakwaas! Flexbox 1-dimensional layout hai jo rows ya columns me items ko align karta hai, jabki CSS Grid 2-dimensional framework hai jo rows aur columns dono ko ek saath control karta hai. Senior rule: Pure page ka skeleton Grid se banao, aur navbar ya button components ko Flexbox se align karo. Dono milkar web layout ko blockbuster banate hain!"
    },
    {
        "filename": "salman_nodejs_eventloop.mp3",
        "voice": "hi-IN-MadhurNeural",
        "pitch": "-8Hz",
        "rate": "-5%",
        "text": "Swagat nahi karoge hamara? Seedhi baat no bakwaas! Node.js Google Chrome V8 engine aur libuv C++ library par chalta hai, jo asynchronous event-driven I/O model provide karta hai. libuv ka thread pool background me file system aur network operations process karta hai, jisse single thread par lakho concurrent connections bina block huye handle hote hain. Solid backend horsepower!"
    },
    {
        "filename": "salman_express_middleware.mp3",
        "voice": "hi-IN-MadhurNeural",
        "pitch": "-8Hz",
        "rate": "-5%",
        "text": "Swagat nahi karoge hamara? Seedhi baat no bakwaas! Express.js Node.js ka minimalist web framework hai jo middleware pipeline aur routing handle karta hai. Har incoming request auth aur JSON parser middleware se hokar route controllers tak pahunchti hai, jo database se connected response return karte hain. Clean architecture, blockbuster REST APIs!"
    },
    {
        "filename": "salman_react_vdom.mp3",
        "voice": "hi-IN-MadhurNeural",
        "pitch": "-8Hz",
        "rate": "-5%",
        "text": "Swagat nahi karoge hamara? Seedhi baat no bakwaas! React memory me Virtual DOM maintain karta hai taaki slow real DOM baar-baar update na ho. Reconciliation ke diffing process se React sirf wahi elements refresh karta hai jinka state change hua hai. Speed aur performance ekdum top-notch!"
    },
    {
        "filename": "salman_react_hooks.mp3",
        "voice": "hi-IN-MadhurNeural",
        "pitch": "-8Hz",
        "rate": "-5%",
        "text": "Swagat nahi karoge hamara? Seedhi baat no bakwaas! React Hooks se functional components me state sambhali jaati hai. useState hook se dynamic component data track hota hai aur useEffect se side effects control hote hain. Simple, clean aur direct development!"
    },
    {
        "filename": "salman_js_fundamentals.mp3",
        "voice": "hi-IN-MadhurNeural",
        "pitch": "-8Hz",
        "rate": "-5%",
        "text": "Swagat nahi karoge hamara? Seedhi baat no bakwaas! Modern JavaScript me var ko chhodkar const aur let use karo taaki code bug-free rahe. ES6 ke arrow functions concise syntax dete hain aur closures data privacy maintain karte hain. Fundamentals mazboot rakho, web dev me koi tumhe hara nahi sakta!"
    },
    {
        "filename": "srk_welcome.mp3",
        "voice": "hi-IN-MadhurNeural",
        "pitch": "+2Hz",
        "rate": "-4%",
        "text": "Namaste mere dost! Main hoon aapka Celebrity AI Tutor Shah Rukh Khan. JavaScript aur React.js ke masterclass me aapka dil se swagat hai. Pucho apna koi bhi sawaal, mil kar seekhenge. Picture abhi baaki hai mere dost!"
    },
    {
        "filename": "srk_js_fundamentals.mp3",
        "voice": "hi-IN-MadhurNeural",
        "pitch": "+2Hz",
        "rate": "-4%",
        "text": "Namaste! Dil se samjho mere dost. JavaScript modern web ki aatma hai! Purane var ko bhool jao, ES6 me const aur let block-scoped hain jo temporal dead zone me rehte hain. Closures aur Promises ke zariye asynchronous code ko clean banaya jaata hai. Dil laga ke practice karo, coding is pure passion!"
    },
    {
        "filename": "srk_react_vdom.mp3",
        "voice": "hi-IN-MadhurNeural",
        "pitch": "+2Hz",
        "rate": "-4%",
        "text": "Namaste! React.js ka Virtual DOM bilkul mere dil ki tarah hai! Browser ka real DOM manipulate karna slow hota hai. Isliye React memory me ek lightweight Virtual DOM banata hai. Jab state badalti hai, diffing reconciliation se sirf wahi part update hota hai jo sach me badla hai. Lightning fast rendering, blockbuster UI!"
    },
    {
        "filename": "srk_react_hooks.mp3",
        "voice": "hi-IN-MadhurNeural",
        "pitch": "+2Hz",
        "rate": "-4%",
        "text": "Namaste! React Hooks ne functional components ko naya janam diya hai. useState se hum local state declare karte hain, aur useEffect se data fetching aur side effects manage karte hain. useMemo aur useCallback se performance supercharge hoti hai. Har success ke peeche consistent practice hoti hai!"
    }
]

async def main():
    print(f"Generating {len(CLIPS)} celebrity voice audio clips to {AUDIO_DIR}...")
    for item in CLIPS:
        dest = os.path.join(AUDIO_DIR, item["filename"])
        comm = edge_tts.Communicate(
            item["text"],
            item["voice"],
            pitch=item["pitch"],
            rate=item["rate"]
        )
        await comm.save(dest)
        print(f"  [OK] {item['filename']} ({os.path.getsize(dest)} bytes)")
    print("All celebrity audio clips generated successfully!")

if __name__ == "__main__":
    asyncio.run(main())

