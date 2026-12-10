
import json
from pathlib import Path

import faiss
import numpy as np
from sentence_transformers import SentenceTransformer


# ==========================================
# CONFIGURATION
# ==========================================

BASE_DIR = Path(__file__).resolve().parent.parent

KNOWLEDGE_DIR = BASE_DIR / "knowledge_base"
VECTOR_DIR = BASE_DIR / "vector_store"

INDEX_PATH = VECTOR_DIR / "logistics.index"
METADATA_PATH = VECTOR_DIR / "metadata.json"

MODEL_NAME = "sentence-transformers/all-MiniLM-L6-v2"

CHUNK_SIZE = 900
CHUNK_OVERLAP = 150

TOP_K = 3


# ==========================================
# INITIALIZE EMBEDDING MODEL
# ==========================================

embedding_model = SentenceTransformer(MODEL_NAME)


# ==========================================
# DOCUMENT LOADING
# ==========================================

def load_documents():

    documents = []

    for file_path in KNOWLEDGE_DIR.glob("*.txt"):

        content = file_path.read_text(
            encoding="utf-8"
        ).strip()

        if content:
            documents.append({
                "source": file_path.name,
                "content": content
            })

    return documents


# ==========================================
# TEXT CHUNKING
# ==========================================

def split_text(text: str):

    chunks = []

    start = 0

    while start < len(text):

        end = min(start + CHUNK_SIZE, len(text))

        # Prefer splitting at a paragraph or sentence boundary.
        if end < len(text):
            boundary = max(
                text.rfind("\n", start, end),
                text.rfind(". ", start, end)
            )

            if boundary > start + CHUNK_SIZE // 2:
                end = boundary + 1

        chunk = text[start:end].strip()

        if chunk:
            chunks.append(chunk)

        if end >= len(text):
            break

        start = max(end - CHUNK_OVERLAP, start + 1)

    return chunks


# ==========================================
# BUILD FAISS VECTOR DATABASE
# ==========================================

def build_vector_store():

    VECTOR_DIR.mkdir(
        parents=True,
        exist_ok=True
    )

    documents = load_documents()

    if not documents:
        raise ValueError(
            "No .txt documents found in knowledge_base."
        )

    chunks = []
    metadata = []

    for document in documents:

        document_chunks = split_text(
            document["content"]
        )

        for chunk_number, chunk in enumerate(
            document_chunks
        ):

            chunks.append(chunk)

            metadata.append({
                "source": document["source"],
                "chunk_number": chunk_number,
                "content": chunk
            })

    if not chunks:
        raise ValueError(
            "No text chunks generated from the documents."
        )

    embeddings = embedding_model.encode(
        chunks,
        convert_to_numpy=True,
        normalize_embeddings=True,
        show_progress_bar=True
    )

    embeddings = np.asarray(
        embeddings,
        dtype=np.float32
    )

    dimension = embeddings.shape[1]

    # Inner product on normalized vectors = cosine similarity.
    index = faiss.IndexFlatIP(dimension)

    index.add(embeddings)

    faiss.write_index(
        index,
        str(INDEX_PATH)
    )

    METADATA_PATH.write_text(
        json.dumps(metadata, indent=2),
        encoding="utf-8"
    )

    return {
        "documents_loaded": len(documents),
        "chunks_created": len(chunks),
        "embedding_dimension": dimension,
        "vector_count": index.ntotal
    }


# ==========================================
# LOAD EXISTING VECTOR DATABASE
# ==========================================

def load_vector_store():

    if not INDEX_PATH.exists():
        raise FileNotFoundError(
            "FAISS index not found. Build it first."
        )

    if not METADATA_PATH.exists():
        raise FileNotFoundError(
            "FAISS metadata file not found."
        )

    index = faiss.read_index(
        str(INDEX_PATH)
    )

    metadata = json.loads(
        METADATA_PATH.read_text(
            encoding="utf-8"
        )
    )

    if index.ntotal != len(metadata):
        raise ValueError(
            "FAISS index and metadata counts do not match."
        )

    return index, metadata


# ==========================================
# RETRIEVE RELEVANT SOP DOCUMENTS
# ==========================================

def retrieve_relevant_documents(
    query: str,
    top_k: int = TOP_K
):

    if not query.strip():
        raise ValueError(
            "Retrieval query cannot be empty."
        )

    index, metadata = load_vector_store()

    query_embedding = embedding_model.encode(
        [query],
        convert_to_numpy=True,
        normalize_embeddings=True
    )

    query_embedding = np.asarray(
        query_embedding,
        dtype=np.float32
    )

    scores, indices = index.search(
        query_embedding,
        min(top_k, index.ntotal)
    )

    results = []

    for score, index_position in zip(
        scores[0],
        indices[0]
    ):

        if index_position < 0:
            continue

        item = metadata[int(index_position)]

        results.append({
            "source": item["source"],
            "chunk_number": item["chunk_number"],
            "content": item["content"],
            "similarity_score": round(
                float(score), 4
            )
        })

    return results
