
import { useState } from "react";
import { supabase } from "./lib/supabase";
import { CarFront, Mail, Lock } from "lucide-react";
import "./Login.css";

const API_URL = (import.meta.env.VITE_API_URL || "http://localhost:8000").replace(/\/$/, "");

function Login({ onLogin }) {
  const [isSignup, setIsSignup] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");
    setMessage("");
    setLoading(true);

    try {
      const endpoint = isSignup
        ? "/api/auth/signup"
        : "/api/auth/login";

      let response;
      try {
        response = await fetch(`${API_URL}${endpoint}`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email: email.trim(), password }),
        });
      } catch {
        throw new Error(`Could not reach AutoCare API at ${API_URL}. Check that the backend is running.`);
      }

      const result = await response.json().catch(() => ({}));

      if (!response.ok) {
        throw new Error(typeof result.detail === "string" ? result.detail : result.detail?.message || "Authentication failed.");
      }

      if (isSignup && !result.session) {
        setMessage(
          "Account created! Check your email to confirm your account, then log in."
        );
        setIsSignup(false);
        setPassword("");
        return;
      }

      const accessToken = result.access_token || result.session?.access_token;
      const refreshToken = result.refresh_token || result.session?.refresh_token;

      if (!accessToken || !refreshToken) {
        throw new Error("Authentication tokens were not received.");
      }

      const { data, error: sessionError } =
        await supabase.auth.setSession({
          access_token: accessToken,
          refresh_token: refreshToken,
        });

      if (sessionError) throw sessionError;

      onLogin(data.session);

    } catch (err) {
      setError(err.message || "Authentication failed.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="login-page">
      <div className="login-card">
        <div className="login-brand">
          <div className="login-logo">
            <CarFront size={30} />
          </div>
          <h1>AutoCare <span>AI</span></h1>
          <p>Smart vehicle care, made simple.</p>
        </div>

        <div className="login-heading">
          <h2>{isSignup ? "Create your account" : "Welcome back!"}</h2>
          <p>
            {isSignup
              ? "Sign up to manage your vehicles."
              : "Log in to access your vehicle dashboard."}
          </p>
        </div>

        <form onSubmit={handleSubmit}>
          <label>Email address</label>
          <div className="login-input">
            <Mail size={18} />
            <input
              type="email"
              placeholder="you@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </div>

          <label>Password</label>
          <div className="login-input">
            <Lock size={18} />
            <input
              type="password"
              placeholder="Enter your password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              minLength={6}
              required
            />
          </div>

          {error && <p className="login-error">{error}</p>}
          {message && <p className="login-message">{message}</p>}

          <button className="login-submit" type="submit" disabled={loading}>
            {loading
              ? "Please wait..."
              : isSignup
                ? "Create account"
                : "Log in"}
          </button>
        </form>

        <p className="login-switch">
          {isSignup ? "Already have an account?" : "Don't have an account?"}
          <button
            type="button"
              onClick={() => {
              setIsSignup(!isSignup);
              setError("");
              setMessage("");
            }}
          >
            {isSignup ? "Log in" : "Sign up"}
          </button>
        </p>
      </div>
    </div>
  );
}

export default Login;
