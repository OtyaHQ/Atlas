import LoginForm from "./login-form";

export const dynamic = "force-dynamic";

export default function LoginPage() {
  return (
    <main className="login-shell">
      <section className="login-card" aria-labelledby="login-title">
        <div className="brand">
          <div className="brand-mark">
            <img
              src="/otya-master-icon.png"
              alt="Otya"
              width={38}
              height={38}
            />
          </div>
          <div>
            <div className="brand-name">Atlas Web</div>
            <div className="brand-sub">BY OTYA · WORKFORCE OPERATIONS</div>
          </div>
        </div>
        <p className="brand-ecosystem">One ecosystem. Endless possibilities.</p>
        <p className="eyebrow">SECURE COMPANY ACCESS</p>
        <h1 id="login-title">Sign in to your Otya Account</h1>
        <p className="login-intro">
          Use your Otya Account credentials. Staff access is granted by your company membership and approved work assignments.
        </p>
        <LoginForm />
        <p className="login-footnote">Atlas never stores your password in the workforce dashboard.</p>
      </section>
    </main>
  );
}
