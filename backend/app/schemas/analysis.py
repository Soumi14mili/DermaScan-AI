from datetime import datetime
from typing import Any, Dict, List, Optional
from pydantic import BaseModel


class QualityCheckOut(BaseModel):
    key: str
    label: str
    status: str
    value: str
    detail: str


class QualityReportOut(BaseModel):
    score: int
    passed: bool
    faceDetected: bool
    detector: str
    checks: List[QualityCheckOut]


class RegionBoxOut(BaseModel):
    x: float
    y: float
    w: float
    h: float


class QualityValidationResponse(BaseModel):
    quality: QualityReportOut
    faceBox: Optional[RegionBoxOut] = None
    landmarks: List[List[float]]
    regions: Dict[str, RegionBoxOut]


class RegionResultOut(BaseModel):
    key: str
    label: str
    box: Optional[RegionBoxOut] = None
    scores: Dict[str, int]
    health: int
    note: str


class DetectionBoxOut(BaseModel):
    label: str
    confidence: float
    bbox: List[float]


class ScanOut(BaseModel):
    id: str
    userId: str
    createdAt: datetime
    image: Optional[str] = None
    imageRetained: bool
    source: str
    quality: QualityReportOut
    overall: int
    concerns: Dict[str, int]
    confidenceScores: Dict[str, float]
    confidence: float
    regions: List[RegionResultOut]
    detections: List[DetectionBoxOut]
    modelVersion: str
    modelConfigured: bool
    disclaimer: str


class ScanHistoryResponse(BaseModel):
    scans: List[ScanOut]
