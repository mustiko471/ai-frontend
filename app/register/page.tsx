"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormEvent, useState } from "react";

const API_URL = process.env.NEXT_PUBLIC_AI_API_URL ?? "http://localhost:8000";

export default function RegisterPage() {
  const router = useRouter();
  const [step, setStep] = useState<"register" | "verify">("register");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [otpCode, setOtpCode] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [loading, setLoading] = useState(false);

  async function onRegister(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setSuccess("");
    setLoading(true);

    try {
      const response = await fetch(`${API_URL}/auth/register`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, email, password }),
      });

      if (!response.ok) {
        throw new Error("Register gagal, cek email/password");
      }

      setStep("verify");
      setSuccess(
        "OTP telah dikirim ke email Anda. Masukkan 6 digit OTP untuk verifikasi.",
      );
    } catch (err) {
      const message = err instanceof Error ? err.message : "Register gagal";
      setError(message);
    } finally {
      setLoading(false);
    }
  }

  async function onVerifyOtp(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setSuccess("");
    setLoading(true);

    try {
      const response = await fetch(`${API_URL}/auth/verify-otp`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, otp_code: otpCode }),
      });

      if (!response.ok) {
        throw new Error("OTP tidak valid atau sudah expired");
      }

      const data = (await response.json()) as {
        access_token: string;
        user: { id: number; name: string; email: string };
      };

      window.localStorage.setItem("academic_access_token", data.access_token);
      window.localStorage.setItem("academic_user", JSON.stringify(data.user));
      router.replace("/chat");
    } catch (err) {
      const message = err instanceof Error ? err.message : "Register gagal";
      setError(message);
    } finally {
      setLoading(false);
    }
  }

  async function resendOtp() {
    setError("");
    setSuccess("");

    try {
      const response = await fetch(`${API_URL}/auth/resend-otp`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });

      if (!response.ok) {
        throw new Error("Gagal mengirim ulang OTP");
      }

      setSuccess("OTP baru sudah dikirim ke email Anda.");
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Gagal mengirim ulang OTP";
      setError(message);
    }
  }

  return (
    <main className="auth-wrap">
      <section className="auth-card">
        <div className="auth-logo">🎓</div>
        <h1>{step === "register" ? "Register" : "Verifikasi OTP"}</h1>
        <p>
          {step === "register"
            ? "Buat akun untuk menyimpan riwayat konsultasi jurusan dan biaya kuliah."
            : "Masukkan OTP 6 digit yang telah dikirim ke email Anda."}
        </p>

        {step === "register" ? (
          <form onSubmit={onRegister} className="auth-form">
            <label>
              Nama
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
              />
            </label>

            <label>
              Email
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </label>

            <label>
              Password
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                minLength={6}
                required
              />
            </label>

            {error && <div className="auth-error">{error}</div>}
            {success && <div className="auth-success">{success}</div>}

            <button type="submit" disabled={loading}>
              {loading ? "Memproses..." : "Kirim OTP"}
            </button>
          </form>
        ) : (
          <form onSubmit={onVerifyOtp} className="auth-form">
            <label>
              Email
              <input type="email" value={email} disabled />
            </label>

            <label>
              OTP
              <input
                className="auth-otp"
                type="text"
                value={otpCode}
                onChange={(e) =>
                  setOtpCode(e.target.value.replace(/\D/g, "").slice(0, 6))
                }
                minLength={6}
                maxLength={6}
                required
              />
            </label>

            {error && <div className="auth-error">{error}</div>}
            {success && <div className="auth-success">{success}</div>}

            <button type="submit" disabled={loading}>
              {loading ? "Memproses..." : "Verifikasi & Masuk"}
            </button>

            <button
              type="button"
              onClick={resendOtp}
              className="auth-secondary-btn"
            >
              Resend OTP
            </button>
          </form>
        )}

        <p className="auth-alt">
          Sudah punya akun? <Link href="/login">Login</Link>
        </p>
      </section>
    </main>
  );
}
