"""FastAPI backend for the Expense Classifier demo app."""

from __future__ import annotations

from contextlib import asynccontextmanager
import os

from fastapi import FastAPI, HTTPException, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from backend.schemas import HealthResponse, PredictRequest, PredictResponse
from backend.service import ExpenseClassifierService

service = ExpenseClassifierService()


@asynccontextmanager
async def lifespan(app: FastAPI):
    try:
        service.load()
    except FileNotFoundError:
        # Allow app to start so /health reports model_loaded=False clearly
        pass
    yield


app = FastAPI(
    title="Expense Classifier API",
    version="1.0.0",
    description="Predicts the category of short Indian-context expense notes with word influence scores.",
    lifespan=lifespan,
)

default_origins = [
    "http://localhost:5173",
    "http://127.0.0.1:5173",
    "http://localhost:4173",
    "http://127.0.0.1:4173",
    "https://classification-expense-18m3.vercel.app",
]
extra_origins = [o.strip().rstrip("/") for o in os.getenv("CORS_ORIGINS", "").split(",") if o.strip()]

app.add_middleware(
    CORSMiddleware,
    allow_origins=list(dict.fromkeys(default_origins + extra_origins)),
    allow_credentials=False,
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["Content-Type"],
)


@app.exception_handler(RequestValidationError)
async def validation_exception_handler(request: Request, exc: RequestValidationError):
    messages = []
    for err in exc.errors():
        msg = err.get("msg", "Invalid input.")
        # Strip Pydantic's "Value error, " prefix for friendlier UI errors
        if msg.startswith("Value error, "):
            msg = msg[len("Value error, ") :]
        messages.append(msg)
    return JSONResponse(
        status_code=422,
        content={"error": "validation_error", "detail": " ".join(messages)},
    )


@app.exception_handler(Exception)
async def generic_exception_handler(request: Request, exc: Exception):
    return JSONResponse(
        status_code=500,
        content={"error": "internal_error", "detail": "Something went wrong while processing your request."},
    )


@app.get("/health", response_model=HealthResponse)
def health() -> HealthResponse:
    if not service.is_loaded:
        raise HTTPException(
            status_code=503,
            detail="Model artifact is not loaded. Run `python -m ml.train` first.",
        )
    return HealthResponse(
        status="ok",
        model_loaded=True,
        model_name=service.model_name,
        categories=service.classes,
        confidence_threshold=service.threshold,
    )


@app.get("/metrics")
def metrics():
    if not service.is_loaded:
        raise HTTPException(
            status_code=503,
            detail="Metrics are unavailable because the model has not been trained yet.",
        )
    return service.get_metrics_payload()


@app.post("/predict", response_model=PredictResponse)
def predict(payload: PredictRequest) -> PredictResponse:
    if not service.is_loaded:
        raise HTTPException(
            status_code=503,
            detail="Model artifact is not loaded. Run `python -m ml.train` first.",
        )
    return service.predict(payload.text)
