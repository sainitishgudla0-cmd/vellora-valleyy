"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import { useState } from "react";
import { api, errorText } from "@/components/account/api";

/**
 * Passwordless forms for /login and /signup, wired to the existing customer
 * API (docs/API-CONTRACTS.md "Customer accounts"): request an emailed code,
 * then verify it. Sign-up also accepts the terms on verify and saves the
 * name and phone to the new profile.
 */

const field =
  "w-full rounded-full border border-cream/20 bg-forest-deep/40 px-5 py-3 font-mono text-[14px] text-cream outline-none transition-[border-color,background-color,box-shadow] duration-300 placeholder:text-cream/35 focus:border-gold focus:bg-forest-deep/60 focus:shadow-[0_0_0_4px_rgba(230,172,22,0.15)] disabled:opacity-60";
const labelCls = "eyebrow mb-1.5 block text-cream/70";
const checkCls = "mt-0.5 h-4 w-4 shrink-0 accent-[#e6ac16]";

type Step = "details" | "code";

function useOtp() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  async function request(email: string): Promise<boolean> {
    setBusy(true);
    setErr(null);
    setMsg(null);
    const r = await api("POST", "/api/account/otp/request", { email });
    setBusy(false);
    if (r.status === 503) {
      setErr("Sign-in by email is not available yet. You can still order as a guest.");
      return false;
    }
    if (!r.ok) {
      setErr(errorText(r));
      return false;
    }
    setMsg(`If ${email} is valid, a 6-digit code is on its way. It stays valid for 10 minutes.`);
    return true;
  }

  function done() {
    router.push("/account");
    router.refresh();
  }

  return { busy, setBusy, err, setErr, msg, setMsg, request, done };
}

function CodeField({ id, value, onChange }: { id: string; value: string; onChange: (v: string) => void }) {
  return (
    <motion.div initial={{ opacity: 0, y: 12, height: 0 }} animate={{ opacity: 1, y: 0, height: "auto" }} transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}>
      <label htmlFor={id} className={labelCls}>
        6-digit code
      </label>
      <input
        id={id}
        inputMode="numeric"
        autoComplete="one-time-code"
        pattern="\d{6}"
        maxLength={6}
        placeholder="••••••"
        className={`${field} text-center text-[18px] tracking-[0.6em]`}
        value={value}
        onChange={(e) => onChange(e.target.value.replace(/\D/g, ""))}
        required
        autoFocus
      />
    </motion.div>
  );
}

function Messages({ msg, err }: { msg: string | null; err: string | null }) {
  return (
    <div aria-live="polite" className="min-h-[1px]">
      {msg && <p className="text-[12px] leading-snug text-sage">{msg}</p>}
      {err && (
        <p role="alert" className="text-[12px] leading-snug text-gold-light">
          {err}
        </p>
      )}
    </div>
  );
}

export function LoginForm() {
  const otp = useOtp();
  const [step, setStep] = useState<Step>("details");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [needTerms, setNeedTerms] = useState(false);
  const [terms, setTerms] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (step === "details") {
      if (await otp.request(email)) setStep("code");
      return;
    }
    otp.setBusy(true);
    otp.setErr(null);
    const r = await api("POST", "/api/account/otp/verify", { email, code, ...(terms ? { acceptTerms: true } : {}) });
    otp.setBusy(false);
    if (r.ok) return otp.done();
    if (r.status === 409 && r.data.code === "terms_required") {
      setNeedTerms(true);
      otp.setMsg(null);
      return otp.setErr("New here? Accept the terms below and we'll create your account.");
    }
    otp.setErr(errorText(r));
  }

  return (
    <form onSubmit={submit} aria-label="Sign in" className="flex w-full max-w-[340px] flex-col gap-4">
      <div>
        <p className="font-script text-[22px] leading-none text-gold">Welcome back</p>
        <h1 className="mt-1 font-serif text-[44px] font-normal normal-case italic leading-none text-cream" style={{ fontVariationSettings: '"SOFT" 100, "WONK" 1' }}>
          Login
        </h1>
        <p className="mt-2 text-[12.5px] leading-relaxed text-cream/65">No password to remember. We email you a one-time code.</p>
      </div>
      <div>
        <label htmlFor="login-email" className={labelCls}>
          Email
        </label>
        <input id="login-email" type="email" autoComplete="email" placeholder="you@example.com" className={field} value={email} onChange={(e) => setEmail(e.target.value)} required disabled={step === "code"} />
      </div>
      {step === "code" && <CodeField id="login-code" value={code} onChange={setCode} />}
      {needTerms && (
        <label className="flex items-start gap-2 text-[12px] text-cream/80">
          <input type="checkbox" className={checkCls} checked={terms} onChange={(e) => setTerms(e.target.checked)} />I agree to the terms and privacy notice, and to my details being used for my orders.
        </label>
      )}
      <Messages msg={otp.msg} err={otp.err} />
      <button className="btn mt-1 w-full" disabled={otp.busy || (needTerms && !terms)}>
        {otp.busy ? "Please wait…" : step === "details" ? "Email me a code" : needTerms ? "Create account & sign in" : "Sign in"}
      </button>
      {step === "code" && (
        <button
          type="button"
          className="link-underline self-start text-[12px] text-cream/75"
          onClick={() => (setStep("details"), setCode(""), setNeedTerms(false), otp.setErr(null), otp.setMsg(null))}
         
        >
          Use a different email
        </button>
      )}
      <p className="mt-2 text-[12.5px] text-cream/70">
        Don&apos;t have an account?{" "}
        <Link href="/signup" scroll={false} className="font-medium text-gold underline-offset-4 hover:underline">
          Sign up
        </Link>
      </p>
    </form>
  );
}

