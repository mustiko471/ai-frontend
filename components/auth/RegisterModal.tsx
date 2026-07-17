"use client";

import { useRouter } from "next/navigation";
import { FormEvent, useState } from "react";

const API_URL = process.env.NEXT_PUBLIC_AI_API_URL ?? "http://localhost:8000";

type RegisterModalProps = {
  open: boolean;
  onClose: () => void;
  onSwitchToLogin: () => void;
};

export default function RegisterModal({ open, onClose, onSwitchToLogin }: RegisterModalProps) {
  const router = useRouter();
  const [step, setStep] = useState<"register" | "verify">("register");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [otpCode, setOtpCode] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [loading, setLoading] = useState(false);

  if (!open) {
    return null;
  }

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
    <div className="auth-modal-overlay auth-modal-enter" onClick={onClose}>
      <div
        className="auth-card auth-card-modal auth-card-register"
        onClick={(e) => e.stopPropagation()}
      >
        <button type="button" className="modal-close" onClick={onClose}>
          <span aria-hidden="true">×</span>
          <span className="sr-only">Tutup</span>
        </button>
        <div className="auth-brand-mark" aria-hidden="true">A</div>
        <div className="auth-heading" key={step}>
          <span className="auth-eyebrow">
            {step === "register" ? "Mulai perjalanan Anda" : "Satu langkah lagi"}
          </span>
          <h1>{step === "register" ? "Buat akun baru" : "Verifikasi email"}</h1>
          <p>
            {step === "register"
              ? "Simpan riwayat konsultasi jurusan dan informasi biaya kuliah Anda."
              : `Masukkan 6 digit kode yang kami kirim ke ${email}.`}
          </p>
        </div>

        {step === "register" ? (
          <form onSubmit={onRegister} className="auth-form">
            <label>
              Nama
              <input
                type="text"
                autoComplete="name"
                placeholder="Nama lengkap"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
              />
            </label>

            <label>
              Email
              <input
                type="email"
                autoComplete="email"
                placeholder="nama@email.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </label>

            <label>
              Password
              <input
                type="password"
                autoComplete="new-password"
                placeholder="Minimal 6 karakter"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                minLength={6}
                required
              />
            </label>

            {error && <div className="auth-error" role="alert">{error}</div>}
            {success && <div className="auth-success">{success}</div>}

            <button
              type="submit"
              className="auth-submit-btn"
              disabled={loading}
            >
              {loading ? <span className="auth-loading">Memproses</span> : "Lanjutkan"}
            </button>
          </form>
        ) : (
          <form onSubmit={onVerifyOtp} className="auth-form auth-form-step">
            <label>
              Kode verifikasi
              <input
                className="auth-otp"
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                placeholder="000000"
                value={otpCode}
                onChange={(e) =>
                  setOtpCode(e.target.value.replace(/\D/g, "").slice(0, 6))
                }
                minLength={6}
                maxLength={6}
                required
              />
            </label>

            {error && <div className="auth-error" role="alert">{error}</div>}
            {success && <div className="auth-success">{success}</div>}

            <button
              type="submit"
              disabled={loading}
              className="auth-submit-btn"
            >
              {loading ? <span className="auth-loading">Memproses</span> : "Verifikasi & masuk"}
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

        <div className="auth-divider"><span>Sudah punya akun?</span></div>
        <button
          type="button"
          className="auth-switch-btn"
          onClick={onSwitchToLogin}
        >
          Masuk ke akun
          <span aria-hidden="true">←</span>
        </button>
      </div>
    </div>
  );
}
