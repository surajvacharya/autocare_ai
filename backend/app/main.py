from typing import Optional
from fastapi import FastAPI, HTTPException, Depends, status
from fastapi.security import (
    HTTPBearer,
    HTTPAuthorizationCredentials,
    APIKeyHeader
)
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field
import asyncio
import hashlib
import secrets
import json
import hmac
import ipaddress
import socket
from urllib.parse import urlparse
from app.config import API_KEY_SECRET, FRONTEND_URL
from app.database import supabase


app = FastAPI(
    title="AutoCare AI API",
    description="Vehicle Service and Maintenance Reminder System",
    version="1.0.0"
)

allowed_origins = [
    "http://localhost:5173",
    "http://127.0.0.1:5173",
]
if FRONTEND_URL and FRONTEND_URL not in allowed_origins:
    allowed_origins.append(FRONTEND_URL)

app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"]
)

security = HTTPBearer()
api_key_header = APIKeyHeader(
    name="X-API-Key",
    auto_error=False
)

# -------------------------------
# DATABASE CHECK
# -------------------------------

def get_database():
    if supabase is None:
        raise HTTPException(
            status_code=503,
            detail="Supabase database is not configured"
        )
    return supabase


# -------------------------------
# USER AUTHENTICATION
# -------------------------------

def get_current_user(
    credentials: HTTPAuthorizationCredentials = Depends(security)
):
    db = get_database()
    token = credentials.credentials

    try:
        response = db.auth.get_user(token)
        user = response.user

        if not user:
            raise HTTPException(
                status_code=401,
                detail="Invalid authentication token"
            )

        return user

    except HTTPException:
        raise
    except Exception as exc:
        print("SUPABASE AUTH ERROR:", type(exc).__name__, str(exc))

        raise HTTPException(
            status_code=401,
            detail="Authentication failed. Please log in again."
        )

# -------------------------------
# API KEY AUTHENTICATION
# -------------------------------

def get_api_key_hash(api_key: str) -> str:
    clean_key = api_key.strip()
    return hashlib.sha256(
        clean_key.encode("utf-8")
    ).hexdigest()
  


def verify_api_key(api_key: str):
    if not API_KEY_SECRET:
        raise HTTPException(
            status_code=503,
            detail="API key authentication is not configured"
        )

    key_hash = get_api_key_hash(api_key)

    try:
        result = (
            get_database()
            .table("api_keys")
            .select("id, user_id, name")
            .eq("key_hash", key_hash)
            .eq("is_active", True)
            .limit(1)
            .execute()
        )

        if not result.data:
            raise HTTPException(
                status_code=401,
                detail="Invalid or inactive API key"
            )

        return result.data[0]

    except HTTPException:
        raise
    except Exception:
        raise HTTPException(
            status_code=500,
            detail="API key verification failed"
        )
def get_api_key_user(
    api_key: Optional[str] = Depends(api_key_header)
):
    if not api_key:
        raise HTTPException(
            status_code=401,
            detail="Missing API key"
        )

    return verify_api_key(api_key)
def generate_webhook_signature(payload: str, secret: str) -> str:
    signature = hmac.new(
        secret.encode("utf-8"),
        payload.encode("utf-8"),
        hashlib.sha256
    ).hexdigest()

    return f"sha256={signature}"
def validate_webhook_url(url: str) -> bool:
    try:
        parsed = urlparse(url)

        if parsed.scheme != "https":
            return False

        if not parsed.hostname:
            return False

        if parsed.username or parsed.password:
            return False

        if parsed.port not in (None, 443):
            return False

        addresses = socket.getaddrinfo(
            parsed.hostname,
            443,
            type=socket.SOCK_STREAM
        )

        if not addresses:
            return False

        for address in addresses:
            ip = ipaddress.ip_address(address[4][0])
            if not ip.is_global:
                return False

        return True

    except (ValueError, OSError):
        return False
# -------------------------------
# VEHICLE MODELS
# -------------------------------
class APIKeyCreate(BaseModel):
    name: str = Field(..., min_length=2, max_length=50)
