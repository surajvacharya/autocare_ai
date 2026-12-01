import asyncio
import httpx
from app.config import GEMINI_API_KEY, GEMINI_MODEL

async def test():
    print("API key configured:", bool(GEMINI_API_KEY))
    print("Model:", GEMINI_MODEL)

    url = (
        "https://generativelanguage.googleapis.com/v1beta/"
        f"models/{GEMINI_MODEL}:generateContent"
    )

    async with httpx.AsyncClient(timeout=30) as client:
        response = await client.post(
            url,
            headers={"x-goog-api-key": GEMINI_API_KEY},
            json={
                "contents": [
                    {"parts": [{"text": "Reply with OK only."}]}
                ]
            }
        )

    print("HTTP status:", response.status_code)
    try:
        data = response.json()
        if response.status_code == 200:
            print("Gemini response:", data["candidates"][0]["content"]["parts"][0]["text"])
        else:
            print("Google error:", data.get("error", {}).get("message", "Unknown error"))
            print("Error status:", data.get("error", {}).get("status", "Unknown"))
    except ValueError:
        print("Response was not JSON.")

asyncio.run(test())
