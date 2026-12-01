from getpass import getpass
from app.database import supabase

email = input("Enter your email: ").strip()
password = getpass("Enter your password: ")

try:
    result = supabase.auth.sign_in_with_password({
        "email": email,
        "password": password
    })

    print("\nLOGIN SUCCESSFUL")
    print("Email:", result.user.email)
    print("User ID:", result.user.id)

except Exception as error:
    print("\nLOGIN FAILED")
    print("Error:", error)
