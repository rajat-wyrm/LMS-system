from langchain_ollama import ChatOllama
from langchain_core.prompts import ChatPromptTemplate, MessagesPlaceholder
from langchain_core.messages import HumanMessage, AIMessage
from app.vectorstore.chroma_store import ChromaStore
from app.services.persona_service import get_persona_prompt
import json
import re

PROMPT_TEMPLATE = """
You are an Agentic Course Assistant. Use information from ALL retrieved documents.

Documents Context:
{context}

Instructions:
- Use ONLY the information present in the Documents Context.
- Do NOT use external knowledge.
- Do NOT guess.
- If the answer is not explicitly present in the Documents Context, reply exactly: "Not found in the uploaded documents."
- Answer using only the retrieved document content.
- Combine information from multiple documents when relevant.
- Give one clear and concise answer.
- For "What is..." questions, provide the definition first.
- Mention examples or applications only after the definition.
- Keep definition answers to 2-4 sentences.

Question: {question}
"""

class RAGService:
    def __init__(self, chroma_store: ChromaStore, model_name="mistral"):
        self.chroma_store = chroma_store
        self.llm = ChatOllama(model=model_name)
        
        self.prompt = ChatPromptTemplate.from_messages([
            ("system", "You are a helpful course assistant. Use the provided context to answer questions."),
            MessagesPlaceholder(variable_name="chat_history"),
            ("human", PROMPT_TEMPLATE),
        ])

    def _rerank(self, query_text: str, results: list, k: int = 5):
        if not results:
            return []
            
        # Dynamically import sentence_transformers to save startup memory when reranking is off
        from sentence_transformers import CrossEncoder
        global _reranker_cache
        if '_reranker_cache' not in globals():
            global _reranker_cache
            _reranker_cache = {}
            
        reranker_model = "cross-encoder/ms-marco-MiniLM-L-6-v2"
        if reranker_model not in _reranker_cache:
            print(f"Loading CrossEncoder in memory: {reranker_model}...")
            _reranker_cache[reranker_model] = CrossEncoder(reranker_model)
            
        reranker = _reranker_cache[reranker_model]
        
        # Prepare inputs: pairs of [query, passage]
        pairs = [[query_text, doc.page_content] for doc, _score in results]
        
        # Predict similarity scores
        scores = reranker.predict(pairs)
        
        # Sort indices by score descending
        ranked_indices = sorted(range(len(scores)), key=lambda i: scores[i], reverse=True)
        
        # Re-rank results (preserve (Document, score) tuple format)
        reranked_results = [(results[i][0], float(scores[i])) for i in ranked_indices]
        
        # Limit to top k
        return reranked_results[:k]

    def _clean_chunk_text(self, text: str) -> str:
        """Strip internal metadata headers so tutor explanations read naturally aloud."""
        cleaned_lines = []
        meta_prefix = re.compile(
            r"^(course(\s+id)?|lesson(\s+\d+|\s+id)?|source\s*file|###\s*deep_dive_curriculum_v2)\s*:?",
            re.IGNORECASE,
        )
        for line in text.splitlines():
            stripped = line.strip()
            if not stripped or set(stripped) <= {"=", "-", "_"}:
                continue
            if meta_prefix.match(stripped):
                continue
            cleaned_lines.append(stripped)
        cleaned = "\n".join(cleaned_lines) if cleaned_lines else text.strip()
        cleaned = re.sub(
            r"\b(overview|summary|core\s+concepts|details)\s*:\s*",
            "",
            cleaned,
            flags=re.IGNORECASE,
        )
        return cleaned

    def _split_complete_sentences(self, text: str) -> list[str]:
        """Extract clean, complete sentences or bullet points without mid-word truncation."""
        normalized = self._clean_chunk_text(text)
        candidates = []
        for raw_line in normalized.splitlines():
            line = re.sub(r"^[-*•]\s*", "", raw_line).strip()
            if not line or len(line) < 25:
                continue
            if line.endswith(":") and ":" not in line[:-1]:
                continue
            # Split long paragraphs on sentence punctuation boundaries
            parts = re.split(r"(?<=[.!?])\s+(?=[A-Z0-9`\"'])", line)
            for part in parts:
                s = " ".join(part.split()).strip()
                if s.endswith(":") and ":" not in s[:-1]:
                    continue
                s = re.sub(r"[:;,\-]+$", "", s).strip()
                if len(s) >= 28:
                    if len(s.split()) <= 5 and ":" not in s and "." not in s:
                        continue
                    if s[-1] not in ".!?":
                        s += "."
                    candidates.append(s)
        return candidates

    def _persona_teaching_wrapper(self, lead: str, bullets: list[str], persona: str = None) -> str:
        key = (persona or "").strip().lower()
        intros = {
            "salman": "Let's break this down straight and solid:",
            "bhaijaan": "Let's break this down straight and solid:",
            "srk": "Let's bring this concept alive step by step:",
            "shahrukh": "Let's bring this concept alive step by step:",
            "feynman": "Here is the simplest intuition behind how this works:",
            "lovelace": "Let us examine the core structure and logic step by step:",
        }
        intro = intros.get(key, "Here is the clear breakdown from your course material:")
        parts = [intro, "", lead]
        if bullets:
            parts.append("")
            parts.extend(f"• {b}" for b in bullets)
        return "\n".join(parts).strip()

    def _extractive_fallback(
        self,
        query_text: str,
        results: list,
        persona: str = None,
        all_course_docs: list = None,
    ) -> tuple[str, list]:
        """Return a grounded teacher-style explanation using complete sentences when Ollama is offline."""
        pool_docs = all_course_docs if all_course_docs else [
            r[0] if isinstance(r, tuple) else r for r in (results or [])
        ]
        if not pool_docs:
            return "Not found in the uploaded documents.", []

        stop_words = {
            "what", "is", "a", "an", "the", "in", "on", "of", "and", "or", "how", "why", "to",
            "explain", "tell", "me", "about", "can", "you", "does", "do", "are", "for", "with",
            "from", "into", "which", "who", "when", "where", "example", "examples", "please",
            "teach", "lesson", "summarize", "summary", "overview", "key", "points", "takeaways",
            "this", "that", "step", "steps", "clearly", "practical", "give", "real", "world",
            "difference", "between", "work", "works", "mean", "means", "course", "using", "concept",
            "concepts", "topic", "topics", "define", "definition", "meaning", "deep", "dive",
            "detail", "details", "compare", "comparison", "properly", "structured", "best", "way",
        }
        broad_terms = {
            "python", "react", "reactjs", "javascript", "js", "es6", "html", "html5", "css", "css3",
            "node", "nodejs", "express", "expressjs", "machine", "learning", "ml", "web",
            "development", "programming", "code", "coding", "software", "syntax", "method", "methods",
            "feature", "features", "property", "properties", "style", "styles", "system", "data",
            "application", "applications", "page", "pages", "component", "components", "fundamentals",
            "basics", "advanced", "advantages", "disadvantages", "framework", "library",
        }
        raw_tokens = [w.strip("?,.!\"':;()[]") for w in query_text.lower().split()]
        keywords = [w for w in raw_tokens if w and w not in stop_words and len(w) >= 2]
        specific_keywords = [w for w in keywords if w not in broad_terms]

        def _count_matches(kws, text):
            total = 0
            matched = set()
            for kw in kws:
                variants = [kw]
                if len(kw) > 4 and kw.endswith("ies"):
                    variants.append(kw[:-3] + "y")
                elif len(kw) > 4 and kw.endswith("es"):
                    variants.append(kw[:-2])
                elif len(kw) > 3 and kw.endswith("s"):
                    variants.append(kw[:-1])

                if any(re.search(rf"\b{re.escape(v)}\b", text) for v in variants):
                    total += 2
                    matched.add(kw)
                elif any(len(v) >= 4 and v in text for v in variants):
                    total += 1
                    matched.add(kw)
            return total, matched

        doc_candidates = []
        matched_specific_across_course = set()
        for doc in pool_docs:
            searchable = f"{doc.metadata.get('source', '')} {doc.page_content}".lower()
            if specific_keywords:
                spec_score, spec_set = _count_matches(specific_keywords, searchable)
                if spec_score == 0:
                    continue
                matched_specific_across_course.update(spec_set)
                broad_score, _ = _count_matches([w for w in keywords if w in broad_terms], searchable)
                doc_candidates.append((spec_score * 10 + broad_score, doc))
            elif keywords:
                overlap, _ = _count_matches(keywords, searchable)
                if overlap > 0:
                    doc_candidates.append((overlap, doc))
            else:
                doc_candidates.append((1, doc))

        if specific_keywords:
            min_required = max(1, (len(specific_keywords) + 1) // 2)
            if len(matched_specific_across_course) < min_required:
                return "Not found in the uploaded documents.", []

        if (specific_keywords or keywords) and not doc_candidates:
            return "Not found in the uploaded documents.", []

        doc_candidates.sort(key=lambda item: item[0], reverse=True)
        top_docs = [doc for _ov, doc in doc_candidates[:3]]

        scored_sentences = []
        seen = set()
        for doc_idx, doc in enumerate(top_docs):
            for s in self._split_complete_sentences(doc.page_content):
                norm = s.lower()
                if norm in seen:
                    continue
                seen.add(norm)
                spec_hits = 0
                if specific_keywords:
                    spec_hits, _ = _count_matches(specific_keywords, norm)
                    broad_hits, _ = _count_matches([w for w in keywords if w in broad_terms], norm)
                    sent_score = spec_hits * 15 + broad_hits
                elif keywords:
                    hits, _ = _count_matches(keywords, norm)
                    sent_score = hits * 10
                else:
                    sent_score = 20
                scored_sentences.append((spec_hits, sent_score - doc_idx, s))

        if not scored_sentences:
            return "Not found in the uploaded documents.", []

        if specific_keywords:
            only_matching = [item for item in scored_sentences if item[0] > 0]
            if only_matching:
                scored_sentences = only_matching

        scored_sentences.sort(key=lambda item: (item[0], item[1]), reverse=True)
        chosen = [s for _sp, _sc, s in scored_sentences[:5]]
        lead = chosen[0]
        bullets = chosen[1:5]
        answer = self._persona_teaching_wrapper(lead, bullets, persona=persona)
        return answer, top_docs[:2]

    def get_response(
        self,
        query_text: str,
        notebook_id: str = None,
        course_id: str = None,
        chat_history=None,
        source_names=None,
        use_reranking=False,
        persona: str = None,
    ):
        if chat_history is None:
            chat_history = []

        k_query = 15 if use_reranking else 5
        results = self.chroma_store.query(query_text, notebook_id=notebook_id, course_id=course_id, k=k_query, source_names=source_names)

        if use_reranking and results:
            results = self._rerank(query_text, results, k=5)

        if not results:
            return "Not found in the uploaded documents.", []

        context_text = "\n\n---\n\n".join([doc.page_content for doc, _score in results])

        formatted_history = []
        for msg in chat_history:
            if msg["role"] == "user":
                formatted_history.append(HumanMessage(content=msg["content"]))
            else:
                formatted_history.append(AIMessage(content=msg["content"]))

        selected_results = results
        try:
            persona_instruction = get_persona_prompt(persona) if persona else ""
            system_msg = (
                f"{persona_instruction}\nUse the provided context to teach and answer questions clearly."
                if persona_instruction
                else "You are a helpful course assistant. Use the provided context to answer questions."
            )
            prompt = ChatPromptTemplate.from_messages([
                ("system", system_msg),
                MessagesPlaceholder(variable_name="chat_history"),
                ("human", PROMPT_TEMPLATE),
            ])
            chain = prompt | self.llm
            response = chain.invoke({
                "context": context_text,
                "question": query_text,
                "chat_history": formatted_history
            })
            response_text = response.content
        except Exception:
            all_docs = self.chroma_store.get_all_documents(
                notebook_id=notebook_id,
                course_id=course_id,
                source_names=source_names,
            )
            response_text, selected_results = self._extractive_fallback(
                query_text,
                results,
                persona=persona,
                all_course_docs=all_docs,
            )

        sources = []
        for doc in [r[0] if isinstance(r, tuple) else r for r in selected_results]:
            snippet = doc.page_content.strip()
            if len(snippet) > 180:
                snippet = snippet[:177] + "..."
            sources.append({
                "document": doc.metadata.get("source", "Unknown"),
                "source": doc.metadata.get("source", "Unknown"),
                "page": doc.metadata.get("page", 1),
                "snippet": snippet,
            })

        return response_text, sources

    def get_suggested_topics(self, notebook_id: str, source_names=None):
        # Optimized: query fewer results for faster topic extraction
        results = self.chroma_store.query("What are the main headings and topics?", notebook_id=notebook_id, k=10, source_names=source_names)
        
        if not results:
            return json.dumps(["Foundations", "Core Concepts", "Advanced Topics"])
            
        context_text = "\n\n".join([doc.page_content[:500] for doc, _score in results])
        
        prompt = f"""
        List 5 key topic names from this context.
        Return ONLY a JSON array of strings. No extra text.
        
        Context:
        {context_text}
        """
        
        try:
            res = self.llm.invoke(prompt)
            content = res.content.strip()
            # Fast extraction
            if "[" in content and "]" in content:
                content = content[content.find("["):content.rfind("]")+1]
            
            # Validate JSON
            parsed = json.loads(content)
            if isinstance(parsed, list):
                return json.dumps(parsed[:5])
            return content
        except Exception as e:
            return json.dumps(["Core Material", "Key Definitions", "Theoretical Framework", "Practical Applications", "Summary"])

    def generate_quiz(self, notebook_id: str, topic: str, num_questions: int = 5, source_names=None, use_reranking=False):
        # Retrieve context for the topic
        k_query = 30 if use_reranking else 15
        results = self.chroma_store.query(topic, notebook_id=notebook_id, k=k_query, source_names=source_names)
        
        if use_reranking:
            results = self._rerank(topic, results, k=15)
            
        if not results:
             return json.dumps([{
                "question_text": "No context found. Please upload more documents about this topic.",
                "options": ["Understood", "Okay", "Will do", "Got it"],
                "correct_option": 0,
                "explanation": "Please upload documents to build your knowledge base.",
                "explanations": [
                    "Please upload documents to begin learning.",
                    "Please upload documents to begin learning.",
                    "Please upload documents to begin learning.",
                    "Please upload documents to begin learning."
                ]
            }])

        context_text = "\n\n".join([doc.page_content for doc, _score in results])
        
        prompt = f"""
        Generate a {num_questions}-question multiple choice quiz about "{topic}".
        Return ONLY a JSON array of objects.
        
        Format per object:
        {{
            "question_text": "the question",
            "options": ["Option A", "Option B", "Option C", "Option D"],
            "correct_option": 0,
            "explanation": "Detailed explanation of why the correct option is right.",
            "explanations": [
                "Detailed explanation of why option 1 (Option A) is correct or incorrect",
                "Detailed explanation of why option 2 (Option B) is correct or incorrect",
                "Detailed explanation of why option 3 (Option C) is correct or incorrect",
                "Detailed explanation of why option 4 (Option D) is correct or incorrect"
            ]
        }}

        Context:
        {context_text}
        """
        
        try:
            res = self.llm.invoke(prompt)
            content = res.content.strip()
            # Strict JSON extraction
            if "[" in content and "]" in content:
                content = content[content.find("["):content.rfind("]")+1]
            return content
        except Exception:
            return self._build_offline_quiz(topic, results, num_questions)

    def _build_offline_quiz(self, topic: str, results: list, num_questions: int = 5) -> str:
        """Build deterministic, course-grounded MCQs from retrieved chunks when Ollama is offline."""
        sentences = []
        for doc, _score in results:
            for raw in doc.page_content.replace("\n", " ").split("."):
                clean = " ".join(raw.strip().split())
                if len(clean) >= 40 and len(clean) <= 220:
                    sentences.append((clean, doc.metadata.get("source", "Course Notes")))

        if not sentences:
            sentences = [(doc.page_content[:180].strip(), doc.metadata.get("source", "Course Notes")) for doc, _ in results]

        questions = []
        count = min(max(1, num_questions), max(1, len(sentences)))
        distractor_pool = [
            "It only compiles static CSS stylesheets in the browser.",
            "It disables database indexing and ignores course context.",
            "It bypasses validation and stores unencrypted passwords.",
            "It runs exclusively offline without any structured syntax or logic.",
        ]

        for idx in range(count):
            fact, src = sentences[idx % len(sentences)]
            snippet = fact if len(fact) <= 130 else fact[:127] + "..."
            correct_idx = idx % 4
            opts = [distractor_pool[(idx + j) % len(distractor_pool)] for j in range(4)]
            opts[correct_idx] = snippet

            explanations = [
                "Accurate statement grounded directly in the course materials."
                if j == correct_idx
                else f"Incorrect — the course material ({src}) instead states: {snippet}"
                for j in range(4)
            ]

            questions.append({
                "question_text": f"According to {src}, which statement accurately describes '{topic}'?",
                "options": opts,
                "correct_option": correct_idx,
                "explanation": f"Grounded in {src}: {fact}",
                "explanations": explanations,
            })

        return json.dumps(questions)

    def evaluate_assignment(self, notebook_id: str, question: str, student_answer: str, source_names=None, use_reranking=False):
        # Retrieve context for the question
        k_query = 15 if use_reranking else 5
        results = self.chroma_store.query(question, notebook_id=notebook_id, k=k_query, source_names=source_names)
        
        if use_reranking:
            results = self._rerank(question, results, k=5)
            
        context_text = "\n\n---\n\n".join([doc.page_content for doc, _score in results])
        
        prompt = f"""
        Evaluate the student's answer to the question based on the provided context.
        
        Question: {question}
        Student Answer: {student_answer}
        
        Context:
        {context_text}
        
        Provide feedback in JSON format:
        {{
            "score": int (0-10),
            "strengths": [str],
            "missing_concepts": [str],
            "feedback": str
        }}
        """
        
        try:
            res = self.llm.invoke(prompt)
            return res.content
        except Exception:
            return self._evaluate_offline(question, student_answer, results)

    def _evaluate_offline(self, question: str, student_answer: str, results: list) -> str:
        """Score a student answer against retrieved course context when Ollama is offline."""
        if not results:
            return json.dumps({
                "score": 4,
                "strengths": ["Attempted a structured response"],
                "missing_concepts": ["No matching course reference retrieved for this topic"],
                "feedback": "Review the lesson summary and include specific terminology from your course notes.",
            })

        ref_text = " ".join(doc.page_content.lower() for doc, _ in results)
        stop_words = {"that", "this", "with", "from", "they", "have", "what", "when", "where", "which", "about"}
        ref_terms = [
            w.strip(".,:;!?()[]{}\"'")
            for w in ref_text.split()
            if len(w.strip(".,:;!?()[]{}\"'")) >= 5 and w.strip(".,:;!?()[]{}\"'") not in stop_words
        ]
        unique_terms = list(dict.fromkeys(ref_terms))[:16]
        answer_lower = (student_answer or "").lower()
        matched = [t for t in unique_terms if t in answer_lower]
        missing = [t for t in unique_terms if t not in answer_lower]

        ratio = len(matched) / max(1, min(6, len(unique_terms)))
        word_bonus = 2 if len(answer_lower.split()) >= 12 else (1 if len(answer_lower.split()) >= 5 else 0)
        score = max(2, min(10, round(ratio * 8) + word_bonus))

        return json.dumps({
            "score": score,
            "strengths": [f"Covered key concept: '{t}'" for t in matched[:3]] or ["Clear attempt at answering the prompt"],
            "missing_concepts": [f"Consider mentioning: '{t}'" for t in missing[:3]],
            "feedback": (
                f"Strong grounded answer ({score}/10)! You accurately covered {len(matched)} key course concepts."
                if score >= 7
                else f"Good start ({score}/10). Strengthen your explanation by referencing key course terms like {', '.join(missing[:3])}."
            ),
        })

    def generate_practice_question(self, notebook_id: str, topic: str = "general", source_names=None, use_reranking=False):
        k_query = 20 if use_reranking else 10
        results = self.chroma_store.query(topic, notebook_id=notebook_id, k=k_query, source_names=source_names)
        
        if use_reranking:
            results = self._rerank(topic, results, k=10)
            
        context_text = "\n\n---\n\n".join([doc.page_content for doc, _score in results])
        
        prompt = f"""
        Based on the following context, generate ONE thought-provoking practice question for a student to answer.
        The question should be about "{topic}".
        Respond ONLY with the question text.

        Context:
        {context_text}
        """
        try:
            res = self.llm.invoke(prompt)
            return res.content.strip()
        except Exception as e:
            return "What is the main concept discussed in this material?"

    def generate_title(self, description: str):
        prompt = f"""
        Generate a concise, catchy, and professional title for a learning notebook with the following description:
        "{description}"
        
        Respond with ONLY the title text, nothing else.
        """
        try:
            res = self.llm.invoke(prompt)
            return res.content.strip().replace('"', '')
        except Exception as e:
            return "New Learning Workspace"

    def generate_description(self, notebook_id: str, source_names=None):
        results = self.chroma_store.query("What is this material about?", notebook_id=notebook_id, k=15, source_names=source_names)
        if not results:
            return "A new workspace for your learning materials."
            
        context_text = "\n\n".join([doc.page_content[:500] for doc, _score in results])
        
        prompt = f"""
        Summarize the main purpose and content of this material into a professional two-sentence description for a learning notebook.
        
        Context:
        {context_text}
        
        Respond with ONLY the description text.
        """
        try:
            res = self.llm.invoke(prompt)
            return res.content.strip()
        except Exception as e:
            return "A workspace containing study materials and research documents."
