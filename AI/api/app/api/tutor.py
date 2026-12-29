import os
import uuid
import logging
from typing import List, Optional, Dict, Any
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

from app.vectorstore.chroma_store import ChromaStore
from app.services.persona_service import get_persona_prompt, get_persona_voice
from app.services.tts_service import tts_service

logger = logging.getLogger(__name__)
router = APIRouter()

class TutorRequest(BaseModel):
    notebookId: str = Field(..., description="Course / Notebook ID for vector isolation")
    question: str = Field(..., description="Student question text")
    persona: Optional[str] = Field("feynman", description="Teaching persona: feynman, lovelace, or default")
    chatId: Optional[str] = Field(None, description="Client session chat UUID")
    voiceId: Optional[str] = Field(None, description="Optional neural voice ID")

class TutorSource(BaseModel):
    source: str
    page: int = 1
    snippet: str

class TutorResponse(BaseModel):
    chatId: str
    persona: str
    answer: str
    audioUrl: Optional[str] = None
    sources: List[TutorSource] = []

def is_ollama_available() -> bool:
    """Fast check whether local Ollama service is reachable on port 11434."""
    try:
        import socket
        with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
            s.settimeout(0.2)
            return s.connect_ex(('127.0.0.1', 11434)) == 0
    except Exception:
        return False

def _extract_grounded_answer(question: str, context_chunks: list, persona: str):
    """
    Extractive grounding fallback when external LLM (Ollama) is offline.
    Verifies if question keywords exist in retrieved chunks.
    Returns (answer_string, matching_docs_list).
    """
    if not context_chunks:
        return None, []

    from ..services.pedagogical_knowledge import get_pedagogical_response, get_masterclass_topic, TOPIC_COURSE_MAPPING

    topic = get_masterclass_topic(question)
    if topic:
        # Check course isolation: Does any context chunk belong to this topic?
        expected_prefixes = TOPIC_COURSE_MAPPING.get(topic, [])
        matching_doc = None
        for doc, _score in context_chunks:
            source = doc.metadata.get("source", "").lower()
            if any(prefix in source for prefix in expected_prefixes):
                matching_doc = doc
                break
            content = doc.page_content.lower()
            if topic == "html" and "html5" in content and "semantic" in content:
                matching_doc = doc
                break
            elif topic == "css" and "css" in content and "box" in content:
                matching_doc = doc
                break
            elif topic == "flexbox_grid" and ("flexbox" in content or "grid" in content):
                matching_doc = doc
                break
            elif topic == "nodejs" and "node.js" in content and "libuv" in content:
                matching_doc = doc
                break
            elif topic == "express" and "express" in content and "middleware" in content:
                matching_doc = doc
                break
            elif topic == "javascript" and "javascript" in content and "es6" in content:
                matching_doc = doc
                break
            elif topic == "react" and "react" in content and ("virtual dom" in content or "reconciliation" in content):
                matching_doc = doc
                break
            elif topic == "react_hooks" and "hook" in content and "usestate" in content:
                matching_doc = doc
                break
            elif topic == "spa" and ("single page" in content or "routing" in content):
                matching_doc = doc
                break
            elif topic == "event_loop" and "concurrency" in content:
                matching_doc = doc
                break

        if matching_doc:
            pedagogy = get_pedagogical_response(question, persona)
            if pedagogy and pedagogy.get("answer"):
                return pedagogy["answer"], [matching_doc]
        else:
            # Topic belongs to another course / domain not in this course's documents
            return None, []

    q_lower = question.lower()
    # Filter stopwords and generic qualifiers
    stop_words = {
        "what", "is", "a", "an", "the", "in", "on", "of", "and", "how", "why", "to",
        "explain", "tell", "me", "about", "can", "you", "does", "are", "was", "were",
        "be", "been", "being", "have", "has", "had", "do", "did", "for", "with", "as",
        "at", "by", "from", "into", "during", "before", "after", "out", "over", "under",
        "such", "some", "any", "which", "who", "when", "where", "will", "would", "should",
        "modern", "web", "best", "use", "used", "differ", "difference", "like", "work", "works"
    }
    keywords = [w.strip("?,.!") for w in q_lower.split() if w.strip("?,.!") not in stop_words and len(w.strip("?,.!")) > 2]

    best_doc = None
    max_overlap = 0

    for doc, _score in context_chunks:
        content_lower = doc.page_content.lower()
        overlap = sum(1 for kw in keywords if kw in content_lower)
        if overlap > max_overlap:
            max_overlap = overlap
            best_doc = doc

    # If no meaningful keyword overlap, question is out-of-scope for the context
    min_required_overlap = 2 if len(keywords) >= 3 else 1
    if max_overlap < min_required_overlap or not best_doc:
        return None, []

    # Find the most relevant paragraph or section within best_doc matching keywords
    paragraphs = [p.strip() for p in best_doc.page_content.split("\n\n") if p.strip()]
    best_paragraph = best_doc.page_content.strip()
    max_p_overlap = 0
    for p in paragraphs:
        p_lower = p.lower()
        p_overlap = sum(1 for kw in keywords if kw in p_lower)
        if p_overlap > max_p_overlap:
            max_p_overlap = p_overlap
            best_paragraph = p

    extracted = best_paragraph.strip()
    if len(extracted) > 400:
        extracted = extracted[:397] + "..."

    ans = ""
    if persona in ("srk", "shahrukh", "shah rukh khan"):
        ans = f"Namaste! Dil se samjho mere dost: {extracted} Picture abhi baaki hai!"
    elif persona in ("salman", "bhaijaan", "salman khan"):
        ans = f"Swagat nahi karoge hamara? Seedhi baat no bakwaas: {extracted}"
    elif persona == "feynman":
        ans = f"Great question! Think of it like this: {extracted}"
    elif persona == "lovelace":
        ans = f"Examining the underlying principles: {extracted}"
    else:
        ans = f"According to your course material: {extracted}"

    return ans, [best_doc]