class WebhookCreate(BaseModel):
    url: str = Field(..., min_length=10, max_length=500)
    events: list[str] = Field(..., min_length=1)
class VehicleCreate(BaseModel):
    name: str
    registration_number: str
    brand: Optional[str] = None
    model: Optional[str] = None
    year: Optional[int] = None
    fuel_type: Optional[str] = None
    current_km: int = Field(default=0, ge=0)


class VehicleUpdate(BaseModel):
    name: Optional[str] = None
    registration_number: Optional[str] = None
    brand: Optional[str] = None
    model: Optional[str] = None
    year: Optional[int] = None
    fuel_type: Optional[str] = None
    current_km: Optional[int] = Field(default=None, ge=0)


# -------------------------------
# BASIC ROUTES
# -------------------------------

@app.get("/")
def root():
    return {
        "message": "Welcome to AutoCare AI",
        "status": "running"
    }


@app.get("/health")
def health():
    return {"status": "ok"}
class LoginRequest(BaseModel):
    email: str
    password: str = Field(..., min_length=6)


class SignupRequest(BaseModel):
    email: str
    password: str = Field(..., min_length=6)


@app.post("/api/auth/signup")
def signup(data: SignupRequest):
    db = get_database()

    try:
        response = db.auth.sign_up({
            "email": data.email,
            "password": data.password
        })

        return {
            "success": True,
            "message": "Account created. Check your email if confirmation is required.",
            "user": {
                "id": response.user.id,
                "email": response.user.email
            } if response.user else None,
            "session": {
                "access_token": response.session.access_token,
                "refresh_token": response.session.refresh_token
            } if response.session else None
        }

    except Exception:
        raise HTTPException(
            status_code=400,
            detail="Signup failed. Check your details or try logging in."
        )


@app.post("/api/auth/login")
def login(data: LoginRequest):
    db = get_database()

    try:
        response = db.auth.sign_in_with_password({
            "email": data.email.strip(),
            "password": data.password
        })

        if not response.user or not response.session:
            raise HTTPException(
                status_code=401,
                detail="Login failed. Check email confirmation."
            )

        return {
            "success": True,
            "message": "Login successful",
            "access_token": response.session.access_token,
            "refresh_token": response.session.refresh_token,
            "token_type": "bearer",
            "user": {
                "id": response.user.id,
                "email": response.user.email
            }
        }

    except HTTPException:
        raise

    except Exception as error:
        print("LOGIN ERROR:", repr(error))

        raise HTTPException(
            status_code=401,
            detail="Supabase authentication failed. Check backend terminal."
        )

# -------------------------------
# VEHICLE: CREATE
# -------------------------------

@app.post("/api/vehicles", status_code=status.HTTP_201_CREATED)
async def create_vehicle(
    vehicle: VehicleCreate,
    user=Depends(get_current_user),
    db=Depends(get_database)
):
    try:
        data = vehicle.dict(exclude_none=True)
        data["user_id"] = user.id

        result = db.table("vehicles").insert(data).execute()

        if not result.data:
            raise HTTPException(
                status_code=500,
                detail="Vehicle could not be created"
            )

        vehicle_data = result.data[0]

        await dispatch_webhook_event(
            user.id,
            "vehicle.created",
            vehicle_data
        )

        return {
            "message": "Vehicle added successfully",
            "vehicle": vehicle_data
        }

    except HTTPException:
        raise
    except Exception:
        raise HTTPException(
            status_code=500,
            detail="Unable to add vehicle"
        )


# -------------------------------
# VEHICLE: READ ALL
# -------------------------------

@app.get("/api/vehicles")
def get_vehicles(
    user=Depends(get_current_user),
    db=Depends(get_database)
):
    try:
        result = (
            db.table("vehicles")
            .select("*")
            .eq("user_id", user.id)
            .order("created_at", desc=True)
            .execute()
        )

        return {
            "vehicles": result.data or [],
            "count": len(result.data or [])
        }

    except Exception:
        raise HTTPException(
            status_code=500,
            detail="Unable to fetch vehicles"
        )


# -------------------------------
# VEHICLE: READ ONE
# -------------------------------

