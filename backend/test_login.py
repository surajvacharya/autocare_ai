from getpass import getpass
from dotenv import load_dotenv
from supabase import create_client
import os

load_dotenv("../frontend/.env")

url = os.getenv("VITE_SUPABASE_URL")
key = os.getenv("VITE_SUPABASE_ANON_KEY")

if not url or not key:
    raise ValueError("Check Supabase URL and publishable key in frontend/.env")

email = input("Enter your Supabase email: ")
password = getpass("Enter your Supabase password: ")

client = create_client(url, key)
result = client.auth.sign_in_with_password({
    "email": email,
    "password": password
})

print("\nLOGIN SUCCESSFUL")
print("\nACCESS TOKEN:\n")
print(result.session.access_token)
