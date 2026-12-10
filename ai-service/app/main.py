from typing import Optional

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field
from starlette.concurrency import run_in_threadpool

from app.graph import run_investigation


app = FastAPI(
    title="LogiPilot AI Service",
    description="RAG-powered LangGraph Logistics Investigation Agent",
    version="4.0.0"
)


# --------------------------------------------------
# 1. CORS CONFIGURATION
# --------------------------------------------------

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# --------------------------------------------------
# 2. REQUEST MODEL
# --------------------------------------------------

class InvestigationRequest(BaseModel):
    shipment_id: str = Field(min_length=1)
    issue: str = Field(min_length=1)
    description: str = Field(min_length=1)
    current_location: str = Field(min_length=1)


# --------------------------------------------------
# 3. RESPONSE MODELS
# --------------------------------------------------

class RetrievedEvidence(BaseModel):
    source: str
    chunk_number: int
    similarity_score: float
    content: str


class SupportingEvidence(BaseModel):
    source: str
    chunk_number: int
    similarity_score: float
    excerpt: str


class RecommendationEvidence(BaseModel):
    recommendation: str
    supporting_evidence: list[SupportingEvidence] = Field(default_factory=list)
    evidence_status: str


class InvestigationResponse(BaseModel):
    shipment_id: str

    # Investigation results
    root_cause: str
    investigation: str
    recommended_actions: str

    # Retrieved knowledge sources and exact evidence
    retrieved_sources: list[str]
    retrieved_evidence: list[RetrievedEvidence]

    # Recommendation-to-SOP traceability
    recommendation_evidence: list[RecommendationEvidence] = Field(
        default_factory=list
    )

    # Deterministic shipment validation
    shipment_status: str
    estimated_delivery: str
    is_overdue: bool
    overdue_hours: Optional[float] = None
    severity: str
    validation_status: str
    validation_message: str


# --------------------------------------------------
# 4. HOME ENDPOINT
# --------------------------------------------------

@app.get("/")
def home():
    return {
        "success": True,
        "service": "LogiPilot AI",
        "status": "running",
        "version": "4.0.0",
        "architecture": (
            "FastAPI + LangGraph + FAISS RAG + Ollama"
        )
    }


# --------------------------------------------------
# 5. HEALTH CHECK
# --------------------------------------------------

@app.get("/health")
def health():
    return {
        "success": True,
        "service": "LogiPilot AI",
        "model": "llama3.2",
        "agent": "LangGraph",
        "retrieval": "FAISS",
        "validation": "Deterministic Python validation",
        "status": "healthy"
    }


# --------------------------------------------------
# 6. SHIPMENT INVESTIGATION ENDPOINT
# --------------------------------------------------

@app.post(
    "/investigate",
    response_model=InvestigationResponse
)
async def investigate_shipment(
    request: InvestigationRequest
):
    try:

        result = await run_in_threadpool(
            run_investigation,
            request.shipment_id,
            request.issue,
            request.description,
            request.current_location
        )

        return InvestigationResponse(
            shipment_id=result["shipment_id"],

            # Investigation results
            root_cause=result["root_cause"],
            investigation=result["shipment_analysis"],
            recommended_actions=result["recommendations"],

            # Retrieved knowledge sources and exact evidence
            retrieved_sources=result.get(
                "retrieved_sources", []
            ),
            retrieved_evidence=result.get(
                "retrieved_evidence", []
            ),

            # Recommendation-to-SOP traceability
            recommendation_evidence=result.get(
                "recommendation_evidence", []
            ),

            # Deterministic validation results
            shipment_status=result.get(
                "shipment_status", "Unknown"
            ),
            estimated_delivery=result.get(
                "estimated_delivery", ""
            ),
            is_overdue=result.get(
                "is_overdue", False
            ),
            overdue_hours=result.get(
                "overdue_hours"
            ),
            severity=result.get(
                "severity", "Not applicable"
            ),
            validation_status=result.get(
                "validation_status", "unknown"
            ),
            validation_message=result.get(
                "validation_message", ""
            )
        )

    except Exception as error:

        print(
            f"Investigation error: {error}"
        )

        raise HTTPException(
            status_code=500,
            detail=(
                "Shipment investigation failed. "
                "Check the AI service terminal."
            )
        )