@app.get("/api/vehicles/{vehicle_id}")
def get_vehicle(
    vehicle_id: str,
    user=Depends(get_current_user),
    db=Depends(get_database)
):
    try:
        result = (
            db.table("vehicles")
            .select("*")
            .eq("id", vehicle_id)
            .eq("user_id", user.id)
            .execute()
        )

        if not result.data:
            raise HTTPException(
                status_code=404,
                detail="Vehicle not found"
            )

        return {"vehicle": result.data[0]}

    except HTTPException:
        raise
    except Exception:
        raise HTTPException(
            status_code=500,
            detail="Unable to fetch vehicle"
        )


# -------------------------------
# VEHICLE: UPDATE
# -------------------------------

@app.put("/api/vehicles/{vehicle_id}")

@app.put("/api/vehicles/{vehicle_id}")
async def update_vehicle(
    vehicle_id: str,
    vehicle: VehicleUpdate,
    user=Depends(get_current_user),
    db=Depends(get_database)
):
    try:
        data = vehicle.dict(exclude_unset=True)

        if not data:
            raise HTTPException(
                status_code=400,
                detail="No update fields provided"
            )

        result = (
            db.table("vehicles")
            .update(data)
            .eq("id", vehicle_id)
            .eq("user_id", user.id)
            .execute()
        )

        if not result.data:
            raise HTTPException(
                status_code=404,
                detail="Vehicle not found"
            )

        vehicle_data = result.data[0]

        await dispatch_webhook_event(
            user.id,
            "vehicle.updated",
            vehicle_data
        )

        return {
            "message": "Vehicle updated successfully",
            "vehicle": vehicle_data
        }

    except HTTPException:
        raise
    except Exception:
        raise HTTPException(
            status_code=500,
            detail="Unable to update vehicle"
        )


# -------------------------------
# VEHICLE: DELETE
# -------------------------------

@app.delete("/api/vehicles/{vehicle_id}")

@app.delete("/api/vehicles/{vehicle_id}")
async def delete_vehicle(
    vehicle_id: str,
    user=Depends(get_current_user),
    db=Depends(get_database)
):
    try:
        # Get vehicle details before deletion
        existing = (
            db.table("vehicles")
            .select("*")
            .eq("id", vehicle_id)
            .eq("user_id", user.id)
            .execute()
        )

        if not existing.data:
            raise HTTPException(
                status_code=404,
                detail="Vehicle not found"
            )

        vehicle_data = existing.data[0]

        result = (
            db.table("vehicles")
            .delete()
            .eq("id", vehicle_id)
            .eq("user_id", user.id)
            .execute()
        )

        if not result.data:
            raise HTTPException(
                status_code=404,
                detail="Vehicle not found"
            )

        await dispatch_webhook_event(
            user.id,
            "vehicle.deleted",
            vehicle_data
        )

        return {
            "message": "Vehicle deleted successfully"
        }

    except HTTPException:
        raise
    except Exception:
        raise HTTPException(
            status_code=500,
            detail="Unable to delete vehicle"
        )


# ==========================================
# SERVICE HISTORY API
# ==========================================

from datetime import date
from fastapi.encoders import jsonable_encoder


# Service record input model

class ServiceRecordCreate(BaseModel):
    vehicle_id: str
    service_type: str
    service_date: date
    cost: float = Field(default=0, ge=0)
    odometer_km: int = Field(default=0, ge=0)
    notes: Optional[str] = None
    next_service_date: Optional[date] = None
    next_service_km: Optional[int] = Field(default=None, ge=0)


class ServiceRecordUpdate(BaseModel):
    service_type: Optional[str] = None
    service_date: Optional[date] = None
    cost: Optional[float] = Field(default=None, ge=0)
    odometer_km: Optional[int] = Field(default=None, ge=0)
    notes: Optional[str] = None
    next_service_date: Optional[date] = None
    next_service_km: Optional[int] = Field(default=None, ge=0)

# GET ALL SERVICE RECORDS

