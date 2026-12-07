import { MessageCircle } from "lucide-react";

// Click-to-chat only — no WhatsApp Business API, no paid messaging. The number
// is store contact data, not an authentication factor (see CLAUDE.md on phone
// numbers never being a verification channel in any phase).
export default function WhatsAppButton({ phone }: { phone: string }) {
  const digits = phone.replace(/[^0-9]/g, "");

  return (
    <a
      href={`https://wa.me/${digits}?text=${encodeURIComponent("Hi Annai Fish World, I have a question about my order.")}`}
      target="_blank"
      rel="noopener noreferrer"
      className="fixed right-5 bottom-5 z-40 hidden h-14 w-14 items-center justify-center rounded-full bg-[#25D366] text-white shadow-lg transition hover:scale-105 lg:flex"
      aria-label="Chat with us on WhatsApp"
    >
      <MessageCircle className="size-7" fill="white" />
    </a>
  );
}
