const $ = (id) => document.getElementById(id);
const conversation = [];
function addMessage(text, who) {
  const el = document.createElement("div");
  el.className = `bubble ${who}`;
  el.textContent = text;
  el.style.whiteSpace = "pre-wrap";
  $("messages").appendChild(el);
  $("messages").scrollTop = $("messages").scrollHeight;
  return el;
}
async function checkHealth() {
  try {
    const r = await fetch("/api/health");
    const d = await r.json();
    $("apiStatus").textContent = "Aktif";
    $("apiDot").className = "status-dot ok";
    $("ollamaStatus").textContent = d.ollama ? "Terhubung" : "Tidak terhubung";
    $("ollamaDot").className = `status-dot ${d.ollama ? "ok" : "bad"}`;
    const found = d.availableModels.some(m => m === d.model || m.startsWith(d.model + ":"));
    $("modelStatus").textContent = found ? d.model + " siap" : d.model + " belum tersedia";
    $("modelDot").className = `status-dot ${found ? "ok" : "bad"}`;
    $("chatStatus").textContent = !d.ollama || !found ? "Periksa Ollama/model" : (d.dataReady ? "Siap membantu" : "Data PMB belum diisi");
  } catch {
    $("apiStatus").textContent = "Tidak aktif";
    $("apiDot").className = "status-dot bad";
    $("chatStatus").textContent = "Backend tidak aktif";
  }
}
$("chatForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const input = $("chatMessage");
  const message = input.value.trim();
  if (!message) return;
  addMessage(message, "user");
  input.value = "";
  const waiting = addMessage("AI sedang menyiapkan jawaban...", "bot");
  try {
    const r = await fetch("/api/chat", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message, history: conversation.slice(-8) })
    });
    const d = await r.json();
    const answer = r.ok ? d.answer : (d.error || "Terjadi kesalahan.");
    waiting.textContent = answer;
    conversation.push({ role: "user", content: message }, { role: "assistant", content: answer });
    if (conversation.length > 12) conversation.splice(0, conversation.length - 12);
  } catch {
    waiting.textContent = "Tidak dapat menghubungi server. Pastikan backend dan Ollama sedang berjalan.";
  }
});
document.querySelectorAll(".suggestion").forEach(btn => btn.addEventListener("click", () => {
  $("chatMessage").value = btn.textContent;
  $("chatMessage").focus();
}));
checkHealth();
setInterval(checkHealth, 20000);