@app.get("/api/service-records")
def get_service_records(
    user=Depends(get_current_user),
    db=Depends(get_database)
):
    try:
        result = (
            db.table("service_records")
            .select("*")
            .eq("user_id", user.id)
            .order("created_at", desc=True)
            .execute()
        )

        return {
            "success": True,
            "total": len(result.data or []),
            "records": result.data or []
        }

    except Exception:
        raise HTTPException(
            status_code=500,
            detail="Unable to fetch service records"
        )


# GET SINGLE SERVICE RECORD

@app.get("/api/service-records/{record_id}")
def get_service_record(
    record_id: str,
    user=Depends(get_current_user),
    db=Depends(get_database)
):
    try:
        result = (
            db.table("service_records")
            .select("*")
            .eq("id", record_id)
            .eq("user_id", user.id)
            .limit(1)
            .execute()
        )

        if not result.data:
            raise HTTPException(
                status_code=404,
                detail="Service record not found"
            )

        return result.data[0]

    except HTTPException:
        raise

    except Exception:
        raise HTTPException(
            status_code=500,
            detail="Unable to fetch service record"
        )
# CREATE SERVICE RECORD

@app.post("/api/service-records", status_code=201)
async def create_service_record(
    record: ServiceRecordCreate,
    user=Depends(get_current_user),
    db=Depends(get_database)
):
    try:
        vehicle = (
            db.table("vehicles")
            .select("id")
            .eq("id", record.vehicle_id)
            .eq("user_id", user.id)
            .execute()
        )

        if not vehicle.data:
            raise HTTPException(
                status_code=404,
                detail="Vehicle not found"
            )

        data = jsonable_encoder(record)
        data["user_id"] = user.id

        result = (
            db.table("service_records")
            .insert(data)
            .execute()
        )

        if not result.data:
            raise HTTPException(
                status_code=500,
                detail="Service record could not be created"
            )

        service_data = result.data[0]

        await dispatch_webhook_event(
            user.id,
            "service.created",
            service_data
        )

        return {
            "message": "Service record added successfully",
            "service_record": service_data
        }

    except HTTPException:
        raise
    except Exception:
        raise HTTPException(
            status_code=500,
            detail="Unable to create service record"
        )


# ==========================================
# GEMINI AI MAINTENANCE ADVISOR
# ==========================================

import httpx
from app.config import GEMINI_API_KEY, GEMINI_MODEL


class MaintenanceAdviceRequest(BaseModel):
    vehicle_name: str = Field(..., min_length=1, max_length=100)
    brand: str = Field(..., min_length=1, max_length=100)
    model: str = Field(..., min_length=1, max_length=100)
    year: int = Field(..., ge=1900, le=2100)
    fuel_type: str = Field(..., min_length=1, max_length=50)
    current_km: int = Field(..., ge=0)
    question: str = Field(..., min_length=3, max_length=1000)


@app.post("/api/ai/maintenance-advice")
async def maintenance_advice(
    request: MaintenanceAdviceRequest,
    user=Depends(get_current_user)
):
    if not GEMINI_API_KEY:
        raise HTTPException(
            status_code=503,
            detail="Gemini API key is not configured"
        )

    prompt = f"""
You are AutoCare AI, a helpful vehicle maintenance assistant.

Vehicle details:
Name: {request.vehicle_name}
Brand: {request.brand}
Model: {request.model}
Year: {request.year}
Fuel type: {request.fuel_type}
Current odometer: {request.current_km} km

User question:
{request.question}

Give practical, clear maintenance advice.
Use numbered steps where useful.
Do not invent vehicle-specific service intervals.
If exact intervals are needed, advise checking the manufacturer's manual.
Mention when a qualified mechanic should inspect the vehicle.
"""

    url = (
        f"https://generativelanguage.googleapis.com/v1beta/"
        f"models/{GEMINI_MODEL}:generateContent"
    )

    payload = {
        "contents": [
            {
                "parts": [{"text": prompt}]
            }
        ]
    }

    try:
        async with httpx.AsyncClient(timeout=45.0) as client:
            for attempt in range(4):
                response = await client.post(
                    url,
                    headers={"x-goog-api-key": GEMINI_API_KEY},
                    json=payload
                )

                if response.status_code == 200:
                    break

                if response.status_code not in (408, 429, 500, 502, 503, 504):
                    break

                if attempt < 3:
                    await asyncio.sleep(2 ** (attempt + 1))

        if response.status_code != 200:
            raise HTTPException(
                status_code=502,
                detail=f"Gemini API request failed with HTTP {response.status_code}. Please try again later."
            )

        result = response.json()

        advice = (
            result.get("candidates", [{}])[0]
            .get("content", {})
            .get("parts", [{}])[0]
            .get("text")
        )

        if not advice:
            raise HTTPException(
                status_code=502,
                detail="Gemini returned an empty response"
            )

        return {
            "success": True,
            "vehicle": request.vehicle_name,
            "model": GEMINI_MODEL,
            "advice": advice
        }

    except HTTPException:
        raise

    except httpx.TimeoutException:
        raise HTTPException(
            status_code=504,
            detail="Gemini request timed out"
        )

    except Exception:
        raise HTTPException(
            status_code=502,
            detail="Unable to contact Gemini AI"
        )

