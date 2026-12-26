import { Send } from "lucide-react";

export function ContactForm({ status }: { status?: string }) {
  return (
    <form action="/api/contact" method="post" className="card p-6 md:p-7">
      <h3 className="text-xl font-extrabold text-navy">Send us a message</h3>
      <p className="mt-1 text-sm leading-relaxed text-slate-600">Our support team replies by email. For urgent medical concerns, contact your doctor or nearest hospital.</p>
      {status === "ok" && (
        <div className="mt-4 rounded-2xl border border-mint-strong bg-mint px-4 py-3 text-sm font-semibold leading-relaxed text-green-dark" role="status">
          Thank you. Our support team received your message and will reply by email.
        </div>
      )}
      {status === "error" && (
        <div className="mt-4 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-semibold leading-relaxed text-rose-800" role="alert">
          We could not send your message. Check your name, email, subject and message, then try again. You can also email us directly.
        </div>
      )}
      <div className="mt-5 grid gap-4 sm:grid-cols-2">
        <div>
          <label className="label" htmlFor="contact-name">Your name</label>
          <input id="contact-name" name="name" className="input" required placeholder="Full name" autoComplete="name" minLength={2} maxLength={100} />
        </div>
        <div>
          <label className="label" htmlFor="contact-email">Email address</label>
          <input id="contact-email" name="email" className="input" type="email" required placeholder="you@example.com" autoComplete="email" maxLength={160} />
        </div>
      </div>
      <div className="mt-4">
        <label className="label" htmlFor="contact-subject">Subject</label>
        <input id="contact-subject" name="subject" className="input" required placeholder="How can we help?" minLength={3} maxLength={140} />
      </div>
      <div className="mt-4">
        <label className="label" htmlFor="contact-message">Message</label>
        <textarea id="contact-message" name="message" className="input min-h-[120px]" required placeholder="Tell us what you need help with." minLength={10} maxLength={3000} />
      </div>
      <button type="submit" className="btn btn-primary mt-5 min-h-[50px] w-full">
        <Send size={18} /> Send message
      </button>
    </form>
  );
}