@router.post("/generate", response_model=TutorResponse)
async def generate_tutor_response(req: TutorRequest):
    """
    Core AI Celebrity Tutor Endpoint.
    1. Enforces course/notebook isolation via ChromaDB metadata filter.
    2. Retrieves relevant course text.
    3. Formats persona prompt and generates grounded response.
    4. Synthesizes response audio via Edge-TTS.
    5. Returns answer, citations, and playable audio URL.
    """
    session_id = req.chatId or str(uuid.uuid4())
    persona_name = (req.persona or "feynman").lower()
    voice_id = get_persona_voice(persona_name, req.voiceId)

    # 1. Retrieve course context with strict course isolation (supports offline deterministic store)
    retrieved_docs = []
    candidate_ids = [req.notebookId]
    if not req.notebookId.startswith("nb_course_"):
        candidate_ids.append(f"nb_course_{req.notebookId}")
    else:
        candidate_ids.append(req.notebookId.replace("nb_course_", "", 1))

    for nb_id in candidate_ids:
        try:
            embed_model = "nomic-embed-text" if is_ollama_available() else "deterministic"
            chroma_store = ChromaStore(model_name=embed_model)
            retrieved_docs = chroma_store.query(req.question, notebook_id=nb_id, k=4)
            if retrieved_docs:
                break
        except Exception as e:
            logger.info(f"ChromaDB retrieval notice: {e}")

    # Fallback to local ingested course documents if ChromaDB returned empty
    if not retrieved_docs:
        base_data = os.path.abspath(os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(__file__))), "data"))
        demo_subdir_map = {
            "demo_course_python_101": "python_fundamentals",
            "demo_course_ml_201": "ml_foundations",
            "demo_course_web_301": "web_development",
        }
        candidate_dirs = []
        for cid in candidate_ids:
            candidate_dirs.append(os.path.join(base_data, "courses", cid))
            if cid in demo_subdir_map:
                candidate_dirs.append(os.path.join(base_data, "demo_courses", demo_subdir_map[cid]))

        for courses_dir in candidate_dirs:
            if os.path.exists(courses_dir):
                from langchain_core.documents import Document
                for fname in sorted(os.listdir(courses_dir)):
                    if fname.endswith((".txt", ".md")):
                        fpath = os.path.join(courses_dir, fname)
                        try:
                            with open(fpath, "r", encoding="utf-8") as f:
                                text_content = f.read()
                                retrieved_docs.append((Document(page_content=text_content, metadata={"source": fname, "page": 1}), 0.0))
                        except Exception as err:
                            logger.warning(f"Error reading course document {fname}: {err}")
                if retrieved_docs:
                    break

    # 2. Check for groundable context
    sources: List[TutorSource] = []
    answer_text = None

    if retrieved_docs:
        # Build source citations
        for doc, score in retrieved_docs:
            src_name = doc.metadata.get("source", "Course Materials")
            page_no = doc.metadata.get("page", 1)
            snippet = doc.page_content.strip()
            if len(snippet) > 180:
                snippet = snippet[:177] + "..."
            sources.append(TutorSource(source=src_name, page=page_no, snippet=snippet))

        # Attempt LLM generation if Ollama is online
        if is_ollama_available():
            try:
                from langchain_ollama import ChatOllama
                from langchain_core.prompts import ChatPromptTemplate
                
                persona_desc = get_persona_prompt(persona_name)
                system_prompt = (
                    f"{persona_desc}\n\n"
                    "INSTRUCTIONS:\n"
                    "- Use ONLY the provided course documents context to answer the question.\n"
                    "- Do NOT use external knowledge.\n"
                    "- Do NOT guess or hallucinate.\n"
                    "- If the answer is not present in the context, reply exactly: 'Not found in the uploaded documents.'\n"
                    "- Keep explanations engaging, concise, and pedagogical (2 to 4 sentences)."
                )
                context_text = "\n\n---\n\n".join([doc.page_content for doc, _s in retrieved_docs])
                prompt = ChatPromptTemplate.from_messages([
                    ("system", system_prompt),
                    ("human", "Course Documents Context:\n{context}\n\nStudent Question: {question}")
                ])
                llm = ChatOllama(model="mistral", temperature=0.3)
                chain = prompt | llm
                res = chain.invoke({"context": context_text, "question": req.question})
                answer_text = res.content.strip()
            except Exception as llm_err:
                logger.info(f"Ollama generation fallback triggered ({llm_err}). Using grounded extractor.")

        # Grounded extractor fallback
        if not answer_text:
            answer_text, matching_docs = _extract_grounded_answer(req.question, retrieved_docs, persona_name)
            if matching_docs:
                sources = []
                for doc in matching_docs:
                    src_name = doc.metadata.get("source", "Course Materials")
                    page_no = doc.metadata.get("page", 1)
                    snippet = doc.page_content.strip()
                    if len(snippet) > 180:
                        snippet = snippet[:177] + "..."
                    sources.append(TutorSource(source=src_name, page=page_no, snippet=snippet))

    # If no documents found or question is out of scope
    if not answer_text or "not found in the uploaded documents" in answer_text.lower():
        answer_text = "Not found in the uploaded documents."
        sources = []

    # 3. Generate TTS audio stream
    audio_url = None
    try:
        audio_url = await tts_service.generate_audio(answer_text, voice_id=voice_id, persona=persona_name)
    except Exception as tts_err:
        logger.warning(f"Audio generation error: {tts_err}")

    return TutorResponse(
        chatId=session_id,
        persona=persona_name,
        answer=answer_text,
        audioUrl=audio_url,
        sources=sources
    )