# -------------------------------
# API KEY CREATION
# -------------------------------

@app.post("/api/keys", status_code=201)
def create_api_key(
    request: APIKeyCreate,
    user=Depends(get_current_user)
):
    db = get_database()

    # Generate a secure random API key
    api_key = "ac_" + secrets.token_urlsafe(32)

    # Store only its SHA-256 hash
    key_hash = get_api_key_hash(api_key)

    try:
        result = db.table("api_keys").insert({
            "user_id": user.id,
            "name": request.name,
            "key_hash": key_hash,
            "is_active": True
        }).execute()

        return {
            "success": True,
            "message": "API key created successfully",
            "api_key": api_key,
            "key_id": result.data[0]["id"]
        }

    except Exception:
        raise HTTPException(
            status_code=500,
            detail="Unable to create API key"
        )

    # -------------------------------
# LIST API KEYS
# -------------------------------

@app.get("/api/keys")
def list_api_keys(
    user=Depends(get_current_user)
):
    try:
        result = (
            get_database()
            .table("api_keys")
            .select("id, name, is_active, created_at")
            .eq("user_id", user.id)
            .order("created_at", desc=True)
            .execute()
        )

        return {
            "success": True,
            "api_keys": result.data
        }

    except Exception:
        raise HTTPException(
            status_code=500,
            detail="Unable to retrieve API keys"
        )

    # -------------------------------
# REVOKE API KEY
# -------------------------------

@app.delete("/api/keys/{key_id}")
def revoke_api_key(
    key_id: str,
    user=Depends(get_current_user)
):
    try:
        result = (
            get_database()
            .table("api_keys")
            .update({"is_active": False})
            .eq("id", key_id)
            .eq("user_id", user.id)
            .execute()
        )

        if not result.data:
            raise HTTPException(
                status_code=404,
                detail="API key not found"
            )

        return {
            "success": True,
            "message": "API key revoked successfully"
        }

    except HTTPException:
        raise
    except Exception:
        raise HTTPException(
            status_code=500,
            detail="Unable to revoke API key"
        )

    # -------------------------------
# EXTERNAL API - LIST VEHICLES
# -------------------------------

@app.get("/api/external/vehicles")
def external_list_vehicles(
    api_user=Depends(get_api_key_user)
):
    try:
        result = (
            get_database()
            .table("vehicles")
            .select("*")
            .eq("user_id", api_user["user_id"])
            .execute()
        )

        return {
            "success": True,
            "vehicles": result.data
        }

    except Exception:
        raise HTTPException(
            status_code=500,
            detail="Unable to retrieve vehicles"
        )