export function SignupForm() {
  const otp = useOtp();
  const [step, setStep] = useState<Step>("details");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");
  const [terms, setTerms] = useState(false);
  const [marketing, setMarketing] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (step === "details") {
      if (await otp.request(email)) setStep("code");
      return;
    }
    otp.setBusy(true);
    otp.setErr(null);
    const r = await api("POST", "/api/account/otp/verify", { email, code, acceptTerms: true, ...(marketing ? { marketing: true } : {}) });
    if (!r.ok) {
      otp.setBusy(false);
      return otp.setErr(errorText(r));
    }
    // Signed in: save the name (and phone, if given) on the profile. A failure here
    // does not undo the sign-in; the details can be edited on the account page.
    await api("PATCH", "/api/account/me", { name: name.trim(), ...(phone.trim() ? { phone: phone.trim() } : {}) });
    otp.done();
  }

  return (
    <form onSubmit={submit} aria-label="Create account" className="flex w-full max-w-[340px] flex-col gap-3.5">
      <div>
        <p className="font-script text-[22px] leading-none text-gold">Join the valley</p>
        <h1 className="mt-1 font-serif text-[44px] font-normal normal-case italic leading-none text-cream" style={{ fontVariationSettings: '"SOFT" 100, "WONK" 1' }}>
          Register
        </h1>
      </div>
      <div>
        <label htmlFor="signup-name" className={labelCls}>
          Full name
        </label>
        <input id="signup-name" autoComplete="name" placeholder="Enter your full name" className={field} value={name} onChange={(e) => setName(e.target.value)} required minLength={2} maxLength={80} disabled={step === "code"} />
      </div>
      <div>
        <label htmlFor="signup-email" className={labelCls}>
          Email
        </label>
        <input id="signup-email" type="email" autoComplete="email" placeholder="you@example.com" className={field} value={email} onChange={(e) => setEmail(e.target.value)} required disabled={step === "code"} />
      </div>
      <div>
        <label htmlFor="signup-phone" className={labelCls}>
          Mobile <span className="normal-case tracking-normal text-cream/40">(optional)</span>
        </label>
        <input id="signup-phone" type="tel" autoComplete="tel-national" inputMode="tel" placeholder="10-digit mobile number" pattern="(\+91)?[\s\-]*[6-9](?:[\s\-]*\d){9}" className={field} value={phone} onChange={(e) => setPhone(e.target.value)} disabled={step === "code"} />
      </div>
      {step === "code" && <CodeField id="signup-code" value={code} onChange={setCode} />}
      <div className="space-y-2 text-[12px] text-cream/80">
        <label className="flex items-start gap-2">
          <input type="checkbox" className={checkCls} checked={terms} onChange={(e) => setTerms(e.target.checked)} required />I agree to the terms and privacy notice, and to my details being used for my orders.
        </label>
        <label className="flex items-start gap-2">
          <input type="checkbox" className={checkCls} checked={marketing} onChange={(e) => setMarketing(e.target.checked)} />
          (Optional) Send me news and offers. I can withdraw this any time.
        </label>
      </div>
      <Messages msg={otp.msg} err={otp.err} />
      <button className="btn w-full" disabled={otp.busy || !terms}>
        {otp.busy ? "Please wait…" : step === "details" ? "Email me a code" : "Create account"}
      </button>
      {step === "code" && (
        <button type="button" className="link-underline self-start text-[12px] text-cream/75" onClick={() => (setStep("details"), setCode(""), otp.setErr(null), otp.setMsg(null))}>
          Change my details
        </button>
      )}
      <p className="mt-1 text-[12.5px] text-cream/70">
        Already have an account?{" "}
        <Link href="/login" scroll={false} className="font-medium text-gold underline-offset-4 hover:underline">
          Login
        </Link>
      </p>
    </form>
  );
}