def generate_tutor_response_sync(req: TutorRequest) -> TutorResponse:
    """
    Synchronous execution function for test harnesses and direct QA suites.
    """
    session_id = req.chatId or str(uuid.uuid4())
    persona_name = (req.persona or "feynman").lower()
    voice_id = get_persona_voice(persona_name, req.voiceId)

    # 1. Retrieve course context with strict course isolation (supports offline deterministic store)
    retrieved_docs = []
    candidate_ids = [req.notebookId]
    if not req.notebookId.startswith("nb_course_"):
        candidate_ids.append(f"nb_course_{req.notebookId}")
    else:
        candidate_ids.append(req.notebookId.replace("nb_course_", "", 1))

    for nb_id in candidate_ids:
        try:
            embed_model = "nomic-embed-text" if is_ollama_available() else "deterministic"
            chroma_store = ChromaStore(model_name=embed_model)
            retrieved_docs = chroma_store.query(req.question, notebook_id=nb_id, k=4)
            if retrieved_docs:
                break
        except Exception as e:
            logger.info(f"ChromaDB retrieval notice: {e}")

    # Fallback to local ingested course documents if ChromaDB returned empty
    if not retrieved_docs:
        base_data = os.path.abspath(os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(__file__))), "data"))
        demo_subdir_map = {
            "demo_course_python_101": "python_fundamentals",
            "demo_course_ml_201": "ml_foundations",
            "demo_course_web_301": "web_development",
        }
        candidate_dirs = []
        for cid in candidate_ids:
            candidate_dirs.append(os.path.join(base_data, "courses", cid))
            if cid in demo_subdir_map:
                candidate_dirs.append(os.path.join(base_data, "demo_courses", demo_subdir_map[cid]))

        for courses_dir in candidate_dirs:
            if os.path.exists(courses_dir):
                from langchain_core.documents import Document
                for fname in sorted(os.listdir(courses_dir)):
                    if fname.endswith((".txt", ".md")):
                        fpath = os.path.join(courses_dir, fname)
                        try:
                            with open(fpath, "r", encoding="utf-8") as f:
                                text_content = f.read()
                                retrieved_docs.append((Document(page_content=text_content, metadata={"source": fname, "page": 1}), 0.0))
                        except Exception as err:
                            logger.warning(f"Error reading course document {fname}: {err}")
                if retrieved_docs:
                    break

    # 2. Extract grounded answer
    sources: List[TutorSource] = []
    answer_text = None

    if retrieved_docs:
        for doc, score in retrieved_docs:
            src_name = doc.metadata.get("source", "Course Materials")
            page_no = doc.metadata.get("page", 1)
            snippet = doc.page_content.strip()
            if len(snippet) > 180:
                snippet = snippet[:177] + "..."
            sources.append(TutorSource(source=src_name, page=page_no, snippet=snippet))

        answer_text, matching_docs = _extract_grounded_answer(req.question, retrieved_docs, persona_name)
        if matching_docs:
            sources = []
            for doc in matching_docs:
                src_name = doc.metadata.get("source", "Course Materials")
                page_no = doc.metadata.get("page", 1)
                snippet = doc.page_content.strip()
                if len(snippet) > 180:
                    snippet = snippet[:177] + "..."
                sources.append(TutorSource(source=src_name, page=page_no, snippet=snippet))

    if not answer_text or "not found in the uploaded documents" in answer_text.lower():
        answer_text = "Not found in the uploaded documents."
        sources = []

    # 3. Audio synthesis
    audio_url = tts_service.generate_audio_sync(answer_text, voice_id=voice_id)

    return TutorResponse(
        chatId=session_id,
        persona=persona_name,
        answer=answer_text,
        audioUrl=audio_url,
        sources=sources
    )
