import httpx
from getpass import getpass

email = input("Email: ").strip()
password = getpass("Password: ")

try:
    response = httpx.post(
        "http://127.0.0.1:8000/api/auth/login",
        json={
            "email": email,
            "password": password
        },
        timeout=30
    )

    print("HTTP STATUS:", response.status_code)

    data = response.json()
    if response.status_code == 200:
        print("API LOGIN SUCCESSFUL")
        print("User:", data.get("user"))
        print("Access token received:", bool(data.get("access_token")))
    else:
        print("API LOGIN FAILED:", data.get("detail"))

except Exception as error:
    print("TEST ERROR:", str(error))