@app.post("/api/webhooks", status_code=201)
def create_webhook(
    request: WebhookCreate,
    user=Depends(get_current_user)
):
    db = get_database()

    allowed_events = [
        "vehicle.created",
        "vehicle.updated",
        "vehicle.deleted",
        "service.created",
        "reminder.created",
        "reminder.completed"
    ]

    invalid_events = [
        event for event in request.events
        if event not in allowed_events
    ]

    if invalid_events:
        raise HTTPException(
            status_code=400,
            detail={
                "message": "Invalid webhook events",
                "invalid_events": invalid_events
            }
        )

    if not validate_webhook_url(request.url):
       raise HTTPException(
            status_code=400,
            detail="Invalid or unsafe webhook URL"
       )

    webhook_secret = secrets.token_urlsafe(32)

    try:
        result = db.table("webhooks").insert({
            "user_id": user.id,
            "url": request.url,
            "events": request.events,
            "secret": webhook_secret,
            "is_active": True
        }).execute()

        return {
            "success": True,
            "message": "Webhook registered successfully",
            "webhook": {
                "id": result.data[0]["id"],
                "url": result.data[0]["url"],
                "events": result.data[0]["events"],
                "secret": webhook_secret
            }
        }

    except Exception:
        raise HTTPException(
            status_code=500,
            detail="Unable to register webhook"
        )
@app.get("/api/webhooks")
def list_webhooks(
    user=Depends(get_current_user)
):
    db = get_database()

    try:
        result = (
            db.table("webhooks")
            .select("id, url, events, is_active, created_at")
            .eq("user_id", user.id)
            .execute()
        )

        return {
            "success": True,
            "webhooks": result.data
        }

    except Exception:
        raise HTTPException(
            status_code=500,
            detail="Unable to retrieve webhooks"
        )
@app.delete("/api/webhooks/{webhook_id}")
def deactivate_webhook(
    webhook_id: str,
    user=Depends(get_current_user)
):
    db = get_database()

    try:
        result = (
            db.table("webhooks")
            .update({"is_active": False})
            .eq("id", webhook_id)
            .eq("user_id", user.id)
            .execute()
        )

        if not result.data:
            raise HTTPException(
                status_code=404,
                detail="Webhook not found"
            )

        return {
            "success": True,
            "message": "Webhook deactivated successfully"
        }

    except HTTPException:
        raise
    except Exception:
        raise HTTPException(
            status_code=500,
            detail="Unable to deactivate webhook"
        )
async def deliver_webhook(
    webhook: dict,
    event: str,
    data: dict
):
    db = get_database()

    payload = json.dumps({
        "event": event,
        "data": data
    }, separators=(",", ":"))

    signature = generate_webhook_signature(
        payload,
        webhook["secret"]
    )

    status_code = None
    response_body = ""

    try:
        async with httpx.AsyncClient(
            timeout=10.0,
            follow_redirects=False
        ) as client:

            response = await client.post(
                webhook["url"],
                content=payload,
                headers={
                    "Content-Type": "application/json",
                    "X-AutoCare-Signature": signature
                }
            )

            status_code = response.status_code
            response_body = response.text[:1000]

        success = 200 <= status_code < 300

    except Exception as error:
        success = False
        response_body = str(error)[:1000]

    try:
        db.table("webhook_logs").insert({
            "user_id": webhook["user_id"],
            "webhook_id": webhook["id"],
            "event": event,
            "status_code": status_code,
            "success": success,
            "response_body": response_body
        }).execute()

    except Exception:
        pass

    return success
@app.get("/api/webhook-logs")
def get_webhook_logs(
    user=Depends(get_current_user)
):
    db = get_database()

    try:
        result = (
            db.table("webhook_logs")
            .select(
                "id, webhook_id, event, status_code, "
                "success, response_body, created_at"
            )
            .eq("user_id", user.id)
            .order("created_at", desc=True)
            .limit(100)
            .execute()
        )

        return {
            "success": True,
            "total": len(result.data),
            "logs": result.data
        }

    except Exception:
        raise HTTPException(
            status_code=500,
            detail="Unable to retrieve webhook logs"
        )
async def dispatch_webhook_event(
    user_id: str,
    event: str,
    data: dict
):
    db = get_database()

    try:
        result = (
            db.table("webhooks")
            .select("id, user_id, url, events, secret")
            .eq("user_id", user_id)
            .eq("is_active", True)
            .contains("events", [event])
            .execute()
        )

        for webhook in result.data:
            if not validate_webhook_url(webhook["url"]):
                continue

            await deliver_webhook(
                webhook,
                event,
                data
            )

    except Exception as error:
        print("Webhook dispatch error:", str(error))


