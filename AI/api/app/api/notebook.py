from fastapi import APIRouter, Depends, HTTPException
from sqlmodel import Session, select
from typing import List, Optional
from pydantic import BaseModel
import json
from datetime import datetime, timezone
from app.db.models import Notebook, User, Document
from app.db.session import get_session
from app.vectorstore.chroma_store import ChromaStore
from app.services.rag_service import RAGService
from app.services.course_mapping_service import (
    get_or_create_course_notebook,
    get_notebook_by_course,
    list_all_course_mappings
)
from file_processor import FileProcessor
from langchain_core.documents import Document as LCDocument

router = APIRouter()
chroma_store = ChromaStore()
rag_service = RAGService(chroma_store)

class TitleGenerateRequest(BaseModel):
    description: str

class CourseMappingRequest(BaseModel):
    course_id: str
    title: Optional[str] = None
    description: Optional[str] = None
    embedding_model: Optional[str] = "nomic-embed-text"

class NotebookUpdate(BaseModel):
    title: Optional[str] = None
    description: Optional[str] = None
    embedding_model: Optional[str] = None
    use_reranking: Optional[bool] = None
    chunk_size: Optional[int] = None
    chunk_overlap: Optional[int] = None
    course_id: Optional[str] = None

@router.post("", response_model=Notebook)
def create_notebook(notebook_in: Notebook, session: Session = Depends(get_session)):
    # Check if a course mapping was requested and already exists
    if notebook_in.course_id:
        existing = session.exec(select(Notebook).where(Notebook.course_id == notebook_in.course_id)).first()
        if existing:
            return existing

    user = session.exec(select(User)).first()
    if not user:
        user = User(name="Default User", email="user@example.com")
        session.add(user)
        session.commit()
        session.refresh(user)
    
    notebook_in.user_id = user.id
    session.add(notebook_in)
    session.commit()
    session.refresh(notebook_in)
    return notebook_in

@router.get("", response_model=List[Notebook])
def list_notebooks(session: Session = Depends(get_session)):
    statement = select(Notebook).order_by(Notebook.updated_at.desc())
    return session.exec(statement).all()

@router.post("/map-course", response_model=Notebook)
def map_course_endpoint(req: CourseMappingRequest, session: Session = Depends(get_session)):
    """Maps an LMS course_id to an AI notebook, creating one if not exists."""
    return get_or_create_course_notebook(
        session=session,
        course_id=req.course_id,
        title=req.title,
        description=req.description,
        embedding_model=req.embedding_model or "nomic-embed-text"
    )

@router.get("/mappings/all")
def get_all_mappings_endpoint(session: Session = Depends(get_session)):
    """Lists all active course_id -> notebook_id mappings."""
    return list_all_course_mappings(session)

@router.get("/course/{course_id}", response_model=Notebook)
def get_notebook_by_course_endpoint(course_id: str, session: Session = Depends(get_session)):
    """Retrieves the notebook associated with an LMS course_id."""
    nb = get_notebook_by_course(session, course_id)
    if not nb:
        raise HTTPException(status_code=404, detail=f"No notebook mapped to course_id: {course_id}")
    return nb

@router.get("/{id}", response_model=Notebook)
def get_notebook(id: str, session: Session = Depends(get_session)):
    notebook = session.get(Notebook, id)
    if not notebook:
        raise HTTPException(status_code=404, detail="Notebook not found")
    
    # Update last opened/accessed time
    notebook.updated_at = datetime.now(timezone.utc)
    session.add(notebook)
    session.commit()
    session.refresh(notebook)
    
    return notebook

@router.patch("/{id}", response_model=Notebook)
def update_notebook(id: str, notebook_update: NotebookUpdate, session: Session = Depends(get_session)):
    notebook = session.get(Notebook, id)
    if not notebook:
        raise HTTPException(status_code=404, detail="Notebook not found")
    
    if notebook_update.title is not None:
        notebook.title = notebook_update.title
    if notebook_update.description is not None:
        notebook.description = notebook_update.description
    if notebook_update.embedding_model is not None:
        notebook.embedding_model = notebook_update.embedding_model
    if notebook_update.use_reranking is not None:
        notebook.use_reranking = notebook_update.use_reranking
    if notebook_update.chunk_size is not None:
        notebook.chunk_size = notebook_update.chunk_size
    if notebook_update.chunk_overlap is not None:
        notebook.chunk_overlap = notebook_update.chunk_overlap
    if notebook_update.course_id is not None:
        notebook.course_id = notebook_update.course_id
        
    session.add(notebook)
    session.commit()
    session.refresh(notebook)
    return notebook

@router.get("/{id}/suggested-topics")
def get_suggested_topics(id: str, source_names: Optional[str] = None, session: Session = Depends(get_session)):
    notebook = session.get(Notebook, id)
    if not notebook:
        raise HTTPException(status_code=404, detail="Notebook not found")
    
    # Optional source filtering (source_names passed as comma-separated string)
    sources = source_names.split(",") if source_names else None
    
    return rag_service.get_suggested_topics(id, source_names=sources)

@router.delete("/{id}")
def delete_notebook(id: str, session: Session = Depends(get_session)):
    notebook = session.get(Notebook, id)
    if not notebook:
        raise HTTPException(status_code=404, detail="Notebook not found")
    
    # Delete from vector store
    chroma_store.delete_notebook_data(id)
    
    session.delete(notebook)
    session.commit()
    return {"message": "Notebook deleted"}

class CourseSyncRequest(BaseModel):
    course_id: str
    title: Optional[str] = None
    description: Optional[str] = None
    source_name: str
    content: str


@router.post("/sync-course-content")
def sync_course_content(req: CourseSyncRequest, session: Session = Depends(get_session)):
    """Ensure a course notebook exists and index lesson/course text into ChromaDB."""
    if not req.content or not req.content.strip():
        return {"synced": False, "chunks": 0}

    nb = get_or_create_course_notebook(
        session=session,
        course_id=req.course_id,
        title=req.title,
        description=req.description,
        embedding_model="deterministic",
    )

    processor = FileProcessor(chunk_size=nb.chunk_size, chunk_overlap=nb.chunk_overlap)
    raw_doc = LCDocument(
        page_content=req.content.strip(),
        metadata={"source": req.source_name, "page": 1},
    )
    chunks = processor.split_documents([raw_doc])
    dyn_store = ChromaStore(model_name=nb.embedding_model)
    dyn_store.add_documents(chunks, notebook_id=nb.id, course_id=req.course_id)

    existing_doc = session.exec(
        select(Document).where(Document.notebook_id == nb.id, Document.name == req.source_name)
    ).first()
    if not existing_doc:
        session.add(
            Document(
                name=req.source_name,
                file_url=f"lms://{req.course_id}/{req.source_name}",
                notebook_id=nb.id,
                status="indexed",
            )
        )
        session.commit()

    return {"synced": True, "notebook_id": nb.id, "chunks": len(chunks)}


@router.post("/generate-title")
def generate_title(req: TitleGenerateRequest):
    title = rag_service.generate_title(req.description)
    return {"title": title}

@router.post("/{id}/generate-description")
def generate_description(id: str, source_names: Optional[List[str]] = None, session: Session = Depends(get_session)):
    notebook = session.get(Notebook, id)
    if not notebook:
        raise HTTPException(status_code=404, detail="Notebook not found")
    
    description = rag_service.generate_description(id, source_names=source_names)
    notebook.description = description
    session.add(notebook)
    session.commit()
    session.refresh(notebook)
    return {"description": description}
