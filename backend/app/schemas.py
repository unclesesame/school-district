from typing import Optional

from pydantic import BaseModel, ConfigDict


class HealthResponse(BaseModel):
    status: str
    db: bool
    redis: bool


class TownshipItem(BaseModel):
    name: str
    address_count: int


class SchoolBrief(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    level: int
    township: Optional[str] = None


class AddressDetail(BaseModel):
    id: int
    address: str
    township: Optional[str] = None
    lat: Optional[float] = None
    lng: Optional[float] = None
    primary_school: Optional[SchoolBrief] = None
    primary_community_name: Optional[str] = None
    primary_notes: Optional[str] = None
    middle_school: Optional[SchoolBrief] = None
    middle_community_name: Optional[str] = None
    middle_notes: Optional[str] = None
    is_nine_year: bool = False
    name_conflict: bool = False


class SchoolDetail(BaseModel):
    id: int
    name: str
    level: int
    township: Optional[str] = None
    address_count: int
    townships: dict[str, int]
    is_nine_year: bool = False
    notes_samples: list[str] = []


class SearchHit(BaseModel):
    type: str  # "address" | "school"
    id: int
    label: str
    sub_label: Optional[str] = None


class CompareResponse(BaseModel):
    items: list[AddressDetail]


class ShareEncodeRequest(BaseModel):
    state: dict


class ShareEncodeResponse(BaseModel):
    token: str


class ShareDecodeResponse(BaseModel):
    token: str
    state: dict


class ErrorResponse(BaseModel):
    code: str
    message: str
    detail: Optional[dict] = None