# ==========================================
# REMINDERS API
# ==========================================

class ReminderCreate(BaseModel):
    vehicle_id: str
    title: str
    due_date: Optional[date] = None
    due_km: Optional[int] = Field(default=None, ge=0)
    notes: Optional[str] = None


class ReminderUpdate(BaseModel):
    title: Optional[str] = None
    due_date: Optional[date] = None
    due_km: Optional[int] = Field(default=None, ge=0)
    notes: Optional[str] = None
    is_completed: Optional[bool] = None


@app.post("/api/reminders", status_code=201)
async def create_reminder(
    reminder: ReminderCreate,
    user=Depends(get_current_user)
):
    db = get_database()

    try:
        vehicle = (
            db.table("vehicles")
            .select("id")
            .eq("id", reminder.vehicle_id)
            .eq("user_id", user.id)
            .execute()
        )

        if not vehicle.data:
            raise HTTPException(status_code=404, detail="Vehicle not found")

        data = jsonable_encoder(reminder)
        data["user_id"] = user.id
        data["is_completed"] = False

        result = db.table("reminders").insert(data).execute()

        if not result.data:
            raise HTTPException(status_code=500, detail="Reminder could not be created")

        reminder_data = result.data[0]

        await dispatch_webhook_event(
            user.id,
            "reminder.created",
            reminder_data
        )

        return {
            "message": "Reminder created successfully",
            "data": reminder_data
        }

    except HTTPException:
        raise
    except Exception:
        raise HTTPException(status_code=500, detail="Unable to create reminder")


@app.get("/api/reminders")
def get_reminders(user=Depends(get_current_user)):
    db = get_database()

    try:
        result = (
            db.table("reminders")
            .select("*")
            .eq("user_id", user.id)
            .order("created_at", desc=True)
            .execute()
        )
        return result.data or []

    except Exception:
        raise HTTPException(status_code=500, detail="Unable to fetch reminders")


@app.get("/api/reminders/{reminder_id}")
def get_reminder(
    reminder_id: str,
    user=Depends(get_current_user)
):
    db = get_database()

    try:
        result = (
            db.table("reminders")
            .select("*")
            .eq("id", reminder_id)
            .eq("user_id", user.id)
            .execute()
        )

        if not result.data:
            raise HTTPException(status_code=404, detail="Reminder not found")

        return result.data[0]

    except HTTPException:
        raise
    except Exception:
        raise HTTPException(status_code=500, detail="Unable to fetch reminder")


@app.put("/api/reminders/{reminder_id}")

@app.put("/api/reminders/{reminder_id}")
async def update_reminder(
    reminder_id: str,
    reminder: ReminderUpdate,
    user=Depends(get_current_user)
):
    db = get_database()

    try:
        # Get the existing reminder
        existing = (
            db.table("reminders")
            .select("*")
            .eq("id", reminder_id)
            .eq("user_id", user.id)
            .execute()
        )

        if not existing.data:
            raise HTTPException(
                status_code=404,
                detail="Reminder not found"
            )

        old_reminder = existing.data[0]

        data = jsonable_encoder(
            reminder.dict(exclude_unset=True)
        )

        if not data:
            raise HTTPException(
                status_code=400,
                detail="No fields provided"
            )

        result = (
            db.table("reminders")
            .update(data)
            .eq("id", reminder_id)
            .eq("user_id", user.id)
            .execute()
        )

        if not result.data:
            raise HTTPException(
                status_code=404,
                detail="Reminder not found"
            )

        updated_reminder = result.data[0]

        # Trigger webhook only when completion changes to true
        if (
            old_reminder.get("is_completed") is not True
            and updated_reminder.get("is_completed") is True
        ):
            await dispatch_webhook_event(
                user.id,
                "reminder.completed",
                updated_reminder
            )

        return {
            "message": "Reminder updated successfully",
            "data": updated_reminder
        }

    except HTTPException:
        raise
    except Exception:
        raise HTTPException(
            status_code=500,
            detail="Unable to update reminder"
        )
