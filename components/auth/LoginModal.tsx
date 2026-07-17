"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";

type LoginModalProps = {
  open: boolean;
  onClose: () => void;
  onSwitchToRegister: () => void;
};

const API_URL = process.env.NEXT_PUBLIC_AI_API_URL ?? "http://localhost:8000";

export default function LoginModal({
  open,
  onClose,
  onSwitchToRegister,
}: LoginModalProps) {
  const router = useRouter();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  if (!open) {
    return null;
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    setError("");
    setLoading(true);

    try {
      const response = await fetch(`${API_URL}/auth/login`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          email,
          password,
        }),
      });

      if (!response.ok) {
        const payload = (await response.json().catch(() => null)) as {
          detail?: string;
        } | null;

        throw new Error(payload?.detail ?? "Email atau password salah");
      }

      const data = (await response.json()) as {
        access_token: string;
        user: {
          id: number;
          name: string;
          email: string;
        };
      };

      window.localStorage.setItem("academic_access_token", data.access_token);

      window.localStorage.setItem("academic_user", JSON.stringify(data.user));

      onClose();

      router.refresh();
    } catch (err) {
      const message = err instanceof Error ? err.message : "Login gagal";

      setError(message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="auth-modal-overlay auth-modal-enter" onClick={onClose}>
      <div
        className="auth-card auth-card-modal auth-card-login"
        onClick={(e) => e.stopPropagation()}
      >
        <button type="button" className="modal-close" onClick={onClose}>
          <span aria-hidden="true">×</span>
          <span className="sr-only">Tutup</span>
        </button>
        <div className="auth-brand-mark" aria-hidden="true">A</div>
        <div className="auth-heading">
          <span className="auth-eyebrow">Selamat datang kembali</span>
          <h1>Masuk ke akun Anda</h1>
          <p>Lanjutkan percakapan dan akses kembali riwayat konsultasi Anda.</p>
        </div>
        <form onSubmit={onSubmit} className="auth-form">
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
              autoComplete="current-password"
              placeholder="Minimal 6 karakter"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              minLength={6}
              required
            />
          </label>
          {error && <div className="auth-error" role="alert">{error}</div>}
          <button type="submit" className="auth-submit-btn" disabled={loading}>
            {loading ? <span className="auth-loading">Memproses</span> : "Masuk"}
          </button>
        </form>
        <div className="auth-divider"><span>Belum punya akun?</span></div>
        <button
          type="button"
          className="auth-switch-btn"
          onClick={onSwitchToRegister}
        >
          Buat akun baru
          <span aria-hidden="true">→</span>
        </button>
      </div>
    </div>
  );
}
